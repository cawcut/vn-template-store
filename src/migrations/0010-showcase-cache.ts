import type { Migration } from "./types.js";

const migration: Migration = {
  id: "0010-showcase-cache",
  up(db) {
    db.exec(`
      CREATE TABLE showcase_cache (
        id INTEGER PRIMARY KEY CHECK (id=1),
        epoch INTEGER NOT NULL DEFAULT 0,
        nav_epoch INTEGER NOT NULL DEFAULT 0,
        owner TEXT,
        last_error TEXT,
        lease_until INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO showcase_cache (id) VALUES (1);
      CREATE TRIGGER showcase_cache_content AFTER UPDATE OF version ON showcase_revision
      WHEN NEW.version != OLD.version
      BEGIN UPDATE showcase_cache SET epoch=epoch+1 WHERE id=1; END;
    `);
  },
};
export default migration;
