import type Database from 'better-sqlite3';
import { isSupportedLocale, type Locale } from './showcase-locales.js';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export interface StoreSettings {
  storeName: string;
  siteLanguage: Locale;
  apiKeyHash: string | null;
}

// Store keys are long random strings, so a plain SHA-256 is enough at rest;
// a slow password hash would only add latency to every upload request.
export function hashStoreKey(key: string): string {
  return createHash('sha256').update(key, 'utf8').digest('hex');
}

export function getSettings(db: Database.Database): StoreSettings {
  const row = db.prepare('SELECT store_name, api_key_hash, site_language FROM setting WHERE id = 1').get() as
    | { store_name: string; api_key_hash: string | null; site_language: string }
    | undefined;
  return {
    storeName: row?.store_name ?? '',
    siteLanguage: isSupportedLocale(row?.site_language) ? row.site_language : 'en',
    apiKeyHash: row?.api_key_hash ?? null,
  };
}

// The storefront language is set only when creating the settings row.
// The initial STORE_KEY can fill an empty key but cannot replace one saved in Admin.
export function seedSettings(db: Database.Database, storeKey: string, storeName: string, siteLanguage: Locale = 'en'): void {
  db.prepare(
    `INSERT INTO setting (id, store_name, api_key_hash, site_language, updated_at)
     VALUES (1, @storeName, NULL, @siteLanguage, @now)
     ON CONFLICT (id) DO NOTHING`,
  ).run({ storeName, siteLanguage, now: new Date().toISOString() });
  if (!storeKey) return;
  db.prepare(
    `UPDATE setting
     SET api_key_hash = @hash,
         store_name = CASE WHEN store_name = '' THEN @storeName ELSE store_name END,
         updated_at = @now
     WHERE id = 1 AND api_key_hash IS NULL`,
  ).run({ hash: hashStoreKey(storeKey), storeName, now: new Date().toISOString() });
}

export function isValidStoreKey(db: Database.Database, key: string): boolean {
  if (!key) return false;
  const { apiKeyHash } = getSettings(db);
  if (!apiKeyHash) return false;
  const expected = Buffer.from(apiKeyHash, 'hex');
  const actual = Buffer.from(hashStoreKey(key), 'hex');
  // A hand-edited or malformed hash must refuse the key, not throw.
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}

export const STORE_NAME_MAX_LENGTH = 64;

export function setStoreName(db: Database.Database, storeName: string): void {
  db.prepare('UPDATE setting SET store_name = ?, updated_at = ? WHERE id = 1')
    .run(storeName, new Date().toISOString());
}

// Replaces the Store key and returns the new one; only its hash is kept, so
// this is the one time it can be shown. The old key stops working at once.
export function rotateStoreKey(db: Database.Database): string {
  const key = randomBytes(32).toString('base64url');
  db.prepare('UPDATE setting SET api_key_hash = ?, updated_at = ? WHERE id = 1').run(hashStoreKey(key), new Date().toISOString());
  return key;
}
