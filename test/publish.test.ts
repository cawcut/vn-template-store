import assert from 'node:assert/strict';
import test from 'node:test';

import { AUTH, MEDIA_TYPE_VNT, PUBLIC_URL, formUpload, localPath, md5, startServer, uploadWithForm } from './helpers/server.js';

test('the app publishes a VNT with a form upload and the file can be downloaded', async (t) => {
  const app = await startServer(t);
  const vnt = Buffer.from('fake vnt bytes for a form upload');

  const created = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/media/new',
    headers: AUTH,
    payload: { file_md5: md5(vnt), media_type: MEDIA_TYPE_VNT, file_size: vnt.length },
  });
  assert.equal(created.statusCode, 200);
  const body = created.json();
  assert.equal(body.code, 1);
  const media = body.data;
  assert.ok(media.internal_id);
  assert.ok(media.file_key.startsWith(`${PUBLIC_URL}/files/`));
  assert.ok(media.upload_endpoint.startsWith(`${PUBLIC_URL}/`));
  assert.equal(
    media.succ_callback,
    `${PUBLIC_URL}/vnflow/api/v1/user/media/${media.internal_id}/upload/callback?success=1`,
  );
  assert.equal(
    media.fail_callback,
    `${PUBLIC_URL}/vnflow/api/v1/user/media/${media.internal_id}/upload/callback?success=0`,
  );
  assert.equal(
    media.cover_img_upload_endpoint,
    `${PUBLIC_URL}/vnflow/api/v1/user/media/${media.internal_id}/upload/cover_img`,
  );

  // Not reachable before the upload is confirmed.
  assert.equal((await app.inject({ method: 'GET', url: localPath(media.file_key) })).statusCode, 404);

  const upload = await app.inject({ method: 'POST', url: localPath(media.upload_endpoint), ...formUpload(media.form_data, vnt) });
  assert.equal(upload.statusCode, 204);

  const callback = await app.inject({
    method: 'POST',
    url: localPath(media.succ_callback),
    headers: AUTH,
    payload: { success: true },
  });
  assert.deepEqual(callback.json(), { code: 1, msg: 'success' });

  const download = await app.inject({ method: 'GET', url: localPath(media.file_key) });
  assert.equal(download.statusCode, 200);
  assert.deepEqual(download.rawPayload, vnt);
});

test('the app publishes a VNT in parts and the store joins them in part order', async (t) => {
  const app = await startServer(t);
  const vnt = Buffer.from('0123456789abcdefghij-tail');

  const created = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/media/new',
    headers: AUTH,
    payload: { file_md5: md5(vnt), media_type: MEDIA_TYPE_VNT, file_size: vnt.length, is_multipart: true, multipart_size: 10 },
  });
  const media = created.json().data;
  assert.equal(media.multipart_info.part_num, 3);
  assert.equal(media.multipart_callback, `${PUBLIC_URL}/vnflow/api/v1/user/media/${media.internal_id}/upload/callback`);
  const endpoints: Record<string, string> = media.multipart_info.multipart_upload_endpoints;
  assert.deepEqual(Object.keys(endpoints).sort(), ['1', '2', '3']);

  const etags: Array<{ part_index: number; etag: string }> = [];
  for (const part of [3, 1, 2]) {
    const chunk = vnt.subarray((part - 1) * 10, part * 10);
    const response = await app.inject({ method: 'PUT', url: localPath(endpoints[String(part)]), payload: chunk });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers.etag, `"${md5(chunk)}"`);
    etags.push({ part_index: part, etag: response.headers.etag as string });
  }

  const callback = await app.inject({
    method: 'POST',
    url: localPath(media.multipart_callback),
    headers: AUTH,
    payload: { success: true, etags },
  });
  assert.deepEqual(callback.json(), { code: 1, msg: 'success' });

  const download = await app.inject({ method: 'GET', url: localPath(media.file_key) });
  assert.deepEqual(download.rawPayload, vnt);
});

