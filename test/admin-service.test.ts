import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';

import { createAdminService } from '../src/admin-service/index.js';
import { loadConfig } from '../src/config.js';
import { openDatabase } from '../src/db.js';
import { LocalStorage } from '../src/storage.js';

// The admin service on its own, without HTTP, as entry points other than
// the REST routes (such as MCP) use it.
function adminService(t: TestContext) {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'vn-template-store-'));
  const db = openDatabase(dataDir);
  t.after(() => {
    db.close();
    rmSync(dataDir, { recursive: true, force: true });
  });
  const config = loadConfig({ DATA_DIR: dataDir, PUBLIC_URL: 'http://store.test:3000' });
  return createAdminService({ db, storage: new LocalStorage(dataDir), config });
}

test('operations take ids as path strings or JSON numbers', async (t) => {
  const service = adminService(t);
  const created = service.categories.create({ name: 'Travel' });
  assert.ok(created.ok);
  const { id } = created.value;

  const byNumber = service.categories.update(id, { name: 'Trips' });
  assert.ok(byNumber.ok);
  assert.equal(byNumber.value.name, 'Trips');
  const byString = service.categories.update(String(id), { visible: false });
  assert.ok(byString.ok);
  assert.equal(byString.value.visible, false);

  for (const bad of ['01', '1.5', -1, 1.5, null, {}]) {
    const result = service.categories.update(bad, { name: 'X' });
    assert.ok(!result.ok);
    assert.deepEqual(result.problem, { status: 404, error: 'not_found', message: 'Category not found' });
  }
});

test('bad input comes back as a problem with the REST error code', async (t) => {
  const service = adminService(t);
  assert.deepEqual(service.categories.create({ name: '' }), {
    ok: false,
    problem: { status: 400, error: 'invalid_category', message: 'name must be 1 to 32 characters' },
  });
  assert.deepEqual(await service.templates.update(1, 'not an object'), {
    ok: false,
    problem: { status: 400, error: 'invalid_request', message: 'Send a JSON object' },
  });
  const tooLarge = await service.uploads.create({ kind: 'cover', file_name: 'a.jpg', file_size: Number.MAX_SAFE_INTEGER });
  assert.ok(!tooLarge.ok);
  assert.equal(tooLarge.problem.status, 413);
  assert.equal(tooLarge.problem.error, 'file_too_large');
  const status = service.templates.list({ status: 'archived' });
  assert.ok(!status.ok);
  assert.equal(status.problem.error, 'invalid_status');
});

test('collections take numeric ids too, and publishing checks its uploads', async (t) => {
  const service = adminService(t);
  const created = service.collections.create({ name: 'Summer', keyword: 'summer' });
  assert.ok(created.ok);
  const { id } = created.value;

  const renamed = service.collections.update(id, { name: 'Summer 2026' });
  assert.ok(renamed.ok);
  assert.equal(renamed.value.name, 'Summer 2026');
  const members = service.collections.templates(id, { page: 1, page_size: 10 });
  assert.ok(members.ok);
  assert.deepEqual([members.value.total, members.value.page_size], [0, 10]);
  assert.deepEqual(service.collections.sort(id, { template_ids: [] }), { ok: true, value: undefined });
  const badSort = service.collections.sort(id, { template_ids: [999] });
  assert.ok(!badSort.ok);
  assert.equal(badSort.problem.error, 'invalid_sort');
  assert.deepEqual(service.collections.delete(id), { ok: true, value: undefined });
  const gone = service.collections.update(id, { name: 'Again' });
  assert.ok(!gone.ok);
  assert.equal(gone.problem.status, 404);

  const publish = service.uploads.publishTemplate({ title: 'Beach', vnt_file_id: 'missing' });
  assert.ok(!publish.ok);
  assert.deepEqual(publish.problem, { status: 400, error: 'invalid_template', message: 'vnt_file_id must be a finished VNT upload' });
  assert.ok(Object.isFrozen(publish.problem));
});

test('a category filter may be a number as well as a query string', async (t) => {
  const service = adminService(t);
  const category = service.categories.create({ name: 'Travel' });
  assert.ok(category.ok);
  for (const value of [category.value.id, String(category.value.id), 'none']) {
    const result = service.templates.list({ category_id: value });
    assert.ok(result.ok, `category_id ${value}`);
    assert.equal(result.value.total, 0);
  }
  const bad = service.templates.list({ category_id: 0 });
  assert.ok(!bad.ok);
  assert.equal(bad.problem.error, 'invalid_category');
});

test('collection template filters validate searches and accept category ids from REST and MCP', (t) => {
  const service = adminService(t);
  const collection = service.collections.create({ name: 'Trips', keyword: 'travel' });
  const category = service.categories.create({ name: 'Travel' });
  assert.ok(collection.ok);
  assert.ok(category.ok);
  for (const categoryId of [category.value.id, String(category.value.id), 'none']) {
    const result = service.collections.templates(collection.value.id, {
      q: '  beach  ',
      category_id: categoryId,
    });
    assert.ok(result.ok);
    assert.equal(result.value.total, 0);
  }
  const search = service.collections.templates(collection.value.id, { q: [] });
  assert.ok(!search.ok);
  assert.equal(search.problem.error, 'invalid_query');
  const filter = service.collections.templates(collection.value.id, { category_id: 'invalid' });
  assert.ok(!filter.ok);
  assert.equal(filter.problem.error, 'invalid_category');
});
