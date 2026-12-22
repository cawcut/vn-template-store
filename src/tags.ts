import { SearchCache } from "./search-cache.js";
import type Database from "better-sqlite3";
import type { FastifyPluginAsync } from "fastify";

export function listTags(
  db: Database.Database,
  q: string,
  limit: number,
  admin = false,
) {
  return db
    .prepare(
      `
    SELECT '#' || MIN(ltrim(trim(j.value), '#')) AS name,
           COUNT(DISTINCT t.id) AS template_count
    FROM template t, json_each(t.tags) j
    WHERE t.deleted_at IS NULL ${admin ? "" : "AND t.status = 'listed'"}
      AND length(ltrim(trim(j.value), '#')) > 0
      AND instr(unicode_lower(ltrim(trim(j.value), '#')), @q) > 0
    GROUP BY unicode_lower(ltrim(trim(j.value), '#'))
    ORDER BY template_count DESC, unicode_lower(name) ASC
    LIMIT @limit
  `,
    )
    .all({ q: q.trim().replace(/^#+/, "").toLowerCase(), limit });
}

export function tagRoutes(
  db: Database.Database,
  admin = false,
): FastifyPluginAsync {
  return async (app) => {
    const cache = new SearchCache<ReturnType<typeof listTags>>();
    let epoch = -1;
    app.get<{ Querystring: { q?: string; limit?: string } }>(
      "/tags",
      async (request, reply) => {
        const { q = "", limit = "8" } = request.query;
        const count = Number(limit);
        if (
          typeof q !== "string" ||
          [...q].length > 64 ||
          typeof limit !== "string" ||
          !Number.isInteger(count) ||
          count < 1 ||
          count > 50
        )
          return reply
            .code(400)
            .send({
              error: "invalid_search",
              message: "Give q up to 64 characters and limit from 1 to 50",
            });
        if (admin) return { items: listTags(db, q, count, true) };
        const current = (db.prepare("SELECT epoch FROM showcase_cache WHERE id=1").get() as { epoch: number }).epoch;
        if (current !== epoch) {
          cache.clear();
          epoch = current;
        }
        return { items: cache.get(JSON.stringify([q, count]), () => listTags(db, q, count)) };
      },
    );
  };
}
