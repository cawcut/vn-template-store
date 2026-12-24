import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';

import { countWorkflowInputs, parseWorkflowLink } from '../src/admin-service/workflow-templates.js';
import { AUTH, PUBLIC_URL, type StoreApp, localPath, signInReady, startServer, uploadWithForm } from './helpers/server.js';

// Made-up template data; nothing here comes from a real VN template.
const UUID = '0123456789abcdef0123456789abcdef';
const WORKFLOW_ID = 'wf-example-0001';
const INPUTS_JSON = JSON.stringify({
  inputs: [
    { data_type: 'Text', node_title: 'Story', port_id: 'port-1', text_limit: { maxLength: 1000, minLength: 1 } },
    { data_type: 'Image', node_title: 'Photo', port_id: 'port-2' },
  ],
});
const COVER = Buffer.from('cover webp bytes');
const INTRO_IMAGE = Buffer.from('intro png bytes');
const INTRO_VIDEO = Buffer.from('intro mp4 bytes');

function md5(data: string | Buffer): string {
  return createHash('md5').update(data).digest('hex');
}

interface FakeVn {
  base: string;
  // Templates by uuid, as VN's template detail answers them.
  templates: Map<string, Record<string, unknown>>;
  requests: string[];
}

// A stand-in for VN's template API and CDN on a local port.
async function fakeVn(t: test.TestContext): Promise<FakeVn> {
  const files = new Map<string, Buffer>();
  const templates = new Map<string, Record<string, unknown>>();
  const requests: string[] = [];
  const server: Server = createServer((request, response) => {
    const url = request.url ?? '';
    requests.push(url);
    const detail = /^\/vnflow\/api\/v1\/public\/template\/unique_id\/([^/]+)$/.exec(url);
    if (detail) {
      const data = templates.get(decodeURIComponent(detail[1]));
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(data ? { code: 1, msg: 'success', data } : { code: 20004, msg: 'template not found' }));
      return;
    }
    const redirect = /^\/redirect\?to=(.+)$/.exec(url);
    if (redirect) {
      response.statusCode = 302;
      response.setHeader('location', decodeURIComponent(redirect[1]));
      response.end();
      return;
    }
    const file = files.get(url);
    if (!file) {
      response.statusCode = 404;
      response.end();
      return;
    }
    response.end(file);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  files.set('/assets/10017/cover.webp', COVER);
  files.set('/assets/10017/intro.png', INTRO_IMAGE);
  files.set('/assets/10017/intro.mp4', INTRO_VIDEO);
  files.set('/assets/10033/inputs.json', Buffer.from(INPUTS_JSON));
  templates.set(UUID, sourceTemplate(base));
  return { base, templates, requests };
}

function sourceTemplate(base: string, changes: Record<string, unknown> = {}): Record<string, unknown> {
  const cover = `${base}/assets/10017/cover.webp`;
  return {
    uuid: UUID,
    title: 'Dragon story',
    description: 'Write a story, get a picture',
    creation_type: 7,
    version: 2,
    data_version: 136,
    clips: 2,
    params: '{}',
    platform: 'Web',
    price: 9.9,
    payment_type: 'credit',
    pixel_width: 2752,
    pixel_height: 1536,
    background: cover,
    postvideourl: cover,
    used_ai_kits: [{ vendor: 'ExampleVendor', app_id: 'storyboard', model_id: 'example-model', model_name: 'Example Model', icon: `${base}/icon.png` }],
    workflow_param: {
      inputs: { text_count: 1, image_count: 1 },
      outputs: { image_count: 1 },
      public_workflow_id: WORKFLOW_ID,
      intro_images: [cover, `${base}/assets/10017/intro.png`],
      intro_files: [cover, `${base}/assets/10017/intro.png`, `${base}/assets/10017/intro.mp4`],
    },
    project: {
      configs: [{ download_url: `${base}/assets/10033/inputs.json`, file_md5: md5(INPUTS_JSON), media_type: 10033, unique_id: 'config-1' }],
    },
    ...changes,
  };
}

async function setup(t: test.TestContext) {
  const vn = await fakeVn(t);
  const app = await startServer(t, { VN_IMPORT_API_URL: `${vn.base}/vnflow/api/v1` });
  const cookie = await signInReady(app);
  const admin = (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({ method, url, headers: { cookie, origin: PUBLIC_URL }, ...(payload === undefined ? {} : { payload: payload as object }) });
  return { app, vn, cookie, admin };
}

type Admin = Awaited<ReturnType<typeof setup>>['admin'];

// Uploads a small file through the admin API and returns its file_id.
async function adminUpload(app: StoreApp, admin: Admin, cookie: string, kind: string, data: Buffer, fileName: string) {
  const started = await admin('POST', '/api/admin/uploads', { kind, file_size: data.length, file_name: fileName });
  assert.equal(started.statusCode, 201, started.body);
  const { upload_id: uploadId } = started.json();
  const put = await app.inject({
    method: 'PUT',
    url: `/api/admin/uploads/${uploadId}/parts/1`,
    headers: { cookie, origin: PUBLIC_URL, 'content-type': 'application/octet-stream' },
    payload: data,
  });
  assert.equal(put.statusCode, 204, put.body);
  const completed = await admin('POST', `/api/admin/uploads/${uploadId}/complete`);
  assert.equal(completed.statusCode, 200, completed.body);
  return completed.json().file_id as string;
}

async function download(app: StoreApp, url: string): Promise<Buffer> {
  const response = await app.inject({ method: 'GET', url: localPath(url) });
  assert.equal(response.statusCode, 200, url);
  return response.rawPayload;
}

test('a CawCut QR link is read for its template uuid', () => {
  assert.deepEqual(parseWorkflowLink(`VN://template?uuid=${UUID}`), { uuid: UUID });
  assert.deepEqual(parseWorkflowLink(`vn://template?uuid=${UUID.toUpperCase()}`), { uuid: UUID });
  assert.deepEqual(parseWorkflowLink(` ${UUID} `), { uuid: UUID });
  assert.deepEqual(parseWorkflowLink('01234567-89ab-cdef-0123-456789abcdef'), { uuid: UUID });
  assert.match(parseWorkflowLink(`VN://template?uuid=${UUID}&host=store.example.com`) as string, /another template store/);
  assert.match(parseWorkflowLink('https://example.com/template') as string, /VN:\/\/template link/);
  assert.match(parseWorkflowLink('VN://template?uuid=nope') as string, /no valid template uuid/);
  assert.equal(typeof parseWorkflowLink(undefined), 'string');
});

test('workflow inputs are counted by data_type, as VN counts them', () => {
  assert.deepEqual(countWorkflowInputs(INPUTS_JSON), { counts: { text_count: 1, image_count: 1, video_count: 0 }, total: 2 });
  assert.deepEqual(
    countWorkflowInputs(JSON.stringify({ inputs: [{ data_type: 'Video' }, { data_type: 'Audio' }] })),
    { counts: { text_count: 0, image_count: 0, video_count: 1 }, total: 2 },
  );
  assert.match(countWorkflowInputs('{') as string, /not valid JSON/);
  assert.match(countWorkflowInputs('[]') as string, /inputs array/);
});

test('the admin previews and imports a CawCut Workflow template, and the app gets it as VN sends it', async (t) => {
  const { app, admin } = await setup(t);
  const category = (await admin('POST', '/api/admin/categories', { name: 'AI', creation_type: 7 })).json();

  const preview = await admin('POST', '/api/admin/templates/import/preview', { link: `VN://template?uuid=${UUID}` });
  assert.equal(preview.statusCode, 200, preview.body);
  assert.equal(preview.json().title, 'Dragon story');
  assert.equal(preview.json().public_workflow_id, WORKFLOW_ID);
  assert.deepEqual(preview.json().inputs, { text_count: 1, image_count: 1, video_count: 0 });
  assert.equal(preview.json().price, 9.9);
  assert.equal(preview.json().already_imported, false);

  const imported = await admin('POST', '/api/admin/templates/import', { link: `VN://template?uuid=${UUID}`, category_id: category.id });
  assert.equal(imported.statusCode, 201, imported.body);
  const template = imported.json();
  assert.equal(template.uuid, UUID);
  assert.equal(template.creation_type, 7);
  assert.equal(template.status, 'unlisted');
  assert.equal(template.category_id, category.id);
  assert.equal(template.workflow.public_workflow_id, WORKFLOW_ID);
  assert.deepEqual(template.workflow.inputs, { text_count: 1, image_count: 1, video_count: 0 });
  assert.deepEqual(template.workflow.outputs, { text_count: 0, image_count: 1, video_count: 0 });
  assert.equal(template.workflow.skip_background, false);
  assert.deepEqual(template.workflow.intro_files.map((file: { kind: string }) => file.kind), ['image', 'video']);
  assert.equal(template.workflow.price, 9.9);
  assert.equal(template.workflow.payment_type, 'credit');
  // The files are copies in the store, not links to VN.
  assert.deepEqual(await download(app, template.cover_file_url), COVER);
  assert.match(template.cover_file_url, /\.webp$/);
  assert.deepEqual(await download(app, template.workflow.intro_files[1].url), INTRO_VIDEO);
  assert.equal((await download(app, template.workflow.workflow_inputs_url)).toString(), INPUTS_JSON);
  // The first intro video stands in as the preview.
  assert.deepEqual(await download(app, template.preview_file_url), INTRO_VIDEO);

  // Unlisted: the app does not see it yet.
  const hidden = (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/unique_id/${UUID}` })).json();
  assert.notEqual(hidden.code, 1);
  assert.equal((await admin('PATCH', `/api/admin/templates/${template.id}`, { status: 'listed' })).statusCode, 200);

  const detail = (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/unique_id/${UUID}` })).json();
  assert.equal(detail.code, 1);
  const data = detail.data;
  assert.equal(data.creation_type, 7);
  assert.equal(data.version, 2);
  assert.equal(data.params, '{}');
  assert.equal(data.price, 9.9);
  assert.equal(data.payment_type, 'credit');
  assert.equal(data.data_version, 136);
  assert.equal(data.clips, 2);
  assert.equal(data.used_ai_kits[0].model_id, 'example-model');
  assert.deepEqual(data.workflow_param.inputs, { text_count: 1, image_count: 1 });
  assert.deepEqual(data.workflow_param.outputs, { image_count: 1 });
  assert.equal(data.workflow_param.public_workflow_id, WORKFLOW_ID);
  assert.equal(data.workflow_param.intro_files.length, 3);
  assert.equal(data.workflow_param.intro_files[0], data.background);
  assert.equal(data.workflow_param.intro_images.length, 2);
  assert.equal(data.project.configs.length, 1);
  assert.equal(data.project.configs[0].media_type, 10033);
  assert.equal(data.project.configs[0].file_md5, md5(INPUTS_JSON));
  assert.equal((await download(app, data.project.configs[0].download_url)).toString(), INPUTS_JSON);
  assert.equal(data.project.cover_img_url, data.background);
  assert.equal(data.project.unique_id, UUID);

  // Lists carry workflow_param too, without the project.
  const byId = (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/${template.id}` })).json();
  assert.equal(byId.data.workflow_param.public_workflow_id, WORKFLOW_ID);

  // A template is imported once, even after it is deleted.
  const again = await admin('POST', '/api/admin/templates/import', { link: UUID });
  assert.equal(again.statusCode, 409);
  assert.equal(again.json().error, 'template_exists');
  const previewAgain = (await admin('POST', '/api/admin/templates/import/preview', { link: UUID })).json();
  assert.equal(previewAgain.already_imported, true);
  assert.equal(previewAgain.template_id, template.id);
  assert.equal((await admin('DELETE', `/api/admin/templates/${template.id}`)).statusCode, 204);
  assert.equal((await admin('POST', '/api/admin/templates/import', { link: UUID })).statusCode, 409);
  assert.equal((await admin('POST', '/api/admin/templates/import/preview', { link: UUID })).json().template_id, null);
});

test('an imported template whose cover came from a video leaves the cover out of intro_files', async (t) => {
  const { app, vn, admin } = await setup(t);
  const base = sourceTemplate(vn.base);
  vn.templates.set(UUID, {
    ...base,
    workflow_param: { ...(base.workflow_param as object), intro_files: [`${vn.base}/assets/10017/intro.mp4`] },
    project: { configs: [] },
  });
  const template = (await admin('POST', '/api/admin/templates/import', { link: UUID })).json();
  assert.equal(template.workflow.skip_background, true);
  assert.equal(template.workflow.workflow_inputs_file_id, null);
  await admin('PATCH', `/api/admin/templates/${template.id}`, { status: 'listed' });
  const data = (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/unique_id/${UUID}` })).json().data;
  assert.equal(data.workflow_param.intro_files.length, 1);
  assert.notEqual(data.workflow_param.intro_files[0], data.background);
  assert.deepEqual(data.project.configs, []);
});

