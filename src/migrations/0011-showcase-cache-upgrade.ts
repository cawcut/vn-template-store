import type { Migration } from './types.js';

const migration: Migration = {
  id: '0011-showcase-cache-upgrade',
  up(db) {
    const columns = db.pragma('table_info(showcase_cache)') as { name: string }[];
    if (!columns.some(column => column.name === 'nav_epoch')) {
      db.exec('ALTER TABLE showcase_cache ADD COLUMN nav_epoch INTEGER NOT NULL DEFAULT 0');
    }
    if (!columns.some(column => column.name === 'last_error')) {
      db.exec('ALTER TABLE showcase_cache ADD COLUMN last_error TEXT');
    }
  },
};
export default migration;
