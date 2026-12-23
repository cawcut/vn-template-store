import type Database from "better-sqlite3";
import { slugify } from "./showcase-routes.js";

export function stableSlug(
  db: Database.Database,
  kind: string,
  key: string | number,
  title: string,
) {
  const read = () =>
    db
      .prepare("SELECT slug FROM showcase_slug WHERE kind=? AND resource_key=?")
      .get(kind, String(key)) as { slug: string } | undefined;
  const previous = read();
  if (previous) return previous.slug;
  // The API and publisher can discover a resource concurrently. Serialize only first registration.
  return db
    .transaction(() => {
      const existing = read();
      if (existing) return existing.slug;
      const candidate = availableSlug(db, kind, key, title);
      db.prepare(
        "INSERT INTO showcase_slug(kind,resource_key,slug) VALUES(?,?,?)",
      ).run(kind, String(key), candidate);
      return candidate;
    })
    .immediate();
}
export function slugInUse(db: Database.Database, kind: string, key: string | number, slug: string) {
  return Boolean(db.prepare(
    "SELECT 1 FROM showcase_slug WHERE kind=? AND slug=? AND resource_key<>?",
  ).get(kind, slug, String(key)));
}

export function availableSlug(db: Database.Database, kind: string, key: string | number, title: string) {
  const base = slugify(title);
  let candidate = base;
  for (let attempt = 0; slugInUse(db, kind, key, candidate); attempt++) {
    candidate = `${base}-${slugify(String(key))}${attempt ? `-${attempt}` : ""}`;
  }
  return candidate;
}

export const detailPath = (id: number, slug: string) =>
  `/template/${encodeURIComponent(slug)}/${id}`;
export const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );
export const safeJson = (value: unknown) =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

export { encodeTopicSegment } from "./showcase-routes.js";
