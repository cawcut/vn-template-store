import type Database from 'better-sqlite3';

import { STORE_NAME_MAX_LENGTH, getSettings, rotateStoreKey, setStoreName } from '../settings.js';
import { fail, field, ok } from './result.js';

// The store's name and Store key.
export function createSettingsService(db: Database.Database, vnAppUrl?: string) {
  const view = () => {
    const settings = getSettings(db);
    return {
      store_name: settings.storeName,
      site_language: settings.siteLanguage,
      has_store_key: settings.apiKeyHash !== null,
      ...(vnAppUrl && { vn_app_url: vnAppUrl }),
    };
  };

  return {
    get: view,

    update(body: unknown) {
      if (field(body, 'site_language') !== undefined) {
        return fail(400, 'site_language_read_only', 'The storefront language is configured at installation.');
      }
      const rawName = field(body, 'store_name');
      const storeName = typeof rawName === 'string' ? rawName.trim() : '';
      if (!storeName || [...storeName].length > STORE_NAME_MAX_LENGTH) {
        return fail(400, 'invalid_store_name', `Use 1 to ${STORE_NAME_MAX_LENGTH} characters`);
      }
      setStoreName(db, storeName);
      return ok(view());
    },

    // Returns the new key; the only time it can be read.
    rotateStoreKey: () => ({ store_key: rotateStoreKey(db) }),
  };
}
