import type { Migration } from './types.js';

// Rows are never hard deleted: business tables carry deleted_at and every
// query filters on it. Times are ISO 8601 strings in UTC.
const baseline: Migration = {
  id: '0001-baseline',
  up(db) {
    // One row per uploaded object (VNT, cover image, preview video), created
    // by media/new and completed by the upload callback. unique_id is the
    // internal_id the app sees in UploadMediaResult; media_type keeps the
    // V1 MediaTypeEnum value the app sent. path is the file name under
    // DATA_DIR/files; rows deduplicated by md5 share one path.
    // upload_token authorises the upload URLs handed out for this row.
    db.exec(`
      CREATE TABLE file (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        unique_id TEXT NOT NULL UNIQUE,
        media_type INTEGER NOT NULL,
        path TEXT NOT NULL,
        size INTEGER NOT NULL DEFAULT 0,
        md5 TEXT NOT NULL,
        upload_status INTEGER NOT NULL DEFAULT 0,
        upload_token TEXT NOT NULL,
        multipart_upload_id TEXT,
        multipart_part_size INTEGER,
        multipart_part_num INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      )
    `);
    db.exec('CREATE INDEX idx_file_md5 ON file (md5)');
    db.exec('CREATE INDEX idx_file_deleted_at ON file (deleted_at)');

    // A V1 template. raw_param keeps the app's whole CreateTemplateParam so
    // the detail endpoint can return fields that have no column of their own.
    // tags is a JSON array of strings.
    db.exec(`
      CREATE TABLE template (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        category_id TEXT NOT NULL DEFAULT 'others',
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
    db.exec('CREATE INDEX idx_template_status_created ON template (status, created_at)');
    db.exec('CREATE INDEX idx_template_deleted_at ON template (deleted_at)');

    // Single-row store settings. api_key_hash is null until the admin
    // generates a Store key.
    db.exec(`
      CREATE TABLE setting (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        store_name TEXT NOT NULL DEFAULT '',
        api_key_hash TEXT,
        updated_at TEXT NOT NULL
      )
    `);
  },
};

export default baseline;
