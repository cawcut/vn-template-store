import { test, expect } from "../support/fixtures.js";

test("video preview keeps its cover painted beneath an opaque player and removes the overlay on exit", async ({
  page,
  data,
}) => {
  await page.goto(`/collection/${data.daily.id}`);
  const card = page.locator(".showcase-card").first();
  const cover = card.locator(".showcase-cover > .app-image");
  await expect(cover).toBeVisible();
  await card.hover();
  const video = card.locator("video");
  await expect(video).toHaveAttribute("data-visible", "true");
  await expect(cover).toBeVisible();
  await expect(video).toHaveCSS("object-fit", "contain");
  expect(
    await video.evaluate((node) => getComputedStyle(node).backgroundColor),
  ).not.toBe("rgba(0, 0, 0, 0)");
  await page.mouse.move(0, 0);
  await expect(video).toHaveCount(0);
  await expect(cover).toBeVisible();
  await card.hover();
  await expect(video).toHaveAttribute("data-visible", "true");
  await video.dispatchEvent("error");
  await expect(video).toHaveCount(0);
  await expect(cover).toBeVisible();
});
