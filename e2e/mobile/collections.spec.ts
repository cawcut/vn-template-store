import { clickBulkAction } from "../support/actions.js";
import { test, expect } from "../support/fixtures.js";
import {
  collectionRow,
  editCollection,
  selectRow,
} from "../support/actions.js";

test("mobile collection browsing fits the viewport and shows the directory breadcrumb", async ({
  page,
  data,
}, testInfo) => {
  await page.goto("/collections");
  await expect(page.getByText(data.travel.name, { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect(page.getByLabel("Breadcrumb", { exact: true })).toBeVisible();
  await expect(page.getByRole("separator")).toHaveCount(1);
  await page.getByRole("link").filter({ hasText: data.travel.name }).click();
  await expect(
    page.getByRole("heading", { name: data.travel.name, exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".collection-detail-hero").getByText("HOT", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("mobile-collection.png"),
    fullPage: true,
  });
});

test("mobile taps open details without hover video and close back to the collection", async ({
  page,
  data,
}) => {
  await page.goto(`/collection/${data.daily.id}`);
  await expect(page.locator(".showcase-card").first()).toBeVisible();
  await expect(page.locator(".showcase-card video")).toHaveCount(0);
  await page.locator(".showcase-card a").first().tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const open = dialog.getByRole("link", {
    name: "Use Template in VN",
    exact: true,
  });
  await expect(open).toBeVisible();
  await expect(open).toHaveAttribute("href", /^VN:\/\/template\?uuid=/);
  const modal = await page.locator(".showcase-modal").boundingBox();
  expect(modal!.width).toBeCloseTo(page.viewportSize()!.width, 0);
  expect(modal!.height).toBeCloseTo(page.viewportSize()!.height, 0);
  const close = dialog.getByRole("button", {
    name: "Close template details",
    exact: true,
  });
  await expect(close).toBeVisible();
  const button = (await close.boundingBox())!;
  const icon = (await close.locator("svg").boundingBox())!;
  expect(
    Math.abs(button.y + button.height / 2 - (icon.y + icon.height / 2)),
  ).toBeLessThan(1);
  await close.tap();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(
    new RegExp(`/collection/${data.daily.id}$`),
  );
  await expect(page.locator(".showcase-card video")).toHaveCount(0);
});

test("mobile admin table scrolls inside its container and side editor remains usable", async ({
  adminPage: page,
  data,
}, testInfo) => {
  await expect(collectionRow(page, data.travel.name)).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .locator(".admin-table-wrap")
      .evaluate((element) => element.scrollWidth > element.clientWidth),
  ).toBe(true);
  const panel = await editCollection(page, data.travel.name);
  await panel
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("Edited on a mobile viewport.");
  await panel
    .getByRole("heading", { name: "Files", exact: true })
    .scrollIntoViewIfNeeded();
  await expect(
    panel.getByRole("button", { name: "Save Changes", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("mobile-editor.png") });
  await panel.getByRole("button", { name: "Save Changes", exact: true }).tap();
  await expect(panel).not.toBeVisible();
});

test("mobile bulk actions remain reachable and canceling deletion keeps the selection", async ({
  adminPage: page,
  data,
}) => {
  await selectRow(page, data.travel.name);
  await selectRow(page, data.daily.name);
  const actions = page.getByRole("group", { name: "Selected item actions" });
  await clickBulkAction(page, "Delete");
  const dialog = page.getByRole("dialog", {
    name: "Delete Collections",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).tap();
  await expect(page.getByText("2 selected", { exact: true })).toBeVisible();
});

test("mobile scrolling loads older templates beyond the first page", async ({
  page,
  data,
}) => {
  await page.goto("/");
  await expect(
    page.getByText("Showing 24 of 36 templates", { exact: true }),
  ).toBeVisible();
  await page.locator(".showcase-scroll").evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(
    page.getByText("Showing 36 of 36 templates", { exact: true }),
  ).toBeVisible();
  await page.locator(".showcase-scroll").evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(
    page.locator('.showcase-card[data-template-id="1"]'),
  ).toBeVisible();
});
