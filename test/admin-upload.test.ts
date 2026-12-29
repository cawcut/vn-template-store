import assert from 'node:assert/strict';
import test from 'node:test';

import { PUBLIC_URL, type StoreApp, adminClient, localPath, signInReady, startServer } from './helpers/server.js';

type Admin = Awaited<ReturnType<typeof adminClient>>;

const PART = 5 * 1024 * 1024;

// Uploads data in 5 MB parts through the admin API and returns its file_id.
async function adminUpload(admin: Admin, app: StoreApp, cookie: string, kind: string, data: Buffer, fileName = 'file.bin') {
  const started = await admin('POST', '/api/admin/uploads', { kind, file_size: data.length, file_name: fileName });
  assert.equal(started.statusCode, 201, started.body);
  const { upload_id: uploadId, part_size: partSize, part_count: partCount } = started.json();
  assert.equal(partSize, PART);
  for (let part = partCount; part >= 1; part--) {
    const response: Awaited<ReturnType<StoreApp['inject']>> = await app.inject({
      method: 'PUT',
      url: `/api/admin/uploads/${uploadId}/parts/${part}`,
      headers: { cookie, origin: PUBLIC_URL, 'content-type': 'application/octet-stream' },
      payload: data.subarray((part - 1) * partSize, part * partSize),
    });
    assert.equal(response.statusCode, 204, response.body);
  }
  const completed = await admin('POST', `/api/admin/uploads/${uploadId}/complete`);
  assert.equal(completed.statusCode, 200, completed.body);
  const publicFile = await app.inject({ method: 'GET', url: localPath(completed.json().file_url) });
  assert.equal(publicFile.statusCode, 200);
  assert.deepEqual(publicFile.rawPayload, data);
  const retried = await admin('POST', `/api/admin/uploads/${uploadId}/complete`);
  assert.equal(retried.statusCode, 200);
  assert.deepEqual(retried.json(), completed.json());
  return completed.json().file_id as string;
}

async function setup(t: test.TestContext) {
  const app = await startServer(t);
  const cookie = await signInReady(app);
  const admin = async (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({ method, url, headers: { cookie, origin: PUBLIC_URL }, ...(payload === undefined ? {} : { payload: payload as object }) });
  return { app, cookie, admin };
}

test('the admin uploads a new template and it is served like an app-published one', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const vnt = Buffer.alloc(PART * 2 + 123, 7);
  const cover = Buffer.from('jpeg bytes');
  const preview = Buffer.from('mp4 bytes');
  const category = (await admin('POST', '/api/admin/categories', { name: 'Travel' })).json();

  const vntId = await adminUpload(admin, app, cookie, 'vnt', vnt, 'trip.vnt');
  const coverId = await adminUpload(admin, app, cookie, 'cover', cover, 'cover.jpg');
  const previewId = await adminUpload(admin, app, cookie, 'preview', preview, 'preview.mp4');

  const created = await admin('POST', '/api/admin/templates', {
    title: ' Road trip ',
    description: 'Six clips',
    tags: ['travel', 'car'],
    category_id: category.id,
    vnt_file_id: vntId,
    cover_file_id: coverId,
    preview_file_id: previewId,
    duration: 15000,
    clips: 6,
    pixel_width: 1080,
    pixel_height: 1920,
  });
  assert.equal(created.statusCode, 201, created.body);
  const template = created.json();
  assert.equal(template.title, 'Road trip');
  assert.equal(template.status, 'listed');
  assert.equal(template.category_name, 'Travel');

  const appDetail = (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/unique_id/${template.uuid}` })).json();
  assert.equal(appDetail.code, 1);
  assert.equal(appDetail.data.creation_type, 3);
  assert.equal(appDetail.data.clips, 6);
  assert.equal(appDetail.data.tags, 'travel,car');
  assert.match(appDetail.data.vnt_url, /\.vnt$/);
  assert.deepEqual((await app.inject({ method: 'GET', url: localPath(appDetail.data.vnt_url) })).rawPayload, vnt);
  assert.deepEqual((await app.inject({ method: 'GET', url: localPath(appDetail.data.background) })).rawPayload, cover);
  assert.deepEqual((await app.inject({ method: 'GET', url: localPath(appDetail.data.postvideourl) })).rawPayload, preview);

  const showcase = (await app.inject({ method: 'GET', url: `/api/public/templates/${template.id}` })).json();
  assert.equal(showcase.duration, 15000);
  assert.equal(showcase.pixel_width, 1080);
});

test('a graphic VNT makes a graphic template (creation_type 4)', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const vntId = await adminUpload(admin, app, cookie, 'graphic_vnt', Buffer.from('graphic'), 'poster.vnt');
  const coverId = await adminUpload(admin, app, cookie, 'cover', Buffer.from('cover'), 'cover.jpg');
  const previewId = await adminUpload(admin, app, cookie, 'preview', Buffer.from('video'), 'preview.mp4');
  const template = (await admin('POST', '/api/admin/templates', { title: 'Poster', vnt_file_id: vntId, cover_file_id: coverId, preview_file_id: previewId })).json();
  const detail = (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/${template.id}` })).json();
  assert.equal(detail.data.creation_type, 4);
});

