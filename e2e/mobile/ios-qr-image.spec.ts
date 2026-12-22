import { test, expect } from "../support/fixtures.js";
import { webURL } from "../support/environment.js";
const ua =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
for (const mode of ["share", "unsupported", "cancel"])
  test(`iPhone QR image saving uses ${mode} behavior`, async ({
    browser,
    data,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent: ua,
      hasTouch: true,
      isMobile: true,
    });
    await context.addInitScript((mode) => {
      Object.defineProperty(navigator, "canShare", {
        configurable: true,
        value: () => mode !== "unsupported",
      });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (data: ShareData) => {
          (window as any).__qrShareCalls =
            ((window as any).__qrShareCalls ?? 0) + 1;
          if (mode === "cancel")
            throw new DOMException("Cancelled", "AbortError");
          const file = data.files![0];
          (window as any).__qrImage = {
            name: file.name,
            type: file.type,
            bytes: Array.from(new Uint8Array(await file.arrayBuffer())).slice(
              0,
              8,
            ),
          };
        },
      });
    }, mode);
    const page = await context.newPage();
    let downloads = 0;
    page.on("download", () => downloads++);
    try {
      await page.goto(`${webURL}/collection/${data.daily.id}`);
      await page.locator(".showcase-card a").first().click();
      const app = page.locator(".showcase-app");
      await app
        .getByRole("button", { name: "Save QR Code", exact: true })
        .click();
      const region = app.getByRole("region", {
        name: "QR Code Image",
        exact: true,
      });
      if (mode === "unsupported") {
        await expect(region).toBeVisible();
        await expect(region.locator("img")).toHaveAttribute(
          "src",
          /^data:image\/png;base64,/,
        );
        await expect(region).toContainText("Save to Photos");
        expect(
          await region
            .locator("img")
            .evaluate((img: HTMLImageElement) => img.naturalWidth),
        ).toBeGreaterThanOrEqual(512);
        await region
          .getByRole("button", { name: "Close", exact: true })
          .click();
        await expect(region).toHaveCount(0);
      } else {
        await expect
          .poll(() => page.evaluate(() => (window as any).__qrShareCalls))
          .toBe(1);
        if (mode === "share") {
          await expect
            .poll(() => page.evaluate(() => (window as any).__qrImage?.type))
            .toBe("image/png");
          const image = await page.evaluate(() => (window as any).__qrImage);
          expect(image.name).toMatch(/^vn-template-\d+-qr.png$/);
          expect(image.bytes).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
        }
        await expect(region).toHaveCount(0);
      }
      expect(downloads).toBe(0);
    } finally {
      await context.close();
    }
  });

test("tapping the QR shares the same template handoff and browser restrictions as Open in VN", async ({
  browser,
  data,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent: ua + " MicroMessenger/8.0",
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  try {
    await page.goto(`${webURL}/collection/${data.daily.id}`);
    await page.locator(".showcase-card a").first().click();
    const app = page.locator(".showcase-app");
    const qr = app.getByRole("link", {
      name: "Use Template in VN",
      exact: true,
    });
    await expect(
      app.getByRole("link", { name: "Open in VN", exact: true }),
    ).toHaveCount(0);
    const link = await qr.getAttribute("href");
    expect(link).toMatch(/uuid=.*host=.*tls=0/);
    await qr.click();
    await expect(app.getByRole("status")).toContainText("Safari");
  } finally {
    await context.close();
  }
});
