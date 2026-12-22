import { mediaIds } from "../support/environment.js";
import { test, expect } from "../support/fixtures.js";

for (const module of ["categories", "templates", "collections"] as const) {
  test(`${module} publish switches debounce independently, queue changes during requests, without motion`, async ({
    adminPage: page,
    adminApi,
    data,
  }) => {
    void data;
    await page.goto(`/admin/${module}`);
    const rows = page.locator("tbody tr[data-row-id]");
    await expect(rows.first()).toBeVisible();
    await expect(rows.nth(1)).toBeVisible();
    const ids = await rows.evaluateAll((nodes) =>
      nodes
        .slice(0, 2)
        .map((node) => Number((node as HTMLElement).dataset.rowId)),
    );
    const firstRow = page.locator(`tr[data-row-id="${ids[0]}"]`);
    const secondRow = page.locator(`tr[data-row-id="${ids[1]}"]`);
    const first = firstRow.getByRole("switch").first();
    const second = secondRow.getByRole("switch").first();
    const initial = await first.isChecked();
    const secondInitial = await second.isChecked();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let start!: () => void;
    const started = new Promise<void>((resolve) => {
      start = resolve;
    });
    const writes: boolean[] = [];
    let active = 0;
    let maxActive = 0;
    await page.route(`**/api/admin/${module}/${ids[0]}`, async (route) => {
      if (route.request().method() !== "PATCH") return route.continue();
      const body = route.request().postDataJSON();
      writes.push(
        module === "templates" ? body.status === "listed" : body.visible,
      );
      active++;
      maxActive = Math.max(maxActive, active);
      if (writes.length === 1) {
        start();
        await gate;
      }
      await route.continue();
      active--;
    });
    const click = (control: typeof first) =>
      control.locator("xpath=ancestor::label[1]").click();
    await click(first);
    await click(first);
    await page.waitForTimeout(450);
    expect(writes).toHaveLength(0);
    await click(first);
    await started;
    try {
      await expect(firstRow).not.toHaveAttribute("data-switch-highlight");
      await expect(first).toBeEnabled();
      await click(first);
      await click(second);
      await expect(secondRow).not.toHaveAttribute("data-switch-highlight");
      await expect
        .poll(async () => {
          const result = await (
            await adminApi.get(`/api/admin/${module}`)
          ).json();
          const item = result.items.find(
            (item: { id: number }) => item.id === ids[1],
          );
          return module === "templates"
            ? item.status === "listed"
            : item.visible;
        })
        .toBe(!secondInitial);
    } finally {
      release();
    }
    await expect.poll(() => writes.length).toBe(2);
    expect(writes).toEqual([!initial, initial]);
    expect(maxActive).toBe(1);
    await expect
      .poll(async () => {
        const result = await (
          await adminApi.get(`/api/admin/${module}`)
        ).json();
        const item = result.items.find(
          (item: { id: number }) => item.id === ids[0],
        );
        return module === "templates" ? item.status === "listed" : item.visible;
      })
      .toBe(initial);
    await page.reload();
    await expect(firstRow.getByRole("switch").first()).toBeChecked({
      checked: initial,
    });
    await expect(secondRow.getByRole("switch").first()).toBeChecked({
      checked: !secondInitial,
    });
  });
}

test("Collection Publish failure preserves a simultaneous Hot change on the same row", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const row = page.locator(`tr[data-row-id="${data.third.id}"]`);
  const publish = row.getByRole("switch", {
    name: `Publish ${data.third.name}`,
  });
  const hot = row.getByRole("switch", {
    name: `Mark ${data.third.name} as Hot`,
  });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    `**/api/admin/collections/${data.third.id}`,
    async (route) => {
      if (
        route.request().method() === "PATCH" &&
        "visible" in route.request().postDataJSON()
      ) {
        await gate;
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            error: "fixture_failure",
            message: "Publish failed",
          }),
        });
      } else await route.continue();
    },
  );
  await publish.locator("xpath=ancestor::label[1]").click();
  await hot.locator("xpath=ancestor::label[1]").click();
  await expect(hot).toBeChecked();
  await expect(row).toHaveAttribute("data-switch-highlight", "true");
  await expect
    .poll(async () => {
      const result = await (
        await adminApi.get("/api/admin/collections")
      ).json();
      return result.items.find(
        (item: { id: number }) => item.id === data.third.id,
      )?.featured;
    })
    .toBe(true);
  release();
  await expect(page.getByText("Publish failed", { exact: true })).toBeVisible();
  await expect(publish).toBeChecked();
  await expect(hot).toBeChecked();
  await page.reload();
  await expect(
    row.getByRole("switch", { name: `Publish ${data.third.name}` }),
  ).toBeChecked();
  await expect(
    row.getByRole("switch", { name: `Mark ${data.third.name} as Hot` }),
  ).toBeChecked();
});

