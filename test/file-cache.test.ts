import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { startServer } from './helpers/server.js';

test('immutable uploaded files cache while replaceable covers revalidate', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'vn-file-cache-'));
  const app = await startServer(t, { DATA_DIR: directory });
  t.after(() => rm(directory, { recursive: true, force: true }));
  const id = '0123456789abcdef0123456789abcdef';
  for (const name of [`${id}.jpg`, `${id}_cover.jpg`]) {
    await writeFile(path.join(directory, 'files', name), 'first');
    const first = await app.inject({ url: `/files/${name}` });
    assert.equal(first.statusCode, 200);
    assert.equal(first.body, 'first');
    if (name.includes('_cover')) {
      assert.equal(first.headers['cache-control'], 'public, max-age=0');
      await writeFile(path.join(directory, 'files', name), 'updated cover');
      const updated = await app.inject({ url: `/files/${name}` });
      assert.equal(updated.body, 'updated cover');
    } else {
      assert.equal(first.headers['cache-control'], 'public, max-age=31536000, immutable');
      const conditional = await app.inject({ url: `/files/${name}`, headers: { 'if-none-match': first.headers.etag as string } });
      assert.equal(conditional.statusCode, 304);
    }
  }
  assert.equal((await app.inject({ url: '/files/missing.jpg' })).statusCode, 404);
});
