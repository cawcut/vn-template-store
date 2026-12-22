import assert from 'node:assert/strict';
import test from 'node:test';

import { adminClient, publishTemplate, startServer } from './helpers/server.js';

test('the admin creates, renames, hides and reorders categories', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);

  const travel = await admin('POST', '/api/admin/categories', { name: ' Travel ', icon: '✈️' });
  assert.equal(travel.statusCode, 201);
  const { created_at, ...travelFields } = travel.json();
  assert.equal(new Date(created_at).toISOString(), created_at);
  assert.deepEqual({ ...travelFields, id: 0 }, { id: 0, name: 'Travel', icon: '✈️', visible: true, creation_type: null, template_count: 0 });
  const party = (await admin('POST', '/api/admin/categories', { name: 'Party' })).json();
  const love = (await admin('POST', '/api/admin/categories', { name: 'Love', visible: false })).json();

  let list = (await admin('GET', '/api/admin/categories')).json();
  assert.deepEqual(
    list.items.map((c: { name: string }) => c.name),
    ['Travel', 'Party', 'Love'],
  );
  assert.equal(list.items[2].visible, false);

  const renamed = await admin('PATCH', `/api/admin/categories/${party.id}`, { name: 'Birthday', icon: '🎂', visible: false });
  assert.equal(renamed.statusCode, 200);
  assert.equal(renamed.json().created_at, party.created_at);
  assert.deepEqual([renamed.json().name, renamed.json().icon, renamed.json().visible], ['Birthday', '🎂', false]);

  const reordered = await admin('PUT', '/api/admin/categories/order', { ids: [love.id, travel.json().id, party.id] });
  assert.equal(reordered.statusCode, 200);
  list = (await admin('GET', '/api/admin/categories')).json();
  assert.deepEqual(
    list.items.map((c: { name: string }) => c.name),
    ['Love', 'Travel', 'Birthday'],
  );
});

test('category names are 1 to 32 characters and unique, ignoring case', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const travel = (await admin('POST', '/api/admin/categories', { name: 'Travel' })).json();
  await admin('POST', '/api/admin/categories', { name: 'Party' });
  for (const body of [{ name: '' }, { name: '  ' }, { name: 'x'.repeat(33) }, { name: 'TRAVEL' }, {}, { name: 'Ok', icon: 'x'.repeat(17) }]) {
    assert.equal((await admin('POST', '/api/admin/categories', body)).statusCode, 400, JSON.stringify(body));
  }
  assert.equal((await admin('PATCH', `/api/admin/categories/${travel.id}`, { name: 'party' })).statusCode, 400);
  assert.equal((await admin('PATCH', `/api/admin/categories/${travel.id}`, { name: 'travel' })).statusCode, 200, 'renaming to itself is fine');
});

test('the order must list every category exactly once', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const a = (await admin('POST', '/api/admin/categories', { name: 'A' })).json();
  const b = (await admin('POST', '/api/admin/categories', { name: 'B' })).json();
  for (const ids of [[a.id], [a.id, a.id], [a.id, b.id, 999], 'x']) {
    assert.equal((await admin('PUT', '/api/admin/categories/order', { ids })).statusCode, 400, JSON.stringify(ids));
  }
});

test('templates get a category from the admin, and deleting the category uncategorizes them', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const travel = (await admin('POST', '/api/admin/categories', { name: 'Travel' })).json();
  // The app's own category_id is an official VN id and is ignored.
  const template = await publishTemplate(app, { category_id: 'abcdef0123456789abcdef0123456789' });
  const other = await publishTemplate(app);

  assert.equal((await admin('GET', '/api/admin/templates')).json().items[0].category_id, null);
  const set = await admin('PATCH', `/api/admin/templates/${template.id}`, { category_id: travel.id });
  assert.equal(set.statusCode, 200);
  assert.equal(set.json().category_id, travel.id);
  assert.equal(set.json().category_name, 'Travel');
  assert.equal((await admin('PATCH', `/api/admin/templates/${template.id}`, { category_id: 999 })).statusCode, 400);

  const inTravel = (await admin('GET', `/api/admin/templates?category_id=${travel.id}`)).json();
  assert.deepEqual(
    inTravel.items.map((i: { id: number }) => i.id),
    [template.id],
  );
  const uncategorized = (await admin('GET', '/api/admin/templates?category_id=none')).json();
  assert.deepEqual(
    uncategorized.items.map((i: { id: number }) => i.id),
    [other.id],
  );
  assert.equal((await admin('GET', '/api/admin/categories')).json().items[0].template_count, 1);

  const deleted = await admin('DELETE', `/api/admin/categories/${travel.id}`);
  assert.equal(deleted.statusCode, 204);
  assert.equal((await admin('GET', '/api/admin/categories')).json().items.length, 0);
  const after = (await admin('GET', '/api/admin/templates?category_id=none')).json();
  assert.equal(after.total, 2);
  assert.equal((await admin('DELETE', `/api/admin/categories/${travel.id}`)).statusCode, 404);

  // Setting a template back to uncategorized.
  const again = (await admin('POST', '/api/admin/categories', { name: 'Travel' })).json();
  await admin('PATCH', `/api/admin/templates/${template.id}`, { category_id: again.id });
  const cleared = await admin('PATCH', `/api/admin/templates/${template.id}`, { category_id: null });
  assert.equal(cleared.json().category_id, null);
});

