import type { FastifyPluginAsync } from 'fastify';
import type { StoreContext } from './context.js';
import { registerBulkRoutes } from './admin-bulk.js';
import {
  bannerView,
  listBanners,
  saveBanner,
  type BannerChanges,
} from './banners.js';
import { getCollection } from './collections.js';
import { getTemplateById } from './templates.js';
import { MEDIA_TYPE, UPLOAD_STATUS, getFileByUniqueId } from './media.js';
import { parseId } from './ids.js';

const adminBannerRoutes: FastifyPluginAsync<StoreContext> = async (
  app,
  { db, config },
) => {
  registerBulkRoutes(app, db, 'banner');
  const view = () =>
    listBanners(db).map((row) => bannerView(row, config));
  app.get('/banners', async () => ({ items: view() }));
  app.put<{ Body: { ids?: unknown } }>(
    '/banners/order',
    async (request, reply) => {
      const ids = request.body?.ids;
      const existing = listBanners(db).map((row) => row.id);
      if (
        !Array.isArray(ids) ||
        ids.length !== existing.length ||
        new Set(ids).size !== ids.length ||
        !existing.every((id) => ids.includes(id))
      ) {
        return reply.code(400).send({
          error: 'invalid_order',
          message: 'ids must list every banner exactly once. Reload the list.',
        });
      }
      db.transaction(() => {
        const update = db.prepare(
          'UPDATE banner SET sort_order = ?, updated_at = ? WHERE id = ?',
        );
        ids.forEach((id, index) =>
          update.run(index + 1, new Date().toISOString(), id),
        );
      })();
      return { items: view() };
    },
  );
  for (const method of ['POST', 'PATCH'] as const) {
    app.route<{ Params: { id?: string }; Body: Record<string, unknown> }>({
      method,
      url: method === 'POST' ? '/banners' : '/banners/:id',
      handler: async (request, reply) => {
        const id =
          request.params.id === undefined
            ? undefined
            : parseId(request.params.id);
        const current =
          id === undefined
            ? undefined
            : listBanners(db).find((row) => row.id === id);
        if (method === 'PATCH' && !current)
          return reply
            .code(404)
            .send({ error: 'not_found', message: 'Banner not found' });
        const body = request.body;
        const invalid = (message: string) =>
          reply.code(400).send({ error: 'invalid_banner', message });
        if (!body || typeof body !== 'object' || Array.isArray(body))
          return invalid('Send a JSON object');
        const changes: BannerChanges = {};
        for (const [field, max] of [
          ['title', 128],
          ['description', 512],
          ['button_text', 64],
        ] as const) {
          if (
            body[field] === undefined &&
            !(method === 'POST' && field === 'title')
          )
            continue;
          const text = body[field];
          if (
            typeof text !== 'string' ||
            [...text.trim()].length > max ||
            (field === 'title' && !text.trim())
          )
            return invalid(
              `${field} must contain ${field === 'title' ? '1' : '0'} to ${max} characters`,
            );
          changes[field] = text.trim();
        }
        if (body.visible !== undefined) {
          if (typeof body.visible !== 'boolean')
            return invalid('visible must be boolean');
          changes.visible = body.visible ? 1 : 0;
        }
        if (body.image_file_id !== undefined || method === 'POST') {
          const file =
            typeof body.image_file_id === 'string'
              ? getFileByUniqueId(db, body.image_file_id)
              : undefined;
          if (
            !file ||
            file.media_type !== MEDIA_TYPE.COVER_IMG ||
            file.upload_status !== UPLOAD_STATUS.SUCCESS
          )
            return invalid('image_file_id must be a finished image upload');
          changes.image_file_id = file.id;
        }
        const targetType =
          body.target_type === undefined
            ? current?.target_type
            : body.target_type;
        const targetId =
          body.target_id === undefined ? current?.target_id : body.target_id;
        if (
          (targetType !== 'collection' && targetType !== 'template') ||
          !Number.isSafeInteger(targetId) ||
          Number(targetId) <= 0
        )
          return invalid('Select a collection or template target');
        const target =
          targetType === 'collection'
            ? getCollection(db, Number(targetId))
            : getTemplateById(db, Number(targetId));
        if (!target) return invalid('Target not found');
        changes.target_type = targetType;
        changes.target_id = Number(targetId);
        const savedId = saveBanner(db, changes, current?.id);
        return reply
          .code(method === 'POST' ? 201 : 200)
          .send(view().find((row) => row.id === savedId));
      },
    });
  }
  app.delete<{ Params: { id: string } }>(
    '/banners/:id',
    async (request, reply) => {
      const id = parseId(request.params.id);
      if (
        !id ||
        !db
          .prepare(
            'UPDATE banner SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
          )
          .run(new Date().toISOString(), new Date().toISOString(), id).changes
      ) {
        return reply
          .code(404)
          .send({ error: 'not_found', message: 'Banner not found' });
      }
      return reply.code(204).send();
    },
  );
};
export default adminBannerRoutes;
