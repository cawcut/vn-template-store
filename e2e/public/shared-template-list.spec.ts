import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 390]) {
  test(`recommendations share loading, retry and count without pagination at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let requests = 0;
    await page.route("**/api/public/templates?*", async (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.get("page_size") !== "26") return route.continue();
      if (++requests === 1) {
        await gate;
        return route.fulfill({ status: 503, json: { error: "unavailable" } });
      }
      return route.fulfill({
        json: {
          total: 26,
          items: Array.from({ length: 26 }, (_, index) => ({
            id: 100 + index,
            title: `Related item ${index + 1}`,
            tags: [],
            cover_url: "/files/banner.png",
            preview_url: "",
            apply_num: 0,
            duration: null,
          })),
        },
      });
    });
    try {
      await page.goto("/template/journey-33/33");
      const related = page.locator(".showcase-related");
      await expect(
        related.getByRole("status", { name: "Loading templates", exact: true }),
      ).toBeVisible();
      await expect(related.locator(".showcase-category-heading")).toHaveCount(
        0,
      );
      release();
      await expect(related.getByRole("alert")).toBeVisible();
      await related
        .getByRole("button", { name: "Try Again", exact: true })
        .click();
      await expect(related.locator(".showcase-category-heading")).toHaveCount(
        0,
      );
      await expect(related.locator(".showcase-skeleton")).toHaveCount(0);
      await expect(related.getByRole("alert")).toHaveCount(0);
      await expect(related.locator(".showcase-pagination")).toHaveCount(0);
      expect(requests).toBe(2);
      await page.locator(".showcase-locale-pill button").click();
      await page
        .getByRole("option", { name: "Português", exact: true })
        .click();
      await expect(related.locator(".showcase-pagination")).toHaveCount(0);
      await expect(related.locator(".showcase-category-heading")).toHaveCount(
        0,
      );
      await expect(page.locator(".showcase-overlay")).toHaveCount(0);
    } finally {
      release?.();
    }
  });
}