test('imports refuse other links, other template types, missing templates and damaged files', async (t) => {
  const { vn, admin } = await setup(t);
  const status = async (link: string) => {
    const response = await admin('POST', '/api/admin/templates/import', { link });
    return [response.statusCode, response.json().error];
  };
  assert.deepEqual(await status(`VN://template?uuid=${UUID}&host=store.example.com`), [400, 'invalid_link']);
  assert.deepEqual(await status('ffffffffffffffffffffffffffffffff'), [404, 'source_not_found']);

  vn.templates.set(UUID, sourceTemplate(vn.base, { creation_type: 3 }));
  assert.deepEqual(await status(UUID), [400, 'unsupported_template_type']);

  const base = sourceTemplate(vn.base);
  vn.templates.set(UUID, { ...base, project: { configs: [{ download_url: `${vn.base}/assets/10033/inputs.json`, file_md5: md5('other'), media_type: 10033 }] } });
  assert.deepEqual(await status(UUID), [502, 'source_unavailable']);

  vn.templates.set(UUID, sourceTemplate(vn.base, { background: `${vn.base}/assets/missing.webp` }));
  assert.deepEqual(await status(UUID), [502, 'source_unavailable']);

  // A failed import keeps nothing.
  assert.equal((await admin('GET', '/api/admin/templates?creation_type=7')).json().total, 0);
  vn.templates.set(UUID, sourceTemplate(vn.base));
  assert.equal((await admin('POST', '/api/admin/templates/import', { link: UUID })).statusCode, 201);
});

