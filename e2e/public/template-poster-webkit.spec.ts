import { readFile } from "node:fs/promises";
import { test, expect } from "../support/fixtures.js";

test.use({ browserName: "webkit", viewport: { width: 390, height: 844 } });
test("mobile WebKit exports a real poster PNG and restores sharing", async ({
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
  const pending = page.waitForEvent("download");
  await poster
    .getByRole("button", { name: "Download Poster", exact: true })
    .click();
  const file = await pending;
  const bytes = await readFile((await file.path())!);
  expect(bytes.readUInt32BE(16)).toBe(1080);
  expect(bytes.readUInt32BE(20)).toBeGreaterThanOrEqual(1280);
  expect(bytes.readUInt32BE(20)).toBeLessThanOrEqual(1920);
  await poster
    .getByRole("button", { name: "Back to Sharing", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Share Template", exact: true }),
  ).toBeVisible();
});
