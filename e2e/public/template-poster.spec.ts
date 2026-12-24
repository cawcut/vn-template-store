import { readFile } from "node:fs/promises";
import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 390]) {
  for (const mode of ["page", "modal"]) {
    test(`poster generation and PNG download in ${mode} at ${width}`, async ({
      page,
      data,
    }) => {
      void data;
      await page.setViewportSize({ width, height: 800 });
      if (mode === "modal") {
        await page.goto("/");
        await page.locator(".showcase-card a").first().click();
        await expect(page.locator(".showcase-overlay")).toBeVisible();
      } else await page.goto("/template/journey-33/33");
      const trigger = page.locator(".showcase-share");
      await trigger.click();
      await page
        .getByRole("button", { name: "Create a Poster", exact: false })
        .click();
      const poster = page.getByRole("dialog", {
        name: "Template Poster",
        exact: true,
      });
      await expect(poster).toBeVisible();
      const image = poster.locator(".template-poster-image");
      await expect(image).toBeVisible();
      const dimensions = await image.evaluate((node: HTMLImageElement) => [
        node.naturalWidth,
        node.naturalHeight,
      ]);
      expect(dimensions[0]).toBe(1080);
      expect(dimensions[1]).toBeGreaterThanOrEqual(1280);
      expect(dimensions[1]).toBeLessThanOrEqual(1920);
      const sheet = await page.locator(".template-poster-sheet").boundingBox();
      if (width === 390)
        expect(Math.abs(sheet!.y + sheet!.height - 800)).toBeLessThan(2);
      else
        expect(Math.abs(sheet!.x + sheet!.width / 2 - width / 2)).toBeLessThan(
          2,
        );
      if (width === 1440)
        expect(Math.abs(sheet!.y + sheet!.height / 2 - 400)).toBeLessThan(2);
      await expect
        .poll(() =>
          poster.evaluate((node) => node.scrollWidth <= node.clientWidth),
        )
        .toBe(true);
      await page.screenshot({
        path: `.vscode/test/CAWP-31235/poster-${mode}-${width}.png`,
      });
      const download = page.waitForEvent("download");
      await poster
        .getByRole("button", { name: "Download Poster", exact: true })
        .click();
      const file = await download;
      expect(file.suggestedFilename()).toMatch(/^vn-template-\d+-poster\.png$/);
      await file.saveAs(
        `.vscode/test/CAWP-31235/poster-download-${mode}-${width}.png`,
      );
      const bytes = await readFile((await file.path())!);
      expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(bytes.readUInt32BE(16)).toBe(1080);
      expect(bytes.readUInt32BE(20)).toBeGreaterThanOrEqual(1280);
      expect(bytes.readUInt32BE(20)).toBeLessThanOrEqual(1920);
      expect(bytes.length).toBeGreaterThan(10000);
      await poster
        .getByRole("button", { name: "Back to Sharing", exact: true })
        .click();
      const share = page.getByRole("dialog", {
        name: "Share Template",
        exact: true,
      });
      await expect(share).toBeVisible();
      await expect(share.getByRole("link")).toHaveCount(6);
      await page.keyboard.press("Escape");
      await expect(share).toHaveCount(0);
      await expect(trigger).toBeFocused();
      if (mode === "modal")
        await expect(page.locator(".showcase-overlay")).toBeVisible();
    });
  }
}

test("failed poster generation can be retried without losing the share flow", async ({
  page,
}) => {
  await page.goto("/template/journey-33/33");
  await page.locator(".showcase-share").click();
  const summary = page.locator(".template-share-summary img");
  await expect(summary).toBeVisible();
  const cover = await summary.getAttribute("src");
  let fail = true;
  await page.route(cover!, (route) =>
    fail ? route.abort() : route.continue(),
  );
  await page
    .getByRole("button", { name: "Create a Poster", exact: false })
    .click();
  const poster = page.getByRole("dialog", {
    name: "Template Poster",
    exact: true,
  });
  await expect(poster.getByRole("alert")).toContainText(
    "Could not create the poster. Please try again.",
  );
  await expect(
    poster.getByRole("button", { name: "Download Poster" }),
  ).toBeDisabled();
  fail = false;
  await poster.getByRole("button", { name: "Try Again", exact: true }).click();
  await expect(poster.locator(".template-poster-image")).toBeVisible();
  await expect(
    poster.getByRole("button", { name: "Download Poster" }),
  ).toBeEnabled();
});

test("poster uses the store logo, template metadata and VN import instructions", async ({
  page,
}) => {
  await page.route("**/api/public/store", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      response,
      json: {
        ...data,
        store_name: "Studio Lights Store",
        logo:
          "data:image/svg+xml," +
          encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88"><rect width="88" height="88" fill="#ec4737"/></svg>',
          ),
      },
    });
  });
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    (window as any).posterText = [];
    CanvasRenderingContext2D.prototype.fillText = function (
      text: string,
      x: number,
      y: number,
      maxWidth?: number,
    ) {
      (window as any).posterText.push(text);
      if (maxWidth === undefined) original.call(this, text, x, y);
      else original.call(this, text, x, y, maxWidth);
    };
  });
  await page.goto("/template/journey-33/33");
  await page.locator(".showcase-share").click();
  await page
    .getByRole("button", { name: "Create a Poster", exact: false })
    .click();
  const image = page.locator(".template-poster-image");
  await expect(image).toBeVisible();
  const text = await page.evaluate(
    () => (window as any).posterText as string[],
  );
  expect(text).toContain("Studio Lights Store");
  expect(text).toContain("Journey 33");
  expect(
    text.some((value) => value.includes("0:02") && value.includes("footage")),
  ).toBe(true);
  expect(text).toContain("1. Save the image to Photos");
  expect(text).toContain("2. Open VN and scan the QR code");
  const color = await image.evaluate((node: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = node.naturalHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(node, 0, 0);
    return [...context.getImageData(90, 90, 1, 1).data];
  });
  expect(color).toEqual([236, 71, 55, 255]);
});
