import assert from 'node:assert/strict';
import test from 'node:test';

import { PUBLIC_URL, type StoreApp, publishTemplate, signInReady, startServer } from './helpers/server.js';

async function search(app: StoreApp, query: string) {
  return app.inject({ method: 'GET', url: `/api/public/templates/search?${query}` });
}

function ids(body: { items: Array<{ id: number }> }): number[] {
  return body.items.map((item) => item.id);
}

test('q matches title, description and tags, case-insensitively, newest first', async (t) => {
  const app = await startServer(t);
  const byTitle = await publishTemplate(app, { title: 'Summer Beach trip' });
  const byDescription = await publishTemplate(app, { title: 'Holiday', description: 'sunny SUMMER vibes' });
  const byTag = await publishTemplate(app, { title: 'Vacation', tags: 'travel,summertime' });
  await publishTemplate(app, { title: 'Winter', description: 'snow', tags: 'cold' });

  const response = await search(app, 'q=summer');
  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.deepEqual(ids(body), [byTag.id, byDescription.id, byTitle.id]);
  assert.equal(body.total, 3);
  assert.deepEqual(body.items[0].tags, ['travel', 'summertime']);
});

test('case folding covers accented letters, not just ASCII', async (t) => {
  const app = await startServer(t);
  const summer = await publishTemplate(app, { title: 'ÉTÉ à la plage', tags: 'Été' });
  assert.deepEqual(ids((await search(app, `q=${encodeURIComponent('été')}`)).json()), [summer.id]);
  assert.deepEqual(ids((await search(app, `tag=${encodeURIComponent('ÉTÉ')}`)).json()), [summer.id]);
});

test('tag matches a whole tag only, and combines with q', async (t) => {
  const app = await startServer(t);
  const travel = await publishTemplate(app, { title: 'Road trip', tags: 'Travel,car' });
  const travelBeach = await publishTemplate(app, { title: 'Beach', tags: 'travel,sea' });
  await publishTemplate(app, { title: 'Travelogue', tags: 'travelogue' });

  assert.deepEqual(ids((await search(app, 'tag=travel')).json()), [travelBeach.id, travel.id]);
  assert.deepEqual(ids((await search(app, 'tag=TRAVEL&q=road')).json()), [travel.id]);
});

test('search pages like the list', async (t) => {
  const app = await startServer(t);
  const created = [];
  for (let i = 0; i < 3; i++) created.push(await publishTemplate(app, { title: `Party ${i}` }));
  const page2 = (await search(app, 'q=party&page=2&page_size=2')).json();
  assert.equal(page2.total, 3);
  assert.equal(page2.page, 2);
  assert.equal(page2.page_size, 2);
  assert.deepEqual(ids(page2), [created[0].id]);
});

test('LIKE wildcards in q are matched literally', async (t) => {
  const app = await startServer(t);
  const percent = await publishTemplate(app, { title: '100% fun' });
  await publishTemplate(app, { title: '1000 fun' });
  await publishTemplate(app, { title: 'a_b' });
  assert.deepEqual(ids((await search(app, `q=${encodeURIComponent('0%')}`)).json()), [percent.id]);
  assert.equal((await search(app, 'q=_')).json().total, 1);
});

test('unlisted and deleted templates are not found', async (t) => {
  const app = await startServer(t);
  const unlisted = await publishTemplate(app, { title: 'Hidden one' });
  const deleted = await publishTemplate(app, { title: 'Hidden two' });
  const cookie = await signInReady(app);
  const headers = { cookie, origin: PUBLIC_URL };
  await app.inject({ method: 'PATCH', url: `/api/admin/templates/${unlisted.id}`, headers, payload: { status: 'unlisted' } });
  await app.inject({ method: 'DELETE', url: `/api/admin/templates/${deleted.id}`, headers });
  assert.equal((await search(app, 'q=hidden')).json().total, 0);
});

test('a search needs q or tag, and q is at most 64 characters', async (t) => {
  const app = await startServer(t);
  for (const query of ['', 'q=', 'q=%20%20', 'tag=', `q=${'x'.repeat(65)}`, 'q=a&q=b', 'tag=a&tag=b']) {
    const response = await search(app, query);
    assert.equal(response.statusCode, 400, query);
    assert.equal(response.json().error, 'invalid_search');
  }
  assert.equal((await search(app, `q=${'x'.repeat(64)}`)).statusCode, 200);
});
