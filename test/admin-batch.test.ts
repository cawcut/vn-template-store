import assert from 'node:assert/strict';
import test from 'node:test';

import { adminClient, publishTemplate, startServer } from './helpers/server.js';

type Template = { id: number; status: string; category_id: number | null; tags: string[] };

test('the admin changes status, category and tags of several templates at once', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const holiday = (await admin('POST', '/api/admin/categories', { name: 'Holiday' })).json();
  const first = await publishTemplate(app, { title: 'First', tags: 'xmas,Snow' });
  const second = await publishTemplate(app, { title: 'Second', tags: 'beach' });
  const untouched = await publishTemplate(app, { title: 'Untouched', tags: 'snow' });

  const response = await admin('PATCH', '/api/admin/templates', {
    ids: [second.id, first.id],
    status: 'unlisted',
    category_id: holiday.id,
    add_tags: [' Holiday ', 'XMAS', ''],
    remove_tags: ['snow'],
  });
  assert.equal(response.statusCode, 200, response.body);
  const items = response.json().items as Template[];
  assert.deepEqual(
    items.map((item) => [item.id, item.status, item.category_id, item.tags]),
    [
      [second.id, 'unlisted', holiday.id, ['beach', 'Holiday', 'XMAS']],
      [first.id, 'unlisted', holiday.id, ['xmas', 'Holiday']],
    ],
  );

  const other = (await admin('GET', `/api/admin/templates/${untouched.id}`)).json();
  assert.deepEqual([other.status, other.category_id, other.tags], ['listed', null, ['snow']]);

  // category_id null moves templates back to uncategorized.
  const cleared = (await admin('PATCH', '/api/admin/templates', { ids: [first.id], category_id: null })).json();
  assert.equal(cleared.items[0].category_id, null);
});

test('a batch is all or nothing', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const kept = await publishTemplate(app, { title: 'Kept', tags: 'a' });
  const full = await publishTemplate(app, { title: 'Full', tags: Array.from({ length: 30 }, (_, i) => `t${i}`).join(',') });

  const missing = await admin('PATCH', '/api/admin/templates', { ids: [kept.id, 9999], status: 'unlisted' });
  assert.equal(missing.statusCode, 404);
  assert.deepEqual(missing.json(), { error: 'not_found', message: 'Template 9999 not found' });

  const tooManyTags = await admin('PATCH', '/api/admin/templates', { ids: [kept.id, full.id], add_tags: ['new'], status: 'unlisted' });
  assert.equal(tooManyTags.statusCode, 400);
  assert.equal(tooManyTags.json().error, 'invalid_template');
  assert.match(tooManyTags.json().message, new RegExp(`^Template ${full.id}: `));

  const after = (await admin('GET', `/api/admin/templates/${kept.id}`)).json();
  assert.deepEqual([after.status, after.tags], ['listed', ['a']]);
});

test('a batch lists 1 to 50 distinct ids and at least one change', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const template = await publishTemplate(app);

  const fiftyOne = Array.from({ length: 51 }, (_, i) => i + 1);
  for (const ids of [undefined, [], fiftyOne, [template.id, template.id], ['1'], [0], 'x']) {
    const response = await admin('PATCH', '/api/admin/templates', { ids, status: 'unlisted' });
    assert.equal(response.statusCode, 400, JSON.stringify(ids));
    assert.equal(response.json().error, 'invalid_batch');
  }
  const nothing = await admin('PATCH', '/api/admin/templates', { ids: [template.id] });
  assert.equal(nothing.statusCode, 400);
  assert.equal(nothing.json().error, 'invalid_batch');

  for (const change of [{ status: 'archived' }, { category_id: 999 }, { category_id: 'x' }, { add_tags: 'a' }, { remove_tags: [1] }]) {
    const response = await admin('PATCH', '/api/admin/templates', { ids: [template.id], ...change });
    assert.equal(response.statusCode, 400, JSON.stringify(change));
    assert.equal(response.json().error, 'invalid_template');
  }
});

