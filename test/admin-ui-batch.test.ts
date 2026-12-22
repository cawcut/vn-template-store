import assert from 'node:assert/strict';
import test from 'node:test';
import { runAdminBatches } from '../web/src/pages/admin/api/batch.js';

test('UI batches send selected IDs together and retain only failed transactions for retry', async () => {
  const ids = Array.from({ length: 101 }, (_, index) => index + 1);
  const calls: number[][] = [];
  const failed = await runAdminBatches(ids, 50, async (batch) => {
    calls.push(batch);
    if (batch.includes(60)) throw new Error('Batch rejected');
  });
  assert.deepEqual(calls, [
    ids.slice(0, 50),
    ids.slice(50, 100),
    ids.slice(100),
  ]);
  assert.deepEqual(failed, ids.slice(50, 100));
  const retry: number[][] = [];
  assert.deepEqual(
    await runAdminBatches(failed, 50, async (batch) => {
      retry.push(batch);
    }),
    [],
  );
  assert.deepEqual(retry, [ids.slice(50, 100)]);
});
