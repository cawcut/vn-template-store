import assert from 'node:assert/strict';
import test from 'node:test';

import { AUTH, type StoreApp, adminClient, publishTemplate, startServer } from './helpers/server.js';

// A 2 Music template with only official music: no upload needed.
async function publishMusicTemplate(app: StoreApp, title = 'Music') {
  const response = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/template',
    headers: AUTH,
    payload: { creation_type: 2, title, params: JSON.stringify({ music: [{ id: 42 }] }) },
  });
  return response.json().data as { id: number };
}

test('a category takes one creation_type or any, and the admin can change it', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);

  const any = await admin('POST', '/api/admin/categories', { name: 'Any' });
  assert.equal(any.json().creation_type, null);
  const music = await admin('POST', '/api/admin/categories', { name: 'Music', creation_type: 2 });
  assert.equal(music.statusCode, 201);
  assert.equal(music.json().creation_type, 2);
  assert.equal((await admin('POST', '/api/admin/categories', { name: 'Bad', creation_type: 6 })).statusCode, 400);
  assert.equal((await admin('POST', '/api/admin/categories', { name: 'Bad', creation_type: '2' })).statusCode, 400);

  const list = (await admin('GET', '/api/admin/categories')).json();
  assert.deepEqual(
    list.items.map((c: { name: string; creation_type: number | null }) => [c.name, c.creation_type]),
    [
      ['Any', null],
      ['Music', 2],
    ],
  );
  const changed = await admin('PATCH', `/api/admin/categories/${any.json().id}`, { creation_type: 3 });
  assert.equal(changed.json().creation_type, 3);
  const cleared = await admin('PATCH', `/api/admin/categories/${any.json().id}`, { creation_type: null });
  assert.equal(cleared.json().creation_type, null);
});

test('every way of putting a template in a category refuses a template of another creation_type', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const vnt = await publishTemplate(app, { title: 'Video VNT' });
  const music = await publishMusicTemplate(app);
  const musicCategory = (await admin('POST', '/api/admin/categories', { name: 'Music', creation_type: 2 })).json();
  const anyCategory = (await admin('POST', '/api/admin/categories', { name: 'Any' })).json();
  const mismatch = (response: Awaited<ReturnType<typeof admin>>, name: string) => {
    assert.equal(response.statusCode, 400, name);
    assert.equal(response.json().error, 'category_type_mismatch', name);
  };

  mismatch(await admin('PATCH', `/api/admin/templates/${vnt.id}`, { category_id: musicCategory.id }), 'single edit');
  assert.equal((await admin('PATCH', `/api/admin/templates/${music.id}`, { category_id: musicCategory.id })).statusCode, 200);
  assert.equal((await admin('PATCH', `/api/admin/templates/${vnt.id}`, { category_id: anyCategory.id })).statusCode, 200);

  mismatch(await admin('PATCH', '/api/admin/templates', { ids: [music.id, vnt.id], category_id: musicCategory.id }), 'batch edit');
  // Nothing changed: the batch is all or nothing.
  assert.equal((await admin('GET', `/api/admin/templates/${vnt.id}`)).json().category_id, anyCategory.id);

  mismatch(await admin('POST', '/api/admin/categories', { name: 'Songs', creation_type: 2, template_ids: [vnt.id] }), 'new category');
  mismatch(await admin('PATCH', `/api/admin/categories/${musicCategory.id}`, { template_ids: [vnt.id] }), 'category templates');
});

test('a category type cannot change while it holds templates of another type', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const vnt = await publishTemplate(app, { title: 'Video VNT' });
  const music = await publishMusicTemplate(app);
  const category = (await admin('POST', '/api/admin/categories', { name: 'Mixed', template_ids: [vnt.id, music.id] })).json();

  const conflict = await admin('PATCH', `/api/admin/categories/${category.id}`, { creation_type: 3 });
  assert.equal(conflict.statusCode, 400);
  assert.equal(conflict.json().error, 'category_type_conflict');
  // Replacing the templates in the same request is judged on the new ones.
  const replaced = await admin('PATCH', `/api/admin/categories/${category.id}`, { creation_type: 3, template_ids: [vnt.id] });
  assert.equal(replaced.statusCode, 200, replaced.body);
  assert.equal(replaced.json().creation_type, 3);
  assert.equal((await admin('PATCH', `/api/admin/categories/${category.id}`, { creation_type: null })).statusCode, 200);
});

test('the public category list narrows to one creation_type and the categories of any type', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const vnt = await publishTemplate(app, { title: 'Video VNT' });
  const music = await publishMusicTemplate(app);
  const songs = (await admin('POST', '/api/admin/categories', { name: 'Songs', creation_type: 2, template_ids: [music.id] })).json();
  const videos = (await admin('POST', '/api/admin/categories', { name: 'Videos', creation_type: 3, template_ids: [vnt.id] })).json();
  const mixed = (await admin('POST', '/api/admin/categories', { name: 'Mixed' })).json();
  const other = await publishTemplate(app, { title: 'Another VNT' });
  await admin('PATCH', `/api/admin/templates/${other.id}`, { category_id: mixed.id });
  await admin('PATCH', `/api/admin/templates/${music.id}`, { category_id: mixed.id });
  await admin('PATCH', `/api/admin/categories/${songs.id}`, { template_ids: [] });

  const list = async (query: string) => {
    const response = await app.inject({ method: 'GET', url: `/api/public/categories${query}` });
    assert.equal(response.statusCode, 200, response.body);
    return (response.json().items as { id: number; template_count: number }[]).map(({ id, template_count }) => ({ id, template_count }));
  };
  assert.deepEqual(await list(''), [
    { id: videos.id, template_count: 1 },
    { id: mixed.id, template_count: 2 },
  ]);
  // Only video VNT templates count; Songs has none, so it is left out.
  assert.deepEqual(await list('?creation_type=3'), [
    { id: videos.id, template_count: 1 },
    { id: mixed.id, template_count: 1 },
  ]);
  assert.deepEqual(await list('?creation_type=2'), [{ id: mixed.id, template_count: 1 }]);
  assert.deepEqual(await list('?creation_type=5'), []);

  const invalid = await app.inject({ method: 'GET', url: '/api/public/categories?creation_type=9' });
  assert.equal(invalid.statusCode, 400);
  assert.equal(invalid.json().error, 'invalid_creation_type');
});

test('a deleted template is not found rather than of the wrong type', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const vnt = await publishTemplate(app, { title: 'Video VNT' });
  const songs = (await admin('POST', '/api/admin/categories', { name: 'Songs', creation_type: 2 })).json();
  await admin('DELETE', `/api/admin/templates/${vnt.id}`);

  assert.equal((await admin('PATCH', `/api/admin/templates/${vnt.id}`, { category_id: songs.id })).statusCode, 404);
  assert.equal((await admin('PATCH', '/api/admin/templates', { ids: [vnt.id], category_id: songs.id })).statusCode, 404);
});
