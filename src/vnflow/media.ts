import type { FastifyPluginAsync } from 'fastify';

import type { StoreContext } from '../context.js';
import { newId, newToken } from '../ids.js';
import { KeyedLock } from '../lock.js';
import {
  MEDIA_TYPE,
  UPLOAD_STATUS,
  expectedPartLength,
  fileNameFor,
  getFileByUniqueId,
  getUploadedFileByMd5,
  insertFile,
  type FileRow,
  setUploadStatus,
  uploadRef,
} from '../media.js';
import { fileUrl } from '../file-urls.js';
import { UploadTooLargeError, bareEtag, type StoredPart } from '../storage.js';
import { CODE, failure, success } from './response.js';

// S3 refuses more parts than this; the app sizes its parts to stay under it.
const MAX_PARTS = 10000;

// S3's smallest part, except the last. The app uses exactly this.
const MIN_S3_PART_SIZE = 5 * 1024 * 1024;

interface CreateMediaParam {
  file_md5?: string;
  media_type?: number;
  file_size?: number;
  is_multipart?: boolean;
  multipart_size?: number;
}

interface UploadCallbackParam {
  etags?: Array<{ part_index?: number; etag?: string }>;
  success?: boolean;
  is_cover_img?: boolean;
}

const MATERIAL_NOT_FOUND = failure(CODE.RESOURCE_NOT_FOUND, 'material not found');

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

