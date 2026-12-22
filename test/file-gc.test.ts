import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import test, { type TestContext } from "node:test";
import Database from "better-sqlite3";
import { migrations } from "../src/migrations/index.js";
import { runMigrations } from "../src/migrations/run.js";
import { openDatabase } from "../src/db.js";
import {
  DETACHED_FILE_GRACE_MS,
  TEMP_FILE_GRACE_MS,
  sweepOrphanedFiles,
} from "../src/file-gc.js";
import {
  insertFile,
  getFileByUniqueId,
  UPLOAD_STATUS,
  servableFileExists,
} from "../src/media.js";
import { LocalStorage } from "../src/storage.js";

function fixture(t: TestContext) {
  const dir = mkdtempSync(path.join(tmpdir(), "file-gc-"));
  const db = openDatabase(dir);
  const storage = new LocalStorage(dir);
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const file = (id: string, name = `${id}.jpg`) => {
    insertFile(db, {
      uniqueId: id,
      path: name,
      mediaType: 1,
      md5: id,
      uploadStatus: UPLOAD_STATUS.SUCCESS,
      uploadToken: "token",
      size: 4,
    });
    writeFileSync(path.join(dir, "files", name), "data");
    return getFileByUniqueId(db, id)!.id;
  };
  const job = (name: string) =>
    db.prepare("SELECT * FROM file_gc WHERE path=?").get(name) as {
      ever_referenced: number;
      orphaned_at: string | null;
      deletion_started_at: string | null;
      purged_at: string | null;
      last_error: string | null;
    };
  const template = (uuid: string, cover: number) =>
    Number(
      db
        .prepare(
          `INSERT INTO template(uuid,cover_file_id,raw_param,created_at,updated_at,status)
    VALUES(?,?,'{}','2026-01-01','2026-01-01','unlisted')`,
        )
        .run(uuid, cover).lastInsertRowid,
    );
  const collection = (uuid: string, banner: number) =>
    Number(
      db
        .prepare(
          `INSERT INTO collection(uuid,name,keyword,banner_file_id,created_at,updated_at)
    VALUES(?,?,?,?,'2026-01-01','2026-01-01')`,
        )
        .run(uuid, uuid, uuid, banner).lastInsertRowid,
    );
  const sweep = (now: number) => sweepOrphanedFiles(db, storage, dir, now);
  return { dir, db, storage, file, job, template, collection, sweep };
}

test("unsaved completed uploads are reclaimed after 24 hours, including staging leftovers", async (t) => {
  const f = fixture(t);
  f.file("cancelled");
  const since = Date.parse(f.job("cancelled.jpg").orphaned_at!);
  mkdirSync(path.join(f.dir, "uploads", "cancelled"));
  writeFileSync(path.join(f.dir, "uploads", "cancelled", "whole"), "partial");
  assert.equal((await f.sweep(since + TEMP_FILE_GRACE_MS - 1)).deleted, 0);
  assert.equal((await f.sweep(since + TEMP_FILE_GRACE_MS)).deleted, 1);
  assert.equal(existsSync(path.join(f.dir, "files", "cancelled.jpg")), false);
  assert.equal(existsSync(path.join(f.dir, "uploads", "cancelled")), false);
  assert.ok(f.job("cancelled.jpg").purged_at);
  assert.equal(getFileByUniqueId(f.db, "cancelled"), undefined);
  assert.equal(servableFileExists(f.db, "cancelled.jpg"), false);
  assert.equal((await f.sweep(since + TEMP_FILE_GRACE_MS + 1)).deleted, 0);
});

test("a reference attached then removed between sweeps receives the seven-day grace", async (t) => {
  const f = fixture(t);
  const old = f.file("old");
  const replacement = f.file("replacement");
  const id = f.template("template", old);
  assert.equal(f.job("old.jpg").orphaned_at, null);
  f.db
    .prepare("UPDATE template SET cover_file_id=? WHERE id=?")
    .run(replacement, id);
  assert.equal(f.job("old.jpg").ever_referenced, 1);
  const since = Date.parse(f.job("old.jpg").orphaned_at!);
  assert.equal((await f.sweep(since + DETACHED_FILE_GRACE_MS - 1)).deleted, 0);
  assert.equal((await f.sweep(since + DETACHED_FILE_GRACE_MS)).deleted, 1);
  assert.equal(existsSync(path.join(f.dir, "files", "replacement.jpg")), true);
  f.db
    .prepare("UPDATE template SET deleted_at=? WHERE id=?")
    .run(new Date().toISOString(), id);
  assert.ok(f.job("replacement.jpg").orphaned_at);
});