test('a multipart callback with a wrong or missing ETag is refused and can be retried', async (t) => {
  const app = await startServer(t);
  const vnt = Buffer.from('0123456789abcdefghij');
  const media = (
    await app.inject({
      method: 'POST',
      url: '/vnflow/api/v1/user/media/new',
      headers: AUTH,
      payload: { file_md5: md5(vnt), media_type: MEDIA_TYPE_VNT, file_size: vnt.length, is_multipart: true, multipart_size: 10 },
    })
  ).json().data;
  const endpoints: Record<string, string> = media.multipart_info.multipart_upload_endpoints;
  const first = await app.inject({ method: 'PUT', url: localPath(endpoints['1']), payload: vnt.subarray(0, 10) });
  const second = await app.inject({ method: 'PUT', url: localPath(endpoints['2']), payload: vnt.subarray(10) });

  const wrong = await app.inject({
    method: 'POST',
    url: localPath(media.multipart_callback),
    headers: AUTH,
    payload: { success: true, etags: [{ part_index: 1, etag: first.headers.etag }, { part_index: 2, etag: '"0000"' }] },
  });
  assert.deepEqual(wrong.json(), { code: -2, msg: 'param invalid' });
  const missing = await app.inject({
    method: 'POST',
    url: localPath(media.multipart_callback),
    headers: AUTH,
    payload: { success: true, etags: [{ part_index: 1, etag: first.headers.etag }] },
  });
  assert.equal(missing.json().code, -2);
  assert.equal((await app.inject({ method: 'GET', url: localPath(media.file_key) })).statusCode, 404);

  const right = await app.inject({
    method: 'POST',
    url: localPath(media.multipart_callback),
    headers: AUTH,
    payload: { success: true, etags: [{ part_index: 1, etag: first.headers.etag }, { part_index: 2, etag: second.headers.etag }] },
  });
  assert.equal(right.json().code, 1);
  assert.deepEqual((await app.inject({ method: 'GET', url: localPath(media.file_key) })).rawPayload, vnt);
});

test('a part larger than the agreed part size is refused', async (t) => {
  const app = await startServer(t);
  const media = (
    await app.inject({
      method: 'POST',
      url: '/vnflow/api/v1/user/media/new',
      headers: AUTH,
      payload: { file_md5: 'abc', media_type: MEDIA_TYPE_VNT, file_size: 20, is_multipart: true, multipart_size: 10 },
    })
  ).json().data;
  const response = await app.inject({
    method: 'PUT',
    url: localPath(media.multipart_info.multipart_upload_endpoints['1']),
    payload: Buffer.alloc(11),
  });
  assert.equal(response.statusCode, 413);
});

test('a file already uploaded with the same MD5 answers media has uploaded with its file_key', async (t) => {
  const app = await startServer(t);
  const vnt = Buffer.from('same bytes twice');
  const first = await uploadWithForm(app, vnt);

  const again = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/media/new',
    headers: AUTH,
    payload: { file_md5: md5(vnt), media_type: MEDIA_TYPE_VNT, file_size: vnt.length },
  });
  const body = again.json();
  assert.equal(body.code, 600000);
  assert.equal(body.msg, 'media has uploaded');
  assert.equal(body.data.file_key, first.file_key);
  assert.notEqual(body.data.internal_id, first.internal_id);
  assert.equal(body.data.upload_endpoint, undefined);
});

test('cover images are uploaded again even when the MD5 is known', async (t) => {
  const app = await startServer(t);
  const image = Buffer.from('cover image bytes');
  await uploadWithForm(app, image, 1);
  const again = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/media/new',
    headers: AUTH,
    payload: { file_md5: md5(image), media_type: 1, file_size: image.length },
  });
  assert.equal(again.json().code, 1);
  assert.ok(again.json().data.upload_endpoint);
});

test('a failed upload is never served and its upload URL stops working', async (t) => {
  const app = await startServer(t);
  const vnt = Buffer.from('upload that the app gives up on');
  const media = (
    await app.inject({
      method: 'POST',
      url: '/vnflow/api/v1/user/media/new',
      headers: AUTH,
      payload: { file_md5: md5(vnt), media_type: MEDIA_TYPE_VNT, file_size: vnt.length },
    })
  ).json().data;
  await app.inject({ method: 'POST', url: localPath(media.upload_endpoint), ...formUpload(media.form_data, vnt) });

  const failed = await app.inject({ method: 'POST', url: localPath(media.fail_callback), headers: AUTH, payload: { success: false } });
  assert.equal(failed.json().code, 1);
  assert.equal((await app.inject({ method: 'GET', url: localPath(media.file_key) })).statusCode, 404);
  const retry = await app.inject({ method: 'POST', url: localPath(media.upload_endpoint), ...formUpload(media.form_data, vnt) });
  assert.equal(retry.statusCode, 403);
  // A failed file is not offered for MD5 reuse.
  const again = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/media/new',
    headers: AUTH,
    payload: { file_md5: md5(vnt), media_type: MEDIA_TYPE_VNT, file_size: vnt.length },
  });
  assert.equal(again.json().code, 1);
});

