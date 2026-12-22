import type { Migration } from './types.js';

// Store-owned template categories. template.category_id used to keep the
// official VN category id the app sent (or 'others'); that id means
// nothing in a self-hosted store, so the column becomes a nullable reference
// to category and every existing template starts uncategorized. SQLite
// cannot change a column's type or nullability in place, so the template
// table is rebuilt.
const categories: Migration = {
  id: '0002-categories',
  up(db) {
    db.exec(`
      CREATE TABLE category (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        visible INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      )
    `);
    db.exec('CREATE INDEX idx_category_deleted_at ON category (deleted_at)');

    db.exec(`
      CREATE TABLE template_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        category_id INTEGER REFERENCES category (id),
        apply_num INTEGER NOT NULL DEFAULT 0,
        creation_type INTEGER,
        duration INTEGER,
        clips INTEGER,
        pixel_width INTEGER,
        pixel_height INTEGER,
        version INTEGER NOT NULL DEFAULT 1,
        vnt_file_id INTEGER NOT NULL REFERENCES file (id),
        cover_file_id INTEGER REFERENCES file (id),
        preview_file_id INTEGER REFERENCES file (id),
        raw_param TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'listed' CHECK (status IN ('listed', 'unlisted')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      )
    `);
    db.exec(`
      INSERT INTO template_new (id, uuid, title, description, tags, category_id, apply_num, creation_type, duration,
        clips, pixel_width, pixel_height, version, vnt_file_id, cover_file_id, preview_file_id, raw_param, status,
        created_at, updated_at, deleted_at)
      SELECT id, uuid, title, description, tags, NULL, apply_num, creation_type, duration,
        clips, pixel_width, pixel_height, version, vnt_file_id, cover_file_id, preview_file_id, raw_param, status,
        created_at, updated_at, deleted_at
      FROM template
    `);
    db.exec('DROP TABLE template');
    db.exec('ALTER TABLE template_new RENAME TO template');
    db.exec('CREATE INDEX idx_template_status_created ON template (status, created_at)');
    db.exec('CREATE INDEX idx_template_deleted_at ON template (deleted_at)');
    db.exec('CREATE INDEX idx_template_category ON template (category_id)');
  },
};

export default categories;
