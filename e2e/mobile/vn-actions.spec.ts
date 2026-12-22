import { test, expect } from "../support/fixtures.js";
import { webURL } from "../support/environment.js";

for (const width of [320, 390, 600])
  test(`mobile preview only shows Open in VN at ${width}`, async ({
    page,
    data,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/collection/${data.daily.id}`);
    await expect(page.locator(".showcase-brand .app-image")).toBeVisible();
    await expect(page.locator(".showcase-store-name")).toBeHidden();
    await page.locator(".showcase-card a").first().click();
    const app = page.getByRole("dialog").locator(".showcase-app");
    await expect(
      app.getByRole("link", { name: "Open in VN", exact: true }),
    ).toBeVisible();
    await expect(
      app.getByRole("link", { name: "Open in VN", exact: true }),
    ).toHaveAttribute("href", /host=.*tls=0/);
    await expect(app.locator(".showcase-app-qr-link")).toBeHidden();
    await expect(app.locator(".showcase-app-guide")).toBeHidden();
    await expect(app.locator(".showcase-app-download")).toBeHidden();
    await expect(
      app.getByRole("button", { name: "Try Again", exact: true }),
    ).toHaveCount(0);
    expect(await app.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: `test-results/screenshots/preview-actions/preview-mobile-${width}.png`,
    });
  });

for (const [platform, userAgent, store] of [
  [
    "iPhone",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0",
    "https://apps.apple.com/app/id1343581380",
  ],
  [
    "Android",
    "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36 MicroMessenger/8.0",
    "https://play.google.com/store/apps/details?id=com.frontrow.vlog",
  ],
])
  test(`${platform} embedded browser exposes matching store after Open in VN`, async ({
    browser,
    data,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent,
      hasTouch: true,
      isMobile: true,
    });
    try {
      const page = await context.newPage();
      await page.goto(webURL + `/collection/${data.daily.id}`);
      await page.locator(".showcase-card a").first().click();
      const app = page.locator(".showcase-app");
      await expect(
        app.getByRole("link", { name: "Download VN", exact: true }),
      ).toHaveCount(0);
      await app.getByRole("link", { name: "Open in VN", exact: true }).click();
      await expect(app.getByRole("status")).toContainText("Safari");
      await expect(
        app.getByRole("link", { name: "Download VN", exact: true }),
      ).toHaveAttribute("href", store);
    } finally {
      await context.close();
    }
  });
