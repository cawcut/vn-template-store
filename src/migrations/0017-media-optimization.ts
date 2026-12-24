import type { Migration } from './types.js';

const migration: Migration = {
  id: '0017-media-optimization',
  up(db) {
    db.exec(`
      CREATE TABLE media_optimization_setting (
        id INTEGER PRIMARY KEY CHECK (id=1),
        cover_max_edge INTEGER NOT NULL DEFAULT 720 CHECK (cover_max_edge IN (480,720,960)),
        preview_max_edge INTEGER NOT NULL DEFAULT 960 CHECK (preview_max_edge IN (720,960,1280)),
        preview_quality TEXT NOT NULL DEFAULT 'balanced' CHECK (preview_quality IN ('balanced','high','original'))
      );
      INSERT INTO media_optimization_setting(id) VALUES (1);
      CREATE TABLE template_media_optimization (
        template_id INTEGER NOT NULL REFERENCES template(id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('cover','preview')),
        source_file_id INTEGER NOT NULL REFERENCES file(id),
        output_file_id INTEGER REFERENCES file(id),
        max_edge INTEGER NOT NULL,
        quality TEXT NOT NULL,
        ready_at INTEGER NOT NULL DEFAULT 0,
        attempts INTEGER NOT NULL DEFAULT 0,
        lease TEXT,
        done INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(template_id,kind)
      );
      CREATE INDEX template_media_optimization_pending ON template_media_optimization(ready_at) WHERE done=0;
      CREATE INDEX template_media_optimization_output ON template_media_optimization(output_file_id) WHERE output_file_id IS NOT NULL;
    `);
    const original = db.prepare("SELECT sql FROM sqlite_schema WHERE name='live_file_reference'").get() as { sql: string };
    db.exec(`DROP VIEW live_file_reference;
      ${original.sql}
      UNION
      SELECT f.id, f.path FROM template_media_optimization j JOIN file f ON f.id=j.output_file_id;
      CREATE TRIGGER template_media_optimization_remove AFTER UPDATE OF deleted_at ON template
      WHEN NEW.deleted_at IS NOT NULL
      BEGIN DELETE FROM template_media_optimization WHERE template_id=NEW.id; END;
      CREATE TRIGGER template_media_optimization_publish AFTER UPDATE OF output_file_id ON template_media_optimization
      WHEN OLD.output_file_id IS NOT NEW.output_file_id
      BEGIN
        UPDATE file_gc SET ever_referenced=1, orphaned_at=NULL WHERE path=(SELECT path FROM file WHERE id=NEW.output_file_id);
        UPDATE showcase_revision SET version=version+1 WHERE id=1;
      END;
      CREATE TRIGGER template_media_optimization_cover_overwrite AFTER UPDATE OF upload_status ON file
      WHEN OLD.upload_status=1 AND NEW.upload_status=1 AND NEW.path GLOB '*_cover.jpg'
      BEGIN
        DELETE FROM template_media_optimization WHERE kind='cover' AND source_file_id=NEW.id;
        INSERT INTO template_media_optimization(template_id,kind,source_file_id,max_edge,quality)
        SELECT t.id,'cover',NEW.id,s.cover_max_edge,s.preview_quality FROM template t
        JOIN media_optimization_setting s ON s.id=1 WHERE t.cover_file_id=NEW.id AND t.deleted_at IS NULL;
        UPDATE showcase_revision SET version=version+1 WHERE id=1 AND changes()>0;
      END;
    `);
    for (const [kind, column, edge] of [
      ['cover', 'cover_file_id', 'cover_max_edge'],
      ['preview', 'preview_file_id', 'preview_max_edge'],
    ]) {
      for (const event of ['insert', 'update']) {
        db.exec(`CREATE TRIGGER template_media_optimization_${kind}_${event}
          AFTER ${event === 'insert' ? 'INSERT' : 'UPDATE OF ' + column} ON template
          WHEN ${event === 'insert' ? 'NEW.deleted_at IS NULL' : `NEW.deleted_at IS NULL AND OLD.${column} IS NOT NEW.${column}`}
          BEGIN
            DELETE FROM template_media_optimization WHERE template_id=NEW.id AND kind='${kind}';
            INSERT INTO template_media_optimization(template_id, kind, source_file_id, max_edge, quality)
            SELECT NEW.id, '${kind}', NEW.${column}, ${edge}, preview_quality
            FROM media_optimization_setting
            WHERE id=1 AND NEW.${column} IS NOT NULL
              AND ('${kind}'='cover' OR preview_quality<>'original');
          END;`);
      }
    }
  },
};
export default migration;
