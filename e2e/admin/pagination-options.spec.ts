import { test, expect } from "../support/fixtures.js";

for (const collection of [false, true]) {
  test(`pagination supports 25 through 200 for ${collection ? "collection templates" : "templates"}`, async ({
    adminPage: page,
    data,
  }) => {
    await page.goto(
      collection
        ? `/admin/collections/${data.travel.id}/templates`
        : "/admin/templates",
    );
    const navigation = page.getByRole("navigation", { name: "Pagination" });
    await expect(navigation).toBeVisible();
    await expect(page.locator("tbody tr")).toHaveCount(25);
    await navigation.getByRole("button", { name: /Rows per page/ }).click();
    await expect(page.getByRole("option")).toHaveText([
      "25",
      "50",
      "100",
      "200",
    ]);
    const response = page.waitForResponse(
      (r) =>
        r.url().includes("page_size=200") &&
        r.url().includes("/api/admin/") &&
        r.request().method() === "GET",
    );
    await page.getByRole("option", { name: "200", exact: true }).click();
    expect((await (await response).json()).page_size).toBe(200);
    await expect(page.locator("tbody tr")).toHaveCount(collection ? 30 : 36);
    await expect(
      navigation.getByRole("button", { name: "Next page", exact: true }),
    ).toBeDisabled();
  });
}

for (const total of [0, 24, 25, 26]) {
  test(`pagination is ${total <= 25 ? "hidden" : "visible"} for ${total} results`, async ({
    adminPage: page,
  }) => {
    await page.route("**/api/admin/templates?*", async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({
        response,
        json: { ...body, total, items: body.items.slice(0, total) },
      });
    });
    await page.goto("/admin/templates");
    await expect(page.locator("tbody tr")).toHaveCount(Math.min(total, 25));
    await expect(
      page.getByRole("navigation", { name: "Pagination" }),
    ).toHaveCount(total <= 25 ? 0 : 1);
  });
}
