import type Database from 'better-sqlite3';

import { newId } from './ids.js';
import { taggedWith } from './templates.js';

export const COLLECTION_LIMITS = {
  NAME: 32,
  // A keyword must be able to equal a tag, so it shares a tag's limit.
  KEYWORD: 30,
  DESCRIPTION: 512,
  LONG_DESCRIPTION: 4096,
} as const;

export interface CollectionRow {
  id: number;
  uuid: string;
  name: string;
  keyword: string;
  description: string;
  long_description: string;
  sort_order: number;
  visible: number;
  deleted_at: string | null;
  featured: number;
  created_at: string;
  updated_at: string;
  // The file unique_id (what the admin API calls file_id) and stored path
  // of each image, or null without one.
  cover_file_uid: string | null;
  cover_path: string | null;
  banner_file_uid: string | null;
  banner_path: string | null;
  template_count: number;
  listed_count: number;
}

// Membership is the keyword matching a whole tag, as in VN.
const IN_THIS_COLLECTION = taggedWith('unicode_lower(c.keyword)');

const SELECT = `
  SELECT c.id, c.uuid, c.name, c.keyword, c.description, c.long_description, c.sort_order, c.visible, c.featured, c.deleted_at,
         c.created_at, c.updated_at,
         cover.unique_id AS cover_file_uid, cover.path AS cover_path,
         banner.unique_id AS banner_file_uid, banner.path AS banner_path,
         (SELECT COUNT(*) FROM template t WHERE t.deleted_at IS NULL AND ${IN_THIS_COLLECTION}) AS template_count,
         (SELECT COUNT(*) FROM template t WHERE t.deleted_at IS NULL AND t.status = 'listed' AND ${IN_THIS_COLLECTION}) AS listed_count
  FROM collection c
  LEFT JOIN file cover ON cover.id = c.cover_file_id
  LEFT JOIN file banner ON banner.id = c.banner_file_id`;

// Every undeleted collection in display order.
export function listCollectionsForAdmin(db: Database.Database): CollectionRow[] {
  return db.prepare(`${SELECT} WHERE c.deleted_at IS NULL ORDER BY c.sort_order, c.id`).all() as CollectionRow[];
}

/** Retain public topic headers after a previously published collection is removed. */
export function listShowcaseCollections(db: Database.Database): (CollectionRow & { unavailable: boolean })[] {
  const rows = db.prepare(
    `${SELECT} WHERE (c.visible = 1 AND c.deleted_at IS NULL)
      OR EXISTS (SELECT 1 FROM showcase_slug s WHERE s.kind='collection' AND s.resource_key=CAST(c.id AS TEXT))
      ORDER BY c.sort_order, c.id`,
  ).all() as CollectionRow[];
  return rows.map(row => ({ ...row, unavailable: row.visible !== 1 || row.deleted_at !== null }));
}

export function getCollection(db: Database.Database, id: number): CollectionRow | undefined {
  return db.prepare(`${SELECT} WHERE c.id = ? AND c.deleted_at IS NULL`).get(id) as CollectionRow | undefined;
}

// Whether another undeleted collection already uses this name, any case.
export function collectionNameTaken(db: Database.Database, name: string, exceptId?: number): boolean {
  return (
    db
      .prepare('SELECT 1 FROM collection WHERE deleted_at IS NULL AND unicode_lower(name) = ? AND id != ?')
      .get(name.toLowerCase(), exceptId ?? 0) !== undefined
  );
}

export interface CollectionChanges {
  name?: string;
  keyword?: string;
  description?: string;
  long_description?: string;
  visible?: boolean;
  featured?: boolean;
  // A file row id, or null to clear the image.
  coverFileId?: number | null;
  bannerFileId?: number | null;
}

