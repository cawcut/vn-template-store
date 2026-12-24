import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildServer } from '../src/server.js';
import { ADMIN_EMAIL, ADMIN_PASSWORD, PUBLIC_URL, signIn, startServer } from './helpers/server.js';

test('market Admin uses its own cookie and admits requests only through the Admin gateway', async (t) => {
  const origin = 'https://template.example.test';
  const token = 'a'.repeat(48);
  const gateway = { origin, 'x-vn-admin-origin': token };
  const jp = await startServer(t, { ADMIN_PUBLIC_URL: origin + '/jp', ADMIN_ORIGIN_TOKEN: token });
  const kr = await startServer(t, { ADMIN_PUBLIC_URL: origin + '/kr', ADMIN_ORIGIN_TOKEN: 'b'.repeat(48) });
  const payload = { email: ADMIN_EMAIL, password: ADMIN_PASSWORD, rememberMe: true };
  const direct = await jp.inject({ method: 'POST', url: '/jp/api/auth/sign-in/email', headers: { origin }, payload });
  assert.equal(direct.statusCode, 403);
  assert.equal((await jp.inject({ method: 'GET', url: '/api/admin/me', headers: gateway })).statusCode, 404);
  assert.equal((await jp.inject({ method: 'GET', url: '/kr/api/admin/me', headers: gateway })).statusCode, 404);
  const badOrigin = await jp.inject({
    method: 'POST', url: '/jp/api/auth/sign-in/email', headers: { ...gateway, origin: PUBLIC_URL }, payload,
  });
  assert.equal(badOrigin.json().code, 'INVALID_ORIGIN');
  const signedIn = await jp.inject({ method: 'POST', url: '/jp/api/auth/sign-in/email', headers: gateway, payload });
  assert.equal(signedIn.statusCode, 200, signedIn.body);
  const session = signedIn.cookies.find((cookie) => cookie.name === '__Secure-vn-jp.session_token');
  assert.ok(session);
  assert.equal(session.path, '/jp');
  assert.equal(session.domain, undefined);
  assert.ok(session.secure && session.httpOnly);
  const cookie = `${session.name}=${session.value}`;
  assert.equal((await jp.inject({ method: 'GET', url: '/jp/api/admin/me', headers: { ...gateway, cookie } })).statusCode, 200);
  const crossMarket = await kr.inject({
    method: 'GET', url: '/kr/api/admin/me', headers: { ...gateway, cookie, 'x-vn-admin-origin': 'b'.repeat(48) },
  });
  assert.equal(crossMarket.statusCode, 401);
  const loggedOut = await jp.inject({
    method: 'POST', url: '/jp/api/auth/sign-out', headers: { ...gateway, cookie }, payload: {},
  });
  assert.equal(loggedOut.statusCode, 200);
  assert.ok(loggedOut.cookies.some((item) => item.name === session.name && item.path === '/jp' && item.maxAge === 0));
});

test('root Admin protects its routes and keeps sessions on the unprefixed API', async (t) => {
  const origin = 'https://template.example.test';
  const token = 'a'.repeat(48);
  const gateway = { origin, 'x-vn-admin-origin': token };
  const app = await startServer(t, { ADMIN_PUBLIC_URL: `${origin}/`, ADMIN_ORIGIN_TOKEN: token });
  const payload = { email: ADMIN_EMAIL, password: ADMIN_PASSWORD, rememberMe: true };
  const url = '/api/auth/sign-in/email';

  assert.equal((await app.inject({ method: 'POST', url, headers: { origin }, payload })).statusCode, 403);
  assert.equal((await app.inject({ method: 'GET', url: '/api/admin/me' })).statusCode, 403);
  const badOrigin = await app.inject({
    method: 'POST', url, headers: { ...gateway, origin: PUBLIC_URL }, payload,
  });
  assert.equal(badOrigin.json().code, 'INVALID_ORIGIN');

  const signedIn = await app.inject({ method: 'POST', url, headers: gateway, payload });
  assert.equal(signedIn.statusCode, 200, signedIn.body);
  const session = signedIn.cookies.find((item) => item.name === '__Secure-vn-demo.session_token');
  assert.ok(session);
  assert.equal(session.path, '/api');
  assert.equal(session.domain, undefined);
  assert.ok(session.secure && session.httpOnly);

  const headers = { ...gateway, cookie: `${session.name}=${session.value}` };
  assert.equal((await app.inject({ method: 'GET', url: '/api/admin/me', headers })).statusCode, 200);
  assert.equal((await app.inject({ method: 'GET', url: '/jp/api/admin/me', headers })).statusCode, 404);
  const loggedOut = await app.inject({ method: 'POST', url: '/api/auth/sign-out', headers, payload: {} });
  assert.equal(loggedOut.statusCode, 200);
  assert.ok(loggedOut.cookies.some((item) => item.name === session.name && item.path === '/api' && item.maxAge === 0));
  assert.equal((await app.inject({ method: 'GET', url: '/api/admin/me', headers })).statusCode, 401);
});