test('a graphic template needs no preview video: the app sees its cover as the preview', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const vntId = await adminUpload(admin, app, cookie, 'graphic_vnt', Buffer.from('graphic'), 'poster.vnt');
  const cover = Buffer.from('poster cover');
  const coverId = await adminUpload(admin, app, cookie, 'cover', cover, 'cover.jpg');
  const created = await admin('POST', '/api/admin/templates', { title: 'Poster', vnt_file_id: vntId, cover_file_id: coverId });
  assert.equal(created.statusCode, 201, created.body);
  const detail = (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/${created.json().id}` })).json();
  assert.equal(detail.data.postvideourl, detail.data.background);
  assert.deepEqual((await app.inject({ method: 'GET', url: localPath(detail.data.postvideourl) })).rawPayload, cover);

  const explicit = await admin('POST', '/api/admin/templates', { title: 'Poster 2', vnt_file_id: vntId, cover_file_id: coverId, preview_file_id: null });
  assert.equal(explicit.statusCode, 201, explicit.body);
  const wrong = await admin('POST', '/api/admin/templates', { title: 'Poster 3', vnt_file_id: vntId, cover_file_id: coverId, preview_file_id: 'missing' });
  assert.equal(wrong.statusCode, 400, wrong.body);
  assert.doesNotMatch(wrong.json().message, /required/);

  // Video VNT previews are optional too.
  const videoVnt = await adminUpload(admin, app, cookie, 'vnt', Buffer.from('video vnt'), 'video.vnt');
  const noPreview = await admin('POST', '/api/admin/templates', { title: 'Video', vnt_file_id: videoVnt, cover_file_id: coverId });
  assert.equal(noPreview.statusCode, 201, noPreview.body);
  assert.equal(noPreview.json().preview_file_url, '');
});

test('a graphic VNT may be a .flow file, as VN names it, and is served as .flow', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const flow = Buffer.from('graphic flow');
  const vntId = await adminUpload(admin, app, cookie, 'graphic_vnt', flow, 'poster.flow');
  const coverId = await adminUpload(admin, app, cookie, 'cover', Buffer.from('cover'), 'cover.jpg');
  const created = await admin('POST', '/api/admin/templates', { title: 'Poster', vnt_file_id: vntId, cover_file_id: coverId });
  assert.equal(created.statusCode, 201, created.body);
  const detail = (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/${created.json().id}` })).json();
  assert.match(detail.data.vnt_url, /\.flow$/);
  assert.deepEqual((await app.inject({ method: 'GET', url: localPath(detail.data.vnt_url) })).rawPayload, flow);

  // A .flow file is a graphic VNT, never a video one.
  const asVideo = await admin('POST', '/api/admin/uploads', { kind: 'vnt', file_size: 10, file_name: 'poster.flow' });
  assert.equal(asVideo.statusCode, 400, asVideo.body);
});

