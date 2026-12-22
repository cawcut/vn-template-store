import { test, expect, login } from "../support/fixtures.js";

test("template bulk actions publish, unpublish, retain failures, and confirm deletion", async ({
  page,
}) => {
  await login(page);
  await page.goto("/admin/templates");
  const rows = page.locator(".admin-template-row");
  await expect(rows).toHaveCount(25);
  const ids = await rows.evaluateAll((elements) =>
    elements.slice(0, 2).map((element) => element.getAttribute("data-key")!),
  );
  const selectPair = async () => {
    for (const id of ids)
      await page
        .locator(`tr[data-key="${id}"]`)
        .getByRole("checkbox")
        .locator("xpath=ancestor::label[1]")
        .click();
  };
  const action = async (name: string) => {
    const inline = page
      .locator(".template-bulk-actions")
      .getByRole("button", { name, exact: true });
    if (await inline.count()) {
      await inline.click();
      return;
    }
    await page
      .getByRole("button", { name: "More Actions", exact: true })
      .click();
    const bar = page.getByRole("group", { name: "Selected template actions" });
    const menu = page.locator(".template-bulk-menu");
    await expect(menu).toBeVisible();
    expect(
      await menu.evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      ),
    ).toBe(
      await bar.evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      ),
    );
    await expect(menu.getByRole("menuitem").last()).toHaveText("Delete");
    await menu.getByRole("menuitem", { name: "Delete", exact: true }).hover();
    await expect(
      menu.getByRole("menuitem", { name: "Delete", exact: true }),
    ).toHaveCSS("background-color", "rgba(240, 58, 62, 0.16)");
    const barBox = await bar.boundingBox();
    const menuBox = await menu.boundingBox();
    expect(barBox!.y - menuBox!.y - menuBox!.height).toBeGreaterThanOrEqual(8);
    await page.getByRole("menuitem", { name, exact: true }).click();
  };
  await selectPair();
  await expect(
    page.getByRole("checkbox", { name: "Select all templates on this page" }),
  ).toBeChecked({ indeterminate: true });
  await action("Unpublish");
  await expect(
    page.getByRole("group", { name: "Selected template actions" }),
  ).toHaveCount(0);
  for (const id of ids)
    await expect(
      page.locator(`tr[data-key="${id}"]`).getByRole("switch"),
    ).not.toBeChecked();
  await selectPair();
  await action("Publish");
  await expect(
    page.getByRole("group", { name: "Selected template actions" }),
  ).toHaveCount(0);
  for (const id of ids)
    await expect(
      page.locator(`tr[data-key="${id}"]`).getByRole("switch"),
    ).toBeChecked();
  await selectPair();
  await page.route("**/api/admin/templates", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({ status: 500, json: { message: "Test failure" } })
      : route.continue(),
  );
  await action("Unpublish");
  await expect(page.getByText("2 selected", { exact: true })).toBeVisible();
  await page.unroute("**/api/admin/templates");
  await action("Unpublish");
  await expect(
    page.getByRole("group", { name: "Selected template actions" }),
  ).toHaveCount(0);
  await selectPair();
  await action("Delete");
  await page
    .getByRole("dialog", { name: "Delete Templates" })
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await expect(page.getByText("2 selected", { exact: true })).toBeVisible();
  await action("Delete");
  await page
    .getByRole("dialog", { name: "Delete Templates" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  for (const id of ids)
    await expect(page.locator(`tr[data-key="${id}"]`)).toHaveCount(0);
  await page
    .getByRole("checkbox", { name: "Select all templates on this page" })
    .locator("xpath=ancestor::label[1]")
    .click();
  await expect(page.getByText("25 selected", { exact: true })).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Search templates", exact: true })
    .fill("no-matching-template");
  await expect(
    page.getByRole("group", { name: "Selected template actions" }),
  ).toHaveCount(0);
});

