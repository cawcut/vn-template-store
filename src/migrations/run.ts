import type Database from 'better-sqlite3';

import { migrations } from './index.js';
import type { Migration } from './types.js';

// Applies every listed migration not yet recorded in schema_migrations, in
// order, each in its own transaction with its record. A failure rolls back
// that migration only and stops startup; earlier ones stay applied. A
// database that has migrations this build does not know came from a newer
// image: refuse rather than run old code against a newer schema.
export function runMigrations(db: Database.Database, list: Migration[] = migrations): string[] {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  const applied = new Set(
    (db.prepare('SELECT id FROM schema_migrations').all() as Array<{ id: string }>).map((row) => row.id),
  );
  const known = new Set(list.map((migration) => migration.id));
  const unknown = [...applied].filter((id) => !known.has(id));
  if (unknown.length > 0) {
    throw new Error(`The database has migrations this build does not know: ${unknown.join(', ')}`);
  }

  const record = db.prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)');
  const ran: string[] = [];
  for (const migration of list) {
    if (applied.has(migration.id)) continue;
    const foreignKeys = db.pragma('foreign_keys', { simple: true });
    if (migration.foreignKeysOff) db.pragma('foreign_keys = OFF');
    try {
      db.transaction(() => {
        migration.up(db);
        for (const table of migration.foreignKeysOff?.check ?? []) {
          if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)) continue;
          const broken = db.pragma(`foreign_key_check(${table})`) as unknown[];
          if (broken.length > 0) throw new Error(`${migration.id} left ${broken.length} broken foreign key references in ${table}`);
        }
        record.run(migration.id, new Date().toISOString());
      })();
    } finally {
      if (migration.foreignKeysOff) db.pragma(`foreign_keys = ${foreignKeys ? 'ON' : 'OFF'}`);
    }
    ran.push(migration.id);
  }
  return ran;
}
