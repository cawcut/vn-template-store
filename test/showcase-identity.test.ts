import test from 'node:test';
import assert from 'node:assert/strict';
import { withStoreIcon } from '../src/showcase-build.js';

test('store icons replace bundled favicon markup without retaining a PNG type', () => {
  const shell = '<head><link rel="icon" type="image/png" href="/default.png"></head>';
  assert.equal(withStoreIcon(shell), shell);
  assert.equal(withStoreIcon(shell, ''), shell);
  assert.equal(withStoreIcon(shell, 'https://store.test/logo.jpg?v=2&size=32'), '<head><link rel="icon" href="https://store.test/logo.jpg?v=2&amp;size=32"></head>');
  assert.equal(withStoreIcon('<head></head>', 'https://store.test/$logo.png'), '<head><link rel="icon" href="https://store.test/$logo.png"></head>');
  assert.ok(withStoreIcon(shell, 'https://store.test/"logo.png').includes('&quot;logo.png'));
});
