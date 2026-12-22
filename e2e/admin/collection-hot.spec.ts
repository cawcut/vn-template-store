import { test, expect } from "../support/fixtures.js";
import {
  collectionRow,
  editCollection,
  orderNames,
} from "../support/actions.js";

test("Hot changes save in place in the panel and move/highlight after closing", async ({
  adminPage: page,
  data,
}) => {
  const before = await orderNames(page);
  const panel = await editCollection(page, data.travel.name);
  const hot = panel.getByRole("switch", { name: "Hot", exact: true });
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      response.url().endsWith(`/collections/${data.travel.id}`),
  );
  await hot.locator("xpath=ancestor::label[1]").click();
  expect((await saved).ok()).toBeTruthy();
  await expect(hot).not.toBeChecked();
  await expect(hot).toBeEnabled();
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Save Changes", exact: true }),
  ).toHaveCount(0);
  expect(await orderNames(page)).toEqual(before);
  await expect(collectionRow(page, data.travel.name)).not.toHaveAttribute(
    "data-switch-highlight",
  );
  await panel.getByRole("button", { name: /^Close (panel|dialog)$/ }).click();
  await expect(collectionRow(page, data.travel.name)).toHaveAttribute(
    "data-switch-highlight",
    "true",
  );
  await expect
    .poll(async () => (await orderNames(page)).indexOf(data.travel.name))
    .toBeGreaterThan((await orderNames(page)).indexOf(data.empty.name));
  await expect(collectionRow(page, data.travel.name)).not.toHaveAttribute(
    "data-switch-highlight",
    { timeout: 3000 },
  );
  await page.reload();
  const rowHot = collectionRow(page, data.travel.name).getByRole("switch", {
    name: `Mark ${data.travel.name} as Hot`,
  });
  await expect(rowHot).not.toBeChecked();
});

test("list Hot debounce, failure rollback and grouping preserve row actions", async ({
  adminPage: page,
  data,
}) => {
  const row = collectionRow(page, data.third.name);
  const hot = row.getByRole("switch", {
    name: `Mark ${data.third.name} as Hot`,
  });
  const control = hot.locator("xpath=ancestor::label[1]");
  let writes = 0;
  page.on("request", (request) => {
    if (
      request.method() === "PATCH" &&
      request.url().endsWith(`/collections/${data.third.id}`)
    )
      writes++;
  });
  await control.click();
  await control.click();
  await page.waitForTimeout(500);
  expect(writes).toBe(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await control.click();
  await expect(hot).toBeChecked();
  await expect(row).toHaveAttribute("data-switch-highlight", "true");
  await expect(hot).toBeEnabled();
  expect(writes).toBe(1);
  const names = await orderNames(page);
  expect(names.indexOf(data.third.name)).toBeLessThan(
    names.indexOf(data.daily.name),
  );
  await page.route(`**/api/admin/collections/${data.third.id}`, (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({
        error: "fixture_failure",
        message: "Hot update failed",
      }),
    }),
  );
  await control.click();
  await expect(
    page.getByText("Hot update failed", { exact: true }),
  ).toBeVisible();
  await expect(hot).toBeChecked();
  expect(await orderNames(page)).toEqual(names);
});

test("cross-group pointer drops fail while same-group ordering works", async ({
  adminPage: page,
  data,
}) => {
  const before = await orderNames(page);
  const drag = async (source: string, target: string, after: boolean) => {
    const grip = await collectionRow(page, source)
      .locator(".admin-sort-pointer-handle")
      .boundingBox();
    const row = await collectionRow(page, target).boundingBox();
    await page.mouse.move(
      grip!.x + grip!.width / 2,
      grip!.y + grip!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      row!.x + row!.width / 2,
      row!.y + (after ? row!.height - 4 : 4),
      { steps: 12 },
    );
    await page.mouse.up();
  };
  await drag(data.travel.name, data.third.name, true);
  await expect(
    page.getByText("Hot collections must stay above non-Hot collections.", {
      exact: true,
    }),
  ).toBeVisible();
  expect(await orderNames(page)).toEqual(before);
  await drag(data.third.name, data.travel.name, false);
  expect(await orderNames(page)).toEqual(before);
  await drag(data.third.name, data.daily.name, false);
  await expect
    .poll(async () => (await orderNames(page)).indexOf(data.third.name))
    .toBeLessThan((await orderNames(page)).indexOf(data.daily.name));
});

