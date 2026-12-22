import assert from 'node:assert/strict';
import test from 'node:test';
import { createTemplateCoverCache } from '../web/src/pages/showcase/lib/templateCoverCache.js';

test('cover preparation waits for decoding, reuses images, and tolerates media failures', async (t) => {
  const original = globalThis.Image;
  const created: string[] = [];
  let finishDecode: (() => void) | undefined;
  class ImageStub {
    src = '';
    decoding = '';
    complete = true;
    naturalWidth = 400;
    naturalHeight = 200;
    decode() {
      created.push(this.src);
      if (this.src === 'broken') return Promise.reject(new Error('Invalid image'));
      if (this.src === 'slow') return new Promise<void>(resolve => { finishDecode = resolve; });
      return Promise.resolve();
    }
  }
  globalThis.Image = ImageStub as unknown as typeof Image;
  t.after(() => { globalThis.Image = original; });
  const cache = createTemplateCoverCache();
  let displayed = false;
  const preparation = cache.prepare(['slow', 'slow', '']).then(() => { displayed = true; });
  await Promise.resolve();
  assert.equal(displayed, false, 'do not show the target list before decode completes');
  finishDecode!();
  await preparation;
  await cache.prepare(['slow']);
  assert.deepEqual(created, ['slow'], 'returning to a category reuses its prepared covers');
  await cache.prepare(['broken']);
  await cache.prepare(['broken']);
  assert.equal(created.filter(url => url === 'broken').length, 2, 'a broken image can be retried');
});

test('a stalled cover cannot block switching categories indefinitely', async (t) => {
  const original = globalThis.Image;
  globalThis.Image = class {
    complete = false;
    naturalWidth = 0;
    naturalHeight = 0;
    decode() { return new Promise<void>(() => {}); }
  } as unknown as typeof Image;
  t.after(() => { globalThis.Image = original; });
  const cache = createTemplateCoverCache();
  await cache.prepare(['never-finishes']);
  assert.deepEqual(await cache.prepare([]), []);
});
