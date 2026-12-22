import assert from 'node:assert/strict';
import test from 'node:test';
import { packTemplateRows } from '../web/src/pages/showcase/lib/templateRows.js';

const wide = (item: string) => item.startsWith('wide');

test('fills a trailing gap with the next portrait while retaining a double-column landscape', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'wide1', 'wide2', 'f', 'g'];
  assert.deepEqual(packTemplateRows(items, 6, wide), [
    ['a', 'b', 'c', 'd', 'e', 'f'],
    ['wide1', 'wide2', 'g'],
  ]);
  assert.deepEqual(items, ['a', 'b', 'c', 'd', 'e', 'wide1', 'wide2', 'f', 'g']);
});

test('keeps natural order when rows already fit and handles empty or all-wide lists', () => {
  assert.deepEqual(packTemplateRows([], 6, wide), []);
  assert.deepEqual(packTemplateRows(['a', 'wide1', 'b'], 3, wide), [['a', 'wide1'], ['b']]);
  assert.deepEqual(packTemplateRows(['wide1', 'wide2'], 3, wide), [['wide1'], ['wide2']]);
});

test('responsive repacking never loses or duplicates items and fills every fillable gap', () => {
  for (const columns of [2, 3, 6]) {
    for (let mask = 0; mask < 256; mask++) {
      const items = Array.from({ length: 8 }, (_, i) => `${mask & (1 << i) ? 'wide' : 'portrait'}${i}`);
      const rows = packTemplateRows(items, columns, wide);
      assert.deepEqual(rows.flat().slice().sort(), items.slice().sort());
      rows.forEach((row, index) => {
        const occupied = row.reduce((sum, item) => sum + (wide(item) ? 2 : 1), 0);
        assert.ok(occupied <= columns);
        if (occupied < columns) {
          assert.ok(rows.slice(index + 1).flat().every(item => (wide(item) ? 2 : 1) > columns - occupied));
        }
      });
    }
  }
});
