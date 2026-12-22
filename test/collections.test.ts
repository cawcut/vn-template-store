import assert from 'node:assert/strict';
import test from 'node:test';

import { PUBLIC_URL, adminSession, publishTemplate, startServer } from './helpers/server.js';

async function setup(t: test.TestContext) {
  const app = await startServer(t);
  const { admin, headers } = await adminSession(app);
  // A one-part admin upload of the given kind; returns its file_id.
  const upload = async (kind = 'cover') => {
    const data = Buffer.from(`image ${Math.random()}`);
    const started = (await admin('POST', '/api/admin/uploads', { kind, file_size: data.length, file_name: 'image.vnt' })).json();
    const part = await app.inject({
      method: 'PUT',
      url: `/api/admin/uploads/${started.upload_id}/parts/1`,
      headers: { ...headers, 'content-type': 'application/octet-stream' },
      payload: data,
    });
    assert.equal(part.statusCode, 204, part.body);
    return (await admin('POST', `/api/admin/uploads/${started.upload_id}/complete`)).json().file_id as string;
  };
  return { app, admin, upload };
}

test('the admin creates a collection and lists it', async (t) => {
  const { admin, upload } = await setup(t);
  const cover = await upload();
  const banner = await upload();

  const created = await admin('POST', '/api/admin/collections', {
    name: ' Christmas ',
    keyword: ' christmas ',
    description: 'Holiday picks',
    cover_file_id: cover,
    banner_file_id: banner,
    featured: true,
  });
  assert.equal(created.statusCode, 201, created.body);
  const view = created.json();
  assert.match(view.uuid, /^[0-9a-f]{32}$/);
  assert.match(view.cover_url, new RegExp(`^${PUBLIC_URL}/files/.+\\.jpg$`));
  assert.match(view.banner_url, new RegExp(`^${PUBLIC_URL}/files/.+\\.jpg$`));
  assert.notEqual(view.cover_url, view.banner_url);
  assert.deepEqual(
    { ...view, id: 0, uuid: '', cover_url: '', banner_url: '', created_at: '', updated_at: '' },
    {
      id: 0,
      uuid: '',
      name: 'Christmas',
      keyword: 'christmas',
      description: 'Holiday picks',
      long_description: '',
      cover_file_id: cover,
      cover_url: '',
      banner_file_id: banner,
      banner_url: '',
      visible: true,
      featured: true,
      template_count: 0,
      listed_count: 0,
      created_at: '',
      updated_at: '',
    },
  );

  const plain = (await admin('POST', '/api/admin/collections', { name: 'Starter', keyword: 'starter' })).json();
  assert.deepEqual(
    [plain.cover_file_id, plain.cover_url, plain.banner_file_id, plain.banner_url, plain.visible, plain.featured, plain.description],
    [null, '', null, '', true, false, ''],
  );

  const list = (await admin('GET', '/api/admin/collections')).json();
  assert.deepEqual(
    list.items.map((c: { name: string }) => c.name),
    ['Christmas', 'Starter'],
  );
});

test('collection fields are checked, names are unique ignoring case, keywords may repeat', async (t) => {
  const { admin, upload } = await setup(t);
  await admin('POST', '/api/admin/collections', { name: 'Christmas', keyword: 'xmas' });
  const preview = await upload('preview');
  for (const body of [
    {},
    { name: 'A' },
    { keyword: 'a' },
    { name: ' ', keyword: 'a' },
    { name: 'x'.repeat(33), keyword: 'a' },
    { name: 'A', keyword: 'x'.repeat(31) },
    { name: 'A', keyword: 'a,b' },
    { name: 'A', keyword: 'a', description: 'x'.repeat(513) },
    { name: 'A', keyword: 'a', visible: 'yes' },
    { name: 'A', keyword: 'a', featured: 1 },
  ]) {
    const response = await admin('POST', '/api/admin/collections', body);
    assert.equal(response.statusCode, 400, JSON.stringify(body));
    assert.equal(response.json().error, 'invalid_collection', JSON.stringify(body));
  }
  for (const image of [preview, 'no-such-file', 42]) {
    const response = await admin('POST', '/api/admin/collections', { name: 'A', keyword: 'a', cover_file_id: image });
    assert.equal(response.json().error, 'invalid_image', String(image));
    assert.equal((await admin('POST', '/api/admin/collections', { name: 'A', keyword: 'a', banner_file_id: image })).statusCode, 400);
  }
  const duplicate = await admin('POST', '/api/admin/collections', { name: 'CHRISTMAS', keyword: 'other' });
  assert.equal(duplicate.json().error, 'duplicate_collection');
  // Two collections may share a keyword, as in VN.
  assert.equal((await admin('POST', '/api/admin/collections', { name: 'Holidays', keyword: 'xmas' })).statusCode, 201);
});