test("shared paths survive until all live resources release every alias, including unlisted templates", async (t) => {
  const f = fixture(t);
  const first = f.file("first", "shared.jpg");
  const alias = f.file("alias", "shared.jpg");
  const template = f.template("template", first);
  const collection = f.collection("collection", alias);
  f.db
    .prepare("UPDATE template SET deleted_at='2026-01-01' WHERE id=?")
    .run(template);
  assert.equal(f.job("shared.jpg").orphaned_at, null);
  assert.equal(
    (await f.sweep(Date.now() + DETACHED_FILE_GRACE_MS * 2)).deleted,
    0,
  );
  f.db
    .prepare("UPDATE collection SET deleted_at='2026-01-01' WHERE id=?")
    .run(collection);
  const since = Date.parse(f.job("shared.jpg").orphaned_at!);
  assert.equal((await f.sweep(since + DETACHED_FILE_GRACE_MS)).deleted, 1);
  assert.equal(getFileByUniqueId(f.db, "first"), undefined);
  assert.equal(getFileByUniqueId(f.db, "alias"), undefined);
});

test("AI packages, VNT, previews, music, category URLs, hidden banners and presentation URLs protect files", async (t) => {
  const f = fixture(t);
  const files = [
    "vnt",
    "ai",
    "preview",
    "music",
    "icon",
    "banner",
    "logo",
    "seo",
  ].map((name) => f.file(name));
  const template = f.template("template", files[0]);
  f.db
    .prepare(
      "UPDATE template SET vnt_file_id=?,ai_zip_file_id=?,preview_file_id=? WHERE id=?",
    )
    .run(files[0], files[1], files[2], template);
  f.db
    .prepare(
      "INSERT INTO template_music(template_id,file_id,position) VALUES(?,?,0)",
    )
    .run(template, files[3]);
  f.db
    .prepare(
      `INSERT INTO category(name,icon,created_at,updated_at) VALUES('Category','https://old-cdn.test/icon.jpg','2026-01-01','2026-01-01')`,
    )
    .run();
  f.db
    .prepare(
      `INSERT INTO banner(title,image_file_id,target_type,target_id,visible,created_at,updated_at)
    VALUES('Banner',?,'template',?,0,'2026-01-01','2026-01-01')`,
    )
    .run(files[5], template);
  f.db.prepare("UPDATE showcase_presentation SET content=?").run(
    JSON.stringify({
      logo: "https://cdn.test/logo.jpg",
      seo: { home: { image: "https://cdn.test/seo.jpg" } },
    }),
  );
  const later = Date.now() + DETACHED_FILE_GRACE_MS * 2;
  assert.equal((await f.sweep(later)).deleted, 0);
  f.db
    .prepare("UPDATE template SET deleted_at='2026-01-01' WHERE id=?")
    .run(template);
  assert.ok(f.job("music.jpg").orphaned_at);
  assert.equal((await f.sweep(later)).deleted, 4);
  assert.equal(f.job("logo.jpg").purged_at, null);
});

test("storage failures remain fenced and retryable; one failure does not block other jobs", async (t) => {
  const f = fixture(t);
  const id = f.file("a-fail");
  f.file("b-ok");
  const real = f.storage.remove.bind(f.storage);
  f.storage.remove = async (name) => {
    if (name === "a-fail.jpg") throw new Error("storage offline");
    await real(name);
  };
  const later = Date.now() + TEMP_FILE_GRACE_MS + 1000;
  assert.deepEqual(await f.sweep(later), {
    deleted: 1,
    failed: 1,
    snapshotsChanged: false,
  });
  assert.match(f.job("a-fail.jpg").last_error!, /offline/);
  assert.ok(f.job("a-fail.jpg").deletion_started_at);
  assert.throws(() => f.template("late", id), /being reclaimed/);
  assert.throws(() => f.collection("late", id), /being reclaimed/);
  assert.throws(
    () =>
      f.db
        .prepare("UPDATE showcase_presentation SET content=?")
        .run('{"logo":"https://cdn.test/a-fail.jpg"}'),
    /being reclaimed/,
  );
  f.storage.remove = real;
  assert.equal((await f.sweep(later + 1)).deleted, 1);
  assert.equal(f.job("a-fail.jpg").last_error, null);
});

