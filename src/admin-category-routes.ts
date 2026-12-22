import type Database from 'better-sqlite3';
import { registerBulkRoutes } from './admin-bulk.js';
import type { FastifyPluginAsync } from 'fastify';

import { sendResult } from './admin-service/http.js';
import type { AdminService } from './admin-service/index.js';

// Category management; registered inside the admin scope, so its session
// and origin checks apply.
const adminCategoryRoutes: FastifyPluginAsync<{
  db: Database.Database;
  service: AdminService;
}> = async (app, { db, service }) => {
  registerBulkRoutes(app, db, 'category');
  const { categories } = service;

  app.get('/categories', async () => categories.list());

  app.post('/categories', async (request, reply) =>
    sendResult(reply, categories.create(request.body), 201),
  );

  // Declared before /categories/:id so "order" is never read as an id.
  app.put('/categories/order', async (request, reply) =>
    sendResult(reply, categories.reorder(request.body)),
  );

  app.patch<{ Params: { id: string } }>(
    '/categories/:id',
    async (request, reply) =>
      sendResult(reply, categories.update(request.params.id, request.body)),
  );

  app.delete<{ Params: { id: string } }>(
    '/categories/:id',
    async (request, reply) =>
      sendResult(reply, categories.delete(request.params.id), 204),
  );
};

export default adminCategoryRoutes;
