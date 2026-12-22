import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures.js";

const cardFor = (page: Page, name: string) =>
  page.locator(".collection-card").filter({ hasText: name });

test("missing collection banner uses the Image placeholder on cards and a topic gradient in detail", async ({
  page,
  data,
}) => {
  const collection = await data.create({
    name: `No artwork ${data.suffix}`,
    keyword: "journey",
    cover_file_id: data.travel.cover_file_id,
  });
  await page.goto("/collections");
  const image = cardFor(page, collection.name).locator(".app-image");
  await expect(image).toHaveAttribute("data-state", "error");
  await expect(image.locator("img")).toHaveCount(0);
  await cardFor(page, collection.name).click();
  const hero = page.locator(".collection-detail-hero");
  await expect(hero.locator(".app-image")).toHaveCount(0);
  await expect(hero).toHaveCSS("background-image", /gradient\(/);
  await expect(hero.getByRole("heading")).toHaveCSS("text-shadow", "none");
});

test("failed banner uses the topic gradient and a healthy banner replaces it", async ({
  page,
  data,
}) => {
  await page.route("**/files/banner.png", (route) => route.abort());
  await page.goto("/collections");
  await expect(
    cardFor(page, data.daily.name).locator(".app-image"),
  ).toHaveAttribute("data-state", "error");
  await expect(
    cardFor(page, data.travel.name).locator(".app-image"),
  ).toHaveAttribute("data-state", "error");
  await page.goto(`/collection/${data.travel.id}`);
  const badge = page.locator(
    ".collection-detail-hero .collection-featured-badge",
  );
  await expect(badge).toHaveText("HOT");
  await expect(badge.locator("svg")).toBeVisible();
  const hero = page.locator(".collection-detail-hero");
  await expect(hero.locator(".app-image")).toHaveAttribute(
    "data-state",
    "error",
  );
  await expect(hero.locator(".app-image")).toBeHidden();
  await expect(hero).toHaveCSS("background-image", /gradient\(/);
  await page.unroute("**/files/banner.png");
  await page.reload();
  await expect(hero.locator(".app-image")).toHaveAttribute(
    "data-state",
    "loaded",
  );
  await expect(hero.locator(".app-image")).toBeVisible();
  await expect(hero).toHaveCSS("background-image", "none");
});

test("collection titles and navigation remain neutral on hover and press", async ({
  page,
  data,
}) => {
  await page.goto("/");
  const card = cardFor(page, data.travel.name);
  const title = card.getByRole("heading", {
    name: data.travel.name,
    exact: true,
  });
  const neutral = await title.evaluate((item) => getComputedStyle(item).color);
  await card.hover();
  await expect
    .poll(() => title.evaluate((item) => getComputedStyle(item).color))
    .toBe(neutral);
  const all = page.locator(".showcase-section-heading a");
  await all.hover();
  await expect
    .poll(() => all.evaluate((item) => getComputedStyle(item).color))
    .toBe(neutral);
  await card.hover();
  await page.mouse.down();
  await expect
    .poll(() => title.evaluate((item) => getComputedStyle(item).color))
    .toBe(neutral);
  await page.mouse.up();
  await expect(page).toHaveURL(
    /\/collection\/[^/?]+$/,
  );
  const breadcrumb = page
    .getByLabel("Breadcrumb", { exact: true })
    .getByRole("link", { name: "Templates", exact: true });
  await breadcrumb.hover();
  await expect
    .poll(() => breadcrumb.evaluate((item) => getComputedStyle(item).color))
    .toBe(neutral);
  const more = page.getByRole("link", { name: "More Templates", exact: true });
  const moreInk = await more.evaluate((item) => getComputedStyle(item).color);
  await more.hover();
  await expect
    .poll(() => more.evaluate((item) => getComputedStyle(item).color))
    .toBe(moreInk);
});
