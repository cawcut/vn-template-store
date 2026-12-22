import { test, expect } from "../support/fixtures.js";

test("debug empty previews the initial empty state without changing real lists", async ({
  adminPage: page,
}) => {
  for (const [route, entity] of [
    ["/admin/categories", "Category"],
    ["/admin/templates", "Template"],
    ["/admin/collections", "Collection"],
  ]) {
    await page.goto(`${route}?debug=empty`);
    await expect(page.locator("tbody tr")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: `Add ${entity}`, exact: true }),
    ).toBeVisible();
    await expect(
      page
        .locator(".admin-list-toolbar")
        .getByRole("button", { name: `Add ${entity}`, exact: true }),
    ).toHaveCount(0);
    await expect(page.locator(".template-bulk-actions")).toHaveCount(0);
    await page.reload();
    await expect(page.locator("tbody tr")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: `Add ${entity}`, exact: true }),
    ).toBeVisible();
    await page.goto(route);
    await expect(page.locator("tbody tr").first()).toBeVisible();
  }
});
