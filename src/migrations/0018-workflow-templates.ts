import type { Migration } from './types.js';

// Workflow templates (creation_type 7), as VN's cloud keeps them: the id of
// the public workflow the app runs on VN's workflow service, the JSON that
// defines its inputs (media_type 10033), input and output counts, and
// ordered intro images and videos. The store only distributes them; the
// workflow itself never runs here.
//
// File GC learns the new references: live_file_reference is extended, and
// the template triggers are rebuilt to watch workflow_inputs_file_id, with
// new triggers for template_intro_file.
const workflowTemplates: Migration = {
  id: '0018-workflow-templates',
  up(db) {
    db.exec(`
      ALTER TABLE template ADD COLUMN public_workflow_id TEXT;
      ALTER TABLE template ADD COLUMN workflow_inputs_file_id INTEGER REFERENCES file (id);
      ALTER TABLE template ADD COLUMN workflow_meta TEXT;
      CREATE INDEX idx_gc_template_workflow_inputs_file_id ON template (workflow_inputs_file_id) WHERE deleted_at IS NULL;
      CREATE TABLE template_intro_file (
        template_id INTEGER NOT NULL REFERENCES template (id),
        position INTEGER NOT NULL,
        file_id INTEGER NOT NULL REFERENCES file (id),
        PRIMARY KEY (template_id, position)
      );
      CREATE INDEX idx_gc_intro_file ON template_intro_file (file_id);
    `);

    const view = db.prepare("SELECT sql FROM sqlite_schema WHERE name='live_file_reference'").get() as { sql: string };
    db.exec(`DROP VIEW live_file_reference;
      ${view.sql}
      UNION
      SELECT f.id, f.path FROM template t JOIN file f ON f.id=t.workflow_inputs_file_id WHERE t.deleted_at IS NULL
      UNION
      SELECT f.id, f.path FROM template_intro_file i JOIN template t ON t.id=i.template_id JOIN file f ON f.id=i.file_id
        WHERE t.deleted_at IS NULL;
    `);

    // The same trigger bodies as 0013, with the new references.
    const references = {
      template: (row: string) =>
        `id IN (${row}.vnt_file_id, ${row}.ai_zip_file_id, ${row}.cover_file_id, ${row}.preview_file_id, ${row}.workflow_inputs_file_id)` +
        ` OR id IN (SELECT file_id FROM template_music WHERE template_id=${row}.id)` +
        ` OR id IN (SELECT file_id FROM template_intro_file WHERE template_id=${row}.id)`,
      template_intro_file: (row: string) => `id = ${row}.file_id`,
    };
    const watched: Record<keyof typeof references, string> = {
      template: 'vnt_file_id, ai_zip_file_id, cover_file_id, preview_file_id, workflow_inputs_file_id, deleted_at',
      template_intro_file: 'file_id, template_id',
    };
    for (const [table, referencesFor] of Object.entries(references) as Array<[keyof typeof references, (row: string) => string]>) {
      for (const operation of ['INSERT', 'UPDATE', 'DELETE']) {
        const name = `file_gc_${table}_${operation.toLowerCase()}`;
        db.exec(`DROP TRIGGER IF EXISTS ${name}`);
        const match =
          operation === 'INSERT'
            ? referencesFor('NEW')
            : operation === 'DELETE'
              ? referencesFor('OLD')
              : `(${referencesFor('OLD')}) OR (${referencesFor('NEW')})`;
        db.exec(`CREATE TRIGGER ${name} AFTER ${operation === 'UPDATE' ? `UPDATE OF ${watched[table]}` : operation} ON ${table}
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
  },
};

export default workflowTemplates;
