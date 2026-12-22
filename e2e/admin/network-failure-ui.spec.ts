import { test, expect, login } from "../support/fixtures.js";
import { editCollection } from "../support/actions.js";

test("failed upload settings and images show placeholders without retry controls", async ({
  adminPage: page,
  data,
}) => {
  await page.route("**/api/admin/uploads/limits", (route) =>
    route.abort("failed"),
  );
  await page.route("**/*", (route) =>
    new URL(route.request().url()).pathname === "/api/admin/uploads/limits" ||
    ["image", "media"].includes(route.request().resourceType())
      ? route.abort("failed")
      : route.continue(),
  );
  await page.goto("/admin/collections");
  const panel = await editCollection(page, data.travel.name);
  const banner = panel.getByRole("group", {
    name: "Banner Image",
    exact: true,
  });
  await expect(banner.locator(".app-image[data-state=error]")).toBeVisible();
  await expect(banner.locator(".app-image-fallback svg")).toBeVisible();
  await expect(
    panel.getByText(/Retry|Preview unavailable in this browser/i),
  ).toHaveCount(0);
  const remove = banner.getByRole("button", {
    name: "Remove Banner Image",
    exact: true,
  });
  await expect(remove).toBeDisabled();
  await expect(remove).toHaveAttribute("data-tone", "destructive");
  const color = await remove.evaluate((node) => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-danger)";
    node.append(probe);
    const expected = getComputedStyle(probe).color;
    probe.remove();
    return { actual: getComputedStyle(node).color, expected };
  });
  expect(color.actual).toBe(color.expected);
  await expect(remove).toHaveCSS("opacity", "1");
});

for (const path of [
  "categories",
  "templates",
  "collections",
  "settings/general",
]) {
  test(`initial request failure in ${path} shows the shared load error`, async ({
    page,
  }) => {
    await login(page);
    await page.route("**/api/admin/**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/api/admin/me") return route.continue();
      return route.abort("failed");
    });
    await page.goto(`/admin/${path}`);
    await expect(
      page.getByText("Couldn't Load", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Try Again", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(/retry upload settings|retry loading|please retry/i),
    ).toHaveCount(0);
  });
}

test("failed template video uses Image fallback and has no preview failure copy", async ({
  adminPage: page,
}) => {
  await page.route("**/*", (route) =>
    route.request().resourceType() === "media"
      ? route.abort("failed")
      : route.continue(),
  );
  await page.goto("/admin/templates");
  const row = page.locator("tbody tr").first();
  await row.getByRole("button", { name: /^Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const panel = page.getByRole("dialog", {
    name: "Edit Template",
    exact: true,
  });
  const preview = panel
    .locator(".template-file-card")
    .filter({ has: page.locator(".app-image[aria-label='Preview video']") });
  await expect(
    preview.locator(".app-image[data-state=error] .app-image-fallback svg"),
  ).toBeVisible();
  await expect(panel.getByText(/Preview unavailable|Retry/i)).toHaveCount(0);
});

test("background refresh failure preserves collection rows without retry actions", async ({
  adminPage: page,
  data,
}) => {
  await page.goto("/admin/collections");
  const row = page.locator("tbody tr").filter({ hasText: data.travel.name });
  await expect(row).toBeVisible();
  await page.route("**/api/admin/collections", (route) =>
    route.request().method() === "GET"
      ? route.abort("failed")
      : route.continue(),
  );
  const failedRefresh = page.waitForEvent(
    "requestfailed",
    (request) => new URL(request.url()).pathname === "/api/admin/collections",
  );
  await row
    .getByRole("switch")
    .first()
    .locator("xpath=ancestor::label[1]")
    .click();
  await failedRefresh;
  await expect(page.locator(".admin-toast")).toHaveCount(0);
  await expect(page.getByText("Couldn't Load", { exact: true })).toHaveCount(0);
  await expect(row).toBeVisible();
  await expect(page.getByRole("button", { name: /retry/i })).toHaveCount(0);
});