test('the showcase lists visible categories that have listed templates, and filters by them', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const travel = (await admin('POST', '/api/admin/categories', { name: 'Travel', icon: '✈️' })).json();
  const hidden = (await admin('POST', '/api/admin/categories', { name: 'Hidden', visible: false })).json();
  await admin('POST', '/api/admin/categories', { name: 'Empty' });
  const unlistedOnly = (await admin('POST', '/api/admin/categories', { name: 'Unlisted only' })).json();

  const beach = await publishTemplate(app, { title: 'Beach', tags: 'sea' });
  const city = await publishTemplate(app, { title: 'City' });
  const secret = await publishTemplate(app, { title: 'Secret beach' });
  const gone = await publishTemplate(app, { title: 'Gone' });
  await admin('PATCH', `/api/admin/templates/${beach.id}`, { category_id: travel.id });
  await admin('PATCH', `/api/admin/templates/${city.id}`, { category_id: travel.id });
  await admin('PATCH', `/api/admin/templates/${secret.id}`, { category_id: hidden.id });
  await admin('PATCH', `/api/admin/templates/${gone.id}`, { category_id: unlistedOnly.id, status: 'unlisted' });

  const categories = (await app.inject({ method: 'GET', url: '/api/public/categories' })).json();
  assert.deepEqual(categories, { items: [{ id: travel.id, name: 'Travel', slug: 'travel', icon: '✈️', creation_type: null, template_count: 2 }] });

  const list = (await app.inject({ method: 'GET', url: `/api/public/templates?category_id=${travel.id}` })).json();
  assert.deepEqual(
    list.items.map((i: { id: number }) => i.id),
    [city.id, beach.id],
  );
  assert.equal(list.items[0].category_id, travel.id);
  const searched = (await app.inject({ method: 'GET', url: `/api/public/templates/search?q=beach&category_id=${travel.id}` })).json();
  assert.deepEqual(
    searched.items.map((i: { id: number }) => i.id),
    [beach.id],
  );
  // A hidden category's templates still show under All and in search.
  assert.equal((await app.inject({ method: 'GET', url: '/api/public/templates' })).json().total, 3);
  const detail = (await app.inject({ method: 'GET', url: `/api/public/templates/${beach.id}` })).json();
  assert.equal(detail.category_name, 'Travel');
  assert.equal((await app.inject({ method: 'GET', url: '/api/public/templates?category_id=abc' })).statusCode, 400);
});

test('category forms assign, move and remove templates atomically', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const first = await publishTemplate(app);
  const second = await publishTemplate(app);
  const created = await admin('POST', '/api/admin/categories', { name: 'First', template_ids: [first.id, second.id] });
  assert.equal(created.statusCode, 201);
  assert.equal(created.json().template_count, 2);
  const a = created.json().id;
  const b = (await admin('POST', '/api/admin/categories', { name: 'Second', template_ids: [second.id] })).json().id;
  assert.equal((await admin('GET', `/api/admin/templates/${second.id}`)).json().category_id, b);
  await admin('PATCH', `/api/admin/categories/${a}`, { name: 'Renamed' });
  assert.equal((await admin('GET', `/api/admin/templates/${first.id}`)).json().category_id, a, 'omitted ids preserve membership');
  for (const template_ids of [[first.id, first.id], [999999], ['1'], null]) {
    const response = await admin('PATCH', `/api/admin/categories/${a}`, { name: 'Must not save', template_ids });
    assert.equal(response.statusCode, 400);
  }
  assert.equal((await admin('GET', '/api/admin/categories')).json().items.find((item: { id: number }) => item.id === a).name, 'Renamed');
  assert.equal((await admin('POST', '/api/admin/categories', { name: 'Invalid', template_ids: [999999] })).statusCode, 400);
  await admin('PATCH', `/api/admin/categories/${a}`, { template_ids: [] });
  assert.equal((await admin('GET', `/api/admin/templates/${first.id}`)).json().category_id, null);
  assert.equal((await admin('GET', `/api/admin/templates/${second.id}`)).json().category_id, b, 'other categories remain assigned');
});
