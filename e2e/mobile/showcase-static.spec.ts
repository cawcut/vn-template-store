import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";

test("mobile fullscreen preview keeps the tag page and exposes the app link", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto(apiURL + "/tag/journey/page/2");
  await expect(page.locator(".showcase-card")).toHaveCount(6);
  const card = page.locator(".showcase-card").first();
  await expect(card.locator("video")).toHaveCount(0);
  await card.locator("a").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const modal = page.locator(".showcase-modal");
  const box = await modal.boundingBox();
  expect(box).not.toBeNull();
  const viewport = page.viewportSize()!;
  expect(Math.abs(box!.width - viewport.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(box!.height - viewport.height)).toBeLessThanOrEqual(1);
  const open = dialog.getByRole("link", {
    name: "Open in VN",
    exact: true,
  });
  await expect(open).toBeVisible();
  await expect(open).toHaveAttribute("href", /^VN:\/\/template\?uuid=/);
  await page.screenshot({
    path: "test-results/screenshots/mobile-fullscreen.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Close template details" }).click();
  await expect(page).toHaveURL(/\/tag\/journey\/page\/2$/);
  await expect(page.locator(".showcase-card")).toHaveCount(6);
});
