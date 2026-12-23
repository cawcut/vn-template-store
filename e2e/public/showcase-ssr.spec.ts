import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";

for (const width of [1440, 390]) {
  test(`Showcase renders category and missing routes without JavaScript at ${width}`, async ({
    browser,
    data,
    request,
  }) => {
    void data;
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width, height: 1000 },
    });
    // External font availability must not determine SSR correctness.
    await context.route("https://fonts.gstatic.com/**", (route) =>
      route.abort(),
    );
    const page = await context.newPage();
    try {
      for (const [path, status, title] of [
        ["/category/travel", 200, "Travel"],
        ["/category/no-such-category", 404, "404 - Not Found"],
        ["/collection/unknown-missing-collection", 404, "404 - Not Found"],
        ["/tag/unknown-missing-tag", 404, "404 - Not Found"],
      ] as const) {
        const response = await request.get(apiURL + path, { timeout: 20000 });
        expect(response.status()).toBe(status);
        expect(await response.text()).toContain(title);
        const document = await page.goto(apiURL + path, {
          waitUntil: "domcontentloaded",
        });
        expect(document?.status()).toBe(status);
        await expect(
          page.getByRole("heading", { name: title, exact: true }),
        ).toBeVisible();
        await expect(page.locator(".showcase-header")).toBeVisible();
        await expect(page.locator(".showcase-footer")).toBeVisible();
        if (status === 200)
          await expect(page.locator(".showcase-card").first()).toBeVisible();
        else await expect(page.locator(".showcase-card")).toHaveCount(0);
      }
    } finally {
      await context.close();
    }
  });
}
