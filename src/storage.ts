import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, mkdirSync } from 'node:fs';
import { open, readFile, readdir, rename, rm, stat, truncate, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Transform, type Readable, type Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { isFileName } from './file-urls.js';

import type { FastifyReply, FastifyRequest } from 'fastify';

export class UploadTooLargeError extends Error {}

// A part sent to S3 through the store must declare its length up front.
export class LengthRequiredError extends Error {}

// One upload as storage sees it.
export interface UploadRef {
  // Names the staged bytes: the file row's unique_id, or a cover upload's
  // own staging id.
  stagingId: string;
  // The file's name under /files, and its object key in S3.
  name: string;
  // The storage's multipart upload id (S3's UploadId); null for local
  // storage and for whole-file uploads.
  uploadId: string | null;
}

export interface ReceivedWhole {
  md5: string;
  size: number;
}

// A multipart part as stored: its ETag (bare, lower case) and length.
export interface StoredPart {
  etag: string;
  size: number;
}

export const LOCAL_UPLOAD_EXPIRE_SECONDS = 24 * 60 * 60;

// Where uploaded files live: DATA_DIR (LocalStorage) or a bucket
// (S3Storage). Either way a file only becomes readable at /files once the
// upload is confirmed (commitWhole, completeMultipart).
export interface FileStorage {
  readonly kind: 'local' | 's3';
  // Whether the app sends multipart parts straight to the storage
  // (partUploadUrl) instead of to the store's /upload/part.
  readonly directUpload: boolean;
  // How long upload URLs stay valid and unfinished uploads are kept.
  readonly uploadExpireSeconds: number;

  // A form upload or cover image: staged, then committed or discarded.
  stageWhole(ref: UploadRef, source: Readable, maxBytes: number): Promise<ReceivedWhole>;
  stagedWholeSize(ref: UploadRef): Promise<number | undefined>;
  commitWhole(ref: UploadRef): Promise<number>;

  // A multipart upload. beginMultipart returns the upload id to keep in
  // UploadRef (null when the storage needs none).
  beginMultipart(ref: Omit<UploadRef, 'uploadId'>): Promise<string | null>;
  // A presigned URL the app PUTs part `partNumber` to; direct uploads only.
  // Returns how long the URLs from prepareDirectUpload stay valid.
  prepareDirectUpload(): Promise<number>;
  partUploadUrl(ref: UploadRef, partNumber: number, expiresInSeconds: number): Promise<string>;
  // Stores one part sent through the store. A part sent again replaces
  // the earlier one. `length` is the declared Content-Length, if any.
  writePart(
    ref: UploadRef,
    partNumber: number,
    offset: number,
    source: Readable,
    length: number | undefined,
    maxBytes: number,
  ): Promise<StoredPart>;
  listParts(ref: UploadRef): Promise<Map<number, StoredPart>>;
  // Joins the parts (all checked by the caller) into the file.
  completeMultipart(ref: UploadRef, parts: Map<number, StoredPart>, fileSize: number): Promise<number>;

  // Frees whatever an unfinished upload left behind.
  discard(ref: UploadRef): Promise<void>;

  // Idempotently removes a committed object, separately from staged uploads.
  remove(name: string): Promise<void>;
  openRead(name: string, signal?: AbortSignal): Promise<Readable>;

  // Answers GET/HEAD /files/<name> for a confirmed file.
  serve(name: string, request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply>;
}

// S3 quotes ETags; parts are compared without quotes, in lower case.
export function bareEtag(etag: string): string {
  return etag.replace(/^"(.*)"$/, '$1').toLowerCase();
}

// Uploads land in DATA_DIR/uploads/<stagingId>/ and move to DATA_DIR/files
// only once the app confirms them, so /files never serves a partial file.
// A form upload is staged as `whole`. Multipart parts are written straight
// into `data` at their offset, so confirming a 500 MB upload is a rename,
// well inside the app's 10 second callback timeout.
export class LocalStorage implements FileStorage {
  readonly kind = 'local' as const;
  readonly directUpload = false;
  readonly uploadExpireSeconds = LOCAL_UPLOAD_EXPIRE_SECONDS;
  readonly filesDir: string;
  private readonly uploadsDir: string;

  constructor(dataDir: string) {
    this.filesDir = path.join(dataDir, 'files');
    this.uploadsDir = path.join(dataDir, 'uploads');
    mkdirSync(this.filesDir, { recursive: true });
    mkdirSync(this.uploadsDir, { recursive: true });
  }

  async stageWhole(ref: UploadRef, source: Readable, maxBytes: number): Promise<ReceivedWhole> {
    mkdirSync(this.stagingDir(ref), { recursive: true });
    const target = this.wholePath(ref);
    try {
      return await receive(source, createWriteStream(target), maxBytes);
    } catch (error) {
      await rm(target, { force: true });
      throw error;
    }
  }

  async stagedWholeSize(ref: UploadRef): Promise<number | undefined> {
    try {
      return (await stat(this.wholePath(ref))).size;
    } catch {
      return undefined;
    }
  }

  async commitWhole(ref: UploadRef): Promise<number> {
    const target = path.join(this.filesDir, ref.name);
    await rename(this.wholePath(ref), target);
    await this.discard(ref);
    return (await stat(target)).size;
  }

  async beginMultipart(): Promise<string | null> {
    return null;
  }

  async prepareDirectUpload(): Promise<number> {
    throw new Error('local storage takes parts through the store');
  }

  async partUploadUrl(): Promise<string> {
    throw new Error('local storage takes parts through the store');
  }

  // Writes the part into place and records its MD5 (its ETag) and length.
  async writePart(
    ref: UploadRef,
    partNumber: number,
    offset: number,
    source: Readable,
    _length: number | undefined,
    maxBytes: number,
  ): Promise<StoredPart> {
    const directory = this.stagingDir(ref);
    mkdirSync(directory, { recursive: true });
    const data = path.join(directory, 'data');
    // r+ writes at the offset without truncating; it needs the file to exist.
    await (await open(data, 'a')).close();
    const record = path.join(directory, `${partNumber}.part`);
    // An attempt that fails part-way leaves this range half rewritten, so the
    // old record must not vouch for it any more; the part has to be sent again.
    await rm(record, { force: true });
    const received = await receive(source, createWriteStream(data, { flags: 'r+', start: offset }), maxBytes);
    const part: StoredPart = { etag: received.md5, size: received.size };
    await writeFile(record, JSON.stringify(part));
    return part;
  }

  async listParts(ref: UploadRef): Promise<Map<number, StoredPart>> {
    const parts = new Map<number, StoredPart>();
    let entries: string[];
    try {
      entries = await readdir(this.stagingDir(ref));
    } catch {
      return parts;
    }
    for (const entry of entries) {
      const match = /^(\d+)\.part$/.exec(entry);
      if (!match) continue;
      try {
        parts.set(Number(match[1]), JSON.parse(await readFile(path.join(this.stagingDir(ref), entry), 'utf8')) as StoredPart);
      } catch {
        // A record being rewritten counts as missing.
      }
    }
    return parts;
  }

  // Parts never write past their own range, so the truncate only makes the
  // declared size exact.
  async completeMultipart(ref: UploadRef, _parts: Map<number, StoredPart>, fileSize: number): Promise<number> {
    const data = path.join(this.stagingDir(ref), 'data');
    await truncate(data, fileSize);
    await rename(data, path.join(this.filesDir, ref.name));
    await this.discard(ref);
    return fileSize;
  }

  async discard(ref: UploadRef): Promise<void> {
    await rm(this.stagingDir(ref), { recursive: true, force: true });
  }

  async remove(name: string): Promise<void> {
    assertStorageName(name);
    await rm(path.join(this.filesDir, name), { force: true });
  }

  async openRead(name: string, signal?: AbortSignal): Promise<Readable> {
    assertStorageName(name);
    return createReadStream(path.join(this.filesDir, name), { signal });
  }

  // The server serves filesDir with @fastify/static instead.
  async serve(_name: string, _request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    return reply.code(404).send();
  }

  private stagingDir(ref: UploadRef): string {
    return path.join(this.uploadsDir, ref.stagingId);
  }

  private wholePath(ref: UploadRef): string {
    return path.join(this.stagingDir(ref), 'whole');
  }
}

// Passes source through while hashing and counting it. Past maxBytes the
// rest is read and dropped rather than aborting the source (destroying a
// request stream mid-body leaves the client without a response), and
// result() then throws.
export function meter(maxBytes: number) {
  const hash = createHash('md5');
  let size = 0;
  let tooLarge = false;
  const stream = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      size += chunk.length;
      if (tooLarge || size > maxBytes) {
        tooLarge = true;
        callback();
        return;
      }
      hash.update(chunk);
      callback(null, chunk);
    },
  });
  return {
    stream,
    result(): ReceivedWhole {
      if (tooLarge) throw new UploadTooLargeError(`upload exceeds ${maxBytes} bytes`);
      return { md5: hash.digest('hex'), size };
    },
  };
}

// Copies source to target while hashing it; fails past maxBytes.
async function receive(source: Readable, target: Writable, maxBytes: number): Promise<ReceivedWhole> {
  const counter = meter(maxBytes);
  await pipeline(source, counter.stream, target);
  return counter.result();
}

export function immutableFileCacheControl(name: string): string | undefined {
  return /^[a-f0-9]{32}\.[a-z0-9]+$/i.test(name)
    ? 'public, max-age=31536000, immutable'
    : undefined;
}

export function assertStorageName(name: string): void {
  if (!isFileName(name) || name === '.' || name === '..') throw new Error('Invalid stored file name');
}
