import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import { migrations } from '../src/migrations/index.js';
import { runMigrations } from '../src/migrations/run.js';

test('banner migration preserves existing collections and is applied once', () => {
  const db = new Database(':memory:');
  try {
    runMigrations(
      db,
      migrations.filter((migration) => migration.id < '0004-banners'),
    );
    db.prepare(
      `INSERT INTO collection(uuid,name,keyword,created_at,updated_at) VALUES('kept','Existing','existing','now','now')`,
    ).run();
    assert.deepEqual(runMigrations(db, migrations.filter(migration => migration.id <= '0004-banners')), ['0004-banners']);
    assert.deepEqual(db.prepare('SELECT name,keyword FROM collection').get(), {
      name: 'Existing',
      keyword: 'existing',
    });
    const columns = (
      db.pragma('table_info(banner)') as Array<{ name: string }>
    ).map((column) => column.name);
    for (const field of [
      'image_file_id',
      'target_type',
      'target_id',
      'visible',
      'sort_order',
      'deleted_at',
    ])
      assert(columns.includes(field));
    assert.deepEqual(runMigrations(db, migrations.filter(migration => migration.id <= '0004-banners')), []);
  } finally {
    db.close();
  }
});
