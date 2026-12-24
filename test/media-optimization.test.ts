import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import Database from 'better-sqlite3';
import { openDatabase } from '../src/db.js';
import { getFileByUniqueId, insertFile, MEDIA_TYPE, UPLOAD_STATUS } from '../src/media.js';
import { optimizeNextMedia } from '../src/media-optimizer.js';
import { getMediaOptimization, setMediaOptimization } from '../src/media-optimization-settings.js';
import { migrations } from '../src/migrations/index.js';
import { runMigrations } from '../src/migrations/run.js';
import { toTemplateDetail, toTemplateSummary } from '../src/showcase.js';
import { LocalStorage } from '../src/storage.js';
import { getTemplateById } from '../src/templates.js';
import { md5, PUBLIC_URL, signInReady, startServer } from './helpers/server.js';

test('Admin reads and persists valid media options', async (t) => {
  const app = await startServer(t);
  const url = '/api/admin/media-optimization';
  assert.equal((await app.inject(url)).statusCode, 401);
  const headers = { cookie: await signInReady(app), origin: PUBLIC_URL };
  assert.deepEqual((await app.inject({ url, headers })).json(), {
    cover_max_edge: 720, preview_max_edge: 960, preview_quality: 'balanced',
  });
  const payload = { cover_max_edge: 480, preview_max_edge: 720, preview_quality: 'high' };
  assert.deepEqual((await app.inject({ method: 'PUT', url, headers, payload })).json(), payload);
  assert.equal((await app.inject({ method: 'PUT', url, headers, payload: { ...payload, cover_max_edge: 481 } })).statusCode, 400);
  assert.deepEqual((await app.inject({ url, headers })).json(), payload);
});

test('an upgraded database keeps existing templates and queues only replacements', (t) => {
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.pragma('foreign_keys=ON');
  runMigrations(db, migrations.filter(({ id }) => id !== '0017-media-optimization'));
  for (const name of ['before.jpg', 'after.jpg']) {
    insertFile(db, { uniqueId: name, mediaType: MEDIA_TYPE.COVER_IMG, path: name, size: 100,
      md5: name, uploadStatus: UPLOAD_STATUS.SUCCESS, uploadToken: name });
  }
  db.prepare(`INSERT INTO template(uuid,title,cover_file_id,raw_param,created_at,updated_at)
    VALUES ('legacy-media','Old listing',1,'{}','now','now')`).run();
  assert.deepEqual(runMigrations(db), ['0017-media-optimization']);
  const count = db.prepare('SELECT count(*) FROM template_media_optimization').pluck();
  assert.equal(count.get(), 0);
  assert.equal(getTemplateById(db, 1)?.cover_path, 'before.jpg');
  db.prepare("UPDATE template SET title='Renamed' WHERE id=1").run();
  assert.equal(count.get(), 0);
  db.prepare('UPDATE template SET cover_file_id=2 WHERE id=1').run();
  assert.equal(count.get(), 1);
  assert.equal(db.prepare('SELECT max_edge FROM template_media_optimization').pluck().get(), 720);
});

test('newly published media gets smaller storefront derivatives while preserving originals', async (t) => {
  if (['ffmpeg', 'ffprobe'].some((bin) => spawnSync(bin, ['-version']).status !== 0)) {
    t.skip('FFmpeg and ffprobe are required to exercise encoding');
    return;
  }
  const encoders = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
  if (!/\blibwebp\b/.test(encoders) || !/\blibx264\b/.test(encoders)) {
    t.skip('The FFmpeg encoding test needs libwebp and libx264, which are bundled in the Docker image');
    return;
  }
  const directory = mkdtempSync(path.join(tmpdir(), 'vn-test-media-'));
  const db = openDatabase(directory);
  const storage = new LocalStorage(directory);
  t.after(() => { db.close(); rmSync(directory, { recursive: true, force: true }); });
  const urls = { publicUrl: PUBLIC_URL, fileBaseUrl: PUBLIC_URL + '/files' };

  function source(name: string, mediaType: number, flags: string[]) {
    const file = path.join(storage.filesDir, name);
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=24', ...flags, '-threads', '1', file]);
    const bytes = readFileSync(file);
    const uniqueId = randomUUID();
    insertFile(db, { uniqueId, mediaType, path: name, size: bytes.length, md5: md5(bytes),
      uploadStatus: UPLOAD_STATUS.SUCCESS, uploadToken: randomUUID() });
    return getFileByUniqueId(db, uniqueId)!;
  }
  const cover = source('original.png', MEDIA_TYPE.COVER_IMG, ['-frames:v', '1', '-update', '1']);
  const preview = source('original.mp4', MEDIA_TYPE.VIDEO, ['-t', '1', '-an', '-c:v', 'libx264', '-crf', '8']);
  const template = db.prepare(`INSERT INTO template(uuid,title,cover_file_id,preview_file_id,raw_param,
    created_at,updated_at) VALUES ('optimizer-fixture','A fixture',?,?,'{}','now','now')`);
  const id = Number(template.run(cover.id, preview.id).lastInsertRowid);
  const run = () => optimizeNextMedia(db, storage, 50_000_000, new AbortController().signal, (error) => { throw error; });
  await run();
  await run();

  const row = getTemplateById(db, id)!;
  const summary = toTemplateSummary(row, urls);
  const detail = toTemplateDetail(row, urls);
  assert.equal(detail.cover_url, urls.fileBaseUrl + '/original.png');
  assert.notEqual(summary.cover_url, detail.cover_url);
  assert.notEqual(detail.preview_url, urls.fileBaseUrl + '/original.mp4');
  for (const [url, maxEdge, size] of [
    [summary.cover_url, 720, cover.size], [detail.preview_url, 960, preview.size],
  ] as const) {
    const output = path.join(storage.filesDir, new URL(url).pathname.split('/').at(-1)!);
    const stream = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'json', output], { encoding: 'utf8' })).streams[0];
    assert.equal(Math.max(stream.width, stream.height), maxEdge);
    assert.ok(statSync(output).size < size);
    assert.ok(db.prepare('SELECT 1 FROM live_file_reference WHERE path=?').get(path.basename(output)));
  }
  assert.equal(statSync(path.join(storage.filesDir, cover.path)).size, cover.size);
  assert.equal(statSync(path.join(storage.filesDir, preview.path)).size, preview.size);

  setMediaOptimization(db, { ...getMediaOptimization(db), preview_quality: 'original' });
  assert.equal(getTemplateById(db, id)?.optimized_preview_path, row.optimized_preview_path);
  const next = Number(db.prepare(`INSERT INTO template(uuid,title,cover_file_id,preview_file_id,raw_param,
    created_at,updated_at) VALUES ('original-fixture','A fixture',?,?,'{}','now','now')`)
    .run(cover.id, preview.id).lastInsertRowid);
  assert.equal(db.prepare("SELECT count(*) AS count FROM template_media_optimization WHERE template_id=? AND kind='preview'").pluck().get(next), 0);
  assert.equal(toTemplateDetail(getTemplateById(db, next)!, urls).preview_url, urls.fileBaseUrl + '/original.mp4');
});
