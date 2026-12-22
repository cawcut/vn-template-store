import assert from 'node:assert/strict';
import test from 'node:test';

import { PUBLIC_URL, publishTemplate, startServer } from './helpers/server.js';

test('the showcase reads the store name without signing in', async (t) => {
  const app = await startServer(t);
  const response = await app.inject({ method: 'GET', url: '/api/public/store' });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { store_name: 'Arvin Templates', site_language: 'en', description: '', contact: '', social: '' });
});

test('the showcase lists templates newest first, paged', async (t) => {
  const app = await startServer(t);
  const first = await publishTemplate(app, { title: 'First', tags: 'a,b', duration: 4500 }, { cover: true, preview: true });
  const second = await publishTemplate(app, { title: 'Second' });
  const third = await publishTemplate(app, { title: 'Third' });

  const page1 = (await app.inject({ method: 'GET', url: '/api/public/templates?page=1&page_size=2' })).json();
  assert.equal(page1.total, 3);
  assert.equal(page1.page, 1);
  assert.equal(page1.page_size, 2);
  assert.deepEqual(
    page1.items.map((item: { id: number }) => item.id),
    [third.id, second.id],
  );
  const page2 = (await app.inject({ method: 'GET', url: '/api/public/templates?page=2&page_size=2' })).json();
  assert.deepEqual(
    page2.items.map((item: { id: number }) => item.id),
    [first.id],
  );
  const item = page2.items[0];
  assert.equal(item.title, 'First');
  assert.deepEqual(item.tags, ['a', 'b']);
  assert.equal(item.cover_url, first.background);
  assert.equal(item.preview_url, first.postvideourl);
  assert.equal(item.apply_num, 0);
  assert.equal(item.duration, 4500);
  assert.equal(page1.items[0].duration, null);
  const search = (await app.inject({ method: 'GET', url: '/api/public/templates/search?q=first' })).json();
  assert.equal(search.items[0].duration, 4500);
  assert.equal(item.uuid, first.uuid);
});

test('a template detail carries what the detail page shows, including the VN app link', async (t) => {
  const app = await startServer(t);
  const template = await publishTemplate(
    app,
    { title: 'Summer', description: 'Four clips', tags: 'travel', duration: 15000, pixel_width: 1080, pixel_height: 1920 },
    { cover: true },
  );
  const response = await app.inject({ method: 'GET', url: `/api/public/templates/${template.id}` });
  assert.equal(response.statusCode, 200);
  const detail = response.json();
  assert.equal(detail.title, 'Summer');
  assert.equal(detail.description, 'Four clips');
  assert.deepEqual(detail.tags, ['travel']);
  assert.equal(detail.duration, 15000);
  assert.equal(detail.pixel_width, 1080);
  assert.equal(detail.pixel_height, 1920);
  // No preview video: the cover stands in, as in VN.
  assert.equal(detail.preview_url, detail.cover_url);
  // PUBLIC_URL in tests is http://store.test:3000.
  assert.equal(detail.app_link, `VN://template?uuid=${template.uuid}&host=store.test:3000&tls=0`);
});

test('an https store leaves tls out of the app link and keeps its path prefix', async (t) => {
  const app = await startServer(t, { PUBLIC_URL: 'https://example.com/store' });
  const template = await publishTemplate(app);
  const detail = (await app.inject({ method: 'GET', url: `/api/public/templates/${template.id}` })).json();
  assert.equal(detail.app_link, `VN://template?uuid=${template.uuid}&host=example.com/store`);
});

test('an unknown template is a 404', async (t) => {
  const app = await startServer(t);
  const response = await app.inject({ method: 'GET', url: '/api/public/templates/999' });
  assert.equal(response.statusCode, 404);
  assert.equal(response.json().error, 'not_found');
});

test('page_size is capped and bad paging falls back to defaults', async (t) => {
  const app = await startServer(t);
  const response = (await app.inject({ method: 'GET', url: '/api/public/templates?page=0&page_size=10000' })).json();
  assert.equal(response.page, 1);
  assert.equal(response.page_size, 100);
});

test('the template detail includes the clip count', async (t) => {
  const app = await startServer(t);
  const template = await publishTemplate(app, { clips: 6 });
  const detail = (await app.inject({ method: 'GET', url: `/api/public/templates/${template.id}` })).json();
  assert.equal(detail.clips, 6);
});

test('batched uses are cached independently and hidden templates invalidate counters', async (t) => {
  const { adminClient } = await import('./helpers/server.js');
  const app = await startServer(t);
  const template = await publishTemplate(app, { title: 'Counter' });
  const url = `/api/public/templates/uses?ids=${template.id},${template.id},999999`;
  const initial = await app.inject(url);
  assert.equal(initial.statusCode, 200);
  assert.equal(initial.headers['cache-control'], 'no-store');
  assert.deepEqual(initial.json().items, [{ id: template.id, apply_num: 0 }]);
  assert.ok(initial.json().refresh_after_ms <= 300_000);
  await app.inject({ method: 'POST', url: `/vnflow/api/v1/public/template/apply/${template.id}` });
  assert.equal((await app.inject(url)).json().items[0].apply_num, 0);
  const admin = await adminClient(app);
  await admin('PATCH', `/api/admin/templates/${template.id}`, { status: 'unlisted' });
  assert.deepEqual((await app.inject(url)).json().items, []);
  for (const ids of ['', '0', '-1', '1,x', '9007199254740992', Array(101).fill('1').join(',')]) {
    assert.equal((await app.inject('/api/public/templates/uses?ids=' + ids)).statusCode, 400, ids);
  }
});
