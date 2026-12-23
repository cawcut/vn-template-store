import { test, expect } from "../support/fixtures.js";

async function preview(
  page: import("@playwright/test").Page,
  patch: Record<string, unknown>,
  fromList = true,
) {
  await page.route("**/api/public/templates/36", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      json: {
        ...data,
        preview_url: data.cover_url,
        creation_type: 4,
        ...patch,
      },
    });
  });
  if (!fromList) {
    await page.goto("/template/journey-36/36");
    await expect(page.getByRole("dialog")).toBeVisible();
    return;
  }
  await page.goto("/");
  const card = page.locator('.showcase-card[data-template-id="36"] a');
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

for (const width of [1440, 390]) {
  test(`photo preview has no language menu and restores keyboard focus at ${width}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.setViewportSize({ width, height: 1000 });
    await preview(page, {});
    await expect(
      page.getByRole("dialog").locator(".showcase-locale"),
    ).toHaveCount(0);
    await expect(page.locator(".showcase-header .showcase-locale")).toHaveCount(
      1,
    );
    await expect(page.locator(".showcase-footer .showcase-locale")).toHaveCount(
      1,
    );
    await expect(page.locator(".showcase-media video")).toHaveCount(0);
    await expect(page.locator(".showcase-preview-loading")).toHaveCount(0);
    const close = page.getByRole("button", { name: "Close template details" });
    await expect(page.locator(".showcase-media > img")).toHaveCSS(
      "object-fit",
      "contain",
    );
    await expect(close).toBeFocused();
    await page.screenshot({
      path: `test-results/screenshots/preview-modal-ux/photo-${width}.png`,
    });
    for (let step = 0; step < 6; step++) {
      await page.keyboard.press("Tab");
      expect(
        await page.evaluate(() =>
          Boolean(document.activeElement?.closest('[role="dialog"]')),
        ),
      ).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.locator('.showcase-card[data-template-id="36"] a'),
    ).toBeFocused();
    // Reopening reuses the decoded cover from the list/browser cache.
    await page.locator('.showcase-card[data-template-id="36"] a').click();
    await expect(page.locator(".showcase-media video")).toHaveCount(0);
    await expect(page.locator(".showcase-preview-loading")).toHaveCount(0);
    await page.getByRole("button", { name: "Close template details" }).click();
  });
  test(`long photo title wraps without clipping or hiding the close control at ${width}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.setViewportSize({ width, height: 1000 });
    await preview(page, { title: "W".repeat(128) });
    const heading = page.getByRole("dialog").getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("W".repeat(128));
    expect(
      await heading.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);
    await page.locator(".showcase-detail").evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await expect(
      page.getByRole("button", { name: "Close template details" }),
    ).toBeInViewport();
  });
  for (const kind of ["missing", "broken"]) {
    test(`${kind} media has an explicit placeholder at ${width}`, async ({
      page,
      data,
    }) => {
      void data;
      await page.setViewportSize({ width, height: 1000 });
      await page.route("**/preview-missing.png", (route) =>
        route.fulfill({ status: 404, body: "" }),
      );
      const cover = kind === "missing" ? "" : "/preview-missing.png";
      await preview(page, { cover_url: cover, preview_url: cover }, false);
      await expect(page.locator(".showcase-media-empty")).toContainText(
        "Preview Unavailable",
      );
      await expect(page.locator(".showcase-preview-loading")).toHaveCount(0);
      await expect(page.locator('.showcase-media img[src=""]')).toHaveCount(0);
    });
  }
}
