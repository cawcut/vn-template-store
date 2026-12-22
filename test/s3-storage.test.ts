import { ListMultipartUploadsCommand, S3Client } from '@aws-sdk/client-s3';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test, { type TestContext } from 'node:test';

import {
  AUTH,
  MEDIA_TYPE_VNT,
  PUBLIC_URL,
  adminSession,
  formUpload,
  localPath,
  md5,
  startServer,
  type StoreApp,
} from './helpers/server.js';

// Runs against a real bucket when S3_TEST_BUCKET is set: a MinIO container
// (also set S3_TEST_ENDPOINT, S3_TEST_ACCESS_KEY_ID, S3_TEST_SECRET_ACCESS_KEY)
// or AWS (S3_TEST_REGION, and keys unless the instance role has access).
// Skipped otherwise.
const bucket = process.env.S3_TEST_BUCKET;
const skip = bucket ? false : 'S3_TEST_BUCKET is not set';

const MiB = 1024 * 1024;

function s3Env(extra: Record<string, string> = {}): Record<string, string> {
  const env: Record<string, string> = { S3_BUCKET: bucket ?? '' };
  for (const name of ['ENDPOINT', 'REGION', 'ACCESS_KEY_ID', 'SECRET_ACCESS_KEY']) {
    const value = process.env[`S3_TEST_${name}`];
    if (value) env[`S3_${name}`] = value;
  }
  return { ...env, ...extra };
}

function testClient(): S3Client {
  const endpoint = process.env.S3_TEST_ENDPOINT;
  const accessKeyId = process.env.S3_TEST_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_TEST_SECRET_ACCESS_KEY;
  return new S3Client({
    region: process.env.S3_TEST_REGION ?? 'us-east-1',
    endpoint,
    forcePathStyle: endpoint !== undefined,
    credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
  });
}

async function newMultipart(app: StoreApp, data: Buffer, partSize: number) {
  const response = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/media/new',
    headers: AUTH,
    payload: { file_md5: md5(data), media_type: MEDIA_TYPE_VNT, file_size: data.length, is_multipart: true, multipart_size: partSize },
  });
  return response.json();
}

function partsOf(data: Buffer, partSize: number): Buffer[] {
  const parts: Buffer[] = [];
  for (let offset = 0; offset < data.length; offset += partSize) parts.push(data.subarray(offset, offset + partSize));
  return parts;
}

// GET /files/<name> through the store, following a redirect to S3.
async function download(app: StoreApp, fileKey: string, headers: Record<string, string> = {}) {
  const viaStore = await app.inject({ method: 'GET', url: localPath(fileKey), headers });
  if (viaStore.statusCode !== 302) return { status: viaStore.statusCode, body: viaStore.rawPayload, headers: viaStore.headers };
  const location = viaStore.headers.location as string;
  const fetched = await fetch(location, { headers });
  return { status: fetched.status, body: Buffer.from(await fetched.arrayBuffer()), headers: Object.fromEntries(fetched.headers), location };
}

async function startS3Server(t: TestContext, extra: Record<string, string> = {}) {
  return startServer(t, s3Env(extra));
}

