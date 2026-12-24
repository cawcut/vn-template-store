import { test, expect } from "../support/fixtures.js";
import { editCollection, imageFile } from "../support/actions.js";

const oversized = {
  name: "oversized.png",
  mimeType: "image/png",
  buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
};
const message = "Images must be 10 MB or smaller.";

test("template images reject files over 10 MB and preserve the current cover", async ({
  adminPage: page,
}) => {
  let uploads = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/api/admin/uploads")
    )
      uploads++;
  });
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Add Template",
    exact: true,
  });
  const cover = dialog.locator(".template-file-field").nth(1);
  await expect(cover).toContainText("max 10 MB.");
  await expect(cover).not.toContainText("10.0 MB");
  await expect(dialog.locator(".template-file-field").nth(0)).toContainText(
    "max 500 MB.",
  );
  await expect(dialog.locator(".template-file-field").nth(2)).toContainText(
    "max 500 MB.",
  );
  const small = await imageFile(page, "boundary.png");
  const boundary = Buffer.alloc(10 * 1024 * 1024);
  small.buffer.copy(boundary);
  await cover
    .locator("input[type=file]")
    .setInputFiles({ ...small, buffer: boundary });
  await expect(cover.locator("img")).toBeVisible();
  const original = await cover.locator("img").getAttribute("src");
  const before = uploads;
  await cover.locator("input[type=file]").setInputFiles(oversized);
  await expect(page.getByText(message, { exact: true })).toBeVisible();
  await expect(cover.locator("img")).toHaveAttribute("src", original!);
  expect(uploads).toBe(before);
  await expect(
    cover.getByRole("button", { name: "About Cover Image", exact: true }),
  ).toHaveCount(0);
});

test("collection images reject files over 10 MB before saving", async ({
  adminPage: page,
  data,
}) => {
  await page.goto("/admin/collections");
  const dialog = await editCollection(page, data.travel.name);
  const cover = dialog.getByRole("group", { name: "Cover Image", exact: true });
  await expect(cover).not.toContainText("10.0 MB");
  await cover.locator("input[type=file]").setInputFiles(oversized);
  await expect(page.getByText(message, { exact: true }).first()).toBeVisible();
  await expect(cover.locator("img")).toBeVisible();
  await expect(dialog.locator(".admin-modal-footer")).toHaveCount(0);
});

test("settings logo rejects images over 10 MB without enabling Save", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/settings/general");
  const input = page.locator('input[type=file][accept="image/jpeg,image/png"]');
  await expect(input).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "About Logo", exact: true }),
  ).toHaveCount(0);
  await page.locator(".settings-logo-picker .ui-button-inline").first().hover();
  await expect(page.getByRole("tooltip")).toContainText(
    "JPG or PNG, up to 10 MB.",
  );

  await input.setInputFiles(oversized);
  await expect(page.getByText(message, { exact: true }).first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save Changes", exact: true }),
  ).toHaveCount(0);
});

test("shared upload validation accepts exact limits and rejects one byte over", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/templates");
  const result = await page.evaluate(async () => {
    const modulePath = "/src/pages/admin/api/imageUploadLimit.ts";
    const limits = await import(modulePath);
    return [
      ["cover.png", "cover", 10],
      ["photo.flow", "vnt", 50],
      ["video.vnt", "vnt", 500],
      ["preview.mp4", "preview", 500],
    ].map(([name, kind, mb]) => {
      const size = Number(mb) * 1024 * 1024;
      return [
        limits.validateTemplateSize({ name, size }, kind),
        limits.validateTemplateSize({ name, size: size + 1 }, kind),
      ];
    });
  });
  expect(result).toEqual([
    [true, false],
    [true, false],
    [true, false],
    [true, false],
  ]);
});
