import assert from 'node:assert/strict';
import test from 'node:test';

import Database from 'better-sqlite3';

import { migrations } from '../src/migrations/index.js';
import baseline from '../src/migrations/0001-baseline.js';
import categories from '../src/migrations/0002-categories.js';
import { runMigrations } from '../src/migrations/run.js';

function tableNames(db: Database.Database): string[] {
  return (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as Array<{ name: string }>).map(
    (row) => row.name,
  );
}

function columnNames(db: Database.Database, table: string): string[] {
  return (db.pragma(`table_info(${table})`) as Array<{ name: string }>).map((column) => column.name);
}

test('a new database gets the template, file and setting tables', () => {
  const db = new Database(':memory:');
  const ran = runMigrations(db);
  assert.deepEqual(ran, migrations.map((migration) => migration.id));
  const tables = tableNames(db);
  for (const table of ['template', 'file', 'setting', 'category', 'collection', 'collection_template', 'schema_migrations']) {
    assert.ok(tables.includes(table), `missing table ${table}`);
  }
});

test('every business table can be soft deleted', () => {
  const db = new Database(':memory:');
  runMigrations(db);
  for (const table of ['template', 'file', 'category', 'collection', 'collection_template']) {
    assert.ok(columnNames(db, table).includes('deleted_at'), `${table} has no deleted_at`);
  }
});

test('the template table carries the fields the app and showcase need', () => {
  const db = new Database(':memory:');
  runMigrations(db);
  const columns = columnNames(db, 'template');
  for (const column of ['uuid', 'title', 'description', 'tags', 'category_id', 'apply_num', 'status', 'raw_param', 'vnt_file_id', 'cover_file_id', 'preview_file_id']) {
    assert.ok(columns.includes(column), `template has no ${column}`);
  }
});

test('running again applies nothing and keeps the data', () => {
  const db = new Database(':memory:');
  runMigrations(db);
  db.prepare("INSERT INTO setting (id, store_name, updated_at) VALUES (1, 'My store', '2026-12-03T00:00:00.000Z')").run();
  assert.deepEqual(runMigrations(db), []);
  assert.equal((db.prepare('SELECT store_name FROM setting WHERE id = 1').get() as { store_name: string }).store_name, 'My store');
});

test('refuses a database migrated by a newer build', () => {
  const db = new Database(':memory:');
  runMigrations(db);
  db.prepare("INSERT INTO schema_migrations (id, applied_at) VALUES ('9999-from-the-future', '2026-12-03T00:00:00.000Z')").run();
  assert.throws(() => runMigrations(db), /9999-from-the-future/);
});

test('0002 keeps existing templates and makes them uncategorized', () => {
  const db = new Database(':memory:');
  runMigrations(db, [baseline]);
  const now = '2026-12-01T00:00:00.000Z';
  db.prepare(
    `INSERT INTO file (unique_id, media_type, path, md5, upload_status, upload_token, created_at, updated_at)
     VALUES ('f1', 11, 'f1.vnt', 'm', 1, 't', ?, ?)`,
  ).run(now, now);
  db.prepare(
    `INSERT INTO template (uuid, title, tags, category_id, apply_num, vnt_file_id, raw_param, created_at, updated_at)
     VALUES ('u1', 'Kept', '["a"]', 'abcdef0123456789abcdef0123456789', 7, 1, '{}', ?, ?)`,
  ).run(now, now);

  assert.deepEqual(runMigrations(db, [baseline, categories]), ['0002-categories']);
  const row = db.prepare('SELECT title, tags, category_id, apply_num, vnt_file_id FROM template WHERE uuid = ?').get('u1');
  assert.deepEqual(row, { title: 'Kept', tags: '["a"]', category_id: null, apply_num: 7, vnt_file_id: 1 });
  assert.ok(tableNames(db).includes('category'));
});

