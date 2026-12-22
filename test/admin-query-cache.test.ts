import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { createAdminQueryClient } from '../web/src/pages/admin/query/client.js';
import { adminQueryScope, queryKeys } from '../web/src/pages/admin/query/queryKeys.js';
import { CACHE_MAX_AGE, createAdminPersistence, type QueryStorage } from '../web/src/pages/admin/query/persistence.js';

const { QueryObserver, onlineManager } = createRequire(new URL('../web/package.json', import.meta.url))('@tanstack/react-query');
const scope = adminQueryScope('owner@example.test', 'https://store.test');
function memoryStorage() {
  const entries = new Map<string, unknown>();
  const storage: QueryStorage = {
    read: async key => structuredClone(entries.get(key)) as Awaited<ReturnType<QueryStorage['read']>>,
    write: async (key, value) => { entries.set(key, structuredClone(value)); },
    remove: async key => { entries.delete(key); },
  };
  return { entries, storage };
}

test('persistence restores only safe configuration from the current account', async () => {
  const client = createAdminQueryClient(), { entries, storage } = memoryStorage();
  try {
    client.setQueryData(queryKeys.settings.detail(scope), { store_name: 'Current' });
    client.setQueryData(queryKeys.presentation.detail(scope), { description: 'Fresh' });
    client.setQueryData(queryKeys.account.session(), { email: 'PRIVATE_ACCOUNT' });
    client.setQueryData(queryKeys.apiTokens.list(scope), { items: [{ token_prefix: 'PRIVATE_TOKEN_METADATA' }] });
    client.setQueryData(queryKeys.settings.detail('another-account'), { store_name: 'OTHER_ACCOUNT' });
    await client.getMutationCache().build(client, { mutationKey: queryKeys.account.password(scope), mutationFn: async () => 'SECRET_RESULT' }).execute({ password: 'SECRET_PASSWORD' });
    const persistence = createAdminPersistence(scope, client, storage);
    await persistence.flush();
    const restored = await persistence.persister.restoreClient();
    assert.equal(restored?.clientState.queries.length, 2);
    assert.deepEqual(restored?.clientState.mutations, []);
    const encoded = JSON.stringify([...entries.values()]);
    for (const secret of ['PRIVATE_ACCOUNT', 'PRIVATE_TOKEN_METADATA', 'OTHER_ACCOUNT', 'SECRET_RESULT', 'SECRET_PASSWORD']) assert.ok(!encoded.includes(secret));
  } finally { client.clear(); }
});

test('saving another query cannot extend the lifetime of an old configuration record', async () => {
  const client = createAdminQueryClient(), { storage } = memoryStorage();
  try {
    client.setQueryData(queryKeys.settings.detail(scope), { store_name: 'Old' }, { updatedAt: Date.now() - CACHE_MAX_AGE - 1 });
    client.setQueryData(queryKeys.presentation.detail(scope), { description: 'New' });
    const persistence = createAdminPersistence(scope, client, storage);
    await persistence.flush();
    const restored = await persistence.persister.restoreClient();
    assert.deepEqual(restored?.clientState.queries.map(query => query.queryKey), [queryKeys.presentation.detail(scope)]);
  } finally { client.clear(); }
});

test('writes evict old disk snapshots before submission and persist authoritative responses before returning', async () => {
  const client = createAdminQueryClient(), { storage } = memoryStorage(), key = queryKeys.settings.detail(scope);
  try {
    const persistence = createAdminPersistence(scope, client, storage);
    client.setQueryData(key, { store_name: 'Before' });
    await persistence.flush();
    await persistence.startWrite([key]);
    assert.equal((await persistence.persister.restoreClient())?.clientState.queries.length, 0);
    client.setQueryData(key, { store_name: 'After' });
    await persistence.flush();
    assert.equal((await persistence.persister.restoreClient())?.clientState.queries.length, 0, 'Pending writes cannot persist intermediate values');
    await persistence.finishWrite([key]);
    assert.deepEqual((await persistence.persister.restoreClient())?.clientState.queries[0].state.data, { store_name: 'After' });
  } finally { client.clear(); }
});

