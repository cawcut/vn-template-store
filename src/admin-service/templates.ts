import { parseTemplateSort } from './table-sort.js';
import type Database from 'better-sqlite3';
import { getFileByUniqueId, MEDIA_TYPE, servableFileExists, UPLOAD_STATUS } from '../media.js';

import { getCategory, templatesOfOtherType, typeMismatchMessage } from '../categories.js';
import type { Config } from '../config.js';
import { parseId } from '../ids.js';
import { parsePaging } from '../paging.js';
import { availableSlug, slugInUse } from '../showcase-paths.js';
import { isTemplateSlug, normalizeTemplateSlug, TEMPLATE_SLUG_MAX_LENGTH } from '../showcase-routes.js';
import { toAdminTemplate, toTemplateDetail } from '../showcase.js';
import {
  CREATION_TYPES_TEXT,
  CREATION_TYPE,
  LIMITS,
  TEMPLATE_STATUSES,
  countTemplatesForAdmin,
  getTemplateById,
  listTemplatesForAdmin,
  parseCreationTypeFilter,
  softDeleteTemplate,
  tagsError,
  updateTemplate,
  type CategoryFilter,
  type TemplateChanges,
  type TemplateStatus,
} from '../templates.js';
import { fail, isObject, ok, toId, type Result } from './result.js';

export function isStatus(value: unknown): value is TemplateStatus {
  return typeof value === 'string' && (TEMPLATE_STATUSES as readonly string[]).includes(value);
}

export const INVALID_STATUS = fail(400, 'invalid_status', `status must be one of ${TEMPLATE_STATUSES.join(', ')}`);
const NOT_FOUND = fail(404, 'not_found', 'Template not found');

// Validates the fields of an edit; returns the changes or an error message.
function parseChanges(body: Record<string, unknown>): TemplateChanges | string {
  const changes: TemplateChanges = {};
  if (body.title !== undefined) {
    if (typeof body.title !== 'string' || !body.title.trim()) return 'title must be a non-empty string';
    const title = body.title.trim();
    if ([...title].length > LIMITS.TITLE) return `title must be at most ${LIMITS.TITLE} characters`;
    changes.title = title;
  }
  if (body.description !== undefined) {
    if (typeof body.description !== 'string') return 'description must be a string';
    const description = body.description.trim();
    if ([...description].length > LIMITS.DESCRIPTION) return `description must be at most ${LIMITS.DESCRIPTION} characters`;
    changes.description = description;
  }
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags) || body.tags.some((tag) => typeof tag !== 'string')) return 'tags must be a list of strings';
    const tags = (body.tags as string[]).map((tag) => tag.trim()).filter((tag) => tag !== '');
    const problem = tagsError(tags);
    if (problem) return problem;
    changes.tags = tags;
  }
  if (body.status !== undefined) {
    if (!isStatus(body.status)) return `status must be one of ${TEMPLATE_STATUSES.join(', ')}`;
    changes.status = body.status;
  }
  if (body.category_id !== undefined) {
    const categoryId = body.category_id;
    if (categoryId !== null && !(typeof categoryId === 'number' && Number.isInteger(categoryId) && categoryId > 0)) {
      return 'category_id must be a category id or null';
    }
    changes.categoryId = categoryId;
  }
  for (const field of ['duration', 'clips'] as const) {
    const value = body[field];
    if (value === undefined) continue;
    if (value !== null && !(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)) {
      return `${field} must be a whole number of 0 or more, or null`;
    }
    changes[field] = value;
  }
  return changes;
}

// A category filter: an id, or "none" for uncategorized; null when invalid.
export function parseCategoryFilter(value: unknown): CategoryFilter | null {
  if (value === undefined || value === '') return undefined;
  if (value === 'none') return 'none';
  if (typeof value === 'number') return toId(value) ?? null;
  return typeof value === 'string' ? (parseId(value) ?? null) : null;
}

// Templates one batch edit may change.
export const BATCH_LIMIT = 50;

