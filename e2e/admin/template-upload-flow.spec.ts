import { test, expect } from "../support/fixtures.js";

test("templates pre-upload, create without a video and save media replacements", async ({
  adminPage: page,
  adminApi,
  data,
}) => {
  const starts: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/api/admin/uploads")
    )
      starts.push(request.postDataJSON().kind);
  });
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  let dialog = page.getByRole("dialog", { name: "Add Template", exact: true });
  await expect(
    dialog.getByRole("button", { name: /Template Type/ }),
  ).toHaveCount(0);
  const fields = dialog.locator(".template-file-field");
  await expect(fields.nth(0).locator(".field-required")).toHaveCount(1);
  await expect(fields.nth(1).locator(".field-required")).toHaveCount(1);
  await expect(fields.nth(2).locator(".field-required")).toHaveCount(0);
  const name = `Photo upload ${data.suffix}`;
  await dialog.getByRole("textbox", { name: "Title", exact: true }).fill(name);
  const cover = await (await page.request.get("/files/cover.png")).body();
  const video = await (await page.request.get("/files/preview.webm")).body();
  await expect(
    dialog.getByRole("button", { name: "Browse VNT file", exact: true }),
  ).toBeEnabled();
  await fields
    .nth(0)
    .locator("input[type=file]")
    .setInputFiles({
      name: "photo.vnt",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("photo template"),
    });
  await fields
    .nth(1)
    .locator("input[type=file]")
    .setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: cover });
  await expect(
    dialog.getByRole("button", { name: "Add", exact: true }),
  ).toBeEnabled();
  expect(starts).toEqual(["vnt", "cover"]);
  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/admin/templates") &&
      response.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const item = await response.json();
  expect(item.creation_type).toBe(3);
  expect(item.preview_file_url).toBe("");
  expect(starts).toHaveLength(2);
  try {
    const edit = async () => {
      await page
        .getByRole("button", { name: `Actions for ${name}`, exact: true })
        .click();
      await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
      return page.getByRole("dialog", { name: "Edit Template", exact: true });
    };
    dialog = await edit();
    const media = dialog.locator(".template-file-field");
    await expect(
      media
        .nth(0)
        .getByRole("button", { name: "Change cover image", exact: true }),
    ).toBeEnabled();
    await media.nth(1).locator("input[type=file]").setInputFiles({
      name: "reverted-preview.webm",
      mimeType: "video/webm",
      buffer: video,
    });
    await media
      .nth(1)
      .getByRole("button", { name: "Remove preview video", exact: true })
      .click();
    await expect(dialog.locator(".admin-modal-footer")).toHaveCount(0);
    await media.nth(0).locator("input[type=file]").setInputFiles({
      name: "new-cover.png",
      mimeType: "image/png",
      buffer: cover,
    });
    await media.nth(1).locator("input[type=file]").setInputFiles({
      name: "new-preview.webm",
      mimeType: "video/webm",
      buffer: video,
    });
    await expect(
      dialog.getByRole("button", { name: "Save Changes", exact: true }),
    ).toBeEnabled();
    const beforeSave = starts.length;
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/api/admin/templates/${item.id}`) &&
        response.request().method() === "PATCH",
    );
    await dialog
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    const updated = await (await saved).json();
    expect(updated.cover_file_url).not.toBe(item.cover_file_url);
    expect(updated.preview_file_url).not.toBe("");
    expect(starts).toHaveLength(beforeSave);
    await expect(dialog).not.toBeVisible();
    dialog = await edit();
    await expect(
      dialog.locator(".template-file-field").nth(1).locator("video"),
    ).toBeVisible();
    await dialog
      .locator(".template-file-field")
      .nth(0)
      .locator("input[type=file]")
      .setInputFiles({
        name: "discarded.png",
        mimeType: "image/png",
        buffer: cover,
      });
    await expect(
      dialog.getByRole("button", { name: "Save Changes", exact: true }),
    ).toBeEnabled();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    const list = await (
      await adminApi.get("/api/admin/templates?page_size=100")
    ).json();
    expect(
      list.items.find((row: { id: number }) => row.id === item.id)
        .cover_file_url,
    ).toBe(updated.cover_file_url);
  } finally {
    await adminApi.delete(`/api/admin/templates/${item.id}`);
  }
});

test("failed uploads have no retry action, replacement recovers and Cancel does not create a template", async ({
  adminPage: page,
}) => {
  let failed = false;
  let creates = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/api/admin/templates")
    )
      creates++;
  });
  await page.route("**/api/admin/uploads", async (route) => {
    if (!failed) {
      failed = true;
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ message: "Upload test failure" }),
      });
      return;
    }
    await route.continue();
  });
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Add Template",
    exact: true,
  });
  await expect(
    dialog.getByRole("button", { name: "Browse VNT file", exact: true }),
  ).toBeEnabled();
  await dialog
    .locator(".template-file-field")
    .nth(0)
    .locator("input[type=file]")
    .setInputFiles({
      name: "retry.vnt",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("retry file"),
    });
  await expect(
    dialog.getByText("Upload test failure", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: /retry/i })).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "Add", exact: true }),
  ).toBeDisabled();
  const completed = page.waitForResponse(
    (response) =>
      response.url().endsWith("/complete") &&
      response.request().method() === "POST",
  );
  await dialog
    .locator(".template-file-field")
    .nth(0)
    .locator("input[type=file]")
    .setInputFiles({
      name: "replacement.vnt",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("replacement file"),
    });
  expect((await completed).ok()).toBe(true);
  await expect(
    dialog.getByRole("button", { name: "Retry vnt file", exact: true }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(creates).toBe(0);
});

test("replacing a file aborts its stale upload and closing never creates a template", async ({
  adminPage: page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let creates = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/api/admin/templates")
    )
      creates++;
  });
  await page.route("**/api/admin/uploads", async (route) => {
    if (route.request().postDataJSON().file_name === "stale.vnt") {
      await gate;
      await route.continue().catch(() => {});
    } else await route.continue();
  });
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Add Template",
    exact: true,
  });
  await expect(
    dialog.getByRole("button", { name: "Browse VNT file", exact: true }),
  ).toBeEnabled();
  const vnt = dialog.locator(".template-file-field").nth(0);
  try {
    await vnt.locator("input[type=file]").setInputFiles({
      name: "stale.vnt",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("stale file"),
    });
    await expect(
      dialog.getByRole("button", { name: "Add", exact: true }),
    ).toBeDisabled();
    const replacement = page.waitForRequest(
      (request) =>
        request.method() === "POST" &&
        request.url().endsWith("/api/admin/uploads") &&
        request.postDataJSON().file_name === "current.vnt",
    );
    const completed = page.waitForResponse(
      (response) =>
        response.url().endsWith("/complete") &&
        response.request().method() === "POST",
    );
    await vnt.locator("input[type=file]").setInputFiles({
      name: "current.vnt",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("current file"),
    });
    await replacement;
    expect((await completed).ok()).toBe(true);
    release();
    await expect(vnt.locator(".uploaded-file-details")).toContainText("12 B");
    await expect(vnt.getByRole("alert")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    expect(creates).toBe(0);
  } finally {
    release();
  }
});

test("Video VNT preview has no required marker and Add works without a preview", async ({
  adminPage: page,
  adminApi,
}) => {
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Add Template",
    exact: true,
  });
  const fields = dialog.locator(".template-file-field");
  await expect(fields.nth(2).locator(".field-required")).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "Browse VNT file", exact: true }),
  ).toBeEnabled();
  const cover = await (await page.request.get("/files/cover.png")).body();
  await fields
    .nth(0)
    .locator("input[type=file]")
    .setInputFiles({
      name: "optional-preview.vnt",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("video vnt"),
    });
  await fields
    .nth(1)
    .locator("input[type=file]")
    .setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: cover });
  await expect(
    dialog.getByRole("button", { name: "Add", exact: true }),
  ).toBeEnabled();
  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/admin/templates") &&
      response.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const item = await response.json();
  try {
    expect(item.creation_type).toBe(3);
    expect(item.preview_file_url).toBe("");
  } finally {
    await adminApi.delete(`/api/admin/templates/${item.id}`);
  }
});

test("upload mask overlays the file thumbnail until upload succeeds", async ({
  adminPage: page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/admin/uploads", async (route) => {
    await pending;
    await route.continue();
  });
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Add Template",
    exact: true,
  });
  await expect(
    dialog.getByRole("button", { name: "Browse VNT file", exact: true }),
  ).toBeEnabled();
  const field = dialog.locator(".template-file-field").nth(0);
  try {
    await field.locator("input[type=file]").setInputFiles({
      name: "masked.vnt",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("upload mask"),
    });
    await expect(
      field.locator(".uploaded-file-thumbnail .loader-bar"),
    ).toBeVisible();
    await expect(field.locator(".uploaded-file-thumbnail")).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await expect(field.locator(".template-upload-progress")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(field.locator(".uploaded-file-upload-mask")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
});
