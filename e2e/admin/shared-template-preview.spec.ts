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
    await expect(dialog.locator(".showcase-share")).toHaveCount(0);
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

test("Admin sharing uses the public Showcase address in both copy and platform actions", async ({
  adminPage: page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          (window as any).adminSharedUrl = text;
        },
      },
    });
  });
  await page.route("**/api/admin/templates/33", async (route) => {
    const response = await route.fetch();
    const detail = await response.json();
    await route.fulfill({
      response,
      json: { ...detail, showcase_url: "https://store.example.test/jp" },
    });
  });
  await page.goto("/admin/templates/33");
  await page.locator(".showcase-share").click();
  const share = page.getByRole("dialog", {
    name: "Share Template",
    exact: true,
  });
  await expect(share.getByLabel("Template Link")).toHaveValue(
    "https://store.example.test/jp/template/33",
  );
  await share.locator(".template-share-copy").click();
  expect(await page.evaluate(() => (window as any).adminSharedUrl)).toBe(
    "https://store.example.test/jp/template/33",
  );
  const url = new URL(
    (await share
      .getByRole("link", { name: "Share on WhatsApp" })
      .getAttribute("href"))!,
  );
  expect(url.searchParams.get("linkurl")).toBe(
    "https://store.example.test/jp/template/33",
  );
});
