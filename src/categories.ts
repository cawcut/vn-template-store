import type Database from 'better-sqlite3';

export const CATEGORY_LIMITS = {
  NAME: 32,
  ICON: 16,
} as const;

export interface CategoryRow {
  id: number;
  name: string;
  icon: string;
  sort_order: number;
  visible: number;
  // null takes templates of any creation_type.
  creation_type: number | null;
  template_count: number;
  created_at: string;
}

export interface CategoryView {
  id: number;
  name: string;
  icon: string;
  visible: boolean;
  creation_type: number | null;
  template_count: number;
  created_at: string;
}

export function toCategoryView(row: CategoryRow): CategoryView {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    visible: row.visible === 1,
    creation_type: row.creation_type,
    template_count: row.template_count,
    created_at: row.created_at,
  };
}

// Every undeleted category in display order, with how many undeleted
// templates (listed or not) it holds.
export function listCategoriesForAdmin(db: Database.Database): CategoryRow[] {
  return db
    .prepare(
      `SELECT c.id, c.name, c.icon, c.sort_order, c.visible, c.creation_type, c.created_at,
              (SELECT COUNT(*) FROM template t WHERE t.category_id = c.id AND t.deleted_at IS NULL) AS template_count
       FROM category c
       WHERE c.deleted_at IS NULL
       ORDER BY c.sort_order, c.id`,
    )
    .all() as CategoryRow[];
}

export function getCategory(db: Database.Database, id: number): CategoryRow | undefined {
  return listCategoriesForAdmin(db).find((category) => category.id === id);
}

// Visible categories that have at least one listed template, for the
// showcase's category bar. With a creationType, only the categories of that
// type or of any type, counting only that type's templates.
export function listPublicCategories(db: Database.Database, creationType: number | null = null): CategoryRow[] {
  return db
    .prepare(
      `SELECT c.id, c.name, c.icon, c.sort_order, c.visible, c.creation_type, c.created_at, COUNT(t.id) AS template_count
       FROM category c
       JOIN template t ON t.category_id = c.id AND t.status = 'listed' AND t.deleted_at IS NULL
         AND (@creationType IS NULL OR t.creation_type = @creationType)
       WHERE c.deleted_at IS NULL AND c.visible = 1
         AND (@creationType IS NULL OR c.creation_type IS NULL OR c.creation_type = @creationType)
       GROUP BY c.id
       ORDER BY c.sort_order, c.id`,
    )
    .all({ creationType }) as CategoryRow[];
}

// Whether another undeleted category already uses this name, any case.
export function categoryNameTaken(db: Database.Database, name: string, exceptId?: number): boolean {
  return (
    db
      .prepare('SELECT 1 FROM category WHERE deleted_at IS NULL AND unicode_lower(name) = ? AND id != ?')
      .get(name.toLowerCase(), exceptId ?? 0) !== undefined
  );
}

// The ids among templateIds whose creation_type a category of creationType
// refuses; ids of no template are left to the caller. A category of no
// creation_type (null) takes every template.
export function templatesOfOtherType(db: Database.Database, creationType: number | null, templateIds: number[]): number[] {
  if (creationType === null) return [];
  const typeOf = db.prepare('SELECT creation_type FROM template WHERE id = ? AND deleted_at IS NULL');
  return templateIds.filter((id) => {
    const template = typeOf.get(id) as { creation_type: number | null } | undefined;
    return template !== undefined && !categoryTakes(creationType, template.creation_type);
  });
}

// The ids of a category's templates whose creation_type is not creationType.
export function categoryTemplatesOfOtherType(db: Database.Database, categoryId: number, creationType: number): number[] {
  return db
    .prepare('SELECT id FROM template WHERE category_id = ? AND deleted_at IS NULL AND creation_type IS NOT ? ORDER BY id')
    .pluck()
    .all(categoryId, creationType) as number[];
}

// Why a category refuses some templates, for a category_type_mismatch error.
export function typeMismatchMessage(creationType: number | null, templateIds: number[]): string {
  return `The category takes only creation_type ${creationType} templates; template ${templateIds.join(', ')} is another type`;
}

// Whether a category of creationType takes a template of templateType.
export function categoryTakes(creationType: number | null, templateType: number | null): boolean {
  return creationType === null || creationType === templateType;
}

// A new category goes last.
export function insertCategory(
  db: Database.Database,
  category: { name: string; icon: string; visible: boolean; creationType: number | null },
): number {
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO category (name, icon, sort_order, visible, creation_type, created_at, updated_at)
       VALUES (@name, @icon,
         (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM category WHERE deleted_at IS NULL),
         @visible, @creationType, @now, @now)`,
    )
    .run({ name: category.name, icon: category.icon, visible: category.visible ? 1 : 0, creationType: category.creationType, now });
  return Number(result.lastInsertRowid);
}

export function updateCategory(
  db: Database.Database,
  id: number,
  // creationType null takes any type; undefined keeps it.
  changes: { name?: string; icon?: string; visible?: boolean; creationType?: number | null },
): boolean {
  return (
    db
      .prepare(
        `UPDATE category
         SET name = COALESCE(@name, name),
             icon = COALESCE(@icon, icon),
             visible = COALESCE(@visible, visible),
             creation_type = CASE WHEN @setCreationType THEN @creationType ELSE creation_type END,
             updated_at = @now
         WHERE id = @id AND deleted_at IS NULL`,
      )
      .run({
        id,
        name: changes.name ?? null,
        icon: changes.icon ?? null,
        visible: changes.visible === undefined ? null : changes.visible ? 1 : 0,
        setCreationType: changes.creationType === undefined ? 0 : 1,
        creationType: changes.creationType ?? null,
        now: new Date().toISOString(),
      }).changes > 0
  );
}

// ids must be exactly the undeleted categories; their position becomes
// their order.
export function reorderCategories(db: Database.Database, ids: number[]): void {
  const update = db.prepare('UPDATE category SET sort_order = ?, updated_at = ? WHERE id = ?');
  const now = new Date().toISOString();
  db.transaction(() => ids.forEach((id, index) => update.run(index + 1, now, id)))();
}

// Soft deletes the category and moves its templates to uncategorized.
export function softDeleteCategory(db: Database.Database, id: number): boolean {
  const now = new Date().toISOString();
  return db.transaction(() => {
    const deleted = db.prepare('UPDATE category SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL').run(now, now, id);
    if (deleted.changes === 0) return false;
    db.prepare('UPDATE template SET category_id = NULL, updated_at = ? WHERE category_id = ?').run(now, id);
    return true;
  })();
}
