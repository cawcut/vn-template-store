import assert from 'node:assert/strict';
import test from 'node:test';

import { extractToken } from '../src/vnflow/auth.js';

// Same rules as VN's own API, which the VN app already talks to: the app only swaps its JWT for the Store key.
test('takes the second part of a two-part Authorization header', () => {
  assert.equal(extractToken('Bearer abc', undefined), 'abc');
});

test('takes a single-part Authorization header whole', () => {
  assert.equal(extractToken('abc', undefined), 'abc');
});

test('falls back to the access_token query parameter when the header is empty', () => {
  assert.equal(extractToken(undefined, 'xyz'), 'xyz');
  assert.equal(extractToken('', 'xyz'), 'xyz');
});

test('falls back to access_token when the header has more than two parts', () => {
  assert.equal(extractToken('Bearer a b', 'xyz'), 'xyz');
  assert.equal(extractToken('Bearer a b', undefined), '');
});

test('prefers the header over the query parameter', () => {
  assert.equal(extractToken('Bearer abc', 'xyz'), 'abc');
});
