import { test, expect } from "@playwright/test";
import { insertTemplate } from "../../src/templates.js";
import { buildServer } from "../../src/server.js";
import { openDatabase } from "../../src/db.js";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";

test("shared cache invalidation, stale recovery, removal and browser hydration", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const directory = mkdtempSync(path.join(tmpdir(), "showcase-cache-e2e-"));
  const secret = randomBytes(24).toString("hex");
  process.env.REVALIDATE_SECRET = secret;
  const env = {
    DATA_DIR: directory,
    PUBLIC_URL: "http://127.0.0.1:3459",
    STORE_NAME: "Cache lifecycle original",
    STORE_KEY: "cache-e2e-store-key",
    AUTH_SECRET: randomBytes(32).toString("hex"),
    SHOWCASE_REVALIDATE_MS: "3600000",
  };
  const first = await buildServer({ env, logger: false });
  const second = await buildServer({ env, logger: false });
  const db = openDatabase(directory);
  const templateId = insertTemplate(db, {
    uuid: randomBytes(16).toString("hex"),
    title: "Cache removal template",
    description: "Cache lifecycle fixture",
    tags: ["cache"],
    categoryId: null,
    creationType: 3,
    duration: null,
    clips: null,
    pixelWidth: null,
    pixelHeight: null,
    vntFileId: null,
    aiZipFileId: null,
    coverFileId: null,
    previewFileId: null,
    music: [],
    rawParam: {},
  });
  const base = "http://127.0.0.1:3459";
  const peer = "http://127.0.0.1:3460";
  const manifestPath = path.join(directory, "showcase/manifest.json");
  const manifest = () => JSON.parse(readFileSync(manifestPath, "utf8"));
  const auth = { authorization: `Bearer ${secret}` };
  try {
    await first.listen({ host: "127.0.0.1", port: 3459 });
    await second.listen({ host: "127.0.0.1", port: 3460 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base + "/");
    await expect(page.locator("#root")).toContainText(
      "Cache lifecycle original",
    );
    expect(errors).toEqual([]);
    const english = await request.get(base + "/en/?q=travel", {
      maxRedirects: 0,
    });
    expect(english.status()).toBe(200);
    expect(english.headers().location).toBeUndefined();
    expect(await (await request.get(base + "/sitemap.xml")).text())
      .toContain(`<loc>${base}/en/</loc>`);
    const home = await (await request.get(base + "/")).text();
    expect(home).toContain(`rel="canonical" href="${base}/en/"`);
    const original = manifest();
    for (const origin of [base, peer]) {
      const results = await (
        await request.get(origin + "/api/public/templates/search?q=Cache")
      ).json();
      expect(results.total).toBe(1);
      expect(
        (await (await request.get(origin + "/api/public/tags")).json()).items,
      ).toHaveLength(1);
    }
    expect(
      (await request.post(base + "/templates/api/revalidate")).status(),
    ).toBe(401);
    expect(
      (
        await request.post(base + "/templates/api/revalidate", {
          headers: auth,
          data: { scope: "bad" },
        })
      ).status(),
    ).toBe(400);
    const purge = await request.post(base + "/templates/api/revalidate", {
      headers: auth,
      data: { scope: "templates" },
    });
    expect((await purge.json()).revalidated).toContain("sitemap");
    expect(manifest().version).toBe(original.version);
    const stale = await request.get(peer + "/");
    expect(stale.headers()["x-showcase-version"]).toBe(original.version);
    await expect
      .poll(
        async () =>
          (await (await request.get(peer + "/showcase-status")).json()).state,
        { timeout: 30_000 },
      )
      .toBe("published");
    expect(manifest().version).not.toBe(original.version);
    const sitemap = await request.get(base + "/sitemap.xml");
    expect(sitemap.headers()["cache-control"]).toBe(
      "public, s-maxage=3600, stale-while-revalidate=86400",
    );
    const refreshed = manifest();
    // Force normal TTL expiry without sleeping for the production hour.
    refreshed.generatedAt = 0;
    writeFileSync(manifestPath, JSON.stringify(refreshed));
    await Promise.all([
      request.get(base + "/"),
      request.get(peer + "/"),
    ]);
    await expect
      .poll(() => manifest().version, { timeout: 30_000 })
      .not.toBe(refreshed.version);
    await expect
      .poll(
        () =>
          (
            db.prepare("SELECT owner FROM showcase_cache WHERE id=1").get() as {
              owner: string | null;
            }
          ).owner,
      )
      .toBeNull();
    const current = manifest();
    db.prepare("UPDATE setting SET store_name=?").run(
      "Cache lifecycle updated",
    );
    const epoch = (
      db.prepare("SELECT epoch FROM showcase_cache WHERE id=1").get() as {
        epoch: number;
      }
    ).epoch;
    expect(epoch).toBeGreaterThan(current.cacheEpoch);
    // A live lease on another instance must prevent overlapping publication.
    db.prepare(
      "UPDATE showcase_cache SET owner=?, lease_until=? WHERE id=1",
    ).run("other-instance", Date.now() + 30_000);
    const previous = await request.get(base + "/");
    expect(await previous.text()).toContain("Cache lifecycle original");
    db.prepare(
      "UPDATE showcase_cache SET owner=NULL, lease_until=0 WHERE id=1",
    ).run();
    await request.get(peer + "/");
    await expect
      .poll(
        async () => {
          await request.get(peer + "/");
          return (await request.get(peer + "/")).text();
        },
        { timeout: 30_000 },
      )
      .toContain("Cache lifecycle updated");
    await expect
      .poll(
        () =>
          (
            db.prepare("SELECT owner FROM showcase_cache WHERE id=1").get() as {
              owner: string | null;
            }
          ).owner,
      )
      .toBeNull();
    // Removing the previous artifact forces a real worker failure on fingerprint reuse.
    await request.get(base + "/");
    const beforeFailure = manifest();
    const artifact = path.join(
      directory,
      "showcase",
      beforeFailure.version,
      beforeFailure.pages["/"].file + ".html.gz",
    );
    renameSync(artifact, artifact + ".backup");
    try {
      await request.post(base + "/templates/api/revalidate", { headers: auth });
      const staleOnFailure = await request.get(base + "/");
      expect(staleOnFailure.status()).toBe(200);
      await expect
        .poll(
          async () =>
            (await (await request.get(base + "/showcase-status")).json()).state,
          { timeout: 30_000 },
        )
        .toBe("failed");
      expect(manifest().version).toBe(beforeFailure.version);
      expect(
        (await (await request.get(peer + "/showcase-status")).json()).state,
      ).toBe("failed");
      expect(await (await request.get(base + "/")).text()).toContain(
        "Cache lifecycle updated",
      );
      expect((await request.get(base + "/sitemap.xml")).status()).toBe(200);
    } finally {
      renameSync(artifact + ".backup", artifact);
    }
    await request.get(peer + "/");
    await expect
      .poll(
        async () =>
          (await (await request.get(peer + "/showcase-status")).json()).state,
        { timeout: 30_000 },
      )
      .toBe("published");
    const detail = Object.keys(manifest().pages).find((url) =>
      url.endsWith("/" + templateId),
    )!;
    expect((await request.get(base + detail)).status()).toBe(200);
    db.prepare("UPDATE template SET status='unlisted' WHERE id=?").run(
      templateId,
    );
    expect((await request.get(peer + detail)).status()).toBe(404);
    for (const origin of [base, peer]) {
      expect(
        (
          await (
            await request.get(origin + "/api/public/templates/search?q=Cache")
          ).json()
        ).total,
      ).toBe(0);
      expect(
        (await (await request.get(origin + "/api/public/tags")).json()).items,
      ).toHaveLength(0);
    }
    await request.get(peer + "/");
    await expect
      .poll(
        async () => {
          await request.get(peer + "/");
          return Object.keys(manifest().pages).includes(detail);
        },
        { timeout: 30_000 },
      )
      .toBe(false);
    const staleData = await request.get(base + "/showcase-data", {
      params: { path: detail },
    });
    expect(staleData.status()).toBe(404);
    await request.post(base + "/templates/api/revalidate", { headers: auth });
    await request.get(base + "/");
    await expect
      .poll(
        async () => {
          return (await request.get(base + "/sitemap.xml")).text();
        },
        { timeout: 30_000 },
      )
      .not.toContain(detail);
    db.prepare("UPDATE template SET deleted_at=? WHERE id=?").run(
      new Date().toISOString(),
      templateId,
    );
    expect((await request.get(base + detail)).status()).toBe(404);
    mkdirSync("test-results/screenshots/cache", { recursive: true });
    await page.goto(peer + "/");
    await expect(page.locator("#root")).toContainText(
      "Cache lifecycle updated",
    );
    await page.screenshot({
      path: "test-results/screenshots/cache/shared-cache.png",
      fullPage: true,
    });
    // Search uses a five minute default and never stores failed loads.
    const { SearchCache } = await import("../../src/search-cache.js");
    let now = 0;
    let loads = 0;
    const cache = new SearchCache<number>(200, undefined, () => now);
    expect(cache.get("term", () => ++loads)).toBe(1);
    now = 299_999;
    expect(cache.get("term", () => ++loads)).toBe(1);
    now = 300_000;
    expect(cache.get("term", () => ++loads)).toBe(2);
    expect(() =>
      cache.get("failure", () => {
        throw new Error("offline");
      }),
    ).toThrow();
    expect(cache.get("failure", () => 3)).toBe(3);
  } finally {
    await Promise.all([first.close(), second.close()]);
    db.close();
    rmSync(directory, { recursive: true, force: true });
    delete process.env.REVALIDATE_SECRET;
  }
});

