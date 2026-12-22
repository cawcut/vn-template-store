import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchTemplateResult } from '../web/src/pages/showcase/lib/templateResults.js';
import type { Template } from '../web/src/api/showcase.js';
const template = (id: number): Template => ({
  id,
  title: `Template ${id}`,
  tags: [],
  cover_url: '',
  preview_url: '',
  apply_num: 0,
  duration: null,
});

test('restoring a cached multi-page list reuses the loaded pages', async () => {
  const cached = {
    key: 'q=travel',
    page: 2,
    items: [template(1), template(2)],
    total: 4,
    hasMore: true,
  };
  const calls: number[] = [];
  const result = await fetchTemplateResult(
    cached.key,
    2,
    cached,
    async (page) => {
      calls.push(page);
      return { items: [template(page)], total: 4 };
    },
  );
  assert.deepEqual(calls, []);
  assert.deepEqual(
    result.items.map((item) => item.id),
    [1, 2],
  );
  assert.equal(result.page, 2);
  assert.equal(result.hasMore, true);
});

test('ordinary pagination only loads the next page and deduplicates shifted results', async () => {
  const cached = {
    key: '',
    page: 1,
    items: [template(1), template(2)],
    total: 4,
    hasMore: true,
  };
  const calls: number[] = [];
  const result = await fetchTemplateResult('', 2, cached, async (page) => {
    calls.push(page);
    return { items: [template(2), template(3)], total: 4 };
  });
  assert.deepEqual(calls, [2]);
  assert.deepEqual(
    result.items.map((item) => item.id),
    [1, 2, 3],
  );
  const end = await fetchTemplateResult('', 3, result, async () => ({
    items: [],
    total: 3,
  }));
  assert.equal(end.hasMore, false);
  await assert.rejects(
    fetchTemplateResult('', 1, undefined, async () => ({
      items: [],
      total: -1,
    })),
    /Invalid template response/,
  );
});
