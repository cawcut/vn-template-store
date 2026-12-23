import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";
import { mkdirSync } from "node:fs";

for (const width of [1440, 390]) {
  test(`static preview shares the complete interactive layout at ${width}`, async ({
    browser,
    page,
    data,
  }) => {
    void data;
    test.setTimeout(90000);
    const path = "/template/journey-36/36";
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width, height: 1000 },
    });
    const staticPage = await context.newPage();
    expect((await staticPage.goto(apiURL + path))?.status()).toBe(200);
    await expect(staticPage.locator(".showcase-dialog")).toBeVisible();
    await expect(staticPage.locator(".showcase-meta")).toBeVisible();
    await expect(staticPage.locator(".showcase-preview-cover")).toBeVisible();
    await expect(staticPage.locator(".showcase-preview-cover")).toHaveCSS(
      "opacity",
      "1",
    );
    await expect(staticPage.locator(".showcase-preview-loading")).toHaveCount(
      0,
    );
    await expect(staticPage.locator(".showcase-tags")).toBeVisible();
    await expect(
      staticPage.locator(".showcase-app-qr-link svg"),
    ).toBeAttached();
    if (width > 600) {
      await expect(
        staticPage.locator(".showcase-app-qr-link svg"),
      ).toBeVisible();
      await expect(staticPage.locator(".showcase-app-save")).toBeVisible();
    } else
      await expect(
        staticPage.locator(".showcase-app-open:visible"),
      ).toBeVisible();
    await expect(staticPage.locator(".showcase-close")).toBeVisible();
    await expect(
      staticPage
        .locator(".showcase-detail")
        .getByRole("link", { name: "More Templates", exact: true }),
    ).toHaveCount(0);
    await expect(
      staticPage.getByRole("link", { name: "Open in VN", exact: true }),
    ).toHaveCount(width > 600 ? 0 : 1);
    const initialCopy = await staticPage
      .locator(".showcase-detail")
      .innerText();
    const initial = await staticPage.locator(".showcase-detail").boundingBox();
    mkdirSync("test-results/screenshots/static-preview", {
      recursive: true,
    });
    await staticPage.screenshot({
      path: `test-results/screenshots/static-preview/static-${width}.png`,
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(apiURL + path);
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.locator(".showcase-app-qr-link canvas")).toBeAttached();
    if (width > 600)
      await expect(page.locator(".showcase-app-qr-link canvas")).toBeVisible();
    else await expect(page.locator(".showcase-app-open:visible")).toBeVisible();
    expect(await page.locator(".showcase-detail").innerText()).toBe(
      initialCopy,
    );
    if (width > 600) {
      await expect(
        page.getByRole("link", { name: "Open in VN", exact: true }),
      ).toHaveCount(0);
      const qr = page.locator(".showcase-app-qr-link");
      await expect(qr).not.toHaveAttribute("href");
      const address = page.url();
      let applies = 0;
      page.on("request", (request) => {
        if (request.url().includes("/public/template/apply/")) applies++;
      });
      await qr.click();
      expect(page.url()).toBe(address);
      expect(applies).toBe(0);
      const download = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Save QR Code", exact: true })
        .click();
      expect((await download).suggestedFilename()).toMatch(/qr\.png$/);
    } else {
      const open = page.getByRole("link", { name: "Open in VN", exact: true });
      await expect(open).toBeVisible();
      await expect(open).toHaveAttribute("href", /VN:\/\/template\?uuid=/);
      await expect(open).toHaveCSS("height", "48px");
      await expect(open).toHaveCSS("padding-top", "12px");
      await expect(open).toHaveCSS("padding-bottom", "12px");
    }
    const hydrated = await page.locator(".showcase-detail").boundingBox();
    expect(Math.abs(initial!.width - hydrated!.width)).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
    await page.getByRole("button", { name: "Close template details" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await context.close();
  });
}
