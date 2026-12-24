import { test, expect } from "../support/fixtures.js";
import { editCollection, imageFile } from "../support/actions.js";

test("collection cover and banner save independently and appear in their own public locations", async ({
  adminPage: page,
  adminApi,
  data,
}) => {
  await page.goto("/admin/collections");
  let panel = await editCollection(page, data.travel.name);
  const cover = panel.getByRole("group", { name: "Cover Image", exact: true });
  const banner = panel.getByRole("group", {
    name: "Banner Image",
    exact: true,
  });
  await expect(cover.locator("img")).toBeVisible();
  await expect(banner.locator("img")).toBeVisible();
  await cover
    .getByRole("button", { name: "About Cover Image", exact: true })
    .hover();
  await expect(page.getByRole("tooltip")).toContainText("collection cards");
  await banner
    .getByRole("button", { name: "About Banner Image", exact: true })
    .hover();
  await expect(page.getByRole("tooltip")).toContainText(
    "collection detail page",
  );
  await cover
    .locator("input[type=file]")
    .setInputFiles(await imageFile(page, "collection-cover.png"));
  await banner
    .locator("input[type=file]")
    .setInputFiles(await imageFile(page, "collection-banner.png"));
  await banner.locator(".uploaded-file-thumbnail").hover();
  await expect(
    banner.getByRole("button", { name: "Crop Banner Image", exact: true }),
  ).toHaveCSS("opacity", "1");
  await banner
    .getByRole("button", { name: "Crop Banner Image", exact: true })
    .click();
  const crop = page.getByRole("dialog", { name: "Edit", exact: true });
  await expect(
    crop.getByText("Banner 9:2", { exact: true }),
  ).toBeVisible();
  await expect(crop.getByRole("radiogroup")).toHaveCount(0);
  await expect(
    crop.getByRole("button", { name: "Apply", exact: true }),
  ).toBeEnabled();
  const frame = await crop.locator(".reactEasyCrop_CropArea").boundingBox();
  expect(frame!.width / frame!.height).toBeCloseTo(9 / 2, 1);
  await crop.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(crop).toHaveCount(0);
  const savedResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/admin/collections/${data.travel.id}`) &&
      response.request().method() === "PATCH",
  );
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  const saved = await (await savedResponse).json();
  expect(saved.cover_file_id).not.toBe(saved.banner_file_id);
  await expect(panel).toHaveCount(0);
  const adminImage = page
    .getByRole("row")
    .filter({ has: page.getByText(data.travel.name, { exact: true }) })
    .locator(".content-table-banner img");
  await expect(adminImage).toHaveAttribute("src", saved.cover_url);
  await page.goto("/");
  let card = page
    .locator(".collection-card")
    .filter({ hasText: data.travel.name });
  await expect(card.locator("img")).toHaveAttribute("src", saved.cover_url);
  const detailPath = await card.getAttribute("href");
  await page.goto("/collections");
  card = page.locator(".collection-card").filter({ hasText: data.travel.name });
  await expect(card.locator("img")).toHaveAttribute("src", saved.cover_url);
  await page.goto(detailPath!);
  await expect(
    page.locator(".collection-detail-hero > .app-image img"),
  ).toHaveAttribute("src", saved.banner_url);
  const hero = await page.locator(".collection-detail-hero").boundingBox();
  expect(hero!.width).toBe(1184);
  expect(Math.abs(hero!.height - 260)).toBeLessThan(2);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.locator(".collection-detail-hero > .app-image img"),
  ).toHaveAttribute("src", saved.banner_url);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.reload();
  await expect(
    page.locator(".collection-detail-hero > .app-image img"),
  ).toHaveAttribute("src", saved.banner_url);
  await page.goto("/admin/collections");
  panel = await editCollection(page, data.travel.name);
  await panel
    .getByRole("group", { name: "Cover Image", exact: true })
    .getByRole("button", { name: "Remove Cover Image", exact: true })
    .click();
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(panel).toHaveCount(0);
  const list = await (await adminApi.get("/api/admin/collections")).json();
  const remaining = list.items.find(
    (item: { id: number }) => item.id === data.travel.id,
  );
  expect(remaining.cover_file_id).toBeNull();
  expect(remaining.banner_file_id).toBe(saved.banner_file_id);
  await page.goto("/collections");
  await expect(
    page
      .locator(".collection-card")
      .filter({ hasText: data.travel.name })
      .locator("img"),
  ).toHaveCount(0);
  await page.goto(detailPath!);
  await expect(
    page.locator(".collection-detail-hero > .app-image img"),
  ).toHaveAttribute("src", saved.banner_url);
});
