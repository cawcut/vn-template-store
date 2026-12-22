import { softDeleteCategory } from './categories.js';
import type Database from 'better-sqlite3';
import type { FastifyInstance } from 'fastify';

export function parseBatchIds(value: unknown): number[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > 1000)
    return undefined;
  if (value.some((id) => !Number.isSafeInteger(id) || id <= 0))
    return undefined;
  return new Set(value).size === value.length ? value : undefined;
}

// The table name is chosen by code, never request input. Validate every row
// before writing so a batch cannot partially succeed.
export function registerBulkRoutes(
  app: FastifyInstance,
  db: Database.Database,
  table: 'collection' | 'banner' | 'category' | 'template',
) {
  const path = table === 'category' ? '/categories' : `/${table}s`;
  const exists = (ids: number[]) =>
    ids.every((id) =>
      db
        .prepare(`SELECT id FROM ${table} WHERE id = ? AND deleted_at IS NULL`)
        .get(id),
    );
  if (table !== 'template')
    app.patch<{
      Body: { ids?: unknown; visible?: unknown; featured?: unknown };
    }>(`${path}/bulk`, async (request, reply) => {
      const body = request.body ?? {};
      const ids = parseBatchIds(body.ids);
      const fields =
        table === 'collection'
          ? (['visible', 'featured'] as const)
          : (['visible'] as const);
      const changes = fields.filter((field) => body[field] !== undefined);
      if (
        !ids ||
        !changes.length ||
        changes.some((field) => typeof body[field] !== 'boolean')
      ) {
        return reply.code(400).send({
          error: 'invalid_batch',
          message:
            'Provide unique positive ids (up to 1000) and boolean changes',
        });
      }
      const saved = db.transaction(() => {
        if (!exists(ids)) return false;
        for (const field of changes) {
          const update = db.prepare(
            `UPDATE ${table} SET ${field} = ?, updated_at = ? WHERE id = ?`,
          );
          for (const id of ids)
            update.run(body[field] ? 1 : 0, new Date().toISOString(), id);
        }
        return true;
      })();
      if (!saved)
        return reply.code(404).send({
          error: 'not_found',
          message: 'Some selected items no longer exist. Reload the list.',
        });
      return reply.code(204).send();
    });
  app.post<{ Body: { ids?: unknown } }>(
    `${path}/bulk-delete`,
    async (request, reply) => {
      const ids = parseBatchIds(request.body?.ids);
      if (!ids)
        return reply.code(400).send({
          error: 'invalid_batch',
          message: 'Provide unique positive ids (up to 1000)',
        });
      const saved = db.transaction(() => {
        if (!exists(ids)) return false;
        const update = db.prepare(
          `UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ?`,
        );
        const now = new Date().toISOString();
        for (const id of ids) {
          if (table === 'category') softDeleteCategory(db, id);
          else update.run(now, now, id);
        }
        return true;
      })();
      if (!saved)
        return reply.code(404).send({
          error: 'not_found',
          message: 'Some selected items no longer exist. Reload the list.',
        });
      return reply.code(204).send();
    },
  );
}
