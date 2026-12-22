import assert from 'node:assert/strict';
import test from 'node:test';
import {
  adminSession,
  publishTemplate,
  startServer,
} from './helpers/server.js';

async function fixture(t: test.TestContext) {
  const app = await startServer(t);
  const { admin, headers } = await adminSession(app);
  const image = Buffer.from('a banner image');
  const upload = (
    await admin('POST', '/api/admin/uploads', {
      kind: 'cover',
      file_size: image.length,
      file_name: 'banner.jpg',
    })
  ).json();
  assert.equal(
    (
      await app.inject({
        method: 'PUT',
        url: `/api/admin/uploads/${upload.upload_id}/parts/1`,
        headers: { ...headers, 'content-type': 'application/octet-stream' },
        payload: image,
      })
    ).statusCode,
    204,
  );
  const file = (
    await admin('POST', `/api/admin/uploads/${upload.upload_id}/complete`)
  ).json().file_id;
  return { app, admin, headers, file };
}

test('collection batches validate all ids and preserve templates on deletion', async (t) => {
  const { app, admin } = await fixture(t);
  const first = (
    await admin('POST', '/api/admin/collections', {
      name: 'Travel',
      keyword: 'travel',
    })
  ).json();
  const second = (
    await admin('POST', '/api/admin/collections', {
      name: 'Life',
      keyword: 'life',
    })
  ).json();
  const template = await publishTemplate(app, { tags: 'travel' });
  assert.equal(
    (
      await admin('PATCH', '/api/admin/collections/bulk', {
        ids: [first.id, second.id],
        visible: false,
        featured: true,
      })
    ).statusCode,
    204,
  );
  let items = (await admin('GET', '/api/admin/collections')).json().items;
  assert(
    items.every(
      (item: { visible: boolean; featured: boolean }) =>
        !item.visible && item.featured,
    ),
  );
  assert.equal(
    (
      await admin('PATCH', '/api/admin/collections/bulk', {
        ids: [first.id, second.id],
        featured: false,
      })
    ).statusCode,
    204,
  );
  assert(
    (await admin('GET', '/api/admin/collections'))
      .json()
      .items.every((item: { featured: boolean }) => !item.featured),
  );
  for (const ids of [[], [first.id, first.id], [first.id, -1], ['1'], [1.5]]) {
    assert.equal(
      (
        await admin('PATCH', '/api/admin/collections/bulk', {
          ids,
          visible: true,
        })
      ).statusCode,
      400,
    );
  }
  assert.equal(
    (
      await admin('PATCH', '/api/admin/collections/bulk', {
        ids: [first.id, 99999],
        visible: true,
      })
    ).statusCode,
    404,
  );
  items = (await admin('GET', '/api/admin/collections')).json().items;
  assert(items.every((item: { visible: boolean }) => !item.visible));
  assert.equal(
    (
      await admin('POST', '/api/admin/collections/bulk-delete', {
        ids: [first.id, 99999],
      })
    ).statusCode,
    404,
  );
  assert.equal(
    (await admin('GET', '/api/admin/collections')).json().items.length,
    2,
  );
  assert.equal(
    (
      await admin('POST', '/api/admin/collections/bulk-delete', {
        ids: [first.id, second.id],
      })
    ).statusCode,
    204,
  );
  assert.equal(
    (await admin('GET', '/api/admin/collections')).json().items.length,
    0,
  );
  assert.equal(
    (
      await app.inject({
        method: 'GET',
        url: `/api/public/templates/${template.id}`,
      })
    ).statusCode,
    200,
  );
});

