import type Database from 'better-sqlite3';

// A forward-only schema change. `up` runs inside the runner's transaction,
// together with the row that records it, so it must not open its own.
export interface Migration {
  id: string;
  // Rebuilding a table other tables refer to needs foreign keys off, which
  // SQLite only allows outside a transaction. The runner turns them off
  // around the migration and, before committing, checks the references of
  // the tables listed (those the migration touched, and those that refer to
  // them), so leftovers elsewhere in an old database do not block startup.
  foreignKeysOff?: { check: string[] };
  up(db: Database.Database): void;
}