test('the admin edits, reorders and deletes collections', async (t) => {
  const { admin, upload } = await setup(t);
  const cover = await upload();
  const banner = await upload();
  const a = (await admin('POST', '/api/admin/collections', { name: 'A', keyword: 'a', cover_file_id: cover, banner_file_id: banner })).json();
  const b = (await admin('POST', '/api/admin/collections', { name: 'B', keyword: 'b' })).json();
  const c = (await admin('POST', '/api/admin/collections', { name: 'C', keyword: 'c' })).json();

  const edited = await admin('PATCH', `/api/admin/collections/${a.id}`, {
    name: 'Alpha',
    keyword: 'alpha',
    description: 'First',
    visible: false,
    featured: true,
    cover_file_id: null,
    uuid: 'ffffffffffffffffffffffffffffffff',
  });
  assert.equal(edited.statusCode, 200, edited.body);
  const view = edited.json();
  assert.deepEqual(
    [view.name, view.keyword, view.description, view.visible, view.featured, view.uuid],
    ['Alpha', 'alpha', 'First', false, true, a.uuid],
  );
  assert.deepEqual([view.cover_file_id, view.cover_url], [null, '']);
  assert.equal(view.banner_file_id, banner, 'clearing the cover keeps the banner');
  assert.equal((await admin('PATCH', `/api/admin/collections/${a.id}`, { name: 'b' })).json().error, 'duplicate_collection');
  assert.equal((await admin('PATCH', `/api/admin/collections/${a.id}`, { name: 'ALPHA' })).statusCode, 200, 'renaming to itself is fine');
  assert.equal((await admin('PATCH', `/api/admin/collections/${a.id}`, { keyword: '' })).statusCode, 400);
  assert.equal((await admin('PATCH', '/api/admin/collections/999', { name: 'X' })).statusCode, 404);

  for (const ids of [[a.id, b.id], [a.id, a.id, b.id], [a.id, b.id, c.id, 999], 'x']) {
    const response = await admin('PUT', '/api/admin/collections/order', { ids });
    assert.equal(response.statusCode, 400, JSON.stringify(ids));
    assert.equal(response.json().error, 'invalid_order');
  }
  const reordered = await admin('PUT', '/api/admin/collections/order', { ids: [c.id, a.id, b.id] });
  assert.equal(reordered.statusCode, 200);
  assert.deepEqual(
    reordered.json().items.map((x: { id: number }) => x.id),
    [c.id, a.id, b.id],
  );

  assert.equal((await admin('DELETE', `/api/admin/collections/${b.id}`)).statusCode, 204);
  assert.equal((await admin('DELETE', `/api/admin/collections/${b.id}`)).statusCode, 404);
  assert.deepEqual(
    (await admin('GET', '/api/admin/collections')).json().items.map((x: { id: number }) => x.id),
    [c.id, a.id],
  );
  // A deleted collection's name is free again, and new ones go last.
  const again = (await admin('POST', '/api/admin/collections', { name: 'B', keyword: 'b' })).json();
  assert.deepEqual(
    (await admin('GET', '/api/admin/collections')).json().items.map((x: { id: number }) => x.id),
    [c.id, a.id, again.id],
  );
});