test('the app uploads parts straight to S3 and the store joins them', { skip }, async (t) => {
  const app = await startS3Server(t);
  const data = randomBytes(5 * MiB + 1234);
  const media = await newMultipart(app, data, 5 * MiB);
  assert.equal(media.code, 1, JSON.stringify(media));
  const info = media.data.multipart_info;
  assert.equal(info.part_num, 2);
  // An hour, as in VN.
  assert.ok(info.expire - Date.now() / 1000 <= 3600 && info.expire - Date.now() / 1000 > 3000);
  assert.ok(media.data.file_key.startsWith(`${PUBLIC_URL}/files/`));

  const etags = [];
  for (const [index, part] of partsOf(data, 5 * MiB).entries()) {
    const url = info.multipart_upload_endpoints[String(index + 1)] as string;
    assert.ok(!url.startsWith(PUBLIC_URL), 'parts go to S3, not the store');
    const put = await fetch(url, { method: 'PUT', body: new Uint8Array(part) });
    assert.equal(put.status, 200, await put.text());
    etags.push({ part_index: index + 1, etag: put.headers.get('etag') });
  }

  // Not served before the callback.
  assert.equal((await app.inject({ method: 'GET', url: localPath(media.data.file_key) })).statusCode, 404);

  const wrong = await app.inject({
    method: 'POST',
    url: localPath(media.data.multipart_callback),
    headers: AUTH,
    payload: { success: true, etags: [etags[0], { part_index: 2, etag: '"0123"' }] },
  });
  assert.equal(wrong.json().code, -2);

  const callback = await app.inject({ method: 'POST', url: localPath(media.data.multipart_callback), headers: AUTH, payload: { success: true, etags } });
  assert.equal(callback.json().code, 1, callback.body);

  const whole = await download(app, media.data.file_key);
  assert.equal(whole.status, 200);
  assert.ok(whole.location, 'a private bucket is served by a presigned redirect');
  assert.equal(md5(whole.body), md5(data));

  const ranged = await download(app, media.data.file_key, { range: 'bytes=10-19' });
  assert.equal(ranged.status, 206);
  assert.deepEqual(ranged.body, data.subarray(10, 20));
});

test('parts smaller than 5 MiB are refused before anything is uploaded', { skip }, async (t) => {
  const app = await startS3Server(t);
  const media = await newMultipart(app, randomBytes(3 * MiB), MiB);
  assert.equal(media.code, -2);
  assert.match(media.msg, /5 MiB/);
  // A file that fits in one part may be smaller.
  const single = await newMultipart(app, randomBytes(1000), MiB);
  assert.equal(single.code, 1);
});

test('a form upload goes through the store and is copied into place on success', { skip }, async (t) => {
  const app = await startS3Server(t);
  const data = randomBytes(2000);
  const media = (
    await app.inject({
      method: 'POST',
      url: '/vnflow/api/v1/user/media/new',
      headers: AUTH,
      payload: { file_md5: md5(data), media_type: 1, file_size: data.length },
    })
  ).json().data;
  assert.ok(media.upload_endpoint.startsWith(PUBLIC_URL));
  const posted = await app.inject({ method: 'POST', url: localPath(media.upload_endpoint), ...formUpload(media.form_data, data) });
  assert.equal(posted.statusCode, 204);
  assert.equal((await app.inject({ method: 'GET', url: localPath(media.file_key) })).statusCode, 404);
  const done = await app.inject({ method: 'POST', url: localPath(media.succ_callback), headers: AUTH, payload: { success: true } });
  assert.equal(done.json().code, 1);
  const file = await download(app, media.file_key);
  assert.equal(file.status, 200);
  assert.equal(file.headers['content-type'], 'image/jpeg');
  assert.equal(md5(file.body), md5(data));
});

