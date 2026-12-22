import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 390]) {
  test(`store about navigation and layout at ${width}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/collections");
    await page
      .locator(".showcase-footer")
      .getByRole("link", { name: "About This Store" })
      .click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.locator(".showcase-scroll > main h1")).toHaveText(
      "About This Store",
    );
    await expect(page.locator(".store-about-content ol li")).toHaveCount(3);
    await expect(
      page.locator('.showcase-navigation [aria-current="page"]'),
    ).toHaveCount(0);
    await expect(page).toHaveTitle(/About This Store/);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.reload();
    await expect(page.locator("main h1")).toHaveText("About This Store");
    await page.locator('main').getByRole('link', { name: 'Templates', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/collections');
    await expect(page.locator(".collection-card").first()).toBeVisible();
  });
}
