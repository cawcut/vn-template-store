import type Database from 'better-sqlite3';

import {
  CATEGORY_LIMITS,
  categoryNameTaken,
  categoryTemplatesOfOtherType,
  getCategory,
  insertCategory,
  listCategoriesForAdmin,
  reorderCategories,
  softDeleteCategory,
  templatesOfOtherType,
  toCategoryView,
  typeMismatchMessage,
  updateCategory,
} from '../categories.js';
import { CREATION_TYPES, CREATION_TYPES_TEXT } from '../templates.js';
import { fail, field, ok, toId } from './result.js';

interface CategoryChanges {
  name?: string;
  icon?: string;
  visible?: boolean;
  creation_type?: number | null;
  template_ids?: number[];
}

const NOT_FOUND = fail(404, 'not_found', 'Category not found');
const DUPLICATE = fail(400, 'duplicate_category', 'A category with this name exists');
const NO_SUCH_TEMPLATE = fail(400, 'invalid_category', 'No such template');

// Validates a create or update body; returns the changes or an error.
function parseCategory(body: unknown, requireName: boolean): CategoryChanges | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'Send a JSON object';
  const { name, icon, visible } = body as Record<string, unknown>;
  const changes: CategoryChanges = {};
  if (name !== undefined || requireName) {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (!trimmed || [...trimmed].length > CATEGORY_LIMITS.NAME) return `name must be 1 to ${CATEGORY_LIMITS.NAME} characters`;
    changes.name = trimmed;
  }
  if (icon !== undefined) {
    if (typeof icon !== 'string' || [...icon.trim()].length > CATEGORY_LIMITS.ICON) {
      return `icon must be at most ${CATEGORY_LIMITS.ICON} characters`;
    }
    changes.icon = icon.trim();
  }
  if (visible !== undefined) {
    if (typeof visible !== 'boolean') return 'visible must be true or false';
    changes.visible = visible;
  }
  const creationType = (body as Record<string, unknown>).creation_type;
  if (creationType !== undefined) {
    if (creationType !== null && !(typeof creationType === 'number' && CREATION_TYPES.includes(creationType))) {
      return `creation_type must be ${CREATION_TYPES_TEXT}, or null for any`;
    }
    changes.creation_type = creationType;
  }
  const ids = (body as Record<string, unknown>).template_ids;
  if (ids !== undefined) {
    if (!Array.isArray(ids) || ids.some((id) => !Number.isSafeInteger(id) || id <= 0) || new Set(ids).size !== ids.length) {
      return 'template_ids must contain unique positive integer ids';
    }
    changes.template_ids = ids;
  }
  return changes;
}

// Categories, including hidden ones. template_ids on create or update
// replaces the category's templates.
export function createCategoryService(db: Database.Database) {
  const view = (id: number) => toCategoryView(getCategory(db, id)!);
  const list = () => ({ items: listCategoriesForAdmin(db).map(toCategoryView) });
  const validTemplates = (ids: number[] | undefined) =>
    ids === undefined || ids.every((id) => db.prepare('SELECT 1 FROM template WHERE id = ? AND deleted_at IS NULL').get(id));
  // template_ids must all be of the category's creation_type.
  const typeProblem = (creationType: number | null, ids: number[] | undefined) => {
    const refused = templatesOfOtherType(db, creationType, ids ?? []);
    return refused.length ? fail(400, 'category_type_mismatch', typeMismatchMessage(creationType, refused)) : undefined;
  };
  const assignTemplates = (id: number, ids: number[] | undefined) => {
    if (ids === undefined) return;
    const now = new Date().toISOString();
    db.prepare('UPDATE template SET category_id = NULL, updated_at = ? WHERE category_id = ?').run(now, id);
    const assign = db.prepare('UPDATE template SET category_id = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL');
    for (const templateId of ids) assign.run(id, now, templateId);
  };

  return {
    list,

    create(body: unknown) {
      const changes = parseCategory(body, true);
      if (typeof changes === 'string') return fail(400, 'invalid_category', changes);
      if (categoryNameTaken(db, changes.name!)) return DUPLICATE;
      if (!validTemplates(changes.template_ids)) return NO_SUCH_TEMPLATE;
      const problem = typeProblem(changes.creation_type ?? null, changes.template_ids);
      if (problem) return problem;
      const id = db.transaction(() => {
        const id = insertCategory(db, {
          name: changes.name!,
          icon: changes.icon ?? '',
          visible: changes.visible ?? true,
          creationType: changes.creation_type ?? null,
        });
        assignTemplates(id, changes.template_ids);
        return id;
      })();
      return ok(view(id));
    },

    // body.ids must list every category exactly once.
    reorder(body: unknown) {
      const ids = field(body, 'ids');
      const existing = listCategoriesForAdmin(db).map((category) => category.id);
      const valid =
        Array.isArray(ids) &&
        ids.every((id) => typeof id === 'number') &&
        new Set(ids).size === ids.length &&
        ids.length === existing.length &&
        existing.every((id) => ids.includes(id));
      if (!valid) return fail(400, 'invalid_order', 'ids must list every category exactly once');
      reorderCategories(db, ids as number[]);
      return ok(list());
    },

    update(id: unknown, body: unknown) {
      const categoryId = toId(id);
      const category = categoryId === undefined ? undefined : getCategory(db, categoryId);
      if (categoryId === undefined || !category) return NOT_FOUND;
      const changes = parseCategory(body, false);
      if (typeof changes === 'string') return fail(400, 'invalid_category', changes);
      if (changes.name && categoryNameTaken(db, changes.name, categoryId)) return DUPLICATE;
      if (!validTemplates(changes.template_ids)) return NO_SUCH_TEMPLATE;
      const creationType = changes.creation_type === undefined ? category.creation_type : changes.creation_type;
      const problem = typeProblem(creationType, changes.template_ids);
      if (problem) return problem;
      // Without new template_ids the category keeps its templates, which
      // must then be of the new type.
      if (changes.template_ids === undefined && creationType !== null && creationType !== category.creation_type) {
        const others = categoryTemplatesOfOtherType(db, categoryId, creationType);
        if (others.length) {
          return fail(400, 'category_type_conflict', `${typeMismatchMessage(creationType, others)}; move it out first`);
        }
      }
      db.transaction(() => {
        updateCategory(db, categoryId, { name: changes.name, icon: changes.icon, visible: changes.visible, creationType: changes.creation_type });
        assignTemplates(categoryId, changes.template_ids);
      })();
      return ok(view(categoryId));
    },

    // Soft delete; the category's templates become uncategorized. There is
    // no way back.
    delete(id: unknown) {
      const categoryId = toId(id);
      if (categoryId === undefined || !softDeleteCategory(db, categoryId)) return NOT_FOUND;
      return ok(undefined);
    },
  };
}
