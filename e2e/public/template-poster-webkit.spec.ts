import { test, expect } from "../support/fixtures.js";

test.use({ browserName: "webkit", viewport: { width: 390, height: 844 } });
test("mobile WebKit preserves native image saving and restores sharing", async ({
  page,
  data,
}) => {
  void data;
  await page.goto("/template/journey-33/33");
  await page.locator(".showcase-share").click();
  await page
    .getByRole("button", { name: "Create a Poster", exact: false })
    .click();
  const poster = page.getByRole("dialog", {
    name: "Template Poster",
    exact: true,
  });
  await expect(poster.locator(".template-poster-image")).toBeVisible();
  const image = poster.locator(".template-poster-image");
  await expect(image).toHaveAttribute("src", /^data:image\/png;base64,/);
  const pending = page.waitForEvent("download");
  await poster
    .getByRole("button", { name: "Save Poster", exact: true })
    .click();
  expect((await pending).suggestedFilename()).toMatch(/-poster\.png$/);
  await expect(poster).toBeVisible();
  await expect(page.locator(".template-poster-save-overlay")).toHaveCount(0);
  const supportsTouchCallout = await page.evaluate(() =>
    CSS.supports("-webkit-touch-callout", "default"),
  );
  if (supportsTouchCallout)
    await expect(image).toHaveCSS("-webkit-touch-callout", "default");
  expect(
    await image.evaluate((node) => {
      const event = new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
      });
      node.dispatchEvent(event);
      return event.defaultPrevented;
    }),
  ).toBe(false);
  expect(
    await image.evaluate((node: HTMLImageElement) => node.naturalWidth),
  ).toBe(1080);
  await poster
    .getByRole("button", { name: "Back to Sharing", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Share Template", exact: true }),
  ).toBeVisible();
});
