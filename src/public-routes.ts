import { TemplateUsesCache } from './template-uses-cache.js';
import { SearchCache } from './search-cache.js';
import { stableSlug, detailPath } from './showcase-paths.js';
import { getPresentation } from './showcase-presentation.js';
import { tagRoutes } from './tags.js';
import type { FastifyPluginAsync } from 'fastify';

import type { StoreContext } from './context.js';
import { parseId } from './ids.js';
import { parsePaging } from './paging.js';
import { getSettings } from './settings.js';
import { listPublicCategories } from './categories.js';
import {
  getPublicCollection,
  getPublicCollectionByName,
  getPublicCollectionByUuid,
  listPublicCollections,
} from './collections.js';
import {
  toPublicCollection,
  toTemplateDetail,
  toTemplateSummary,
} from './showcase.js';
import {
  CREATION_TYPES_TEXT,
  countListedTemplates,
  countSearchedTemplates,
  getListedTemplateById,
  listListedTemplates,
  parseCreationTypeFilter,
  searchListedTemplates,
} from './templates.js';

import { listPublicBanners } from './banners.js';

const SEARCH_MAX_LENGTH = 64;
const COLLECTION_NOT_FOUND = {
  error: 'not_found',
  message: 'Collection not found',
};
const INVALID_COLLECTION = {
  error: 'invalid_collection',
  message: 'collection_id must be an id',
};

// An optional category or collection filter; null when the value is not an
// id.
function parseIdParam(value: unknown): number | undefined | null {
  if (value === undefined || value === '') return undefined;
  return typeof value === 'string' ? (parseId(value) ?? null) : null;
}

const INVALID_CREATION_TYPE = { error: 'invalid_creation_type', message: `creation_type must be ${CREATION_TYPES_TEXT}` };

