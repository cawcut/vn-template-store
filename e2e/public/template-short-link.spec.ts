import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";

for (const prefix of ["", "/zh-CN"]) {
  test(`template short links preserve the locale ${prefix || "default"}`, async ({
    page,
    data,
    request,
  }) => {
    void data;
    const response = await request.get(`${apiURL}${prefix}/template/33`, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(301);
    expect(response.headers().location).toMatch(
      new RegExp(`^${prefix}/template/[^/]+/33$`),
    );
    const canonical = response.headers().location;
    const legacy = await request.get(
      `${apiURL}${canonical.replace("/template/", "/detail/")}`,
      {
        maxRedirects: 0,
      },
    );
    expect(legacy.status()).toBe(301);
    expect(legacy.headers().location).toBe(canonical);
    const html = await request.get(apiURL + canonical);
    expect(html.status()).toBe(200);
    expect(await html.text()).toContain("showcase-standalone-panel");
    expect(await html.text()).toContain("showcase-data");
    const plainContext = await page
      .context()
      .browser()!
      .newContext({ javaScriptEnabled: false });
    const plain = await plainContext.newPage();
    try {
      await plain.goto(apiURL + canonical, { waitUntil: "domcontentloaded" });
      await expect(plain.locator(".showcase-standalone-panel")).toBeVisible();
      await expect(plain.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        new RegExp(`${prefix}/template/[^/]+/33$`),
      );
    } finally {
      await plainContext.close();
    }
    await page.goto(`${prefix}/template/33`);
    await expect(page).toHaveURL(new RegExp(`${prefix}/template/[^/]+/33$`));
    await expect(page.locator(".showcase-standalone-panel")).toBeVisible();
    await expect(page.locator(".showcase-overlay")).toHaveCount(0);
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.locator(".showcase-share").click();
    await page.locator(".template-share-copy").click();
    await expect(page.locator(".template-share-copy")).toHaveAttribute(
      "data-copied",
      "true",
    );
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(copied).pathname).toBe(`${prefix}/template/33`);
    expect(new URL(copied).search).toBe("");
  });
}