// VN's media upload flow. Multipart
// parts go to presigned S3 URLs when the storage takes them directly, as in
// VN, and to the store's own upload URLs otherwise; form uploads
// always go to the store. Registered inside the Store key scope.
const mediaRoutes: FastifyPluginAsync<StoreContext> = async (app, { db, storage, config }) => {
  const publicUrl = config.publicUrl;
  const callbackBase = (uniqueId: string) => `${publicUrl}/vnflow/api/v1/user/media/${uniqueId}/upload`;
  // Callbacks and cover uploads for one media move files around; a retried
  // request must wait for the first instead of racing it.
  const lock = new KeyedLock();

  app.post('/media/new', async (request) => {
    const param = (request.body ?? {}) as CreateMediaParam;
    if (typeof param.file_md5 !== 'string' || param.file_md5 === '' || !isPositiveInteger(param.media_type)) {
      return failure(CODE.PARAMS_INVALID, 'file_md5 and media_type are required');
    }
    const mediaType = param.media_type;
    const fileSize = param.file_size ?? 0;
    if (fileSize > config.maxUploadBytes) {
      return failure(CODE.PARAMS_INVALID, `file_size exceeds the store's limit of ${config.maxUploadBytes} bytes`);
    }

    const uniqueId = newId();
    // Like VN, a file already uploaded with the same MD5 is reused,
    // except cover images and MP3s, which are always uploaded again.
    const existing =
      mediaType === MEDIA_TYPE.COVER_IMG || mediaType === MEDIA_TYPE.MP3 ? undefined : getUploadedFileByMd5(db, param.file_md5);
    if (existing) {
      insertFile(db, {
        uniqueId,
        mediaType,
        path: existing.path,
        size: existing.size,
        md5: existing.md5,
        uploadStatus: UPLOAD_STATUS.SUCCESS,
        uploadToken: newToken(),
      });
      return {
        code: CODE.MEDIA_HAS_UPLOADED,
        msg: 'media has uploaded',
        data: {
          cover_img_upload_endpoint: `${callbackBase(uniqueId)}/cover_img`,
          internal_id: uniqueId,
          file_key: fileUrl(config, existing.path),
        },
      };
    }

    const fileName = fileNameFor(uniqueId, mediaType);
    const uploadToken = newToken();
    const base = {
      file_key: fileUrl(config, fileName),
      internal_id: uniqueId,
      cover_img_upload_endpoint: `${callbackBase(uniqueId)}/cover_img`,
    };

    if (param.is_multipart) {
      const partSize = param.multipart_size;
      if (!isPositiveInteger(fileSize) || !isPositiveInteger(partSize)) {
        return failure(CODE.PARAMS_INVALID, 'invalid file size/multipart size');
      }
      const partNum = Math.ceil(fileSize / partSize);
      if (partNum > MAX_PARTS) return failure(CODE.PARAMS_INVALID, `at most ${MAX_PARTS} parts are allowed`);
      // S3 would accept every part and refuse to join them at the end.
      if (storage.kind === 's3' && partNum > 1 && partSize < MIN_S3_PART_SIZE) {
        return failure(CODE.PARAMS_INVALID, `multipart_size must be at least ${MIN_S3_PART_SIZE} bytes (5 MiB)`);
      }
      const uploadId = newId();
      const storageUploadId = await storage.beginMultipart({ stagingId: uniqueId, name: fileName });
      insertFile(db, {
        uniqueId,
        mediaType,
        path: fileName,
        size: fileSize,
        md5: param.file_md5,
        uploadStatus: UPLOAD_STATUS.INIT,
        uploadToken,
        multipartUploadId: uploadId,
        multipartPartSize: partSize,
        multipartPartNum: partNum,
        storageUploadId,
      });
      const endpoints: Record<string, string> = {};
      let expiresIn = storage.uploadExpireSeconds;
      if (storage.directUpload) {
        expiresIn = await storage.prepareDirectUpload();
        const ref = { stagingId: uniqueId, name: fileName, uploadId: storageUploadId };
        for (let part = 1; part <= partNum; part++) {
          endpoints[String(part)] = await storage.partUploadUrl(ref, part, expiresIn);
        }
      } else {
        for (let part = 1; part <= partNum; part++) {
          endpoints[String(part)] = `${publicUrl}/upload/part/${uniqueId}/${part}?token=${uploadToken}`;
        }
      }
      return success({
        ...base,
        multipart_info: {
          multipart_upload_endpoints: endpoints,
          part_num: partNum,
          upload_id: uploadId,
          expire: Math.floor(Date.now() / 1000) + expiresIn,
        },
        multipart_callback: `${callbackBase(uniqueId)}/callback`,
      });
    }

    insertFile(db, {
      uniqueId,
      mediaType,
      path: fileName,
      size: fileSize,
      md5: param.file_md5,
      uploadStatus: UPLOAD_STATUS.INIT,
      uploadToken,
    });
    return success({
      ...base,
      upload_endpoint: `${publicUrl}/upload/form/${uniqueId}`,
      form_data: { token: uploadToken },
      multipart_info: {},
      succ_callback: `${callbackBase(uniqueId)}/callback?success=1`,
      fail_callback: `${callbackBase(uniqueId)}/callback?success=0`,
    });
  });

  app.post<{ Params: { uniqueId: string }; Querystring: { success?: string } }>(
    '/media/:uniqueId/upload/callback',
    async (request) =>
      lock.run(request.params.uniqueId, async () => {
        const file = getFileByUniqueId(db, request.params.uniqueId);
        if (!file) return MATERIAL_NOT_FOUND;
        if (file.upload_status === UPLOAD_STATUS.SUCCESS) return success();

        const param = (request.body ?? {}) as UploadCallbackParam;
        // VN reads only the body; the query flag covers an app that
        // calls the success/fail URL without one.
        const succeeded = param.success ?? request.query.success === '1';
        if (!succeeded) {
          await storage.discard(uploadRef(file));
          setUploadStatus(db, file.id, UPLOAD_STATUS.FAIL);
          return success();
        }

        const ref = uploadRef(file);
        if (file.multipart_upload_id) {
          const parts = await partsComplete(file, param.etags ?? []);
          if (!parts) return failure(CODE.PARAMS_INVALID, 'param invalid');
          const size = await storage.completeMultipart(ref, parts, file.size);
          setUploadStatus(db, file.id, UPLOAD_STATUS.SUCCESS, size);
          return success();
        }

        if ((await storage.stagedWholeSize(ref)) === undefined) {
          return failure(CODE.PARAMS_INVALID, 'file has not been uploaded');
        }
        const size = await storage.commitWhole(ref);
        setUploadStatus(db, file.id, UPLOAD_STATUS.SUCCESS, size);
        return success();
      }),
  );

  // Every part 1..partNum must be listed once with the ETag storage
  // returned for it, as S3's CompleteMultipartUpload requires, and must hold
  // exactly its share of the file. Checked against what storage holds
  // (S3's ListParts), so an ETag need not be the part's MD5. Returns the
  // parts to join, or undefined.
  async function partsComplete(
    file: FileRow,
    etags: NonNullable<UploadCallbackParam['etags']>,
  ): Promise<Map<number, StoredPart> | undefined> {
    const partNum = file.multipart_part_num ?? 0;
    const byPart = new Map<number, string>();
    for (const item of etags) {
      if (!isPositiveInteger(item.part_index) || typeof item.etag !== 'string') return undefined;
      byPart.set(item.part_index, bareEtag(item.etag));
    }
    if (byPart.size !== partNum || etags.length !== partNum) return undefined;
    const stored = await storage.listParts(uploadRef(file));
    const parts = new Map<number, StoredPart>();
    for (let part = 1; part <= partNum; part++) {
      const record = stored.get(part);
      if (!record || record.etag !== byPart.get(part) || record.size !== expectedPartLength(file, part)) return undefined;
      parts.set(part, record);
    }
    return parts;
  }

  // The app may upload a video frame as a cover; kept as its own file next
  // to the media it belongs to. Nothing reads it yet.
  app.post<{ Params: { uniqueId: string } }>('/media/:uniqueId/upload/cover_img', async (request) => {
    const media = getFileByUniqueId(db, request.params.uniqueId);
    if (!media) return MATERIAL_NOT_FOUND;
    const upload = await request.file();
    if (!upload) return failure(CODE.PARAMS_INVALID, 'invalid file');
    const coverId = `${media.unique_id}_cover`;
    // Staged under its own id so concurrent uploads never share a file.
    const fileName = fileNameFor(coverId, MEDIA_TYPE.COVER_IMG);
    const ref = { stagingId: `${coverId}_${newId()}`, name: fileName, uploadId: null };
    try {
      await storage.stageWhole(ref, upload.file, config.maxUploadBytes);
    } catch (error) {
      if (error instanceof UploadTooLargeError) return failure(CODE.PARAMS_INVALID, error.message);
      throw error;
    }
    return lock.run(coverId, async () => {
      const size = await storage.commitWhole(ref);
      const existing = getFileByUniqueId(db, coverId);
      if (existing) {
        setUploadStatus(db, existing.id, UPLOAD_STATUS.SUCCESS, size);
      } else {
        insertFile(db, {
          uniqueId: coverId,
          mediaType: MEDIA_TYPE.COVER_IMG,
          path: fileName,
          size,
          md5: '',
          uploadStatus: UPLOAD_STATUS.SUCCESS,
          uploadToken: newToken(),
        });
      }
      return success();
    });
  });
};

export default mediaRoutes;
