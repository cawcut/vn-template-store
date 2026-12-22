import type { Migration } from "./types.js";

/** Early cache databases existed before revision invalidation was added. */
const migration: Migration = {
  id: "0012-showcase-cache-trigger",
  up(db) {
    db.exec(`
      CREATE TRIGGER IF NOT EXISTS showcase_cache_content
      AFTER UPDATE OF version ON showcase_revision
      WHEN NEW.version != OLD.version
      BEGIN UPDATE showcase_cache SET epoch=epoch+1 WHERE id=1; END;
      -- Existing snapshots may already be stale while reporting matching epochs.
      UPDATE showcase_cache SET epoch=epoch+1 WHERE id=1;
    `);
  },
};
export default migration;
