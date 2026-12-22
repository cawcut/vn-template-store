import type Database from 'better-sqlite3';

import type { Config } from './config.js';
import type { FileStorage } from './storage.js';

// What every route plugin needs.
export interface PublicationController {
  status?: () => { state: string; version?: string; error?: string } | Promise<{ state: string; version?: string; error?: string }>;
  publish?: () => Promise<void>;
}
export interface StoreContext {
  publication?: PublicationController;
  db: Database.Database;
  storage: FileStorage;
  config: Config;
}
