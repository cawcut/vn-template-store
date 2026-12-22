import assert from 'node:assert/strict';
import test from 'node:test';
import { readRememberedLogin, rememberLogin, REMEMBER_LOGIN_KEY } from '../web/src/pages/admin/auth/rememberLogin.js';

test('remember login restores only email and choice, and clears when unchecked', () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  assert.deepEqual(readRememberedLogin(storage), { rememberMe: false, email: '' });
  rememberLogin(true, '', storage);
  assert.equal(readRememberedLogin(storage).rememberMe, true);
  rememberLogin(true, ' owner@example.com ', storage);
  assert.deepEqual(readRememberedLogin(storage), { rememberMe: true, email: 'owner@example.com' });
  assert.deepEqual(Object.keys(JSON.parse(values.get(REMEMBER_LOGIN_KEY)!)), ['rememberMe', 'email']);
  rememberLogin(false, 'owner@example.com', storage);
  assert.equal(values.size, 0);
  storage.setItem(REMEMBER_LOGIN_KEY, '{broken');
  assert.deepEqual(readRememberedLogin(storage), { rememberMe: false, email: '' });
});
