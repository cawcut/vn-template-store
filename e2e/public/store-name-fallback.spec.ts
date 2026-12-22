import { test, expect } from "../support/fixtures.js";

for (const name of ["", "   ", "A Custom Store"]) {
  test(`store name falls back consistently for ${JSON.stringify(name)}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.route("**/api/public/store", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        json: { ...(await response.json()), store_name: name },
      });
    });
    await page.goto("/");
    const expected = name.trim() || "VN Template Store";
    await expect(page.locator(".showcase-store-name")).toHaveText(expected);
    await expect(page.locator(".showcase-footer-brand strong")).toHaveText(
      expected,
    );
    await expect(page).toHaveTitle(expected);
    await expect(page.locator(".showcase-card").first()).toBeVisible();
    await page.locator(".showcase-card a").first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(expected));
  });
}