function snapshot(
  dir: string,
  version: string,
  urls: string[],
  publish = false,
) {
  const root = path.join(dir, "showcase");
  const folder = path.join(root, version);
  mkdirSync(folder, { recursive: true });
  const manifest = {
    version,
    encoding: "gzip",
    pages: { "/templates": { file: "page" } },
  };
  writeFileSync(
    path.join(folder, "page.json.gz"),
    gzipSync(JSON.stringify({ resources: { urls } })),
  );
  writeFileSync(path.join(folder, "manifest.json"), JSON.stringify(manifest));
  if (publish)
    writeFileSync(path.join(root, "manifest.json"), JSON.stringify(manifest));
}

test("current and retained snapshots protect files until their artifacts stop referencing them", async (t) => {
  const f = fixture(t);
  f.file("current");
  f.file("previous");
  snapshot(f.dir, "1-100", ["https://cdn.test/previous.jpg"]);
  snapshot(f.dir, "2-200", ["https://cdn.test/current.jpg"], true);
  const now = Date.now() + DETACHED_FILE_GRACE_MS * 2;
  assert.equal((await f.sweep(now)).deleted, 0);
  assert.equal(f.job("previous.jpg").orphaned_at, null);
  rmSync(path.join(f.dir, "showcase", "1-100"), { recursive: true });
  snapshot(f.dir, "2-200", [], true);
  assert.equal((await f.sweep(now + 1)).deleted, 0);
  assert.equal((await f.sweep(now + 1 + DETACHED_FILE_GRACE_MS)).deleted, 2);
});

test("a malformed snapshot or missing published artifact prevents physical deletion", async (t) => {
  const f = fixture(t);
  f.file("keep");
  snapshot(f.dir, "1-100", [], true);
  rmSync(path.join(f.dir, "showcase", "1-100", "page.json.gz"));
  await assert.rejects(f.sweep(Date.now() + TEMP_FILE_GRACE_MS + 1000));
  assert.equal(f.job("keep.jpg").deletion_started_at, null);
  assert.equal(existsSync(path.join(f.dir, "files", "keep.jpg")), true);
});

test("an active publisher defers GC", async (t) => {
  const f = fixture(t);
  f.file("keep");
  const now = Date.now() + TEMP_FILE_GRACE_MS + 1000;
  f.db
    .prepare(
      "UPDATE showcase_cache SET owner='publisher',lease_until=? WHERE id=1",
    )
    .run(now + 1000);
  assert.equal((await f.sweep(now)).deleted, 0);
  f.db
    .prepare("UPDATE showcase_cache SET owner=NULL,lease_until=0 WHERE id=1")
    .run();
  assert.equal((await f.sweep(now + 1001)).deleted, 1);
});

test("local object deletion is idempotent and refuses traversal", async (t) => {
  const f = fixture(t);
  f.file("remove");
  await f.storage.remove("remove.jpg");
  await f.storage.remove("remove.jpg");
  for (const name of ["../store.db", "..", ".", "/tmp/file", "folder/file"])
    await assert.rejects(f.storage.remove(name), /Invalid stored file name/);
  assert.equal(existsSync(path.join(f.dir, "store.db")), true);
});

test("a newly published manifest stops remaining deletion claims in that sweep", async (t) => {
  const f = fixture(t);
  f.file("a-first");
  f.file("b-protected");
  snapshot(f.dir, "1-100", [], true);
  const remove = f.storage.remove.bind(f.storage);
  f.storage.remove = async (name) => {
    await remove(name);
    if (name === "a-first.jpg")
      snapshot(f.dir, "2-200", ["https://cdn.test/b-protected.jpg"], true);
  };
  const now = Date.now() + TEMP_FILE_GRACE_MS + 1000;
  assert.deepEqual(await f.sweep(now), {
    deleted: 1,
    failed: 0,
    snapshotsChanged: true,
  });
  assert.equal(f.job("b-protected.jpg").deletion_started_at, null);
  assert.equal((await f.sweep(now + 1)).deleted, 0);
});

test("deletion claims fence references from another database connection and survive reopening", async (t) => {
  const f = fixture(t);
  const id = f.file("claimed");
  const other = openDatabase(f.dir);
  try {
    f.storage.remove = async () => {
      assert.throws(
        () =>
          other
            .prepare(
              `INSERT INTO template(uuid,cover_file_id,raw_param,created_at,updated_at)
        VALUES('racing',?,'{}','2026-01-01','2026-01-01')`,
            )
            .run(id),
        /being reclaimed/,
      );
      throw new Error("offline");
    };
    const now = Date.now() + TEMP_FILE_GRACE_MS + 1000;
    assert.equal((await f.sweep(now)).failed, 1);
    const storage = new LocalStorage(f.dir);
    assert.equal(
      (await sweepOrphanedFiles(other, storage, f.dir, now + 1)).deleted,
      1,
    );
    assert.ok(f.job("claimed.jpg").purged_at);
  } finally {
    other.close();
  }
});