test("cold failure returns 503 and expired publisher leases recover", async ({
  request,
}) => {
  test.setTimeout(60_000);
  const directory = mkdtempSync(path.join(tmpdir(), "showcase-cold-e2e-"));
  const app = await buildServer({
    env: {
      DATA_DIR: directory,
      PUBLIC_URL: "http://127.0.0.1:3461",
      STORE_NAME: "Cold recovery store",
      AUTH_SECRET: randomBytes(32).toString("hex"),
    },
    logger: false,
  });
  const db = openDatabase(directory);
  const base = "http://127.0.0.1:3461";
  try {
    await app.listen({ host: "127.0.0.1", port: 3461 });
    db.prepare(
      "UPDATE showcase_cache SET owner=?, lease_until=? WHERE id=1",
    ).run("stopped-publisher", Date.now() + 30_000);
    expect((await request.get(base + "/")).status()).toBe(503);
    db.prepare("UPDATE showcase_cache SET lease_until=0 WHERE id=1").run();
    const response = await request.get(base + "/");
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain("Cold recovery store");
    const root = path.join(directory, "showcase");
    const published = JSON.parse(
      readFileSync(path.join(root, "manifest.json"), "utf8"),
    );
    rmSync(path.join(root, published.version), { recursive: true });
    const recovered = await request.get(base + "/");
    expect(recovered.status()).toBe(200);
    expect(await recovered.text()).toContain("Cold recovery store");

    expect(
      (
        db.prepare("SELECT owner FROM showcase_cache WHERE id=1").get() as {
          owner: string | null;
        }
      ).owner,
    ).toBeNull();
  } finally {
    await app.close();
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
