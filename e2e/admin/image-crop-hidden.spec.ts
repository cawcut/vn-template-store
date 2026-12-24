import { test, expect } from "../support/fixtures.js";
import { editCollection, imageFile } from "../support/actions.js";

for (const width of [1440, 390]) {
  test(`crop entry points stay hidden while image actions work at ${width}px`, async ({
    adminPage: page,
    data,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/collections");
    const collection = await editCollection(page, data.travel.name);
    for (const label of ["Cover Image", "Banner Image"]) {
      const field = collection.getByRole("group", { name: label, exact: true });
      await field.locator(".uploaded-file-thumbnail").hover();
      await expect(field.getByRole("button", { name: /^Crop / })).toHaveCount(
        0,
      );
      await expect(field.locator(".uploaded-file-crop")).toHaveCount(0);
      await expect(
        field.getByRole("button", { name: `Change ${label}`, exact: true }),
      ).toBeEnabled();
      await expect(
        field.getByRole("button", { name: `Remove ${label}`, exact: true }),
      ).toBeEnabled();
      await field
        .getByRole("button", { name: `Preview ${label}`, exact: true })
        .click();
      await expect(page.locator(".yarl__root")).toBeVisible();
      await page.keyboard.press("Escape");
    }
    await page.goto("/admin/templates");
    await page
      .getByRole("button", { name: "Add Template", exact: true })
      .click();
    const panel = page.getByRole("dialog", {
      name: "Add Template",
      exact: true,
    });
    const field = panel.locator(".template-file-field").nth(1);
    await field
      .locator("input[type=file]")
      .setInputFiles(await imageFile(page, "cover.png"));
    await field.locator(".uploaded-file-thumbnail").hover();
    await expect(field.getByRole("button", { name: /^Crop / })).toHaveCount(0);
    await expect(field.locator(".uploaded-file-crop")).toHaveCount(0);
    await expect(
      field.getByRole("button", { name: "Change cover image", exact: true }),
    ).toBeEnabled();
    await field
      .getByRole("button", { name: "Preview Cover image", exact: true })
      .click();
    await expect(page.locator(".yarl__root")).toBeVisible();
    await page.keyboard.press("Escape");
    await field
      .getByRole("button", { name: "Remove cover image", exact: true })
      .click();
    await expect(field.locator(".uploaded-file-thumbnail")).toHaveCount(0);
    await expect(
      field.getByRole("button", { name: "Browse Cover image", exact: true }),
    ).toBeEnabled();
  });
}