test('0003 adds collections next to existing templates and categories', () => {
  const db = new Database(':memory:');
  runMigrations(db, migrations.filter((migration) => migration.id < '0003-collections'));
  const now = '2026-12-01T00:00:00.000Z';
  db.prepare("INSERT INTO category (name, created_at, updated_at) VALUES ('Travel', ?, ?)").run(now, now);
  db.prepare(
    `INSERT INTO file (unique_id, media_type, path, md5, upload_status, upload_token, created_at, updated_at)
     VALUES ('f1', 11, 'f1.vnt', 'm', 1, 't', ?, ?)`,
  ).run(now, now);
  db.prepare(
    `INSERT INTO template (uuid, title, tags, category_id, vnt_file_id, raw_param, created_at, updated_at)
     VALUES ('u1', 'Kept', '["christmas"]', 1, 1, '{}', ?, ?)`,
  ).run(now, now);

  assert.deepEqual(runMigrations(db, migrations.filter(migration => migration.id <= '0003-collections')), ['0003-collections']);
  assert.equal((db.prepare('SELECT name FROM category').get() as { name: string }).name, 'Travel');
  assert.deepEqual(db.prepare('SELECT title, tags, category_id FROM template').get(), { title: 'Kept', tags: '["christmas"]', category_id: 1 });
  for (const column of ['uuid', 'name', 'keyword', 'description', 'cover_file_id', 'banner_file_id', 'sort_order', 'visible', 'featured']) {
    assert.ok(columnNames(db, 'collection').includes(column), `collection has no ${column}`);
  }
  for (const column of ['collection_id', 'template_id', 'sort_order']) {
    assert.ok(columnNames(db, 'collection_template').includes(column), `collection_template has no ${column}`);
  }
});

test('0007 lets a template go without a VNT and keeps existing templates and collection order', () => {
  const db = new Database(':memory:');
  // As in production (src/db.ts): the rebuild must not trip the collection_template reference.
  db.pragma('foreign_keys = ON');
  runMigrations(db, migrations.filter((migration) => migration.id < '0007-template-files'));
  const now = '2026-12-01T00:00:00.000Z';
  db.prepare(
    `INSERT INTO file (unique_id, media_type, path, md5, upload_status, upload_token, created_at, updated_at)
     VALUES ('f1', 11, 'f1.vnt', 'm', 1, 't', ?, ?)`,
  ).run(now, now);
  db.prepare(
    `INSERT INTO template (uuid, title, tags, apply_num, vnt_file_id, raw_param, status, created_at, updated_at)
     VALUES ('u1', 'Kept', '["christmas"]', 3, 1, '{"a":1}', 'unlisted', ?, ?)`,
  ).run(now, now);
  db.prepare("INSERT INTO collection (uuid, name, keyword, created_at, updated_at) VALUES ('c1', 'Xmas', 'christmas', ?, ?)").run(now, now);
  db.prepare('INSERT INTO collection_template (collection_id, template_id, sort_order, created_at, updated_at) VALUES (1, 1, 5, ?, ?)').run(
    now,
    now,
  );

  assert.deepEqual(runMigrations(db, migrations.filter(migration => migration.id <= '0007-template-files')), ['0007-template-files']);
  assert.deepEqual(db.prepare('SELECT id, title, apply_num, vnt_file_id, ai_zip_file_id, raw_param, status FROM template').get(), {
    id: 1,
    title: 'Kept',
    apply_num: 3,
    vnt_file_id: 1,
    ai_zip_file_id: null,
    raw_param: '{"a":1}',
    status: 'unlisted',
  });
  assert.deepEqual(db.prepare('SELECT template_id, sort_order FROM collection_template').get(), { template_id: 1, sort_order: 5 });
  // Existing categories take any creation_type.
  assert.ok(columnNames(db, 'category').includes('creation_type'));
  assert.equal(db.pragma('foreign_keys', { simple: true }), 1);

  // A music template: no VNT, its uploaded music in template_music.
  db.prepare(
    `INSERT INTO file (unique_id, media_type, path, md5, upload_status, upload_token, created_at, updated_at)
     VALUES ('f2', 4, 'f2.m4a', 'm2', 1, 't', ?, ?)`,
  ).run(now, now);
  db.prepare(
    `INSERT INTO template (uuid, creation_type, raw_param, created_at, updated_at) VALUES ('u2', 2, '{}', ?, ?)`,
  ).run(now, now);
  db.prepare('INSERT INTO template_music (template_id, file_id, position) VALUES (2, 2, 0)').run();
  assert.throws(() => db.prepare('INSERT INTO template_music (template_id, file_id, position) VALUES (99, 2, 0)').run(), /FOREIGN KEY/);
  assert.throws(() => db.prepare('INSERT INTO collection_template (collection_id, template_id, sort_order, created_at, updated_at) VALUES (1, 99, 1, ?, ?)').run(now, now), /FOREIGN KEY/);
});