test('the seeded admin signs in and must change the initial password first', async (t) => {
  const app = await startServer(t);
  const cookie = await signIn(app);
  assert.ok(cookie, 'sign-in should set a session cookie');

  const me = await app.inject({ method: 'GET', url: '/api/admin/me', headers: { cookie } });
  assert.equal(me.statusCode, 200);
  assert.deepEqual(me.json(), { email: ADMIN_EMAIL, must_change_password: true });

  const blocked = await app.inject({ method: 'GET', url: '/api/admin/settings', headers: { cookie } });
  assert.equal(blocked.statusCode, 403);
  assert.equal(blocked.json().error, 'password_change_required');

  const changed = await app.inject({
    method: 'POST',
    url: '/api/admin/password',
    headers: { cookie, origin: PUBLIC_URL },
    payload: { current_password: ADMIN_PASSWORD, new_password: 'A-new-password-789!' },
  });
  assert.equal(changed.statusCode, 200);

  assert.equal(await signIn(app), undefined, 'the initial password no longer works');
  const fresh = await signIn(app, ADMIN_EMAIL, 'A-new-password-789!');
  assert.ok(fresh);
  const after = await app.inject({ method: 'GET', url: '/api/admin/me', headers: { cookie: fresh } });
  assert.equal(after.json().must_change_password, false);
  const allowed = await app.inject({ method: 'GET', url: '/api/admin/settings', headers: { cookie: fresh } });
  assert.equal(allowed.statusCode, 200);
});

test('a password change enforces the current password and password complexity', async (t) => {
  const app = await startServer(t);
  const cookie = (await signIn(app))!;
  const wrong = await app.inject({
    method: 'POST',
    url: '/api/admin/password',
    headers: { cookie, origin: PUBLIC_URL },
    payload: { current_password: 'not-it', new_password: 'A-new-password-789!' },
  });
  assert.equal(wrong.statusCode, 400);
  const short = await app.inject({
    method: 'POST',
    url: '/api/admin/password',
    headers: { cookie, origin: PUBLIC_URL },
    payload: { current_password: ADMIN_PASSWORD, new_password: 'short' },
  });
  assert.equal(short.statusCode, 400);
  for (const [password, message] of [
    ['lowercase123!', 'Include at least one uppercase letter.'],
    ['UPPERCASE123!', 'Include at least one lowercase letter.'],
    ['MixedCase!!!', 'Include at least one number.'],
    ['MixedCase123', 'Include at least one symbol.'],
    ['MixedCase123 ', 'Include at least one symbol.'],
  ]) {
    const invalid = await app.inject({
      method: 'POST', url: '/api/admin/password',
      headers: { cookie, origin: PUBLIC_URL },
      payload: { current_password: ADMIN_PASSWORD, new_password: password },
    });
    assert.equal(invalid.statusCode, 400);
    assert.equal(invalid.json().error, 'weak_password');
    assert.equal(invalid.json().message, message);
  }

  const same = await app.inject({
    method: 'POST',
    url: '/api/admin/password',
    headers: { cookie, origin: PUBLIC_URL },
    payload: { current_password: ADMIN_PASSWORD, new_password: ADMIN_PASSWORD },
  });
  assert.equal(same.statusCode, 400);
});

test('the authentication password endpoint enforces the same complexity policy', async (t) => {
  const app = await startServer(t);
  const cookie = (await signIn(app))!;
  const response = await app.inject({
    method: 'POST', url: '/api/auth/change-password',
    headers: { cookie, origin: PUBLIC_URL },
    payload: { currentPassword: ADMIN_PASSWORD, newPassword: 'lowercase123!' },
  });
  assert.equal(response.statusCode, 400);
  assert.equal(response.json().code, 'WEAK_PASSWORD');
  assert.ok(await signIn(app), 'a rejected password change preserves the original password');
});

