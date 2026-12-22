import assert from 'node:assert/strict';
import test from 'node:test';
import { moveContent } from '../web/src/pages/admin/pages/content/contentOrder.js';
const items = [1, 2, 3, 4, 5, 6].map((id) => ({ id }));
const ids = (value: typeof items) => value.map((item) => item.id);

test('selected items move as a stable group before or after a full-list target', () => {
  assert.deepEqual(
    ids(moveContent(items, new Set([2, 4]), 6, 'after')),
    [1, 3, 5, 6, 2, 4],
  );
  assert.deepEqual(
    ids(moveContent(items, new Set([2, 4]), 5, 'before')),
    [1, 3, 2, 4, 5, 6],
  );
  assert.deepEqual(
    ids(moveContent(items, new Set([4, 2]), 'top')),
    [2, 4, 1, 3, 5, 6],
  );
  assert.deepEqual(
    ids(moveContent(items, new Set([2, 4]), 'bottom')),
    [1, 3, 5, 6, 2, 4],
  );
  assert.deepEqual(ids(items), [1, 2, 3, 4, 5, 6]);
});

test('filtered ordering preserves hidden rows and no-op moves retain identity', () => {
  // Visible selection contains 2 and 4; hidden 1, 3 and 5 remain in order.
  const next = moveContent(items, new Set([2, 4]), 6, 'before');
  assert.deepEqual(ids(next), [1, 3, 5, 2, 4, 6]);
  assert.strictEqual(moveContent(items, new Set(), 'top'), items);
  assert.strictEqual(moveContent(items, new Set([2]), 2), items);
  assert.strictEqual(moveContent(items, new Set([2]), 999), items);
  assert.strictEqual(moveContent(items, new Set([1, 2]), 'top'), items);
  assert.strictEqual(
    moveContent(items, new Set([1, 2, 3, 4, 5, 6]), 'bottom'),
    items,
  );
});
