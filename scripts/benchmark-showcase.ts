import { mkdtempSync, rmSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { openDatabase } from "../src/db.js";
import { buildServer } from "../src/server.js";

// Disposable capacity fixture: no account, credentials, user media or live database.
const size = Number(process.argv[2] ?? 1000);
if (![1000, 10000].includes(size)) throw new Error("Use 1000 or 10000");
const folder = mkdtempSync(path.join(tmpdir(), "vn-static-capacity-"));
const db = openDatabase(folder);
const categories = size === 1000 ? 50 : 100;
const collections = size === 1000 ? 100 : 500;
try {
  db.transaction(() => {
    const category = db.prepare(
      "INSERT INTO category(name,created_at,updated_at) VALUES(?,?,?)",
    );
    for (let i = 1; i <= categories; i++)
      category.run(`Category ${i}`, "2026-12-11", "2026-12-11");
    const template = db.prepare(
      "INSERT INTO template(uuid,title,description,tags,category_id,creation_type,raw_param,created_at,updated_at) VALUES(?,?,?,?,?,1,'{}',?,?)",
    );
    for (let i = 1; i <= size; i++)
      template.run(
        `benchmark-${i}`,
        `Template ${i}`,
        "Capacity fixture.",
        JSON.stringify([`topic-${i % collections}`]),
        (i % categories) + 1,
        "2026-12-11",
        "2026-12-11",
      );
    const collection = db.prepare(
      "INSERT INTO collection(uuid,name,keyword,created_at,updated_at) VALUES(?,?,?,?,?)",
    );
    for (let i = 0; i < collections; i++)
      collection.run(
        `collection-${i}`,
        `Collection ${i}`,
        `topic-${i}`,
        "2026-12-11",
        "2026-12-11",
      );
  })();
} finally {
  db.close();
}
const app = await buildServer({
  env: {
    DATA_DIR: folder,
    STORE_NAME: "Capacity Fixture",
    PUBLIC_URL: "https://capacity.example.test",
  },
  logger: false,
});
function disk(folder: string): { files: number; bytes: number } {
  let files = 0,
    bytes = 0;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const name = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      const child = disk(name);
      files += child.files;
      bytes += child.bytes;
    } else {
      files++;
      bytes += statSync(name).size;
    }
  }
  return { files, bytes };
}
try {
  const start = performance.now();
  const result = await app.inject("/en/");
  const elapsed = performance.now() - start;
  const status = (await app.inject("/showcase-status")).json();
  console.log(
    JSON.stringify({
      templates: size,
      collections,
      categories,
      status: result.statusCode,
      elapsedMs: Math.round(elapsed),
      disk: disk(path.join(folder, "showcase")),
      parentRss: process.memoryUsage().rss,
      publish: status,
    }),
  );
  const editDb = openDatabase(folder);
  editDb
    .prepare("UPDATE template SET title='Updated capacity template' WHERE id=1")
    .run();
  editDb.close();
  const incrementalStart = performance.now();
  await app.inject("/en/");
  let updated = (await app.inject("/showcase-status")).json();
  while (
    updated.version === status.version &&
    performance.now() - incrementalStart < 180000
  ) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    updated = (await app.inject("/showcase-status")).json();
  }
  console.log(
    JSON.stringify({
      phase: "incremental",
      templates: size,
      elapsedMs: Math.round(performance.now() - incrementalStart),
      disk: disk(path.join(folder, "showcase")),
      publish: updated,
    }),
  );
} finally {
  await app.close();
  rmSync(folder, { recursive: true, force: true });
}
