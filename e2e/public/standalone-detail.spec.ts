import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 390]) {
  test(`detail navigation preserves page and modal modes at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    const card = page.locator(".showcase-card a").first();
    await expect(card).toBeVisible();
    const href = await card.getAttribute("href");
    await card.click();
    await expect(page.locator(".showcase-overlay")).toBeVisible();
    await page.reload();
    await expect(page.locator(".showcase-standalone h1")).toBeVisible();
    await expect(page.locator(".showcase-search-slot")).toHaveCount(0);
    await expect(page.locator(".showcase-overlay")).toHaveCount(0);
    await page.locator(".showcase-locale-pill button").click();
    await page
      .getByRole("option", { name: "\u7b80\u4f53\u4e2d\u6587", exact: true })
      .click();
    await expect(page.locator(".showcase-standalone h1")).toBeVisible();
    await expect(page.locator(".showcase-overlay")).toHaveCount(0);
    await page.goto(href!);
    await expect(page.locator(".showcase-standalone")).toBeVisible();
    await expect(page.locator(".showcase-overlay")).toHaveCount(0);
    await expect(page.locator(".showcase-standalone h1")).toBeVisible();
    await page.reload();
    await expect(page.locator(".showcase-standalone h1")).toBeVisible();
    await expect(page.locator(".showcase-overlay")).toHaveCount(0);
    await page.goto("/zh-CN" + href);
    await expect(page.locator(".showcase-standalone h1")).toBeVisible();
    await expect(page.locator(".showcase-overlay")).toHaveCount(0);
  });
}

test("missing templates retain the standalone layout and localized empty state", async ({
  page,
}) => {
  await page.goto("/template/missing/999999999");
  await expect(page.locator(".showcase-not-found")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Template Not Found", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".showcase-overlay")).toHaveCount(0);
  await expect(page.locator(".showcase-related")).toHaveCount(0);
});