type SourceReplacement = { id: number; source_file_id: string };
type ReplacedSource = SourceReplacement & { previous_source_file_id: string | null };

// A list of tags from a batch edit, trimmed and without blanks; undefined
// when not given, or an error message.
function tagList(value: unknown, name: string): string[] | undefined | string {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((tag) => typeof tag !== 'string')) return `${name} must be a list of strings`;
  return (value as string[]).map((tag) => tag.trim()).filter((tag) => tag !== '');
}

// tags without those in remove, then with those in add it lacks; any case.
function editTags(tags: string[], add: string[], remove: string[]): string[] {
  const key = (tag: string) => tag.replace(/^#+/, '').toLowerCase();
  const removed = new Set(remove.map(key));
  const result = tags.filter((tag) => !removed.has(key(tag)));
  for (const tag of add) {
    if (!result.some((existing) => key(existing) === key(tag))) result.push(tag);
  }
  return result;
}

export interface TemplateListQuery {
  sort_by?: unknown;
  sort_direction?: unknown;
  page?: unknown;
  page_size?: unknown;
  status?: unknown;
  category_id?: unknown;
  q?: unknown;
  creation_type?: unknown;
}

// Every undeleted template, listed or not; the admin's view of the store.
export function createTemplateService(db: Database.Database, config: Config) {
  const view = (id: number) => toAdminTemplate(getTemplateById(db, id)!, config);
  // Why the templates cannot go in the category, or undefined when they can.
  const categoryProblem = (categoryId: number, templateIds: number[]) => {
    const category = getCategory(db, categoryId);
    if (!category) return fail(400, 'invalid_template', 'No such category');
    const refused = templatesOfOtherType(db, category.creation_type, templateIds);
    if (refused.length) return fail(400, 'category_type_mismatch', typeMismatchMessage(category.creation_type, refused));
    return undefined;
  };

  return {
    list(query: TemplateListQuery) {
      if (query.status !== undefined && !isStatus(query.status)) return INVALID_STATUS;
      const status = query.status as TemplateStatus | undefined;
      const category = parseCategoryFilter(query.category_id);
      if (category === null) return fail(400, 'invalid_category', 'category_id must be an id or none');
      if (query.q !== undefined && typeof query.q !== 'string') return fail(400, 'invalid_query', 'q must be a string');
      const creationType = parseCreationTypeFilter(query.creation_type);
      if (creationType === null) return fail(400, 'invalid_creation_type', `creation_type must be ${CREATION_TYPES_TEXT}`);
      const sorting = parseTemplateSort(query);
      if (!sorting) return fail(400, 'invalid_sort', 'Invalid sort column or direction');
      const filter = { ...sorting, status, category, creationType, q: (query.q as string | undefined)?.trim() };
      const paging = parsePaging(query as { page?: string; page_size?: string }, 200);
      return ok({
        items: listTemplatesForAdmin(db, filter, paging.offset, paging.pageSize).map((row) => toAdminTemplate(row, config)),
        page: paging.page,
        page_size: paging.pageSize,
        total: countTemplatesForAdmin(db, filter),
      });
    },

    // Detail preview, including unlisted templates.
    get(id: unknown) {
      const templateId = toId(id);
      const row = templateId === undefined ? undefined : getTemplateById(db, templateId);
      if (!row) return NOT_FOUND;
      return ok({ ...toAdminTemplate(row, config), ...toTemplateDetail(row, config, false) });
    },

    // Edits title, slug, description, tags, category, duration and clips, and
    // lists or unlists the template.
    update(id: unknown, body: unknown): Result<ReturnType<typeof view>> {
      const templateId = toId(id);
      if (templateId === undefined) return NOT_FOUND;
      if (!isObject(body)) return fail(400, 'invalid_request', 'Send a JSON object');
      const changes = parseChanges(body);
      if (typeof changes === 'string') return fail(400, 'invalid_template', changes);
      const current = getTemplateById(db, templateId);
      if (!current) return NOT_FOUND;
      for (const [field, key, mediaType] of [
        ['cover_file_id', 'coverFileId', MEDIA_TYPE.COVER_IMG],
        ['preview_file_id', 'previewFileId', MEDIA_TYPE.VIDEO],
      ] as const) {
        if (body[field] === undefined) continue;
        if (body[field] === null) {
          const required = field === 'cover_file_id' &&
            (current.creation_type === CREATION_TYPE.VIDEO_VNT || current.creation_type === CREATION_TYPE.PHOTO_VNT);
          if (required) return fail(400, 'invalid_template', `${field} is required for this template type`);
          changes[key] = null;
          continue;
        }
        const file = typeof body[field] === 'string' ? getFileByUniqueId(db, body[field]) : undefined;
        if (!file || file.upload_status !== UPLOAD_STATUS.SUCCESS || file.media_type !== mediaType)
          return fail(400, 'invalid_template', `${field} must be a finished upload of the correct type`);
        changes[key] = file.id;
      }

      if (typeof changes.categoryId === 'number') {
        const problem = categoryProblem(changes.categoryId, [templateId]);
        if (problem) return problem;
      }
      const slug = typeof body.slug === 'string' ? normalizeTemplateSlug(body.slug) : body.slug;
      if (slug !== undefined && slug !== null && (typeof slug !== 'string' || !isTemplateSlug(slug))) {
        return fail(400, 'invalid_template', `URL slug must contain letters, numbers or single hyphens, up to ${TEMPLATE_SLUG_MAX_LENGTH} characters`);
      }

      return db.transaction(() => {
        const saved = getTemplateById(db, templateId);
        if (!saved) return NOT_FOUND;
        const nextSlug = slug === null ? availableSlug(db, 'template', templateId, changes.title ?? saved.title) : slug;
        if (typeof nextSlug === 'string' && slugInUse(db, 'template', templateId, nextSlug)) {
          return fail(409, 'slug_taken', 'That URL slug is already used by another template');
        }
        if (!updateTemplate(db, templateId, changes)) return NOT_FOUND;
        if (typeof nextSlug === 'string' && nextSlug !== saved.slug) {
          db.prepare(`
            INSERT INTO showcase_slug(kind, resource_key, slug) VALUES ('template', ?, ?)
            ON CONFLICT(kind, resource_key) DO UPDATE SET slug = excluded.slug
          `).run(String(templateId), nextSlug);
        }
        return ok(view(templateId));
      }).immediate();
    },

    // Validate the entire set under the same write lock used to switch the references.
    replaceSources(items: SourceReplacement[]): Result<{ items: ReplacedSource[] }> {
      if (!items.length || items.length > BATCH_LIMIT || new Set(items.map(({ id }) => id)).size !== items.length) {
        return fail(400, 'invalid_request', `Send 1 to ${BATCH_LIMIT} distinct template IDs`);
      }
      return db.transaction(() => {
        const currentSource = db.prepare(`
          SELECT t.creation_type, f.unique_id AS source_file_id
          FROM template t LEFT JOIN file f ON f.id = t.vnt_file_id
          WHERE t.id = ? AND t.deleted_at IS NULL
        `);
        const replace = db.prepare('UPDATE template SET vnt_file_id = ? WHERE id = ?');
        const replacements: Array<ReplacedSource & { fileId: number }> = [];
        for (const item of items) {
          const current = currentSource.get(item.id) as { creation_type: number | null; source_file_id: string | null } | undefined;
          if (!current) return fail(404, 'not_found', `Template ${item.id} was not found`);
          const mediaType = current.creation_type === CREATION_TYPE.VIDEO_VNT
            ? MEDIA_TYPE.VNT
            : current.creation_type === CREATION_TYPE.PHOTO_VNT ? MEDIA_TYPE.GRAPHIC_VNT : undefined;
          if (mediaType === undefined) {
            return fail(400, 'invalid_template', `Template ${item.id} does not use a VNT or FLOW source`);
          }
          const file = getFileByUniqueId(db, item.source_file_id);
          if (!file || file.upload_status !== UPLOAD_STATUS.SUCCESS || file.media_type !== mediaType || !servableFileExists(db, file.path)) {
            return fail(400, 'invalid_source_file', `Template ${item.id} requires a finished ${mediaType === MEDIA_TYPE.VNT ? 'vnt' : 'graphic_vnt'} upload`);
          }
          replacements.push({ ...item, previous_source_file_id: current.source_file_id, fileId: file.id });
        }
        return ok({
          items: replacements.map(({ fileId, ...item }) => {
            if (item.source_file_id !== item.previous_source_file_id) replace.run(fileId, item.id);
            return item;
          }),
        });
      }).immediate();
    },

    // Changes status, category and tags of up to BATCH_LIMIT templates in one
    // transaction: every template changes, or none does. add_tags appends
    // tags a template lacks; remove_tags drops matching tags; both ignore
    // case.
    updateMany(body: unknown): Result<{ items: ReturnType<typeof view>[] }> {
      if (!isObject(body)) return fail(400, 'invalid_request', 'Send a JSON object');
      const { ids } = body;
      if (
        !Array.isArray(ids) ||
        ids.length === 0 ||
        ids.length > BATCH_LIMIT ||
        ids.some((id) => toId(id) === undefined || typeof id !== 'number') ||
        new Set(ids).size !== ids.length
      ) {
        return fail(400, 'invalid_batch', `ids must list 1 to ${BATCH_LIMIT} template ids, each once`);
      }
      if (['status', 'category_id', 'tags', 'add_tags', 'remove_tags'].every((name) => body[name] === undefined)) {
        return fail(400, 'invalid_batch', 'Give at least one of status, category_id, tags, add_tags, remove_tags');
      }
      const shared = parseChanges({ status: body.status, category_id: body.category_id });
      if (typeof shared === 'string') return fail(400, 'invalid_template', shared);
      if (typeof shared.categoryId === 'number') {
        const problem = categoryProblem(shared.categoryId, ids as number[]);
        if (problem) return problem;
      }
      if (body.tags !== undefined && (body.add_tags !== undefined || body.remove_tags !== undefined)) {
        return fail(400, 'invalid_batch', 'tags cannot be combined with add_tags or remove_tags');
      }
      const replacement = parseChanges({ tags: body.tags });
      if (typeof replacement === 'string') return fail(400, 'invalid_template', replacement);
      const addTags = tagList(body.add_tags, 'add_tags');
      if (typeof addTags === 'string') return fail(400, 'invalid_template', addTags);
      const removeTags = tagList(body.remove_tags, 'remove_tags');
      if (typeof removeTags === 'string') return fail(400, 'invalid_template', removeTags);

      // Check every template before changing any.
      const changes = new Map<number, TemplateChanges>();
      for (const id of ids as number[]) {
        const row = getTemplateById(db, id);
        if (!row) return fail(404, 'not_found', `Template ${id} not found`);
        const change: TemplateChanges = { ...shared, ...replacement };
        if (addTags || removeTags) {
          const tags = editTags(JSON.parse(row.tags) as string[], addTags ?? [], removeTags ?? []);
          const problem = tagsError(tags);
          if (problem) return fail(400, 'invalid_template', `Template ${id}: ${problem}`);
          change.tags = tags;
        }
        changes.set(id, change);
      }
      db.transaction(() => {
        for (const [id, change] of changes) updateTemplate(db, id, change);
      })();
      return ok({ items: (ids as number[]).map(view) });
    },

    // Soft delete; there is no way back.
    delete(id: unknown): Result<undefined> {
      const templateId = toId(id);
      if (templateId === undefined || !softDeleteTemplate(db, templateId)) return NOT_FOUND;
      return ok(undefined);
    },
  };
}