test('banners validate images and targets and only expose available published targets', async (t) => {
  const { app, admin, file } = await fixture(t);
  const collection = (
    await admin('POST', '/api/admin/collections', {
      name: 'Travel',
      keyword: 'travel',
    })
  ).json();
  const template = await publishTemplate(app, { tags: 'travel' });
  const body = {
    title: 'Travel picks',
    image_file_id: file,
    target_type: 'collection',
    target_id: collection.id,
  };
  for (const changes of [
    { title: '' },
    { image_file_id: 'missing' },
    { image_file_id: null },
    { target_type: 'url' },
    { target_id: 99999 },
    { target_id: 0 },
  ]) {
    assert.equal(
      (await admin('POST', '/api/admin/banners', { ...body, ...changes }))
        .statusCode,
      400,
    );
  }
  const created = await admin('POST', '/api/admin/banners', body);
  assert.equal(created.statusCode, 201, created.body);
  const first = created.json();
  assert.match(first.image_url, /\/files\/.+\.jpg$/);
  const second = (
    await admin('POST', '/api/admin/banners', {
      ...body,
      title: 'A template',
      target_type: 'template',
      target_id: template.id,
    })
  ).json();
  const get = async () =>
    (await app.inject({ method: 'GET', url: '/api/public/banners' })).json()
      .items;
  assert.deepEqual(
    (await get()).map((item: { id: number }) => item.id),
    [first.id, second.id],
  );
  assert.equal('image_file_id' in (await get())[0], false);
  await admin('PUT', '/api/admin/banners/order', {
    ids: [second.id, first.id],
  });
  assert.deepEqual(
    (await get()).map((item: { id: number }) => item.id),
    [second.id, first.id],
  );
  assert.equal(
    (await admin('PUT', '/api/admin/banners/order', { ids: [first.id] }))
      .statusCode,
    400,
  );
  await admin('PATCH', `/api/admin/collections/${collection.id}`, {
    visible: false,
  });
  assert.deepEqual(
    (await get()).map((item: { id: number }) => item.id),
    [second.id],
  );
  await admin('PATCH', `/api/admin/templates/${template.id}`, {
    status: 'unlisted',
  });
  assert.equal((await get()).length, 0);
  await admin('PATCH', `/api/admin/templates/${template.id}`, {
    status: 'listed',
  });
  await admin('PATCH', '/api/admin/banners/bulk', {
    ids: [first.id, second.id],
    visible: false,
  });
  assert.equal((await get()).length, 0);
  assert.equal(
    (
      await admin('PATCH', '/api/admin/banners/bulk', {
        ids: [first.id, second.id],
        featured: true,
      })
    ).statusCode,
    400,
  );
  await admin('PATCH', `/api/admin/banners/${second.id}`, {
    visible: true,
    title: 'Updated',
  });
  assert.equal((await get())[0].title, 'Updated');
  await admin('PATCH', '/api/admin/banners/bulk', {
    ids: [first.id, second.id],
    visible: true,
  });
  await admin('DELETE', `/api/admin/templates/${template.id}`);
  assert.equal((await get()).length, 0);
  await admin('POST', '/api/admin/banners/bulk-delete', {
    ids: [first.id, second.id],
  });
  assert.equal((await get()).length, 0);
  assert.equal(
    (await admin('GET', '/api/admin/banners')).json().items.length,
    0,
  );
  assert.equal(
    (await admin('PATCH', `/api/admin/banners/${first.id}`, { title: 'Gone' }))
      .statusCode,
    404,
  );
});

test('content writes require an authenticated same-origin admin', async (t) => {
  const { app, headers } = await fixture(t);
  for (const path of [
    '/api/admin/collections/bulk',
    '/api/admin/banners/bulk',
  ]) {
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: path,
          payload: { ids: [1], visible: true },
        })
      ).statusCode,
      401,
    );
    assert.equal(
      (
        await app.inject({
          method: 'PATCH',
          url: path,
          headers: { cookie: headers.cookie, origin: 'https://other.test' },
          payload: { ids: [1], visible: true },
        })
      ).statusCode,
      403,
    );
  }
  assert.equal(
    (
      await app.inject({
        method: 'POST',
        url: '/api/admin/banners',
        headers: { cookie: headers.cookie, origin: 'https://other.test' },
        payload: {},
      })
    ).statusCode,
    403,
  );
});

test('banner-only updates reject explicit null targets and batches remain atomic', async (t) => {
  const { app, admin, file } = await fixture(t);
  const template = await publishTemplate(app);
  const first = (
    await admin('POST', '/api/admin/banners', {
      title: 'First',
      image_file_id: file,
      target_type: 'template',
      target_id: template.id,
    })
  ).json();
  assert.equal(
    (
      await admin('PATCH', `/api/admin/banners/${first.id}`, {
        target_id: null,
      })
    ).statusCode,
    400,
  );
  assert.equal(
    (
      await admin('PATCH', `/api/admin/banners/${first.id}`, {
        target_type: null,
      })
    ).statusCode,
    400,
  );
  assert.equal(
    (
      await admin('PATCH', '/api/admin/banners/bulk', {
        ids: [first.id, 9999],
        visible: false,
      })
    ).statusCode,
    404,
  );
  assert.equal(
    (await admin('GET', '/api/admin/banners')).json().items[0].visible,
    true,
  );
  assert.equal(
    (
      await admin('POST', '/api/admin/banners/bulk-delete', {
        ids: [first.id, 9999],
      })
    ).statusCode,
    404,
  );
  assert.equal(
    (await admin('GET', '/api/admin/banners')).json().items.length,
    1,
  );
  assert.equal(
    (await admin('DELETE', `/api/admin/banners/${first.id}`)).statusCode,
    204,
  );
  assert.equal(
    (await app.inject({ method: 'GET', url: '/api/public/banners' })).json()
      .items.length,
    0,
  );
});
