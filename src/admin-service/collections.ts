import { parseTemplateSort } from './table-sort.js';
import type Database from 'better-sqlite3';

import {
  COLLECTION_LIMITS,
  collectionNameTaken,
  countCollectionMembers,
  getCollection,
  insertCollection,
  listCollectionsForAdmin,
  reorderCollections,
  saveCollectionTemplateOrder,
  softDeleteCollection,
  updateCollection,
  type CollectionChanges,
  type CollectionRow,
} from '../collections.js';
import type { Config } from '../config.js';
import { MEDIA_TYPE, UPLOAD_STATUS, getFileByUniqueId } from '../media.js';
import { parsePaging } from '../paging.js';
import { toAdminCollection, toAdminTemplate } from '../showcase.js';
import { countCollectionTemplatesForAdmin, listCollectionTemplatesForAdmin, type TemplateStatus } from '../templates.js';
import { fail, field, ok, toId, type Problem } from './result.js';
import { INVALID_STATUS, isStatus, parseCategoryFilter } from './templates.js';

const NOT_FOUND = fail(404, 'not_found', 'Collection not found');
const DUPLICATE = fail(400, 'duplicate_collection', 'A collection with this name exists');

// Validates a create or update body; image file_ids become file row ids.
function parseCollection(db: Database.Database, body: unknown, creating: boolean): CollectionChanges | Problem {
  const invalid = (message: string): Problem => ({ status: 400, error: 'invalid_collection', message });
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return invalid('Send a JSON object');
  const fields = body as Record<string, unknown>;
  const changes: CollectionChanges = {};

  if (fields.name !== undefined || creating) {
    const name = typeof fields.name === 'string' ? fields.name.trim() : '';
    if (!name || [...name].length > COLLECTION_LIMITS.NAME) return invalid(`name must be 1 to ${COLLECTION_LIMITS.NAME} characters`);
    changes.name = name;
  }
  if (fields.keyword !== undefined || creating) {
    const keyword = typeof fields.keyword === 'string' ? fields.keyword.trim() : '';
    if (!keyword || [...keyword].length > COLLECTION_LIMITS.KEYWORD || keyword.includes(',')) {
      return invalid(`keyword must be 1 to ${COLLECTION_LIMITS.KEYWORD} characters without a comma`);
    }
    changes.keyword = keyword;
  }
  if (fields.description !== undefined) {
    if (typeof fields.description !== 'string') return invalid('description must be a string');
    const description = fields.description.trim();
    if ([...description].length > COLLECTION_LIMITS.DESCRIPTION) {
      return invalid(`description must be at most ${COLLECTION_LIMITS.DESCRIPTION} characters`);
    }
    changes.description = description;
  }
  if (fields.long_description !== undefined) {
    if (typeof fields.long_description !== 'string' || fields.long_description.length > COLLECTION_LIMITS.LONG_DESCRIPTION) return invalid('long_description must be a string of at most 4096 characters');
    changes.long_description = fields.long_description.trim();
  }
  for (const flag of ['visible', 'featured'] as const) {
    if (fields[flag] === undefined) continue;
    if (typeof fields[flag] !== 'boolean') return invalid(`${flag} must be true or false`);
    changes[flag] = fields[flag];
  }
  for (const [name, key] of [
    ['cover_file_id', 'coverFileId'],
    ['banner_file_id', 'bannerFileId'],
  ] as const) {
    const value = fields[name];
    if (value === undefined) continue;
    if (value === null) {
      changes[key] = null;
      continue;
    }
    const file = typeof value === 'string' ? getFileByUniqueId(db, value) : undefined;
    if (!file || file.upload_status !== UPLOAD_STATUS.SUCCESS || file.media_type !== MEDIA_TYPE.COVER_IMG) {
      return { status: 400, error: 'invalid_image', message: `${name} must be a finished cover upload` };
    }
    changes[key] = file.id;
  }
  return changes;
}

function isProblem(value: CollectionChanges | Problem): value is Problem {
  return 'error' in value;
}

export interface CollectionTemplateQuery {
  sort_by?: unknown;
  sort_direction?: unknown;
  page?: unknown;
  page_size?: unknown;
  status?: unknown;
  q?: unknown;
  category_id?: unknown;
}

