import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { seedSettings } from "../src/settings.js";
import { openDatabase } from "../src/db.js";

test("early cache databases repair missing invalidation and invalidate stale snapshots", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "vn-cache-upgrade-"));
  let db = openDatabase(folder);
  seedSettings(db, "", "Initial store");
  try {
    db.exec(
      "DROP TRIGGER showcase_cache_content; DELETE FROM schema_migrations WHERE id='0012-showcase-cache-trigger'; UPDATE showcase_cache SET epoch=42 WHERE id=1;",
    );
    db.exec(
      'UPDATE showcase_presentation SET content=\'{"description":"Already saved description"}\' WHERE id=1',
    );
    assert.equal(
      (
        db.prepare("SELECT epoch FROM showcase_cache").get() as {
          epoch: number;
        }
      ).epoch,
      42,
    );
    db.close();
    db = openDatabase(folder);
    const epoch = () =>
      (
        db.prepare("SELECT epoch FROM showcase_cache").get() as {
          epoch: number;
        }
      ).epoch;
    assert.equal(epoch(), 43);
    assert.match(
      (
        db.prepare("SELECT content FROM showcase_presentation").get() as {
          content: string;
        }
      ).content,
      /Already saved description/,
    );
    db.exec(
      'UPDATE showcase_presentation SET content=\'{"description":"Updated description"}\' WHERE id=1',
    );
    assert.equal(epoch(), 44);
    db.exec("UPDATE setting SET store_name='Updated store' WHERE id=1");
    assert.equal(epoch(), 45);
    db.close();
    db = openDatabase(folder);
    assert.equal(epoch(), 45);
  } finally {
    if (db.open) db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
