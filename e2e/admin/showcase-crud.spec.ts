import { test, expect } from "../support/fixtures.js";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

test("local template upload and category collection CRUD update the public store", async ({
  adminPage: page,
  adminApi,
  data,
}) => {
  test.skip(
    process.env.E2E_LOCAL_UPLOAD !== "1",
    "Opt in to local upload fixtures with E2E_LOCAL_UPLOAD=1.",
  );
  test.setTimeout(120_000);
  const root = process.env.E2E_UPLOAD_FIXTURE_DIR ?? "";
  test.skip(
    !root || !existsSync(root),
    "Set E2E_UPLOAD_FIXTURE_DIR to an available local fixture folder.",
  );
  const candidates = readdirSync(root)
    .map((name) => path.join(root, name))
    .filter(
      (folder) =>
        existsSync(path.join(folder, "template.vnt")) &&
        existsSync(path.join(folder, "cover.jpg")),
    )
    .sort(
      (a, b) =>
        statSync(path.join(a, "template.vnt")).size -
        statSync(path.join(b, "template.vnt")).size,
    );
  expect(candidates.length).toBeGreaterThan(0);
  const folder = candidates[0];
  const prefix = `Static CRUD ${data.suffix}`;
  let templateId: number | undefined;
  let categoryId: number | undefined;
  let collectionId: number | undefined;
  try {
    const category = await adminApi.post("/api/admin/categories", {
      data: { name: prefix, visible: true },
    });
    expect(category.status()).toBe(201);
    categoryId = (await category.json()).id;
    expect(
      (
        await adminApi.patch(`/api/admin/categories/${categoryId}`, {
          data: { name: prefix + " Edit" },
        })
      ).ok(),
    ).toBeTruthy();
    await page.goto("/admin/templates");
    await page
      .getByRole("button", { name: "Add Template", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Add Template",
      exact: true,
    });
    await dialog
      .getByRole("textbox", { name: "Title", exact: true })
      .fill(prefix);
    const fields = dialog.locator(".template-file-field");
    await fields
      .nth(0)
      .locator("input[type=file]")
      .setInputFiles(path.join(folder, "template.vnt"));
    await fields
      .nth(1)
      .locator("input[type=file]")
      .setInputFiles(path.join(folder, "cover.jpg"));
    if (existsSync(path.join(folder, "preview.mp4")))
      await fields
        .nth(2)
        .locator("input[type=file]")
        .setInputFiles(path.join(folder, "preview.mp4"));
    const add = dialog.getByRole("button", { name: "Add", exact: true });
    await expect(add).toBeEnabled({ timeout: 60_000 });
    const created = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/admin/templates") &&
        response.request().method() === "POST",
    );
    await add.click();
    const response = await created;
    expect(response.status()).toBe(201);
    templateId = (await response.json()).id;
    expect(
      (await adminApi.get(`/api/admin/templates/${templateId}`)).ok(),
    ).toBeTruthy();
    const edited = await adminApi.patch(`/api/admin/templates/${templateId}`, {
      data: {
        title: prefix + " Updated",
        category_id: categoryId,
        tags: [`crud-${data.suffix}`],
      },
    });
    expect(edited.ok()).toBeTruthy();
    const collection = await adminApi.post("/api/admin/collections", {
      data: {
        name: prefix,
        keyword: `crud-${data.suffix}`,
        description: "End-to-end test collection.",
        visible: true,
      },
    });
    expect(collection.status()).toBe(201);
    collectionId = (await collection.json()).id;
    expect(
      (
        await adminApi.patch(`/api/admin/collections/${collectionId}`, {
          data: { description: "Updated test description." },
        })
      ).ok(),
    ).toBeTruthy();
    const publicCollection = await (
      await page.request.get(`/api/public/collections/${collectionId}`)
    ).json();
    expect(publicCollection.template_count).toBe(1);
    await page.goto("/collection/" + publicCollection.slug);
    await expect(
      page.getByText(prefix + " Updated", { exact: true }),
    ).toBeVisible();
    await page.locator(".showcase-card a").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(
      page
        .getByRole("dialog")
        .getByRole("heading", { name: prefix + " Updated" }),
    ).toBeVisible();
    expect(
      (
        await adminApi.patch(`/api/admin/templates/${templateId}`, {
          data: { status: "unlisted" },
        })
      ).ok(),
    ).toBeTruthy();
    expect(
      (await page.request.get(`/api/public/templates/${templateId}`)).status(),
    ).toBe(404);
    expect(
      (
        await adminApi.patch(`/api/admin/templates/${templateId}`, {
          data: { status: "listed" },
        })
      ).ok(),
    ).toBeTruthy();
    expect(
      (await page.request.get(`/api/public/templates/${templateId}`)).status(),
    ).toBe(200);
  } finally {
    if (templateId)
      expect(
        (await adminApi.delete(`/api/admin/templates/${templateId}`)).status(),
      ).toBe(204);
    if (collectionId)
      expect(
        (
          await adminApi.delete(`/api/admin/collections/${collectionId}`)
        ).status(),
      ).toBe(204);
    if (categoryId)
      expect(
        (await adminApi.delete(`/api/admin/categories/${categoryId}`)).status(),
      ).toBe(204);
  }
});
