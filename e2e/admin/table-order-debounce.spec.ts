import { test, expect } from "../support/fixtures.js";
import type { Page } from "@playwright/test";

async function drag(
  page: Page,
  sourceId: number,
  targetId: number,
  position: "before" | "after" = "before",
) {
  const source = await page
    .locator(`tr[data-row-id="${sourceId}"] .admin-sort-pointer-handle`)
    .boundingBox();
  const target = await page
    .locator(`tr[data-row-id="${targetId}"]`)
    .boundingBox();
  expect(source).not.toBeNull();
  expect(target).not.toBeNull();
  await page.mouse.move(
    source!.x + source!.width / 2,
    source!.y + source!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    target!.x + target!.width / 2,
    target!.y + (position === "before" ? 3 : target!.height - 3),
  );
  await page.mouse.up();
}
const visibleIds = (page: Page) =>
  page
    .locator("tbody tr[data-row-id]")
    .evaluateAll((rows) =>
      rows.map((row) => Number((row as HTMLElement).dataset.rowId)),
    );

test("collection sorting debounces rapid drops into the last order", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  await expect(
    page.locator(`tr[data-row-id="${data.third.id}"]`),
  ).toBeVisible();
  let writes = 0;
  page.on("request", (request) => {
    if (
      request.method() === "PUT" &&
      request.url().endsWith("/collections/order")
    )
      writes++;
  });
  await drag(page, data.daily.id, data.third.id, "after");
  await drag(page, data.hidden.id, data.daily.id, "after");
  const expected = await visibleIds(page);
  expect(writes).toBe(0);
  await expect.poll(() => writes).toBe(1);
  await expect
    .poll(async () =>
      (await (await adminApi.get("/api/admin/collections")).json()).items.map(
        (item: { id: number; featured: boolean }) => item.id,
      ),
    )
    .toEqual(expected);
  await page.reload();
  await expect.poll(() => visibleIds(page)).toEqual(expected);
});

test("a newer collection sort remains visible and saves after an older request fails", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(
    page.locator(`tr[data-row-id="${data.third.id}"]`),
  ).toBeVisible();
  await page.evaluate(() => {
    const state = window as typeof window & { rowAnimations: number };
    state.rowAnimations = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (
      ...args: Parameters<Element["animate"]>
    ) {
      if (this.hasAttribute("data-row-id")) state.rowAnimations++;
      return animate.apply(this, args);
    };
  });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let writes = 0;
  await page.route("**/api/admin/collections/order", async (route) => {
    writes++;
    if (writes === 1) {
      await gate;
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          error: "fixture_failure",
          message: "Earlier sort failed",
        }),
      });
    } else await route.continue();
  });
  try {
    await drag(page, data.third.id, data.daily.id);
    await expect.poll(() => writes).toBe(1);
    expect(
      await page.evaluate(
        () =>
          (window as typeof window & { rowAnimations: number }).rowAnimations,
      ),
    ).toBeGreaterThan(0);
    await drag(page, data.hidden.id, data.third.id);
    const expected = await visibleIds(page);
    release();
    await expect.poll(() => writes).toBe(2);
    await expect
      .poll(async () =>
        (await (await adminApi.get("/api/admin/collections")).json()).items.map(
          (item: { id: number }) => item.id,
        ),
      )
      .toEqual(expected);
    expect(await visibleIds(page)).toEqual(expected);
  } finally {
    release();
  }
});

test("category ordering debounces rapid drops", async ({
  adminPage: page,
  adminApi,
  data,
}) => {
  const extra = await (
    await adminApi.post("/api/admin/categories", {
      data: { name: `Order ${data.suffix}` },
    })
  ).json();
  try {
    await page.goto("/admin/categories");
    await expect(page.locator(`tr[data-row-id="${extra.id}"]`)).toBeVisible();
    const original = await visibleIds(page);
    let writes = 0;
    page.on("request", (request) => {
      if (
        request.method() === "PUT" &&
        request.url().endsWith("/categories/order")
      )
        writes++;
    });
    await drag(page, original[2], original[0]);
    await drag(page, original[1], original[2]);
    const expected = await visibleIds(page);
    expect(writes).toBe(0);
    await expect.poll(() => writes).toBe(1);
    await expect
      .poll(async () =>
        (await (await adminApi.get("/api/admin/categories")).json()).items.map(
          (item: { id: number }) => item.id,
        ),
      )
      .toEqual(expected);
  } finally {
    await adminApi.delete(`/api/admin/categories/${extra.id}`);
  }
});

test("debounced collection-template sorting preserves the other page", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const path = `/api/admin/collections/${data.travel.id}`;
  const original = (
    await (await adminApi.get(`${path}/templates?page_size=100`)).json()
  ).items.map((item: { id: number }) => item.id);
  await page.goto(`/admin/collections/${data.travel.id}/templates`);
  await expect(page.locator("tbody tr[data-row-id]")).toHaveCount(25);
  const pageIds = await visibleIds(page);
  let writes = 0;
  page.on("request", (request) => {
    if (
      request.method() === "PUT" &&
      request.url().endsWith(`/collections/${data.travel.id}/sort`)
    )
      writes++;
  });
  await drag(page, pageIds[19], pageIds[0]);
  await drag(page, pageIds[18], pageIds[19]);
  const expected = [...(await visibleIds(page)), ...original.slice(25)];
  expect(writes).toBe(0);
  await expect.poll(() => writes).toBe(1);
  await expect
    .poll(async () =>
      (
        await (await adminApi.get(`${path}/templates?page_size=100`)).json()
      ).items.map((item: { id: number }) => item.id),
    )
    .toEqual(expected);
});

test("returning a collection to its saved position during debounce sends no request", async ({
  adminPage: page,
  data,
}) => {
  await expect(
    page.locator(`tr[data-row-id="${data.third.id}"]`),
  ).toBeVisible();
  const original = await visibleIds(page);
  let writes = 0;
  page.on("request", (request) => {
    if (
      request.method() === "PUT" &&
      request.url().endsWith("/collections/order")
    )
      writes++;
  });
  await drag(page, data.third.id, data.daily.id);
  await drag(page, data.third.id, data.hidden.id, "after");
  expect(await visibleIds(page)).toEqual(original);
  await page.waitForTimeout(500);
  expect(writes).toBe(0);
});
