import { test, expect } from "@playwright/test";
import { buildServer } from "../../src/server.js";
import { openDatabase } from "../../src/db.js";
import { insertTemplate } from "../../src/templates.js";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  renameSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { gunzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";

function readManifest(directory: string) {
  const file = path.join(directory, "showcase/manifest.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
}
function homeHtml(directory: string) {
  const manifest = readManifest(directory);
  return gunzipSync(
    readFileSync(
      path.join(
        directory,
        "showcase",
        manifest.version,
        manifest.pages["/"].file + ".html.gz",
      ),
    ),
  ).toString();
}
function template(db: ReturnType<typeof openDatabase>) {
  return insertTemplate(db, {
    uuid: randomBytes(16).toString("hex"),
    title: "Usage counter template",
    description: "Counter fixture",
    tags: [],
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
}

test("automatic publication catches up without visitors and retries failed jobs", async ({
  request,
}) => {
  test.setTimeout(120_000);
  const directory = mkdtempSync(path.join(tmpdir(), "showcase-auto-publish-"));
  const env = {
    DATA_DIR: directory,
    PUBLIC_URL: "http://127.0.0.1:3471",
    STORE_NAME: "Automatic original",
    AUTH_SECRET: randomBytes(32).toString("hex"),
    SHOWCASE_PUBLISH_DEBOUNCE_MS: "200",
  };
  let first = await buildServer({ env, logger: false });
  const second = await buildServer({ env, logger: false });
  const db = openDatabase(directory);
  template(db);
  const state = () =>
    db.prepare("SELECT * FROM showcase_cache WHERE id=1").get() as {
      epoch: number;
      owner: string | null;
      retry_count: number;
      retry_after: number;
      last_error: string | null;
    };
  const waitPublished = async () => {
    await expect
      .poll(() => readManifest(directory)?.cacheEpoch, { timeout: 30_000 })
      .toBe(state().epoch);
    await expect.poll(() => state().owner).toBeNull();
  };
  let secondClosed = false;
  try {
    await first.listen({ host: "127.0.0.1", port: 3471 });
    await second.listen({ host: "127.0.0.1", port: 3472 });
    await waitPublished();
    expect(homeHtml(directory)).toContain("Automatic original");
    for (const value of ["Edit one", "Edit two", "Automatic updated"])
      db.prepare("UPDATE setting SET store_name=?").run(value);
    await waitPublished();
    expect(homeHtml(directory)).toContain("Automatic updated");

    db.prepare("UPDATE setting SET store_name=?").run(
      "Edit during publication",
    );
    await expect
      .poll(() => Boolean(state().owner), { timeout: 15_000 })
      .toBe(true);
    db.prepare("UPDATE setting SET store_name=?").run(
      "Latest edit during publication",
    );
    await waitPublished();
    expect(homeHtml(directory)).toContain("Latest edit during publication");

    const previous = readManifest(directory);
    const artifact = path.join(
      directory,
      "showcase",
      previous.version,
      previous.pages["/"].file + ".html.gz",
    );
    renameSync(artifact, artifact + ".backup");
    try {
      db.prepare("UPDATE showcase_cache SET epoch=epoch+1 WHERE id=1").run();
      await expect
        .poll(() => state().retry_count, { timeout: 30_000 })
        .toBeGreaterThanOrEqual(2);
      expect(state().last_error).toBeTruthy();
      expect(state().retry_after).toBeGreaterThan(Date.now());
      expect(readManifest(directory).version).toBe(previous.version);
    } finally {
      renameSync(artifact + ".backup", artifact);
    }
    await waitPublished();
    expect(state().retry_count).toBe(0);
    const added = template(db);
    db.prepare("UPDATE template SET tags=? WHERE id=?").run(
      '["new-auto-topic"]',
      added,
    );
    const newPage = "/tag/new-auto-topic";
    const duringPublish = await request.get(
      "http://127.0.0.1:3471/showcase-data",
      { params: { path: newPage } },
    );
    expect([200, 503]).toContain(duringPublish.status());
    await expect
      .poll(async () =>
        (
          await request.get("http://127.0.0.1:3471/showcase-data", {
            params: { path: newPage },
          })
        ).status(),
      )
      .toBe(200);
    await waitPublished();

    await Promise.all([first.close(), second.close()]);
    secondClosed = true;
    db.prepare("UPDATE setting SET store_name=?").run(
      "Edited while service stopped",
    );
    first = await buildServer({ env, logger: false });
    await first.listen({ host: "127.0.0.1", port: 3471 });
    await waitPublished();
    expect(homeHtml(directory)).toContain("Edited while service stopped");
  } finally {
    await first.close();
    if (!secondClosed) await second.close();
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("usage counters refresh independently and stay consistent in list and preview", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const directory = mkdtempSync(path.join(tmpdir(), "showcase-live-uses-"));
  const app = await buildServer({
    env: {
      DATA_DIR: directory,
      PUBLIC_URL: "http://127.0.0.1:3473",
      STORE_NAME: "Counter store",
      AUTH_SECRET: randomBytes(32).toString("hex"),
      SHOWCASE_USES_TTL_MS: "1000",
      SHOWCASE_PUBLISH_DEBOUNCE_MS: "200",
    },
    logger: false,
  });
  const db = openDatabase(directory);
  const id = template(db);
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  try {
    await app.listen({ host: "127.0.0.1", port: 3473 });
    await expect
      .poll(() => readManifest(directory)?.cacheEpoch, { timeout: 30_000 })
      .toBe(
        (
          db.prepare("SELECT epoch FROM showcase_cache WHERE id=1").get() as {
            epoch: number;
          }
        ).epoch,
      );
    const version = readManifest(directory).version;
    db.prepare("UPDATE template SET apply_num=7 WHERE id=?").run(id);
    await page.goto("http://127.0.0.1:3473/");
    const cardCount = page
      .locator(".showcase-card-meta > span")
      .first()
      .locator("span[aria-hidden=true]");
    await expect(cardCount).toHaveText("7");
    db.prepare("UPDATE template SET apply_num=8 WHERE id=?").run(id);
    await page.locator(".showcase-card a").first().click();
    const previewCount = page
      .getByRole("dialog")
      .locator(".showcase-meta > span")
      .first();
    await expect(previewCount).toHaveText("8 uses");
    await expect(cardCount).toHaveText("8");
    db.prepare("UPDATE template SET apply_num=9 WHERE id=?").run(id);
    await expect(previewCount).toHaveText("9 uses", { timeout: 10_000 });
    await expect(cardCount).toHaveText("9");
    expect(readManifest(directory).version).toBe(version);
    let failed = 0;
    await page.route("**/api/public/templates/uses?*", async (route) => {
      failed++;
      await route.abort();
    });
    await expect.poll(() => failed).toBeGreaterThan(0);
    await expect(cardCount).toHaveText("9");
    await expect(previewCount).toHaveText("9 uses");
    expect(failures).toEqual([]);
    mkdirSync("test-results/screenshots/auto-publish-uses", {
      recursive: true,
    });
    await page.screenshot({
      path: "test-results/screenshots/auto-publish-uses/counters.png",
    });
  } finally {
    await app.close();
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
