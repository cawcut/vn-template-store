import type Database from 'better-sqlite3';
import { fileUrl } from '../file-urls.js';
import type { Readable } from 'node:stream';

import { categoryTakes, getCategory } from '../categories.js';
import type { Config } from '../config.js';
import { newId, newToken } from '../ids.js';
import { KeyedLock } from '../lock.js';
import {
  MEDIA_TYPE,
  UPLOAD_STATUS,
  VNT_MEDIA_TYPES,
  expectedPartLength,
  fileNameFor,
  getFileByUniqueId,
  insertFile,
  setUploadStatus,
  uploadExpired,
  uploadRef,
  type FileRow,
} from '../media.js';
import { toAdminTemplate } from '../showcase.js';
import { LengthRequiredError, UploadTooLargeError, type FileStorage } from '../storage.js';
import { CREATION_TYPE, LIMITS, getTemplateById, insertTemplate, tagsError } from '../templates.js';
import { fail, isObject, ok, type Result } from './result.js';
import { WORKFLOW_INPUTS_MAX_BYTES } from './workflow-templates.js';

// Uploads arrive in parts this size, like the VN app's.
export const PART_SIZE = 5 * 1024 * 1024;

// Marks rows created here, so the app's upload URLs and these uploads never
// drive each other. An MCP upload is a single part, the whole file, sent
// with one PUT to the app's one-off part URL (an AI client can run curl,
// nothing more), and has a marker of its own.
const ADMIN_UPLOAD = 'admin';
const MCP_UPLOAD = 'mcp';
type UploadSource = typeof ADMIN_UPLOAD | typeof MCP_UPLOAD;

const KINDS: Record<string, number> = {
  vnt: MEDIA_TYPE.VNT,
  graphic_vnt: MEDIA_TYPE.GRAPHIC_VNT,
  cover: MEDIA_TYPE.COVER_IMG,
  preview: MEDIA_TYPE.VIDEO,
  // A Workflow template's inputs definition, as VN's workflow service
  // writes it.
  workflow_inputs: MEDIA_TYPE.WORKFLOW_INPUTS,
};

// The file names a kind accepts: a graphic VNT is a .flow file on VN and a
// .vnt file from older builds; a workflow inputs definition is JSON.
const FILE_NAMES: Record<number, { pattern: RegExp; text: string }> = {
  [MEDIA_TYPE.VNT]: { pattern: /\.vnt$/i, text: 'a .vnt file' },
  [MEDIA_TYPE.GRAPHIC_VNT]: { pattern: /\.(vnt|flow)$/i, text: 'a .vnt or .flow file' },
  [MEDIA_TYPE.WORKFLOW_INPUTS]: { pattern: /\.json$/i, text: 'a .json file' },
};

// The creation_type each VNT media_type publishes as.
const VNT_CREATION_TYPE: Record<number, number> = {
  [MEDIA_TYPE.VNT]: CREATION_TYPE.VIDEO_VNT,
  [MEDIA_TYPE.GRAPHIC_VNT]: CREATION_TYPE.PHOTO_VNT,
};

const UPLOAD_NOT_FOUND = fail(404, 'not_found', 'Upload not found');

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

