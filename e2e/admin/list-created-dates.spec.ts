import { test, expect } from "../support/fixtures.js";

for (const kind of ["categories", "collections"]) {
  test(`${kind} show Created before actions with shared date formatting`, async ({
    adminPage: page,
    adminApi,
  }) => {
    const result = await (await adminApi.get(`/api/admin/${kind}`)).json();
    const item = result.items[0];
    expect(item.created_at).toBeTruthy();
    await page.goto(`/admin/${kind}`);
    await expect(
      page.getByRole("columnheader", { name: "Created", exact: true }),
    ).toBeVisible();
    const row = page.locator(`tr[data-row-id="${item.id}"]`);
    const date = row.locator(".admin-created-cell");
    const expected = new Date(item.created_at)
      .toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
      .replace(", ", ",");
    await expect(date).toHaveText(expected);
    await expect(date).toHaveCSS("white-space", "nowrap");
    const cells = row.locator("td");
    await expect(cells.nth((await cells.count()) - 2)).toHaveText(expected);
    await row.getByRole("button", { name: /^Actions for/ }).click();
    await expect(
      page.getByRole("menuitem", { name: "Edit", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  });
}
