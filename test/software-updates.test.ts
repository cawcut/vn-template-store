import assert from 'node:assert/strict';
import test from 'node:test';

import { createUpdateChecker } from '../src/release-updates.js';
import { PUBLIC_URL, signInReady, startServer } from './helpers/server.js';

const manifest = {
  version: '0.6.0',
  minimum_version: '0.4.0',
  image_digest: 'sha256:' + 'a'.repeat(64),
  release_notes: 'A new release is available.',
};
const manifestUrl = 'data:application/json,' + encodeURIComponent(JSON.stringify(manifest));
const upgradeUrl = 'https://console.aws.amazon.com/systems-manager/automation/execute/VNTemplateStoreUpgrade-abc-012?region=us-west-2';
const env = { RELEASE_MANIFEST_URL: manifestUrl, AWS_UPGRADE_URL: upgradeUrl };

test('only an admin session can read the release notice and upgrade link', async (t) => {
  const app = await startServer(t, { ...env, APP_VERSION: '0.5.0' });
  const url = '/api/admin/software-update';
  assert.equal((await app.inject({ url })).statusCode, 401);
  const cookie = await signInReady(app);
  const response = await app.inject({ url, headers: { cookie } });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), {
    current_version: '0.5.0',
    status: 'available',
    deployment_type: 'aws_cloudformation',
    update_action: 'aws_console',
    release: { version: '0.6.0', minimum_version: '0.4.0', notes: manifest.release_notes },
    upgrade_url: `${upgradeUrl}#documentVersion=$LATEST&TargetVersion=0.6.0`,
    in_app_upgrade: false,
  });
});

test('Docker Compose reports a newer release and a manual update through the admin API', async (t) => {
  const app = await startServer(t, {
    APP_VERSION: '0.5.0',
    DEPLOYMENT_TYPE: 'docker_compose',
    RELEASE_MANIFEST_URL: manifestUrl,
  });
  const cookie = await signInReady(app);
  const response = await app.inject({ url: '/api/admin/software-update', headers: { cookie } });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), {
    current_version: '0.5.0',
    status: 'available',
    deployment_type: 'docker_compose',
    update_action: 'manual',
    release: { version: '0.6.0', minimum_version: '0.4.0', notes: manifest.release_notes },
    upgrade_url: null,
    in_app_upgrade: false,
  });
});

test('standalone and unidentified installs can read the notice and update manually', async () => {
  for (const type of ['docker', undefined, 'invalid'] as const) {
    const update = await createUpdateChecker('0.5.0', {
      DEPLOYMENT_TYPE: type,
      RELEASE_MANIFEST_URL: manifestUrl,
    })();
    assert.equal(update.deployment_type, type === 'docker' ? 'docker' : 'unknown');
    assert.equal(update.update_action, 'manual');
    assert.equal(update.release?.version, manifest.version);
  }
});

test('the upgrade link uses the announced version and ignores configured fragments', async () => {
  const nextManifestUrl = 'data:application/json,' + encodeURIComponent(JSON.stringify({ ...manifest, version: '0.6.2' }));
  const next = await createUpdateChecker('0.6.1', { ...env, RELEASE_MANIFEST_URL: nextManifestUrl })();
  assert.equal(next.upgrade_url, `${upgradeUrl}#documentVersion=$LATEST&TargetVersion=0.6.2`);

  const configuredFragment = await createUpdateChecker('0.5.0', {
    ...env,
    AWS_UPGRADE_URL: `${upgradeUrl}#TargetVersion=0.7.0`,
  })();
  assert.equal(configuredFragment.status, 'available');
  assert.equal(configuredFragment.upgrade_url, null);
});

test('the update checker handles unsupported upgrade paths and invalid manifests', async () => {
  const tooOld = await createUpdateChecker('0.3.0', env)();
  assert.equal(tooOld.status, 'available');
  assert.equal(tooOld.upgrade_url, null);
  assert.equal(tooOld.deployment_type, 'aws_cloudformation');
  assert.equal(tooOld.update_action, 'unavailable');
  const missingAwsLink = await createUpdateChecker('0.5.0', {
    DEPLOYMENT_TYPE: 'aws_cloudformation', RELEASE_MANIFEST_URL: manifestUrl,
  })();
  assert.equal(missingAwsLink.status, 'available');
  assert.equal(missingAwsLink.deployment_type, 'aws_cloudformation');
  assert.equal(missingAwsLink.update_action, 'unavailable');
  const current = await createUpdateChecker('0.6.0', env)();
  assert.equal(current.status, 'up_to_date');
  assert.equal(current.release, null);
  assert.equal(current.deployment_type, 'aws_cloudformation');
  assert.equal(current.update_action, 'unavailable');
  assert.equal(current.upgrade_url, null);
  assert.equal(current.in_app_upgrade, false);
  const invalid = await createUpdateChecker('0.5.0', { ...env, RELEASE_MANIFEST_URL: 'data:application/json,{}' })();
  assert.equal(invalid.status, 'unavailable');
  assert.equal(invalid.deployment_type, 'aws_cloudformation');
  assert.equal(invalid.update_action, 'unavailable');
});

test('a same-origin admin can start the advertised release and poll its execution', async (t) => {
  const executionId = 'b12fca97-1c41-45ed-8200-46ab4a756e41';
  const payload = { target_version: manifest.version, request_id: '137ced5c-28ed-41e9-b312-f863d57f4682' };
  const started = { execution_id: executionId, target_version: manifest.version, status: 'queued' } as const;
  let starts = 0;
  const app = await startServer(t, { ...env, APP_VERSION: '0.5.0', AWS_IN_APP_UPGRADE: 'true' }, {
    async start(version, requestId) {
      starts++;
      assert.equal(version, manifest.version);
      assert.equal(requestId, payload.request_id);
      return started;
    },
    async status(id) { return id === executionId ? { ...started, status: 'succeeded' } : null; },
  });
  const cookie = await signInReady(app);
  const headers = { cookie, origin: PUBLIC_URL };
  const url = '/api/admin/software-upgrade';
  const post = { method: 'POST', url, headers, payload } as const;
  const update = await app.inject({ url: '/api/admin/software-update', headers });
  assert.equal(update.json().in_app_upgrade, true);
  assert.equal(update.json().deployment_type, 'aws_cloudformation');
  assert.equal(update.json().update_action, 'in_app');
  assert.equal((await app.inject({ ...post, headers: { origin: PUBLIC_URL } })).statusCode, 401);
  assert.equal((await app.inject({ ...post, headers: { cookie, origin: 'https://other.example' } })).statusCode, 403);
  assert.equal((await app.inject({ ...post, payload: { ...payload, target_version: '0.9.0' } })).statusCode, 409);
  assert.equal(starts, 0);
  const response = await app.inject(post);
  assert.equal(response.statusCode, 202);
  assert.deepEqual(response.json(), started);
  const progress = await app.inject({ url: `${url}/${executionId}`, headers });
  assert.equal(progress.statusCode, 200);
  assert.deepEqual(progress.json(), { ...started, status: 'succeeded' });
  assert.equal((await app.inject({ url: `${url}/${payload.request_id}`, headers })).statusCode, 404);
});
