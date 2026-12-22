import type { Migration } from "./types.js";
const migration: Migration = {
  id: "0008-showcase",
  up(db) {
    db.exec(`
      CREATE TABLE showcase_revision (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL DEFAULT 1, removal INTEGER NOT NULL DEFAULT 0);
      INSERT INTO showcase_revision VALUES (1,1,0);
      CREATE TABLE showcase_slug (kind TEXT NOT NULL, resource_key TEXT NOT NULL, slug TEXT NOT NULL, PRIMARY KEY(kind,resource_key), UNIQUE(kind,slug));
      CREATE TABLE showcase_presentation (id INTEGER PRIMARY KEY CHECK(id=1), content TEXT NOT NULL DEFAULT '{}');
      INSERT INTO showcase_presentation VALUES(1,'{}');
    `);
    for (const [table, condition] of [
      [
        "template",
        "NEW.deleted_at IS NOT NULL OR (OLD.status='listed' AND NEW.status='unlisted')",
      ],
      [
        "category",
        "NEW.deleted_at IS NOT NULL OR (OLD.visible=1 AND NEW.visible=0)",
      ],
      [
        "collection",
        "NEW.deleted_at IS NOT NULL OR (OLD.visible=1 AND NEW.visible=0)",
      ],
    ])
      db.exec(
        `CREATE TRIGGER showcase_remove_${table} AFTER UPDATE ON ${table} WHEN ${condition} BEGIN UPDATE showcase_revision SET removal=removal+1 WHERE id=1; END;`,
      );
    const columns: Record<string, string[]> = {
      template: [
        "title",
        "description",
        "tags",
        "category_id",
        "status",
        "deleted_at",
        "cover_file_id",
        "preview_file_id",
        "duration",
        "clips",
        "pixel_width",
        "pixel_height",
        "creation_type",
      ],
      category: [
        "name",
        "icon",
        "visible",
        "deleted_at",
        "sort_order",
        "creation_type",
      ],
      collection: [
        "name",
        "keyword",
        "description",
        "visible",
        "featured",
        "deleted_at",
        "sort_order",
        "cover_file_id",
        "banner_file_id",
      ],
      collection_template: ["sort_order", "deleted_at"],
      banner: [],
      setting: ["store_name"],
      showcase_presentation: ["content"],
    };
    for (const [table, fields] of Object.entries(columns)) {
      for (const operation of ["INSERT", "DELETE", "UPDATE"]) {
        const event =
          operation === "UPDATE" && fields.length
            ? `UPDATE OF ${fields.join(",")}`
            : operation;
        db.exec(
          `CREATE TRIGGER showcase_${table}_${operation.toLowerCase()} AFTER ${event} ON ${table} BEGIN UPDATE showcase_revision SET version=version+1 WHERE id=1; END;`,
        );
      }
    }
  },
};
export default migration;