test('admin endpoints need a session', async (t) => {
  const app = await startServer(t);
  for (const url of ['/api/admin/me', '/api/admin/settings', '/api/admin/templates']) {
    const response = await app.inject({ method: 'GET', url });
    assert.equal(response.statusCode, 401, url);
  }
  const forged = await app.inject({ method: 'GET', url: '/api/admin/me', headers: { cookie: 'better-auth.session_token=forged' } });
  assert.equal(forged.statusCode, 401);
});

test('nobody can sign up', async (t) => {
  const app = await startServer(t);
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    headers: { origin: PUBLIC_URL },
    payload: { email: 'intruder@example.com', password: 'intruder-password', name: 'Intruder' },
  });
  assert.notEqual(response.statusCode, 200);
  assert.equal(await signIn(app, 'intruder@example.com', 'intruder-password'), undefined);
});

test('a changed password survives a restart with the old ADMIN_PASSWORD still set', async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'vn-template-store-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const env = {
    DATA_DIR: dataDir,
    PUBLIC_URL,
    ADMIN_EMAIL,
    ADMIN_PASSWORD,
    AUTH_SECRET: 'test-auth-secret-that-is-long-enough-0123456789',
    AUTH_RATE_LIMIT: 'off',
  };
  const first = await buildServer({ env, logger: false });
  const cookie = (await signIn(first))!;
  await first.inject({
    method: 'POST',
    url: '/api/admin/password',
    headers: { cookie, origin: PUBLIC_URL },
    payload: { current_password: ADMIN_PASSWORD, new_password: 'A-new-password-789!' },
  });
  await first.close();

  const second = await buildServer({ env, logger: false });
  t.after(() => second.close());
  assert.equal(await signIn(second), undefined);
  assert.ok(await signIn(second, ADMIN_EMAIL, 'A-new-password-789!'));
});

test('admin changes from another origin are refused', async (t) => {
  const app = await startServer(t);
  const cookie = (await signIn(app))!;
  for (const headers of [{ cookie }, { cookie, origin: 'http://evil.test' }, { cookie, referer: 'http://evil.test/page' }]) {
    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/password',
      headers,
      payload: { current_password: ADMIN_PASSWORD, new_password: 'A-new-password-789!' },
    });
    assert.equal(response.statusCode, 403, JSON.stringify(headers));
    assert.equal(response.json().error, 'invalid_origin');
  }
  assert.ok(await signIn(app), 'the password is unchanged');
});

test('a changed ADMIN_EMAIL does not create a second admin', async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'vn-template-store-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const env = {
    DATA_DIR: dataDir,
    PUBLIC_URL,
    ADMIN_EMAIL,
    ADMIN_PASSWORD,
    AUTH_SECRET: 'test-auth-secret-that-is-long-enough-0123456789',
    AUTH_RATE_LIMIT: 'off',
  };
  await (await buildServer({ env, logger: false })).close();
  const second = await buildServer({ env: { ...env, ADMIN_EMAIL: 'other@example.com' }, logger: false });
  t.after(() => second.close());
  assert.equal(await signIn(second, 'other@example.com', ADMIN_PASSWORD), undefined);
  assert.ok(await signIn(second));
});

test('sign-in is rate limited per client and a forged X-Forwarded-For does not reset it', async (t) => {
  const app = await startServer(t, { AUTH_RATE_LIMIT: 'on' });
  const statuses: number[] = [];
  for (let attempt = 0; attempt < 6; attempt++) {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers: { origin: PUBLIC_URL, 'x-forwarded-for': `203.0.113.${attempt}` },
      payload: { email: ADMIN_EMAIL, password: 'wrong-password' },
    });
    statuses.push(response.statusCode);
  }
  assert.ok(statuses.includes(429), `expected a 429 in ${statuses.join(',')}`);
});

test('remember me controls whether the session cookie persists', async (t) => {
  const app = await startServer(t);
  for (const rememberMe of [false, true]) {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers: { origin: PUBLIC_URL },
      payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD, rememberMe },
    });
    assert.equal(response.statusCode, 200, response.body);
    const headers = response.headers['set-cookie'];
    const cookies = Array.isArray(headers) ? headers : [String(headers)];
    const session = cookies.find(cookie => cookie.startsWith('better-auth.session_token='));
    assert.ok(session);
    assert.equal(/;\s*Max-Age=\d+/i.test(session), rememberMe);
    assert.match(session, /;\s*HttpOnly/i);
  }
});
