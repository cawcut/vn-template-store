import { test, expect } from "../support/fixtures.js";

for (const width of [390, 768]) {
  test(`standalone action stays at the viewport bottom at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/template/journey-01/1");
    const panel = page.locator(".showcase-standalone-panel");
    const bar = page.locator(".showcase-standalone-mobile-action");
    const button = page.getByRole("link", { name: "Open in VN", exact: true });
    await expect(button).toBeVisible();
    await expect(button).toHaveCount(1);
    await expect(panel).toHaveCSS("border-top-width", "0px");
    await expect(panel).toHaveCSS("border-radius", "0px");
    const initial = await bar.boundingBox();
    expect(initial!.y + initial!.height).toBeCloseTo(844, 0);
    expect(initial!.height).toBe(72);
    expect((await button.boundingBox())!.height).toBe(40);
    await page.locator(".showcase-scroll").evaluate((viewport) => {
      viewport.scrollTop = viewport.scrollHeight;
    });
    await expect
      .poll(async () => (await bar.boundingBox())!.y)
      .toBe(initial!.y);
    const footer = await page.locator(".showcase-footer").boundingBox();
    expect(footer!.y + footer!.height).toBeLessThanOrEqual(initial!.y + 1);
    expect(
      await button.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return node.contains(
          document.elementFromPoint(
            rect.x + rect.width / 2,
            rect.y + rect.height / 2,
          ),
        );
      }),
    ).toBe(true);
    await page.setViewportSize({ width, height: 650 });
    await expect
      .poll(async () => {
        const rect = await bar.boundingBox();
        return rect!.y + rect!.height;
      })
      .toBe(650);
    await page.locator(".showcase-locale-pill button").click();
    await page.getByRole("option", { name: "Português", exact: true }).click();
    await expect(bar).toBeVisible();
    await expect(page.locator(".showcase-overlay")).toHaveCount(0);
    await page.goto("/");
    await expect(bar).toHaveCount(0);
  });
}

test("desktop detail retains its panel and hides the fixed action", async ({
  page,
}) => {
  await page.goto("/template/journey-01/1");
  await expect(page.locator(".showcase-standalone h1")).toBeVisible();
  await expect(page.locator(".showcase-standalone-panel")).toHaveCSS(
    "border-top-width",
    "1px",
  );
  await expect(page.locator(".showcase-standalone-mobile-action")).toBeHidden();
});

test.describe("embedded mobile browser", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile MicroMessenger/8.0",
  });
  test("fixed action opens a reachable browser hint from the footer", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/template/journey-01/1");
    const button = page.getByRole("link", { name: "Open in VN", exact: true });
    await expect(button).toBeVisible();
    await page.locator(".showcase-scroll").evaluate((viewport) => {
      viewport.scrollTop = viewport.scrollHeight;
    });
    await button.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(button).toBeFocused();
  });
});
