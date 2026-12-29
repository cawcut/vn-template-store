import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import test from 'node:test';

import { openPasswordResetDatabase, passwordResetTarget, resetAdminPassword } from '../src/admin-password-reset.js';
import { ADMIN_EMAIL, ADMIN_PASSWORD, PUBLIC_URL, signIn, startServer } from './helpers/server.js';

const run = promisify(execFile);
const temporaryPassword = 'Temporary-admin-123!';

async function setup(t: Parameters<typeof startServer>[0]) {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'vn-password-reset-'));
  const app = await startServer(t, { DATA_DIR: dataDir });
  const db = openPasswordResetDatabase(dataDir);
  t.after(() => { db.close(); rmSync(dataDir, { recursive: true, force: true }); });
  return { app, db, dataDir };
}

test('password recovery revokes sessions and restores the initial password flow without changing store data', async (t) => {
  const { app, db } = await setup(t);
  const first = (await signIn(app))!;
  const second = (await signIn(app))!;
  assert.ok(first && second);
  const target = passwordResetTarget(db);
  const businessTables = ['template', 'collection', 'category', 'file', 'setting'];
  const snapshot = () => businessTables.map(table => db.prepare(`SELECT * FROM ${table}`).all());
  const before = snapshot();
  const result = await resetAdminPassword(db, target.id, temporaryPassword);
  assert.equal(result.email, ADMIN_EMAIL);
  assert.equal(result.revokedSessions, 2);
  assert.deepEqual(snapshot(), before);
  for (const cookie of [first, second]) {
    assert.equal((await app.inject({ url: '/api/admin/me', headers: { cookie } })).statusCode, 401);
  }
  assert.equal(await signIn(app, ADMIN_EMAIL, ADMIN_PASSWORD), undefined);
  const cookie = (await signIn(app, ADMIN_EMAIL, temporaryPassword))!;
  assert.ok(cookie);
  const me = await app.inject({ url: '/api/admin/me', headers: { cookie } });
  assert.equal(me.json().must_change_password, true);
  const blocked = await app.inject({ url: '/api/admin/settings', headers: { cookie } });
  assert.equal(blocked.json().error, 'password_change_required');
  const changed = await app.inject({
    method: 'POST', url: '/api/admin/password', headers: { cookie, origin: PUBLIC_URL },
    payload: { current_password: temporaryPassword, new_password: 'Final-admin-password-456!' },
  });
  assert.equal(changed.statusCode, 200);
  const finalCookie = (await signIn(app, ADMIN_EMAIL, 'Final-admin-password-456!'))!;
  assert.ok(finalCookie);
  const finished = await app.inject({ url: '/api/admin/me', headers: { cookie: finalCookie } });
  assert.equal(finished.json().must_change_password, false);
});

test('invalid passwords and ambiguous targets leave credentials and sessions unchanged', async (t) => {
  const { app, db } = await setup(t);
  const cookie = (await signIn(app))!;
  const target = passwordResetTarget(db);
  const original = db.prepare('SELECT * FROM account').all();
  await assert.rejects(resetAdminPassword(db, target.id, 'weak'), /at least 8/);
  await assert.rejects(resetAdminPassword(db, 'another-user', temporaryPassword), /administrator changed/);
  assert.deepEqual(db.prepare('SELECT * FROM account').all(), original);
  assert.equal((await app.inject({ url: '/api/admin/me', headers: { cookie } })).statusCode, 200);
});

test('a failed session deletion rolls back the password and initial-password flag', async (t) => {
  const { app, db } = await setup(t);
  await signIn(app);
  const target = passwordResetTarget(db);
  db.prepare('UPDATE user SET mustChangePassword = 0 WHERE id = ?').run(target.id);
  const original = db.prepare('SELECT * FROM account').all();
  // A transactional failure must also roll back writes made before it.
  db.exec("CREATE TRIGGER reject_reset BEFORE DELETE ON session BEGIN SELECT RAISE(ABORT, 'test rollback'); END");
  await assert.rejects(resetAdminPassword(db, target.id, temporaryPassword), /test rollback/);
  assert.deepEqual(db.prepare('SELECT * FROM account').all(), original);
  assert.equal((db.prepare('SELECT mustChangePassword AS value FROM user').get() as { value: number }).value, 0);
  assert.equal((db.prepare('SELECT COUNT(*) AS value FROM session').get() as { value: number }).value, 1);
});

test('recovery refuses multiple users or a missing credential account', async (t) => {
  const { db } = await setup(t);
  const target = passwordResetTarget(db);
  db.prepare(`INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt, mustChangePassword)
    SELECT 'second-admin', name, 'second@example.test', emailVerified, createdAt, updatedAt, mustChangePassword
    FROM user WHERE id = ?`).run(target.id);
  assert.throws(() => passwordResetTarget(db), /exactly one administrator/);
  db.prepare("DELETE FROM user WHERE id = 'second-admin'").run();
  db.prepare("DELETE FROM account WHERE userId = ? AND providerId = 'credential'").run(target.id);
  assert.throws(() => passwordResetTarget(db), /exactly one password account/);
});

test('recovery refuses missing stores without creating a database', () => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'vn-missing-reset-'));
  try {
    assert.throws(() => openPasswordResetDatabase(dataDir), /existing store database/);
    assert.equal(existsSync(path.join(dataDir, 'store.db')), false);
  } finally { rmSync(dataDir, { recursive: true, force: true }); }
});

test('the CLI refuses noninteractive input and password arguments without exposing secrets', async () => {
  const args = ['--import', 'tsx', 'src/cli/reset-admin-password.ts'];
  await assert.rejects(run(process.execPath, args), (error: unknown) => {
    assert.match((error as { stderr: string }).stderr, /interactive terminal is required/);
    return true;
  });
  await assert.rejects(run(process.execPath, [...args, temporaryPassword]), (error: unknown) => {
    const stderr = (error as { stderr: string }).stderr;
    assert.match(stderr, /accepts no arguments/);
    assert.ok(!stderr.includes(temporaryPassword));
    return true;
  });
  const help = await run(process.execPath, [...args, '--help']);
  assert.match(help.stdout, /DATA_DIR/);
});