test('upload URLs need their own token and stop working once the upload is confirmed', async (t) => {
  const app = await startServer(t);
  const vnt = Buffer.from('token checks');
  const media = (
    await app.inject({
      method: 'POST',
      url: '/vnflow/api/v1/user/media/new',
      headers: AUTH,
      payload: { file_md5: md5(vnt), media_type: MEDIA_TYPE_VNT, file_size: vnt.length },
    })
  ).json().data;
  const forged = await app.inject({ method: 'POST', url: localPath(media.upload_endpoint), ...formUpload({ token: 'guess' }, vnt) });
  assert.equal(forged.statusCode, 403);

  await app.inject({ method: 'POST', url: localPath(media.upload_endpoint), ...formUpload(media.form_data, vnt) });
  await app.inject({ method: 'POST', url: localPath(media.succ_callback), headers: AUTH, payload: { success: true } });
  const overwrite = await app.inject({
    method: 'POST',
    url: localPath(media.upload_endpoint),
    ...formUpload(media.form_data, Buffer.from('replaced')),
  });
  assert.equal(overwrite.statusCode, 403);
  assert.deepEqual((await app.inject({ method: 'GET', url: localPath(media.file_key) })).rawPayload, vnt);
});

test('confirming an upload that never arrived is refused', async (t) => {
  const app = await startServer(t);
  const media = (
    await app.inject({
      method: 'POST',
      url: '/vnflow/api/v1/user/media/new',
      headers: AUTH,
      payload: { file_md5: 'nothing', media_type: MEDIA_TYPE_VNT, file_size: 10 },
    })
  ).json().data;
  const callback = await app.inject({ method: 'POST', url: localPath(media.succ_callback), headers: AUTH, payload: { success: true } });
  assert.equal(callback.json().code, -2);
});

test('media endpoints need the Store key and report unknown media like VN', async (t) => {
  const app = await startServer(t);
  const anonymous = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/media/new',
    payload: { file_md5: 'abc', media_type: MEDIA_TYPE_VNT },
  });
  assert.equal(anonymous.statusCode, 401);

  const invalid = await app.inject({ method: 'POST', url: '/vnflow/api/v1/user/media/new', headers: AUTH, payload: { media_type: MEDIA_TYPE_VNT } });
  assert.equal(invalid.json().code, -2);

  const tooLarge = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/media/new',
    headers: AUTH,
    payload: { file_md5: 'abc', media_type: MEDIA_TYPE_VNT, file_size: 501 * 1024 * 1024 },
  });
  assert.equal(tooLarge.json().code, -2);

  const unknown = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/media/0123456789abcdef0123456789abcdef/upload/callback',
    headers: AUTH,
    payload: { success: true },
  });
  assert.deepEqual(unknown.json(), { code: 404, msg: 'material not found' });
});

test('the cover image endpoint stores the image and answers success', async (t) => {
  const app = await startServer(t);
  const media = await uploadWithForm(app, Buffer.from('video bytes'), 3);
  const cover = formUpload({}, Buffer.from('jpeg bytes'), 'cover.jpg');
  const response = await app.inject({
    method: 'POST',
    url: localPath(media.cover_img_upload_endpoint),
    headers: { ...AUTH, ...cover.headers },
    payload: cover.payload,
  });
  assert.deepEqual(response.json(), { code: 1, msg: 'success' });
});

