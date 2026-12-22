import type Database from 'better-sqlite3';
import type { FastifyPluginAsync } from 'fastify';

import { registerBulkRoutes } from './admin-bulk.js';
import { sendResult } from './admin-service/http.js';
import type { AdminService } from './admin-service/index.js';

// Collection management; registered inside the admin scope, so its session
// and origin checks apply.
const adminCollectionRoutes: FastifyPluginAsync<{ db: Database.Database; service: AdminService }> = async (
  app,
  { db, service },
) => {
  registerBulkRoutes(app, db, 'collection');
  const { collections } = service;

  app.get('/collections', async () => collections.list());

  app.post('/collections', async (request, reply) => sendResult(reply, collections.create(request.body), 201));

  // Declared before /collections/:id so "order" is never read as an id.
  app.put('/collections/order', async (request, reply) => sendResult(reply, collections.reorder(request.body)));

  app.patch<{ Params: { id: string } }>('/collections/:id', async (request, reply) =>
    sendResult(reply, collections.update(request.params.id, request.body)),
  );

  // The collection's templates in collection order, listed or not.
  app.get<{ Params: { id: string } }>('/collections/:id/templates', async (request, reply) =>
    sendResult(reply, collections.templates(request.params.id, request.query as object)),
  );

  app.put<{ Params: { id: string } }>('/collections/:id/sort', async (request, reply) =>
    sendResult(reply, collections.sort(request.params.id, request.body), 204),
  );

  app.delete<{ Params: { id: string } }>('/collections/:id', async (request, reply) =>
    sendResult(reply, collections.delete(request.params.id), 204),
  );
};

export default adminCollectionRoutes;
