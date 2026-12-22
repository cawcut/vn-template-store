import { test, expect } from "../support/fixtures.js";
import {
  collectionRow,
  selectRow,
  orderNames,
  clickBulkAction,
  dragCollectionBefore,
} from "../support/actions.js";

async function selectPair(
  page: Parameters<typeof selectRow>[0],
  first: string,
  second: string,
) {
  await selectRow(page, first);
  await selectRow(page, second);
  await expect(page.getByText("2 selected", { exact: true })).toBeVisible();
}

test("batch publish/unpublish and feature/unfeature persist for all selected rows", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const update = async (
    button: string,
    field: "visible" | "featured",
    value: boolean,
  ) => {
    await selectPair(page, data.travel.name, data.daily.name);
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/admin/collections/bulk") &&
        response.request().method() === "PATCH",
    );
    await clickBulkAction(page, button);
    expect((await saved).status()).toBe(204);
    await expect(
      page.getByRole("group", { name: "Selected item actions" }),
    ).toHaveCount(0);
    const result = await (await adminApi.get("/api/admin/collections")).json();
    expect(
      result.items
        .filter((item: { id: number }) =>
          [data.travel.id, data.daily.id].includes(item.id),
        )
        .every((item: Record<string, unknown>) => item[field] === value),
    ).toBe(true);
  };
  await update("Unpublish", "visible", false);
  await update("Publish", "visible", true);
  await update("Mark as Hot", "featured", true);
  await update("Remove Hot", "featured", false);
});

test("select-all uses the filtered list and has a working mixed selection state", async ({
  adminPage: page,
  data,
}) => {
  await selectRow(page, data.travel.name);
  const all = page.getByRole("checkbox", {
    name: "Select all filtered items",
    exact: true,
  });
  await expect(all).toBeChecked({ indeterminate: true });
  await page
    .getByRole("button", { name: "Clear Selection", exact: true })
    .click();
  const search = page.getByRole("searchbox", {
    name: "Search collections",
    exact: true,
  });
  await search.fill(data.daily.name);
  await search.press("Enter");
  await expect(collectionRow(page, data.travel.name)).toHaveCount(0);
  await all.locator("xpath=ancestor::label[1]").click();
  await expect(page.getByText("1 selected", { exact: true })).toBeVisible();
  await expect(
    collectionRow(page, data.daily.name).getByRole("checkbox"),
  ).toBeChecked();
});

test("direct multi-drag retains selected and unselected relative order", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const original = (await (await adminApi.get("/api/admin/collections")).json())
    .items;
  // Keep this ordering test within one Hot group.
  await adminApi.patch("/api/admin/collections/bulk", {
    data: {
      ids: original.map((item: { id: number }) => item.id),
      featured: false,
    },
  });
  await page.reload();
  await expect(collectionRow(page, data.third.name)).toBeVisible();
  for (const destination of ["Top", "Bottom"]) {
    await selectPair(page, data.daily.name, data.third.name);
    const remaining = original.filter(
      (item: { id: number }) =>
        ![data.daily.id, data.third.id].includes(item.id),
    );
    const target = collectionRow(
      page,
      destination === "Top" ? remaining[0].name : remaining.at(-1).name,
    );
    const box = (await target.boundingBox())!;
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/admin/collections/order") &&
        response.request().method() === "PUT",
    );
    await page
      .getByRole("button", { name: `Reorder ${data.daily.name}`, exact: true })
      .locator("xpath=parent::*")
      .dragTo(target, {
        targetPosition: {
          x: 150,
          y: destination === "Top" ? 2 : box.height - 2,
        },
      });
    expect((await saved).status()).toBe(200);
    const names = original.map((item: { name: string }) => item.name);
    const moved = names.filter((name: string) =>
      [data.daily.name, data.third.name].includes(name),
    );
    const rest = names.filter((name: string) => !moved.includes(name));
    await expect
      .poll(() => orderNames(page))
      .toEqual(
        destination === "Top" ? [...moved, ...rest] : [...rest, ...moved],
      );
  }
});

test("filtered collections hide ordering actions and preserve the saved order", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const before = (
    await (await adminApi.get("/api/admin/collections")).json()
  ).items.map((item: { id: number }) => item.id);
  const search = page.getByRole("searchbox", {
    name: "Search collections",
    exact: true,
  });
  await search.fill(data.third.name);
  await search.press("Enter");
  await expect(collectionRow(page, data.travel.name)).toHaveCount(0);
  await selectRow(page, data.third.name);
  await expect(
    page.getByRole("button", { name: "Sort", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "More Actions", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /^Move to / })).toHaveCount(
    0,
  );
  expect(
    (await (await adminApi.get("/api/admin/collections")).json()).items.map(
      (item: { id: number }) => item.id,
    ),
  ).toEqual(before);
});

test("batch deletion supports cancellation, then removes collections but not templates", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  await selectPair(page, data.travel.name, data.daily.name);
  await page.getByRole("button", { name: "More Actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Delete Collections",
    exact: true,
  });
  await expect(dialog.getByText(/Templates will not be deleted/)).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(collectionRow(page, data.travel.name)).toBeVisible();
  await page.getByRole("button", { name: "More Actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  const removed = page.waitForResponse((response) =>
    response.url().endsWith("/api/admin/collections/bulk-delete"),
  );
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  expect((await removed).status()).toBe(204);
  await expect(collectionRow(page, data.travel.name)).toHaveCount(0);
  await expect(collectionRow(page, data.daily.name)).toHaveCount(0);
  const templates = await (await adminApi.get("/api/public/templates")).json();
  expect(templates.total).toBe(36);
});

