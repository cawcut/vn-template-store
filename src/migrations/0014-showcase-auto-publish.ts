import type { Migration } from "./types.js";

const migration: Migration = {
  id: "0014-showcase-auto-publish",
  up(db) {
    db.exec(`
      ALTER TABLE showcase_cache ADD COLUMN retry_after INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE showcase_cache ADD COLUMN retry_count INTEGER NOT NULL DEFAULT 0;
      DROP TRIGGER IF EXISTS showcase_cache_content;
      CREATE TRIGGER showcase_cache_content AFTER UPDATE OF version ON showcase_revision
      WHEN NEW.version != OLD.version
      BEGIN UPDATE showcase_cache SET epoch=epoch+1, retry_after=0, retry_count=0, last_error=NULL WHERE id=1; END;
    `);
  },
};
export default migration;