for (const [module, entity, field, flag] of [
  ["categories", "Category", "Name", "Visibility"],
  ["templates", "Template", "Title", "Publish"],
  ["collections", "Collection", "Name", "Published"],
] as const) {
  test(`${module} table updates synchronize the open panel without replacing text drafts`, async ({
    adminPage: page,
    data,
  }) => {
    void data;
    await page.goto(`/admin/${module}`);
    const row = page.locator("tbody tr[data-row-id]").first();
    await expect(row).toBeVisible();
    const id = await row.getAttribute("data-row-id");
    await row.getByRole("button", { name: /^Actions for/ }).click();
    await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
    const panel = page.getByRole("dialog", {
      name: `Edit ${entity}`,
      exact: true,
    });
    const input = panel.getByRole("textbox", { name: field, exact: true });
    await input.fill("Preserved switch draft");
    const toggle = page
      .locator(`tr[data-row-id="${id}"]`)
      .getByRole("switch")
      .first();
    const initial = await toggle.isChecked();
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        response.url().endsWith(`/${module}/${id}`),
    );
    await row.focus();
    await toggle.focus();
    await expect(toggle).toBeFocused();
    await toggle.press("Space");
    expect((await saved).ok()).toBeTruthy();
    await expect(
      panel.getByRole("switch", { name: flag, exact: true }),
    ).toBeChecked({ checked: !initial });
    await expect(input).toHaveValue("Preserved switch draft");
  });
}

for (const motion of ["reduce", "no-preference"] as const) {
  test(`Hot reordering scrolls below the sticky header with ${motion} motion`, async ({
    adminPage: page,
    data,
  }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.setViewportSize({ width: 1200, height: 390 });
    const row = page.locator(`tr[data-row-id="${data.third.id}"]`);
    const root = page.locator(".admin-table-wrap");
    await row.scrollIntoViewIfNeeded();
    expect(await root.evaluate((element) => element.scrollTop)).toBeGreaterThan(
      0,
    );
    await row
      .getByRole("switch", { name: `Mark ${data.third.name} as Hot` })
      .locator("xpath=ancestor::label[1]")
      .click();
    await expect(row).toHaveAttribute("data-switch-highlight", "true");
    await expect
      .poll(async () => {
        const bounds = (await row.boundingBox())!;
        const viewport = (await root.boundingBox())!;
        const header = (await root.locator("thead").boundingBox())!;
        return (
          bounds.y >= viewport.y + header.height - 1 &&
          bounds.y + bounds.height <= viewport.y + viewport.height + 1
        );
      })
      .toBe(true);
  });
}

test("a successful switch write remains saved when refreshing categories fails", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/categories");
  const row = page.locator("tbody tr[data-row-id]").first();
  await expect(row).toBeVisible();
  const id = await row.getAttribute("data-row-id");
  const toggle = row.getByRole("switch").first();
  const initial = await toggle.isChecked();
  await page.route("**/api/admin/categories", async (route) => {
    if (route.request().method() === "GET")
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          error: "fixture_failure",
          message: "Refresh failed after save",
        }),
      });
    else await route.continue();
  });
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      response.url().endsWith(`/categories/${id}`),
  );
  await toggle.locator("xpath=ancestor::label[1]").click();
  expect((await saved).ok()).toBeTruthy();
  await expect(
    page.getByText("Refresh failed after save", { exact: true }),
  ).toBeVisible();
  await expect(toggle).toBeChecked({ checked: !initial });
  await page.unroute("**/api/admin/categories");
  await page.reload();
  await expect(
    page.locator(`tr[data-row-id="${id}"]`).getByRole("switch").first(),
  ).toBeChecked({ checked: !initial });
});

