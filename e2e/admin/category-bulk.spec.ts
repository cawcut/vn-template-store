import { test, expect } from "../support/fixtures.js";

test("category multi-select shows shared actions; visibility, partial retry, sort, search reset and deletion work", async ({
  adminPage: page,
  adminApi,
  data,
}) => {
  const categories = [];
  try {
    for (const name of ["Bulk A", "Bulk B"]) {
      const response = await adminApi.post("/api/admin/categories", {
        data: { name: `${name} ${data.suffix}` },
      });
      expect(response.status()).toBe(201);
      categories.push(await response.json());
    }
    await page.goto("/admin/categories");
    const grid = page.getByRole("grid", { name: "Categories", exact: true });
    const bar = page.getByRole("group", { name: "Selected category actions" });
    const select = async () => {
      for (const item of categories)
        await grid
          .getByRole("row")
          .filter({ has: page.getByText(item.name, { exact: true }) })
          .getByRole("checkbox")
          .locator("xpath=ancestor::label[1]")
          .click();
    };
    const action = async (name: string) => {
      await expect(
        bar.getByRole("button", { name: "More Actions", exact: true }),
      ).toHaveCount(0);
      const label =
        name === "Show" ? "Set Visible" : name === "Hide" ? "Set Hidden" : name;
      await expect(
        bar.getByRole("button", { name: "Set Visible", exact: true }),
      ).toHaveAttribute("data-tone", "neutral");
      await expect(
        bar.getByRole("button", { name: "Delete", exact: true }),
      ).toHaveAttribute("data-tone", "destructive");
      await bar.getByRole("button", { name: label, exact: true }).click();
    };
    const saved = async () =>
      (await (await adminApi.get("/api/admin/categories")).json()).items.filter(
        (item: { id: number }) =>
          categories.some((category) => category.id === item.id),
      );
    const writes: string[] = [];
    page.on("request", (request) => {
      if (
        ["PATCH", "DELETE", "POST"].includes(request.method()) &&
        request.url().includes("/api/admin/categories")
      )
        writes.push(new URL(request.url()).pathname);
    });
    await select();
    await expect(bar.getByText("2 selected", { exact: true })).toBeVisible();
    await expect(
      bar.getByRole("button", { name: "Sort", exact: true }),
    ).toHaveCount(0);
    await expect(
      bar.getByRole("button", { name: "Set Visible", exact: true }),
    ).toHaveText("Set Visible");
    await bar.getByRole("button", { name: "Move", exact: true }).click();
    await page
      .getByRole("menuitem", { name: "Move to Position", exact: true })
      .click();
    const moveDialog = page.getByRole("dialog", {
      name: "Move Categories",
      exact: true,
    });
    await expect(moveDialog).toBeVisible();
    for (const item of categories)
      await expect(
        moveDialog.getByRole("option", { name: item.name, exact: true }),
      ).toHaveCount(0);
    await expect(
      moveDialog.getByRole("button", { name: "Move", exact: true }),
    ).toBeDisabled();
    await moveDialog
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await bar.getByRole("button", { name: "Move", exact: true }).click();
    await page
      .getByRole("menuitem", { name: "Move to Top", exact: true })
      .click();
    await expect(bar).toHaveCount(0);
    const ordered = (await (await adminApi.get("/api/admin/categories")).json())
      .items;
    expect(ordered.slice(0, 2).map((item: { id: number }) => item.id)).toEqual(
      categories.map((item) => item.id),
    );
    await select();
    await bar.getByRole("button", { name: "Move", exact: true }).click();
    await page
      .getByRole("menuitem", { name: "Move to Bottom", exact: true })
      .click();
    await expect(bar).toHaveCount(0);
    const afterBottom = (
      await (await adminApi.get("/api/admin/categories")).json()
    ).items;
    expect(
      afterBottom.slice(-2).map((item: { id: number }) => item.id),
    ).toEqual(categories.map((item) => item.id));
    await select();
    await bar.getByRole("button", { name: "Move", exact: true }).click();
    await page
      .getByRole("menuitem", { name: "Move to Position", exact: true })
      .click();
    const target = afterBottom.find(
      (item: { id: number }) =>
        !categories.some((category) => category.id === item.id),
    );
    await moveDialog
      .getByRole("option", { name: target.name, exact: true })
      .click();
    await moveDialog.getByRole("button", { name: "Move", exact: true }).click();
    await expect(moveDialog).toHaveCount(0);
    await expect(bar).toHaveCount(0);
    const afterPosition = (
      await (await adminApi.get("/api/admin/categories")).json()
    ).items;
    const targetIndex = afterPosition.findIndex(
      (item: { id: number }) => item.id === target.id,
    );
    expect(
      afterPosition
        .slice(targetIndex - 2, targetIndex)
        .map((item: { id: number }) => item.id),
    ).toEqual(categories.map((item) => item.id));
    await select();
    await action("Hide");
    await expect(bar).toHaveCount(0);
    expect(
      (await saved()).every((item: { visible: boolean }) => !item.visible),
    ).toBe(true);
    await select();
    const endpoint = "**/api/admin/categories/bulk";
    await page.route(endpoint, (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({
            status: 500,
            json: { message: "Test category failure" },
          })
        : route.continue(),
    );
    await action("Show");
    await expect(bar.getByText("2 selected", { exact: true })).toBeVisible();
    await page.unroute(endpoint);
    await expect(
      bar.getByRole("button", { name: "Set Visible", exact: true }),
    ).toBeEnabled();
    await action("Show");
    await expect(bar).toHaveCount(0);
    expect(
      (await saved()).every((item: { visible: boolean }) => item.visible),
    ).toBe(true);
    await select();
    const search = page.getByRole("searchbox", {
      name: "Search categories",
      exact: true,
    });
    await search.fill(categories[0].name);
    await search.press("Enter");
    await expect(bar).toHaveCount(0);
    await expect(grid.locator("tbody tr")).toHaveCount(1);
    await search.clear();
    await search.press("Enter");
    await expect(
      grid.getByText(categories[1].name, { exact: true }),
    ).toBeVisible();
    await select();
    await action("Delete");
    const confirm = page.getByRole("dialog", {
      name: "Delete Categories",
      exact: true,
    });
    await expect(
      confirm.getByText(/templates will become uncategorized/),
    ).toBeVisible();
    await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(bar.getByText("2 selected", { exact: true })).toBeVisible();
    await action("Delete");
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(confirm).toHaveCount(0);
    await expect(bar).toHaveCount(0);
    expect(await saved()).toEqual([]);
    expect(writes).toEqual([
      "/api/admin/categories/bulk",
      "/api/admin/categories/bulk",
      "/api/admin/categories/bulk",
      "/api/admin/categories/bulk-delete",
    ]);
  } finally {
    for (const item of categories)
      await adminApi.delete(`/api/admin/categories/${item.id}`);
  }
});

test("deselecting the last category hides the floating actions without saving", async ({
  adminPage: page,
  adminApi,
}) => {
  await page.goto("/admin/categories");
  const grid = page.getByRole("grid", { name: "Categories", exact: true });
  const checkbox = grid.locator("tbody tr").first().getByRole("checkbox");
  await checkbox.locator("xpath=ancestor::label[1]").click();
  let writes = 0;
  page.on("request", (request) => {
    if (
      request.url().endsWith("/api/admin/categories/order") &&
      request.method() === "PUT"
    )
      writes++;
  });
  await checkbox.locator("xpath=ancestor::label[1]").click();
  await expect(page.getByRole("group", { name: "Sort actions" })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("group", { name: "Selected category actions" }),
  ).toHaveCount(0);
  await expect(page.getByText("0 selected", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(
    page.getByRole("searchbox", { name: "Search categories", exact: true }),
  ).toBeEnabled();
  expect(writes).toBe(0);
});

test("clicking a truncated category name selects the move target", async ({
  adminPage: page,
  adminApi,
}) => {
  const created = [];
  try {
    for (const name of ["Move source", "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW"]) {
      const response = await adminApi.post("/api/admin/categories", {
        data: { name },
      });
      expect(response.status()).toBe(201);
      created.push(await response.json());
    }
    await page.goto("/admin/categories");
    const row = page
      .getByRole("row")
      .filter({ has: page.getByText(created[0].name, { exact: true }) });
    await row.getByRole("checkbox").locator("xpath=ancestor::label[1]").click();
    await page
      .getByRole("group", { name: "Selected category actions" })
      .getByRole("button", { name: "Move", exact: true })
      .click();
    await page
      .getByRole("menuitem", { name: "Move to Position", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Move Categories",
      exact: true,
    });
    const option = dialog.getByRole("option", {
      name: created[1].name,
      exact: true,
    });
    const text = option.locator(".category-move-name");
    await expect
      .poll(() => text.evaluate((node) => node.scrollWidth > node.clientWidth))
      .toBe(true);
    await text.click();
    await expect(option).toHaveAttribute("aria-selected", "true");
    await expect(
      dialog.getByRole("button", { name: "Move", exact: true }),
    ).toBeEnabled();
    const search = dialog.getByRole("searchbox", {
      name: "Search categories",
      exact: true,
    });
    await search.fill("no-category-matches-this-search");
    await expect(dialog.getByRole("status")).toHaveText("No Results");
    await expect(dialog.locator(".admin-modal-footer")).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Cancel", exact: true }),
    ).toBeEnabled();
    await expect(
      dialog.getByRole("button", { name: "Move", exact: true }),
    ).toBeDisabled();
    await expect(dialog.locator(".category-move-target")).toHaveCount(0);
    await search.press("Enter");
    await expect(dialog).toBeVisible();
    await search.clear();
    await expect(option).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Move", exact: true }),
    ).toBeEnabled();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  } finally {
    for (const item of created)
      await adminApi.delete(`/api/admin/categories/${item.id}`);
  }
});
