import type { Migration } from './types.js';

const migration: Migration = {
  id: '0014-site-language',
  up(db) {
    db.exec("ALTER TABLE setting ADD COLUMN site_language TEXT NOT NULL DEFAULT 'en'");
  },
};

export default migration;
