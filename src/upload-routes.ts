import type { FastifyPluginAsync } from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import type { Readable } from 'node:stream';

import type { StoreContext } from './context.js';
import { UPLOAD_STATUS, expectedPartLength, getFileByUniqueId, uploadExpired, uploadRef, type FileRow } from './media.js';
import { LengthRequiredError, UploadTooLargeError } from './storage.js';

function tokenMatches(file: FileRow, token: unknown): boolean {
  if (typeof token !== 'string') return false;
  const expected = Buffer.from(file.upload_token);
  const actual = Buffer.from(token);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// An upload URL works only while its file is waiting for data, and no
// longer than the expiry media/new advertised.
function pendingFile(context: StoreContext, uniqueId: string, token: unknown): FileRow | undefined {
  const file = getFileByUniqueId(context.db, uniqueId);
  if (!file || file.upload_status !== UPLOAD_STATUS.INIT || !tokenMatches(file, token)) return undefined;
  if (uploadExpired(file, context.storage.uploadExpireSeconds)) return undefined;
  return file;
}

// The upload URLs media/new hands out in place of S3's: a browser-style form
// POST (form_data fields, then `file`) and one PUT per multipart part. They
// carry their own one-off token instead of the Store key, as S3's presigned
// URLs do. Responses mimic S3: 204 for the form, 200 + ETag for a part.
const uploadRoutes: FastifyPluginAsync<StoreContext> = async (app, context) => {
  const { storage, config } = context;

  app.post<{ Params: { uniqueId: string } }>('/form/:uniqueId', async (request, reply) => {
    const upload = await request.file();
    if (!upload) return reply.code(400).send({ error: 'missing file' });
    const token = (upload.fields.token as { value?: unknown } | undefined)?.value;
    const file = pendingFile(context, request.params.uniqueId, token);
    if (!file || file.multipart_upload_id) {
      upload.file.resume();
      return reply.code(403).send({ error: 'invalid or expired upload URL' });
    }
    try {
      await storage.stageWhole(uploadRef(file), upload.file, config.maxUploadBytes);
    } catch (error) {
      if (error instanceof UploadTooLargeError) return reply.code(413).send({ error: error.message });
      throw error;
    }
    if (upload.file.truncated) {
      await storage.discard(uploadRef(file));
      return reply.code(413).send({ error: 'upload too large' });
    }
    return reply.code(204).send();
  });

  // Parts arrive as raw bodies of any (or no) content type.
  await app.register(async (parts) => {
    parts.removeAllContentTypeParsers();
    parts.addContentTypeParser('*', (_request, payload, done) => done(null, payload));

    parts.put<{ Params: { uniqueId: string; partNumber: string }; Querystring: { token?: string } }>(
      '/part/:uniqueId/:partNumber',
      async (request, reply) => {
        const file = pendingFile(context, request.params.uniqueId, request.query.token);
        const partNumber = Number(request.params.partNumber);
        if (
          !file ||
          !file.multipart_upload_id ||
          !Number.isInteger(partNumber) ||
          partNumber < 1 ||
          partNumber > (file.multipart_part_num ?? 0)
        ) {
          return reply.code(403).send({ error: 'invalid or expired upload URL' });
        }
        // No part may run into the next one (or past the end of the file);
        // a short part is caught by the callback.
        const maxBytes = expectedPartLength(file, partNumber);
        const declared = request.headers['content-length'];
        const length = declared === undefined ? undefined : Number(declared);
        if ((length ?? 0) > maxBytes) {
          return reply.code(413).send({ error: `part exceeds ${maxBytes} bytes` });
        }
        const offset = (partNumber - 1) * (file.multipart_part_size ?? 0);
        try {
          const { etag } = await storage.writePart(uploadRef(file), partNumber, offset, request.body as Readable, length, maxBytes);
          return reply.header('ETag', `"${etag}"`).code(200).send();
        } catch (error) {
          if (error instanceof UploadTooLargeError) return reply.code(413).send({ error: error.message });
          if (error instanceof LengthRequiredError) return reply.code(411).send({ error: error.message });
          throw error;
        }
      },
    );
  });
};

export default uploadRoutes;
