import type { Migration } from "./types.js";

// Some databases applied this migration before last_attempted_at was included
// in 0013. Keep its ID registered and support either version of that schema.
const migration: Migration = {
  id: "0015-file-gc-attempt",
  up(db) {
    const columns = db.pragma("table_info(file_gc)") as { name: string }[];
    if (!columns.some(({ name }) => name === "last_attempted_at")) {
      db.exec("ALTER TABLE file_gc ADD COLUMN last_attempted_at TEXT");
    }
  },
};

export default migration;