test('overlapping writes remain excluded until every writer has settled', async () => {
  const client = createAdminQueryClient(), { storage } = memoryStorage(), key = queryKeys.settings.detail(scope);
  try {
    const persistence = createAdminPersistence(scope, client, storage);
    client.setQueryData(key, { store_name: 'Saved' });
    await persistence.startWrite([key]); await persistence.startWrite([key]);
    await persistence.finishWrite([key]);
    assert.equal((await persistence.persister.restoreClient())?.clientState.queries.length, 0);
    await persistence.finishWrite([key]);
    assert.equal((await persistence.persister.restoreClient())?.clientState.queries.length, 1);
  } finally { client.clear(); }
});

test('logout rejects a late restoration and cannot repopulate its disk snapshot', async () => {
  const client = createAdminQueryClient(), { entries, storage } = memoryStorage();
  try {
    client.setQueryData(queryKeys.settings.detail(scope), { store_name: 'Before logout' });
    const persistence = createAdminPersistence(scope, client, storage);
    await persistence.flush();
    const stale = structuredClone([...entries.values()][0]);
    let finish!: (value: Awaited<ReturnType<QueryStorage['read']>>) => void;
    storage.read = () => new Promise(resolve => { finish = resolve; });
    const restoration = persistence.persister.restoreClient();
    await persistence.clear();
    finish(stale as Awaited<ReturnType<QueryStorage['read']>>);
    assert.equal(await restoration, undefined);
    await persistence.flush();
    assert.equal(entries.size, 0);
  } finally { client.clear(); }
});

test('unavailable IndexedDB does not fail configuration requests or completed saves', async () => {
  const client = createAdminQueryClient();
  const unavailable: QueryStorage = { read: async () => { throw Error('Denied'); }, write: async () => { throw Error('Denied'); }, remove: async () => { throw Error('Denied'); } };
  try {
    const persistence = createAdminPersistence(scope, client, unavailable);
    assert.equal(await persistence.persister.restoreClient(), undefined);
    await persistence.startWrite([queryKeys.settings.detail(scope)]);
    client.setQueryData(queryKeys.settings.detail(scope), { store_name: 'Saved on server' });
    await persistence.finishWrite([queryKeys.settings.detail(scope)]);
    assert.deepEqual(client.getQueryData(queryKeys.settings.detail(scope)), { store_name: 'Saved on server' });
  } finally { client.clear(); }
});

test('each visit revalidates cached data and offline queries execute instead of silently pausing', async () => {
  const client = createAdminQueryClient(), key = queryKeys.settings.detail(scope);
  let reads = 0;
  try {
    client.setQueryData(key, { store_name: 'Cached' });
    const options = { queryKey: key, queryFn: async () => { reads++; return { store_name: 'Latest' }; } };
    const first = new QueryObserver(client, options), stop = first.subscribe(() => {});
    await new Promise(resolve => setTimeout(resolve, 10));
    stop();
    const second = new QueryObserver(client, options), stopAgain = second.subscribe(() => {});
    await new Promise(resolve => setTimeout(resolve, 10));
    stopAgain();
    assert.equal(reads, 2, 'Entering again must fetch even with cached data');
    onlineManager.setOnline(false);
    let attempted = false;
    await assert.rejects(client.fetchQuery({ queryKey: queryKeys.softwareUpdate.detail(scope), queryFn: async () => { attempted = true; throw Error('Network Error'); } }), /Network Error/);
    assert.equal(attempted, true);
    assert.notEqual(client.getQueryState(queryKeys.softwareUpdate.detail(scope))?.fetchStatus, 'paused');
  } finally { onlineManager.setOnline(true); client.clear(); }
});
