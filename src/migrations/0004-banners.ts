import type { Migration } from './types.js';

const banners: Migration = {
  id: '0004-banners',
  up(db) {
    db.exec(`CREATE TABLE banner (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      button_text TEXT NOT NULL DEFAULT '',
      image_file_id INTEGER NOT NULL REFERENCES file(id),
      target_type TEXT NOT NULL CHECK(target_type IN ('collection', 'template')),
      target_id INTEGER NOT NULL,
      visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )`);
    db.exec(
      'CREATE INDEX idx_banner_deleted_order ON banner(deleted_at, sort_order, id)',
    );
  },
};
export default banners;
