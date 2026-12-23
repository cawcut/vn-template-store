import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";

for (const width of [1440, 768, 390]) {
  test(`category links share the topic layout and pagination at ${width}`, async ({
    page,
    data,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/category/travel");
    await expect(page).toHaveURL(/\/category\/travel$/);
    await expect(page.locator(".collection-detail-hero h1")).toHaveText(
      "Travel",
    );
    await expect(page.getByRole("tablist")).toHaveCount(0);
    await expect(page.locator(".showcase-grid")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    const count = await page.locator(".showcase-result-count").innerText();
    const firstLink = await page
      .locator(".showcase-card a")
      .first()
      .getAttribute("href");
    await page.goto(firstLink!);
    const breadcrumbs = page.locator(".showcase-breadcrumbs");
    await expect(
      breadcrumbs.getByRole("link", { name: "Travel", exact: true }),
    ).toHaveAttribute("href", "/category/travel");
    await expect
      .poll(() =>
        page
          .locator("main")
          .evaluate((main) => main.scrollWidth <= main.clientWidth),
      )
      .toBe(true);
    if (width === 390) {
      const categoryLabel = breadcrumbs.getByRole("link", {
        name: "Travel",
        exact: true,
      });
      const labelBox = await categoryLabel.boundingBox();
      expect(labelBox!.width).toBeGreaterThan(30);
      const currentBox = await breadcrumbs
        .locator('[aria-current="page"]')
        .boundingBox();
      expect(currentBox!.width).toBeGreaterThan(0);
    }
    const breadcrumbBox = await breadcrumbs.boundingBox();
    const panelBox = await page
      .locator(".showcase-standalone-panel")
      .boundingBox();
    expect(panelBox!.y - breadcrumbBox!.y - breadcrumbBox!.height).toBeCloseTo(
      24,
      0,
    );
    await breadcrumbs
      .getByRole("link", { name: "Travel", exact: true })
      .click();
    await expect(page.locator(".showcase-result-count")).toHaveText(count);
    await expect(page.locator(".collection-detail-hero h1")).toHaveText(
      "Travel",
    );
    await page.goto(`/collection/${data.travel.name}`);
    await expect(page.locator(".collection-detail-hero h1")).toHaveText(
      data.travel.name,
    );
    await expect
      .poll(() =>
        page.evaluate(() => {
          const breadcrumb = document
            .querySelector(".showcase-breadcrumbs")!
            .getBoundingClientRect();
          const hero = document
            .querySelector(".collection-detail-hero")!
            .getBoundingClientRect();
          return Math.round(hero.top - breadcrumb.bottom);
        }),
      )
      .toBe(24);
    const topicBreadcrumb = await breadcrumbs.boundingBox();
    expect(topicBreadcrumb!.x).toBeCloseTo(breadcrumbBox!.x, 0);
    const catalog = await (
      await page.request.get(apiURL + "/api/public/categories")
    ).json();
    const category = catalog.items.find(
      (item: { name: string }) => item.name === "Travel",
    );
    const templates = await (
      await page.request.get(
        apiURL + `/api/public/templates?category_id=${category.id}`,
      )
    ).json();
    if (templates.total <= 24) {
      await page.goto(`/category/${category.slug}`);
      await expect(page.locator(".showcase-grid")).toHaveAttribute(
        "aria-busy",
        "false",
      );
      await expect(page.locator(".showcase-pagination")).toHaveCount(0);
      return;
    }
    await page.goto(`/category/${category.slug}/page/2`);
    await expect(
      page.locator('.showcase-pagination [aria-current="page"]'),
    ).toHaveText("2");
    await expect(page.locator(".showcase-grid")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await page.locator(".showcase-card a").first().click();
    await expect(page.locator(".showcase-overlay")).toBeVisible();
    await expect(page.locator(".collection-detail-hero h2")).toHaveText(
      "Travel",
    );
    await page.getByRole("button", { name: "Close template details" }).click();
    await expect(page).toHaveURL(/\/category\/travel\/page\/2$/);
    await page.reload();
    await expect(
      page.locator('.showcase-pagination [aria-current="page"]'),
    ).toHaveText("2");
    await page.locator(".showcase-locale-pill button").click();
    await page.getByRole("option", { name: "Português", exact: true }).click();
    await expect(page).toHaveURL(/\/pt-BR\/category\/travel\/page\/2$/);
    await expect(page.locator(".showcase-overlay")).toHaveCount(0);
  });
}

test("unknown category does not show the unfiltered homepage", async ({
  page,
}) => {
  await page.goto("/category/no-such-category");
  await expect(
    page.getByRole("heading", { name: "404 - Not Found", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".showcase-card")).toHaveCount(0);
});