// A new collection goes last; returns its id.
export function insertCollection(db: Database.Database, collection: CollectionChanges & { name: string; keyword: string }): number {
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO collection (uuid, name, keyword, description, long_description, cover_file_id, banner_file_id, sort_order,
         visible, featured, created_at, updated_at)
       VALUES (@uuid, @name, @keyword, @description, @long_description, @coverFileId, @bannerFileId,
         (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM collection WHERE deleted_at IS NULL),
         @visible, @featured, @now, @now)`,
    )
    .run({
      uuid: newId(),
      name: collection.name,
      keyword: collection.keyword,
      description: collection.description ?? '',
      long_description: collection.long_description ?? '',
      coverFileId: collection.coverFileId ?? null,
      bannerFileId: collection.bannerFileId ?? null,
      visible: collection.visible === false ? 0 : 1,
      featured: collection.featured ? 1 : 0,
      now,
    });
  return Number(result.lastInsertRowid);
}

export function updateCollection(db: Database.Database, id: number, changes: CollectionChanges): boolean {
  return (
    db
      .prepare(
        `UPDATE collection
         SET name = COALESCE(@name, name),
             keyword = COALESCE(@keyword, keyword),
             description = COALESCE(@description, description),
             long_description = COALESCE(@long_description, long_description),
             visible = COALESCE(@visible, visible),
             featured = COALESCE(@featured, featured),
             cover_file_id = CASE WHEN @setCover THEN @coverFileId ELSE cover_file_id END,
             banner_file_id = CASE WHEN @setBanner THEN @bannerFileId ELSE banner_file_id END,
             updated_at = @now
         WHERE id = @id AND deleted_at IS NULL`,
      )
      .run({
        id,
        name: changes.name ?? null,
        keyword: changes.keyword ?? null,
        description: changes.description ?? null,
        long_description: changes.long_description ?? null,
        visible: changes.visible === undefined ? null : changes.visible ? 1 : 0,
        featured: changes.featured === undefined ? null : changes.featured ? 1 : 0,
        setCover: changes.coverFileId === undefined ? 0 : 1,
        coverFileId: changes.coverFileId ?? null,
        setBanner: changes.bannerFileId === undefined ? 0 : 1,
        bannerFileId: changes.bannerFileId ?? null,
        now: new Date().toISOString(),
      }).changes > 0
  );
}

// ids must be exactly the undeleted collections; their position becomes
// their order.
export function reorderCollections(db: Database.Database, ids: number[]): void {
  const update = db.prepare('UPDATE collection SET sort_order = ?, updated_at = ? WHERE id = ?');
  const now = new Date().toISOString();
  db.transaction(() => ids.forEach((id, index) => update.run(index + 1, now, id)))();
}

// Soft deletes the collection; its order rows stay, unreachable.
export function softDeleteCollection(db: Database.Database, id: number): boolean {
  const now = new Date().toISOString();
  return db.prepare('UPDATE collection SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL').run(now, now, id).changes > 0;
}

// How many of templateIds are undeleted templates in the collection.
export function countCollectionMembers(db: Database.Database, collection: { keyword: string }, templateIds: number[]): number {
  if (templateIds.length === 0) return 0;
  return (
    db
      .prepare(
        `SELECT COUNT(*) AS count FROM template t
         WHERE t.deleted_at IS NULL AND t.id IN (SELECT value FROM json_each(@ids))
           AND ${taggedWith('@keyword')}`,
      )
      .get({ ids: JSON.stringify(templateIds), keyword: collection.keyword.toLowerCase() }) as { count: number }
  ).count;
}

// Sorting a collection, as in VN: templates in the list get their position as
// order (updating a live row or adding one), and every other live order row
// of the collection is soft deleted, so those templates count as unsorted.
export function saveCollectionTemplateOrder(db: Database.Database, collectionId: number, templateIds: number[]): void {
  const now = new Date().toISOString();
  const select = db.prepare('SELECT id, template_id FROM collection_template WHERE collection_id = ? AND deleted_at IS NULL');
  const update = db.prepare('UPDATE collection_template SET sort_order = ?, updated_at = ? WHERE id = ?');
  const insert = db.prepare(
    `INSERT INTO collection_template (collection_id, template_id, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const remove = db.prepare('UPDATE collection_template SET deleted_at = ?, updated_at = ? WHERE id = ?');
  db.transaction(() => {
    const live = new Map((select.all(collectionId) as Array<{ id: number; template_id: number }>).map((row) => [row.template_id, row.id]));
    templateIds.forEach((templateId, index) => {
      const rowId = live.get(templateId);
      if (rowId === undefined) {
        insert.run(collectionId, templateId, index + 1, now, now);
      } else {
        update.run(index + 1, now, rowId);
        live.delete(templateId);
      }
    });
    for (const rowId of live.values()) remove.run(now, now, rowId);
  })();
}

// Public detail and filtering work for any visible, undeleted collection.
// Discovery lists additionally require at least one listed template.
function publicCollections(where: string): string {
  return `${SELECT} WHERE c.deleted_at IS NULL AND c.visible = 1 ${where}`;
}

export function listPublicCollections(db: Database.Database, options: { featured?: boolean } = {}): CollectionRow[] {
  const featured = options.featured ? 'AND c.featured = 1' : '';
  return db.prepare(`SELECT * FROM (${publicCollections(featured)}) WHERE listed_count > 0 ORDER BY sort_order, id`).all() as CollectionRow[];
}

export function getPublicCollection(db: Database.Database, id: number): CollectionRow | undefined {
  return db.prepare(publicCollections('AND c.id = @id')).get({ id }) as CollectionRow | undefined;
}

export function getPublicCollectionByName(db: Database.Database, name: string): CollectionRow | undefined {
  return db.prepare(publicCollections('AND unicode_lower(c.name) = @name')).get({ name: name.toLowerCase() }) as CollectionRow | undefined;
}

export function getPublicCollectionByUuid(db: Database.Database, uuid: string): CollectionRow | undefined {
  return db.prepare(publicCollections('AND c.uuid = @uuid')).get({ uuid }) as CollectionRow | undefined;
}
