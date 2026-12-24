import { test, expect } from "../support/fixtures.js";

for (const module of ["templates", "categories", "collections"]) {
  test(`${module} bulk toolbar and menu stay above an open panel`, async ({
    adminPage: page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 850 });
    await page.goto(`/admin/${module}`);
    const row = page.locator("tbody tr").first();
    await row.getByRole("checkbox").locator("xpath=ancestor::label[1]").click();
    await row.getByRole("button", { name: /^Actions for/ }).click();
    await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
    const panel = page.locator(".admin-side-panel");
    const bar = page.locator(".template-bulk-actions");
    await expect(panel).toBeVisible();
    await expect(bar).toBeVisible();
    const layer = await bar.evaluate((node) => {
      const panel = document.querySelector(".admin-side-panel")!;
      const barBox = node.getBoundingClientRect(),
        panelBox = panel.getBoundingClientRect();
      const x = Math.min(
        barBox.right - 4,
        Math.max(barBox.left + 4, panelBox.left + 4),
      );
      const y = barBox.top + barBox.height / 2;
      return {
        bar: Number(getComputedStyle(node).zIndex),
        panel: Number(getComputedStyle(panel).zIndex),
        onTop: node.contains(document.elementFromPoint(x, y)),
      };
    });
    expect(layer.bar).toBeGreaterThan(layer.panel);
    expect(layer.onTop).toBe(true);
    const more = bar.getByRole("button", { name: /More Actions/ });
    if (await more.count()) {
      await more.click();
      const menu = page.locator(".template-bulk-menu");
      await expect(menu).toBeVisible();
      expect(
        await menu.evaluate((node) => Number(getComputedStyle(node).zIndex)),
      ).toBeGreaterThan(layer.bar);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(panel).toBeVisible();
    }
    expect(
      await bar.evaluate((node) =>
        Number(
          getComputedStyle(node).getPropertyValue("--z-index-admin-modal"),
        ),
      ),
    ).toBeGreaterThan(layer.bar);
  });
}
