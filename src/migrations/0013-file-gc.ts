import type { Migration } from "./types.js";

// Jobs belong to physical paths, not file IDs: MD5 deduplication can make
// several file rows share the same object. Triggers also fence new references
// once deletion starts, including writes from another server process.
const migration: Migration = {
  id: "0013-file-gc",
  up(db) {
    db.exec(`
      CREATE INDEX idx_file_path ON file(path);
      CREATE TABLE file_gc (
        path TEXT PRIMARY KEY,
        ever_referenced INTEGER NOT NULL DEFAULT 0,
        orphaned_at TEXT,
        deletion_started_at TEXT,
        purged_at TEXT,
        last_error TEXT,
        last_attempted_at TEXT
      );
      CREATE INDEX idx_file_gc_pending ON file_gc(purged_at, orphaned_at);
      CREATE VIEW live_file_reference AS
        SELECT f.id, f.path FROM file f WHERE
          EXISTS (SELECT 1 FROM template t WHERE t.deleted_at IS NULL AND
            (t.vnt_file_id=f.id OR t.ai_zip_file_id=f.id OR t.cover_file_id=f.id OR t.preview_file_id=f.id))
          OR EXISTS (SELECT 1 FROM template_music m JOIN template t ON t.id=m.template_id
            WHERE m.file_id=f.id AND t.deleted_at IS NULL)
          OR EXISTS (SELECT 1 FROM collection c WHERE c.deleted_at IS NULL AND
            (c.cover_file_id=f.id OR c.banner_file_id=f.id))
          OR EXISTS (SELECT 1 FROM banner b WHERE b.deleted_at IS NULL AND b.image_file_id=f.id)
          OR EXISTS (SELECT 1 FROM category c WHERE c.deleted_at IS NULL AND instr(c.icon, f.path)>0)
          OR EXISTS (SELECT 1 FROM showcase_presentation p WHERE instr(p.content, f.path)>0);
      INSERT INTO file_gc(path, ever_referenced, orphaned_at)
        SELECT DISTINCT path, 1, strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM file;
    `);
    for (const column of [
      "vnt_file_id",
      "ai_zip_file_id",
      "cover_file_id",
      "preview_file_id",
    ]) {
      db.exec(
        `CREATE INDEX idx_gc_template_${column} ON template(${column}) WHERE deleted_at IS NULL`,
      );
    }
    db.exec("CREATE INDEX idx_gc_music_file ON template_music(file_id)");
    for (const column of ["cover_file_id", "banner_file_id"]) {
      db.exec(
        `CREATE INDEX idx_gc_collection_${column} ON collection(${column}) WHERE deleted_at IS NULL`,
      );
    }
    db.exec(
      "CREATE INDEX idx_gc_banner_file ON banner(image_file_id) WHERE deleted_at IS NULL",
    );

    const references = {
      template: (row: string) =>
        `id IN (${row}.vnt_file_id, ${row}.ai_zip_file_id, ${row}.cover_file_id, ${row}.preview_file_id) OR id IN (SELECT file_id FROM template_music WHERE template_id=${row}.id)`,
      template_music: (row: string) => `id = ${row}.file_id`,
      collection: (row: string) =>
        `id IN (${row}.cover_file_id, ${row}.banner_file_id)`,
      banner: (row: string) => `id = ${row}.image_file_id`,
      category: (row: string) => `instr(${row}.icon, path)>0`,
      showcase_presentation: (row: string) => `instr(${row}.content, path)>0`,
    };
    // Old detached files have no complete reference history. Conservatively
    // grant every existing path the longer grace period on upgrade.
    db.exec(
      "UPDATE file_gc SET orphaned_at=NULL WHERE path IN (SELECT path FROM live_file_reference)",
    );

    const watched: Record<string, string> = {
      template:
        "vnt_file_id, ai_zip_file_id, cover_file_id, preview_file_id, deleted_at",
      template_music: "file_id, template_id",
      collection: "cover_file_id, banner_file_id, deleted_at",
      banner: "image_file_id, deleted_at",
      category: "icon, deleted_at",
      showcase_presentation: "content",
    };
    for (const [table, referencesFor] of Object.entries(references)) {
      for (const operation of ["INSERT", "UPDATE", "DELETE"]) {
        const match =
          operation === "INSERT"
            ? referencesFor("NEW")
            : operation === "DELETE"
              ? referencesFor("OLD")
              : `(${referencesFor("OLD")}) OR (${referencesFor("NEW")})`;
        db.exec(`CREATE TRIGGER file_gc_${table}_${operation.toLowerCase()} AFTER ${operation === "UPDATE" ? `UPDATE OF ${watched[table]}` : operation} ON ${table}
          BEGIN
            SELECT RAISE(ABORT, 'File is being reclaimed; upload it again') WHERE EXISTS (
              SELECT 1 FROM file_gc g JOIN live_file_reference r ON r.path=g.path
              WHERE g.deletion_started_at IS NOT NULL AND g.path IN (SELECT path FROM file WHERE ${match})
            );
            UPDATE file_gc SET ever_referenced=1,
              orphaned_at=CASE WHEN EXISTS(SELECT 1 FROM live_file_reference r WHERE r.path=file_gc.path)
                THEN NULL ELSE COALESCE(orphaned_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')) END
              WHERE path IN (SELECT path FROM file WHERE ${match});
          END;`);
      }
    }
    for (const operation of ["INSERT", "UPDATE OF path, upload_status"]) {
      const name = operation === "INSERT" ? "insert" : "update";
      db.exec(`CREATE TRIGGER file_gc_file_${name} AFTER ${operation} ON file BEGIN
        SELECT RAISE(ABORT, 'File is being reclaimed; upload it again') WHERE EXISTS (
          SELECT 1 FROM file_gc WHERE path=NEW.path AND deletion_started_at IS NOT NULL
        );
        INSERT INTO file_gc(path, orphaned_at) VALUES(NEW.path,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
          ON CONFLICT(path) DO NOTHING;
        UPDATE file_gc SET orphaned_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE path=NEW.path AND NEW.upload_status IN (1,2)
            AND NOT EXISTS(SELECT 1 FROM live_file_reference r WHERE r.path=file_gc.path);
      END;`);
    }
  },
};
export default migration;
