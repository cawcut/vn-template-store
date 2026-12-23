import { test, expect } from "../support/fixtures.js";

for (const kind of ["templates", "collections"] as const) {
  test(`empty ${kind} uses its shared admin content icon`, async ({
    page,
    data,
  }) => {
    void data;
    await page.route("**/api/public/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (
        path === "/api/public/templates" ||
        path === "/api/public/templates/search" ||
        path === "/api/public/collections"
      )
        return route.fulfill({
          json: { items: [], total: 0, has_more: false },
        });
      await route.continue();
    });
    await page.goto(
      kind === "templates" ? "/" : "/collections",
    );
    const icon = page.locator(".showcase-empty .ui-empty-icon svg");
    await expect(icon).toBeVisible();
    await expect(icon).toHaveClass(
      kind === "templates" ? /lucide-layout-panel-top/ : /lucide-layers/,
    );
    await expect(
      page.getByText("No templates available yet", { exact: true }),
    ).toBeVisible();
    await expect(icon).toHaveAttribute("aria-hidden", "true");
  });
}

test("missing template preview uses the shared template icon", async ({
  page,
  data,
}) => {
  void data;
  await page.goto("/template/missing/99999999");
  await expect(
    page.locator(
      ".showcase-missing-template .ui-empty-icon .lucide-layout-panel-top",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close template details" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