// Admin uploads and template creation. Uploads reuse the app upload's
// in-place part writes and the hourly sweep of abandoned uploads.
export function createUploadService(db: Database.Database, storage: FileStorage, config: Config) {
  const lock = new KeyedLock();

  // An upload from this source still taking parts, within its expiry.
  function pendingUpload(uploadId: string, source: UploadSource = ADMIN_UPLOAD): FileRow | undefined {
    const file = getFileByUniqueId(db, uploadId);
    if (!file || file.multipart_upload_id !== source || file.upload_status !== UPLOAD_STATUS.INIT) return undefined;
    if (uploadExpired(file, storage.uploadExpireSeconds)) return undefined;
    return file;
  }

  // Records an upload of body.kind, body.file_size bytes long; nothing is
  // stored until its parts arrive.
  async function start(body: unknown, source: UploadSource): Promise<Result<FileRow>> {
    const { kind, file_size: fileSize, file_name: fileName } = (body ?? {}) as Record<string, unknown>;
    const mediaType = typeof kind === 'string' ? KINDS[kind] : undefined;
    if (mediaType === undefined) return fail(400, 'invalid_upload', `kind must be one of ${Object.keys(KINDS).join(', ')}`);
    // Catches the wrong file picked before it is uploaded.
    const expectedName = FILE_NAMES[mediaType];
    if (expectedName && !(typeof fileName === 'string' && expectedName.pattern.test(fileName))) {
      return fail(400, 'invalid_upload', `A ${kind} upload must be ${expectedName.text}`);
    }
    if (typeof fileSize !== 'number' || !Number.isInteger(fileSize) || fileSize <= 0) {
      return fail(400, 'invalid_upload', 'file_size must be a positive integer');
    }
    if (fileSize > config.maxUploadBytes) return fail(413, 'file_too_large', `Files are limited to ${config.maxUploadBytes} bytes`);
    if (mediaType === MEDIA_TYPE.WORKFLOW_INPUTS && fileSize > WORKFLOW_INPUTS_MAX_BYTES) {
      return fail(413, 'file_too_large', `A workflow_inputs file is limited to ${WORKFLOW_INPUTS_MAX_BYTES} bytes`);
    }
    const uploadId = newId();
    const partSize = source === MCP_UPLOAD ? fileSize : PART_SIZE;
    const name = fileNameFor(uploadId, mediaType);
    const storageUploadId = await storage.beginMultipart({ stagingId: uploadId, name });
    insertFile(db, {
      uniqueId: uploadId,
      mediaType,
      path: name,
      size: fileSize,
      md5: '',
      uploadStatus: UPLOAD_STATUS.INIT,
      uploadToken: newToken(),
      multipartUploadId: source,
      multipartPartSize: partSize,
      multipartPartNum: Math.ceil(fileSize / partSize),
      storageUploadId,
    });
    return ok(getFileByUniqueId(db, uploadId)!);
  }

  // Joins an upload's parts into its file. Each source completes only its
  // own uploads.
  function finish(uploadId: string, source: UploadSource): Promise<Result<{ file_id: string; file_url: string }>> {
    return lock.run(uploadId, async () => {
      const done = getFileByUniqueId(db, uploadId);
      if (done?.multipart_upload_id === source && done.upload_status === UPLOAD_STATUS.SUCCESS) {
        return ok({ file_id: done.unique_id, file_url: fileUrl(config, done.path) });
      }
      const file = pendingUpload(uploadId, source);
      if (!file) return UPLOAD_NOT_FOUND;
      const ref = uploadRef(file);
      const stored = await storage.listParts(ref);
      const parts = new Map(
        [...stored].filter(([part]) => part >= 1 && part <= (file.multipart_part_num ?? 0)),
      );
      for (let part = 1; part <= (file.multipart_part_num ?? 0); part++) {
        const record = parts.get(part);
        if (!record || record.size !== expectedPartLength(file, part)) {
          const message = source === MCP_UPLOAD ? 'The file has not been uploaded in full' : `Part ${part} is missing or incomplete`;
          return fail(400, 'upload_incomplete', message);
        }
      }
      const size = await storage.completeMultipart(ref, parts, file.size);
      setUploadStatus(db, file.id, UPLOAD_STATUS.SUCCESS, size);
      return ok({ file_id: file.unique_id, file_url: fileUrl(config, file.path) });
    });
  }

  return {
    limits: () => ({ max_upload_bytes: config.maxUploadBytes }),

    // Starts an upload of body.kind, body.file_size bytes long.
    async create(body: unknown) {
      const started = await start(body, ADMIN_UPLOAD);
      if (!started.ok) return started;
      const file = started.value;
      return ok({ upload_id: file.unique_id, part_size: PART_SIZE, part_count: file.multipart_part_num! });
    },

    // Starts an MCP upload: the whole file goes to upload_url in one PUT.
    // The URL carries a one-off upload token, not the API token, like the
    // app's upload URLs.
    async createSingle(body: unknown) {
      const started = await start(body, MCP_UPLOAD);
      if (!started.ok) return started;
      const file = started.value;
      const uploadUrl = `${config.publicUrl}/upload/part/${file.unique_id}/1?token=${file.upload_token}`;
      return ok({
        upload_id: file.unique_id,
        upload_url: uploadUrl,
        expires_at: new Date(new Date(file.created_at).getTime() + storage.uploadExpireSeconds * 1000).toISOString(),
        curl_command: `curl --fail -T '<path to the file>' '${uploadUrl}'`,
      });
    },

    // Writes part number `part` (from 1) of the upload; contentLength is the
    // declared size, checked before any data is read.
    async writePart(uploadId: string, part: unknown, contentLength: number | undefined, data: Readable): Promise<Result<undefined>> {
      const file = pendingUpload(uploadId);
      const partNumber = Number(part);
      if (!file || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > (file.multipart_part_num ?? 0)) {
        return UPLOAD_NOT_FOUND;
      }
      const maxBytes = expectedPartLength(file, partNumber);
      if ((contentLength ?? 0) > maxBytes) return fail(413, 'part_too_large', `Part ${partNumber} holds at most ${maxBytes} bytes`);
      try {
        await storage.writePart(uploadRef(file), partNumber, (partNumber - 1) * PART_SIZE, data, contentLength, maxBytes);
      } catch (error) {
        if (error instanceof UploadTooLargeError) return fail(413, 'part_too_large', error.message);
        if (error instanceof LengthRequiredError) return fail(400, 'length_required', error.message);
        throw error;
      }
      return ok(undefined);
    },

    // Joins the parts into the file; repeating it after success is harmless.
    complete: (uploadId: string) => finish(uploadId, ADMIN_UPLOAD),

    // Checks an MCP upload arrived in full and makes it a file.
    completeSingle: (uploadId: string) => finish(uploadId, MCP_UPLOAD),

    // Publishes a template from finished VNT and cover uploads. Preview video
    // is optional for both VNT types; the cover is the fallback. Listed at once.
    publishTemplate(body: unknown) {
      if (!isObject(body)) return fail(400, 'invalid_template', 'Send a JSON object');
      const fields = body;
      const invalid = (message: string) => fail(400, 'invalid_template', message);

      const title = typeof fields.title === 'string' ? fields.title.trim() : '';
      if (!title || [...title].length > LIMITS.TITLE) return invalid(`title must be 1 to ${LIMITS.TITLE} characters`);
      if (fields.description !== undefined && typeof fields.description !== 'string') return invalid('description must be a string');
      const description = ((fields.description as string | undefined) ?? '').trim();
      if ([...description].length > LIMITS.DESCRIPTION) return invalid(`description must be at most ${LIMITS.DESCRIPTION} characters`);
      if (fields.tags !== undefined && (!Array.isArray(fields.tags) || fields.tags.some((tag) => typeof tag !== 'string'))) {
        return invalid('tags must be a list of strings');
      }
      const tags = ((fields.tags as string[] | undefined) ?? []).map((tag) => tag.trim()).filter((tag) => tag !== '');
      const tagProblem = tagsError(tags);
      if (tagProblem) return invalid(tagProblem);
      if (fields.status !== undefined && fields.status !== 'listed' && fields.status !== 'unlisted') return invalid('status must be listed or unlisted');
      const categoryId = fields.category_id ?? null;
      const category = typeof categoryId === 'number' ? getCategory(db, categoryId) : undefined;
      if (categoryId !== null && !category) return invalid('No such category');
      for (const name of ['duration', 'clips', 'pixel_width', 'pixel_height']) {
        if (fields[name] !== undefined && !isCount(fields[name])) return invalid(`${name} must be a whole number of 0 or more`);
      }

      // Each file must be a finished upload of the right kind.
      const uploaded = (value: unknown, mediaTypes: readonly number[]) => {
        if (typeof value !== 'string') return undefined;
        const file = getFileByUniqueId(db, value);
        return file && file.upload_status === UPLOAD_STATUS.SUCCESS && mediaTypes.includes(file.media_type) ? file : undefined;
      };
      const vnt = uploaded(fields.vnt_file_id, VNT_MEDIA_TYPES);
      if (!vnt) return invalid('vnt_file_id must be a finished VNT upload');
      const cover = uploaded(fields.cover_file_id, [MEDIA_TYPE.COVER_IMG]);
      if (!cover) return invalid('A cover image is required. cover_file_id must be a finished cover upload');
      const creationType = VNT_CREATION_TYPE[vnt.media_type];
      const previewOmitted = (fields.preview_file_id ?? null) === null;
      const preview = previewOmitted ? undefined : uploaded(fields.preview_file_id, [MEDIA_TYPE.VIDEO]);
      if (!previewOmitted && !preview) return invalid('preview_file_id must be a finished preview upload');

      if (category && !categoryTakes(category.creation_type, creationType)) {
        return fail(400, 'category_type_mismatch', `The category takes only creation_type ${category.creation_type} templates`);
      }
      const count = (name: string) => (isCount(fields[name]) ? (fields[name] as number) : null);
      const id = insertTemplate(db, {
        uuid: newId(),
        status: fields.status as 'listed' | 'unlisted' | undefined,
        title,
        description,
        tags,
        categoryId: categoryId as number | null,
        creationType,
        duration: count('duration'),
        clips: count('clips'),
        pixelWidth: count('pixel_width'),
        pixelHeight: count('pixel_height'),
        vntFileId: vnt.id,
        aiZipFileId: null,
        music: [],
        coverFileId: cover.id,
        previewFileId: preview?.id ?? null,
        // The CreateTemplateParam fields the app detail echoes; an admin
        // upload has no project parameters (params, frame, data_version).
        rawParam: { version: 1, creation_type: creationType },
      });
      return ok(toAdminTemplate(getTemplateById(db, id)!, config));
    },
  };
}
