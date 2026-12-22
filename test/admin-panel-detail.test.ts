import assert from 'node:assert/strict';
import test from 'node:test';
import { adminClient, publishTemplate, startServer } from './helpers/server.js';

test('a direct template editor can restore original media and editable fields without its list page', async (t) => {
  const app = await startServer(t);
  const admin = await adminClient(app);
  const created = await publishTemplate(app, { title: 'Direct editor', tags: 'restored' });
  const patch = await admin('PATCH', `/api/admin/templates/${created.id}`, { status: 'unlisted', duration: 12345, clips: 7 });
  assert.equal(patch.statusCode, 200, patch.body);
  const response = await admin('GET', `/api/admin/templates/${created.id}`);
  assert.equal(response.statusCode, 200, response.body);
  const detail = response.json();
  const saved = patch.json();
  for (const field of ['id', 'title', 'description', 'tags', 'status', 'duration', 'clips', 'category_id', 'creation_type', 'cover_file_url', 'preview_file_url']) {
    assert.deepEqual(detail[field], saved[field], `Restored ${field} must match the saved editor data`);
  }
  assert.equal(typeof detail.cover_file_url, 'string');
  assert.equal(typeof detail.preview_file_url, 'string');
  assert.equal(typeof detail.app_link, 'string', 'Existing preview metadata remains available');
  const missing = await admin('GET', '/api/admin/templates/999999999');
  assert.equal(missing.statusCode, 404);
});