test('uploads are checked for kind, size and completeness', async (t) => {
  const { app, cookie, admin } = await setup(t);
  assert.equal((await admin('POST', '/api/admin/uploads', { kind: 'zip', file_size: 10, file_name: 'a' })).statusCode, 400);
  assert.equal((await admin('POST', '/api/admin/uploads', { kind: 'vnt', file_size: 0, file_name: 'a.vnt' })).statusCode, 400);
  assert.equal((await admin('POST', '/api/admin/uploads', { kind: 'vnt', file_size: 10, file_name: 'a.zip' })).statusCode, 400);
  assert.equal((await admin('POST', '/api/admin/uploads', { kind: 'graphic_vnt', file_size: 10 })).statusCode, 400);
  assert.equal(
    (await admin('POST', '/api/admin/uploads', { kind: 'vnt', file_size: 501 * 1024 * 1024, file_name: 'a.vnt' })).statusCode,
    413,
  );

  const started = (await admin('POST', '/api/admin/uploads', { kind: 'vnt', file_size: 20, file_name: 'a.vnt' })).json();
  const put = (part: number, payload: Buffer) =>
    app.inject({
      method: 'PUT',
      url: `/api/admin/uploads/${started.upload_id}/parts/${part}`,
      headers: { cookie, origin: PUBLIC_URL, 'content-type': 'application/octet-stream' },
      payload,
    });
  assert.equal((await put(2, Buffer.alloc(1))).statusCode, 404, 'no part 2 for a 20 byte file');
  assert.equal((await put(1, Buffer.alloc(21))).statusCode, 413);
  assert.equal((await admin('POST', `/api/admin/uploads/${started.upload_id}/complete`)).statusCode, 400, 'nothing uploaded yet');
  await put(1, Buffer.alloc(15));
  assert.equal((await admin('POST', `/api/admin/uploads/${started.upload_id}/complete`)).statusCode, 400, 'short part');
  await put(1, Buffer.alloc(20));
  assert.equal((await admin('POST', `/api/admin/uploads/${started.upload_id}/complete`)).statusCode, 200);
  assert.equal((await put(1, Buffer.alloc(20))).statusCode, 404, 'a completed upload takes no more parts');
});

test('creating a template is validated like publishing', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const vntId = await adminUpload(admin, app, cookie, 'vnt', Buffer.from('vnt'), 'a.vnt');
  const coverId = await adminUpload(admin, app, cookie, 'cover', Buffer.from('jpg'));
  const pending = (await admin('POST', '/api/admin/uploads', { kind: 'vnt', file_size: 10, file_name: 'a.vnt' })).json().upload_id;
  const cases: Array<[string, Record<string, unknown>]> = [
    ['no title', { vnt_file_id: vntId }],
    ['no VNT', { title: 'T' }],
    ['a cover as the VNT', { title: 'T', vnt_file_id: coverId }],
    ['a VNT as the cover', { title: 'T', vnt_file_id: vntId, cover_file_id: vntId }],
    ['an unfinished upload', { title: 'T', vnt_file_id: pending }],
    ['an unknown file', { title: 'T', vnt_file_id: '0'.repeat(32) }],
    ['an unknown category', { title: 'T', vnt_file_id: vntId, category_id: 999 }],
    ['too many tags', { title: 'T', vnt_file_id: vntId, tags: Array.from({ length: 31 }, (_, i) => `t${i}`) }],
    ['a negative duration', { title: 'T', vnt_file_id: vntId, duration: -1 }],
  ];
  for (const [name, body] of cases) {
    assert.equal((await admin('POST', '/api/admin/templates', body)).statusCode, 400, name);
  }
});

