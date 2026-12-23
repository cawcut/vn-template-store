import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 390]) {
  test(`missing detail pages share one error layout at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    let expectedMain: { y: number; height: number } | undefined;
    let expectedCenter: number | undefined;
    for (const path of [
      "/category/missing-layout-category",
      "/collection/missing-layout-collection",
      "/tag/missing-layout-tag",
      "/template/missing/999999999",
    ]) {
      await page.goto(path);
      const main = page.locator("main.showcase-not-found");
      await expect(main.locator(".ui-empty-result h1")).toBeVisible();
      const title = main.locator("h1");
      const description = main.locator(".ui-empty-description");
      await expect(main).toHaveCSS("padding-top", "40px");
      await expect(main).toHaveCSS("padding-left", "20px");
      await expect(title).toHaveCSS("font-size", "22px");
      await expect(title).toHaveCSS("font-weight", "700");
      await expect(title).toHaveCSS("color", "rgb(24, 24, 27)");
      await expect(description).toHaveCSS("font-size", "15px");
      await expect(description).toHaveCSS("line-height", "22.5px");
      await expect(description).toHaveCSS("margin-top", "4px");
      await expect(description).toHaveCSS("color", "rgb(82, 82, 91)");
      await expect(main.locator(".ui-empty-icon")).toHaveCount(0);
      expect(
        await main.evaluate((node) => node.scrollWidth <= node.clientWidth),
      ).toBe(true);
      if (width === 1440)
        expect((await description.boundingBox())!.height).toBe(22.5);

      await expect(page.locator(".showcase-search-slot")).toHaveCount(0);
      await expect(page.locator(".showcase-standalone-panel")).toHaveCount(0);
      const mainBox = await main.boundingBox();
      const empty = await main.locator(".ui-empty-result").boundingBox();
      if (expectedMain) {
        expect(mainBox!.y).toBeCloseTo(expectedMain.y, 0);
        expect(mainBox!.height).toBeCloseTo(expectedMain.height, 0);
        expect(empty!.y + empty!.height / 2).toBeCloseTo(expectedCenter!, 0);
      } else {
        expectedMain = mainBox!;
        expectedCenter = empty!.y + empty!.height / 2;
      }
      await page.reload();
      await expect(main.locator(".ui-empty-result h1")).toBeVisible();
    }
  });
}
