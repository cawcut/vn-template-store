import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';

import { openDatabase } from '../src/db.js';
import { MEDIA_TYPE, UPLOAD_STATUS, getFileByUniqueId, insertFile } from '../src/media.js';
import { LOCAL_UPLOAD_EXPIRE_SECONDS, LocalStorage } from '../src/storage.js';
import { sweepExpiredUploads } from '../src/upload-sweep.js';

test('uploads abandoned past their expiry are failed and their staged data removed', async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'vn-template-store-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const db = openDatabase(dataDir);
  t.after(() => db.close());
  const storage = new LocalStorage(dataDir);

  for (const uniqueId of ['abandoned', 'recent', 'finished']) {
    insertFile(db, {
      uniqueId,
      mediaType: MEDIA_TYPE.VNT,
      path: `${uniqueId}.vnt`,
      size: 4,
      md5: uniqueId,
      uploadStatus: uniqueId === 'finished' ? UPLOAD_STATUS.SUCCESS : UPLOAD_STATUS.INIT,
      uploadToken: 'token',
    });
    await storage.stageWhole({ stagingId: uniqueId, name: `${uniqueId}.vnt`, uploadId: null }, Readable.from([Buffer.from('data')]), 10);
  }
  const later = Date.now() + LOCAL_UPLOAD_EXPIRE_SECONDS * 1000 + 60_000;
  // Only "abandoned" is old enough: pretend the others were created later.
  db.prepare("UPDATE file SET created_at = ? WHERE unique_id IN ('recent', 'finished')").run(new Date(later - 1000).toISOString());

  const swept = await sweepExpiredUploads(db, storage, later);
  assert.equal(swept, 1);
  assert.equal(getFileByUniqueId(db, 'abandoned')?.upload_status, UPLOAD_STATUS.FAIL);
  assert.equal(getFileByUniqueId(db, 'recent')?.upload_status, UPLOAD_STATUS.INIT);
  const staged = readdirSync(path.join(dataDir, 'uploads'));
  assert.deepEqual(staged.sort(), ['finished', 'recent']);
  assert.equal(existsSync(path.join(dataDir, 'uploads', 'abandoned')), false);
});

test('failed staging cleanup stays pending and is retried without blocking other uploads', async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'vn-template-store-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const db = openDatabase(dataDir);
  t.after(() => db.close());
  const storage = new LocalStorage(dataDir);
  for (const uniqueId of ['failed-cleanup', 'other']) insertFile(db, {
    uniqueId, mediaType: MEDIA_TYPE.VNT, path: `${uniqueId}.vnt`, size: 4, md5: '',
    uploadStatus: UPLOAD_STATUS.INIT, uploadToken: 'token',
  });
  const discard = storage.discard.bind(storage);
  storage.discard = async (ref) => { if (ref.stagingId === 'failed-cleanup') throw new Error('storage offline'); await discard(ref); };
  const now = Date.now() + LOCAL_UPLOAD_EXPIRE_SECONDS * 1000 + 1000;
  const errors: unknown[] = [];
  assert.equal(await sweepExpiredUploads(db, storage, now, (error) => errors.push(error)), 1);
  assert.equal(errors.length, 1);
  assert.equal(getFileByUniqueId(db, 'failed-cleanup')!.upload_status, UPLOAD_STATUS.INIT);
  storage.discard = discard;
  assert.equal(await sweepExpiredUploads(db, storage, now), 1);
  assert.equal(getFileByUniqueId(db, 'failed-cleanup')!.upload_status, UPLOAD_STATUS.FAIL);
});
