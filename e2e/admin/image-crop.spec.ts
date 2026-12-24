import { test, expect } from "../support/fixtures.js";
import {
  editCollection,
  imageFile,
  setImageFiles,
} from "../support/actions.js";
import type { Page } from "@playwright/test";

test.skip(true, "Image cropping entry points are temporarily hidden.");

async function coverCrop(page: Page, name: string) {
  await page.goto("/admin/collections");
  const panel = await editCollection(page, name);
  const field = panel.getByRole("group", { name: "Cover Image", exact: true });
  await field.locator(".uploaded-file-thumbnail").hover();
  await field
    .getByRole("button", { name: "Crop Cover Image", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Edit", exact: true });
  await expect(
    dialog.getByRole("button", { name: "Apply", exact: true }),
  ).toBeEnabled();
  return { panel, field, dialog };
}

test("fixed Cover crop stays 2:1, Cancel preserves the original, and Save persists exported pixels", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  let { panel, field, dialog } = await coverCrop(page, data.travel.name);
  const original = await field.locator("img").getAttribute("src");
  await expect(dialog.getByText("Cover 2:1", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("radiogroup")).toHaveCount(0);
  await expect(dialog.locator(".image-crop-toolbar")).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: /Zoom In|Zoom Out|Reset/ }),
  ).toHaveCount(0);
  const tips = dialog.locator(".image-crop-gesture-help");
  await expect(tips.locator("span")).toHaveCount(2);
  await expect(tips.locator("svg")).toHaveCount(2);
  const tipGap = await tips.evaluate((node) => {
    const spans = node.querySelectorAll("span");
    return (
      spans[1].getBoundingClientRect().left -
      spans[0].getBoundingClientRect().right
    );
  });
  expect(Math.abs(tipGap - 24)).toBeLessThan(1);
  await expect(tips).toHaveCSS("gap", "24px");
  const gap =
    (await dialog.locator(".image-crop-footer").boundingBox())!.y -
    (await tips.boundingBox())!.y -
    (await tips.boundingBox())!.height;
  expect(gap).toBeLessThanOrEqual(20);
  await dialog.screenshot({
    path: "test-results/screenshots/image-crop/compact-crop-desktop.png",
  });

  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(field.locator("img")).toHaveAttribute("src", original!);
  await expect(panel.locator(".admin-modal-footer")).toHaveCount(0);
  await field.locator(".uploaded-file-thumbnail").hover();
  await field
    .getByRole("button", { name: "Crop Cover Image", exact: true })
    .click();
  dialog = page.getByRole("dialog", { name: "Edit", exact: true });
  await expect(
    dialog.getByRole("button", { name: "Apply", exact: true }),
  ).toBeEnabled();
  await dialog.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(field.locator(".uploaded-file-details")).toContainText(
    "360 × 180 px",
  );
  const before = await (await adminApi.get("/api/admin/collections")).json();
  expect(
    before.items.find((item: { id: number }) => item.id === data.travel.id)
      .cover_file_id,
  ).toBe(data.travel.cover_file_id);
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(panel).toHaveCount(0);
  const saved = await (await adminApi.get("/api/admin/collections")).json();
  const record = saved.items.find(
    (item: { id: number }) => item.id === data.travel.id,
  );
  expect(record.cover_file_id).not.toBe(data.travel.cover_file_id);
  const bytes = await (await page.request.get(record.cover_url)).body();
  const size = await page.evaluate(
    async (bytes) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
      const size = [bitmap.width, bitmap.height];
      bitmap.close();
      return size;
    },
    [...bytes],
  );
  expect(size).toEqual([360, 180]);
});

