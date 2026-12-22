import { test, expect } from "../support/fixtures.js";

for (const failure of [false, true]) {
  test(`editing Tags keeps Category loading feedback exclusive on ${failure ? "failure" : "success"}`, async ({
    adminPage: page,
  }) => {
    await page.goto("/admin/templates");
    const row = page.locator("tbody tr").first();
    await expect(row).toBeVisible();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/admin/categories", async (route) => {
      await gate;
      if (failure)
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            error: "test_error",
            message: "Category request failed",
          }),
        });
      else await route.continue();
    });
    try {
      await row.getByRole("button", { name: /^Actions for/ }).click();
      await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
      const panel = page.getByRole("dialog", {
        name: "Edit Template",
        exact: true,
      });
      const category = panel
        .locator(".admin-selector")
        .filter({ hasText: "Category" });
      await expect(category).toHaveAttribute("data-loading", "true");
      await panel
        .getByRole("textbox", { name: "Tags", exact: true })
        .fill("loading-check");
      await expect(
        panel.getByText("Retry loading categories", { exact: true }),
      ).toHaveCount(0);
      await expect(panel.getByText(/Loading categories/)).toHaveCount(0);
      release();
      await expect(category).not.toHaveAttribute("data-loading", "true");
      await expect(
        panel.getByText("Retry loading categories", { exact: true }),
      ).toHaveCount(0);
      await expect(
        panel.getByRole("textbox", { name: "Tags", exact: true }),
      ).toHaveValue("loading-check");
    } finally {
      release();
    }
  });
}
