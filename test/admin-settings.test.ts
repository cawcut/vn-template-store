import assert from 'node:assert/strict';
import test from 'node:test';

import Database from 'better-sqlite3';

import { migrations } from '../src/migrations/index.js';
import { runMigrations } from '../src/migrations/run.js';
import { getSettings, seedSettings } from '../src/settings.js';

import { AUTH, PUBLIC_URL, STORE_KEY, signInReady, startServer } from './helpers/server.js';

test('the admin renames the store and the showcase and Verify pick it up', async (t) => {
  const app = await startServer(t);
  const cookie = await signInReady(app);
  const settings = await app.inject({ method: 'GET', url: '/api/admin/settings', headers: { cookie } });
  assert.deepEqual(settings.json(), { store_name: 'Arvin Templates', site_language: 'en', has_store_key: true });

  const renamed = await app.inject({
    method: 'PUT',
    url: '/api/admin/settings',
    headers: { cookie, origin: PUBLIC_URL },
    payload: { store_name: '  Night Owl Templates  ' },
  });
  assert.equal(renamed.statusCode, 200);
  assert.deepEqual(renamed.json(), { store_name: 'Night Owl Templates', site_language: 'en', has_store_key: true });

  assert.equal((await app.inject({ method: 'GET', url: '/api/public/store' })).json().store_name, 'Night Owl Templates');
  const verify = await app.inject({ method: 'GET', url: '/vnflow/api/v1/user/store/verify', headers: AUTH });
  assert.equal(verify.json().data.store_name, 'Night Owl Templates');
});

test('installation selects the storefront language and admin cannot override it', async (t) => {
  const app = await startServer(t, { SITE_LANGUAGE: 'ja' });
  const url = '/api/admin/settings';
  const cookie = await signInReady(app);
  const headers = { cookie, origin: PUBLIC_URL };
  const payload = { store_name: 'Must not be saved', site_language: 'ko' };
  const unsigned = await app.inject({ method: 'PUT', url, headers: { origin: PUBLIC_URL }, payload });
  assert.equal(unsigned.statusCode, 401);

  const rejected = await app.inject({ method: 'PUT', url, headers, payload });
  assert.equal(rejected.statusCode, 400);
  assert.equal(rejected.json().error, 'site_language_read_only');

  const settings = await app.inject({ method: 'GET', url, headers });
  assert.equal(settings.json().site_language, 'ja');
  const published = await app.inject({ method: 'GET', url: '/api/public/store' });
  assert.equal(published.json().site_language, 'ja');
  assert.equal(published.json().store_name, 'Arvin Templates');
});

test('initialization preserves a storefront language saved by an earlier release', () => {
  const db = new Database(':memory:');
  const newMigration = '0014-showcase-auto-publish';
  try {
    runMigrations(db, migrations.filter((migration) => migration.id !== newMigration));
    seedSettings(db, '', 'Existing store');
    db.prepare('UPDATE setting SET site_language = ? WHERE id = 1').run('ko');
    assert.deepEqual(runMigrations(db), [newMigration]);
    seedSettings(db, STORE_KEY, 'Existing store', 'ja');
    assert.equal(getSettings(db).siteLanguage, 'ko');
  } finally {
    db.close();
  }
});

test('the store name must be 1 to 64 characters', async (t) => {
  const app = await startServer(t);
  const cookie = await signInReady(app);
  for (const storeName of ['', '   ', 'x'.repeat(65), 42]) {
    const response = await app.inject({
      method: 'PUT',
      url: '/api/admin/settings',
      headers: { cookie, origin: PUBLIC_URL },
      payload: { store_name: storeName },
    });
    assert.equal(response.statusCode, 400, JSON.stringify(storeName));
  }
});

test('a new Store key is shown once, works at once and retires the old one', async (t) => {
  const app = await startServer(t);
  const cookie = await signInReady(app);
  const generated = await app.inject({ method: 'POST', url: '/api/admin/store-key', headers: { cookie, origin: PUBLIC_URL } });
  assert.equal(generated.statusCode, 200);
  const { store_key: storeKey } = generated.json();
  assert.match(storeKey, /^[A-Za-z0-9_-]{32,}$/);
  assert.notEqual(storeKey, STORE_KEY);

  const settings = await app.inject({ method: 'GET', url: '/api/admin/settings', headers: { cookie } });
  assert.equal(JSON.stringify(settings.json()).includes(storeKey), false, 'the key is never shown again');

  const withNew = await app.inject({
    method: 'GET',
    url: '/vnflow/api/v1/user/store/verify',
    headers: { authorization: `Bearer ${storeKey}` },
  });
  assert.equal(withNew.statusCode, 200);
  const withOld = await app.inject({ method: 'GET', url: '/vnflow/api/v1/user/store/verify', headers: AUTH });
  assert.equal(withOld.statusCode, 401);
});

test('a store started without STORE_KEY gets its first key from the admin page', async (t) => {
  const app = await startServer(t, { STORE_KEY: '' });
  const cookie = await signInReady(app);
  assert.equal((await app.inject({ method: 'GET', url: '/api/admin/settings', headers: { cookie } })).json().has_store_key, false);
  const generated = await app.inject({ method: 'POST', url: '/api/admin/store-key', headers: { cookie, origin: PUBLIC_URL } });
  const verify = await app.inject({
    method: 'GET',
    url: '/vnflow/api/v1/user/store/verify',
    headers: { authorization: `Bearer ${generated.json().store_key}` },
  });
  assert.equal(verify.statusCode, 200);
});