test("Template cover crop is opt-in with original and square frames and still previews after upload", async ({
  adminPage: page,
}) => {
  const uploads: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/api/admin/uploads")
    )
      uploads.push(request.postDataJSON().file_name);
  });
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Add Template", exact: true });
  const field = panel.locator(".template-file-field").nth(1);
  await expect(
    field.getByRole("button", { name: "Browse Cover image", exact: true }),
  ).toBeEnabled();
  await field
    .locator("input[type=file]")
    .setInputFiles(await imageFile(page, "cover.png"));
  await expect(
    field.getByRole("button", { name: "Crop cover image", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole("dialog", { name: "Edit", exact: true }),
  ).toHaveCount(0);
  const cropButton = field.getByRole("button", {
    name: "Crop cover image",
    exact: true,
  });
  const thumbnail = field.locator(".uploaded-file-thumbnail");
  await expect(
    thumbnail.getByRole("button", { name: "Crop cover image", exact: true }),
  ).toHaveCount(1);
  await expect(field.locator(".template-file-actions")).not.toContainText(
    "Crop",
  );
  await page
    .getByRole("heading", { name: "Add Template", exact: true })
    .hover();
  await expect(cropButton).toHaveCSS("opacity", "0");
  await thumbnail.hover();
  await expect(cropButton).toHaveCSS("opacity", "1");
  await expect(cropButton).toHaveCSS("width", "20px");
  await expect(cropButton).toHaveCSS("height", "20px");
  await cropButton.hover();
  await expect(page.getByRole("tooltip")).toContainText(
    "Crop the image to adjust its framing and aspect ratio.",
  );
  await page
    .getByRole("heading", { name: "Add Template", exact: true })
    .hover();
  await cropButton.focus();
  await expect(cropButton).toHaveCSS("opacity", "1");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Edit", exact: true });
  await expect(
    dialog.getByRole("button", { name: /Replace Image/i }),
  ).toHaveCount(0);
  const originalSource = await field.locator("img").getAttribute("src");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(field.locator("img")).toHaveAttribute("src", originalSource!);
  await field
    .getByRole("button", { name: "Crop cover image", exact: true })
    .click();
  await expect(
    dialog.getByRole("radio", { name: "Original", exact: true }),
  ).toBeChecked();
  await dialog
    .getByRole("radio", { name: "1:1", exact: true })
    .locator("xpath=ancestor::label[1]")
    .click();
  await dialog.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    field.getByRole("button", { name: "Crop cover image", exact: true }),
  ).toBeEnabled();
  expect(uploads).toEqual(["cover.png", "cover-cropped.png"]);
  await expect(field.locator(".uploaded-file-details")).toContainText(
    "360 × 360 px",
  );
  await field
    .getByRole("button", { name: "Preview Cover image", exact: true })
    .click();
  await expect(page.locator(".yarl__root")).toBeVisible();
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
});

test.describe("touch devices", () => {
  test.use({ hasTouch: true });
  test("touch moves the image under a fixed Cover frame and Cancel preserves saved content", async ({
    adminPage: page,
    data,
    adminApi,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { panel, field, dialog } = await coverCrop(page, data.travel.name);
    const frame = dialog.locator(".reactEasyCrop_CropArea");
    const before = (await frame.boundingBox())!;
    const image = dialog.locator(".reactEasyCrop_Image");
    const transform = await image.getAttribute("style");
    const session = await page.context().newCDPSession(page);
    const point = {
      x: before.x + before.width / 2,
      y: before.y + before.height / 2,
    };
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [point],
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: point.x + 15, y: point.y + 25 }],
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(image).not.toHaveAttribute("style", transform!);
    const after = (await frame.boundingBox())!;
    expect(Math.abs(after.width / after.height - 2)).toBeLessThan(0.01);
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
    await expect(
      dialog.getByRole("button", { name: "Apply", exact: true }),
    ).toBeInViewport();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await dialog.screenshot({
      path: "test-results/screenshots/image-crop/fixed-crop-mobile.png",
    });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(panel).toBeVisible();
    await expect(panel.locator(".admin-modal-footer")).toHaveCount(0);
    const saved = await (await adminApi.get("/api/admin/collections")).json();
    expect(
      saved.items.find((item: { id: number }) => item.id === data.travel.id)
        .cover_file_id,
    ).toBe(data.travel.cover_file_id);
  });
});

