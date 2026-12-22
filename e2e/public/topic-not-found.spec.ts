import { test, expect } from "../support/fixtures.js";
import { apiURL, webURL } from "../support/environment.js";

for (const width of [1440, 390]) {
  test(`unknown topics preserve the store layout at ${width}`, async ({
    page,
    data,
    browser,
  }) => {
    void data;
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 1000 });
    for (const path of [
      "/collection/unknown-missing-collection",
      "/tag/unknown-missing-tag",
    ]) {
      const response = await page.goto(apiURL + path, {
        waitUntil: "domcontentloaded",
      });
      expect(response?.status()).toBe(404);
      await expect(
        page.getByRole("heading", { name: "404 - Not Found" }),
      ).toBeVisible();
      await expect(page.locator(".showcase-header")).toBeVisible();
      await expect(page.locator(".showcase-footer")).toBeVisible();
      await expect(page.locator(".showcase-search-slot input")).toHaveCount(0);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        "noindex,follow",
      );
      const footer = await page.locator(".showcase-footer").boundingBox();
      expect(Math.abs(footer!.y + footer!.height - 1000)).toBeLessThanOrEqual(
        1,
      );
      expect(
        (await page.reload({ waitUntil: "domcontentloaded" }))?.status(),
      ).toBe(404);
      await expect(page.locator(".showcase-not-found")).toBeVisible();
      await page.locator(".showcase-brand").click();
      await expect(page.locator(".showcase-not-found")).toHaveCount(0);
      await expect(page.locator(".showcase-card").first()).toBeVisible();
      await page.evaluate((path) => {
        history.pushState({}, "", path);
        dispatchEvent(new PopStateEvent("popstate"));
      }, path);
      await expect(page.locator(".showcase-not-found")).toBeVisible();
      await page.goto(webURL + path, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".showcase-not-found")).toBeVisible();
    }
    expect(
      (
        await page.goto(apiURL + "/tag/unknown-missing-tag?q=test", {
          waitUntil: "domcontentloaded",
        })
      )?.status(),
    ).toBe(404);
    await expect(page.locator(".showcase-not-found")).toBeVisible();
    await expect(page.locator(".showcase-search-slot input")).toHaveCount(0);
    await page.screenshot({
      path: `test-results/screenshots/topic-not-found/missing-${width}.png`,
      fullPage: true,
    });
    const context = await browser.newContext({ javaScriptEnabled: false });
    const plain = await context.newPage();
    expect(
      (
        await plain.goto(apiURL + "/tag/unknown-missing-tag", {
          waitUntil: "domcontentloaded",
        })
      )?.status(),
    ).toBe(404);
    await expect(plain.locator(".showcase-header")).toBeVisible();
    await expect(plain.locator(".showcase-not-found")).toBeVisible();
    await expect(plain.locator(".showcase-footer")).toBeVisible();
    await context.close();
  });
}