test('downloads follow redirects only to addresses the store would fetch itself', async (t) => {
  const { vn, admin } = await setup(t);
  const via = (target: string) => `${vn.base}/redirect?to=${encodeURIComponent(target)}`;
  vn.templates.set(UUID, sourceTemplate(vn.base, { background: via('file:///etc/hosts') }));
  const refused = await admin('POST', '/api/admin/templates/import', { link: UUID });
  assert.equal(refused.statusCode, 502);
  assert.equal(refused.json().error, 'source_unavailable');

  vn.templates.set(UUID, sourceTemplate(vn.base, { background: via(via(via(via(`${vn.base}/assets/10017/cover.webp`)))) }));
  assert.equal((await admin('POST', '/api/admin/templates/import', { link: UUID })).statusCode, 502, 'too many redirects');

  vn.templates.set(UUID, sourceTemplate(vn.base, { background: via('/assets/10017/cover.webp') }));
  const followed = await admin('POST', '/api/admin/templates/import', { link: UUID });
  assert.equal(followed.statusCode, 201, followed.body);
});

test('the store reports when VN cannot be reached', async (t) => {
  const app = await startServer(t, { VN_IMPORT_API_URL: 'http://127.0.0.1:9/vnflow/api/v1' });
  const cookie = await signInReady(app);
  const response = await app.inject({
    method: 'POST',
    url: '/api/admin/templates/import/preview',
    headers: { cookie, origin: PUBLIC_URL },
    payload: { link: UUID },
  });
  assert.equal(response.statusCode, 502);
  assert.equal(response.json().error, 'source_unavailable');
});