test("mouse drag reorders a collection through the real table drag handle", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const collections = (
    await (await adminApi.get("/api/admin/collections")).json()
  ).items;
  // Native dragging must preserve the Hot/non-Hot grouping rule.
  await adminApi.patch("/api/admin/collections/bulk", {
    data: {
      ids: collections.map((item: { id: number }) => item.id),
      featured: false,
    },
  });
  await page.reload();
  const source = collectionRow(page, data.third.name).locator("strong");
  const target = collectionRow(page, data.travel.name);
  await expect(source).toBeVisible();
  const targetBox = await target.boundingBox();
  const sourceBox = await source.boundingBox();
  expect(targetBox).not.toBeNull();
  expect(sourceBox).not.toBeNull();
  const saved = page.waitForResponse(
    (response) => response.url().endsWith("/api/admin/collections/order"),
    { timeout: 5000 },
  );
  await dragCollectionBefore(page, data.third.name, data.travel.name);
  expect((await saved).status()).toBe(200);
  await expect
    .poll(async () => (await orderNames(page))[0])
    .toBe(data.third.name);
});

test("bulk moves stay within the Hot group and mixed groups cannot move", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const selectedIds = [data.daily.id, data.third.id];
  const group = async (hot: boolean) =>
    (await (await adminApi.get("/api/admin/collections")).json()).items
      .filter((item: { featured: boolean }) => item.featured === hot)
      .map((item: { id: number }) => item.id);
  const hotBefore = await group(true);
  await selectPair(page, data.daily.name, data.third.name);
  const bar = page.getByRole("group", { name: "Selected item actions" });
  await expect(
    bar.getByRole("button", { name: "Publish", exact: true }),
  ).toHaveText("Publish");
  await expect(
    bar.getByRole("button", { name: "Unpublish", exact: true }),
  ).toHaveText("Unpublish");
  await clickBulkAction(page, "Move to Top");
  await expect(bar).toHaveCount(0);
  expect((await group(false)).slice(0, 2)).toEqual(selectedIds);
  expect(await group(true)).toEqual(hotBefore);
  await selectPair(page, data.daily.name, data.third.name);
  await clickBulkAction(page, "Move to Bottom");
  await expect(bar).toHaveCount(0);
  expect((await group(false)).slice(-2)).toEqual(selectedIds);
  await selectPair(page, data.daily.name, data.third.name);
  await clickBulkAction(page, "Move to Position");
  const dialog = page.getByRole("dialog", {
    name: "Move Collections",
    exact: true,
  });
  await expect(dialog.getByRole("option")).toHaveCount(1);
  const search = dialog.getByRole("searchbox", {
    name: "Search collections",
    exact: true,
  });
  await search.fill("no-match-at-all");
  await expect(dialog.getByRole("status")).toHaveText("No Results");
  await expect(
    dialog.getByRole("button", { name: "Move", exact: true }),
  ).toBeDisabled();
  await search.clear();
  await dialog.getByText(data.hidden.name, { exact: true }).click();
  await dialog.getByRole("button", { name: "Move", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect((await group(false)).slice(0, 2)).toEqual(selectedIds);
  expect(await group(true)).toEqual(hotBefore);
  await selectPair(page, data.travel.name, data.daily.name);
  await bar.getByRole("button", { name: "More Actions", exact: true }).click();
  const menu = page.locator(".template-bulk-menu").getByRole("menu");
  await expect(
    menu.getByRole("menuitem").filter({ hasText: /^Move$/ }),
  ).toHaveCount(0);
  for (const label of ["Move to Top", "Move to Bottom", "Move to Position"])
    await expect(
      menu.getByRole("menuitem", { name: label, exact: true }),
    ).toHaveAttribute("aria-disabled", "true");
  await menu
    .getByRole("menuitem", { name: "Move to Top", exact: true })
    .hover();
  await expect(page.getByRole("tooltip")).toHaveText(
    "Select only Hot or only non-Hot collections to move them.",
  );
  const tooltipBox = (await page.getByRole("tooltip").boundingBox())!;
  const menuBox = (await page.locator(".template-bulk-menu").boundingBox())!;
  expect(menuBox.x - tooltipBox.x - tooltipBox.width).toBeGreaterThanOrEqual(8);
  await page.mouse.move(0, 0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await bar
    .getByRole("button", { name: "Clear Selection", exact: true })
    .click();
  await selectPair(page, data.travel.name, data.empty.name);
  await bar.getByRole("button", { name: "More Actions", exact: true }).click();
  for (const label of ["Move to Top", "Move to Bottom", "Move to Position"]) {
    await expect(
      menu.getByRole("menuitem", { name: label, exact: true }),
    ).toHaveAttribute("aria-disabled", "true");
  }
  await menu
    .getByRole("menuitem", { name: "Move to Top", exact: true })
    .hover();
  await expect(page.getByRole("tooltip")).toHaveText(
    "Leave at least one collection in the same group unselected to move them.",
  );
});
