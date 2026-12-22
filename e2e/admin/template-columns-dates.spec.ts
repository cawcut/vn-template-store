import { test, expect } from "../support/fixtures.js";

test.use({ locale: "zh-CN", timezoneId: "Asia/Shanghai" });

test("template metadata columns use a responsive 1.5:1:1 ratio and dates use MMM D,YYYY across viewport sizes", async ({
  adminPage: page,
}) => {
  await page.route("**/api/admin/templates?*", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      response,
      json: {
        ...data,
        items: data.items.map((item: Record<string, unknown>) => ({
          ...item,
          created_at: "2026-01-02T12:00:00Z",
        })),
      },
    });
  });
  await page.goto("/admin/templates");
  await expect(page.locator("tbody .template-created-cell").first()).toHaveText(
    "Jan 2,2026",
  );
  for (const width of [1440, 1200, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const category = (await page
      .getByRole("columnheader", { name: "Category", exact: true })
      .boundingBox())!;
    const publish = (await page
      .getByRole("columnheader", { name: "Publish", exact: true })
      .boundingBox())!;
    const created = (await page
      .getByRole("columnheader", { name: "Created", exact: true })
      .boundingBox())!;
    const table = (await page.locator(".admin-templates-table").boundingBox())!;
    expect(category.width / publish.width).toBeCloseTo(1.5, 2);
    expect(publish.width / created.width).toBeCloseTo(1, 2);
    expect(
      (category.width + publish.width + created.width) / table.width,
    ).toBeCloseTo(0.525, 2);
    expect((category.x - table.x) / table.width).toBeGreaterThan(0.35);
    expect((category.x - table.x) / table.width).toBeLessThan(0.5);
    await expect(
      page.locator("tbody .template-created-cell").first(),
    ).toHaveCSS("white-space", "nowrap");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("API token calendar dates share the same display format", async ({
  adminPage: page,
}) => {
  await page.route("**/api/admin/api-tokens", async (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: 1,
            name: "Date display fixture",
            token_prefix: "fixture",
            created_at: "2026-12-10T12:00:00Z",
            last_used_at: "2026-02-03T12:00:00Z",
          },
        ],
        usage: {
          api_base_url: "https://example.test/api/admin",
          mcp_url: null,
          openapi_url: null,
          docs_ui_url: null,
        },
      },
    }),
  );
  await page.goto("/admin/settings/api");
  const token = page
    .locator(".api-access-token")
    .filter({ hasText: "Date display fixture" });
  await expect(token).toContainText("Dec 10,2026");
  await expect(token).toContainText("Feb 3,2026");
});
