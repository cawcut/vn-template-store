import assert from 'node:assert/strict';
import test from 'node:test';
import { TemplateUsesCache } from '../src/template-uses-cache.js';

test('usage cache shares counters across overlapping batches and expires per template', () => {
  let now = 0;
  let value = 10;
  const loaded: number[][] = [];
  const cache = new TemplateUsesCache(100, () => now);
  const load = (ids: number[]) => { loaded.push(ids); return ids.map(id => ({ id, apply_num: value })); };
  assert.deepEqual(cache.get([1, 2], load).items, [{ id: 1, apply_num: 10 }, { id: 2, apply_num: 10 }]);
  value = 20; now = 40;
  const overlap = cache.get([2, 3], load);
  assert.deepEqual(loaded, [[1, 2], [3]]);
  assert.deepEqual(overlap.items, [{ id: 2, apply_num: 10 }, { id: 3, apply_num: 20 }]);
  assert.equal(overlap.refresh_after_ms, 60);
  now = 100;
  assert.equal(cache.get([2], load).items[0].apply_num, 20);
  cache.clear();
  value = 30;
  assert.equal(cache.get([3], load).items[0].apply_num, 30);
});

test('usage cache omits unavailable ids and does not cache failed loads', () => {
  const cache = new TemplateUsesCache();
  assert.throws(() => cache.get([1], () => { throw new Error('database unavailable'); }));
  assert.deepEqual(cache.get([1, 2], () => [{ id: 1, apply_num: 1 }]).items, [{ id: 1, apply_num: 1 }]);
  assert.deepEqual(cache.get([2], () => { throw new Error('should be cached'); }).items, []);
});
