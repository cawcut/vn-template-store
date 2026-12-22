import { test, expect } from "../support/fixtures.js";
import { editCollection } from "../support/actions.js";

test.use({ hasTouch: true });

test("field descriptions use dark arrow tooltips beside labels, with hover and keyboard support", async ({
  adminPage: page,
  data,
}) => {
  const panel = await editCollection(page, data.travel.name);
  const text =
    "Templates belong to this collection when one of their tags matches this keyword.";
  await expect(panel.getByText(text, { exact: true })).toHaveCount(0);
  const trigger = panel.getByRole("button", {
    name: "About Keyword",
    exact: true,
  });
  const label = trigger.locator("xpath=preceding-sibling::*[1]");
  const a = (await label.boundingBox())!;
  const b = (await trigger.boundingBox())!;
  expect(b.x - a.x - a.width).toBeCloseTo(4, 0);
  expect(b.y + b.height / 2).toBeCloseTo(a.y + a.height / 2, 0);
  await trigger.hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toHaveText(text);
  await expect(tooltip).toHaveCSS("background-color", "rgb(43, 43, 43)");
  await expect(tooltip).toHaveCSS("font-size", "11px");
  await expect(tooltip.locator("svg path")).toHaveCSS(
    "fill",
    "rgb(43, 43, 43)",
  );
  await page.screenshot({ path: "/tmp/admin-field-tooltip-desktop.png" });
  await page.mouse.move(0, 0);
  await expect(tooltip).toHaveCount(0);
  await trigger.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
  await expect(panel.locator(".admin-modal-footer")).toHaveCount(0);
  await panel
    .getByRole("button", { name: /^Close (dialog|panel)$/, exact: true })
    .click();
  await page.goto("/admin/categories");
  await page
    .getByRole("grid", { name: "Categories", exact: true })
    .locator("tbody tr")
    .first()
    .getByRole("button", { name: /^Actions for / })
    .click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const category = page.getByRole("dialog", {
    name: "Edit Category",
    exact: true,
  });
  await expect(
    category.getByRole("combobox", { name: "Icon", exact: true }),
  ).toBeVisible();
  await category
    .getByRole("button", { name: "About Templates", exact: true })
    .hover();
  await expect(page.getByRole("tooltip")).toHaveText(
    "Templates selected from another category move here when you save changes.",
  );
});

test("template metadata and file help is visible by touch on a narrow screen without hiding validation or moving labels", async ({
  adminPage: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Add Template", exact: true });
  for (const [label, text] of [
    ["Footages", "Enter the number of replaceable footages in the template."],
    [
      "Files",
      "Files upload when selected. Add creates the template after uploads finish.",
    ],
  ]) {
    const info = panel.getByRole("button", {
      name: `About ${label}`,
      exact: true,
    });
    await info.tap();
    await expect(page.getByRole("tooltip")).toHaveText(text);
    const box = (await page.getByRole("tooltip").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await page.keyboard.press("Escape");
  }
  await page.screenshot({ path: "/tmp/admin-field-tooltip-mobile.png" });
  await expect(
    panel.getByRole("button", { name: "Add", exact: true }),
  ).toHaveCount(0);
});
