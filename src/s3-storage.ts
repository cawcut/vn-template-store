import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CopyObjectCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListPartsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { pipeline, type Readable } from 'node:stream';

import type { S3Config } from './config.js';
import { contentTypeFor } from './media.js';
import {
  assertStorageName,
  immutableFileCacheControl,
  LengthRequiredError,
  LOCAL_UPLOAD_EXPIRE_SECONDS,
  UploadTooLargeError,
  bareEtag,
  meter,
  type FileStorage,
  type ReceivedWhole,
  type StoredPart,
  type UploadRef,
} from './storage.js';

// Presigned part URLs stay valid an hour, as in VN: URLs signed with
// an instance role's temporary credentials die with those credentials anyway.
// The upload itself (callback, admin and proxied parts) keeps the local 24 h.
export const S3_UPLOAD_EXPIRE_SECONDS = 60 * 60;
// Presigned download URLs; each /files request signs a new one.
const DOWNLOAD_EXPIRE_SECONDS = 60 * 60;
// Signing waits for fresh credentials when these have less left than this.
const CREDENTIAL_MARGIN_SECONDS = 5 * 60;
// Form uploads and cover images wait here until confirmed.
const STAGING_PREFIX = '.uploads/';
const HEALTHCHECK_KEY = '.healthcheck';

interface S3Error {
  name?: string;
  $metadata?: { httpStatusCode?: number };
}

function isNotFound(error: unknown): boolean {
  const { name, $metadata } = (error ?? {}) as S3Error;
  return name === 'NotFound' || name === 'NoSuchKey' || name === 'NoSuchUpload' || $metadata?.httpStatusCode === 404;
}

