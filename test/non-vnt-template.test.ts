import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  AUTH,
  MEDIA_TYPE_AI_ZIP,
  MEDIA_TYPE_AI_ZIP_V2,
  MEDIA_TYPE_COVER_IMG,
  MEDIA_TYPE_MP3,
  MEDIA_TYPE_VIDEO,
  type StoreApp,
  adminClient,
  publishTemplate,
  startServer,
  uploadWithForm,
} from './helpers/server.js';

function createTemplate(app: StoreApp, param: Record<string, unknown>) {
  return app.inject({ method: 'POST', url: '/vnflow/api/v1/user/template', headers: AUTH, payload: param });
}

async function getTemplate(app: StoreApp, id: number) {
  return (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/${id}` })).json();
}

// params as the app builds it: a JSON string whose music array carries the
// uploaded file_key, plus fields the store must keep untouched.
function musicParams(music: Array<Record<string, unknown>>, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ music, ...extra });
}

test('a music template keeps its uploaded and official music and needs no VNT', async (t) => {
  const app = await startServer(t);
  const song = await uploadWithForm(app, Buffer.from('song m4a'), MEDIA_TYPE_MP3);
  const cover = await uploadWithForm(app, Buffer.from('music cover'), MEDIA_TYPE_COVER_IMG);
  const params = musicParams(
    [
      { external_url: song.file_key, pack_id: 0, id: 0, start_in_music: 1200, private_music_relative_path: 'a/b.m4a' },
      { external_url: '', pack_id: 7, id: 42 },
    ],
    { beats: [1, 2, 3] },
  );

  const created = await createTemplate(app, { creation_type: 2, version: 1, title: 'Beat', background: cover.file_key, params });
  assert.equal(created.json().code, 1, created.body);
  const detail = (await getTemplate(app, created.json().data.id)).data;
  assert.equal(detail.creation_type, 2);
  assert.equal(detail.vnt_url, '');
  assert.equal(detail.ai_zip_url, '');
  assert.equal(detail.background, cover.file_key);
  assert.deepEqual(JSON.parse(detail.params), JSON.parse(params));
});

test('uploaded music and AI zip URLs follow PUBLIC_URL; official music and other params are kept', async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'vn-template-store-move-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const before = await startServer(t, { DATA_DIR: dataDir });
  const song = await uploadWithForm(before, Buffer.from('video song'), MEDIA_TYPE_MP3);
  const preview = await uploadWithForm(before, Buffer.from('video preview'), MEDIA_TYPE_VIDEO);
  const aiZip = await uploadWithForm(before, Buffer.from('ai kit zip'), MEDIA_TYPE_AI_ZIP);
  assert.match(aiZip.file_key, /\.zip$/);
  const official = { external_url: 'https://music.vlognow.me/official.m4a', id: 42, pack_id: 7 };
  const video = await createTemplate(before, {
    creation_type: 1,
    postvideourl: preview.file_key,
    params: musicParams([official, { external_url: song.file_key, id: 0, volume: 0.5 }], { other: 'kept' }),
  });
  const ai = await createTemplate(before, { creation_type: 5, postvideourl: preview.file_key, ai_zip_url: aiZip.file_key, model_id: 'm1' });
  assert.equal(video.json().code, 1, video.body);
  assert.equal(ai.json().code, 1, ai.body);

  const after = await startServer(t, { DATA_DIR: dataDir, PUBLIC_URL: 'https://templates.example.com' });
  const videoDetail = (await getTemplate(after, video.json().data.id)).data;
  const moved = (url: string) => url.replace('http://store.test:3000', 'https://templates.example.com');
  assert.equal(videoDetail.postvideourl, moved(preview.file_key));
  assert.deepEqual(JSON.parse(videoDetail.params), {
    music: [official, { external_url: moved(song.file_key), id: 0, volume: 0.5 }],
    other: 'kept',
  });
  const aiDetail = (await getTemplate(after, ai.json().data.id)).data;
  assert.equal(aiDetail.ai_zip_url, moved(aiZip.file_key));
  assert.equal(aiDetail.vnt_url, '');
  assert.equal(aiDetail.model_id, 'm1');

  const download = await after.inject({ method: 'GET', url: new URL(aiDetail.ai_zip_url).pathname });
  assert.equal(download.headers['content-type'], 'application/zip');
});

test('an AIKit template takes an AI 2.0 zip (media_type 10032) as well', async (t) => {
  const app = await startServer(t);
  const cover = await uploadWithForm(app, Buffer.from('ai cover'), MEDIA_TYPE_COVER_IMG);
  const aiZip = await uploadWithForm(app, Buffer.from('ai 2.0 zip'), MEDIA_TYPE_AI_ZIP_V2);
  assert.match(aiZip.file_key, /\.zip$/);
  const created = await createTemplate(app, { creation_type: 5, background: cover.file_key, postvideourl: cover.file_key, ai_zip_url: aiZip.file_key });
  assert.equal(created.json().code, 1, created.body);

  const detail = (await getTemplate(app, created.json().data.id)).data;
  assert.equal(detail.ai_zip_url, aiZip.file_key);
  assert.equal(detail.postvideourl, cover.file_key);
  const download = await app.inject({ method: 'GET', url: new URL(detail.ai_zip_url).pathname });
  assert.equal(download.headers['content-type'], 'application/zip');
});

test('a template missing a file its creation_type needs is refused', async (t) => {
  const app = await startServer(t);
  const song = await uploadWithForm(app, Buffer.from('refused song'), MEDIA_TYPE_MP3);
  const preview = await uploadWithForm(app, Buffer.from('refused preview'), MEDIA_TYPE_VIDEO);
  const aiZip = await uploadWithForm(app, Buffer.from('refused zip'), MEDIA_TYPE_AI_ZIP);
  const elsewhere = 'https://cdn.example.com/files/song.m4a';
  const notConfirmed = song.file_key.replace(/[0-9a-f]{32}/, '0'.repeat(32));

  const cases: Array<[string, Record<string, unknown>]> = [
    ['no creation_type', { vnt_url: aiZip.file_key }],
    ['an unknown creation_type', { creation_type: 6 }],
    ['a video template without a preview', { creation_type: 1, params: musicParams([{ external_url: song.file_key, id: 0 }]) }],
    ['a video template whose preview is not a video', { creation_type: 1, postvideourl: song.file_key }],
    ['a music template without music', { creation_type: 2 }],
    ['a music template with an empty music array', { creation_type: 2, params: musicParams([]) }],
    ['params that are not JSON', { creation_type: 2, params: '{music' }],
    ['params.music that is not an array', { creation_type: 2, params: JSON.stringify({ music: {} }) }],
    ['uploaded music with no URL', { creation_type: 2, params: musicParams([{ id: 0 }]) }],
    ['uploaded music the store did not issue', { creation_type: 2, params: musicParams([{ external_url: elsewhere, id: 0 }]) }],
    ['uploaded music never confirmed', { creation_type: 2, params: musicParams([{ external_url: notConfirmed, id: 0 }]) }],
    ['uploaded music that is not music', { creation_type: 2, params: musicParams([{ external_url: preview.file_key, id: 0 }]) }],
    ['an AIKit template without an AI zip', { creation_type: 5, postvideourl: preview.file_key }],
    ['an AIKit template whose AI zip is a video', { creation_type: 5, ai_zip_url: preview.file_key }],
    ['a VNT template whose vnt_url is an AI zip', { creation_type: 3, vnt_url: aiZip.file_key }],
  ];
  for (const [name, param] of cases) {
    const response = await createTemplate(app, param);
    assert.equal(response.json().code, -2, name);
  }
});

test('a music template with only official music needs no uploaded file', async (t) => {
  const app = await startServer(t);
  const params = musicParams([{ external_url: '', id: 42, pack_id: 7 }]);
  const created = await createTemplate(app, { creation_type: 2, params });
  assert.equal(created.json().code, 1, created.body);
  assert.equal(created.json().data.params, params);
});

test('the showcase and admin lists show each template creation_type and filter by it', async (t) => {
  const app = await startServer(t);
  const vntTemplate = await publishTemplate(app, { title: 'Video VNT' });
  const music = await createTemplate(app, { creation_type: 2, title: 'Music', params: musicParams([{ id: 42 }]) });
  const musicId = music.json().data.id;

  const all = (await app.inject({ method: 'GET', url: '/api/public/templates' })).json();
  assert.deepEqual(
    all.items.map((item: { id: number; creation_type: number }) => [item.id, item.creation_type]),
    [
      [musicId, 2],
      [vntTemplate.id, 3],
    ],
  );
  const onlyMusic = (await app.inject({ method: 'GET', url: '/api/public/templates?creation_type=2' })).json();
  assert.deepEqual(onlyMusic.items.map((item: { id: number }) => item.id), [musicId]);
  assert.equal(onlyMusic.total, 1);
  const searched = (await app.inject({ method: 'GET', url: '/api/public/templates/search?q=video&creation_type=2' })).json();
  assert.equal(searched.total, 0);
  const bad = await app.inject({ method: 'GET', url: '/api/public/templates?creation_type=music' });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().error, 'invalid_creation_type');

  const admin = await adminClient(app);
  const adminVnt = (await admin('GET', '/api/admin/templates?creation_type=3')).json();
  assert.deepEqual(adminVnt.items.map((item: { id: number; creation_type: number }) => [item.id, item.creation_type]), [[vntTemplate.id, 3]]);
  assert.equal((await admin('GET', '/api/admin/templates?creation_type=0')).statusCode, 400);
});