const ids = (response: { json(): { items: Array<{ id: number }> } }) => response.json().items.map((item) => item.id);

test('a collection holds the templates tagged with its keyword, as in VN', async (t) => {
  const { app, admin } = await setup(t);
  const collection = (await admin('POST', '/api/admin/collections', { name: 'Christmas', keyword: 'Christmas' })).json();
  const exact = await publishTemplate(app, { title: 'Exact', tags: 'travel,christmas' });
  const upper = await publishTemplate(app, { title: 'Upper', tags: 'CHRISTMAS' });
  const longer = await publishTemplate(app, { title: 'Longer', tags: 'christmas2024' });
  const unlisted = await publishTemplate(app, { title: 'Unlisted', tags: 'christmas' });
  const deleted = await publishTemplate(app, { title: 'Deleted', tags: 'christmas' });
  await admin('PATCH', `/api/admin/templates/${unlisted.id}`, { status: 'unlisted' });
  await admin('DELETE', `/api/admin/templates/${deleted.id}`);

  const templates = await admin('GET', `/api/admin/collections/${collection.id}/templates`);
  assert.equal(templates.statusCode, 200, templates.body);
  // Newest first while nothing is sorted; unlisted ones show, deleted ones and
  // tags that merely contain the keyword do not.
  assert.deepEqual(ids(templates), [unlisted.id, upper.id, exact.id]);
  const body = templates.json();
  assert.deepEqual([body.page, body.total], [1, 3]);
  assert.deepEqual(
    body.items.map((item: { status: string; sorted: boolean }) => [item.status, item.sorted]),
    [
      ['unlisted', false],
      ['listed', false],
      ['listed', false],
    ],
  );
  assert.deepEqual(ids(await admin('GET', `/api/admin/collections/${collection.id}/templates?status=listed`)), [upper.id, exact.id]);
  assert.equal((await admin('GET', `/api/admin/collections/${collection.id}/templates?status=x`)).statusCode, 400);
  const page2 = (await admin('GET', `/api/admin/collections/${collection.id}/templates?page=2&page_size=2`)).json();
  assert.deepEqual([page2.items.map((item: { id: number }) => item.id), page2.total], [[exact.id], 3]);

  const category = (await admin('POST', '/api/admin/categories', { name: 'Seasonal' })).json();
  await admin('PATCH', `/api/admin/templates/${exact.id}`, { category_id: category.id });
  const filtered = (await admin('GET', `/api/admin/collections/${collection.id}/templates?q=EXACT&status=listed&category_id=${category.id}&page_size=1`)).json();
  assert.deepEqual([filtered.items.map((item: { id: number }) => item.id), filtered.total], [[exact.id], 1]);
  assert.deepEqual(ids(await admin('GET', `/api/admin/collections/${collection.id}/templates?q=Longer`)), []);
  assert.deepEqual(ids(await admin('GET', `/api/admin/collections/${collection.id}/templates?q=exact&category_id=none`)), []);
  assert.equal((await admin('GET', `/api/admin/collections/${collection.id}/templates?category_id=invalid`)).statusCode, 400);
  const listed = (await admin('GET', '/api/admin/collections')).json().items[0];
  assert.deepEqual([listed.template_count, listed.listed_count], [3, 2]);

  // Editing a template's tags moves it in or out at once.
  await admin('PATCH', `/api/admin/templates/${longer.id}`, { tags: ['christmas'] });
  await admin('PATCH', `/api/admin/templates/${exact.id}`, { tags: ['travel'] });
  assert.deepEqual(ids(await admin('GET', `/api/admin/collections/${collection.id}/templates`)), [unlisted.id, longer.id, upper.id]);

  // So does changing the collection's keyword.
  await admin('PATCH', `/api/admin/collections/${collection.id}`, { keyword: 'travel' });
  assert.deepEqual(ids(await admin('GET', `/api/admin/collections/${collection.id}/templates`)), [exact.id]);

  assert.equal((await admin('GET', '/api/admin/collections/999/templates')).statusCode, 404);
});

