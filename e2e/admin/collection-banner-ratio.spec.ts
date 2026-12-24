import { test, expect } from "../support/fixtures.js";
import { collectionRow, editCollection } from "../support/actions.js";

test("collection list scales portrait, square and wide covers without cropping or changing column widths", async ({
  adminPage: page,
  data,
}) => {
  await page.goto("/admin/collections");
  const nameHeading = page.getByRole("columnheader", {
    name: "Collection",
    exact: true,
  });
  const originalX = (await nameHeading.boundingBox())!.x;
  for (const [width, height] of [
    [200, 400],
    [400, 400],
    [800, 200],
  ]) {
    const bytes = await page.evaluate(
      ({ width, height }) => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d")!;
        context.fillStyle = "#246";
        context.fillRect(0, 0, width, height);
        return [
          ...Uint8Array.from(
            atob(canvas.toDataURL("image/png").split(",")[1]),
            (value) => value.charCodeAt(0),
          ),
        ];
      },
      { width, height },
    );
    const panel = await editCollection(page, data.travel.name);
    const field = panel.getByRole("group", {
      name: "Cover Image",
      exact: true,
    });
    await field.locator("input[type=file]").setInputFiles({
      name: "ratio.png",
      mimeType: "image/png",
      buffer: Buffer.from(bytes),
    });
    await panel
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(panel).toHaveCount(0);
    const banner = collectionRow(page, data.travel.name).locator(
      ".content-table-banner img",
    );
    await expect
      .poll(() =>
        banner.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBe(width);
    const metrics = await banner.evaluate((image: HTMLImageElement) => {
      const rect = image.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        fit: getComputedStyle(image).objectFit,
      };
    });
    expect(metrics.width).toBeLessThanOrEqual(120);
    expect(metrics.height).toBeLessThanOrEqual(40);
    expect(metrics.width / metrics.height).toBeCloseTo(width / height, 2);
    expect(metrics.fit).toBe("contain");
    expect(
      Math.abs((await nameHeading.boundingBox())!.x - originalX),
    ).toBeLessThan(1);
    await collectionRow(page, data.travel.name)
      .locator(".admin-image-preview-trigger")
      .click();
    await expect(page.locator(".yarl__root")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("dialog", { name: "Edit Collection", exact: true }),
    ).toHaveCount(0);
  }
});

test.skip("collection Cover defaults to the Cover 2:1 crop and exports the same shape as the public card", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  await page.goto("/admin/collections");
  const panel = await editCollection(page, data.travel.name);
  await panel
    .getByRole("group", { name: "Cover Image", exact: true })
    .locator(".uploaded-file-thumbnail")
    .hover();
  await panel
    .getByRole("button", { name: "Crop Cover Image", exact: true })
    .click();
  const crop = page.getByRole("dialog", { name: "Edit", exact: true });
  await expect(crop.getByText("Cover 2:1", { exact: true })).toBeVisible();
  await expect(crop.getByRole("radiogroup")).toHaveCount(0);
  await crop.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(crop).toHaveCount(0);
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(panel).toHaveCount(0);
  const saved = await (await adminApi.get("/api/admin/collections")).json();
  const record = saved.items.find(
    (item: { id: number }) => item.id === data.travel.id,
  );
  const image = collectionRow(page, data.travel.name).locator(
    ".content-table-banner img",
  );
  await expect
    .poll(() =>
      image.evaluate(
        (node: HTMLImageElement) => node.naturalWidth / node.naturalHeight,
      ),
    )
    .toBe(2);
  const thumbnail = (await image.boundingBox())!;
  expect(thumbnail.width / thumbnail.height).toBeCloseTo(2, 2);
  await page.goto("/collections");
  const card = page.locator(".collection-card").filter({
    has: page.getByRole("heading", { name: data.travel.name, exact: true }),
  });
  await expect(card).toBeVisible();
  const publicImage = card.locator(".collection-cover img");
  await expect(publicImage).toHaveAttribute("src", record.cover_url);
  await expect
    .poll(() =>
      publicImage.evaluate(
        (node: HTMLImageElement) => node.naturalWidth / node.naturalHeight,
      ),
    )
    .toBe(2);
  const display = (await card.locator(".collection-cover").boundingBox())!;
  expect(display.width / display.height).toBeCloseTo(2, 2);
});
