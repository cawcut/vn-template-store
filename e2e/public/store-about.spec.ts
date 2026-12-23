import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 768, 390, 320]) {
  test(`store about navigation and layout at ${width}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/collections");
    const actionCenters = await page
      .locator(".showcase-header-actions")
      .evaluate((element) =>
        Array.from(
          element.querySelectorAll(
            ".showcase-header-guide, .showcase-locale > button, .showcase-header-download",
          ),
        ).map((child) => {
          const rect = child.getBoundingClientRect();
          return rect.y + rect.height / 2;
        }),
      );
    expect(
      Math.max(...actionCenters) - Math.min(...actionCenters),
    ).toBeLessThanOrEqual(1);

    await page
      .locator(".showcase-footer")
      .getByRole("link", { name: "About This Store" })
      .click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.locator(".showcase-scroll > main h1")).toHaveText(
      "About This VN Template Store",
    );
    await expect(page.locator(".store-about-content ol li")).toHaveCount(0);
    await expect(
      page.locator('.showcase-navigation [aria-current="page"]'),
    ).toHaveCount(0);
    await expect(page).toHaveTitle(/About This VN Template Store/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /Discover VN video templates/,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(
      page.getByRole("link", { name: "Apache License 2.0" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/cawcut/vn-template-store/blob/main/LICENSE",
    );
    await page.locator(".showcase-header-guide").click();
    await expect(page).toHaveURL(/\/how-to-use$/);
    await expect(page.locator("main h1")).toHaveText(
      "How to Use VN Templates And QR Codes",
    );
    await expect(page.locator(".store-about-steps > li")).toHaveCount(5);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /Learn how to open VN templates/,
    );
    const question = page.getByRole("button", { name: "Do I Need VN?" });
    await expect(question).toHaveAttribute("aria-expanded", "true");
    await question.focus();
    await page.keyboard.press("Enter");
    await expect(question).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await expect(question).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByText(
        "Yes. You can browse and preview templates here without VN, but you need the VN app to fill a template with your own photos and videos.",
      ),
    ).toBeVisible();
    await expect(
      page.locator(".store-faq [data-expanded] .store-faq-answer ol li"),
    ).toHaveCount(3);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const otherQuestion = page.getByRole("button", {
      name: "What If Google Play Is Unavailable?",
    });
    await otherQuestion.click();
    await expect(otherQuestion).toHaveAttribute("aria-expanded", "true");
    await expect(question).toHaveAttribute("aria-expanded", "false");
    await page.screenshot({
      path: `/tmp/store-guide-${width}.png`,
      fullPage: true,
    });
    await page.reload();
    await expect(page.locator("main h1")).toHaveText(
      "How to Use VN Templates And QR Codes",
    );
    await page
      .getByRole("link", { name: "Browse Templates", exact: true })
      .click();
    await expect(page).toHaveURL(/\/$/);
    await page.goBack();
    await expect(page.locator("main h1")).toHaveText(
      "How to Use VN Templates And QR Codes",
    );
    await page.goBack();
    await expect(page.locator("main h1")).toHaveText(
      "About This VN Template Store",
    );
    await page.reload();
    await expect(page.locator("main h1")).toHaveText(
      "About This VN Template Store",
    );
    await page
      .locator(".showcase-breadcrumbs")
      .getByRole("link", { name: "Templates", exact: true })
      .click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/collections");
    await expect(page.locator(".collection-card").first()).toBeVisible();
  });
}