test("migration grants legacy orphan paths a fresh seven-day grace and preserves live references", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "file-gc-upgrade-"));
  const db = new Database(path.join(dir, "store.db"));
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const fileGcMigration = migrations.findIndex(({ id }) => id === "0013-file-gc");
  assert.ok(fileGcMigration > 0);
  runMigrations(db, migrations.slice(0, fileGcMigration));
  const storage = new LocalStorage(dir);
  for (const id of ["legacy-orphan", "legacy-live"]) {
    insertFile(db, {
      uniqueId: id,
      path: `${id}.jpg`,
      mediaType: 1,
      md5: id,
      uploadStatus: UPLOAD_STATUS.SUCCESS,
      uploadToken: "token",
      size: 4,
    });
    db.prepare(
      "UPDATE file SET created_at=?,updated_at=? WHERE unique_id=?",
    ).run("2020-01-01", "2020-01-01", id);
    writeFileSync(path.join(dir, "files", `${id}.jpg`), "data");
  }
  db.prepare(
    `INSERT INTO template(uuid,cover_file_id,raw_param,created_at,updated_at)
    VALUES('legacy',?,'{}','2020-01-01','2020-01-01')`,
  ).run(getFileByUniqueId(db, "legacy-live")!.id);
  runMigrations(db);
  const job = db
    .prepare(
      "SELECT ever_referenced, orphaned_at FROM file_gc WHERE path='legacy-orphan.jpg'",
    )
    .get() as { ever_referenced: number; orphaned_at: string };
  assert.equal(job.ever_referenced, 1);
  const since = Date.parse(job.orphaned_at);
  assert.ok(since > Date.now() - 60_000);
  assert.equal(
    (await sweepOrphanedFiles(db, storage, dir, since + TEMP_FILE_GRACE_MS))
      .deleted,
    0,
  );
  assert.equal(
    (await sweepOrphanedFiles(db, storage, dir, since + DETACHED_FILE_GRACE_MS))
      .deleted,
    1,
  );
  assert.equal(existsSync(path.join(dir, "files", "legacy-live.jpg")), true);
});

test("deduplicated reuse refreshes the grace period and stale candidates are not deleted", async (t) => {
  const f = fixture(t);
  const original = f.file("original", "reused.jpg");
  const id = f.template("temporary-reference", original);
  f.db
    .prepare("UPDATE template SET deleted_at='2026-01-01' WHERE id=?")
    .run(id);
  f.db
    .prepare(
      "UPDATE file_gc SET orphaned_at='2020-01-01' WHERE path='reused.jpg'",
    )
    .run();
  f.file("new-alias", "reused.jpg");
  const since = Date.parse(f.job("reused.jpg").orphaned_at!);
  assert.ok(since > Date.now() - 60_000);
  assert.equal((await f.sweep(since + TEMP_FILE_GRACE_MS)).deleted, 0);
  assert.equal((await f.sweep(since + DETACHED_FILE_GRACE_MS)).deleted, 1);
});

test("unfinished uploads are left for expiry cleanup, not reclaimed as completed objects", async (t) => {
  const f = fixture(t);
  insertFile(f.db, {
    uniqueId: "pending",
    size: 4,
    path: "pending.vnt",
    mediaType: 11,
    md5: "",
    uploadStatus: UPLOAD_STATUS.INIT,
    uploadToken: "token",
  });
  f.db.prepare("UPDATE file_gc SET orphaned_at='2020-01-01'").run();
  assert.equal((await f.sweep(Date.now())).deleted, 0);
  assert.equal(f.job("pending.vnt").deletion_started_at, null);
});

test("bounded batches process new jobs before repeatedly failing old jobs", async (t) => {
  const f = fixture(t);
  for (let index = 0; index <= 100; index++)
    f.file(String(index).padStart(3, "0"));
  const remove = f.storage.remove.bind(f.storage);
  f.storage.remove = async (name) => {
    if (name !== "100.jpg") throw new Error("retry later");
    await remove(name);
  };
  const now = Date.now() + TEMP_FILE_GRACE_MS + 1000;
  assert.equal((await f.sweep(now)).failed, 100);
  assert.equal(f.job("100.jpg").deletion_started_at, null);
  assert.equal((await f.sweep(now + 1)).deleted, 1);
});
