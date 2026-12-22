import type Database from 'better-sqlite3';
import { getPublicCollection } from './collections.js';
import { getListedTemplateById } from './templates.js';
import { fileUrl, type SiteUrls } from './file-urls.js';

export interface BannerRow {
  id: number;
  title: string;
  description: string;
  button_text: string;
  image_file_id: number;
  image_uid: string;
  image_path: string;
  target_type: 'collection' | 'template';
  target_id: number;
  target_name: string;
  visible: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}
export type BannerChanges = Partial<
  Pick<
    BannerRow,
    | 'title'
    | 'description'
    | 'button_text'
    | 'image_file_id'
    | 'target_type'
    | 'target_id'
    | 'visible'
  >
>;
export function listBanners(db: Database.Database): BannerRow[] {
  return db
    .prepare(
      `SELECT b.*, f.unique_id AS image_uid, f.path AS image_path, COALESCE(c.name, t.title, 'Unavailable') AS target_name
    FROM banner b JOIN file f ON f.id = b.image_file_id
    LEFT JOIN collection c ON b.target_type = 'collection' AND c.id = b.target_id AND c.deleted_at IS NULL
    LEFT JOIN template t ON b.target_type = 'template' AND t.id = b.target_id AND t.deleted_at IS NULL
    WHERE b.deleted_at IS NULL ORDER BY b.sort_order, b.id`,
    )
    .all() as BannerRow[];
}
export function bannerView(row: BannerRow, urls: SiteUrls) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    button_text: row.button_text,
    image_file_id: row.image_uid,
    image_url: fileUrl(urls, row.image_path),
    target_type: row.target_type,
    target_id: row.target_id,
    target_name: row.target_name,
    visible: row.visible === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}
export function listPublicBanners(db: Database.Database, urls: SiteUrls) {
  return listBanners(db)
    .filter(
      (row) =>
        row.visible === 1 &&
        (row.target_type === 'collection'
          ? (getPublicCollection(db, row.target_id)?.listed_count ?? 0) > 0
          : getListedTemplateById(db, row.target_id)),
    )
    .map((row) => {
      const {
        image_file_id: _file,
        visible: _visible,
        created_at: _created,
        updated_at: _updated,
        ...view
      } = bannerView(row, urls);
      return view;
    });
}
export function saveBanner(
  db: Database.Database,
  changes: BannerChanges,
  id?: number,
): number {
  const now = new Date().toISOString();
  if (id !== undefined) {
    const entries = Object.entries(changes);
    if (entries.length)
      db.prepare(
        `UPDATE banner SET ${entries.map(([key]) => `${key} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
      ).run(...entries.map(([, value]) => value), now, id);
    return id;
  }
  return Number(
    db
      .prepare(
        `INSERT INTO banner(title, description, button_text, image_file_id, target_type, target_id, visible, sort_order, created_at, updated_at)
    VALUES (@title, @description, @button_text, @image_file_id, @target_type, @target_id, @visible,
      (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM banner), @now, @now)`,
      )
      .run({ description: '', button_text: '', visible: 1, ...changes, now })
      .lastInsertRowid,
  );
}