test("batch tags start with the union and apply one shared list; category changes persist", async ({
  page,
  adminApi,
}) => {
  await login(page);
  await page.goto("/admin/templates");
  const rows = page.locator(".admin-template-row");
  await expect(rows).toHaveCount(25);
  const ids = await rows.evaluateAll((elements) =>
    elements
      .slice(0, 2)
      .map((element) => Number(element.getAttribute("data-key"))),
  );
  const select = async () => {
    for (const id of ids)
      await page
        .locator(`tr[data-key="${id}"]`)
        .getByRole("checkbox")
        .locator("xpath=ancestor::label[1]")
        .click();
  };
  const edit = async (field: string) => {
    await select();
    await page
      .getByRole("button", { name: "More Actions", exact: true })
      .click();
    await page.getByRole("menuitem", { name: field, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: `Change ${field}` });
    await expect(dialog.locator(".admin-modal-footer button")).toHaveText([
      ...(field === "Category" ? ["Clear Category"] : []),
      "Cancel",
      "Save",
    ]);
    await expect(dialog.locator(".admin-modal-form")).toHaveCSS(
      "padding-bottom",
      "0px",
    );
    return dialog;
  };
  const batchWrites: Array<{ path: string; body: Record<string, unknown> }> =
    [];
  page.on("request", (request) => {
    if (
      request.method() === "PATCH" &&
      request.url().includes("/api/admin/templates")
    )
      batchWrites.push({
        path: new URL(request.url()).pathname,
        body: request.postDataJSON(),
      });
  });
  const snapshots = async () => {
    const result = await (
      await adminApi.get("/api/admin/templates?page_size=100")
    ).json();
    return result.items.filter((item: { id: number }) => ids.includes(item.id));
  };
  for (const [index, id] of ids.entries()) {
    const response = await adminApi.patch(`/api/admin/templates/${id}`, {
      data: { tags: ["#shared", index ? "#second" : "#first"] },
    });
    expect(response.ok()).toBe(true);
  }
  await page.reload();
  await expect(rows).toHaveCount(25);
  let dialog = await edit("Tags");
  await expect(
    dialog.getByRole("button", { name: "Action", exact: true }),
  ).toHaveCount(0);
  await expect(dialog.locator(".admin-input-tag-chip > span")).toHaveText([
    "#shared",
    "#first",
    "#second",
  ]);
  expect(
    (await dialog.locator(".admin-input-tag-control").boundingBox())!.height,
  ).toBeGreaterThanOrEqual(160);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  for (const item of await snapshots())
    expect(new Set(item.tags)).toEqual(
      new Set(["#shared", "#first", "#second"]),
    );
  dialog = await edit("Tags");
  await dialog
    .getByRole("button", { name: "Remove #first", exact: true })
    .click();
  const tagInput = dialog.getByRole("textbox", { name: "Tags", exact: true });
  await tagInput.fill("bulk-new");
  await tagInput.press("Enter");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  for (const item of await snapshots())
    expect(new Set(item.tags)).toEqual(
      new Set(["#shared", "#second", "#bulk-new"]),
    );
  dialog = await edit("Tags");
  await dialog.getByRole("button", { name: "Clear tags", exact: true }).click();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  for (const item of await snapshots()) expect(item.tags).toHaveLength(3);
  await select(); // Cancel keeps the current selection.
  dialog = await edit("Tags");
  await dialog.getByRole("button", { name: "Clear tags", exact: true }).click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  for (const item of await snapshots()) expect(item.tags).toEqual([]);
  const categories = (
    await (await adminApi.get("/api/admin/categories")).json()
  ).items;
  for (const category of [categories[0], { id: null, name: "No Category" }]) {
    const dialog = await edit("Category");
    await expect(
      dialog.getByRole("option", { name: "No Category", exact: true }),
    ).toHaveCount(0);
    if (category.id === null) {
      await dialog
        .getByRole("button", { name: "Clear Category", exact: true })
        .click();
    } else {
      await dialog
        .getByRole("option", { name: category.name, exact: true })
        .click();
      await dialog.getByRole("button", { name: "Save", exact: true }).click();
    }
    await expect(dialog).toHaveCount(0);
    for (const item of await snapshots())
      expect(item.category_id).toBe(category.id);
  }
  expect(batchWrites).toHaveLength(5);
  for (const write of batchWrites) {
    expect(write.path).toBe("/api/admin/templates");
    expect(new Set(write.body.ids as number[])).toEqual(new Set(ids));
  }
  expect(batchWrites.at(-1)!.body.category_id).toBeNull();
});

test("bulk tag suggestions stay below the fixed input and scroll without a gutter", async ({
  page,
  adminApi,
}) => {
  await login(page);
  await page.goto("/admin/templates");
  const row = page.locator(".admin-template-row").first();
  const id = Number(await row.getAttribute("data-key"));
  const tags = Array.from(
    { length: 24 },
    (_, index) => `#long-existing-tag-${index}`,
  );
  expect(
    (
      await adminApi.patch(`/api/admin/templates/${id}`, { data: { tags } })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await page.route("**/api/admin/tags?*", (route) =>
    route.fulfill({
      json: {
        items: Array.from({ length: 20 }, (_, index) => ({
          name: `#suggested-${index}`,
          template_count: index + 1,
        })),
      },
    }),
  );
  await row.getByRole("checkbox").locator("xpath=ancestor::label[1]").click();
  await page.getByRole("button", { name: "More Actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Tags", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Change Tags", exact: true });
  const anchor = dialog.locator(".admin-input-tag-expanded-anchor");
  const initial = (await anchor.boundingBox())!;
  const input = dialog.locator(".admin-input-tag-control input");
  await input.fill("#");
  const popup = page.locator(".tag-suggestions");
  await expect(popup.getByRole("option")).toHaveCount(20);
  expect((await popup.boundingBox())!.y).toBeGreaterThanOrEqual(
    initial.y + initial.height,
  );
  const scroll = popup.locator(".tag-suggestions-scroll");
  await expect
    .poll(() =>
      scroll.evaluate((node) => node.scrollHeight > node.clientHeight),
    )
    .toBe(true);
  expect(
    await scroll.evaluate(
      (node) => node.clientWidth === (node as HTMLElement).offsetWidth,
    ),
  ).toBe(true);
  await expect(popup.getByRole("scrollbar")).toBeVisible();
  await popup.getByRole("scrollbar").focus();
  await popup.getByRole("scrollbar").press("End");
  await expect
    .poll(() => scroll.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(0);
  await expect(popup).toBeVisible();
  await input.focus();
  await input.fill("#another-new-tag");
  await input.press("Enter");
  await input.fill("#");
  await expect(popup.getByRole("option")).toHaveCount(20);
  expect((await anchor.boundingBox())!.height).toBe(initial.height);
  expect(
    Math.abs((await anchor.boundingBox())!.y - initial.y),
  ).toBeLessThanOrEqual(1);
  expect((await popup.boundingBox())!.y).toBeGreaterThanOrEqual(
    initial.y + initial.height,
  );
  await input.press("ArrowDown");
  const activeId = await input.getAttribute("aria-activedescendant");
  expect(activeId).toBeTruthy();
  const activeTag = await page
    .locator(`[id="${activeId}"] .tag-suggestions-option > span`)
    .innerText();
  await input.press("Enter");
  await expect(
    dialog.locator(".admin-input-tag-chip").filter({ hasText: activeTag }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
});
