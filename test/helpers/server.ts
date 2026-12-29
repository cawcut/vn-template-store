import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { TestContext } from 'node:test';

import { buildServer, type BuildServerOptions } from '../../src/server.js';

export const STORE_KEY = 'test-store-key-0123456789';
export const PUBLIC_URL = 'http://store.test:3000';
export const AUTH = { authorization: `Bearer ${STORE_KEY}` };
export const ADMIN_EMAIL = 'owner@example.com';
export const ADMIN_PASSWORD = 'initial-password-123';
export const CHANGED_ADMIN_PASSWORD = 'Changed-password-456!';
export const MEDIA_TYPE_VNT = 11;
export const MEDIA_TYPE_VIDEO = 3;
export const MEDIA_TYPE_COVER_IMG = 1;
export const MEDIA_TYPE_MP3 = 4;
export const MEDIA_TYPE_AI_ZIP = 10031;
export const MEDIA_TYPE_AI_ZIP_V2 = 10032;

export type StoreApp = Awaited<ReturnType<typeof buildServer>>;

export function md5(data: Buffer): string {
  return createHash('md5').update(data).digest('hex');
}

// The PUBLIC_URL of the server started last; tests in a file run one at a
// time, so URLs the store hands out can be mapped back to inject paths.
let currentPublicUrl = PUBLIC_URL;

export async function startServer(t: TestContext, env: Record<string, string> = {}, awsUpgrade?: BuildServerOptions['awsUpgrade']) {
  currentPublicUrl = env.PUBLIC_URL ?? PUBLIC_URL;
  const dataDir = mkdtempSync(path.join(tmpdir(), 'vn-template-store-'));
  const violations: string[] = [];
  const app = await buildServer({
    env: {
      DATA_DIR: dataDir,
      PUBLIC_URL,
      STORE_KEY,
      STORE_NAME: 'Arvin Templates',
      ADMIN_EMAIL,
      ADMIN_PASSWORD,
      AUTH_SECRET: 'test-auth-secret-that-is-long-enough-0123456789',
      AUTH_RATE_LIMIT: 'off',
      ...env,
    },
    logger: false,
    awsUpgrade,
    onUndocumentedResponse: (violation) => violations.push(violation),
  });
  t.after(async () => {
    await app.close();
    // Every response must match the OpenAPI document (src/openapi/routes.ts).
    assert.deepEqual(violations, [], 'responses that differ from the OpenAPI document');
    rmSync(dataDir, { recursive: true, force: true });
  });
  return app;
}

// The path (and query) of a URL the store handed out, for app.inject.
// A reverse proxy strips a PUBLIC_URL path prefix before the store sees the
// request, so the prefix goes too.
export function localPath(url: string): string {
  if (!url.startsWith(`${currentPublicUrl}/`)) throw new Error(`not a store URL: ${url}`);
  return url.slice(currentPublicUrl.length);
}

// A multipart/form-data body shaped like an S3 browser POST upload: the
// form fields first, then the file.
export function formUpload(fields: Record<string, string>, file: Buffer, filename = 'upload.bin') {
  const boundary = '----vnTemplateStoreBoundary';
  const parts: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
    ),
  );
  parts.push(file);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(parts),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}

// media/new, form upload and success callback, as the app does for one file.
export async function uploadWithForm(app: StoreApp, data: Buffer, mediaType = MEDIA_TYPE_VNT) {
  const media = (
    await app.inject({
      method: 'POST',
      url: '/vnflow/api/v1/user/media/new',
      headers: AUTH,
      payload: { file_md5: md5(data), media_type: mediaType, file_size: data.length },
    })
  ).json().data;
  await app.inject({ method: 'POST', url: localPath(media.upload_endpoint), ...formUpload(media.form_data, data) });
  await app.inject({ method: 'POST', url: localPath(media.succ_callback), headers: AUTH, payload: { success: true } });
  return media;
}

// Uploads a VNT (and optionally a cover and preview) and creates a template
// through the app API, returning the created template.
export async function publishTemplate(
  app: StoreApp,
  param: Record<string, unknown> = {},
  options: { cover?: boolean; preview?: boolean } = {},
) {
  const vnt = await uploadWithForm(app, Buffer.from(`vnt ${Math.random()}`), MEDIA_TYPE_VNT);
  const cover = options.cover ? await uploadWithForm(app, Buffer.from(`cover ${Math.random()}`), MEDIA_TYPE_COVER_IMG) : undefined;
  const preview = options.preview ? await uploadWithForm(app, Buffer.from(`preview ${Math.random()}`), MEDIA_TYPE_VIDEO) : undefined;
  const response = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/template',
    headers: AUTH,
    payload: {
      creation_type: 3,
      title: 'Template',
      vnt_url: vnt.file_key,
      ...(cover ? { background: cover.file_key } : {}),
      ...(preview ? { postvideourl: preview.file_key } : {}),
      ...param,
    },
  });
  const body = response.json();
  if (body.code !== 1) throw new Error(`publishTemplate failed: ${response.body}`);
  return body.data;
}

// Signs in through Better Auth and returns the Cookie header for the session.
export async function signIn(app: StoreApp, email = ADMIN_EMAIL, password = ADMIN_PASSWORD): Promise<string | undefined> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/email',
    headers: { origin: currentPublicUrl },
    payload: { email, password },
  });
  if (response.statusCode !== 200) return undefined;
  const cookies = response.cookies.map((cookie) => `${cookie.name}=${cookie.value}`);
  return cookies.join('; ');
}

// Signs in and clears the forced first password change, for tests about
// what an admin does afterwards.
export async function signInReady(app: StoreApp): Promise<string> {
  const cookie = await signIn(app);
  if (!cookie) throw new Error('admin sign-in failed');
  const changed = await app.inject({
    method: 'POST',
    url: '/api/admin/password',
    headers: { cookie, origin: currentPublicUrl },
    payload: { current_password: ADMIN_PASSWORD, new_password: CHANGED_ADMIN_PASSWORD },
  });
  if (changed.statusCode !== 200) throw new Error(`password change failed: ${changed.body}`);
  return (await signIn(app, ADMIN_EMAIL, CHANGED_ADMIN_PASSWORD))!;
}

// An admin client: signed in, initial password changed, same-origin headers.
export async function adminClient(app: StoreApp) {
  return (await adminSession(app)).admin;
}

// adminClient plus its headers, for requests the JSON client cannot make,
// such as raw upload parts.
export async function adminSession(app: StoreApp) {
  const cookie = await signInReady(app);
  const headers = { cookie, origin: currentPublicUrl };
  const admin = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({
      method,
      url,
      headers,
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
  return { admin, headers };
}
