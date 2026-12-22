import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";
import { mkdirSync } from "node:fs";

test.use({ reducedMotion: "no-preference" });

async function wideCover(page: import("@playwright/test").Page) {
  const detail = await (
    await page.request.get(apiURL + "/api/public/templates/36")
  ).json();
  const path = new URL(detail.cover_url, apiURL).pathname;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const videoPath = new URL(detail.preview_url, apiURL).pathname;
  await page.route("**/*", async (route) => {
    if (new URL(route.request().url()).pathname === videoPath) await gate;
    await route.fallback();
  });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).pathname === path
      ? route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="360"><path fill="#e52828" d="M0 0h720v360H0z"/></svg>',
        })
      : route.fallback(),
  );
  return release;
}

for (const width of [1440, 390]) {
  test(`preview hides a differently proportioned cover behind opaque video at ${width}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.setViewportSize({ width, height: 1000 });
    const release = await wideCover(page);
    await page.goto("/");
    await page.locator('.showcase-card[data-template-id="36"] a').click();
    const media = page.locator(".showcase-media");
    const video = media.locator("video");
    const cover = media.locator(".showcase-preview-cover");
    await expect(cover).toBeVisible();
    await expect(video).toHaveCSS("opacity", "0");
    const before = await media.boundingBox();
    release();
    await expect(video).toHaveJSProperty("readyState", 4);
    await expect(video).not.toHaveClass(/showcase-video-loading/);
    await expect(media.locator(".showcase-preview-cover")).toHaveCSS(
      "visibility",
      "visible",
    );
    await expect(video).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(video).toHaveCSS("opacity", "1");
    await expect(video).toHaveCSS("transition-duration", "0s");
    expect(await media.boundingBox()).toEqual(before);
    expect(
      await video.evaluate(
        (player) => getComputedStyle(player).backgroundColor,
      ),
    ).toBe(
      await media.evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      ),
    );
    await video.evaluate((player: HTMLVideoElement) => {
      player.pause();
      player.dispatchEvent(new Event("waiting"));
    });
    await expect(cover).toHaveCSS("visibility", "visible");
    await expect(video).toHaveCSS("opacity", "1");
    expect(await media.boundingBox()).toEqual(before);
    expect(
      await media
        .locator("img")
        .evaluate(
          (image: HTMLImageElement) => image.naturalWidth / image.naturalHeight,
        ),
    ).toBe(2);
    expect(
      await video.evaluate(
        (player: HTMLVideoElement) => player.videoWidth / player.videoHeight,
      ),
    ).toBeLessThan(1);
    mkdirSync("test-results/screenshots/video-letterbox", {
      recursive: true,
    });
    await page.screenshot({
      path: `test-results/screenshots/video-letterbox/preview-${width}.png`,
    });
    await video.dispatchEvent("error");
    await expect(media.locator("video")).toHaveCount(0);
    await expect(media.locator("img")).toBeVisible();
    await expect(media.locator(".showcase-preview-failure")).toBeVisible();
  });
}

test("list video hides a differently proportioned cover and restores it on pointer leave", async ({
  page,
  data,
}) => {
  void data;
  const release = await wideCover(page);
  await page.goto("/");
  const card = page.locator('.showcase-card[data-template-id="36"]');
  await expect(card).toBeVisible();
  await expect(card.locator(".app-image img")).toBeVisible();
  await expect(card).toHaveAttribute("data-wide", "true");
  await card.hover();
  await page.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) => animation.effect?.getTiming().iterations !== Infinity,
        )
        .map((animation) => animation.finished.catch(() => {})),
    );
  });
  const before = await card.boundingBox();
  await expect(card.locator("video")).toHaveCSS("opacity", "0");
  await expect(card.locator(".app-image")).toHaveCSS("visibility", "visible");
  release();
  const video = card.locator('video[data-visible="true"]');
  await expect(video).toBeVisible();
  await expect(video).toHaveCSS("opacity", "1");
  await expect(video).toHaveCSS("transition-duration", "0s");
  expect(await card.boundingBox()).toEqual(before);
  await expect(card.locator(".app-image")).toHaveCSS("visibility", "visible");
  await expect(video).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect(
    await video.evaluate(
      (player: HTMLVideoElement) => player.videoWidth / player.videoHeight,
    ),
  ).toBeLessThan(1);
  await page.screenshot({
    path: "test-results/screenshots/video-letterbox/list.png",
  });
  await page.mouse.move(0, 0);
  await expect(card.locator("video")).toHaveCount(0);
  await expect(card.locator(".app-image")).toHaveCSS("visibility", "visible");
  expect(await card.boundingBox()).toEqual(before);
});
