import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";
import { mkdirSync } from "node:fs";

for (const width of [1440, 390])
  test(`unlisted previews reuse the shared error in dialogs and standalone pages at ${width}px`, async ({
    page,
    adminApi,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(apiURL + "/");
    const card = page.locator(".showcase-card a").first();
    await card.waitFor();
    await card.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const originalUrl = page.url();
    const id = originalUrl.split("/").at(-1)!;
    await expect(dialog.locator(".showcase-meta")).toBeVisible();
    await page.getByRole("button", { name: "Close template details" }).click();
    expect(
      (
        await adminApi.patch("/api/admin/templates/" + id, {
          data: { status: "unlisted" },
        })
      ).ok(),
    ).toBeTruthy();
    try {
      await card.click();
      await expect(
        dialog.getByText("Template Not Found", { exact: true }),
      ).toBeVisible();
      await expect(
        dialog.locator(".showcase-load-error.ui-empty-result"),
      ).toBeVisible();
      await expect(
        dialog.getByText("This template has been removed or does not exist.", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(dialog.locator(".ui-empty-icon")).toHaveCount(0);
      await expect(dialog.locator("h2")).toHaveCSS("font-size", "23px");
      await expect(dialog.locator("h2")).toHaveCSS("font-weight", "600");
      await expect(dialog.locator("h2")).toHaveCSS("line-height", "32px");
      await expect(dialog.locator("h2")).toHaveCSS("color", "rgb(33, 36, 39)");
      await expect(dialog.locator(".ui-empty-description")).toHaveCSS(
        "font-size",
        "13px",
      );
      await expect(dialog.locator(".ui-empty-description")).toHaveCSS(
        "color",
        "rgb(80, 86, 94)",
      );
      expect((await page.locator(".showcase-modal").boundingBox())!.width).toBe(
        Math.min(420, width - 32),
      );

      await expect(dialog.locator("video")).toHaveCount(0);
      expect(page.url()).toBe(originalUrl);
      await page
        .getByRole("button", { name: "Close template details" })
        .click();
      await expect(dialog).toHaveCount(0);
      const response = await page.goto(originalUrl);
      expect(response?.status()).toBe(404);
      const missing = page.locator("main.showcase-not-found");
      await expect(
        missing.getByRole("heading", {
          name: "Template Not Found",
          exact: true,
        }),
      ).toBeVisible();
      await expect(missing.locator(".ui-empty-result")).toBeVisible();
      await expect(dialog).toHaveCount(0);
      await expect(page.locator(".showcase-standalone-panel")).toHaveCount(0);
      expect(page.url()).toBe(originalUrl);
      expect((await page.reload())?.status()).toBe(404);
      await expect(missing).toBeVisible();
      await expect(missing.locator(".ui-empty-icon")).toHaveCount(0);
      mkdirSync("test-results/screenshots/unlisted-preview", {
        recursive: true,
      });
      await page.screenshot({
        path: `test-results/screenshots/unlisted-preview/missing-${width}.png`,
      });
      await page.locator(".showcase-brand").click();
      await expect(missing).toHaveCount(0);
      await expect(page).toHaveURL(apiURL + "/");
    } finally {
      await adminApi.patch("/api/admin/templates/" + id, {
        data: { status: "listed" },
      });
    }
  });
