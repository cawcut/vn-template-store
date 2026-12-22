import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AUTH,
  MEDIA_TYPE_COVER_IMG,
  MEDIA_TYPE_VIDEO,
  MEDIA_TYPE_VNT,
  type StoreApp,
  localPath,
  startServer,
  uploadWithForm,
} from './helpers/server.js';

async function uploadTemplateFiles(app: StoreApp) {
  const vnt = await uploadWithForm(app, Buffer.from('vnt payload'), MEDIA_TYPE_VNT);
  const cover = await uploadWithForm(app, Buffer.from('cover payload'), MEDIA_TYPE_COVER_IMG);
  const preview = await uploadWithForm(app, Buffer.from('preview payload'), MEDIA_TYPE_VIDEO);
  return { vnt, cover, preview };
}

function createTemplate(app: StoreApp, param: Record<string, unknown>) {
  return app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/template?client_country_code=TW&client_system_language=zh&zone=asia',
    headers: AUTH,
    payload: param,
  });
}

test('a created template is returned in VN shape and readable by id and uuid', async (t) => {
  const app = await startServer(t);
  const files = await uploadTemplateFiles(app);

  const created = await createTemplate(app, {
    creation_type: 3,
    duration: 15000,
    clips: 4,
    tags: 'travel, summer ,',
    title: 'Summer trip',
    description: 'Four clips, beat synced',
    background: files.cover.file_key,
    postvideourl: files.preview.file_key,
    vnt_url: files.vnt.file_key,
    pixel_width: 1080,
    pixel_height: 1920,
    frame: '9:16',
    version: 1,
  });
  assert.equal(created.statusCode, 200);
  const body = created.json();
  assert.equal(body.code, 1);
  const template = body.data;
  assert.equal(template.title, 'Summer trip');
  assert.equal(template.description, 'Four clips, beat synced');
  assert.equal(template.tags, 'travel,summer');
  assert.equal(template.creation_type, 3);
  assert.equal(template.duration, 15000);
  assert.equal(template.clips, 4);
  assert.equal(template.frame, '9:16');
  assert.equal(template.pixel_width, 1080);
  assert.equal(template.pixel_height, 1920);
  assert.equal(template.version, 1);
  assert.equal(template.category_id, 'others');
  assert.equal(template.vnt_url, files.vnt.file_key);
  assert.equal(template.background, files.cover.file_key);
  assert.equal(template.postvideourl, files.preview.file_key);
  assert.match(template.uuid, /^[0-9a-f]{32}$/);
  assert.ok(Number.isInteger(template.id) && template.id > 0);
  // Fields the store cannot know come back as defaults, never missing.
  assert.equal(template.apply_num, 0);
  assert.equal(template.like_num, 0);
  assert.equal(template.liked, false);
  assert.deepEqual(template.thumbnails, []);
  assert.equal(template.author, '');
  assert.equal(template.type, 1);
  assert.equal(template.publish_status, true);
  assert.equal(template.payment_type, 'free');
  assert.equal(typeof template.create_time_ms, 'number');

  const byId = await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/${template.id}` });
  assert.deepEqual(byId.json(), body);
  const byUuid = await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/unique_id/${template.uuid}` });
  assert.deepEqual(byUuid.json(), body);

  // The VNT behind vnt_url is what the app downloads.
  const download = await app.inject({ method: 'GET', url: localPath(template.vnt_url) });
  assert.deepEqual(download.rawPayload, Buffer.from('vnt payload'));
});

test('without a preview video the template falls back to its cover, like VN', async (t) => {
  const app = await startServer(t);
  const files = await uploadTemplateFiles(app);
  const template = (
    await createTemplate(app, { creation_type: 3, title: 'No preview', background: files.cover.file_key, vnt_url: files.vnt.file_key })
  ).json().data;
  assert.equal(template.postvideourl, files.cover.file_key);
});

test('a graphic template VNT (media_type 14) is accepted and stored as .flow, like VN', async (t) => {
  const app = await startServer(t);
  const vnt = await uploadWithForm(app, Buffer.from('graphic vnt payload'), 14);
  assert.match(vnt.file_key, /\.flow$/);
  const created = await createTemplate(app, { creation_type: 4, title: 'Poster', vnt_url: vnt.file_key });
  assert.equal(created.json().code, 1);
  assert.equal(created.json().data.vnt_url, vnt.file_key);
});

test('creating a template is refused for bad input', async (t) => {
  const app = await startServer(t);
  const files = await uploadTemplateFiles(app);
  const base = { creation_type: 3, title: 'T', background: files.cover.file_key, vnt_url: files.vnt.file_key };

  const cases: Array<[string, Record<string, unknown>]> = [
    ['no vnt_url', { ...base, vnt_url: '' }],
    ['a vnt_url the store did not issue', { ...base, vnt_url: 'https://cdn.example.com/files/abc.vnt' }],
    ['a vnt_url whose upload was never confirmed', { ...base, vnt_url: files.vnt.file_key.replace(/[0-9a-f]{32}/, '0'.repeat(32)) }],
    ['a vnt_url that is not a VNT package', { ...base, vnt_url: files.preview.file_key }],
    ['a template version other than 1', { ...base, version: 2 }],
    ['a title over 128 characters', { ...base, title: 'x'.repeat(129) }],
    ['a description over 512 characters', { ...base, description: 'x'.repeat(513) }],
    ['more than 30 tags', { ...base, tags: Array.from({ length: 31 }, (_, i) => `t${i}`).join(',') }],
    ['a tag over 30 characters', { ...base, tags: 'x'.repeat(31) }],
  ];
  for (const [name, param] of cases) {
    const response = await createTemplate(app, param);
    assert.equal(response.json().code, -2, name);
  }

  const anonymous = await app.inject({ method: 'POST', url: '/vnflow/api/v1/user/template', payload: base });
  assert.equal(anonymous.statusCode, 401);
});

test('an unknown template answers template not found', async (t) => {
  const app = await startServer(t);
  const byId = await app.inject({ method: 'GET', url: '/vnflow/api/v1/public/template/999' });
  assert.deepEqual(byId.json(), { code: 302000003, msg: 'template not found' });
  const byUuid = await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/unique_id/${'0'.repeat(32)}` });
  assert.equal(byUuid.json().code, 302000003);
  const badId = await app.inject({ method: 'GET', url: '/vnflow/api/v1/public/template/abc' });
  assert.equal(badId.json().code, -2);
});

test('clip_count is accepted for clips, and clips wins when both are sent', async (t) => {
  const app = await startServer(t);
  const files = await uploadTemplateFiles(app);
  const fromClipCount = (await createTemplate(app, { creation_type: 3, title: 'A', vnt_url: files.vnt.file_key, clip_count: 5 })).json()
    .data;
  assert.equal(fromClipCount.clips, 5);
  const byUuid = await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/unique_id/${fromClipCount.uuid}` });
  assert.equal(byUuid.json().data.clips, 5);
  const showcase = (await app.inject({ method: 'GET', url: `/api/public/templates/${fromClipCount.id}` })).json();
  assert.equal(showcase.clips, 5);

  const both = (await createTemplate(app, { creation_type: 3, title: 'B', vnt_url: files.vnt.file_key, clips: 3, clip_count: 9 })).json().data;
  assert.equal(both.clips, 3);
});
