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
      const templateName = await page
        .locator(".template-share-summary strong")
        .innerText();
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
      expect(dimensions[1]).toBeLessThanOrEqual(4096);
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
      let downloadCount = 0;
      page.on("download", () => downloadCount++);
      if (width === 390) {
        await expect(image).toHaveAttribute("src", /^data:image\/png;base64,/);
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
        expect(downloadCount).toBe(0);
      }
      {
        const download = page.waitForEvent("download");
        await poster
          .getByRole("button", {
            name: width === 390 ? "Save Poster" : "Download Poster",
            exact: true,
          })
          .click();
        const file = await download;
        expect(file.suggestedFilename()).toBe(`${templateName}-poster.png`);
        const bytes = await readFile((await file.path())!);
        expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
        expect(bytes.readUInt32BE(16)).toBe(1080);
        expect(bytes.readUInt32BE(20)).toBeGreaterThanOrEqual(1280);
        expect(bytes.length).toBeGreaterThan(10000);
      }
      await poster
        .getByRole("button", { name: "Back to Sharing", exact: true })
        .click();
      const share = page.getByRole("dialog", {
        name: "Share Template",
        exact: true,
      });
      await expect(share).toBeVisible();
      await expect(share.getByRole("link")).toHaveCount(0);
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
    (window as any).posterMetadataIcons = 0;
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...args: any[]) {
      if (args.length === 5 && args[3] === 32 && args[4] === 32)
        (window as any).posterMetadataIcons++;
      return (drawImage as any).apply(this, args);
    };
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
  expect(text).toContain("0:02");
  expect(text).toContain("3");
  expect(text.some((value) => /footage/i.test(value))).toBe(false);
  expect(await page.evaluate(() => (window as any).posterMetadataIcons)).toBe(
    2,
  );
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

for (const shape of ["portrait", "landscape"] as const) {
  test(`poster preserves ${shape} cover proportions and correct background`, async ({
    page,
  }) => {
    const width = shape === "portrait" ? 400 : 800;
    const height = shape === "portrait" ? 800 : 400;
    const cover =
      "data:image/svg+xml," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#26a6c9"/></svg>`,
      );
    await page.route("**/api/public/templates/33", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: {
          ...(await response.json()),
          cover_url: cover,
          preview_url: cover,
        },
      });
    });
    await page.goto("/template/journey-33/33");
    await page.locator(".showcase-share").click();
    await page
      .getByRole("button", { name: "Create a Poster", exact: false })
      .click();
    const image = page.locator(".template-poster-image");
    await expect(image).toBeVisible();
    const pixels = await image.evaluate((node: HTMLImageElement, shape) => {
      const canvas = document.createElement("canvas");
      canvas.width = node.naturalWidth;
      canvas.height = node.naturalHeight;
      const context = canvas.getContext("2d")!;
      context.drawImage(node, 0, 0);
      const sample = (x: number, y: number) => [
        ...context.getImageData(x, y, 1, 1).data,
      ];
      const card = document.createElement("div");
      card.className = "showcase-cover";
      document.body.appendChild(card);
      const cardColor = getComputedStyle(card).backgroundColor;
      card.remove();
      const probe = document.createElement("canvas").getContext("2d")!;
      probe.fillStyle = cardColor;
      probe.fillRect(0, 0, 1, 1);
      return {
        height: node.naturalHeight,
        left: sample(60, 400),
        right: sample(1020, 400),
        top: sample(540, 190),
        center: sample(540, 400),
        card: [...probe.getImageData(0, 0, 1, 1).data],
      };
    }, shape);
    expect(pixels.center).toEqual([38, 166, 201, 255]);
    if (shape === "portrait") {
      expect(pixels.height).toBe(2648);
      expect(pixels.left).toEqual([38, 166, 201, 255]);
      expect(pixels.right).toEqual([38, 166, 201, 255]);
    } else expect(pixels.top).toEqual(pixels.card);
  });
}

for (const ratio of [8, 1000]) {
  test(`tall poster at ratio 1:${ratio} exports within canvas limits`, async ({
    page,
  }) => {
    const cover =
      "data:image/svg+xml," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="${10 * ratio}"><rect width="100%" height="100%" fill="#26a6c9"/></svg>`,
      );
    await page.route("**/api/public/templates/33", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: {
          ...(await response.json()),
          cover_url: cover,
          preview_url: cover,
        },
      });
    });
    await page.goto("/template/journey-33/33");
    await page.locator(".showcase-share").click();
    await page
      .getByRole("button", { name: "Create a Poster", exact: false })
      .click();
    const image = page.locator(".template-poster-image");
    await expect(image).toBeVisible();
    const size = await image.evaluate((node: HTMLImageElement) => ({
      width: node.naturalWidth,
      height: node.naturalHeight,
    }));
    expect(size.width).toBeGreaterThan(0);
    expect(size.width).toBeLessThanOrEqual(1080);
    expect(size.height).toBeLessThanOrEqual(8192);
    expect(size.width * size.height).toBeLessThanOrEqual(8 * 1024 * 1024);
    const originalHeight = 984 * ratio + 680;
    expect(
      Math.abs(size.width - (1080 * size.height) / originalHeight),
    ).toBeLessThan(1);
    const pending = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download Poster", exact: true })
      .click();
    const bytes = await readFile((await (await pending).path())!);
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  });
}
