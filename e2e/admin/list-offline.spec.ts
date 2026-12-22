import { test, expect, login } from "../support/fixtures.js";

for (const resource of ["templates", "categories", "collections"]) {
  test(`${resource} shows a load failure without cached data when offline`, async ({
    page,
    data,
  }) => {
    void data;
    await login(page);
    await page.route(`**/api/admin/${resource}*`, (route) =>
      route.abort("internetdisconnected"),
    );
    await page.goto(`/admin/${resource}`);
    await expect(
      page.getByText("Couldn't Load", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Please check your connection and try again.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Try Again", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("We Couldn't Find a Match", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByText(`No ${resource[0].toUpperCase()}${resource.slice(1)}`, {
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(page.locator(".admin-list-toolbar")).toHaveCount(0);
    await expect(page.getByRole("searchbox")).toHaveCount(0);
    const results = await page.locator(".admin-list-results").boundingBox();
    const message = await page
      .locator(".admin-list-results .ui-empty-result")
      .boundingBox();
    expect(results).not.toBeNull();
    expect(message).not.toBeNull();
    expect(
      Math.abs(
        message!.y + message!.height / 2 - (results!.y + results!.height / 2),
      ),
    ).toBeLessThan(2);
    await page.unroute(`**/api/admin/${resource}*`);
    await page.getByRole("button", { name: "Try Again", exact: true }).click();
    await expect(page.locator("tbody tr[data-key]").first()).toBeVisible();
    await expect(page.getByText("Couldn't Load", { exact: true })).toHaveCount(
      0,
    );
  });
}

for (const resource of ["templates", "categories", "collections"]) {
  test(`${resource} does not hide offline errors behind an empty cache`, async ({
    page,
    data,
  }) => {
    void data;
    await login(page);
    await page.route(`**/api/admin/${resource}*`, (route) =>
      route.fulfill({ json: { items: [], total: 0 } }),
    );
    await page.goto(`/admin/${resource}`);
    await expect(page.locator(".admin-list-results")).toContainText(
      `No ${resource[0].toUpperCase()}${resource.slice(1)}`,
    );
    await page.goto("/admin/settings/general");
    await expect(
      page.getByRole("textbox", { name: "Name", exact: true }),
    ).toBeVisible();
    await page.unroute(`**/api/admin/${resource}*`);
    await page.route(`**/api/admin/${resource}*`, (route) =>
      route.abort("internetdisconnected"),
    );
    await page.goto(`/admin/${resource}`);
    await expect(
      page.getByText("Couldn't Load", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Try Again", exact: true }),
    ).toBeVisible();
  });

  test(`${resource} preserves cached rows while offline`, async ({
    page,
    data,
  }) => {
    void data;
    await login(page);
    await page.goto(`/admin/${resource}`);
    await expect(page.locator("tbody tr[data-key]").first()).toBeVisible();
    const firstRow =
      (await page.locator("tbody tr[data-key]").first().textContent()) ?? "";
    await page.goto("/admin/settings/general");
    await expect(
      page.getByRole("textbox", { name: "Name", exact: true }),
    ).toBeVisible();
    await page.route(`**/api/admin/${resource}*`, (route) =>
      route.abort("internetdisconnected"),
    );
    await page.goto(`/admin/${resource}`);
    await expect(page.locator("tbody tr[data-key]").first()).toHaveText(
      firstRow,
    );
    await expect(page.getByText("Couldn't Load", { exact: true })).toHaveCount(
      0,
    );
  });
}