test('admin uploads need a session and the store origin', async (t) => {
  const { app, cookie } = await setup(t);
  const anonymous = await app.inject({ method: 'POST', url: '/api/admin/uploads', payload: { kind: 'vnt', file_size: 1, file_name: 'a' } });
  assert.equal(anonymous.statusCode, 401);
  const foreign = await app.inject({
    method: 'POST',
    url: '/api/admin/uploads',
    headers: { cookie, origin: 'http://evil.test' },
    payload: { kind: 'vnt', file_size: 1, file_name: 'a' },
  });
  assert.equal(foreign.statusCode, 403);
});

test('upload limits expose the configured size only to an authenticated admin', async (t) => {
  const app = await startServer(t, { MAX_UPLOAD_MB: '12' });
  assert.equal((await app.inject({ method: 'GET', url: '/api/admin/uploads/limits' })).statusCode, 401);
  const cookie = await signInReady(app);
  const response = await app.inject({ method: 'GET', url: '/api/admin/uploads/limits', headers: { cookie } });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().max_upload_bytes, 12 * 1024 * 1024);
});


test('admin can fill in missing duration and clips without changing other fields', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const vntId = await adminUpload(admin, app, cookie, 'vnt', Buffer.from('vnt'), 'metadata.vnt');
  const coverId = await adminUpload(admin, app, cookie, 'cover', Buffer.from('cover'), 'cover.jpg');
  const previewId = await adminUpload(admin, app, cookie, 'preview', Buffer.from('video'), 'preview.mp4');
  const created = (await admin('POST', '/api/admin/templates', { title: 'Metadata', vnt_file_id: vntId, cover_file_id: coverId, preview_file_id: previewId })).json();
  assert.equal(created.duration, null);
  assert.equal(created.clips, null);
  const path = `/api/admin/templates/${created.id}`;
  const patched = await admin('PATCH', path, { duration: 12345, clips: 7 });
  assert.equal(patched.statusCode, 200, patched.body);
  assert.equal(patched.json().duration, 12345);
  assert.equal(patched.json().clips, 7);
  await admin('PATCH', path, { title: 'Renamed' });
  const listed = (await admin('GET', '/api/admin/templates')).json().items[0];
  assert.equal(listed.duration, 12345);
  assert.equal(listed.clips, 7);
  const detail = (await app.inject({ method: 'GET', url: `/api/public/templates/${created.id}` })).json();
  assert.equal(detail.duration, 12345);
  assert.equal(detail.clips, 7);
  for (const value of [-1, 1.5, '3', Number.MAX_SAFE_INTEGER + 1]) {
    for (const field of ['duration', 'clips']) {
      assert.equal((await admin('PATCH', path, { [field]: value })).statusCode, 400);
    }
  }
  const cleared = (await admin('PATCH', path, { duration: null, clips: null })).json();
  assert.equal(cleared.duration, null);
  assert.equal(cleared.clips, null);
});


