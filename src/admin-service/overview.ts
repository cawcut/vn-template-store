import type Database from 'better-sqlite3';

import type { Config } from '../config.js';
import { getSettings } from '../settings.js';

// What an assistant reads first: the store and how much is in it.
export function createOverviewService(db: Database.Database, config: Config) {
  const count = (sql: string) => (db.prepare(sql).get() as { count: number }).count;
  return {
    get: () => ({
      store_name: getSettings(db).storeName,
      public_url: config.publicUrl,
      listed_templates: count("SELECT COUNT(*) AS count FROM template WHERE deleted_at IS NULL AND status = 'listed'"),
      unlisted_templates: count("SELECT COUNT(*) AS count FROM template WHERE deleted_at IS NULL AND status = 'unlisted'"),
      categories: count('SELECT COUNT(*) AS count FROM category WHERE deleted_at IS NULL'),
      collections: count('SELECT COUNT(*) AS count FROM collection WHERE deleted_at IS NULL'),
    }),
  };
}
