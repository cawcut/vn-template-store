import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 390]) {
  test(`category tabs filter in place and preserve the preview source at ${width}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const travel = page.getByRole("tab", { name: /Travel/ });
    await expect(travel).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const before = await travel.boundingBox();
    await travel.hover();
    expect(
      Math.abs((await travel.boundingBox())!.y - before!.y),
    ).toBeLessThanOrEqual(1);
    await travel.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(travel).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".collection-detail-hero")).toHaveCount(0);
    await expect(
      page.locator(
        ".showcase-category-transition > .showcase-category-content .showcase-grid",
      ),
    ).toHaveAttribute("aria-busy", "false");
    expect(
      Math.abs((await travel.boundingBox())!.y - before!.y),
    ).toBeLessThanOrEqual(1);
    await page.locator(".showcase-card a").first().click();
    await expect(page.locator(".showcase-overlay")).toBeVisible();
    await page.getByRole("button", { name: "Close template details" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(travel).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "All", exact: true }).click();
    await travel.focus();
    await page.keyboard.press("Enter");
    await expect(travel).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/\/$/);
  });
}