test('admin template creation requires a cover and validates optional preview uploads', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const vntId = await adminUpload(admin, app, cookie, 'vnt', Buffer.from('vnt'), 'required.vnt');
  const coverId = await adminUpload(admin, app, cookie, 'cover', Buffer.from('cover'), 'cover.jpg');
  const previewId = await adminUpload(admin, app, cookie, 'preview', Buffer.from('preview'), 'preview.mp4');
  const base = { title: 'Required media', vnt_file_id: vntId };
  const pendingCover = (await admin('POST', '/api/admin/uploads', { kind: 'cover', file_size: 10, file_name: 'pending.jpg' })).json().upload_id;
  for (const fields of [
    {},
    { preview_file_id: previewId },
    { cover_file_id: null, preview_file_id: previewId },
    { cover_file_id: previewId, preview_file_id: previewId },
    { cover_file_id: pendingCover, preview_file_id: previewId },
    { cover_file_id: coverId, preview_file_id: coverId },
    { cover_file_id: coverId, preview_file_id: 'missing' },
  ]) {
    const response = await admin('POST', '/api/admin/templates', { ...base, ...fields });
    assert.equal(response.statusCode, 400, response.body);
  }
  assert.equal((await admin('GET', '/api/admin/templates')).json().total, 0);
  const complete = await admin('POST', '/api/admin/templates', { ...base, cover_file_id: coverId, preview_file_id: previewId });
  assert.equal(complete.statusCode, 201, complete.body);
  assert.equal(complete.json().status, 'listed');
  const unpublished = await admin('POST', '/api/admin/templates', { ...base, cover_file_id: coverId, status: 'unlisted' });
  assert.equal(unpublished.statusCode, 201, unpublished.body);
  assert.equal(unpublished.json().status, 'unlisted');
  const publicDetail = await app.inject({ method: 'GET', url: `/api/templates/${unpublished.json().id}` });
  assert.equal(publicDetail.statusCode, 404);
  const invalidStatus = await admin('POST', '/api/admin/templates', { ...base, cover_file_id: coverId, status: 'draft' });
  assert.equal(invalidStatus.statusCode, 400);

  const withoutVideo = await admin('POST', '/api/admin/templates', { ...base, cover_file_id: coverId });
  assert.equal(withoutVideo.statusCode, 201, withoutVideo.body);
  assert.equal(withoutVideo.json().preview_file_url, '');
});

test('an uploaded template can only go in a category of its creation_type', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const vntId = await adminUpload(admin, app, cookie, 'graphic_vnt', Buffer.from('poster vnt'), 'poster.vnt');
  const coverId = await adminUpload(admin, app, cookie, 'cover', Buffer.from('poster cover'), 'cover.jpg');
  const previewId = await adminUpload(admin, app, cookie, 'preview', Buffer.from('poster preview'), 'preview.mp4');
  const videos = (await admin('POST', '/api/admin/categories', { name: 'Videos', creation_type: 3 })).json();
  const posters = (await admin('POST', '/api/admin/categories', { name: 'Posters', creation_type: 4 })).json();
  const base = { title: 'Poster', vnt_file_id: vntId, cover_file_id: coverId, preview_file_id: previewId };

  const refused = await admin('POST', '/api/admin/templates', { ...base, category_id: videos.id });
  assert.equal(refused.statusCode, 400);
  assert.equal(refused.json().error, 'category_type_mismatch');
  const created = await admin('POST', '/api/admin/templates', { ...base, category_id: posters.id });
  assert.equal(created.statusCode, 201, created.body);
  assert.equal(created.json().creation_type, 4);
});

test('admin can replace template media with finished uploads and optional photo previews can be removed', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const vnt = await adminUpload(admin, app, cookie, 'graphic_vnt', Buffer.from('photo'), 'photo.vnt');
  const cover = await adminUpload(admin, app, cookie, 'cover', Buffer.from('old cover'), 'old.jpg');
  const preview = await adminUpload(admin, app, cookie, 'preview', Buffer.from('old video'), 'old.mp4');
  const created = await admin('POST', '/api/admin/templates', { title: 'Photo media', vnt_file_id: vnt, cover_file_id: cover, preview_file_id: preview });
  assert.equal(created.statusCode, 201, created.body);
  const id = created.json().id;
  const newCover = await adminUpload(admin, app, cookie, 'cover', Buffer.from('new cover'), 'new.jpg');
  const newPreview = await adminUpload(admin, app, cookie, 'preview', Buffer.from('new video'), 'new.mp4');
  const edited = await admin('PATCH', `/api/admin/templates/${id}`, { cover_file_id: newCover, preview_file_id: newPreview });
  assert.equal(edited.statusCode, 200, edited.body);
  assert.match(edited.json().cover_file_url, new RegExp(newCover));
  assert.match(edited.json().preview_file_url, new RegExp(newPreview));
  const invalid = await admin('PATCH', `/api/admin/templates/${id}`, { cover_file_id: newPreview });
  assert.equal(invalid.statusCode, 400);
  const missing = await admin('PATCH', `/api/admin/templates/${id}`, { cover_file_id: null });
  assert.equal(missing.statusCode, 400);
  const removed = await admin('PATCH', `/api/admin/templates/${id}`, { preview_file_id: null });
  assert.equal(removed.statusCode, 200, removed.body);
  assert.equal(removed.json().preview_file_url, '');
  assert.equal(removed.json().preview_url, removed.json().cover_url);
});

