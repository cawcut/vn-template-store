import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildServer, redactAccessToken } from '../src/server.js';
import { STORE_KEY, startServer } from './helpers/server.js';

test('healthz answers without auth', async (t) => {
  const app = await startServer(t);
  const response = await app.inject({ method: 'GET', url: '/healthz' });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.equal(body.ok, true);
  assert.match(body.version, /^\d+\.\d+\.\d+/);
});

test('healthz reports the version and commit baked into the image', async (t) => {
  const app = await startServer(t, { APP_VERSION: '0.2.0-rc.1', APP_COMMIT: 'ca22272' });
  const response = await app.inject({ method: 'GET', url: '/healthz' });
  assert.deepEqual(response.json(), { ok: true, version: '0.2.0-rc.1', commit: 'ca22272', storage: 'local' });
});

test('verify returns the store name for a valid Bearer Store key', async (t) => {
  const app = await startServer(t);
  const response = await app.inject({
    method: 'GET',
    url: '/vnflow/api/v1/user/store/verify',
    headers: { authorization: `Bearer ${STORE_KEY}` },
  });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { code: 1, msg: 'success', data: { store_name: 'Arvin Templates' } });
});

test('verify accepts a bare Store key and the access_token query parameter', async (t) => {
  const app = await startServer(t);
  const bare = await app.inject({
    method: 'GET',
    url: '/vnflow/api/v1/user/store/verify',
    headers: { authorization: STORE_KEY },
  });
  assert.equal(bare.statusCode, 200);
  const query = await app.inject({ method: 'GET', url: `/vnflow/api/v1/user/store/verify?access_token=${STORE_KEY}` });
  assert.equal(query.statusCode, 200);
});

test('verify answers 401 with the VN auth error for a wrong or missing key', async (t) => {
  const app = await startServer(t);
  const wrong = await app.inject({
    method: 'GET',
    url: '/vnflow/api/v1/user/store/verify',
    headers: { authorization: 'Bearer not-the-key' },
  });
  assert.equal(wrong.statusCode, 401);
  assert.deepEqual(wrong.json(), { code: -10, msg: 'INVALID_SESSION' });
  const missing = await app.inject({ method: 'GET', url: '/vnflow/api/v1/user/store/verify' });
  assert.equal(missing.statusCode, 401);
});

test('no Store key configured means every app request is refused', async (t) => {
  const app = await startServer(t, { STORE_KEY: '' });
  const response = await app.inject({
    method: 'GET',
    url: '/vnflow/api/v1/user/store/verify',
    headers: { authorization: `Bearer ${STORE_KEY}` },
  });
  assert.equal(response.statusCode, 401);
});

test('access_token is redacted from logged URLs', () => {
  assert.equal(redactAccessToken('/vnflow/api/v1/user/store/verify?access_token=secret&x=1'), '/vnflow/api/v1/user/store/verify?access_token=REDACTED&x=1');
  assert.equal(redactAccessToken('/upload/part/abc/1?token=secret'), '/upload/part/abc/1?token=REDACTED');
  assert.equal(redactAccessToken('/healthz'), '/healthz');
});

test('the Store key survives a restart without STORE_KEY set again', async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'vn-template-store-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const first = await buildServer({ env: { DATA_DIR: dataDir, STORE_KEY, STORE_NAME: 'Arvin Templates' }, logger: false });
  await first.close();
  const second = await buildServer({ env: { DATA_DIR: dataDir }, logger: false });
  t.after(() => second.close());
  const response = await second.inject({
    method: 'GET',
    url: '/vnflow/api/v1/user/store/verify',
    headers: { authorization: `Bearer ${STORE_KEY}` },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().data.store_name, 'Arvin Templates');
});


test('web rebuilds serve the current HTML and new assets without a restart', async (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), 'vn-web-rebuild-'));
  const webDistDirectory = path.join(directory, 'web');
  const assets = path.join(webDistDirectory, 'assets');
  mkdirSync(assets, { recursive: true });
  const indexPath = path.join(webDistDirectory, 'index.html');
  writeFileSync(indexPath, '<script src="/assets/old.js"></script>');
  writeFileSync(path.join(assets, 'old.js'), 'old');
  const app = await buildServer({
    env: { DATA_DIR: path.join(directory, 'data'), STORE_KEY },
    logger: false,
    webDistDirectory,
  });
  t.after(async () => {
    await app.close();
    rmSync(directory, { recursive: true, force: true });
  });
  assert.match((await app.inject('/')).body, /old.js/);
  assert.equal((await app.inject('/assets/old.js')).statusCode, 200);
  unlinkSync(path.join(assets, 'old.js'));
  writeFileSync(path.join(assets, 'new.js'), 'new');
  writeFileSync(indexPath, '<script src="/assets/new.js"></script>');
  const response = await app.inject('/');
  assert.match(response.body, /new.js/);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal((await app.inject('/assets/new.js')).body, 'new');
  assert.equal((await app.inject('/assets/old.js')).statusCode, 404);
  assert.equal((await app.inject('/not-a-page')).statusCode, 404);
  assert.equal((await app.inject('/api/not-an-api')).statusCode, 404);
});