for (const hasAttemptColumn of [false, true]) {
  test(`file GC attempt migration upgrades legacy schema with existing column=${hasAttemptColumn}`, () => {
    const db = new Database(':memory:');
    try {
      const previous = migrations.filter(({ id }) => id !== '0015-file-gc-attempt');
      runMigrations(db, previous);
      if (!hasAttemptColumn) db.exec('ALTER TABLE file_gc DROP COLUMN last_attempted_at');
      db.prepare("INSERT INTO file_gc(path, ever_referenced, last_error) VALUES ('kept.vnt', 1, 'preserved')").run();
      assert.deepEqual(runMigrations(db), ['0015-file-gc-attempt']);
      assert.equal(columnNames(db, 'file_gc').filter((name) => name === 'last_attempted_at').length, 1);
      assert.deepEqual(db.prepare("SELECT path, ever_referenced, last_error FROM file_gc WHERE path='kept.vnt'").get(), {
        path: 'kept.vnt', ever_referenced: 1, last_error: 'preserved',
      });
      assert.deepEqual(runMigrations(db), []);
    } finally { db.close(); }
  });
}

test('databases that already recorded the file GC attempt migration reopen without losing content', () => {
  const db = new Database(':memory:');
  try {
    runMigrations(db, migrations.filter(({ id }) => id !== '0015-file-gc-attempt'));
    db.prepare("INSERT INTO schema_migrations(id, applied_at) VALUES ('0015-file-gc-attempt', '2026-12-16T00:00:00.000Z')").run();
    db.prepare("INSERT INTO setting(id, store_name, updated_at) VALUES (1, 'Keep Store', '2026-12-16T00:00:00.000Z')").run();
    assert.deepEqual(runMigrations(db), []);
    assert.equal((db.prepare('SELECT store_name FROM setting WHERE id=1').get() as {store_name: string}).store_name, 'Keep Store');
    assert.equal((db.prepare("SELECT applied_at FROM schema_migrations WHERE id='0015-file-gc-attempt'").get() as {applied_at: string}).applied_at, '2026-12-16T00:00:00.000Z');
  } finally { db.close(); }
});

test('0018 counts a workflow template\'s inputs file and intro files as live file references', () => {
  const db = new Database(':memory:');
  runMigrations(db);
  const now = '2026-12-01T00:00:00.000Z';
  const addFile = db.prepare(
    `INSERT INTO file (unique_id, media_type, path, md5, upload_status, upload_token, created_at, updated_at)
     VALUES (?, ?, ?, 'm', 1, 't', ?, ?)`,
  );
  for (const [uid, type, name] of [['c', 1, 'c.jpg'], ['i', 10033, 'i.json'], ['v', 3, 'v.mp4']] as const) addFile.run(uid, type, name, now, now);
  const fileId = (uid: string) => (db.prepare('SELECT id FROM file WHERE unique_id = ?').get(uid) as { id: number }).id;
  db.prepare(
    `INSERT INTO template (uuid, title, tags, creation_type, version, cover_file_id, workflow_inputs_file_id, public_workflow_id, raw_param, created_at, updated_at)
     VALUES ('w1', 'Workflow', '[]', 7, 2, ?, ?, 'wf-1', '{}', ?, ?)`,
  ).run(fileId('c'), fileId('i'), now, now);
  const templateId = (db.prepare("SELECT id FROM template WHERE uuid = 'w1'").get() as { id: number }).id;
  db.prepare('INSERT INTO template_intro_file (template_id, position, file_id) VALUES (?, 0, ?)').run(templateId, fileId('v'));

  const live = () => (db.prepare('SELECT path FROM live_file_reference ORDER BY path').all() as Array<{ path: string }>).map((row) => row.path);
  assert.deepEqual(live(), ['c.jpg', 'i.json', 'v.mp4']);
  const orphaned = (name: string) => (db.prepare('SELECT orphaned_at FROM file_gc WHERE path = ?').get(name) as { orphaned_at: string | null }).orphaned_at;
  assert.equal(orphaned('i.json'), null);
  assert.equal(orphaned('v.mp4'), null);

  db.prepare('DELETE FROM template_intro_file WHERE template_id = ?').run(templateId);
  assert.notEqual(orphaned('v.mp4'), null);
  db.prepare("UPDATE template SET deleted_at = ? WHERE id = ?").run(now, templateId);
  assert.deepEqual(live(), []);
  assert.notEqual(orphaned('i.json'), null);
});
