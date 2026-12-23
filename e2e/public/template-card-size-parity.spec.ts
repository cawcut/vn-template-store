import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 768, 390]) {
  test(`detail lists keep homepage card dimensions at ${width}`, async ({
    page,
    data,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.route("**/files/cover.png*", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#8aa"/></svg>',
      }),
    );
    async function measure(id: number, wide: boolean, related = false) {
      const card = page.locator(
        `${related ? ".showcase-related-grid " : ""}.showcase-card[data-template-id="${id}"]`,
      );
      await expect(async () => {
        await card.scrollIntoViewIfNeeded();
      }).toPass({ timeout: 7000 });
      if (wide) await expect(card).toHaveAttribute("data-wide", "true");
      const cover = card.locator(".showcase-cover");
      await expect(cover).toBeVisible();
      return (await cover.boundingBox())!;
    }
    await page.goto("/");
    const narrow = await measure(36, false);
    const wide = await measure(35, true);
    expect(wide.height).toBeCloseTo(narrow.height, 0);
    for (const [path, id, isWide, related] of [
      ["/category/lifestyle", 36, false, false],
      ["/category/travel", 35, true, false],
      ["/tag/daily", 36, false, false],
      [`/collection/${data.daily.name}`, 35, true, false],
      ["/template/journey-33/33", 35, true, true],
      ["/template/journey-34/34", 36, false, true],
    ] as const) {
      await page.goto(path);
      const expected = isWide ? wide : narrow;
      await expect
        .poll(async () => (await measure(id, isWide, related)).width)
        .toBeCloseTo(expected.width, 0);
      const actual = await measure(id, isWide, related);
      expect(actual.height).toBeCloseTo(expected.height, 0);
      expect(
        await page
          .locator("main")
          .evaluate((main) => main.scrollWidth <= main.clientWidth),
      ).toBe(true);
    }
    await page.goto("/template/journey-33/33");
    await page
      .locator(".showcase-related-grid .showcase-card a")
      .first()
      .click();
    await expect(page.locator(".showcase-standalone h1")).toBeVisible();
    await expect(page.locator(".showcase-overlay")).toHaveCount(0);
  });
}