test('the admin sorts templates inside a collection; unsorted ones stay in front', async (t) => {
  const { app, admin } = await setup(t);
  const collection = (await admin('POST', '/api/admin/collections', { name: 'Christmas', keyword: 'christmas' })).json();
  const other = (await admin('POST', '/api/admin/collections', { name: 'Travel', keyword: 'travel' })).json();
  const t1 = await publishTemplate(app, { tags: 'christmas' });
  const t2 = await publishTemplate(app, { tags: 'christmas' });
  const t3 = await publishTemplate(app, { tags: 'christmas,travel' });
  const outsider = await publishTemplate(app, { tags: 'travel' });
  const list = () => admin('GET', `/api/admin/collections/${collection.id}/templates`).then(ids);
  const sort = (templateIds: unknown) => admin('PUT', `/api/admin/collections/${collection.id}/sort`, { template_ids: templateIds });

  assert.equal((await sort([t1.id, t2.id, t3.id])).statusCode, 204);
  assert.deepEqual(await list(), [t1.id, t2.id, t3.id]);

  // A partial order: the rest count as never sorted and come first, newest first.
  assert.equal((await sort([t1.id])).statusCode, 204);
  assert.deepEqual(await list(), [t3.id, t2.id, t1.id]);
  const items = (await admin('GET', `/api/admin/collections/${collection.id}/templates`)).json().items;
  assert.deepEqual(
    items.map((item: { sorted: boolean }) => item.sorted),
    [false, false, true],
  );

  // Sorting a template again after it was unsorted works (its old row is soft deleted).
  assert.equal((await sort([t2.id, t1.id])).statusCode, 204);
  assert.deepEqual(await list(), [t3.id, t2.id, t1.id]);
  assert.equal((await sort([t3.id, t2.id, t1.id])).statusCode, 204);
  assert.deepEqual(await list(), [t3.id, t2.id, t1.id]);

  // Order belongs to one collection only.
  assert.deepEqual(await admin('GET', `/api/admin/collections/${other.id}/templates`).then(ids), [outsider.id, t3.id]);

  // Losing the tag drops a template, whatever its order; regaining it restores its place.
  await admin('PATCH', `/api/admin/templates/${t2.id}`, { tags: ['other'] });
  assert.deepEqual(await list(), [t3.id, t1.id]);
  await admin('PATCH', `/api/admin/templates/${t2.id}`, { tags: ['christmas'] });
  assert.deepEqual(await list(), [t3.id, t2.id, t1.id]);

  for (const bad of [[t1.id, t1.id], [outsider.id], [999], ['1'], 'x']) {
    const response = await sort(bad);
    assert.equal(response.statusCode, 400, JSON.stringify(bad));
    assert.equal(response.json().error, 'invalid_sort');
  }
  assert.deepEqual(await list(), [t3.id, t2.id, t1.id], 'a rejected sort changes nothing');

  assert.equal((await sort([])).statusCode, 204);
  assert.deepEqual(await list(), [t3.id, t2.id, t1.id], 'clearing the order goes back to newest first');
  assert.equal((await admin('PUT', '/api/admin/collections/999/sort', { template_ids: [] })).statusCode, 404);
});