test("image movement snaps to center and edges while the crop frame stays fixed", async ({
  adminPage: page,
  data,
}) => {
  const { panel, dialog } = await coverCrop(page, data.travel.name);
  const frame = dialog.locator(".reactEasyCrop_CropArea");
  const rect = (await frame.boundingBox())!;
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  const image = dialog.locator(".reactEasyCrop_Image");
  const transform = await image.getAttribute("style");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 35, { steps: 8 });
  await page.mouse.move(x, y + 2, { steps: 6 });
  await page.mouse.up();
  await expect(dialog.locator('[data-guide="center-y"]')).toBeVisible();
  const centered = (await image.boundingBox())!;
  expect(Math.abs(centered.y + centered.height / 2 - y)).toBeLessThan(2);
  await frame.focus();
  await frame.press("ArrowDown");
  const nudged = (await image.boundingBox())!;
  expect(nudged.y - centered.y).toBeGreaterThan(0.5);
  await frame.press("ArrowUp");

  for (let index = 0; index < 3; index++) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 250, { steps: 10 });
    await page.mouse.up();
  }
  await expect(dialog.locator('[data-guide="top"]')).toBeVisible();
  await expect(image).not.toHaveAttribute("style", transform!);
  const moved = (await image.boundingBox())!;
  expect(Math.abs(moved.y - rect.y)).toBeLessThan(2);
  const after = (await frame.boundingBox())!;
  expect(Math.abs(after.width - rect.width)).toBeLessThan(1);
  expect(Math.abs(after.y - rect.y)).toBeLessThan(1);
  await dialog.screenshot({
    path: "test-results/screenshots/image-crop/fixed-crop-alignment.png",
  });
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -50);
  await expect
    .poll(async () => (await image.boundingBox())!.width / centered.width)
    .toBeCloseTo(1.25, 2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 250, y, { steps: 10 });
  await page.mouse.up();
  await expect(dialog.locator('[data-guide="left"]')).toBeVisible();
  expect(Math.abs((await image.boundingBox())!.x - rect.x)).toBeLessThan(2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 250, y, { steps: 10 });
  await page.mouse.up();
  await expect(dialog.locator('[data-guide="right"]')).toBeVisible();

  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(panel).toBeVisible();
});

test("wheel zoom is pointer anchored and bounded without zooming the browser", async ({
  adminPage: page,
  data,
}) => {
  const { dialog } = await coverCrop(page, data.travel.name);
  const frame = (await dialog
    .locator(".reactEasyCrop_CropArea")
    .boundingBox())!;
  const image = dialog.locator(".reactEasyCrop_Image");
  const before = (await image.boundingBox())!;
  const point = {
    x: frame.x + frame.width * 0.65,
    y: frame.y + frame.height * 0.65,
  };
  const fraction = {
    x: (point.x - before.x) / before.width,
    y: (point.y - before.y) / before.height,
  };
  const scale = await page.evaluate(() => devicePixelRatio);
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(0, -100);
  await expect
    .poll(async () => (await image.boundingBox())!.width / before.width)
    .toBeCloseTo(1.5, 2);
  const after = (await image.boundingBox())!;
  expect(Math.abs(after.x + after.width * fraction.x - point.x)).toBeLessThan(
    5,
  );
  expect(Math.abs(after.y + after.height * fraction.y - point.y)).toBeLessThan(
    5,
  );
  for (let index = 0; index < 3; index++) await page.mouse.wheel(0, -10000);
  await expect
    .poll(async () => (await image.boundingBox())!.width / before.width)
    .toBeCloseTo(5, 2);
  for (let index = 0; index < 3; index++) await page.mouse.wheel(0, 10000);
  await expect
    .poll(async () => (await image.boundingBox())!.width / before.width)
    .toBeCloseTo(1, 2);
  await page.keyboard.down("Control");
  try {
    await page.mouse.wheel(0, -100);
  } finally {
    await page.keyboard.up("Control");
  }
  await expect
    .poll(async () => (await image.boundingBox())!.width / before.width)
    .toBeCloseTo(1.5, 2);
  expect(await page.evaluate(() => devicePixelRatio)).toBe(scale);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
});

test("source and export failures leave the editor recoverable", async ({
  adminPage: page,
  data,
}) => {
  await page.goto("/admin/collections");
  const panel = await editCollection(page, data.travel.name);
  const field = panel.getByRole("group", { name: "Cover Image", exact: true });
  await page.route("**/files/cover.png", (route) => route.abort());
  await field.locator(".uploaded-file-thumbnail").hover();
  await field
    .getByRole("button", { name: "Crop Cover Image", exact: true })
    .click();
  let dialog = page.getByRole("dialog", { name: "Edit", exact: true });
  await expect(dialog.getByRole("alert")).toContainText("could not be loaded");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await page.unroute("**/files/cover.png");
  await field.locator(".uploaded-file-thumbnail").hover();
  await field
    .getByRole("button", { name: "Crop Cover Image", exact: true })
    .click();
  dialog = page.getByRole("dialog", { name: "Edit", exact: true });
  await expect(
    dialog.getByRole("button", { name: "Apply", exact: true }),
  ).toBeEnabled();
  const source = await field.locator("img").getAttribute("src");
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      HTMLCanvasElement.prototype.toBlob = original;
      callback(null);
    };
  });
  await dialog.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("could not be cropped");
  await expect(field.locator("img")).toHaveAttribute("src", source!);
  await dialog.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(field.locator(".uploaded-file-details")).toContainText(
    "360 × 180 px",
  );
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
});
