import type { Migration } from './types.js';

/** Upgrade databases which already ran the early showcase migration. */
const migration: Migration = {
  id: '0009-showcase-removal',
  up(db) {
    const columns = db.pragma('table_info(showcase_revision)') as {name:string}[];
    if (!columns.some(column => column.name === 'removal')) {
      db.exec('ALTER TABLE showcase_revision ADD COLUMN removal INTEGER NOT NULL DEFAULT 0');
      db.exec('UPDATE showcase_revision SET version=version+1 WHERE id=1');
    }
    for (const [table, condition] of [
      ['template', "NEW.deleted_at IS NOT NULL OR (OLD.status='listed' AND NEW.status='unlisted')"],
      ['category', 'NEW.deleted_at IS NOT NULL OR (OLD.visible=1 AND NEW.visible=0)'],
      ['collection', 'NEW.deleted_at IS NOT NULL OR (OLD.visible=1 AND NEW.visible=0)'],
    ]) db.exec(`CREATE TRIGGER IF NOT EXISTS showcase_remove_${table} AFTER UPDATE ON ${table} WHEN ${condition} BEGIN UPDATE showcase_revision SET removal=removal+1 WHERE id=1; END;`);
  },
};
export default migration;
