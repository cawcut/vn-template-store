import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";
import { mkdirSync } from "node:fs";
const path = "/template/journey-36/36";
const failure = "Preview Couldn't Load";
const timeout = "Preview Couldn't Load";

for (const width of [1440, 390]) {
  test(`preview debugging shows distinct failures on the cover at ${width}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(apiURL + path);
    for (const mode of ["error", "timeout"] as const) {
      await page.evaluate((value) => window.showcasePreviewDebug(value), mode);
      await expect(page.locator(".showcase-preview-failure")).toContainText(
        mode === "error" ? failure : timeout,
      );
      await expect(
        page.locator(".showcase-preview-failure > strong"),
      ).toHaveText("Preview Couldn't Load");
      await expect(
        page.locator(".showcase-preview-failure-actions"),
      ).toContainText("Please check your connection and try again.");
      await expect(page.locator(".showcase-media")).toHaveAttribute(
        "aria-busy",
        "false",
      );
      await expect(page.locator(".showcase-preview-spinner")).toHaveCount(0);
      await page.mouse.move(0, 0);
      await expect(
        page.getByRole("button", { name: "Retry", exact: true }),
      ).toHaveCSS("color", "rgb(0, 111, 255)");
      await expect(page.locator(".showcase-media > img")).toBeVisible();
      await expect(page.locator(".showcase-detail h1")).toBeVisible();
    }
    mkdirSync("test-results/screenshots/preview-video-failure", {
      recursive: true,
    });
    await page.screenshot({
      path: `test-results/screenshots/preview-video-failure/timeout-${width}.png`,
    });
    await page.reload();
    await expect(page.locator(".showcase-preview-failure")).toContainText(
      timeout,
    );
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(page.locator(".showcase-preview-failure")).toHaveCount(0);
    await expect(page.locator(".showcase-media video")).toHaveJSProperty(
      "readyState",
      4,
    );
    expect(await page.evaluate(() => window.showcasePreviewDebug())).toBe(
      "timeout",
    );
    await page.evaluate(() => window.showcasePreviewDebug("off"));
    await expect(page.locator(".showcase-preview-failure")).toHaveCount(0);
    await expect(page.locator(".showcase-media video")).toBeAttached();
    await page.getByRole("button", { name: "Close template details" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test("an aborted video request shows failure without a debug mode", async ({
  page,
  data,
}) => {
  void data;
  await page.route("**/*", (route) =>
    route.request().resourceType() === "media"
      ? route.abort("failed")
      : route.continue(),
  );
  await page.goto(apiURL + path);
  await expect(page.locator(".showcase-preview-failure")).toContainText(
    failure,
  );
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator(".showcase-preview-failure")).toContainText(
    failure,
  );
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator(".showcase-preview-failure")).toHaveCount(0);
  await expect(page.locator(".showcase-media video")).toHaveJSProperty(
    "readyState",
    4,
  );
  await expect(page.locator(".showcase-media")).toHaveAttribute(
    "aria-busy",
    "false",
  );
});

test("an unresponsive video request times out after thirty seconds without a debug mode", async ({
  page,
  data,
}) => {
  void data;
  test.setTimeout(60000);
  await page.route("**/*", (route) =>
    route.request().resourceType() === "media"
      ? new Promise<void>(() => {})
      : route.continue(),
  );
  await page.goto(apiURL + path, { waitUntil: "domcontentloaded" });
  await expect(page.locator(".showcase-preview-spinner")).toBeVisible();
  await expect(page.locator(".showcase-preview-failure")).toContainText(
    timeout,
    {
      timeout: 35000,
    },
  );
  await expect(page.locator(".showcase-media")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await expect(page.locator(".showcase-media video")).toHaveCount(0);
});