test('discovery lists populated collections and public detail stays available when templates are unlisted', async (t) => {
  const { app, admin, upload } = await setup(t);
  const cover = await upload();
  const xmas = (await admin('POST', '/api/admin/collections', { name: 'Christmas', keyword: 'christmas', cover_file_id: cover, featured: true })).json();
  const travel = (await admin('POST', '/api/admin/collections', { name: 'Travel', keyword: 'travel', description: 'Trips' })).json();
  const hidden = (await admin('POST', '/api/admin/collections', { name: 'Hidden', keyword: 'christmas', visible: false })).json();
  const empty = (await admin('POST', '/api/admin/collections', { name: 'Empty', keyword: 'nothing' })).json();
  const onlyUnlisted = (await admin('POST', '/api/admin/collections', { name: 'Draft', keyword: 'draft' })).json();
  await publishTemplate(app, { tags: 'christmas' });
  const trip = await publishTemplate(app, { tags: 'christmas,travel' });
  const draft = await publishTemplate(app, { tags: 'draft' });
  await admin('PATCH', `/api/admin/templates/${draft.id}`, { status: 'unlisted' });

  const list = await app.inject({ method: 'GET', url: '/api/public/collections' });
  assert.equal(list.statusCode, 200, list.body);
  assert.deepEqual(ids(list), [xmas.id, travel.id]);
  const first = list.json().items[0];
  assert.deepEqual(
    { ...first, cover_url: '' },
    { id: xmas.id, uuid: xmas.uuid, name: 'Christmas', slug: 'christmas', description: '', long_description: '', cover_url: '', banner_url: '', featured: true, template_count: 2 },
  );
  assert.equal(first.cover_url, xmas.cover_url);
  assert.equal(list.json().items[1].template_count, 1);
  assert.deepEqual(ids(await app.inject({ method: 'GET', url: '/api/public/collections?featured=1' })), [xmas.id]);

  const detail = await app.inject({ method: 'GET', url: `/api/public/collections/${travel.id}` });
  assert.equal(detail.statusCode, 200);
  assert.deepEqual([detail.json().name, detail.json().description, detail.json().template_count], ['Travel', 'Trips', 1]);
  const byUuid = await app.inject({ method: 'GET', url: `/api/public/collections/uuid/${travel.uuid}` });
  assert.deepEqual(byUuid.json(), detail.json());

  await admin('PATCH', `/api/admin/templates/${trip.id}`, { status: 'unlisted' });
  assert.deepEqual(ids(await app.inject({ method: 'GET', url: '/api/public/collections' })), [xmas.id]);
  for (const collection of [travel, empty, onlyUnlisted]) {
    for (const path of [collection.id, `uuid/${collection.uuid}`, `by-name?name=${encodeURIComponent(collection.name)}`]) {
      const response = await app.inject({ method: 'GET', url: `/api/public/collections/${path}` });
      assert.equal(response.statusCode, 200, response.body);
      assert.equal(response.json().name, collection.name);
      assert.equal(response.json().template_count, 0);
    }
    for (const path of ['templates?', 'templates/search?q=trip&']) {
      const response = await app.inject({ method: 'GET', url: `/api/public/${path}collection_id=${collection.id}` });
      assert.equal(response.statusCode, 200, response.body);
      assert.deepEqual([response.json().items, response.json().total], [[], 0]);
    }
  }
  for (const path of [hidden.id, `uuid/${hidden.uuid}`, `by-name?name=${encodeURIComponent(hidden.name)}`]) {
    assert.equal((await app.inject({ method: 'GET', url: `/api/public/collections/${path}` })).statusCode, 404);
  }
  assert.equal((await app.inject({ method: 'GET', url: '/api/public/collections/abc' })).statusCode, 404);

  await admin('DELETE', `/api/admin/collections/${travel.id}`);
  assert.equal((await app.inject({ method: 'GET', url: `/api/public/collections/${travel.id}` })).statusCode, 404);
  assert.equal((await app.inject({ method: 'GET', url: `/api/public/collections/uuid/${travel.uuid}` })).statusCode, 404);
  assert.deepEqual(ids(await app.inject({ method: 'GET', url: '/api/public/collections' })), [xmas.id]);
});

