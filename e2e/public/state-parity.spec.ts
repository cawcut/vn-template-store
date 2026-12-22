import { test, expect } from "../support/fixtures.js";
for (const width of [1440, 390]) {
  test(`capture current home and no match at ${width}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    await expect(page.locator(".showcase-card").first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: testInfo.outputPath(`current-home-${width}.png`),
      fullPage: true,
    });
    const search = page.getByRole("searchbox");
    await search.fill("no-match-28331");
    await search.press("Enter");
    await expect(page.getByText("No Matching Templates")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: testInfo.outputPath(`current-no-match-${width}.png`),
      fullPage: true,
    });
  });
  test(`capture current error at ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.route("**/api/public/templates?*", (route) =>
      route.fulfill({ status: 503, json: { error: "unavailable" } }),
    );
    await page.goto("/");
    await expect(
      page.getByText("Couldn't Load", { exact: true }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: testInfo.outputPath(`current-error-${width}.png`),
      fullPage: true,
    });
  });
  test(`capture current loading at ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/public/templates?*", async (route) => {
      await held;
      await route.continue();
    });
    try {
      await page.goto("/");
      await expect(
        page.getByRole("status", { name: "Loading templates", exact: true }),
      ).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: testInfo.outputPath(`current-loading-${width}.png`),
        fullPage: true,
      });
    } finally {
      release();
    }
  });
  test(`capture current empty at ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.route("**/api/public/templates?*", (route) =>
      route.fulfill({ json: { items: [], total: 0 } }),
    );
    await page.goto("/");
    await expect(
      page.getByText("No templates available yet", { exact: true }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: testInfo.outputPath(`current-empty-${width}.png`),
      fullPage: true,
    });
  });
}
