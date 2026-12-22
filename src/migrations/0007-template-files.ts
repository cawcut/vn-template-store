import type { Migration } from './types.js';

// Templates without a VNT: 1 Video and 2 Music
// keep their uploaded music in params.music, 5 AIKit has an AI zip instead
// of a VNT. vnt_file_id becomes nullable, ai_zip_file_id is added, and
// template_music records which uploaded file each params.music entry uses,
// so its URL can be rebuilt from the current file base URL. A category gets
// a creation_type, as in VN: its templates must be of that type, and
// NULL (VN's 0) takes any type, which existing categories become.
// SQLite cannot drop NOT NULL in place, so the template table is rebuilt
// with foreign keys off (collection_template refers to it).
const templateFiles: Migration = {
  id: '0007-template-files',
  foreignKeysOff: { check: ['template', 'collection_template', 'template_music'] },
  up(db) {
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
        vnt_file_id INTEGER REFERENCES file (id),
        ai_zip_file_id INTEGER REFERENCES file (id),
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
      SELECT id, uuid, title, description, tags, category_id, apply_num, creation_type, duration,
        clips, pixel_width, pixel_height, version, vnt_file_id, cover_file_id, preview_file_id, raw_param, status,
        created_at, updated_at, deleted_at
      FROM template
    `);
    db.exec('DROP TABLE template');
    db.exec('ALTER TABLE template_new RENAME TO template');
    db.exec('CREATE INDEX idx_template_status_created ON template (status, created_at)');
    db.exec('CREATE INDEX idx_template_deleted_at ON template (deleted_at)');
    db.exec('CREATE INDEX idx_template_category ON template (category_id)');
    db.exec('CREATE INDEX idx_template_creation_type ON template (creation_type)');

    // position is the entry's index in params.music.
    db.exec(`
      CREATE TABLE template_music (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        template_id INTEGER NOT NULL REFERENCES template (id),
        file_id INTEGER NOT NULL REFERENCES file (id),
        position INTEGER NOT NULL
      )
    `);
    db.exec('CREATE UNIQUE INDEX idx_template_music_position ON template_music (template_id, position)');

    db.exec('ALTER TABLE category ADD COLUMN creation_type INTEGER');
  },
};

export default templateFiles;
