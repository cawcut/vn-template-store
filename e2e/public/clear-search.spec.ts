import { readFileSync } from "node:fs";
import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";
import { showcaseLocales } from "../../src/showcase-locales.js";

test("all Showcase languages clear search without leaving the selected category", async ({
  page,
  data,
}) => {
  void data;
  test.setTimeout(120000);
  const categories = await (
    await page.request.get(apiURL + "/api/public/categories")
  ).json();
  const category = categories.items[0];
  for (const locale of showcaseLocales) {
    const catalog = JSON.parse(
      readFileSync(`web/src/i18n/messages/${locale}.json`, "utf8"),
    );
    const path = `/${locale}/category/${category.slug}`;
    await page.goto(apiURL + path);
    await expect(page.locator(".showcase-card").first()).toBeVisible();
    await page.getByRole("searchbox").fill("clear-search-no-match-30198");
    await page.getByRole("searchbox").press("Enter");
    const empty = page.locator(".showcase-empty");
    await expect(
      empty.getByText(catalog.common.empty.tryADifferentSearchKeyword, {
        exact: true,
      }),
    ).toBeVisible();
    const clear = empty.getByRole("button", {
      name: catalog.common.actions.clearSearchTitleCase,
      exact: true,
    });
    await expect(clear).toBeVisible();
    await clear.click();
    await expect(page.getByRole("searchbox")).toHaveValue("");
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(page.locator(".showcase-card").first()).toBeVisible();
  }
});
