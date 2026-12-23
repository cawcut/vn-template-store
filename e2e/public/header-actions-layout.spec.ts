import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 1280, 1024, 768, 681, 680, 390]) {
  test(`French header actions do not overlap search at ${width}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/fr-FR/");
    const mobile = width <= 680;
    if (mobile) {
      await expect(page.locator(".showcase-header-guide")).toBeHidden();
      const originalLogo = await page
        .locator(".showcase-brand .app-image")
        .boundingBox();
      await page.locator(".showcase-mobile-menu-trigger").click();
      const menuLogo = await page
        .locator(".showcase-mobile-menu-logo")
        .boundingBox();
      expect(menuLogo!.x).toBeCloseTo(originalLogo!.x, 0);
      expect(menuLogo!.y).toBeCloseTo(originalLogo!.y, 0);

      await expect(page.getByRole("dialog")).toBeVisible();
    }
    const guide = mobile
      ? page.locator(".showcase-mobile-menu-links a").first()
      : page.locator(".showcase-header-guide");
    await expect(guide).toBeVisible();
    const bounds = await guide.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(
      await guide.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return [rect.left + 2, rect.right - 2].every((x) =>
          node.contains(document.elementFromPoint(x, rect.y + rect.height / 2)),
        );
      }),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (mobile) {
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator(".showcase-mobile-menu-trigger")).toBeFocused();
      await page.locator(".showcase-mobile-menu-trigger").click();
      await page.locator(".showcase-mobile-menu-links a").first().click();
      await expect(page).toHaveURL(/\/how-to-use$/);
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  });
}