test('admin template media edits reject unfinished uploads and allow removing preview video', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const vnt = await adminUpload(admin, app, cookie, 'vnt', Buffer.from('video'), 'video.vnt');
  const cover = await adminUpload(admin, app, cookie, 'cover', Buffer.from('cover'), 'cover.jpg');
  const preview = await adminUpload(admin, app, cookie, 'preview', Buffer.from('video'), 'preview.mp4');
  const created = await admin('POST', '/api/admin/templates', { title: 'Required video', vnt_file_id: vnt, cover_file_id: cover, preview_file_id: preview });
  const id = created.json().id;
  assert.equal((await admin('PATCH', `/api/admin/templates/${id}`, { preview_file_id: null })).statusCode, 200);
  const pending = await admin('POST', '/api/admin/uploads', { kind: 'cover', file_size: 10, file_name: 'pending.jpg' });
  assert.equal((await admin('PATCH', `/api/admin/templates/${id}`, { cover_file_id: pending.json().upload_id })).statusCode, 400);
  const unchanged = await admin('GET', '/api/admin/templates');
  const item = unchanged.json().items.find((row: { id: number }) => row.id === id);
  assert.equal(item.cover_file_url, created.json().cover_file_url);
  assert.equal(item.preview_file_url, '');
});

test('admin AI ZIP uploads publish as AIKit and enforce package and category types', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const ai = await adminUpload(admin, app, cookie, 'ai_zip', Buffer.from('AI package'), 'effect.zip');
  const cover = await adminUpload(admin, app, cookie, 'cover', Buffer.from('cover'), 'cover.jpg');
  const payload = { title: 'AI effect', ai_zip_file_id: ai, cover_file_id: cover };
  const created = await admin('POST', '/api/admin/templates', payload);
  assert.equal(created.statusCode, 201, created.body);
  assert.equal(created.json().creation_type, 5);
  const detail = (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/${created.json().id}` })).json().data;
  assert.equal(detail.vnt_url, '');
  assert.match(detail.ai_zip_url, /\.zip$/);
  assert.equal((await app.inject({ method: 'GET', url: localPath(detail.ai_zip_url) })).headers['content-type'], 'application/zip');
  for (const fields of [
    { ...payload, ai_zip_file_id: cover },
    { ...payload, vnt_file_id: ai },
    { title: 'Wrong package', vnt_file_id: ai, cover_file_id: cover },
  ]) assert.equal((await admin('POST', '/api/admin/templates', fields)).statusCode, 400);
  const category = (await admin('POST', '/api/admin/categories', { name: 'Video only', creation_type: 3 })).json();
  assert.equal((await admin('POST', '/api/admin/templates', { ...payload, category_id: category.id })).statusCode, 400);
  const draft = await admin('POST', '/api/admin/templates', { ...payload, status: 'unlisted' });
  assert.equal(draft.statusCode, 201, draft.body);
  assert.equal(draft.json().status, 'unlisted');
  const badName = await admin('POST', '/api/admin/uploads', { kind: 'ai_zip', file_size: 10, file_name: 'effect.vnt' });
  assert.equal(badName.statusCode, 400);
});
