import type { Migration } from "./types.js";
const migration: Migration = {
  id: "0016-collection-long-description",
  up(db) {
    db.exec(`ALTER TABLE collection ADD COLUMN long_description TEXT NOT NULL DEFAULT '';
      CREATE TRIGGER showcase_collection_long_description AFTER UPDATE OF long_description ON collection
      BEGIN UPDATE showcase_revision SET version=version+1 WHERE id=1; END;
      UPDATE showcase_revision SET version=version+1 WHERE id=1;`);
  },
};
export default migration;
