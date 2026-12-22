import assert from 'node:assert/strict';
import test from 'node:test';

import Fastify from 'fastify';

import { checkResponsesAgainstDocs } from '../src/openapi/check.js';
import { buildOpenApiDocument } from '../src/openapi/document.js';

import { PUBLIC_URL, adminClient, startServer } from './helpers/server.js';

test('anyone can read the OpenAPI document of the admin and public APIs', async (t) => {
  const app = await startServer(t);
  const response = await app.inject({ method: 'GET', url: '/openapi.json' });
  assert.equal(response.statusCode, 200);
  const document = response.json();
  assert.equal(document.openapi, '3.1.0');
  assert.deepEqual(document.servers, [{ url: PUBLIC_URL }]);

  const edit = document.paths['/api/admin/templates/{id}'].patch;
  assert.deepEqual(edit.security, [{ bearerAuth: [] }, { sessionCookie: [] }]);
  assert.deepEqual(edit.requestBody.content['application/json'].schema, { $ref: '#/components/schemas/TemplateChanges' });
  assert.deepEqual(edit.responses['200'].content['application/json'].schema, { $ref: '#/components/schemas/AdminTemplate' });
  assert.match(edit.responses['404'].description, /not_found/);
  assert.deepEqual(document.paths['/api/admin/store-key'].post.security, [{ sessionCookie: [] }]);
  assert.deepEqual(document.paths['/api/public/templates'].get.security, []);
  assert.equal(document.components.schemas.AdminTemplate.additionalProperties, false);
  // The rate limiter's 429 adds statusCode, so error bodies may carry more keys.
  assert.notEqual(document.components.schemas.Error.additionalProperties, false);
  // Better Auth names the session cookie by the store's scheme.
  const cookie = (publicUrl: string) =>
    buildOpenApiDocument({ publicUrl, version: '1' }).components.securitySchemes.sessionCookie.name;
  assert.equal(cookie('http://192.168.1.10:3000'), 'better-auth.session_token');
  assert.equal(cookie('https://store.example.com'), '__Secure-better-auth.session_token');

  // The App's protocol and internal routes stay out of it.
  for (const path of Object.keys(document.paths)) assert.match(path, /^\/api\/(admin|public)\//);
});

test('every admin and public route is documented, and every documented route exists', async (t) => {
  const app = await startServer(t);
  const document = (await app.inject({ method: 'GET', url: '/openapi.json' })).json();
  const documented = new Set<string>();
  for (const [path, operations] of Object.entries(document.paths as Record<string, object>)) {
    for (const method of Object.keys(operations)) documented.add(`${method.toUpperCase()} ${path.replace(/\{(\w+)\}/g, ':$1')}`);
  }
  const served = new Set(
    app.registeredRoutes
      .filter((route) => /^\/api\/(admin|public)\//.test(route.url) && route.method !== 'HEAD')
      .map((route) => `${route.method} ${route.url}`),
  );
  assert.deepEqual([...served].filter((route) => !documented.has(route)), [], 'served but not documented');
  assert.deepEqual([...documented].filter((route) => !served.has(route)), [], 'documented but not served');
});

test('the response check reports responses the document does not describe', async () => {
  const violations: string[] = [];
  const app = Fastify({ logger: false });
  checkResponsesAgainstDocs(app, (violation) => violations.push(violation));
  // Documented paths, answered wrongly on purpose.
  app.get('/api/public/store', async () => ({ nope: true }));
  app.get('/api/public/templates/:id', async (_request, reply) => reply.code(418).send({ error: 'teapot', message: 'x' }));
  app.get('/api/public/categories', async (_request, reply) => reply.type('application/json').send('not json'));

  await app.inject({ method: 'GET', url: '/api/public/store' });
  await app.inject({ method: 'GET', url: '/api/public/templates/1' });
  await app.inject({ method: 'GET', url: '/api/public/categories' });
  assert.equal(violations.length, 4, violations.join('\n'));
  assert.match(violations[0], /GET \/api\/public\/store -> 200: response does not match its schema/);
  assert.match(violations[1], /GET \/api\/public\/templates\/:id -> 418: status not documented/);
  assert.match(violations[2], /GET \/api\/public\/categories -> 200: body is not JSON/);
  await app.close();
});

test('Swagger UI is off unless API_DOCS_UI is true', async (t) => {
  const off = await startServer(t);
  assert.equal((await off.inject({ method: 'GET', url: '/api-docs' })).statusCode, 404);
  const usageOff = (await (await adminClient(off))('GET', '/api/admin/api-tokens')).json().usage;
  assert.deepEqual(usageOff, {
    api_base_url: `${PUBLIC_URL}/api/admin`,
    mcp_url: `${PUBLIC_URL}/mcp`,
    openapi_url: `${PUBLIC_URL}/openapi.json`,
  });

  const on = await startServer(t, { API_DOCS_UI: 'true' });
  // The link in Settings has no trailing slash; it must still open the UI.
  const bare = await on.inject({ method: 'GET', url: '/api-docs' });
  assert.ok([200, 301, 302].includes(bare.statusCode), `GET /api-docs -> ${bare.statusCode}`);
  const page = await on.inject({ method: 'GET', url: '/api-docs/' });
  assert.equal(page.statusCode, 200);
  assert.match(page.headers['content-type'] as string, /text\/html/);
  const usageOn = (await (await adminClient(on))('GET', '/api/admin/api-tokens')).json().usage;
  assert.equal(usageOn.docs_ui_url, `${PUBLIC_URL}/api-docs`);
});
