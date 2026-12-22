import type { Migration } from './types.js';

// Collections, as in VN: a collection picks its templates by a
// keyword that must equal one of a template's tags, so membership is
// computed at query time and never stored. collection_template only keeps
// the manual order inside a collection; like every business table its rows
// are soft deleted, so the (collection, template) pair is unique among live
// rows only.
const collections: Migration = {
  id: '0003-collections',
  up(db) {
    db.exec(`
      CREATE TABLE collection (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        keyword TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        cover_file_id INTEGER REFERENCES file (id),
        banner_file_id INTEGER REFERENCES file (id),
        sort_order INTEGER NOT NULL DEFAULT 0,
        visible INTEGER NOT NULL DEFAULT 1,
        featured INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      )
    `);
    db.exec('CREATE INDEX idx_collection_deleted_at ON collection (deleted_at)');

    db.exec(`
      CREATE TABLE collection_template (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        collection_id INTEGER NOT NULL REFERENCES collection (id),
        template_id INTEGER NOT NULL REFERENCES template (id),
        sort_order INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      )
    `);
    db.exec(`
      CREATE UNIQUE INDEX idx_collection_template_live
      ON collection_template (collection_id, template_id) WHERE deleted_at IS NULL
    `);
    db.exec('CREATE INDEX idx_collection_template_deleted_at ON collection_template (deleted_at)');
  },
};

export default collections;
