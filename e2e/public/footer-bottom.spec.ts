import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 390])
  test(`footer reaches the viewport bottom for short, long and empty pages at ${width}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.setViewportSize({ width, height: 1600 });
    const check = async () => {
      const scroll = page.locator(".showcase-scroll");
      const footer = page.locator(".showcase-footer");
      await expect(footer).toBeVisible();
      await scroll.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await expect
        .poll(async () => {
          const f = await footer.boundingBox();
          const v = await scroll.boundingBox();
          return Math.abs(f!.y + f!.height - v!.y - v!.height);
        })
        .toBeLessThanOrEqual(1);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    };
    await page.goto("/collections");
    await expect(page.locator(".collection-card").first()).toBeVisible();
    await check();
    expect(
      await page
        .locator(".showcase-scroll")
        .evaluate((el) => el.scrollHeight - el.clientHeight),
    ).toBeLessThanOrEqual(1);
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/tag/journey");
    await expect(page.locator(".showcase-card").first()).toBeVisible();
    await check();
    expect(
      await page
        .locator(".showcase-scroll")
        .evaluate((el) => el.scrollHeight - el.clientHeight),
    ).toBeGreaterThan(0);
    await page.route("**/api/public/collections*", (route) =>
      route.fulfill({ json: { items: [], total: 0, has_more: false } }),
    );
    await page.setViewportSize({ width, height: 1200 });
    await page.goto("/collections");
    await expect(page.locator(".showcase-empty")).toBeVisible();
    await check();
    expect(
      await page
        .locator(".showcase-scroll")
        .evaluate((el) => el.scrollHeight - el.clientHeight),
    ).toBeLessThanOrEqual(1);
  });
