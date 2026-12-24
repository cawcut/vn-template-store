import type { FastifyPluginAsync } from 'fastify';
import type { Readable } from 'node:stream';

import { sendResult } from './admin-service/http.js';
import type { AdminService } from './admin-service/index.js';

// Admin uploads and template creation (Workflow imports included); registered inside the admin scope,
// so its session and origin checks apply.
const adminUploadRoutes: FastifyPluginAsync<{ service: AdminService }> = async (app, { service }) => {
  const { uploads } = service;

  app.get('/uploads/limits', async () => uploads.limits());

  app.post('/uploads', async (request, reply) => sendResult(reply, await uploads.create(request.body), 201));

  // Parts arrive as raw bodies of any (or no) content type.
  await app.register(async (parts) => {
    parts.removeAllContentTypeParsers();
    parts.addContentTypeParser('*', (_request, payload, done) => done(null, payload));

    parts.put<{ Params: { uploadId: string; part: string } }>('/uploads/:uploadId/parts/:part', async (request, reply) => {
      const declared = request.headers['content-length'];
      const contentLength = declared === undefined ? undefined : Number(declared);
      const result = await uploads.writePart(request.params.uploadId, request.params.part, contentLength, request.body as Readable);
      return sendResult(reply, result, 204);
    });
  });

  app.post<{ Params: { uploadId: string } }>('/uploads/:uploadId/complete', async (request, reply) =>
    sendResult(reply, await uploads.complete(request.params.uploadId)),
  );

  app.post('/templates', async (request, reply) => sendResult(reply, uploads.publishTemplate(request.body), 201));

  // Workflow templates: created from uploads, or imported from VN by the
  // link a CawCut QR code carries.
  app.post('/templates/workflow', async (request, reply) => sendResult(reply, await service.workflow.create(request.body), 201));
  app.post('/templates/import/preview', async (request, reply) => sendResult(reply, await service.workflow.preview(request.body)));
  app.post('/templates/import', async (request, reply) => sendResult(reply, await service.workflow.importTemplate(request.body), 201));
};

export default adminUploadRoutes;