test('batch tags replace every selected list and support clearing without touching other templates', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const first = await publishTemplate(app, { tags: 'first,shared' });
  const second = await publishTemplate(app, { tags: 'second,shared' });
  const other = await publishTemplate(app, { tags: 'keep' });
  const ids = [first.id, second.id];
  const replaced = await admin('PATCH', '/api/admin/templates', {
    ids,
    tags: ['#new', '#shared'],
  });
  assert.equal(replaced.statusCode, 200, replaced.body);
  assert.ok(
    replaced
      .json()
      .items.every(
        (item: Template) =>
          JSON.stringify(item.tags) === JSON.stringify(['#new', '#shared']),
      ),
  );
  for (const tags of [
    null,
    'invalid',
    [1],
    Array.from({ length: 31 }, (_, index) => `tag${index}`),
  ]) {
    const response = await admin('PATCH', '/api/admin/templates', {
      ids,
      tags,
      status: 'unlisted',
    });
    assert.equal(response.statusCode, 400, response.body);
  }
  for (const changes of [{ add_tags: ['x'] }, { remove_tags: ['x'] }]) {
    assert.equal(
      (
        await admin('PATCH', '/api/admin/templates', {
          ids,
          tags: [],
          ...changes,
        })
      ).statusCode,
      400,
    );
  }
  assert.equal(
    (
      await admin('PATCH', '/api/admin/templates', {
        ids: [first.id, 999999],
        tags: [],
      })
    ).statusCode,
    404,
  );
  assert.deepEqual(
    (await admin('GET', `/api/admin/templates/${first.id}`)).json().tags,
    ['#new', '#shared'],
  );
  assert.equal(
    (await admin('GET', `/api/admin/templates/${first.id}`)).json().status,
    'listed',
  );
  assert.equal(
    (await admin('PATCH', '/api/admin/templates', { ids, tags: [] }))
      .statusCode,
    200,
  );
  for (const id of ids)
    assert.deepEqual(
      (await admin('GET', `/api/admin/templates/${id}`)).json().tags,
      [],
    );
  assert.deepEqual(
    (await admin('GET', `/api/admin/templates/${other.id}`)).json().tags,
    ['keep'],
  );
});

test('category batches validate all IDs and deletion clears template categories atomically', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const first = (
    await admin('POST', '/api/admin/categories', { name: 'Batch first' })
  ).json();
  const second = (
    await admin('POST', '/api/admin/categories', { name: 'Batch second' })
  ).json();
  const template = await publishTemplate(app);
  await admin('PATCH', `/api/admin/templates/${template.id}`, {
    category_id: first.id,
  });
  const ids = [first.id, second.id];
  for (const invalid of [
    [],
    [first.id, first.id],
    [0],
    ['1'],
    Array.from({ length: 1001 }, (_, i) => i + 1),
  ]) {
    for (const [method, path, changes] of [
      ['PATCH', '/api/admin/categories/bulk', { visible: false }],
      ['POST', '/api/admin/categories/bulk-delete', {}],
    ] as const) {
      assert.equal(
        (await admin(method, path, { ids: invalid, ...changes })).statusCode,
        400,
      );
    }
  }
  assert.equal(
    (await admin('PATCH', '/api/admin/categories/bulk', { ids, visible: 'no' }))
      .statusCode,
    400,
  );
  assert.equal(
    (
      await admin('PATCH', '/api/admin/categories/bulk', {
        ids: [first.id, 999999],
        visible: false,
      })
    ).statusCode,
    404,
  );
  assert.equal(
    (
      await admin('POST', '/api/admin/categories/bulk-delete', {
        ids: [first.id, 999999],
      })
    ).statusCode,
    404,
  );
  assert.equal(
    (await admin('GET', `/api/admin/templates/${template.id}`)).json()
      .category_id,
    first.id,
  );
  assert.equal(
    (
      await admin('PATCH', '/api/admin/categories/bulk', {
        ids,
        visible: false,
      })
    ).statusCode,
    204,
  );
  let categories = (await admin('GET', '/api/admin/categories')).json().items;
  assert.ok(
    categories
      .filter((item: { id: number }) => ids.includes(item.id))
      .every((item: { visible: boolean }) => !item.visible),
  );
  assert.equal(
    (await admin('POST', '/api/admin/categories/bulk-delete', { ids }))
      .statusCode,
    204,
  );
  categories = (await admin('GET', '/api/admin/categories')).json().items;
  assert.ok(categories.every((item: { id: number }) => !ids.includes(item.id)));
  assert.equal(
    (await admin('GET', `/api/admin/templates/${template.id}`)).json()
      .category_id,
    null,
  );
});

test('template batch deletion is atomic and requires admin authentication', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const first = await publishTemplate(app);
  const second = await publishTemplate(app);
  const ids = [first.id, second.id];
  assert.equal(
    (
      await admin('POST', '/api/admin/templates/bulk-delete', {
        ids: [first.id, 999999],
      })
    ).statusCode,
    404,
  );
  assert.equal(
    (await admin('GET', `/api/admin/templates/${first.id}`)).statusCode,
    200,
  );
  for (const path of [
    '/api/admin/templates/bulk-delete',
    '/api/admin/categories/bulk-delete',
  ]) {
    assert.equal(
      (await app.inject({ method: 'POST', url: path, payload: { ids } }))
        .statusCode,
      401,
    );
    assert.equal(
      (await admin('POST', path, { ids: [ids[0], ids[0]] })).statusCode,
      400,
    );
  }
  assert.equal(
    (
      await app.inject({
        method: 'PATCH',
        url: '/api/admin/categories/bulk',
        payload: { ids, visible: true },
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (await admin('POST', '/api/admin/templates/bulk-delete', { ids }))
      .statusCode,
    204,
  );
  for (const id of ids)
    assert.equal(
      (await admin('GET', `/api/admin/templates/${id}`)).statusCode,
      404,
    );
});