test('visitors page through a collection in its order, alone or with search and category', async (t) => {
  const { app, admin } = await setup(t);
  const xmas = (await admin('POST', '/api/admin/collections', { name: 'Christmas', keyword: 'christmas' })).json();
  const hidden = (await admin('POST', '/api/admin/collections', { name: 'Hidden', keyword: 'christmas', visible: false })).json();
  const category = (await admin('POST', '/api/admin/categories', { name: 'Party' })).json();
  const t1 = await publishTemplate(app, { title: 'Tree', tags: 'christmas' });
  const t2 = await publishTemplate(app, { title: 'Snow party', tags: 'christmas,snow' });
  const t3 = await publishTemplate(app, { title: 'Gifts', tags: 'christmas' });
  const unlisted = await publishTemplate(app, { title: 'Draft', tags: 'christmas' });
  await publishTemplate(app, { title: 'Beach', tags: 'summer' });
  await admin('PATCH', `/api/admin/templates/${unlisted.id}`, { status: 'unlisted' });
  await admin('PATCH', `/api/admin/templates/${t2.id}`, { category_id: category.id });
  await admin('PUT', `/api/admin/collections/${xmas.id}/sort`, { template_ids: [t1.id, unlisted.id] });
  const get = (query: string) => app.inject({ method: 'GET', url: `/api/public/templates${query}` });

  const all = await get(`?collection_id=${xmas.id}`);
  assert.equal(all.statusCode, 200, all.body);
  // Unsorted newest first, then the sorted ones; unlisted ones never show.
  assert.deepEqual(ids(all), [t3.id, t2.id, t1.id]);
  assert.equal(all.json().total, 3);
  const page2 = (await get(`?collection_id=${xmas.id}&page=2&page_size=2`)).json();
  assert.deepEqual([page2.items.map((item: { id: number }) => item.id), page2.total], [[t1.id], 3]);

  assert.deepEqual(ids(await get(`?collection_id=${xmas.id}&category_id=${category.id}`)), [t2.id]);
  const searched = await get(`/search?q=snow&collection_id=${xmas.id}`);
  assert.deepEqual([ids(searched), searched.json().total], [[t2.id], 1]);
  assert.deepEqual(ids(await get(`/search?tag=christmas&collection_id=${xmas.id}`)), [t3.id, t2.id, t1.id]);

  assert.equal((await get('?collection_id=abc')).json().error, 'invalid_collection');
  assert.equal((await get('?collection_id=abc')).statusCode, 400);
  for (const id of [hidden.id, 999]) {
    assert.equal((await get(`?collection_id=${id}`)).statusCode, 404);
    assert.equal((await get(`/search?q=tree&collection_id=${id}`)).statusCode, 404);
  }
});

test('collection header sorting overrides display order without saving manual order', async (t) => {
  const { app, admin } = await setup(t);
  const alpha = await publishTemplate(app, { title: 'alpha', tags: 'sort-check' });
  const charlie = await publishTemplate(app, { title: 'Charlie', tags: 'sort-check' });
  const created = await admin('POST', '/api/admin/collections', { name: 'Sort check', keyword: 'sort-check' });
  assert.equal(created.statusCode, 201);
  const url = `/api/admin/collections/${created.json().id}/templates`;
  const order = async (query = '') => {
    const response = await admin('GET', url + query);
    assert.equal(response.statusCode, 200, response.body);
    return response.json().items.map((item: { id: number }) => item.id);
  };
  assert.deepEqual(await order('?sort_by=title&sort_direction=asc'), [alpha.id, charlie.id]);
  assert.deepEqual(await order('?sort_by=title&sort_direction=desc&page_size=1'), [charlie.id]);
  assert.deepEqual(await order(), [charlie.id, alpha.id]);
});

test('collection long descriptions persist and validate', async (t) => {
  const { app, admin } = await setup(t);
  const created = await admin('POST', '/api/admin/collections', {
    name: 'About collection', keyword: 'about', long_description: 'First paragraph.\n\nSecond paragraph.',
  });
  assert.equal(created.statusCode, 201, created.body);
  const row = created.json();
  assert.equal(row.long_description, 'First paragraph.\n\nSecond paragraph.');
  const detail = await app.inject({ method: 'GET', url: `/api/public/collections/${row.id}` });
  assert.equal(detail.json().long_description, row.long_description);
  const invalid = await admin('PATCH', `/api/admin/collections/${row.id}`, { long_description: 'x'.repeat(4097) });
  assert.equal(invalid.statusCode, 400);
  const cleared = await admin('PATCH', `/api/admin/collections/${row.id}`, { long_description: '' });
  assert.equal(cleared.json().long_description, '');
});
