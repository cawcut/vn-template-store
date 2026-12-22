import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildServer } from "../src/server.js";
import { openDatabase } from "../src/db.js";

test("pending publication preserves localized showcase layout with HTTP 503", async (t) => {
  if (
    !existsSync("web/dist/index.html") ||
    !existsSync("web/dist-ssr/entry-server.js")
  ) {
    t.skip(
      "Build the web client and SSR bundles before production artifact integration tests.",
    );
    return;
  }
  const folder = mkdtempSync(path.join(tmpdir(), "showcase-availability-"));
  const app = await buildServer({
    env: { DATA_DIR: folder, STORE_NAME: "Availability Store" },
    logger: false,
  });
  const db = openDatabase(folder);
  try {
    db.prepare(
      "UPDATE showcase_cache SET owner='other-publisher', lease_until=? WHERE id=1",
    ).run(Date.now() + 60000);
    for (const [url, message] of [
      ["/", "Store Temporarily Unavailable"],
      ["/zh-CN/", "店铺暂时无法访问"],
    ]) {
      const response = await app.inject(url);
      assert.equal(response.statusCode, 503);
      assert.ok(
        response.body.includes(
          `<html lang="${url.startsWith("/zh-CN/") ? "zh-CN" : "en"}">`,
        ),
      );
      assert.equal(response.headers["cache-control"], "no-store");
      assert.equal(response.headers["retry-after"], "5");
      assert.match(response.body, /showcase-header/);
      assert.match(response.body, /showcase-footer/);
      assert.match(response.body, /Availability Store/);
      assert.ok(response.body.includes(message));
      assert.match(response.body, /noindex,follow/);
      assert.ok(!response.body.includes("<h1>Publishing store</h1>"));
    }
  } finally {
    db.close();
    await app.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