test("Templates omit the duplicate Status column and retain publishing", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/templates");
  await expect(
    page.getByRole("columnheader", { name: "Status", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("columnheader", { name: "Publish", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("switch").first()).toBeVisible();
});

test("keyboard Hot toggles animate and narrow layouts remain contained", async ({
  adminPage: page,
  data,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const row = collectionRow(page, data.third.name);
  const hot = row.getByRole("switch", {
    name: `Mark ${data.third.name} as Hot`,
  });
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
  await row.focus();
  await hot.focus();
  await expect(hot).toBeFocused();
  await page.keyboard.press("Space");
  await expect(hot).toBeChecked();
  await expect(row).toHaveAttribute("data-switch-highlight", "true");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { rowAnimations: number }).rowAnimations,
      ),
    )
    .toBeGreaterThan(0);
  await expect(hot).toBeChecked();
  await expect(hot).toBeEnabled();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await editCollection(page, data.third.name);
  const dialog = page.getByRole("dialog", {
    name: "Edit Collection",
    exact: true,
  });
  await expect(
    dialog.getByRole("switch", { name: "Hot", exact: true }),
  ).toBeChecked();
  await expect(
    dialog.getByRole("button", { name: /^Close (dialog|panel)$/ }),
  ).toBeInViewport();
});

test("missing banners and non-Hot rows stay aligned with evenly distributed metadata", async ({
  adminPage: page,
  data,
}) => {
  const missing = collectionRow(page, data.empty.name);
  const image = missing.locator(".collection-image-placeholder");
  await expect(image).toHaveAttribute("data-state", "error");
  await expect(image.locator("svg")).toBeVisible();
  const cold = collectionRow(page, data.third.name);
  await expect(cold.locator(".collection-hot-slot")).toBeVisible();
  await expect(cold.locator(".collection-hot-star")).toHaveCount(0);
  const columns = page
    .getByRole("grid", { name: "Collections", exact: true })
    .locator("thead th");
  const widths = async () =>
    columns.evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().width),
    );
  const hotRow = collectionRow(page, data.travel.name);
  const banner = hotRow.locator(".content-table-banner");
  const media = banner.locator("img");
  await expect(media).toBeVisible();
  expect((await media.boundingBox())!.x).toBeCloseTo(
    (await banner.boundingBox())!.x,
    0,
  );
  const star = (await hotRow.locator(".collection-hot-slot").boundingBox())!;
  const name = (await hotRow.locator("strong").boundingBox())!;
  const imageSlot = (await banner.boundingBox())!;
  expect(imageSlot.width).toBe(80);
  expect(star.x - (imageSlot.x + imageSlot.width)).toBe(16);
  expect(star.y + star.height / 2).toBeCloseTo(name.y + name.height / 2, 0);
  const before = await widths();
  await page.setViewportSize({ width: 1200, height: 1000 });
  const after = await widths();
  for (const index of [0, 1, 7])
    expect(after[index]).toBeCloseTo(before[index], 0);
  expect(after[2]).toBeLessThan(before[2]);
  for (const sizes of [before, after]) {
    expect(sizes[3]).toBeCloseTo(sizes[4], 0);
    expect(sizes[4]).toBeCloseTo(sizes[5], 0);
    expect(sizes[5]).toBeCloseTo(sizes[6], 0);
    const total = sizes.reduce((sum, width) => sum + width, 0);
    expect((sizes[3] + sizes[4] + sizes[5] + sizes[6]) / total).toBeCloseTo(
      0.525,
      2,
    );
    expect((sizes[0] + sizes[1] + sizes[2]) / total).toBeGreaterThan(0.35);
    expect((sizes[0] + sizes[1] + sizes[2]) / total).toBeLessThan(0.5);
  }
  const placeholder = (await image.boundingBox())!;
  expect(placeholder.width).toBe(80);
  expect(placeholder.width / placeholder.height).toBe(2);
});

