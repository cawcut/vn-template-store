import { withStoreAnalytics, showcaseBuildHash } from '../src/showcase-build.js';
import assert from "node:assert/strict";
import test from "node:test";
import { openDatabase } from "../src/db.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { stableSlug, escapeHtml, safeJson } from "../src/showcase-paths.js";
import { SearchCache } from "../src/search-cache.js";
import { presentationSchema } from "../src/showcase-presentation.js";
import { loadConfig } from "../src/config.js";
import { existsSync } from "node:fs";

test("stable slugs survive renaming and avoid collisions", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "showcase-slugs-"));
  const db = openDatabase(folder);
  try {
    assert.equal(
      stableSlug(db, "template", 1, "Summer Travel"),
      "summer-travel",
    );
    assert.equal(stableSlug(db, "template", 1, "Changed"), "summer-travel");
    assert.equal(
      stableSlug(db, "template", 2, "Summer Travel"),
      "summer-travel-2",
    );
    assert.equal(stableSlug(db, "template", 3, ".. /"), "template");
  } finally {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
test("HTML and embedded JSON escape script termination", () => {
  assert.equal(escapeHtml('<script>"&'), "&lt;script&gt;&quot;&amp;");
  const data = { title: "</script><script>alert(1)</script>" };
  const serialized = safeJson(data);
  assert.ok(!serialized.includes("<"));
  assert.deepEqual(JSON.parse(serialized), data);
});

test("storefront analytics configuration accepts a GTM container ID or disables tracking", () => {
  assert.equal(loadConfig({}).gtmContainerId, undefined);
  assert.equal(loadConfig({ GTM_CONTAINER_ID: "disabled" }).gtmContainerId, undefined);
  assert.equal(loadConfig({ GTM_CONTAINER_ID: " GTM-EXAMPLE " }).gtmContainerId, "GTM-EXAMPLE");
  for (const invalid of ["G-EXAMPLE", "GTM-X&extra=1", "GTM-", "</script>"]) {
    assert.throws(() => loadConfig({ GTM_CONTAINER_ID: invalid }), /GTM_CONTAINER_ID/);
  }
});

test("changing the GTM setting regenerates storefront HTML and leaves Admin untagged", async (t) => {
  if (!existsSync("web/dist-ssr/entry-server.js")) {
    t.skip("Build the web SSR bundle before production artifact integration tests.");
    return;
  }
  const { buildServer } = await import("../src/server.js");
  const folder = mkdtempSync(path.join(tmpdir(), "showcase-analytics-"));
  const env = {
    DATA_DIR: folder,
    PUBLIC_URL: "https://store.example.test",
    SHOWCASE_PUBLIC_URL: "https://templates.example.test/kr",
  };
  const host = "https://www.googletagmanager.com/gtm.js";
  const versions = new Set<string>();
  try {
    for (const containerId of ["GTM-EXAMPLE", "GTM-OTHER", "disabled"]) {
      const app = await buildServer({
        env: { ...env, GTM_CONTAINER_ID: containerId },
        logger: false,
      });
      try {
        const home = await app.inject("/kr/");
        assert.equal(home.statusCode, 200);
        const version = home.headers["x-showcase-version"];
        assert.equal(typeof version, "string");
        versions.add(String(version));
        const search = await app.inject("/kr/search?q=example");
        assert.equal(search.statusCode, 200);
        for (const page of [home, search]) {
          if (containerId === "disabled") {
            assert.ok(!page.body.includes(host));
          } else {
            assert.equal(page.body.split(host).length, 2);
            assert.ok(page.body.includes(`${host}?id=${containerId}`));
            assert.ok(page.body.indexOf("window.dataLayer") < page.body.indexOf(host));
          }
        }
        const login = await app.inject("/login");
        assert.equal(login.statusCode, 200);
        assert.ok(!login.body.includes(host));
        const admin = await app.inject("/admin");
        assert.equal(admin.statusCode, 200);
        assert.ok(!admin.body.includes(host));
      } finally {
        await app.close();
      }
    }
    assert.equal(versions.size, 3);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
test("search cache avoids repeat loads, expires and bounds entries", () => {
  let time = 0,
    queries = 0;
  const cache = new SearchCache<number>(2, 100, () => time);
  const load = () => ++queries;
  assert.equal(cache.get("a", load), 1);
  assert.equal(cache.get("a", load), 1);
  assert.equal(queries, 1);
  cache.get("b", load);
  cache.get("c", load);
  assert.equal(cache.get("a", load), 4);
  time = 101;
  assert.equal(cache.get("a", load), 5);
  cache.clear();
  assert.equal(cache.get("a", load), 6);
  assert.throws(() =>
    cache.get("failure", () => {
      throw new Error("failed");
    }),
  );
  assert.equal(cache.get("failure", load), 7);
});
test("presentation rejects unsafe links and private fields", () => {
  const blank = presentationSchema.parse({ seo: { templates: { title: "   ", description: "\n  ", image: "  " } } });
  assert.equal(blank.seo.templates.title, "");
  assert.equal(blank.seo.templates.description, "");
  assert.equal(blank.seo.templates.image, "");
  assert.ok(
    !presentationSchema.safeParse({ contact: "javascript:alert(1)" }).success,
  );
  assert.ok(!presentationSchema.safeParse({ secret: "hidden" }).success);
  assert.deepEqual(presentationSchema.parse({}), {
    description: "",
    contact: "",
    social: "",
    seo: {},
  });
});
test("content changes invalidate revisions while usage counts do not", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "showcase-revision-"));
  const db = openDatabase(folder);
  try {
    const revision = () =>
      (
        db.prepare("SELECT version FROM showcase_revision").get() as {
          version: number;
        }
      ).version;
    const initial = revision();
    db.prepare(
      "INSERT INTO category(name,created_at,updated_at) VALUES('Travel','now','now')",
    ).run();
    assert.equal(revision(), initial + 1);
    db.prepare("UPDATE category SET name='Trips' WHERE id=1").run();
    assert.equal(revision(), initial + 2);
    db.prepare("UPDATE template SET apply_num=apply_num+1").run();
    assert.equal(revision(), initial + 2);
  } finally {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

test("published pages reuse content and never expose a deleted detail", async (t) => {
  const { existsSync } = await import("node:fs");
  if (!existsSync("web/dist-ssr/entry-server.js")) {
    t.skip(
      "Build the web SSR bundle before production artifact integration tests.",
    );
    return;
  }
  const { buildServer } = await import("../src/server.js");
  const folder = mkdtempSync(path.join(tmpdir(), "showcase-production-"));
  const db = openDatabase(folder);
  const insert = db.prepare(
    "INSERT INTO template(uuid,title,tags,creation_type,raw_param,created_at,updated_at) VALUES(?,?,'[\"travel\"]',1,'{}','2026-12-11','2026-12-11')",
  );
  for (let i = 1; i <= 30; i++)
    insert.run(`static-${i}`, `Static Template ${i}`);
  const app = await buildServer({
    env: {
      DATA_DIR: folder,
      PUBLIC_URL: "https://store.example.test",
      STORE_NAME: "Static Fixture",
    },
    logger: false,
  });
  try {
    const initial = await app.inject("/");
    assert.equal(initial.statusCode, 200);
    assert.match(initial.body, /Static Template 30/);
    const status = (await app.inject("/showcase-status")).json();
    db.prepare(
      "UPDATE template SET title='Changed Old Template' WHERE id=1",
    ).run();
    const refreshed = await app.inject("/");
    assert.equal(refreshed.statusCode, 200);
    let next = (await app.inject("/showcase-status")).json();
    for (
      let attempt = 0;
      attempt < 300 && next.version === status.version;
      attempt++
    ) {
      await new Promise((resolve) => setTimeout(resolve, 20));
      next = (await app.inject("/showcase-status")).json();
    }
    assert.ok(next.metrics.reused > 0);
    assert.ok(next.metrics.rendered > 0);
    assert.notEqual(next.version, status.version);
    assert.equal(
      (
        await app.inject(
          "/showcase-data?path=/&version=" + status.version,
        )
      ).statusCode,
      200,
    );
    db.prepare("UPDATE template SET deleted_at='2026-12-11' WHERE id=1").run();
    assert.equal(
      (await app.inject("/template/static-template-1/1")).statusCode,
      404,
    );
    const encoded = await app.inject({
      url: "/",
      headers: { "accept-encoding": "gzip" },
    });
    assert.equal(encoded.headers["content-encoding"], "gzip");
    const { gunzipSync } = await import("node:zlib");
    assert.match(gunzipSync(encoded.rawPayload).toString(), /showcase-data/);
  } finally {
    await app.close();
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});


test("pagination windows preserve boundaries and noninteractive gaps", async () => {
  const { pageWindow } = await import("../web/src/components/Pagination/pageWindow.js");
  assert.deepEqual(pageWindow(1, 1), [1]);
  assert.deepEqual(pageWindow(1, 5), [1, 2, "gap-5", 5]);
  assert.deepEqual(pageWindow(3, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageWindow(5, 5), [1, "gap-4", 4, 5]);
  for (let total = 1; total <= 50; total++) for (let page = 1; page <= total; page++) {
    const numeric = pageWindow(page, total).filter((value): value is number => typeof value === "number");
    assert.equal(numeric[0], 1);
    assert.equal(numeric.at(-1), total);
    assert.ok(numeric.includes(page));
    assert.equal(new Set(numeric).size, numeric.length);
  }
});
test("server and browser encode reserved tag names consistently", async () => {
  const { encodeTopicSegment: server } = await import("../src/showcase-paths.js");
  const { encodeTopicSegment: browser } = await import("../src/showcase-routes.js");
  for (const value of [".", "..", ".;", "A/B?#%", "\u65c5\u884c", "\ud83d\udc97 Memories"]) {
    assert.equal(server(value), browser(value));
    assert.equal(new URL("https://store.test/tag/" + server(value)).pathname.split("/").length, 3);
  }
});

test("snapshot pagination covers boundary counts without duplicates or missing items", async () => {
  const { snapshotPages } = await import("../src/showcase-snapshot.js");
  const { loadConfig } = await import("../src/config.js");
  const folder = mkdtempSync(path.join(tmpdir(), "showcase-boundaries-"));
  const db = openDatabase(folder);
  try {
    db.prepare("INSERT INTO category(name,created_at,updated_at) VALUES('Boundary Category','now','now')").run();
    for (const count of [0, 1, 23, 24, 25, 48, 49]) {
      db.prepare("DELETE FROM template").run();
      const insert = db.prepare("INSERT INTO template(uuid,title,tags,creation_type,raw_param,created_at,updated_at) VALUES(?,?,'[\"..\"]',1,'{}','2026-12-14','2026-12-14')");
      for (let index = 1; index <= count; index++) insert.run(`boundary-${index}`, `Boundary ${index}`);
      db.prepare('UPDATE template SET category_id=1').run();
      const pages = [...snapshotPages(db, loadConfig({ DATA_DIR: folder, PUBLIC_URL: "https://store.example.test" }), "fixture")];
      for (const page of pages) assert.equal(Object.hasOwn(page.data.resources, "banners"), false);
      const lists = pages.filter(page => /^\/(?:page\/\d+)?$/.test(page.url)).map(page => (page.data as unknown as { list: { items: {id:number}[]; total:number } }).list);
      assert.equal(lists.length, Math.max(1, Math.ceil(count / 24)));
      const ids = lists.flatMap(list => list.items.map(item => item.id));
      assert.equal(ids.length, count);
      assert.equal(new Set(ids).size, count);
      for (const [index, list] of lists.entries()) assert.equal(list.items.length, Math.min(24, count - index * 24));
      const categoryPages = pages.filter(page => page.url.startsWith('/category/'));
      assert.equal(categoryPages.length, Math.max(1, Math.ceil(count / 24)));
      for (const [index, page] of categoryPages.entries()) {
        const list = (page.data as unknown as { list: { key: string; page: number; hasMore: boolean; items: unknown[] } }).list;
        assert.equal(list.key, `category_id=1&view_page=${index + 1}`);
        assert.equal(list.page, index + 1);
        assert.equal(list.hasMore, false);
        assert.equal(list.items.length, Math.min(24, count - index * 24));
      }
      if (count) assert.ok(pages.some(page => page.url === "/tag/..;"));
    }
  } finally { db.close(); rmSync(folder, { recursive: true, force: true }); }
});

test("snapshot retention bounds versions, age and disk without deleting the current version", async () => {
  const { pruneSnapshots } = await import("../src/showcase-retention.js");
  const { mkdirSync, writeFileSync, existsSync } = await import("node:fs");
  const folder = mkdtempSync(path.join(tmpdir(), "showcase-retention-"));
  const create = (name: string) => { mkdirSync(path.join(folder, name)); writeFileSync(path.join(folder, name, 'page'), '1234567890'); };
  try {
    for (const name of ['1-100', '2-500', '3-900', '4-1000', 'other']) create(name);
    await pruneSnapshots(folder, '4-1000', { versions: 3, ageMs: 700, bytes: 20 }, 1000);
    assert.ok(existsSync(path.join(folder, '4-1000')));
    assert.ok(existsSync(path.join(folder, '3-900')));
    assert.ok(existsSync(path.join(folder, 'other')));
    assert.ok(!existsSync(path.join(folder, '2-500')));
    assert.ok(!existsSync(path.join(folder, '1-100')));
    const result = await pruneSnapshots(folder, '4-1000', { versions: 1, ageMs: 1, bytes: 1 }, 5000);
    assert.equal(result.exceedsBudget, true);
    assert.ok(existsSync(path.join(folder, '4-1000')));
    assert.ok(!existsSync(path.join(folder, '3-900')));
  } finally { rmSync(folder, {recursive:true,force:true}); }
});

test("an early showcase database upgrades without losing content or slugs", async () => {
  const { default: Database } = await import('better-sqlite3');
  const { migrations } = await import('../src/migrations/index.js');
  const { runMigrations } = await import('../src/migrations/run.js');
  const db = new Database(':memory:');
  try {
    runMigrations(db, migrations.filter(migration => migration.id !== '0009-showcase-removal'));
    for (const name of ['template','category','collection']) db.exec(`DROP TRIGGER showcase_remove_${name}`);
    db.exec('ALTER TABLE showcase_revision DROP COLUMN removal');
    db.prepare("INSERT INTO category(name,created_at,updated_at) VALUES('Retained','now','now')").run();
    const slug = stableSlug(db, 'category', 1, 'Retained');
    runMigrations(db);
    assert.equal(stableSlug(db, 'category', 1, 'Renamed'), slug);
    assert.equal((db.prepare('SELECT name FROM category WHERE id=1').get() as {name:string}).name,'Retained');
    db.prepare('UPDATE category SET visible=0 WHERE id=1').run();
    assert.equal((db.prepare('SELECT removal FROM showcase_revision').get() as {removal:number}).removal,1);
  } finally { db.close(); }
});

test("restarting with a different public URL replaces incompatible snapshots", async (t) => {
  const { existsSync } = await import("node:fs");
  if (!existsSync("web/dist-ssr/entry-server.js")) {
    t.skip("Build the web SSR bundle before production artifact integration tests.");
    return;
  }
  const { buildServer } = await import("../src/server.js");
  const folder = mkdtempSync(path.join(tmpdir(), "showcase-origin-"));
  const db = openDatabase(folder);
  db.prepare("INSERT INTO file(unique_id,media_type,path,md5,upload_token,created_at,updated_at) VALUES('origin-cover',1,'cover.jpg','origin-cover','fixture','2026-12-14','2026-12-14')").run();
  db.prepare("INSERT INTO template(uuid,title,tags,creation_type,cover_file_id,raw_param,created_at,updated_at) VALUES('origin-fixture','Origin Fixture','[]',1,1,'{}','2026-12-14','2026-12-14')").run();
  db.close();
  let app: Awaited<ReturnType<typeof buildServer>> | undefined;
  try {
    app = await buildServer({ env: { DATA_DIR: folder, PUBLIC_URL: "https://old.example.test" }, logger: false });
    const first = await app.inject("/template/origin-fixture/1");
    assert.equal(first.statusCode, 200);
    const previous = first.headers["x-showcase-version"];
    await app.close();
    app = undefined;
    app = await buildServer({ env: { DATA_DIR: folder, PUBLIC_URL: "https://new.example.test" }, logger: false });
    const next = await app.inject("/template/origin-fixture/1");
    assert.equal(next.statusCode, 200);
    assert.notEqual(next.headers["x-showcase-version"], previous);
    assert.match(next.body, /https:\/\/new\.example\.test\/template\/origin-fixture\/1/);
    assert.match(next.body, /https:\/\/new\.example\.test\/files\/cover\.jpg/);
    assert.match(next.body, /host=new\.example\.test/);
    assert.ok(!next.body.includes("old.example.test"));
    const sitemap = await app.inject("/sitemap.xml");
    assert.match(sitemap.body, /https:\/\/new\.example\.test/);
    assert.ok(!sitemap.body.includes("old.example.test"));
    const stale = await app.inject("/showcase-data?path=/&version=" + previous);
    assert.equal(stale.statusCode, 409);
  } finally {
    await app?.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

test('early cache databases upgrade without losing the invalidation epoch', () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'showcase-cache-upgrade-'));
  const db = openDatabase(folder);
  try {
    db.exec("DELETE FROM schema_migrations WHERE id='0011-showcase-cache-upgrade'");
    db.exec('ALTER TABLE showcase_cache DROP COLUMN nav_epoch');
    db.exec('ALTER TABLE showcase_cache DROP COLUMN last_error');
    db.exec('UPDATE showcase_cache SET epoch=42 WHERE id=1');
    db.close();
    const upgraded = openDatabase(folder);
    try {
      const row = upgraded.prepare('SELECT epoch, nav_epoch, last_error FROM showcase_cache WHERE id=1').get();
      assert.deepEqual(row, { epoch: 42, nav_epoch: 0, last_error: null });
    } finally {
      upgraded.close();
    }
  } finally {
    if (db.open) db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

test('retired collection and tag snapshots preserve headers with empty lists', async () => {
  const { snapshotPages } = await import('../src/showcase-snapshot.js');
  const { loadConfig } = await import('../src/config.js');
  const { insertCollection, updateCollection, softDeleteCollection } = await import('../src/collections.js');
  const folder = mkdtempSync(path.join(tmpdir(), 'showcase-retired-topics-'));
  const db = openDatabase(folder);
  try {
    const config = loadConfig({ DATA_DIR: folder, PUBLIC_URL: 'https://store.example.test' });
    db.prepare(`INSERT INTO template(uuid,title,tags,creation_type,raw_param,created_at,updated_at) VALUES('retired','Original template','["original-tag"]',1,'{}','2026-12-15','2026-12-15')`).run();
    const id = insertCollection(db, { name: 'Original collection', keyword: 'original-tag', description: 'Original description', featured: true });
    const original = [...snapshotPages(db, config, 'initial')];
    const collectionUrl = '/collection/original-collection';
    const tagUrl = '/tag/original-tag';
    assert.ok(original.some(page => page.url === collectionUrl));
    assert.ok(original.some(page => page.url === tagUrl));
    updateCollection(db, id, { visible: false });
    for (const version of ['unlisted', 'deleted']) {
      if (version === 'deleted') softDeleteCollection(db, id);
      const pages = [...snapshotPages(db, config, version)];
      const collection = pages.find(page => page.url === collectionUrl)!;
      assert.equal(collection.title, 'original-collection');
      assert.equal(collection.description, '');
      assert.equal(((collection.data as Record<string, unknown>).list as { total: number }).total, 0);
      assert.deepEqual(((collection.data as Record<string, unknown>).list as { items: unknown[] }).items, []);
      const catalog = collection.data.resources.collections as { items: { id: number }[] };
      assert.ok(!catalog.items.some(item => item.id === id));
    }
    db.prepare("UPDATE template SET tags='[]'").run();
    const retiredTag = [...snapshotPages(db, config, 'tag-removed')].find(page => page.url === tagUrl)!;
    assert.equal(retiredTag.title, 'original-tag');
    assert.equal(((retiredTag.data as Record<string, unknown>).list as { total: number }).total, 0);
    assert.deepEqual(((retiredTag.data as Record<string, unknown>).list as { items: unknown[] }).items, []);
    db.prepare("UPDATE template SET tags='[\"original-tag\"]'").run();
    const restoredTag = [...snapshotPages(db, config, 'tag-restored')].find(page => page.url === tagUrl)!;
    assert.equal(((restoredTag.data as Record<string, unknown>).list as { total: number }).total, 1);
  } finally {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});


test('GA4 defaults to the store destination, supports overrides and changes snapshot versions', () => {
  assert.equal(loadConfig({}).gaMeasurementId, 'G-JE0F3EG7EJ');
  assert.equal(loadConfig({ GA_MEASUREMENT_ID: '' }).gaMeasurementId, 'G-JE0F3EG7EJ');
  assert.equal(loadConfig({ GA_MEASUREMENT_ID: 'disabled' }).gaMeasurementId, undefined);
  assert.equal(loadConfig({ GA_MEASUREMENT_ID: ' G-TEST123 ' }).gaMeasurementId, 'G-TEST123');
  for (const id of ['GTM-TEST', 'G-X&other=1', '</script>']) {
    assert.throws(() => loadConfig({ GA_MEASUREMENT_ID: id }), /GA_MEASUREMENT_ID/);
  }
  const shell = '<html><head></head><body></body></html>';
  assert.equal(withStoreAnalytics(shell), shell);
  assert.ok(withStoreAnalytics(shell, undefined, 'G-TEST123').includes('window.__GA_MEASUREMENT_ID__="G-TEST123"'));
  const config = loadConfig({ GA_MEASUREMENT_ID: 'G-TEST123' });
  assert.notEqual(showcaseBuildHash(shell, Buffer.from('renderer'), config), showcaseBuildHash(shell, Buffer.from('renderer'), { ...config, gaMeasurementId: 'G-OTHER' }));
});
