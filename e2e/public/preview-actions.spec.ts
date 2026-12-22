import { test, expect } from "../support/fixtures.js";
test("desktop preview retains QR saving and download guidance", async ({
  page,
  data,
}) => {
  await page.goto(`/collection/${data.daily.id}`);
  await page.locator(".showcase-card a").first().click();
  const app = page.getByRole("dialog").locator(".showcase-app");
  await expect(app.locator("canvas")).toBeVisible();
  await expect(
    app.getByText("Use VN app to scan", { exact: true }),
  ).toBeVisible();
  await expect(app.locator(".showcase-app-download")).toContainText(
    "Don’t have the VN app?",
  );
  await expect(app.locator(".showcase-app-download a")).toHaveAttribute(
    "href",
    "https://vlognow.me/download",
  );
  await expect(app.locator(".showcase-app-open")).toBeHidden();
  const downloaded = page.waitForEvent("download");
  await app.getByRole("button", { name: "Save QR Code", exact: true }).click();
  expect((await downloaded).suggestedFilename()).toMatch(
    /^vn-template-\d+-qr.png$/,
  );
  await page.screenshot({
    path: "test-results/screenshots/preview-actions/preview-desktop.png",
  });
});