test("each changed row keeps its own highlight expiration", async ({
  adminPage: page,
  data,
}) => {
  const first = page.locator(`tr[data-row-id="${data.daily.id}"]`);
  const second = page.locator(`tr[data-row-id="${data.third.id}"]`);
  await expect(first).toBeVisible();
  await page.evaluate(() => {
    const events: { id: number; enabled: boolean; time: number }[] = [];
    (
      window as typeof window & { highlightEvents: typeof events }
    ).highlightEvents = events;
    new MutationObserver((records) => {
      for (const record of records) {
        const row = record.target as HTMLElement;
        events.push({
          id: Number(row.dataset.rowId),
          enabled: row.hasAttribute("data-switch-highlight"),
          time: performance.now(),
        });
      }
    }).observe(document.querySelector(".admin-table-wrap")!, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-switch-highlight"],
    });
  });
  await first
    .getByRole("switch", { name: `Mark ${data.daily.name} as Hot` })
    .locator("xpath=ancestor::label[1]")
    .click();
  await expect(first).toHaveAttribute("data-switch-highlight", "true");
  await page.waitForTimeout(400);
  await second
    .getByRole("switch", { name: `Mark ${data.third.name} as Hot` })
    .locator("xpath=ancestor::label[1]")
    .click();
  await expect(second).toHaveAttribute("data-switch-highlight", "true");
  await expect
    .poll(
      () =>
        page.evaluate(
          (ids) => {
            const events = (
              window as typeof window & {
                highlightEvents: {
                  id: number;
                  enabled: boolean;
                  time: number;
                }[];
              }
            ).highlightEvents;
            return ids.every((id) =>
              events.some((event) => event.id === id && !event.enabled),
            );
          },
          [data.daily.id, data.third.id],
        ),
      { timeout: 3500 },
    )
    .toBe(true);
  const events = await page.evaluate(
    () =>
      (
        window as typeof window & {
          highlightEvents: { id: number; enabled: boolean; time: number }[];
        }
      ).highlightEvents,
  );
  for (const id of [data.daily.id, data.third.id]) {
    const start = events.find((event) => event.id === id && event.enabled)!;
    const end = events.find((event) => event.id === id && !event.enabled)!;
    expect(end.time - start.time, JSON.stringify(events)).toBeGreaterThan(1300);
    expect(end.time - start.time, JSON.stringify(events)).toBeLessThan(1800);
  }
});

test("Banner Publish switches debounce and save independently", async ({
  adminPage: page,
  adminApi,
  data,
}) => {
  const ids: number[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    for (let index = 0; index < 2; index++) {
      const response = await adminApi.post("/api/admin/banners", {
        data: {
          title: `Switch ${index} ${data.suffix}`,
          image_file_id: mediaIds.banner,
          target_type: "collection",
          target_id: data.travel.id,
        },
      });
      expect(response.status()).toBe(201);
      ids.push((await response.json()).id);
    }
    await page.goto("/admin/banners");
    let writes = 0;
    await page.route(`**/api/admin/banners/${ids[0]}`, async (route) => {
      if (route.request().method() === "PATCH") {
        writes++;
        await gate;
      }
      await route.continue();
    });
    const first = page
      .locator(`tr[data-row-id="${ids[0]}"]`)
      .getByRole("switch")
      .first();
    const secondRow = page.locator(`tr[data-row-id="${ids[1]}"]`);
    await expect(first).toBeChecked();
    const toggle = first.locator("xpath=ancestor::label[1]");
    await toggle.click();
    await toggle.click();
    await page.waitForTimeout(450);
    expect(writes).toBe(0);
    await toggle.click();
    await expect.poll(() => writes).toBe(1);
    const secondSaved = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        response.url().endsWith(`/banners/${ids[1]}`),
    );
    await secondRow
      .getByRole("switch")
      .first()
      .locator("xpath=ancestor::label[1]")
      .click();
    expect((await secondSaved).ok()).toBeTruthy();
    await expect(secondRow).not.toHaveAttribute("data-switch-highlight");
    release();
    await expect
      .poll(async () => {
        const result = await (await adminApi.get("/api/admin/banners")).json();
        return ids.every(
          (id) =>
            result.items.find((item: { id: number }) => item.id === id)
              ?.visible === false,
        );
      })
      .toBe(true);
    await page.reload();
    for (const id of ids)
      await expect(
        page.locator(`tr[data-row-id="${id}"]`).getByRole("switch").first(),
      ).not.toBeChecked();
  } finally {
    release();
    await Promise.all(
      ids.map((id) => adminApi.delete(`/api/admin/banners/${id}`)),
    );
  }
});
