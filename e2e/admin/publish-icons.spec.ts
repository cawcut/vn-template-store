import { test, expect } from "../support/fixtures.js";

test("publish actions are standalone icons with tooltips on templates and collections", async ({
  adminPage: page,
}) => {
  for (const route of ["/admin/templates", "/admin/collections"]) {
    await page.goto(route);
    const row = page.locator("tbody tr").first();
    await row.getByRole("checkbox").locator("xpath=ancestor::label[1]").click();
    const bar = page.locator(".template-bulk-actions");
    for (const name of route.endsWith("/collections")
      ? ["Publish", "Feature"]
      : ["Publish", "Unpublish"]) {
      const button = bar.getByRole("button", { name, exact: true });
      await expect(button.locator("svg")).toBeVisible();
      await button.hover();
      await expect(page.getByRole("tooltip")).toHaveText(name);
    }
    await bar
      .getByRole("button", { name: "More Actions", exact: true })
      .click();
    await expect(
      page.getByRole("menuitem", { name: "Publish", exact: true }),
    ).toHaveCount(0);
    if (route.endsWith("/collections")) {
      await expect(
        page.getByRole("menuitem", { name: "Unpublish", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("menuitem", { name: "Unfeature", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("menuitem", { name: "Feature", exact: true }),
      ).toHaveCount(0);
    } else {
      await expect(
        page.getByRole("menuitem", { name: "Unpublish", exact: true }),
      ).toHaveCount(0);
    }
    await expect(page.getByRole("menuitem").last()).toHaveText("Delete");
    await page.keyboard.press("Escape");
    await bar.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(bar).toHaveCount(0);
  }
});
