import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { runMigrations } from './migrations/run.js';

// Opens DATA_DIR/store.db and applies pending migrations.
export function openDatabase(dataDir: string): Database.Database {
  mkdirSync(dataDir, { recursive: true });
  const db = new Database(path.join(dataDir, 'store.db'));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  // SQLite's lower() folds ASCII only; searches need É to match é too.
  db.function('unicode_lower', { deterministic: true }, (value: unknown) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  );
  runMigrations(db);
  return db;
}