// Data for the public showcase pages. Only listed, undeleted templates.
const publicRoutes: FastifyPluginAsync<StoreContext> = async (
  app,
  { db, config },
) => {
  const collectionView = (row: Parameters<typeof toPublicCollection>[0]) => ({ ...toPublicCollection(row, config), slug: stableSlug(db, 'collection', row.id, row.name) });
  const summary = (row: Parameters<typeof toTemplateSummary>[0]) => ({ ...toTemplateSummary(row, config), path: detailPath(row.id, stableSlug(db, 'template', row.id, row.title)) });
  const searchCache = new SearchCache<unknown>(config.showcase?.cacheCapacity, config.showcase?.cacheTtlMs);
  let searchRevision = -1;
  // An optional collection_id: undefined without one, null when it is not an
  // id, false when visitors cannot see that collection.
  const findCollection = (value: unknown) => {
    const id = parseIdParam(value);
    if (id === undefined || id === null) return id;
    return getPublicCollection(db, id) ?? false;
  };

  const usesCache = new TemplateUsesCache(config.showcase?.usesTtlMs);
  let usesEpoch = -1;
  app.get<{ Querystring: { ids?: string } }>(
    '/templates/uses',
    async (request, reply) => {
      const value = request.query.ids;
      if (
        typeof value !== 'string' ||
        value.length > 2000 ||
        !/^[1-9]\d*(?:,[1-9]\d*){0,99}$/.test(value)
      )
        return reply
          .code(400)
          .send({
            error: 'invalid_ids',
            message: 'Give up to 100 positive template ids',
          });
      const ids = [...new Set(value.split(',').map(Number))];
      if (ids.some((id) => !Number.isSafeInteger(id)))
        return reply
          .code(400)
          .send({
            error: 'invalid_ids',
            message: 'Template ids must be safe integers',
          });
      const epoch = (
        db.prepare('SELECT epoch FROM showcase_cache WHERE id=1').get() as {
          epoch: number;
        }
      ).epoch;
      if (epoch !== usesEpoch) {
        usesCache.clear();
        usesEpoch = epoch;
      }
      const result = usesCache.get(
        ids,
        (missing) =>
          db
            .prepare(
              `SELECT id, apply_num FROM template WHERE id IN (${missing.map(() => '?').join(',')}) AND status='listed' AND deleted_at IS NULL`,
            )
            .all(...missing) as { id: number; apply_num: number }[],
      );
      return reply.header('Cache-Control', 'no-store').send(result);
    },
  );

  app.get('/banners', async () => ({
    items: listPublicBanners(db, config),
  }));

  await app.register(tagRoutes(db));

  app.get('/store', async (_request, reply) => {
    const { seo: _seo, ...footer } = getPresentation(db);
    const settings = getSettings(db);
    return reply.header('Cache-Control', 'no-store').send({
      store_name: settings.storeName,
      site_language: settings.siteLanguage,
      ...footer,
    });
  });

  // creation_type keeps the categories of that type or of any type.
  app.get<{ Querystring: { creation_type?: string } }>('/categories', async (request, reply) => {
    const creationType = parseCreationTypeFilter(request.query.creation_type);
    if (creationType === null) return reply.code(400).send(INVALID_CREATION_TYPE);
    return {
      items: listPublicCategories(db, creationType ?? null).map((row) => ({
        id: row.id,
        name: row.name,
        icon: row.icon,
        slug: stableSlug(db, 'category', row.id, row.name),
        creation_type: row.creation_type,
        template_count: row.template_count,
      })),
    };
  });

  // featured=1 keeps only the collections picked for the home page.
  app.get<{ Querystring: { featured?: string } }>(
    '/collections',
    async (request) => ({
      items: listPublicCollections(db, {
        featured: request.query.featured === '1',
      }).map(collectionView),
    }),
  );

  app.get<{ Querystring: { name?: string } }>('/collections/by-name', async (request, reply) => {
    const name = request.query.name;
    const slug = typeof name === 'string' ? db.prepare("SELECT resource_key FROM showcase_slug WHERE kind='collection' AND slug=?").get(name) as { resource_key: string } | undefined : undefined;
    const row = slug ? getPublicCollection(db, Number(slug.resource_key)) : typeof name === 'string' ? getPublicCollectionByName(db, name) : undefined;
    if (!row) return reply.code(404).send(COLLECTION_NOT_FOUND);
    return collectionView(row);
  });

  app.get<{ Params: { id: string } }>(
    '/collections/:id',
    async (request, reply) => {
      const id = parseId(request.params.id);
      const row = id === undefined ? undefined : getPublicCollection(db, id);
      if (!row) return reply.code(404).send(COLLECTION_NOT_FOUND);
      return collectionView(row);
    },
  );

  // For share links, like the template's lookup by uuid.
  app.get<{ Params: { uuid: string } }>(
    '/collections/uuid/:uuid',
    async (request, reply) => {
      const row = getPublicCollectionByUuid(db, request.params.uuid);
      if (!row) return reply.code(404).send(COLLECTION_NOT_FOUND);
      return collectionView(row);
    },
  );

  app.get<{
    Querystring: {
      page?: string;
      page_size?: string;
      category_id?: string;
      collection_id?: string;
      creation_type?: string;
    };
  }>('/templates', async (request, reply) => {
    const categoryId = parseIdParam(request.query.category_id);
    if (categoryId === null)
      return reply.code(400).send({
        error: 'invalid_category',
        message: 'category_id must be an id',
      });
    const collection = findCollection(request.query.collection_id);
    if (collection === null) return reply.code(400).send(INVALID_COLLECTION);
    if (collection === false) return reply.code(404).send(COLLECTION_NOT_FOUND);
    const creationType = parseCreationTypeFilter(request.query.creation_type);
    if (creationType === null) return reply.code(400).send(INVALID_CREATION_TYPE);
    const filter = { categoryId, collection, creationType };
    const paging = parsePaging(request.query);
    return {
      items: listListedTemplates(
        db,
        filter,
        paging.offset,
        paging.pageSize,
      ).map(summary),
      page: paging.page,
      page_size: paging.pageSize,
      total: countListedTemplates(db, filter),
    };
  });

  // Keyword search (q) over title, description and tags, and tag filter.
  app.get<{
    Querystring: {
      q?: string;
      tag?: string;
      category_id?: string;
      collection_id?: string;
      creation_type?: string;
      page?: string;
      page_size?: string;
    };
  }>('/templates/search', async (request, reply) => {
    // A repeated parameter arrives as an array; only one value is allowed.
    const { q: rawQ, tag: rawTag } = request.query as {
      q?: unknown;
      tag?: unknown;
    };
    if (
      (rawQ !== undefined && typeof rawQ !== 'string') ||
      (rawTag !== undefined && typeof rawTag !== 'string')
    ) {
      return reply.code(400).send({
        error: 'invalid_search',
        message: 'Give q and tag at most once',
      });
    }
    const q = (rawQ ?? '').trim();
    const tag = (rawTag ?? '').trim();
    if (!q && !tag)
      return reply
        .code(400)
        .send({ error: 'invalid_search', message: 'Give q or tag' });
    if (
      [...q].length > SEARCH_MAX_LENGTH ||
      [...tag].length > SEARCH_MAX_LENGTH
    ) {
      return reply.code(400).send({
        error: 'invalid_search',
        message: `Search text is at most ${SEARCH_MAX_LENGTH} characters`,
      });
    }
    const categoryId = parseIdParam(request.query.category_id);
    if (categoryId === null)
      return reply.code(400).send({
        error: 'invalid_category',
        message: 'category_id must be an id',
      });
    const collection = findCollection(request.query.collection_id);
    if (collection === null) return reply.code(400).send(INVALID_COLLECTION);
    if (collection === false) return reply.code(404).send(COLLECTION_NOT_FOUND);
    const creationType = parseCreationTypeFilter(request.query.creation_type);
    if (creationType === null) return reply.code(400).send(INVALID_CREATION_TYPE);
    const search = {
      creationType,
      q: q || undefined,
      tag: tag || undefined,
      categoryId,
      collection,
    };
    const paging = parsePaging(request.query);
    const revision = (db.prepare('SELECT epoch AS version FROM showcase_cache WHERE id=1').get() as { version: number }).version;
    if (revision !== searchRevision) { searchRevision = revision; searchCache.clear(); }
    const key = JSON.stringify([q, tag, categoryId, collection && collection.id, creationType, paging.page, paging.pageSize]);
    return searchCache.get(key, () => ({
      items: searchListedTemplates(db, search, paging.offset, paging.pageSize).map(summary),
      page: paging.page, page_size: paging.pageSize, total: countSearchedTemplates(db, search),
    }));
  });

  app.get<{ Params: { id: string } }>(
    '/templates/:id',
    async (request, reply) => {
      const id = parseId(request.params.id);
      const row = id === undefined ? undefined : getListedTemplateById(db, id);
      if (!row)
        return reply
          .code(404)
          .send({ error: 'not_found', message: 'Template not found' });
      return { ...toTemplateDetail(row, config), path: detailPath(row.id, stableSlug(db, 'template', row.id, row.title)) };
    },
  );
};

export default publicRoutes;