function clientConfig(config: S3Config, endpoint: string | undefined): S3ClientConfig {
  return {
    region: config.region,
    endpoint,
    forcePathStyle: config.forcePathStyle,
    credentials:
      config.accessKeyId && config.secretAccessKey
        ? { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey }
        : undefined,
    // No checksum headers the app's plain PUT to a presigned URL would lack,
    // and none that R2 or a NAS may not understand.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  };
}

// Files in an S3 (or S3-compatible) bucket, under the same names as in
// DATA_DIR/files. Multipart uploads are S3 multipart uploads, invisible
// until completed; whole files are staged under .uploads/ and copied into
// place when confirmed.
export class S3Storage implements FileStorage {
  readonly kind = 's3' as const;
  readonly directUpload: boolean;
  readonly uploadExpireSeconds = LOCAL_UPLOAD_EXPIRE_SECONDS;
  // Calls the S3 API.
  private readonly client: S3Client;
  // Signs URLs for the app and browsers, at the address they reach.
  private readonly signer: S3Client;
  private readonly bucket: string;

  constructor(private readonly config: S3Config) {
    this.bucket = config.bucket;
    this.directUpload = !config.proxy;
    this.client = new S3Client(clientConfig(config, config.endpoint));
    this.signer =
      config.publicEndpoint && config.publicEndpoint !== config.endpoint
        ? new S3Client(clientConfig(config, config.publicEndpoint))
        : this.client;
  }

  // Checks at start that the bucket is there and writable, naming the step
  // that failed.
  async selfCheck(): Promise<void> {
    const step = async (name: string, run: () => Promise<unknown>) => {
      try {
        await run();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`S3 storage check failed at ${name} (bucket "${this.bucket}"): ${message}`);
      }
    };
    await step('HeadBucket', () => this.client.send(new HeadBucketCommand({ Bucket: this.bucket })));
    await step('PutObject', () =>
      this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: HEALTHCHECK_KEY, Body: 'ok' })),
    );
    await step('GetObject', async () => {
      const object = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: HEALTHCHECK_KEY }));
      await object.Body?.transformToString();
    });
    await step('DeleteObject', () => this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: HEALTHCHECK_KEY })));
  }

  async stageWhole(ref: UploadRef, source: Readable, maxBytes: number): Promise<ReceivedWhole> {
    const counter = meter(maxBytes);
    pipeline(source, counter.stream, () => {});
    const key = this.stagingKey(ref);
    await new Upload({
      client: this.client,
      params: { Bucket: this.bucket, Key: key, Body: counter.stream, ContentType: contentTypeFor(ref.name) },
    }).done();
    try {
      return counter.result();
    } catch (error) {
      await this.deleteQuietly(key);
      throw error;
    }
  }

  async stagedWholeSize(ref: UploadRef): Promise<number | undefined> {
    try {
      const head = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: this.stagingKey(ref) }));
      return head.ContentLength;
    } catch (error) {
      if (isNotFound(error)) return undefined;
      throw error;
    }
  }

  async commitWhole(ref: UploadRef): Promise<number> {
    const staged = this.stagingKey(ref);
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        Key: ref.name,
        CopySource: `${this.bucket}/${encodeURIComponent(staged)}`,
        ContentType: contentTypeFor(ref.name),
        MetadataDirective: 'REPLACE',
        CacheControl: immutableFileCacheControl(ref.name),
      }),
    );
    await this.deleteQuietly(staged);
    const head = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: ref.name }));
    return head.ContentLength ?? 0;
  }

  async beginMultipart(ref: Omit<UploadRef, 'uploadId'>): Promise<string | null> {
    const created = await this.client.send(
      new CreateMultipartUploadCommand({ Bucket: this.bucket, Key: ref.name, ContentType: contentTypeFor(ref.name), CacheControl: immutableFileCacheControl(ref.name) }),
    );
    if (!created.UploadId) throw new Error('S3 returned no UploadId');
    return created.UploadId;
  }

  // Makes sure the signing credentials outlive the upload URLs: refreshes
  // them when close to expiring, and shortens the URLs if even fresh ones
  // expire sooner. Returns the URLs' lifetime.
  async prepareDirectUpload(): Promise<number> {
    const provider = this.signer.config.credentials as (options?: { forceRefresh?: boolean }) => Promise<{ expiration?: Date }>;
    const remaining = (identity: { expiration?: Date }) =>
      identity.expiration ? Math.floor((identity.expiration.getTime() - Date.now()) / 1000) : Infinity;
    let identity = await provider();
    if (remaining(identity) < S3_UPLOAD_EXPIRE_SECONDS + CREDENTIAL_MARGIN_SECONDS) {
      identity = await provider({ forceRefresh: true });
    }
    return Math.max(60, Math.min(S3_UPLOAD_EXPIRE_SECONDS, remaining(identity) - CREDENTIAL_MARGIN_SECONDS));
  }

  async partUploadUrl(ref: UploadRef, partNumber: number, expiresInSeconds: number): Promise<string> {
    return getSignedUrl(
      this.signer,
      new UploadPartCommand({ Bucket: this.bucket, Key: ref.name, UploadId: this.uploadId(ref), PartNumber: partNumber }),
      { expiresIn: expiresInSeconds },
    );
  }

  // A part sent through the store (S3_PROXY, admin and MCP uploads),
  // streamed on to S3 as it arrives.
  async writePart(
    ref: UploadRef,
    partNumber: number,
    _offset: number,
    source: Readable,
    length: number | undefined,
    maxBytes: number,
  ): Promise<StoredPart> {
    if (length === undefined || !Number.isInteger(length) || length < 0) {
      throw new LengthRequiredError('send the part with a Content-Length header');
    }
    if (length > maxBytes) throw new UploadTooLargeError(`upload exceeds ${maxBytes} bytes`);
    const counter = meter(maxBytes);
    pipeline(source, counter.stream, () => {});
    const sent = await this.client.send(
      new UploadPartCommand({
        Bucket: this.bucket,
        Key: ref.name,
        UploadId: this.uploadId(ref),
        PartNumber: partNumber,
        Body: counter.stream,
        ContentLength: length,
      }),
    );
    const { size } = counter.result();
    if (!sent.ETag) throw new Error('S3 returned no ETag for the part');
    return { etag: bareEtag(sent.ETag), size };
  }

  async listParts(ref: UploadRef): Promise<Map<number, StoredPart>> {
    const parts = new Map<number, StoredPart>();
    let marker: string | undefined;
    try {
      for (;;) {
        const page = await this.client.send(
          new ListPartsCommand({ Bucket: this.bucket, Key: ref.name, UploadId: this.uploadId(ref), PartNumberMarker: marker }),
        );
        for (const part of page.Parts ?? []) {
          if (part.PartNumber !== undefined && part.ETag) {
            parts.set(part.PartNumber, { etag: bareEtag(part.ETag), size: part.Size ?? 0 });
          }
        }
        if (!page.IsTruncated || !page.NextPartNumberMarker) break;
        marker = page.NextPartNumberMarker;
      }
    } catch (error) {
      if (isNotFound(error)) return parts;
      throw error;
    }
    return parts;
  }

  async completeMultipart(ref: UploadRef, parts: Map<number, StoredPart>, fileSize: number): Promise<number> {
    await this.client.send(
      new CompleteMultipartUploadCommand({
        Bucket: this.bucket,
        Key: ref.name,
        UploadId: this.uploadId(ref),
        MultipartUpload: {
          Parts: [...parts.entries()]
            .sort(([a], [b]) => a - b)
            .map(([PartNumber, part]) => ({ PartNumber, ETag: `"${part.etag}"` })),
        },
      }),
    );
    return fileSize;
  }

  async discard(ref: UploadRef): Promise<void> {
    if (ref.uploadId) {
      try {
        await this.client.send(
          new AbortMultipartUploadCommand({ Bucket: this.bucket, Key: ref.name, UploadId: ref.uploadId }),
        );
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }
    }
    await this.deleteObject(this.stagingKey(ref));
  }

  async remove(name: string): Promise<void> {
    assertStorageName(name);
    await this.deleteObject(name);
  }

  async openRead(name: string, signal?: AbortSignal): Promise<Readable> {
    assertStorageName(name);
    const { Body } = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: name }), { abortSignal: signal });
    if (!Body) throw new Error('Stored media has no body');
    return Body as Readable;
  }

  private async deleteObject(key: string): Promise<void> {
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    } catch (error) {
      if (!isNotFound(error)) throw error;
    }
  }

  // A confirmed file: from the CDN or public bucket when there is one, else
  // by a presigned URL, or streamed through the store with S3_PROXY.
  async serve(name: string, request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    if (this.config.publicBaseUrl) return reply.redirect(`${this.config.publicBaseUrl}/${name}`, 302);
    if (!this.config.proxy) {
      const url = await getSignedUrl(this.signer, new GetObjectCommand({ Bucket: this.bucket, Key: name, ResponseCacheControl: immutableFileCacheControl(name) }), {
        expiresIn: DOWNLOAD_EXPIRE_SECONDS,
      });
      return reply.redirect(url, 302);
    }
    return this.proxy(name, request, reply);
  }

  private async proxy(name: string, request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const range = typeof request.headers.range === 'string' ? request.headers.range : undefined;
    try {
      const object =
        request.method === 'HEAD'
          ? await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: name, Range: range }))
          : await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: name, Range: range }));
      reply.header('Accept-Ranges', 'bytes');
      reply.header('Content-Type', object.ContentType ?? contentTypeFor(name));
      const cacheControl = immutableFileCacheControl(name);
      if (cacheControl) reply.header('Cache-Control', cacheControl);
      if (object.ContentLength !== undefined) reply.header('Content-Length', object.ContentLength);
      if (object.ETag) reply.header('ETag', object.ETag);
      if (object.LastModified) reply.header('Last-Modified', object.LastModified.toUTCString());
      if (object.ContentRange) {
        reply.code(206).header('Content-Range', object.ContentRange);
      }
      if (request.method === 'HEAD' || !('Body' in object) || !object.Body) return reply.send();
      return reply.send(object.Body as Readable);
    } catch (error) {
      const { name: errorName, $metadata } = (error ?? {}) as S3Error;
      if (isNotFound(error)) return reply.code(404).send();
      if (errorName === 'InvalidRange' || $metadata?.httpStatusCode === 416) return reply.code(416).send();
      throw error;
    }
  }

  private uploadId(ref: UploadRef): string {
    if (!ref.uploadId) throw new Error(`upload ${ref.stagingId} has no S3 multipart upload`);
    return ref.uploadId;
  }

  private stagingKey(ref: UploadRef): string {
    return `${STAGING_PREFIX}${ref.stagingId}/${ref.name}`;
  }

  private async deleteQuietly(key: string): Promise<void> {
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    } catch {
      // Left for the bucket's lifecycle rule.
    }
  }
}
