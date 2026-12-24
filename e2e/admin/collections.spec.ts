import { test, expect } from "../support/fixtures.js";
import {
  collectionRow,
  editCollection,
  clickSwitch,
  imageFile,
  setImageFiles,
  selectRow,
  orderNames,
} from "../support/actions.js";

test("admin collection list shows counts and opens a clean edit panel", async ({
  adminPage: page,
  data,
}) => {
  const row = collectionRow(page, data.travel.name);
  await expect(row).toBeVisible();
  await expect(
    row.getByRole("button", {
      name: `30 templates in ${data.travel.name}`,
      exact: true,
    }),
  ).toBeVisible();
  const panel = await editCollection(page, data.travel.name);
  await expect(
    panel.getByRole("textbox", { name: "Name", exact: true }),
  ).toHaveValue(data.travel.name);
  await expect(
    panel.getByRole("button", { name: "Save Changes", exact: true }),
  ).toHaveCount(0);
  await panel
    .getByRole("button", { name: /^Close (dialog|panel)$/, exact: true })
    .click();
  await expect(panel).not.toBeVisible();
});

test("creates a collection with a banner, then displays it publicly", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  await page
    .getByRole("button", { name: "Add Collection", exact: true })
    .click();
  const panel = page.getByRole("dialog", {
    name: "Add Collection",
    exact: true,
  });
  await expect(
    panel.getByRole("button", { name: "Add", exact: true }),
  ).toHaveCount(0);
  const name = `New ${data.suffix}`;
  await panel.getByRole("textbox", { name: "Name", exact: true }).fill(name);
  await panel
    .getByRole("textbox", { name: "Keyword", exact: true })
    .fill("journey");
  await panel
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("A newly created test collection.");
  await clickSwitch(panel, "Hot");
  for (const label of ["Banner Image"]) {
    const field = panel.getByRole("group", { name: label, exact: true });
    await setImageFiles(field, await imageFile(page, `${label}.png`));
    await expect(field.getByRole("img")).toBeVisible();
  }
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/admin/collections") &&
      response.request().method() === "POST",
  );
  await panel.getByRole("button", { name: "Add", exact: true }).click();
  const created = await (await saved).json();
  data.track(created.id);
  await expect(panel).not.toBeVisible();
  await expect(collectionRow(page, name)).toBeVisible();
  const latest = await (await adminApi.get("/api/admin/collections")).json();
  const item = latest.items.find(
    (entry: { id: number }) => entry.id === created.id,
  );
  expect(item.cover_file_id).toBeNull();
  expect(item.banner_file_id).toBeTruthy();
  expect(item.cover_file_id).not.toBe(item.banner_file_id);
  await page.goto(`/collection/${created.id}`);
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(page.locator(".collection-detail-hero img")).toBeVisible();
});

test("edits name, description and keyword and updates template membership", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const panel = await editCollection(page, data.travel.name);
  const renamed = `Renamed ${data.suffix}`;
  await panel.getByRole("textbox", { name: "Name", exact: true }).fill(renamed);
  await panel
    .getByRole("textbox", { name: "Keyword", exact: true })
    .fill("daily");
  await panel
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("Updated daily stories.");
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(panel).not.toBeVisible();
  const row = collectionRow(page, renamed);
  await expect(
    row.getByRole("button", { name: /^6 templates in / }),
  ).toBeVisible();
  const result = await (
    await adminApi.get(`/api/public/templates?collection_id=${data.travel.id}`)
  ).json();
  expect(result.total).toBe(6);
  expect(
    result.items.every((item: { tags: string[] }) =>
      item.tags.includes("daily"),
    ),
  ).toBe(true);
});

test("validates duplicate names and comma keywords without losing the draft", async ({
  adminPage: page,
  data,
}) => {
  const panel = await editCollection(page, data.daily.name);
  await panel
    .getByRole("textbox", { name: "Name", exact: true })
    .fill(data.travel.name);
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(
    panel.getByText("A collection with this name exists", { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByRole("textbox", { name: "Name", exact: true }),
  ).toHaveValue(data.travel.name);
  await page
    .getByRole("button", { name: "Dismiss notification", exact: true })
    .click();
  await panel
    .getByRole("textbox", { name: "Name", exact: true })
    .fill(`Unique ${data.suffix}`);
  await panel
    .getByRole("textbox", { name: "Keyword", exact: true })
    .fill("one,two");
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(
    panel.getByText("The keyword cannot contain a comma.", { exact: true }),
  ).toBeVisible();
});

test("cancels an edit without sending a write", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const panel = await editCollection(page, data.travel.name);
  await panel
    .getByRole("textbox", { name: "Name", exact: true })
    .fill("Unsaved Name");
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
  const items = await (await adminApi.get("/api/admin/collections")).json();
  expect(
    items.items.find((item: { id: number }) => item.id === data.travel.id).name,
  ).toBe(data.travel.name);
  await expect(collectionRow(page, data.travel.name)).toBeVisible();
});

test("single switches publish, unpublish, feature and unfeature", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const row = collectionRow(page, data.travel.name);
  await clickSwitch(row, `Publish ${data.travel.name}`);
  await expect
    .poll(
      async () =>
        (
          await (await adminApi.get("/api/admin/collections")).json()
        ).items.find((item: { id: number }) => item.id === data.travel.id)
          .visible,
    )
    .toBe(false);
  await expect(
    row.getByRole("switch", {
      name: `Publish ${data.travel.name}`,
      exact: true,
    }),
  ).not.toBeChecked();
  await clickSwitch(row, `Publish ${data.travel.name}`);
  await expect
    .poll(
      async () =>
        (
          await (await adminApi.get("/api/admin/collections")).json()
        ).items.find((item: { id: number }) => item.id === data.travel.id)
          .visible,
    )
    .toBe(true);
  await clickSwitch(row, `Mark ${data.travel.name} as Hot`);
  await expect
    .poll(
      async () =>
        (
          await (await adminApi.get("/api/admin/collections")).json()
        ).items.find((item: { id: number }) => item.id === data.travel.id)
          .featured,
    )
    .toBe(false);
  await clickSwitch(row, `Mark ${data.travel.name} as Hot`);
  await expect(
    row.getByRole("switch", {
      name: `Mark ${data.travel.name} as Hot`,
      exact: true,
    }),
  ).toBeChecked();
});

