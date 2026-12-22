import assert from 'node:assert/strict';
import test from 'node:test';
import { createSearchDebounce } from '../web/src/hooks/searchDebounce.js';

test('rapid mixed-language input commits only the latest normalized API keyword', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const search = createSearchDebounce();
  const queries: string[] = [];
  const commit = (query: string) => queries.push(query);
  search.schedule('\u4eb2', commit);
  t.mock.timers.tick(200);
  search.schedule('  \u4eb2\u5b50 story  ', commit);
  t.mock.timers.tick(299);
  assert.deepEqual(queries, []);
  t.mock.timers.tick(1);
  assert.deepEqual(queries, ['\u4eb2\u5b50 story']);
});

test('cancelling invalidates pending work and allows a fresh search', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const search = createSearchDebounce();
  const queries: string[] = [];
  const commit = (query: string) => queries.push(query);
  search.schedule('old keyword', commit);
  search.cancel();
  t.mock.timers.tick(1000);
  assert.deepEqual(queries, []);
  search.schedule('new keyword', commit);
  t.mock.timers.tick(300);
  assert.deepEqual(queries, ['new keyword']);
});
