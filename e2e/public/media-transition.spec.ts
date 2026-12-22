import { test, expect } from "../support/fixtures.js";

test.use({ reducedMotion: "no-preference" });

test("list reveals an opaque first frame without fading through a hidden cover", async ({
  page,
  data,
}) => {
  void data;
  await page.goto("/");
  const card = page.locator('.showcase-card[data-template-id="36"]');
  for (let attempt = 0; attempt < 3; attempt++) {
    await card.hover();
    const video = card.locator('video[data-visible="true"]');
    await expect(video).toBeVisible();
    await expect(video).toHaveCSS("opacity", "1");
    await expect(video).toHaveCSS("transition-duration", "0s");
    await page.mouse.move(0, 0);
    await expect(card.locator("video")).toHaveCount(0);
    await expect(card.locator(".app-image")).toHaveCSS("visibility", "visible");
  }
});

for (const width of [1440, 390]) {
  test(`buffering preserves the presented video instead of flashing back to cover at ${width}`, async ({
    page,
    data,
  }) => {
    void data;
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    await page.locator('.showcase-card[data-template-id="36"] a').click();
    const video = page.locator(".showcase-media video");
    await expect(video).not.toHaveClass(/showcase-video-loading/);
    await expect(page.locator(".showcase-preview-cover")).toHaveCSS(
      "visibility",
      "visible",
    );
    await video.evaluate((player: HTMLVideoElement) => {
      player.pause();
      player.dispatchEvent(new Event("waiting"));
    });
    await expect(page.locator(".showcase-preview-loading")).toBeVisible();
    await expect(video).not.toHaveClass(/showcase-video-loading/);
    await expect(page.locator(".showcase-preview-cover")).toHaveCSS(
      "visibility",
      "visible",
    );
    await video.dispatchEvent("playing");
    await expect(page.locator(".showcase-preview-loading")).toHaveCount(0);
  });
}

test("zero-time decoder frame stays covered until playback presents a progressing frame", async ({
  page,
  data,
}) => {
  void data;
  await page.addInitScript(() => {
    let next = 0;
    const callbacks = new Map<number, (mediaTime: number) => void>();
    HTMLVideoElement.prototype.requestVideoFrameCallback = function (callback) {
      const id = ++next;
      callbacks.set(id, (mediaTime) =>
        callback(performance.now(), {
          mediaTime,
        } as VideoFrameCallbackMetadata),
      );
      return id;
    };
    HTMLVideoElement.prototype.cancelVideoFrameCallback = (id) => {
      callbacks.delete(id);
    };
    Object.assign(window, {
      releasePreviewFrames: (mediaTime: number) => {
        const pending = [...callbacks.values()];
        callbacks.clear();
        for (const callback of pending) callback(mediaTime);
      },
    });
  });
  await page.goto("/");
  await page.locator('.showcase-card[data-template-id="36"] a').click();
  const video = page.locator(".showcase-media video");
  await expect(video).toHaveJSProperty("readyState", 4);
  await video.dispatchEvent("canplay");
  await expect(video).toHaveClass(/showcase-video-loading/);
  await expect(page.locator(".showcase-preview-cover")).toHaveCSS(
    "visibility",
    "visible",
  );
  const release = (mediaTime: number) =>
    page.evaluate(
      (time) =>
        (
          window as Window & { releasePreviewFrames: (time: number) => void }
        ).releasePreviewFrames(time),
      mediaTime,
    );
  await release(0);
  await expect(video).toHaveClass(/showcase-video-loading/);
  await release(0.04);
  await expect(video).not.toHaveClass(/showcase-video-loading/);
  await expect(page.locator(".showcase-preview-cover")).toHaveCSS(
    "visibility",
    "visible",
  );
});

test("repeated pointer entry keeps the cover painted while mounting and removing video overlays", async ({
  page,
  data,
}) => {
  void data;
  await page.goto("/");
  const card = page.locator('.showcase-card[data-template-id="36"]');
  await card.scrollIntoViewIfNeeded();
  const cover = card.locator(".app-image");
  for (let i = 0; i < 8; i++) {
    await card.hover();
    const video = card.locator("video");
    await expect(video).toHaveAttribute("data-visible", "true");
    await expect(cover).toHaveCSS("visibility", "visible");
    await expect(cover).toHaveAttribute("data-state", "loaded");
    await expect(video).toHaveCSS("opacity", "1");
    await expect(video).toHaveCSS("transition-duration", "0s");
    await page.mouse.move(0, 200);
    await expect(video).toHaveCount(0);
    await expect(cover).toHaveCSS("visibility", "visible");
    await expect(cover).toHaveAttribute("data-state", "loaded");
  }
});

test("browsers without video frame callbacks wait for playback progression", async ({
  page,
  data,
}) => {
  void data;
  await page.addInitScript(() => {
    Object.defineProperty(
      HTMLVideoElement.prototype,
      "requestVideoFrameCallback",
      { value: undefined },
    );
  });
  await page.goto("/");
  const card = page.locator('.showcase-card[data-template-id="36"]');
  await card.hover();
  const video = card.locator('video[data-visible="true"]');
  await expect(video).toBeVisible();
  const state = await video.evaluate((player: HTMLVideoElement) => ({
    time: player.currentTime,
    frames: player.getVideoPlaybackQuality().totalVideoFrames,
  }));
  expect(state.time).toBeGreaterThan(0);
  expect(state.frames).toBeGreaterThan(1);
  await expect(card.locator(".app-image")).toHaveCSS("visibility", "visible");
});

test("blocked autoplay exposes loaded video controls without another frame callback", async ({
  page,
  data,
}) => {
  void data;
  await page.addInitScript(() => {
    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.muted) return originalPlay.call(this);
      this.pause();
      return new Promise((_resolve, reject) => {
        const blocked = () =>
          reject(new DOMException("Autoplay blocked", "NotAllowedError"));
        if (this.readyState >= 2) blocked();
        else this.addEventListener("loadeddata", blocked, { once: true });
      });
    };
    HTMLVideoElement.prototype.requestVideoFrameCallback = () => 1;
    HTMLVideoElement.prototype.cancelVideoFrameCallback = () => {};
  });
  await page.goto("/");
  await page.locator('.showcase-card[data-template-id="36"] a').click();
  const video = page.locator(".showcase-media video");
  await expect(video).toHaveJSProperty("readyState", 4);
  await expect(video).not.toHaveClass(/showcase-video-loading/);
  await expect(video).toHaveCSS("opacity", "1");
  await expect(video).toHaveJSProperty("controls", true);
  await expect(video).toHaveJSProperty("paused", true);
});
