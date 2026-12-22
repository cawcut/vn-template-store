import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 390]) {
  test(`panel footer covers content through the bottom at ${width}px`, async ({
    adminPage: page,
  }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/admin/templates/add");
    const panel = page.getByRole("dialog", {
      name: "Add Template",
      exact: true,
    });
    await panel
      .getByRole("textbox", { name: "Title", exact: true })
      .fill("Footer layout check");
    const footer = panel.locator("footer");
    await expect(footer).toBeVisible();
    for (const scrollTop of [200, 10000, 0]) {
      await panel.locator("form").evaluate((node, top) => {
        node.scrollTop = top;
      }, scrollTop);
      const box = (await footer.boundingBox())!;
      const panelBox = (await panel.boundingBox())!;
      expect(box.y + box.height).toBeCloseTo(panelBox.y + panelBox.height, 0);
      const styles = await footer.evaluate((node) => {
        const style = getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        const top = document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.bottom - 2,
        );
        return {
          image: style.backgroundImage,
          color: style.backgroundColor,
          covers: !!top && node.contains(top),
        };
      });
      expect(styles.image).toContain("linear-gradient");
      expect(styles.covers).toBe(true);
    }
  });
}
