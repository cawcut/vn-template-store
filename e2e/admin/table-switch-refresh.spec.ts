import { test, expect } from "../support/fixtures.js";

for (const module of ["categories", "templates", "collections"] as const) {
  test(`${module} refreshes once after another row's debounce and all writes settle`, async ({
    adminPage: page,
  }) => {
    await page.goto(`/admin/${module}`);
    const rows = page.locator("tbody tr[data-row-id]");
    await expect(rows.nth(1)).toBeVisible();
    const first = rows.nth(0).getByRole("switch").first();
    const second = rows.nth(1).getByRole("switch").first();
    const firstId = await rows.nth(0).getAttribute("data-row-id");
    const secondId = await rows.nth(1).getAttribute("data-row-id");
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let start!: () => void;
    const started = new Promise<void>((resolve) => {
      start = resolve;
    });
    await page.route(`**/api/admin/${module}/${firstId}`, async (route) => {
      if (route.request().method() !== "PATCH") return route.continue();
      start();
      await gate;
      await route.continue();
    });
    let reads = 0;
    page.on("request", (request) => {
      if (
        request.method() === "GET" &&
        new URL(request.url()).pathname === `/api/admin/${module}`
      )
        reads++;
    });
    try {
      await first.locator("xpath=ancestor::label[1]").click();
      await started;
      const secondSaved = page.waitForResponse(
        (response) =>
          response.request().method() === "PATCH" &&
          response.url().endsWith(`/${module}/${secondId}`),
      );
      await second.locator("xpath=ancestor::label[1]").click();
      release();
      await page.waitForTimeout(150);
      expect(reads).toBe(0);
      expect((await secondSaved).ok()).toBeTruthy();
      await expect.poll(() => reads).toBe(1);
      await page.waitForTimeout(450);
      expect(reads).toBe(1);
    } finally {
      release();
    }
  });
}

test("same-row queued writes finish before the single shared refresh", async ({
  adminPage: page,
  data,
}) => {
  const row = page.locator(`tr[data-row-id="${data.daily.id}"]`);
  const toggle = row.getByRole("switch").first();
  await expect(toggle).toBeVisible();
  const initial = await toggle.isChecked();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let writes = 0;
  let reads = 0;
  await page.route(
    `**/api/admin/collections/${data.daily.id}`,
    async (route) => {
      if (route.request().method() === "PATCH" && ++writes === 1) await gate;
      await route.continue();
    },
  );
  page.on("request", (request) => {
    if (
      request.method() === "GET" &&
      new URL(request.url()).pathname === "/api/admin/collections"
    )
      reads++;
  });
  try {
    await toggle.locator("xpath=ancestor::label[1]").click();
    await expect.poll(() => writes).toBe(1);
    await toggle.locator("xpath=ancestor::label[1]").click();
    await page.waitForTimeout(450);
    expect(reads).toBe(0);
    release();
    await expect.poll(() => writes).toBe(2);
    await expect.poll(() => reads).toBe(1);
    await expect(toggle).toBeChecked({ checked: initial });
    await page.waitForTimeout(450);
    expect(reads).toBe(1);
  } finally {
    release();
  }
});

test("a stale shared refresh cannot overwrite a newer switch intent", async ({
  adminPage: page,
  data,
}) => {
  const row = page.locator(`tr[data-row-id="${data.third.id}"]`);
  const toggle = row.getByRole("switch").first();
  await expect(toggle).toBeVisible();
  const initial = await toggle.isChecked();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reads = 0;
  let start!: () => void;
  const started = new Promise<void>((resolve) => {
    start = resolve;
  });
  await page.route("**/api/admin/collections", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    reads++;
    if (reads !== 1) return route.continue();
    const snapshot = await route.fetch();
    start();
    await gate;
    await route.fulfill({ response: snapshot });
  });
  try {
    await toggle.locator("xpath=ancestor::label[1]").click();
    await started;
    await toggle.locator("xpath=ancestor::label[1]").click();
    await expect.poll(() => reads).toBe(2);
    await expect(toggle).toBeChecked({ checked: initial });
    release();
    await page.waitForTimeout(200);
    await expect(toggle).toBeChecked({ checked: initial });
    expect(reads).toBe(2);
  } finally {
    release();
  }
});

test("reverting all changes before debounce needs no write or refresh", async ({
  adminPage: page,
  data,
}) => {
  const toggle = page
    .locator(`tr[data-row-id="${data.daily.id}"]`)
    .getByRole("switch")
    .first();
  await expect(toggle).toBeVisible();
  let requests = 0;
  page.on("request", (request) => {
    if (
      new URL(request.url()).pathname.startsWith("/api/admin/collections") &&
      ["PATCH", "GET"].includes(request.method())
    )
      requests++;
  });
  await toggle.locator("xpath=ancestor::label[1]").click();
  await toggle.locator("xpath=ancestor::label[1]").click();
  await page.waitForTimeout(550);
  expect(requests).toBe(0);
});

test("leaving the table cancels its shared refresh even when switches unmount", async ({
  adminPage: page,
  data,
}) => {
  const first = page
    .locator(`tr[data-row-id="${data.daily.id}"]`)
    .getByRole("switch")
    .first();
  const second = page
    .locator(`tr[data-row-id="${data.third.id}"]`)
    .getByRole("switch")
    .first();
  await expect(second).toBeVisible();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let start!: () => void;
  const started = new Promise<void>((resolve) => {
    start = resolve;
  });
  await page.route(
    `**/api/admin/collections/${data.daily.id}`,
    async (route) => {
      if (route.request().method() === "PATCH") {
        start();
        await gate;
      }
      await route.continue();
    },
  );
  let reads = 0;
  page.on("request", (request) => {
    if (
      request.method() === "GET" &&
      new URL(request.url()).pathname === "/api/admin/collections"
    )
      reads++;
  });
  try {
    await first.locator("xpath=ancestor::label[1]").click();
    await started;
    await second.locator("xpath=ancestor::label[1]").click();
    await second.locator("xpath=ancestor::label[1]").click();
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        response.url().endsWith(`/collections/${data.daily.id}`),
    );
    release();
    expect((await saved).ok()).toBeTruthy();
    await page.getByRole("link", { name: "Categories", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/categories$/);
    await page.waitForTimeout(550);
    expect(reads).toBe(0);
  } finally {
    release();
  }
});
