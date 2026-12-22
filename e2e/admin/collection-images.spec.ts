import type { Locator } from "@playwright/test";
import { test, expect } from "../support/fixtures.js";
import {
  editCollection,
  imageFile,
  setImageFiles,
} from "../support/actions.js";

const fieldFor = (panel: Locator, label: string) =>
  panel.getByRole("group", {
    name: label
      .replace("Collection Cover", "Cover Image")
      .replace("Collection Banner", "Banner Image"),
    exact: true,
  });

test("hides collection covers and preserves their data while replacing and removing banners", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  await page.goto("/admin/collections");
  await expect(
    page.getByRole("columnheader", { name: "Collection", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("columnheader", { name: "Icon", exact: true }),
  ).toHaveCount(0);
  let panel = await editCollection(page, data.travel.name);
  await expect(
    page.getByRole("columnheader", { name: "Icon", exact: true }),
  ).toHaveCount(0);
  await expect(
    panel.getByRole("group", { name: "Cover Image", exact: true }),
  ).toHaveCount(0);
  const banner = fieldFor(panel, "Collection Banner");
  await setImageFiles(banner, await imageFile(page, "replacement.png"));
  await expect(banner.locator(".admin-upload-prompt")).toHaveCount(0);
  await expect(banner.locator(".uploaded-file-details")).toContainText("PNG");
  await expect(banner.locator(".template-file-info")).toContainText(
    /\d+ × \d+ px/,
  );
  await expect(banner.locator(".admin-upload-dropzone")).toHaveCount(0);
  await expect(banner.locator(".template-file-actions")).toHaveCSS(
    "gap",
    "16px",
  );
  await expect(
    banner.getByRole("button", { name: "Remove Banner Image", exact: true }),
  ).toHaveAttribute("data-tone", "destructive");
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(panel).not.toBeVisible();
  let items = await (await adminApi.get("/api/admin/collections")).json();
  let current = items.items.find(
    (item: { id: number }) => item.id === data.travel.id,
  );
  expect(current.cover_file_id).toBe(data.travel.cover_file_id);
  expect(current.banner_file_id).not.toBe(data.travel.banner_file_id);
  panel = await editCollection(page, data.travel.name);
  await fieldFor(panel, "Collection Banner")
    .getByRole("button", { name: "Remove Banner Image", exact: true })
    .click();
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(panel).not.toBeVisible();
  items = await (await adminApi.get("/api/admin/collections")).json();
  current = items.items.find(
    (item: { id: number }) => item.id === data.travel.id,
  );
  expect(current.cover_file_id).toBe(data.travel.cover_file_id);
  expect(current.banner_file_id).toBeNull();
  await page
    .getByRole("button", { name: "Add Collection", exact: true })
    .click();
  await expect(
    page
      .getByRole("dialog", { name: "Add Collection", exact: true })
      .getByRole("group", { name: "Cover Image", exact: true }),
  ).toHaveCount(0);
});

test("multiple images require a choice and do not upload until save", async ({
  adminPage: page,
  data,
}) => {
  const uploads: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/api/admin/uploads")
    )
      uploads.push(request.url());
  });
  const panel = await editCollection(page, data.daily.name);
  const field = fieldFor(panel, "Collection Banner");
  await setImageFiles(field, [
    await imageFile(page, "first.png"),
    await imageFile(page, "second.png"),
  ]);
  await expect(
    field.getByText("Choose one image for Banner Image.", { exact: true }),
  ).toBeVisible();
  expect(uploads).toHaveLength(0);
  await field
    .getByRole("button", { name: "Use Image", exact: true })
    .nth(1)
    .click();
  await expect(field.locator(".app-image")).toHaveAttribute(
    "data-state",
    "loaded",
  );
  expect(uploads).toHaveLength(0);
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(panel).not.toBeVisible();
  expect(uploads).toHaveLength(1);
});

test("rejects non-image and oversized files before upload", async ({
  adminPage: page,
  data,
}) => {
  const panel = await editCollection(page, data.daily.name);
  const field = fieldFor(panel, "Collection Banner");
  await setImageFiles(field, {
    name: "wrong.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("wrong"),
  });
  await expect(
    field.getByText("Choose a non-empty image within the upload limit.", {
      exact: true,
    }),
  ).toBeVisible();
  await setImageFiles(field, {
    name: "large.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
  });
  await expect(
    field.getByText("Choose a non-empty image within the upload limit.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Save Changes", exact: true }),
  ).toHaveCount(0);
});

test("saved images open a lightbox and the edit dialog remains usable afterward", async ({
  adminPage: page,
  data,
}) => {
  const panel = await editCollection(page, data.travel.name);
  const field = fieldFor(panel, "Collection Banner");
  await field
    .getByRole("button", { name: "Preview Banner Image", exact: true })
    .click();
  await expect(page.locator(".yarl__root")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".yarl__root")).toHaveCount(0);
  await expect(
    panel.getByRole("textbox", { name: "Name", exact: true }),
  ).toHaveValue(data.travel.name);
});

test("native file drop selects an image and saves it as the collection banner", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const panel = await editCollection(page, data.daily.name);
  const field = fieldFor(panel, "Collection Banner");
  await expect(
    field.getByRole("button", { name: "Choose Image", exact: true }),
  ).toBeEnabled();
  const file = await imageFile(page, "dropped.png");
  const transfer = await page.evaluateHandle(
    ({ bytes, name }) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(
        new File([new Uint8Array(bytes)], name, { type: "image/png" }),
      );
      // Synthetic files have no filesystem entry; emulate a native file drop.
      Object.defineProperty(DataTransferItem.prototype, "webkitGetAsEntry", {
        configurable: true,
        value: () => ({ isFile: true, isDirectory: false }),
      });
      dataTransfer.effectAllowed = "all";
      dataTransfer.dropEffect = "copy";
      return dataTransfer;
    },
    { bytes: [...file.buffer], name: file.name },
  );
  const target = field.locator(".content-image-dropzone");
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  const event = {
    dataTransfer: transfer,
    clientX: box!.x + box!.width / 2,
    clientY: box!.y + box!.height / 2,
  };
  await page.locator("body").dispatchEvent("dragenter", event);
  await target.dispatchEvent("dragenter", event);
  await target.dispatchEvent("dragover", event);
  await target.dispatchEvent("drop", event);
  await expect(field.locator(".app-image[data-state=loaded]")).toBeVisible();
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(panel).not.toBeVisible();
  const result = await (await adminApi.get("/api/admin/collections")).json();
  expect(
    result.items.find((item: { id: number }) => item.id === data.daily.id)
      .banner_file_id,
  ).toBeTruthy();
});
