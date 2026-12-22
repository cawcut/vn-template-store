import assert from 'node:assert/strict';
import test from 'node:test';

import { AUTH, MEDIA_TYPE_VIDEO, type StoreApp, localPath, publishTemplate, startServer, uploadWithForm } from './helpers/server.js';

async function applyNum(app: StoreApp, id: number): Promise<number> {
  return (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/${id}` })).json().data.apply_num;
}

test('every Use report adds one to apply_num, without auth', async (t) => {
  const app = await startServer(t);
  const template = await publishTemplate(app);
  for (let i = 0; i < 2; i++) {
    const response = await app.inject({ method: 'POST', url: `/vnflow/api/v1/public/template/apply/${template.id}?zone=asia` });
    assert.deepEqual(response.json(), { code: 1, msg: 'success' });
  }
  assert.equal(await applyNum(app, template.id), 2);
});

test('the after-export report succeeds without counting', async (t) => {
  const app = await startServer(t);
  const template = await publishTemplate(app);
  const response = await app.inject({ method: 'POST', url: `/vnflow/api/v1/user/template/${template.id}/apply`, headers: AUTH });
  assert.deepEqual(response.json(), { code: 1, msg: 'success' });
  assert.equal(await applyNum(app, template.id), 0);
});

test('a Use report for an unknown template is accepted and changes nothing', async (t) => {
  const app = await startServer(t);
  const response = await app.inject({ method: 'POST', url: '/vnflow/api/v1/public/template/apply/999' });
  assert.equal(response.json().code, 1);
});

test('preview videos are served with byte ranges so browsers can seek', async (t) => {
  const app = await startServer(t);
  const video = await uploadWithForm(app, Buffer.from('0123456789'), MEDIA_TYPE_VIDEO);
  const response = await app.inject({ method: 'GET', url: localPath(video.file_key), headers: { range: 'bytes=2-5' } });
  assert.equal(response.statusCode, 206);
  assert.equal(response.headers['content-type'], 'video/mp4');
  assert.equal(response.body, '2345');
});

test('/files serves uploaded files only, never the database', async (t) => {
  const app = await startServer(t);
  for (const url of ['/files/../store.db', '/files/%2e%2e/store.db', '/files/']) {
    const response = await app.inject({ method: 'GET', url });
    assert.notEqual(response.statusCode, 200, url);
  }
});

test('reports with a JSON content type and an empty body are accepted', async (t) => {
  const app = await startServer(t);
  const response = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/public/template/apply/1',
    headers: { 'content-type': 'application/json' },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().code, 1);
});