test('with S3_PROXY parts and downloads go through the store', { skip }, async (t) => {
  const app = await startS3Server(t, { S3_PROXY: 'true' });
  const data = randomBytes(5 * MiB + 10);
  const media = (await newMultipart(app, data, 5 * MiB)).data;
  const etags = [];
  for (const [index, part] of partsOf(data, 5 * MiB).entries()) {
    const url = media.multipart_info.multipart_upload_endpoints[String(index + 1)] as string;
    assert.ok(url.startsWith(`${PUBLIC_URL}/upload/part/`));
    const put = await app.inject({ method: 'PUT', url: localPath(url), payload: part });
    assert.equal(put.statusCode, 200, put.body);
    etags.push({ part_index: index + 1, etag: put.headers.etag });
  }
  const callback = await app.inject({ method: 'POST', url: localPath(media.multipart_callback), headers: AUTH, payload: { success: true, etags } });
  assert.equal(callback.json().code, 1, callback.body);

  const whole = await app.inject({ method: 'GET', url: localPath(media.file_key) });
  assert.equal(whole.statusCode, 200);
  assert.equal(md5(whole.rawPayload), md5(data));
  const ranged = await app.inject({ method: 'GET', url: localPath(media.file_key), headers: { range: 'bytes=5-9' } });
  assert.equal(ranged.statusCode, 206);
  assert.deepEqual(ranged.rawPayload, data.subarray(5, 10));
  assert.match(String(ranged.headers['content-range']), /^bytes 5-9\//);
});

test('with S3_PUBLIC_BASE_URL file URLs point at the CDN and /files redirects there', { skip }, async (t) => {
  const app = await startS3Server(t, { S3_PUBLIC_BASE_URL: 'https://cdn.example.com/' });
  const data = randomBytes(1000);
  const media = (
    await app.inject({
      method: 'POST',
      url: '/vnflow/api/v1/user/media/new',
      headers: AUTH,
      payload: { file_md5: md5(data), media_type: MEDIA_TYPE_VNT, file_size: data.length },
    })
  ).json().data;
  assert.match(media.file_key, /^https:\/\/cdn\.example\.com\/[^/]+\.vnt$/);
  const name = media.file_key.split('/').pop();
  await app.inject({ method: 'POST', url: localPath(media.upload_endpoint), ...formUpload(media.form_data, data) });
  await app.inject({ method: 'POST', url: localPath(media.succ_callback), headers: AUTH, payload: { success: true } });

  // The app sends the CDN file_key back when it creates the template.
  const created = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/template',
    headers: AUTH,
    payload: { creation_type: 3, title: 'CDN', vnt_url: media.file_key },
  });
  assert.equal(created.json().code, 1, created.body);
  assert.equal(created.json().data.vnt_url, media.file_key);

  const old = await app.inject({ method: 'GET', url: `/files/${name}` });
  assert.equal(old.statusCode, 302);
  assert.equal(old.headers.location, `https://cdn.example.com/${name}`);
});

test('admin uploads stream their parts on to S3', { skip }, async (t) => {
  const app = await startS3Server(t);
  const { headers } = await adminSession(app);
  const data = randomBytes(5 * MiB + 77);
  const created = await app.inject({
    method: 'POST',
    url: '/api/admin/uploads',
    headers,
    payload: { kind: 'vnt', file_size: data.length, file_name: 'a.vnt' },
  });
  assert.equal(created.statusCode, 201, created.body);
  const { upload_id: uploadId, part_size: partSize } = created.json();
  for (const [index, part] of partsOf(data, partSize).entries()) {
    const put = await app.inject({ method: 'PUT', url: `/api/admin/uploads/${uploadId}/parts/${index + 1}`, headers, payload: part });
    assert.equal(put.statusCode, 204, put.body);
  }
  const done = await app.inject({ method: 'POST', url: `/api/admin/uploads/${uploadId}/complete`, headers });
  assert.equal(done.statusCode, 200, done.body);
  const whole = await download(app, `${PUBLIC_URL}/files/${uploadId}.vnt`);
  assert.equal(md5(whole.body), md5(data));
});

test('a failed upload is aborted in S3', { skip }, async (t) => {
  const app = await startS3Server(t);
  const data = randomBytes(5 * MiB + 1);
  const media = (await newMultipart(app, data, 5 * MiB)).data;
  const uploadId = () =>
    testClient()
      .send(new ListMultipartUploadsCommand({ Bucket: bucket }))
      .then((listed) => (listed.Uploads ?? []).some((upload) => upload.Key === media.file_key.split('/').pop()));
  assert.equal(await uploadId(), true);
  const failed = await app.inject({ method: 'POST', url: localPath(media.multipart_callback), headers: AUTH, payload: { success: false } });
  assert.equal(failed.json().code, 1);
  assert.equal(await uploadId(), false);
});

test('the store refuses to start when the bucket is unreachable', { skip }, async (t) => {
  await assert.rejects(startS3Server(t, { S3_BUCKET: `missing-${randomBytes(6).toString('hex')}` }), /S3 storage check failed at HeadBucket/);
});