// Collections, including hidden ones, and their manual template order.
export function createCollectionService(db: Database.Database, config: Config) {
  const view = (row: CollectionRow) => toAdminCollection(row, config);
  const list = () => ({ items: listCollectionsForAdmin(db).map(view) });
  const find = (id: unknown) => {
    const collectionId = toId(id);
    return collectionId === undefined ? undefined : getCollection(db, collectionId);
  };

  return {
    list,

    create(body: unknown) {
      const changes = parseCollection(db, body, true);
      if (isProblem(changes)) return { ok: false as const, problem: changes };
      if (collectionNameTaken(db, changes.name!)) return DUPLICATE;
      const id = insertCollection(db, { ...changes, name: changes.name!, keyword: changes.keyword! });
      return ok(view(getCollection(db, id)!));
    },

    // body.ids must list every collection exactly once.
    reorder(body: unknown) {
      const ids = field(body, 'ids');
      const existing = listCollectionsForAdmin(db).map((collection) => collection.id);
      const valid =
        Array.isArray(ids) &&
        ids.every((id) => typeof id === 'number') &&
        new Set(ids).size === ids.length &&
        ids.length === existing.length &&
        existing.every((id) => ids.includes(id));
      if (!valid) return fail(400, 'invalid_order', 'ids must list every collection exactly once');
      reorderCollections(db, ids as number[]);
      return ok(list());
    },

    update(id: unknown, body: unknown) {
      const collection = find(id);
      if (!collection) return NOT_FOUND;
      const changes = parseCollection(db, body, false);
      if (isProblem(changes)) return { ok: false as const, problem: changes };
      if (changes.name && collectionNameTaken(db, changes.name, collection.id)) return DUPLICATE;
      updateCollection(db, collection.id, changes);
      return ok(view(getCollection(db, collection.id)!));
    },

    // The collection's templates in collection order, listed or not, each
    // marked with whether the admin has sorted it.
    templates(id: unknown, query: CollectionTemplateQuery) {
      const collection = find(id);
      if (!collection) return NOT_FOUND;
      if (query.status !== undefined && !isStatus(query.status)) return INVALID_STATUS;
      if (query.q !== undefined && typeof query.q !== 'string') {
        return fail(400, 'invalid_query', 'q must be a string');
      }
      const category = parseCategoryFilter(query.category_id);
      if (category === null) {
        return fail(400, 'invalid_category', 'category_id must be an id or none');
      }
      const sorting = parseTemplateSort(query);
      if (!sorting) return fail(400, 'invalid_sort', 'Invalid sort column or direction');
      const filter = { ...sorting, q: (query.q as string | undefined)?.trim(), category };
      const status = query.status as TemplateStatus | undefined;
      const paging = parsePaging(query as { page?: string; page_size?: string }, 200);
      const rows = listCollectionTemplatesForAdmin(db, collection, status, paging.offset, paging.pageSize, filter);
      return ok({
        items: rows.map((row) => ({ ...toAdminTemplate(row, config), sorted: row.sorted === 1 })),
        page: paging.page,
        page_size: paging.pageSize,
        total: countCollectionTemplatesForAdmin(db, collection, status, filter),
      });
    },

    // Replaces the manual order: listed templates take their position, the
    // rest of the collection becomes unsorted. Every id must be a template
    // the collection holds now.
    sort(id: unknown, body: unknown) {
      const collection = find(id);
      if (!collection) return NOT_FOUND;
      const templateIds = field(body, 'template_ids');
      const valid =
        Array.isArray(templateIds) &&
        templateIds.every((templateId) => typeof templateId === 'number' && Number.isInteger(templateId)) &&
        new Set(templateIds).size === templateIds.length &&
        countCollectionMembers(db, collection, templateIds as number[]) === templateIds.length;
      if (!valid) return fail(400, 'invalid_sort', 'template_ids must list templates of this collection at most once');
      saveCollectionTemplateOrder(db, collection.id, templateIds as number[]);
      return ok(undefined);
    },

    // Soft delete; there is no way back.
    delete(id: unknown) {
      const collectionId = toId(id);
      if (collectionId === undefined || !softDeleteCollection(db, collectionId)) return NOT_FOUND;
      return ok(undefined);
    },
  };
}