test('a retried multipart callback waits for the first and both succeed', async (t) => {
  const app = await startServer(t);
  // Parts larger than the 1 MB JSON body limit must still stream through.
  const vnt = Buffer.alloc(5 * 1024 * 1024, 7);
  const partSize = 2 * 1024 * 1024;
  const media = (
    await app.inject({
      method: 'POST',
      url: '/vnflow/api/v1/user/media/new',
      headers: AUTH,
      payload: { file_md5: md5(vnt), media_type: MEDIA_TYPE_VNT, file_size: vnt.length, is_multipart: true, multipart_size: partSize },
    })
  ).json().data;
  const etags: Array<{ part_index: number; etag: string }> = [];
  for (const [part, url] of Object.entries(media.multipart_info.multipart_upload_endpoints as Record<string, string>)) {
    const index = Number(part);
    const response = await app.inject({ method: 'PUT', url: localPath(url), payload: vnt.subarray((index - 1) * partSize, index * partSize) });
    etags.push({ part_index: index, etag: response.headers.etag as string });
  }
  const callback = () =>
    app.inject({ method: 'POST', url: localPath(media.multipart_callback), headers: AUTH, payload: { success: true, etags } });
  const results = await Promise.all([callback(), callback()]);
  assert.deepEqual(results.map((response) => response.json().code), [1, 1]);
  assert.deepEqual((await app.inject({ method: 'GET', url: localPath(media.file_key) })).rawPayload, vnt);
});

test('a multipart callback is refused when a part has the wrong length', async (t) => {
  const app = await startServer(t);
  const media = (
    await app.inject({
      method: 'POST',
      url: '/vnflow/api/v1/user/media/new',
      headers: AUTH,
      payload: { file_md5: 'short-part', media_type: MEDIA_TYPE_VNT, file_size: 25, is_multipart: true, multipart_size: 10 },
    })
  ).json().data;
  const endpoints: Record<string, string> = media.multipart_info.multipart_upload_endpoints;
  // Part 2 is a middle part, so it must be exactly 10 bytes; 4 would leave a hole.
  const parts: Array<[number, Buffer]> = [
    [1, Buffer.alloc(10, 1)],
    [2, Buffer.alloc(4, 2)],
    [3, Buffer.alloc(5, 3)],
  ];
  const etags = [];
  for (const [part, data] of parts) {
    const response = await app.inject({ method: 'PUT', url: localPath(endpoints[String(part)]), payload: data });
    etags.push({ part_index: part, etag: response.headers.etag as string });
  }
  const callback = await app.inject({
    method: 'POST',
    url: localPath(media.multipart_callback),
    headers: AUTH,
    payload: { success: true, etags },
  });
  assert.equal(callback.json().code, -2);
  assert.equal((await app.inject({ method: 'GET', url: localPath(media.file_key) })).statusCode, 404);

  // Re-sending the part fixes it.
  const fixed = await app.inject({ method: 'PUT', url: localPath(endpoints['2']), payload: Buffer.alloc(10, 2) });
  etags[1] = { part_index: 2, etag: fixed.headers.etag as string };
  const retried = await app.inject({
    method: 'POST',
    url: localPath(media.multipart_callback),
    headers: AUTH,
    payload: { success: true, etags },
  });
  assert.equal(retried.json().code, 1);
  const download = await app.inject({ method: 'GET', url: localPath(media.file_key) });
  assert.deepEqual(download.rawPayload, Buffer.concat([Buffer.alloc(10, 1), Buffer.alloc(10, 2), Buffer.alloc(5, 3)]));
});

test('the last part may not be longer than what is left of the file', async (t) => {
  const app = await startServer(t);
  const media = (
    await app.inject({
      method: 'POST',
      url: '/vnflow/api/v1/user/media/new',
      headers: AUTH,
      payload: { file_md5: 'long-tail', media_type: MEDIA_TYPE_VNT, file_size: 15, is_multipart: true, multipart_size: 10 },
    })
  ).json().data;
  const response = await app.inject({
    method: 'PUT',
    url: localPath(media.multipart_info.multipart_upload_endpoints['2']),
    payload: Buffer.alloc(6),
  });
  assert.equal(response.statusCode, 413);
});

test('template background music is served as m4a audio', async (t) => {
  const app = await startServer(t);
  const music = await uploadWithForm(app, Buffer.from('m4a bytes'), 4);
  assert.match(music.file_key, /\.m4a$/);
  const response = await app.inject({ method: 'GET', url: localPath(music.file_key) });
  assert.equal(response.headers['content-type'], 'audio/mp4');
});
