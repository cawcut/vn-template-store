import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { adminSession, formUpload, startServer } from './helpers/server.js';

const route = '/api/admin/qa-update';
const stackUpgradeUrl = 'https://console.aws.amazon.com/systems-manager/automation/execute/VNTemplateStoreUpgrade-abc123?region=us-west-2';

async function spool(t: TestContext) {
  const directory = await mkdtemp(path.join(tmpdir(), 'vn-local-updates-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(path.join(directory, 'runner'), '');
  return directory;
}

test('an explicitly enabled Docker deployment can stage a ZIP and queue a verified package', async (t) => {
  const directory = await spool(t);
  const app = await startServer(t, { DEPLOYMENT_TYPE: 'docker_compose', LOCAL_UPDATE_DIR: directory });
  assert.equal((await app.inject(route)).statusCode, 401);
  const { admin, headers } = await adminSession(app);
  assert.deepEqual((await admin('GET', route)).json(), { enabled: true, job: null });

  const zip = Buffer.from('package handled by the host runner');
  const form = formUpload({}, zip, 'update.zip');
  const uploaded = await app.inject({ method: 'POST', url: route, headers: { ...headers, ...form.headers }, payload: form.payload });
  assert.equal(uploaded.statusCode, 202, uploaded.body);
  const { id, status } = uploaded.json();
  assert.equal(status, 'checking');
  assert.deepEqual(await readFile(path.join(directory, id + '.zip')), zip);
  assert.equal((await admin('POST', route + '/apply', { id })).statusCode, 409);

  await writeFile(path.join(directory, 'job.json'), JSON.stringify({ id, status: 'ready', version: '0.7.13' }));
  const queued = await admin('POST', route + '/apply', { id });
  assert.equal(queued.statusCode, 202, queued.body);
  assert.equal(queued.json().status, 'queued');
});

test('legacy runner configuration still works for Docker', async (t) => {
  const directory = await spool(t);
  const app = await startServer(t, { DEPLOYMENT_TYPE: 'docker', QA_UPDATE_DIR: directory });
  const { admin } = await adminSession(app);
  assert.deepEqual((await admin('GET', route)).json(), { enabled: true, job: null });
});

for (const [name, env] of [
  ['CloudFormation', { DEPLOYMENT_TYPE: 'aws_cloudformation', AWS_UPGRADE_URL: stackUpgradeUrl }],
  ['legacy CloudFormation', { DEPLOYMENT_TYPE: 'docker_compose', AWS_UPGRADE_URL: stackUpgradeUrl }],
  ['unclassified deployment', { DEPLOYMENT_TYPE: 'unknown', AWS_UPGRADE_URL: '' }],
] as const) {
  test(`${name} cannot read or apply a local package even with a live runner`, async (t) => {
    const directory = await spool(t);
    const id = randomUUID();
    const original = JSON.stringify({ id, status: 'ready', version: '0.7.13' });
    await writeFile(path.join(directory, 'job.json'), original);
    const app = await startServer(t, { ...env, LOCAL_UPDATE_DIR: directory, QA_UPDATE_DIR: directory });
    const { admin, headers } = await adminSession(app);
    assert.deepEqual((await admin('GET', route)).json(), { enabled: false, job: null });
    const form = formUpload({}, Buffer.from('cannot be uploaded'), 'update.zip');
    const uploaded = await app.inject({ method: 'POST', url: route, headers: { ...headers, ...form.headers }, payload: form.payload });
    assert.equal(uploaded.statusCode, 409);
    assert.equal((await admin('POST', route + '/apply', { id })).statusCode, 409);
    assert.equal(await readFile(path.join(directory, 'job.json'), 'utf8'), original);
    assert.deepEqual((await readdir(directory)).sort(), ['job.json', 'runner']);
  });
}
