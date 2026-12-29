import assert from 'node:assert/strict';
import test from 'node:test';

import { CHANGED_ADMIN_PASSWORD, PUBLIC_URL, adminClient, startServer, type StoreApp } from './helpers/server.js';

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

async function createToken(admin: Awaited<ReturnType<typeof adminClient>>, name = 'Claude Code') {
  const response = await admin('POST', '/api/admin/api-tokens', { name });
  assert.equal(response.statusCode, 201, response.body);
  return response.json() as { id: number; name: string; token: string; token_prefix: string; created_at: string; last_used_at: null };
}

function withToken(app: StoreApp, token: string) {
  return (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({ method, url, headers: bearer(token), ...(payload === undefined ? {} : { payload: payload as object }) });
}

test('the admin creates an API token and a script uses it on the admin API', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);

  const created = await createToken(admin, ' Claude Code ');
  assert.equal(created.name, 'Claude Code');
  assert.match(created.token, /^vnts_[A-Za-z0-9_-]{43}$/);
  assert.equal(created.token_prefix, created.token.slice(0, 9));
  assert.equal(created.last_used_at, null);

  const list = (await admin('GET', '/api/admin/api-tokens')).json();
  assert.deepEqual(
    list.items.map((item: Record<string, unknown>) => Object.keys(item).sort()),
    [['created_at', 'id', 'last_used_at', 'name', 'token_prefix']],
  );
  assert.deepEqual(list.usage, {
    api_base_url: `${PUBLIC_URL}/api/admin`,
    mcp_url: `${PUBLIC_URL}/mcp`,
    openapi_url: `${PUBLIC_URL}/openapi.json`,
  });

  // No cookie and no Origin header: the token alone is enough, for reads and writes.
  const api = withToken(app, created.token);
  assert.equal((await api('GET', '/api/admin/templates')).statusCode, 200);
  const category = await api('POST', '/api/admin/categories', { name: 'Travel' });
  assert.equal(category.statusCode, 201, category.body);
  // Also without the Bearer scheme, the way the VN app sends its Store key.
  const bare = await app.inject({ method: 'GET', url: '/api/admin/templates', headers: { authorization: created.token } });
  assert.equal(bare.statusCode, 200);

  const used = (await admin('GET', '/api/admin/api-tokens')).json();
  assert.ok(used.items[0].last_used_at);
});

test('a token cannot touch the account, the Store key or other tokens', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const { id, token } = await createToken(admin);
  const api = withToken(app, token);

  for (const [method, url, payload] of [
    ['GET', '/api/admin/me'],
    ['POST', '/api/admin/password', { current_password: CHANGED_ADMIN_PASSWORD, new_password: 'Another-password-789!' }],
    ['POST', '/api/admin/store-key'],
    ['GET', '/api/admin/api-tokens'],
    ['POST', '/api/admin/api-tokens', { name: 'Second' }],
    ['DELETE', `/api/admin/api-tokens/${id}`],
  ] as const) {
    const response = await api(method, url, payload);
    assert.equal(response.statusCode, 403, `${method} ${url}`);
    assert.equal(response.json().error, 'session_required');
  }
  assert.equal((await admin('GET', '/api/admin/api-tokens')).json().items.length, 1);
});

test('a revoked or unknown token is refused, and never falls back to the session', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const { id, token } = await createToken(admin);

  assert.equal((await admin('DELETE', `/api/admin/api-tokens/${id}`)).statusCode, 204);
  assert.equal((await admin('DELETE', `/api/admin/api-tokens/${id}`)).statusCode, 404);
  assert.deepEqual((await admin('GET', '/api/admin/api-tokens')).json().items, []);

  for (const value of [token, 'vnts_not-a-real-token', 'some-other-secret']) {
    const response = await app.inject({ method: 'GET', url: '/api/admin/templates', headers: bearer(value) });
    assert.equal(response.statusCode, 401, value);
    assert.equal(response.json().error, 'invalid_token');
  }
});

test('token requests are rate limited per client, signed-in admin requests are not', async (t) => {
  const app = await startServer(t, { API_RATE_LIMIT: '3' });
  const admin = await adminClient(app);
  const { token } = await createToken(admin);
  const api = withToken(app, token);

  for (let i = 0; i < 3; i++) assert.equal((await api('GET', '/api/admin/templates')).statusCode, 200);
  const limited = await api('GET', '/api/admin/templates');
  assert.equal(limited.statusCode, 429);
  assert.equal(limited.json().error, 'rate_limited');
  assert.match(limited.json().message, /At most 3 API requests a minute/);
  assert.ok(Number(limited.headers['retry-after']) > 0);
  // Guessing tokens counts too.
  const guess = await app.inject({ method: 'GET', url: '/api/admin/templates', headers: bearer('vnts_guess') });
  assert.equal(guess.statusCode, 429);

  for (let i = 0; i < 5; i++) assert.equal((await admin('GET', '/api/admin/templates')).statusCode, 200);
});

test('token names are 1 to 64 characters, unique among live tokens, and at most 20 tokens live', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);

  for (const name of ['', '   ', 'x'.repeat(65), 42]) {
    const response = await admin('POST', '/api/admin/api-tokens', { name });
    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error, 'invalid_token_name');
  }
  assert.equal((await createToken(admin, 'x'.repeat(64))).name.length, 64);

  const laptop = await createToken(admin, 'Laptop');
  const duplicate = await admin('POST', '/api/admin/api-tokens', { name: 'LAPTOP' });
  assert.equal(duplicate.statusCode, 400);
  assert.equal(duplicate.json().error, 'duplicate_token_name');
  // A revoked token's name is free again.
  await admin('DELETE', `/api/admin/api-tokens/${laptop.id}`);
  await createToken(admin, 'laptop');

  for (let i = 3; i <= 20; i++) await createToken(admin, `Token ${i}`);
  const full = await admin('POST', '/api/admin/api-tokens', { name: 'One more' });
  assert.equal(full.statusCode, 400);
  assert.equal(full.json().error, 'too_many_tokens');
});