test('the admin creates a Workflow template from uploads; its inputs file sets the input counts', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const cover = await adminUpload(app, admin, cookie, 'cover', COVER, 'cover.jpg');
  const video = await adminUpload(app, admin, cookie, 'preview', INTRO_VIDEO, 'intro.mp4');
  const image = await adminUpload(app, admin, cookie, 'cover', INTRO_IMAGE, 'intro.jpg');
  const inputs = await adminUpload(app, admin, cookie, 'workflow_inputs', Buffer.from(INPUTS_JSON), 'inputs.json');
  const wrongName = await admin('POST', '/api/admin/uploads', { kind: 'workflow_inputs', file_size: 10, file_name: 'inputs.txt' });
  assert.equal(wrongName.statusCode, 400);

  const both = await admin('POST', '/api/admin/templates/workflow', {
    title: 'Story',
    public_workflow_id: WORKFLOW_ID,
    cover_file_id: cover,
    workflow_inputs_file_id: inputs,
    inputs: { text_count: 3 },
  });
  assert.equal(both.statusCode, 400);
  assert.match(both.json().message, /not both/);

  const created = await admin('POST', '/api/admin/templates/workflow', {
    title: ' Story ',
    description: 'Made by hand',
    tags: ['ai'],
    public_workflow_id: WORKFLOW_ID,
    cover_file_id: cover,
    intro_file_ids: [image, video],
    workflow_inputs_file_id: inputs,
    outputs: { video_count: 1 },
    price: 5,
    used_ai_kits: [{ vendor: 'ExampleVendor', model_id: 'example-model' }],
  });
  assert.equal(created.statusCode, 201, created.body);
  const template = created.json();
  assert.equal(template.title, 'Story');
  assert.equal(template.status, 'listed');
  assert.equal(template.creation_type, 7);
  assert.equal(template.clips, 2);
  assert.notEqual(template.uuid, UUID);
  assert.deepEqual(template.workflow.inputs, { text_count: 1, image_count: 1, video_count: 0 });
  assert.deepEqual(template.workflow.outputs, { text_count: 0, image_count: 0, video_count: 1 });
  assert.equal(template.workflow.payment_type, 'credit');
  assert.deepEqual(template.workflow.used_ai_kits, [{ vendor: 'ExampleVendor', app_id: '', model_id: 'example-model', model_name: '', icon: '' }]);
  assert.deepEqual(await download(app, template.preview_file_url), INTRO_VIDEO);

  const data = (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/unique_id/${template.uuid}` })).json().data;
  assert.equal(data.version, 2);
  assert.equal(data.platform, 'Web');
  assert.deepEqual(data.workflow_param.inputs, { text_count: 1, image_count: 1 });
  assert.deepEqual(data.workflow_param.intro_files.length, 3);
  assert.equal(data.project.configs[0].unique_id, inputs);

  // Edits: the inputs file decides the counts until it is removed.
  const counted = await admin('PATCH', `/api/admin/templates/${template.id}`, { inputs: { text_count: 4 } });
  assert.equal(counted.statusCode, 400);
  const edited = await admin('PATCH', `/api/admin/templates/${template.id}`, {
    workflow_inputs_file_id: null,
    inputs: { text_count: 4 },
    intro_file_ids: [image],
    public_workflow_id: 'wf-example-0002',
    price: 0,
    skip_background: true,
  });
  assert.equal(edited.statusCode, 200, edited.body);
  const after = edited.json();
  assert.equal(after.workflow.workflow_inputs_file_id, null);
  assert.deepEqual(after.workflow.inputs, { text_count: 4, image_count: 0, video_count: 0 });
  assert.equal(after.clips, 4);
  assert.equal(after.workflow.intro_files.length, 1);
  assert.equal(after.preview_file_url, '');
  assert.equal(after.workflow.public_workflow_id, 'wf-example-0002');
  assert.equal(after.workflow.payment_type, 'free');
  assert.equal(after.workflow.skip_background, true);
  const refused = await admin('PATCH', `/api/admin/templates/${template.id}`, { cover_file_id: null });
  assert.equal(refused.statusCode, 400);

  const detail = (await app.inject({ method: 'GET', url: `/vnflow/api/v1/public/template/unique_id/${template.uuid}` })).json().data;
  assert.equal(detail.workflow_param.intro_files.length, 1);
  assert.deepEqual(detail.project.configs, []);
});

test('Workflow creation is validated, and workflow fields fit only Workflow templates', async (t) => {
  const { app, cookie, admin } = await setup(t);
  const cover = await adminUpload(app, admin, cookie, 'cover', COVER, 'cover.jpg');
  const bad = async (body: Record<string, unknown>) => {
    const response = await admin('POST', '/api/admin/templates/workflow', { title: 'T', public_workflow_id: WORKFLOW_ID, cover_file_id: cover, ...body });
    assert.equal(response.statusCode, 400, JSON.stringify(body));
    return response.json().message as string;
  };
  assert.match(await bad({ public_workflow_id: '' }), /public_workflow_id/);
  assert.match(await bad({ cover_file_id: 'nope' }), /cover image is required/);
  assert.match(await bad({ intro_file_ids: ['nope'] }), /intro_file_ids\[0\]/);
  assert.match(await bad({ inputs: { text_count: -1 } }), /inputs.text_count/);
  assert.match(await bad({ price: -1 }), /price/);
  assert.match(await bad({ used_ai_kits: [{}] }), /used_ai_kits\[0\]/);
  const vntCategory = (await admin('POST', '/api/admin/categories', { name: 'Video', creation_type: 3 })).json();
  const mismatch = await admin('POST', '/api/admin/templates/workflow', { title: 'T', public_workflow_id: WORKFLOW_ID, cover_file_id: cover, category_id: vntCategory.id });
  assert.equal(mismatch.json().error, 'category_type_mismatch');

  const vnt = await uploadWithForm(app, Buffer.from('vnt bytes'));
  const published = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/template',
    headers: AUTH,
    payload: { creation_type: 3, title: 'Video', vnt_url: vnt.file_key },
  });
  const other = published.json().data;
  const refused = await admin('PATCH', `/api/admin/templates/${other.id}`, { public_workflow_id: WORKFLOW_ID });
  assert.equal(refused.statusCode, 400);
  assert.match(refused.json().message, /only to Workflow templates/);
});

test('the app cannot publish a Workflow template', async (t) => {
  const app = await startServer(t);
  const response = await app.inject({
    method: 'POST',
    url: '/vnflow/api/v1/user/template',
    headers: AUTH,
    payload: { creation_type: 7, title: 'Workflow' },
  });
  assert.notEqual(response.json().code, 1);
  assert.match(response.json().msg, /imported from CawCut/);
});