test("search, status and featured filters compose and clear selection", async ({
  adminPage: page,
  data,
}) => {
  await selectRow(page, data.travel.name);
  const search = page.getByRole("searchbox", {
    name: "Search collections",
    exact: true,
  });
  await search.fill(data.daily.name);
  await search.press("Enter");
  await expect(collectionRow(page, data.daily.name)).toBeVisible();
  await expect(collectionRow(page, data.travel.name)).toHaveCount(0);
  await expect(
    page.getByRole("group", { name: "Selected item actions" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  await page
    .getByRole("button", { name: "Filter by status", exact: true })
    .click();
  await page.getByRole("option", { name: "Unpublished", exact: true }).click();
  await expect(collectionRow(page, data.hidden.name)).toBeVisible();
  await expect(collectionRow(page, data.travel.name)).toHaveCount(0);
  await page
    .getByRole("button", { name: "Filter by status", exact: true })
    .click();
  await page.getByRole("option", { name: "All", exact: true }).click();
  await page
    .getByRole("button", { name: "Filter by hot", exact: true })
    .click();
  await page.getByRole("option", { name: "Hot", exact: true }).click();
  await expect(collectionRow(page, data.travel.name)).toBeVisible();
  await expect(collectionRow(page, data.daily.name)).toHaveCount(0);
  await search.fill("no-matching-collection");
  await search.press("Enter");
  await expect(
    page.getByText("We Couldn't Find a Match", { exact: true }),
  ).toBeVisible();
});

test("row deletion confirms before removing a collection and its templates remain available", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  await collectionRow(page, data.daily.name)
    .getByRole("button", {
      name: `Actions for ${data.daily.name}`,
      exact: true,
    })
    .click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Delete Collection",
    exact: true,
  });
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(collectionRow(page, data.daily.name)).toHaveCount(0);
  expect(
    (await (await adminApi.get("/api/public/templates")).json()).total,
  ).toBe(36);
});

test("side-panel deletion uses shared confirmation with cancel and failure retry", async ({
  adminPage: page,
  data,
}) => {
  let attempts = 0;
  await page.route(`**/api/admin/collections/${data.travel.id}`, (route) => {
    if (route.request().method() !== "DELETE") return route.continue();
    attempts++;
    return attempts === 1
      ? route.fulfill({ status: 500, json: { message: "Delete failed" } })
      : route.continue();
  });
  const panel = await editCollection(page, data.travel.name);
  await panel.getByRole("button", { name: "Delete", exact: true }).click();
  const confirmation = page.getByRole("dialog", {
    name: "Delete Collection",
    exact: true,
  });
  await expect(confirmation).toBeVisible();
  await expect(confirmation.locator(".admin-modal-header")).toHaveCount(1);
  await confirmation
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await expect(confirmation).toHaveCount(0);
  expect(attempts).toBe(0);
  await panel.getByRole("button", { name: "Delete", exact: true }).click();
  await confirmation
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect.poll(() => attempts).toBe(1);
  await expect(
    confirmation.getByRole("button", { name: "Delete", exact: true }),
  ).toBeEnabled();

  await confirmation
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(panel).not.toBeVisible();
  await expect(collectionRow(page, data.travel.name)).toHaveCount(0);
});

test("editor respects field limits, traps keyboard focus and restores focus on Escape", async ({
  adminPage: page,
  data,
}, testInfo) => {
  await page.screenshot({ path: testInfo.outputPath("desktop-list.png") });
  const panel = await editCollection(page, data.travel.name);
  await expect(
    panel.getByRole("textbox", { name: "Name", exact: true }),
  ).toHaveAttribute("maxlength", "32");
  await expect(
    panel.getByRole("textbox", { name: "Keyword", exact: true }),
  ).toHaveAttribute("maxlength", "30");
  await expect(
    panel.getByRole("textbox", { name: "Description", exact: true }),
  ).toHaveAttribute("maxlength", "512");
  await page.screenshot({ path: testInfo.outputPath("desktop-editor.png") });
  for (let index = 0; index < 12; index++) {
    await page.keyboard.press("Tab");
    expect(
      await panel.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(panel).not.toBeVisible();
  await testInfo.attach("restored-focus", {
    body: await page.evaluate(() => document.activeElement?.outerHTML ?? ""),
    contentType: "text/plain",
  });
  await expect(
    collectionRow(page, data.travel.name).getByRole("button", {
      name: `Actions for ${data.travel.name}`,
      exact: true,
    }),
  ).toBeFocused();
  await selectRow(page, data.travel.name);
  await selectRow(page, data.daily.name);
  await page.screenshot({ path: testInfo.outputPath("desktop-bulk.png") });
});
