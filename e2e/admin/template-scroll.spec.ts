import { test, expect, login } from "../support/fixtures.js";

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
]) {
  test(`template pagination keeps a single vertical scroll area at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await login(page);
    await page.goto("/admin/templates");
    await page.getByRole("button", { name: /Rows per page/ }).click();
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().includes("/api/admin/templates?") &&
          response.url().includes("page_size=100"),
      ),
      page.getByRole("option", { name: "100", exact: true }).click(),
    ]);
    await expect(page.locator(".admin-table tbody tr")).toHaveCount(36);

    const content = page.locator(".admin-content");
    await expect
      .poll(() =>
        page.evaluate(() => ({
          height: document.documentElement.scrollHeight,
          viewport: window.innerHeight,
        })),
      )
      .toEqual({ height: viewport.height, viewport: viewport.height });
    expect(
      await content.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      ),
    ).toBe(true);

    await content.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(
      page.getByRole("navigation", { name: "Pagination" }),
    ).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    if (viewport.width < 600) {
      const table = page.getByRole("region", { name: "Templates table" });
      expect(
        await table.evaluate(
          (element) => element.scrollWidth > element.clientWidth,
        ),
      ).toBe(true);
      await table.evaluate((element) => {
        element.scrollLeft = element.scrollWidth;
      });
      expect(
        await table.evaluate((element) => element.scrollLeft),
      ).toBeGreaterThan(0);
    }

    await page.getByRole("button", { name: /Rows per page/ }).click();
    await page.getByRole("option", { name: "25", exact: true }).click();
    await expect(page.locator(".admin-table tbody tr")).toHaveCount(25);
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight),
    ).toBe(viewport.height);
  });
}
