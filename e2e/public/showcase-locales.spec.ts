import { readFileSync } from "node:fs";
import { test, expect } from "../support/fixtures.js";
import { apiURL, webURL } from "../support/environment.js";
import { showcaseLocales, localePrefix } from "../../src/showcase-locales.js";

test("all locales publish translated static HTML and keep localized navigation", async ({
  page,
  data,
}) => {
  void data;
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const locale of showcaseLocales) {
    const prefix = localePrefix(locale);
    const response = await page.request.get(apiURL + prefix + "/");
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain(`<html lang="${locale}"`);
    expect(html).toContain("showcase-data");
    const catalog = JSON.parse(
      readFileSync(`web/src/i18n/messages/${locale}.json`, "utf8"),
    );
    expect(html).toContain(catalog.showcase.text.templates);
    expect(html).toContain('hreflang="x-default"');
    expect(html).toContain('href="' + prefix + '/collections"');
    await page.goto(apiURL + prefix + "/");
    await expect(page.locator(".showcase-card").first()).toBeVisible();
    await expect(page.locator(".showcase-locale")).toHaveCount(2);
    await page.locator(".showcase-card a").first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(new URL(page.url()).pathname).toMatch(
      new RegExp("^" + prefix + "/template/"),
    );
    await page.reload();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.goto(apiURL + prefix + "/collections");
    await expect(page.locator(".showcase-footer")).toBeVisible();
    const topic = await page.request.get(
      apiURL + prefix + "/tag/journey/page/2",
    );
    expect(topic.status()).toBe(200);
    expect(await topic.text()).toContain(
      'href="' + webURL + (locale === "en" ? "" : prefix) + '/tag/journey/page/2"',
    );
    const missing = await page.request.get(
      apiURL + prefix + "/tag/journey/page/999",
    );
    expect(missing.status()).toBe(404);
  }
  expect(errors).toEqual([]);
});

test("both switchers preserve route, query and hash and support keyboard dismissal", async ({
  page,
}) => {
  await page.goto(
    apiURL + "/tag/journey/page/2?source=locale#preview",
  );
  await page.locator(".showcase-locale-pill button").click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await page.locator(".showcase-locale-pill button").click();
  await page.getByRole("option", { name: "日本語", exact: true }).click();
  await expect(page).toHaveURL(
    /\/ja\/tag\/journey\/page\/2\?source=locale#preview$/,
  );
  await page.locator(".showcase-locale-footer button").click();
  await page.getByRole("option", { name: "English", exact: true }).click();
  await expect(page).toHaveURL(
    apiURL + "/tag/journey/page/2?source=locale#preview",
  );
  await page.screenshot({
    path: "test-results/screenshots/preview-actions/desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.locator(".showcase-brand .showcase-store-name"),
  ).toBeHidden();
  await expect(page.locator(".showcase-brand .app-image")).toBeVisible();
  await expect(page.locator(".showcase-header-download")).toBeVisible();
  await expect(page.locator(".showcase-footer-download")).toHaveCount(0);
  const logo = await page.locator(".showcase-brand").boundingBox();
  const actions = await page.locator(".showcase-header-actions").boundingBox();
  expect(actions!.x).toBeGreaterThan(logo!.x + logo!.width);
  expect(
    Math.abs(actions!.y + actions!.height / 2 - logo!.y - logo!.height / 2),
  ).toBeLessThan(2);
  await page.locator(".showcase-locale-pill button").click();
  const box = await page.getByRole("listbox").boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: "test-results/screenshots/preview-actions/mobile.png",
    fullPage: true,
  });
  await page.getByRole("option", { name: "한국어", exact: true }).click();
  await expect(page).toHaveURL(
    /\/ko\/tag\/journey\/page\/2\?source=locale#preview$/,
  );
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
});

test("refreshed site language overrides stale snapshots only on unprefixed routes", async ({
  page,
}) => {
  await page.route("**/api/public/store", async (route) => {
    const response = await route.fetch();
    const store = await response.json();
    await route.fulfill({ response, json: { ...store, site_language: "ja" } });
  });
  await page.goto(apiURL + "/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.locator(".showcase-locale-pill button")).toContainText(
    "日本語",
  );
  await page.locator(".showcase-locale-pill button").click();
  await page.getByRole("option", { name: "English", exact: true }).click();
  await expect(page).toHaveURL(apiURL + "/en/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.locator(".showcase-locale-pill button").click();
  await page.getByRole("option", { name: "日本語", exact: true }).click();
  await expect(page).toHaveURL(apiURL + "/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await page.goto(apiURL + "/en/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(".showcase-locale-pill button")).toContainText(
    "English",
  );
});

test("tab titles follow template, tag and store route context", async ({
  page,
  data,
}) => {
  void data;
  const store = await (
    await page.request.get(apiURL + "/api/public/store")
  ).json();
  const name = store.store_name?.trim() || "VN Template Store";
  await page.goto(apiURL + "/");
  await expect(page).toHaveTitle(name);
  const card = page.locator(".showcase-card").first();
  await card.locator("a").first().click();
  await expect(page).toHaveTitle(new RegExp(` - ${name}$`));
  await page.goto(apiURL + "/tag/journey");
  await expect(page).toHaveTitle(`journey - ${name}`);
  const taggedCard = page.locator(".showcase-card").first();
  await taggedCard.locator("a").first().click();
  await expect(page).toHaveTitle(new RegExp(` - journey - ${name}$`));
});
