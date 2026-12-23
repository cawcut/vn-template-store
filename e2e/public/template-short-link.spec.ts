import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";

for (const prefix of ["", "/zh-CN"]) {
  test(`template short links preserve the locale ${prefix || "default"}`, async ({
    page,
    data,
    request,
  }) => {
    void data;
    const response = await request.get(`${apiURL}${prefix}/template/33`, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(301);
    expect(response.headers().location).toMatch(
      new RegExp(`^${prefix}/detail/[^/]+/33$`),
    );
    await page.goto(`${prefix}/template/33`);
    await expect(page).toHaveURL(new RegExp(`${prefix}/detail/[^/]+/33$`));
    await expect(page.locator(".showcase-standalone-panel")).toBeVisible();
    await expect(page.locator(".showcase-overlay")).toHaveCount(0);
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.locator(".showcase-share").click();
    await expect(page.locator(".showcase-share")).toHaveAttribute(
      "data-copied",
      "true",
    );
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(copied).pathname).toBe(`${prefix}/template/33`);
    expect(new URL(copied).search).toBe("");
  });
}
