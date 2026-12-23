import { test, expect } from "../support/fixtures.js";

test("shared preview uses the authenticated loader for unlisted Admin templates", async ({
  adminPage: page,
  adminApi,
}) => {
  const changed = await adminApi.patch("/api/admin/templates/33", {
    data: { status: "unlisted" },
  });
  expect(changed.ok()).toBeTruthy();
  const privateRequests: string[] = [];
  const publicRequests: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path === "/api/admin/templates/33") privateRequests.push(path);
    if (path === "/api/public/templates/33") publicRequests.push(path);
  });
  try {
    await page.goto("/admin/templates/33");
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("heading", { name: "Journey 33", exact: true }),
    ).toBeVisible();
    await expect(dialog.locator(".showcase-meta")).toBeVisible();
    await expect(dialog.locator(".showcase-app-actions")).toHaveCount(0);
    await expect.poll(() => privateRequests.length).toBeGreaterThan(0);
    expect(publicRequests).toEqual([]);
    await dialog
      .getByRole("button", { name: "Close template details" })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/admin\/templates$/);
    await page.goto("/template/journey-33/33");
    await expect(page.locator(".showcase-not-found h1")).toHaveText(
      "Template Not Found",
    );
  } finally {
    expect(
      (
        await adminApi.patch("/api/admin/templates/33", {
          data: { status: "listed" },
        })
      ).ok(),
    ).toBeTruthy();
  }
});
