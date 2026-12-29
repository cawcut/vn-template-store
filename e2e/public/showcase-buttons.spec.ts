import { test, expect } from "../support/fixtures.js";

test("shared links retain primary hover colors and secondary styling", async ({
  page,
  data,
}) => {
  void data;
  await page.goto("/about");
  const download = page.locator(".showcase-header-download");
  const browse = page.locator(".store-guide-browse");
  const colors = async (selector: typeof download) =>
    selector.evaluate((node) => {
      const style = getComputedStyle(node);
      return { color: style.color, background: style.backgroundColor };
    });
  await download.hover();
  const primaryHover = await colors(download);
  await browse.hover();
  expect(await colors(browse)).toEqual(primaryHover);
  const guide = page.locator(
    '.store-about-cta-actions a[data-variant="secondary"]',
  );
  await expect(guide).toHaveCSS("text-decoration-line", "none");
  await guide.focus();
  await expect(guide).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/how-to-use$/);
  await page.goto("/collections");
  await expect(
    page.locator(
      '.showcase-footer a[href="https://vlognow.me/help/templates/template-store"]',
    ),
  ).toHaveCount(0);
  await expect(
    page.locator(".showcase-footer .showcase-locale button"),
  ).toBeVisible();
});