test("rapid Hot changes across rows all persist while one request is delayed", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const firstStarted = new Promise<void>((resolve) => {
    started = resolve;
  });
  await page.route(
    `**/api/admin/collections/${data.daily.id}`,
    async (route) => {
      if (route.request().method() !== "PATCH") return route.continue();
      started();
      await gate;
      await route.continue();
    },
  );
  const toggle = (name: string) =>
    collectionRow(page, name)
      .getByRole("switch", { name: `Mark ${name} as Hot` })
      .locator("xpath=ancestor::label[1]");
  await toggle(data.daily.name).click();
  await toggle(data.third.name).click();
  await firstStarted;
  try {
    await expect
      .poll(
        async () => {
          const response = await adminApi.get("/api/admin/collections");
          const result = await response.json();
          return result.items.find(
            (item: { id: number }) => item.id === data.third.id,
          )?.featured;
        },
        { timeout: 4000 },
      )
      .toBe(true);
  } finally {
    release();
  }
  await expect
    .poll(async () => {
      const response = await adminApi.get("/api/admin/collections");
      const result = await response.json();
      return [data.daily.id, data.third.id].every(
        (id) =>
          result.items.find((item: { id: number }) => item.id === id)?.featured,
      );
    })
    .toBe(true);
  await page.reload();
  for (const item of [data.daily, data.third])
    await expect(
      collectionRow(page, item.name).getByRole("switch", {
        name: `Mark ${item.name} as Hot`,
      }),
    ).toBeChecked();
});

test("one failed Hot write rolls back only that row while other writes succeed", async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const firstStarted = new Promise<void>((resolve) => {
    started = resolve;
  });
  await page.route(
    `**/api/admin/collections/${data.daily.id}`,
    async (route) => {
      if (route.request().method() !== "PATCH") return route.continue();
      started();
      await gate;
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          error: "fixture_failure",
          message: "First Hot write failed",
        }),
      });
    },
  );
  const toggle = (name: string) =>
    collectionRow(page, name)
      .getByRole("switch", { name: `Mark ${name} as Hot` })
      .locator("xpath=ancestor::label[1]");
  await toggle(data.daily.name).click();
  await firstStarted;
  try {
    await toggle(data.third.name).click();
    await toggle(data.hidden.name).click();
    await expect
      .poll(async () => {
        const result = await (
          await adminApi.get("/api/admin/collections")
        ).json();
        return [data.third.id, data.hidden.id].every(
          (id) =>
            result.items.find((item: { id: number }) => item.id === id)
              ?.featured,
        );
      })
      .toBe(true);
  } finally {
    release();
  }
  await expect(
    page.getByText("First Hot write failed", { exact: true }),
  ).toBeVisible();
  for (const item of [data.third, data.hidden])
    await expect(
      collectionRow(page, item.name).getByRole("switch", {
        name: `Mark ${item.name} as Hot`,
      }),
    ).toBeChecked();
  await expect(
    collectionRow(page, data.daily.name).getByRole("switch", {
      name: `Mark ${data.daily.name} as Hot`,
    }),
  ).not.toBeChecked();
  await page.reload();
  for (const item of [data.third, data.hidden])
    await expect(
      collectionRow(page, item.name).getByRole("switch", {
        name: `Mark ${item.name} as Hot`,
      }),
    ).toBeChecked();
});
