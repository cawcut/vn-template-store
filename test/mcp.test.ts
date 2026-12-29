import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import test from 'node:test';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

import { PUBLIC_URL, adminSession, startServer, type StoreApp } from './helpers/server.js';

type ToolResult = { isError?: boolean; structuredContent?: Record<string, unknown>; content: Array<{ type: string; text?: string }> };

async function createToken(app: StoreApp) {
  const { admin, headers } = await adminSession(app);
  const response = await admin('POST', '/api/admin/api-tokens', { name: 'Claude Code' });
  assert.equal(response.statusCode, 201, response.body);
  return { admin, headers, ...(response.json() as { id: number; token: string }) };
}

// A store on a real port, an API token, and an MCP client connected with it.
async function connect(t: TestContext) {
  const app = await startServer(t);
  const { admin, token, id } = await createToken(app);
  const address = await app.listen({ port: 0, host: '127.0.0.1' });
  const client = new Client({ name: 'store-test', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${address}/mcp`), { requestInit: { headers: { authorization: `Bearer ${token}` } } }),
  );
  t.after(() => client.close());
  const call = async (name: string, args: Record<string, unknown> = {}) => (await client.callTool({ name, arguments: args })) as ToolResult;
  // The store's own address, for URLs it hands out (PUBLIC_URL is not served).
  const local = (url: string) => url.replace(PUBLIC_URL, address);
  return { app, admin, client, call, local, tokenId: id };
}

function value<T = Record<string, unknown>>(result: ToolResult): T {
  assert.ok(!result.isError, result.content[0]?.text);
  return result.structuredContent as T;
}

function problem(result: ToolResult): { error: string; message: string } {
  assert.equal(result.isError, true, 'expected an error result');
  return JSON.parse(result.content[0].text!);
}

// Uploads data the way an assistant would: create_upload, then one PUT of
// the whole file (curl -T), then complete_upload.
async function upload(tools: Awaited<ReturnType<typeof connect>>, kind: string, data: Buffer, fileName = 'file.bin') {
  const started = value<{ upload_id: string; upload_url: string; curl_command: string; expires_at: string }>(
    await tools.call('create_upload', { kind, file_name: fileName, file_size: data.length }),
  );
  assert.match(started.curl_command, /^curl --fail -T '<path to the file>' '/);
  assert.ok(started.curl_command.includes(started.upload_url));
  assert.ok(new Date(started.expires_at).getTime() > Date.now());
  const put = await fetch(tools.local(started.upload_url), { method: 'PUT', body: new Uint8Array(data) });
  assert.equal(put.status, 200);
  return value<{ file_id: string }>(await tools.call('complete_upload', { upload_id: started.upload_id })).file_id;
}

test('an assistant with an API token lists the store tools', async (t) => {
  const { client } = await connect(t);
  const { tools } = await client.listTools();
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  assert.deepEqual(
    [...byName.keys()].sort(),
    [
      'complete_upload',
      'create_category',
      'create_collection',
      'create_upload',
      'delete_category',
      'delete_collection',
      'delete_template',
      'get_store_overview',
      'get_template',
      'list_categories',
      'list_collection_templates',
      'list_collections',
      'list_templates',
      'publish_template',
      'reorder_categories',
      'reorder_collections',
      'replace_template_source',
      'set_collection_template_order',
      'update_category',
      'update_collection',
      'update_store_name',
      'update_template',
      'update_templates',
    ],
  );
  assert.equal(byName.get('list_templates')!.annotations?.readOnlyHint, true);
  assert.equal(byName.get('update_templates')!.annotations?.readOnlyHint, false);
  for (const name of ['delete_template', 'delete_category', 'delete_collection']) {
    assert.equal(byName.get(name)!.annotations?.destructiveHint, true, name);
    assert.match(byName.get(name)!.description!, /cannot be undone/);
  }
  assert.deepEqual(byName.get('update_templates')!.inputSchema.required, ['ids']);
});

test('MCP atomically replaces video VNT and photo FLOW sources without changing template data', async (t) => {
  const tools = await connect(t);
  const { app, call } = tools;
  const cover = await upload(tools, 'cover', Buffer.from('cover'));
  const preview = await upload(tools, 'preview', Buffer.from('preview'));
  const category = value<{ id: number }>(await call('create_category', { name: 'Travel' }));
  const oldVideo = await upload(tools, 'vnt', Buffer.from('old video VNT'), 'old.vnt');
  const oldPhoto = await upload(tools, 'graphic_vnt', Buffer.from('old photo FLOW'), 'old.flow');
  const video = value<{ id: number }>(await call('publish_template', {
    title: 'Video template', description: 'Keep this description', tags: ['travel'],
    category_id: category.id, vnt_file_id: oldVideo, cover_file_id: cover, preview_file_id: preview,
  }));
  const photo = value<{ id: number }>(await call('publish_template', {
    title: 'Photo template', description: 'Keep this description', tags: ['travel'],
    category_id: category.id, vnt_file_id: oldPhoto, cover_file_id: cover, preview_file_id: preview,
  }));
  await app.inject({ method: 'POST', url: `/vnflow/api/v1/public/template/apply/${video.id}` });
  const details = async (id: number) => {
    const response = await app.inject(`/vnflow/api/v1/public/template/${id}`);
    assert.equal(response.statusCode, 200);
    const { data } = response.json();
    assert.equal(data.id, id);
    return data as Record<string, unknown> & { vnt_url: string };
  };
  const original = await Promise.all([details(video.id), details(photo.id)]);
  const originalAdmin = await Promise.all([video, photo].map(({ id }) => call('get_template', { id }).then(value)));
  const newVideo = await upload(tools, 'vnt', Buffer.from('new video VNT'), 'new.vnt');
  const newPhoto = await upload(tools, 'graphic_vnt', Buffer.from('new photo FLOW'), 'new.flow');
  const items = [{ id: video.id, source_file_id: newVideo }, { id: photo.id, source_file_id: newPhoto }];

  for (const invalid of [
    { id: photo.id, source_file_id: newVideo },
    { id: photo.id, source_file_id: cover },
    { id: photo.id, source_file_id: 'no-such-file' },
  ]) {
    assert.equal(problem(await call('replace_template_source', { items: [items[0], invalid] })).error, 'invalid_source_file');
    assert.deepEqual(await Promise.all([details(video.id), details(photo.id)]), original);
  }
  assert.equal(problem(await call('replace_template_source', { items: [items[0], items[0]] })).error, 'invalid_request');

  const result = value(await call('replace_template_source', { items }));
  assert.deepEqual(result.items, [
    { ...items[0], previous_source_file_id: oldVideo },
    { ...items[1], previous_source_file_id: oldPhoto },
  ]);
  for (const [index, template] of [video, photo].entries()) {
    const { vnt_url, ...data } = await details(template.id);
    const { vnt_url: originalUrl, ...originalData } = original[index];
    assert.notEqual(vnt_url, originalUrl);
    assert.deepEqual(data, originalData);
    assert.deepEqual(value(await call('get_template', { id: template.id })), originalAdmin[index]);
    const download = await fetch(tools.local(vnt_url));
    assert.equal(download.status, 200);
    assert.equal(await download.text(), index === 0 ? 'new video VNT' : 'new photo FLOW');
  }

  // Repeating the same batch keeps both template records and references intact.
  const retried = value(await call('replace_template_source', { items }));
  assert.deepEqual(retried.items, items.map((item) => ({ ...item, previous_source_file_id: item.source_file_id })));
});

test('an assistant uploads and publishes a template, then edits and deletes it', async (t) => {
  const tools = await connect(t);
  const { call } = tools;
  assert.deepEqual(value(await call('get_store_overview')), {
    store_name: 'Arvin Templates',
    public_url: PUBLIC_URL,
    listed_templates: 0,
    unlisted_templates: 0,
    categories: 0,
    collections: 0,
  });

  const vnt = await upload(tools, 'vnt', Buffer.from('vnt bytes'), 'trip.vnt');
  const cover = await upload(tools, 'cover', Buffer.from('cover bytes'));
  const preview = await upload(tools, 'preview', Buffer.from('preview bytes'));
  const category = value<{ id: number }>(await call('create_category', { name: 'Travel', icon: '✈️' }));
  const published = value<{ id: number; status: string; title: string }>(
    await call('publish_template', {
      title: 'Road trip',
      tags: ['summer'],
      category_id: category.id,
      vnt_file_id: vnt,
      cover_file_id: cover,
      preview_file_id: preview,
    }),
  );
  assert.equal(published.status, 'listed');

  const listed = value<{ items: Array<{ id: number }>; total: number }>(await call('list_templates', { category_id: category.id, page: 1 }));
  assert.deepEqual(listed.items.map((item) => item.id), [published.id]);
  assert.equal(value<{ title: string }>(await call('get_template', { id: published.id })).title, 'Road trip');

  const edited = value<{ title: string }>(await call('update_template', { id: published.id, title: 'Road trip 2' }));
  assert.equal(edited.title, 'Road trip 2');
  const batch = value<{ items: Array<{ status: string; tags: string[] }> }>(
    await call('update_templates', { ids: [published.id], status: 'unlisted', add_tags: ['beach'] }),
  );
  assert.deepEqual(batch.items.map((item) => [item.status, item.tags]), [['unlisted', ['summer', 'beach']]]);

  // The same change is visible to the admin page.
  const admin = await tools.admin('GET', `/api/admin/templates/${published.id}`);
  assert.equal(admin.json().status, 'unlisted');

  assert.equal(value<{ deleted: boolean }>(await call('delete_template', { id: published.id })).deleted, true);
  assert.equal(problem(await call('get_template', { id: published.id })).error, 'not_found');
});

test('an upload completes only once the whole file has arrived', async (t) => {
  const tools = await connect(t);
  const started = value<{ upload_id: string; upload_url: string }>(
    await tools.call('create_upload', { kind: 'cover', file_name: 'cover.jpg', file_size: 10 }),
  );
  assert.equal(problem(await tools.call('complete_upload', { upload_id: started.upload_id })).error, 'upload_incomplete');
  // An admin page upload cannot be completed through MCP, nor the reverse.
  const adminUpload = (await tools.admin('POST', '/api/admin/uploads', { kind: 'cover', file_size: 10 })).json();
  assert.equal(problem(await tools.call('complete_upload', { upload_id: adminUpload.upload_id })).error, 'not_found');
  const viaAdmin = await tools.admin('POST', `/api/admin/uploads/${started.upload_id}/complete`);
  assert.equal(viaAdmin.statusCode, 404);
  // A VNT must be named .vnt, as on the admin page.
  assert.equal(problem(await tools.call('create_upload', { kind: 'vnt', file_name: 'a.zip', file_size: 5 })).error, 'invalid_upload');
});

test('tool errors carry the admin API error codes', async (t) => {
  const { call } = await connect(t);
  assert.deepEqual(problem(await call('update_template', { id: 999, title: 'x' })), { error: 'not_found', message: 'Template not found' });
  value(await call('create_category', { name: 'Travel' }));
  assert.equal(problem(await call('create_category', { name: 'travel' })).error, 'duplicate_category');
  assert.equal(problem(await call('reorder_categories', { ids: [] })).error, 'invalid_order');
  const tooMany = await call('update_templates', { ids: Array.from({ length: 51 }, (_, index) => index + 1), status: 'listed' });
  assert.equal(tooMany.isError, true);
});

test('categories, collections and the store name are managed through tools', async (t) => {
  const tools = await connect(t);
  const { call } = tools;
  const travel = value<{ id: number }>(await call('create_category', { name: 'Travel' }));
  const food = value<{ id: number }>(await call('create_category', { name: 'Food', visible: false }));
  assert.equal(value<{ name: string }>(await call('update_category', { id: food.id, name: 'Cooking' })).name, 'Cooking');
  const order = value<{ items: Array<{ id: number }> }>(await call('reorder_categories', { ids: [food.id, travel.id] }));
  assert.deepEqual(order.items.map((item) => item.id), [food.id, travel.id]);
  assert.equal(value<{ items: unknown[] }>(await call('list_categories')).items.length, 2);

  const vnt = await upload(tools, 'vnt', Buffer.from('v'), 'a.vnt');
  const cover = await upload(tools, 'cover', Buffer.from('c'));
  const preview = await upload(tools, 'preview', Buffer.from('p'));
  const template = value<{ id: number }>(
    await call('publish_template', { title: 'Snack', category_id: food.id, tags: ['snack'], vnt_file_id: vnt, cover_file_id: cover, preview_file_id: preview }),
  );
  // Deleting a category reports the templates it leaves uncategorized.
  const deleted = value<{ deleted: boolean; uncategorized_templates: number }>(await call('delete_category', { id: food.id }));
  assert.deepEqual(deleted, { deleted: true, id: food.id, uncategorized_templates: 1 });
  assert.equal(value<{ category_id: number | null }>(await call('get_template', { id: template.id })).category_id, null);

  const snacks = value<{ id: number }>(await call('create_collection', { name: 'Snacks', keyword: 'snack', cover_file_id: cover }));
  const second = value<{ id: number }>(await call('create_collection', { name: 'Trips', keyword: 'trip' }));
  assert.equal(value<{ featured: boolean }>(await call('update_collection', { id: snacks.id, featured: true })).featured, true);
  const collections = value<{ items: Array<{ id: number }> }>(await call('reorder_collections', { ids: [second.id, snacks.id] }));
  assert.deepEqual(collections.items.map((item) => item.id), [second.id, snacks.id]);
  const members = value<{ items: Array<{ id: number }> }>(await call('list_collection_templates', { id: snacks.id }));
  assert.deepEqual(members.items.map((item) => item.id), [template.id]);
  const filteredMembers = value<{ items: Array<{ id: number }>; total: number }>(
    await call('list_collection_templates', { id: snacks.id, q: 'no-matching-title', category_id: 'none' }),
  );
  assert.deepEqual(filteredMembers.items, []);
  assert.equal(filteredMembers.total, 0);
  value(await call('set_collection_template_order', { id: snacks.id, template_ids: [template.id] }));
  assert.equal(value<{ items: unknown[] }>(await call('list_collections')).items.length, 2);
  assert.deepEqual(value(await call('delete_collection', { id: second.id })), { deleted: true, id: second.id });

  assert.equal(value<{ store_name: string }>(await call('update_store_name', { store_name: 'My Store' })).store_name, 'My Store');
  assert.equal(value<{ store_name: string }>(await call('get_store_overview')).store_name, 'My Store');
});

test('/mcp needs a live API token', async (t) => {
  const app = await startServer(t);
  const initialize = {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'curl', version: '1' } },
  };
  const post = (headers: Record<string, string>) =>
    app.inject({
      method: 'POST',
      url: '/mcp',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
      payload: initialize,
    });

  // No tokens yet: MCP is off.
  const none = await post({});
  assert.equal(none.statusCode, 401);
  assert.equal(none.json().error, 'unauthorized');
  assert.equal(none.headers['www-authenticate'], 'Bearer');

  const { admin, headers, token, id } = await createToken(app);
  assert.equal((await post({ authorization: 'Bearer vnts_wrong' })).json().error, 'invalid_token');
  // A session cookie is not enough: MCP takes only API tokens.
  assert.equal((await post(headers)).statusCode, 401);

  const ok = await post({ authorization: `Bearer ${token}` });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal(ok.json().result.serverInfo.name, 'vn-template-store');
  // No standalone event stream or sessions in stateless mode.
  assert.equal((await app.inject({ method: 'GET', url: '/mcp', headers: { authorization: `Bearer ${token}` } })).statusCode, 405);

  // A revoked token stops working at once.
  assert.equal((await admin('DELETE', `/api/admin/api-tokens/${id}`)).statusCode, 204);
  assert.equal((await post({ authorization: `Bearer ${token}` })).json().error, 'invalid_token');
});

test('MCP requests share the API rate limit per address', async (t) => {
  const app = await startServer(t, { API_RATE_LIMIT: '2' });
  const { token } = await createToken(app);
  const ping = () =>
    app.inject({
      method: 'POST',
      url: '/mcp',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      payload: { jsonrpc: '2.0', id: 1, method: 'ping' },
    });
  assert.equal((await ping()).statusCode, 200);
  assert.equal((await ping()).statusCode, 200);
  const limited = await ping();
  assert.equal(limited.statusCode, 429);
  assert.equal(limited.json().error, 'rate_limited');
});
