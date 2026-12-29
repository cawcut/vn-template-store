import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 768, 680, 390, 320]) {
  test(`footer language and header actions remain reachable at ${width}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/fr-FR/");
    await expect(page.locator(".showcase-mobile-menu-trigger")).toHaveCount(0);
    await expect(page.locator(".showcase-header-guide")).toHaveCount(0);
    await expect(page.locator(".showcase-header-download")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const guide = page.locator(
      '.showcase-footer a[href="https://vlognow.me/help/templates/template-store"]',
    );
    await expect(guide).toHaveCount(0);
    const language = page.locator(".showcase-footer .showcase-locale button");
    await expect(language).toBeVisible();
    await language.scrollIntoViewIfNeeded();
    await language.click({ trial: true });
  });
}
