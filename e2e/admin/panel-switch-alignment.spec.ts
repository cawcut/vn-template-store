import { test, expect } from "../support/fixtures.js";
import { editCollection } from "../support/actions.js";
import type { Page } from "@playwright/test";

async function expectAlignedSwitches(page: Page, count: number) {
  const rows = page.locator(
    ".admin-modal-side .category-property-row:has(.category-switch-track)",
  );
  await expect(rows).toHaveCount(count);
  for (const row of await rows.all()) {
    const metrics = await row.evaluate((element) => {
      const row = element.getBoundingClientRect();
      const track = element
        .querySelector(".category-switch-track")!
        .getBoundingClientRect();
      return {
        rightGap: row.right - track.right,
        verticalOffset: Math.abs(
          (row.top + row.bottom) / 2 - (track.top + track.bottom) / 2,
        ),
        display: getComputedStyle(element).display,
      };
    });
    expect(metrics.display).toBe("flex");
    expect(metrics.rightGap).toBeLessThanOrEqual(1);
    expect(metrics.verticalOffset).toBeLessThanOrEqual(1);
  }
}

for (const width of [1440, 390]) {
  test(`side panel switches align labels and controls at ${width}px`, async ({
    adminPage: page,
    data,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/templates");
    await page
      .getByRole("button", { name: "Add Template", exact: true })
      .click();
    await expectAlignedSwitches(page, 1);
    const publish = page.getByRole("switch", { name: "Publish", exact: true });
    await expect(publish).toBeChecked();
    await publish.focus();
    await page.keyboard.press("Space");
    await expect(publish).not.toBeChecked();
    await expectAlignedSwitches(page, 1);
    await page.keyboard.press("Space");
    await expect(publish).toBeChecked();
    await page.goto("/admin/templates");
    await page
      .getByRole("button", { name: /^Actions for Journey/ })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
    const edit = page.getByRole("dialog", {
      name: "Edit Template",
      exact: true,
    });
    const editPublish = edit.getByRole("switch", {
      name: "Publish",
      exact: true,
    });
    await expectAlignedSwitches(page, 1);
    await edit
      .getByRole("button", { name: "About Publish", exact: true })
      .hover();
    await expect(page.getByRole("tooltip")).toHaveText(
      "Show this template in the store.",
    );
    const footages = await edit
      .getByRole("spinbutton", { name: "Footages", exact: true })
      .boundingBox();
    const publishBounds = await editPublish.boundingBox();
    expect(publishBounds!.y).toBeGreaterThan(footages!.y + footages!.height);
    await editPublish.focus();
    const initialPublished = await editPublish.isChecked();
    await page.keyboard.press("Space");
    await expect(editPublish).toBeChecked({ checked: !initialPublished });
    await page.keyboard.press("Space");
    await expect(editPublish).toBeChecked({ checked: initialPublished });
    await page.goto("/admin/collections");
    await editCollection(page, data.travel.name);
    await expectAlignedSwitches(page, 2);
    await page
      .getByRole("button", { name: "About Publish", exact: true })
      .hover();
    await expect(page.getByRole("tooltip")).toHaveText(
      "Show this collection in the store.",
    );
    await page.getByRole("button", { name: "About Hot", exact: true }).hover();
    await expect(page.getByRole("tooltip")).toHaveText(
      "Highlight this collection with a HOT badge.",
    );
    await page.goto("/admin/collections");
    await page
      .getByRole("button", { name: "Add Collection", exact: true })
      .click();
    await expectAlignedSwitches(page, 2);
    await page.getByRole("button", { name: "About Hot", exact: true }).hover();
    await expect(page.getByRole("tooltip")).toHaveText(
      "Highlight this collection with a HOT badge.",
    );
    await page.goto("/admin/categories");
    await page
      .getByRole("button", { name: "Add Category", exact: true })
      .click();
    await expectAlignedSwitches(page, 1);
    await page
      .getByRole("button", { name: "About Visibility", exact: true })
      .focus();
    await expect(page.getByRole("tooltip")).toHaveText(
      "Show this category in the store.",
    );
  });
}
