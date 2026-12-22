import { test, expect } from "../support/fixtures.js";

const longTitle =
  "A very long template title that must be truncated in the table while keeping the complete original text available in a tooltip";

test("template and category text only show tooltips when clipped and preserve row editing", async ({
  adminPage: page,
  adminApi,
  data,
}) => {
  const categoryName = `WWWWWWWWWWWWWWWWWWWW${data.suffix}`;
  const category = await (
    await adminApi.post("/api/admin/categories", {
      data: { name: categoryName },
    })
  ).json();
  const templates = (
    await (await adminApi.get("/api/admin/templates?page_size=100")).json()
  ).items;
  try {
    expect(
      (
        await adminApi.patch(`/api/admin/templates/${templates[0].id}`, {
          data: { title: longTitle, category_id: category.id },
        })
      ).ok(),
    ).toBeTruthy();
    await page.goto("/admin/templates");
    const row = page.locator(`tr[data-row-id="${templates[0].id}"]`);
    const title = row
      .locator(".shared-overflow-text")
      .filter({ hasText: longTitle });
    await expect(title).toHaveAttribute("data-overflow", "true");
    await title.hover();
    await expect(page.getByRole("tooltip")).toHaveText(longTitle);
    await expect(title).toHaveAttribute(
      "aria-describedby",
      (await page.getByRole("tooltip").getAttribute("id"))!,
    );
    const tooltipBox = (await page.getByRole("tooltip").boundingBox())!;
    expect(tooltipBox.x).toBeGreaterThanOrEqual(0);
    expect(tooltipBox.y).toBeGreaterThan(0);
    const categoryText = row
      .locator(".shared-overflow-text")
      .filter({ hasText: categoryName });
    await categoryText.hover();
    await expect(page.getByRole("tooltip")).toHaveText(categoryName);
    const short = page
      .locator("tbody tr")
      .nth(1)
      .locator(".shared-overflow-text")
      .first();
    await short.hover();
    await page.waitForTimeout(450);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await title.click();
    await expect(
      page.getByRole("dialog", { name: "Edit Template", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Title", exact: true }),
    ).toHaveValue(longTitle);
  } finally {
    await adminApi.delete(`/api/admin/categories/${category.id}`);
  }
});

test("collection truncation follows resizing and keyboard focus; pointer clicks still edit", async ({
  adminPage: page,
  data,
}) => {
  const name = `WWWWWWWWWWWWWWWWWWWW${data.suffix}`;
  const collection = await data.create({
    name,
    keyword: `keyword-${data.suffix}`,
  });
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.reload();
  const row = page.locator(`tr[data-row-id="${collection.id}"]`);
  const text = row.locator("strong.shared-overflow-text");
  await expect(text).toHaveAttribute("data-overflow", "true");
  await row.scrollIntoViewIfNeeded();
  await row.focus();
  await text.focus();
  await expect(text).toBeFocused();
  await expect(page.getByRole("tooltip")).toHaveText(name);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.setViewportSize({ width: 2200, height: 900 });
  await expect(text).not.toHaveAttribute("data-overflow");
  await text.hover();
  await page.waitForTimeout(400);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect(text).toHaveAttribute("data-overflow", "true");
  await row.focus();
  await text.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Edit Collection", exact: true }),
  ).toBeVisible();
});

test("category names truncate beside the icon without changing selection and switch behavior", async ({
  adminPage: page,
  adminApi,
  data,
}) => {
  const name = `WWWWWWWWWWWWWWWWWWWW${data.suffix}`;
  const category = await (
    await adminApi.post("/api/admin/categories", { data: { name } })
  ).json();
  try {
    await page.setViewportSize({ width: 1000, height: 900 });
    await page.goto("/admin/categories");
    const row = page.locator(`tr[data-row-id="${category.id}"]`);
    const text = row.locator("strong.shared-overflow-text");
    await expect(text).toHaveAttribute("data-overflow", "true");
    await text.hover();
    await expect(page.getByRole("tooltip")).toHaveText(name);
    await row.getByRole("checkbox").locator("xpath=ancestor::label[1]").click();
    await expect(row.getByRole("checkbox")).toBeChecked();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await row.getByRole("switch").locator("xpath=ancestor::label[1]").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await text.click();
    await expect(
      page.getByRole("dialog", { name: "Edit Category", exact: true }),
    ).toBeVisible();
  } finally {
    await adminApi.delete(`/api/admin/categories/${category.id}`);
  }
});

test("overflow observers are shared, limited to visible text, and cleaned on navigation", async ({
  adminPage: page,
}) => {
  await page.addInitScript(() => {
    const active = new Map<object, Set<Element>>();
    (
      window as typeof window & { overflowObservers: typeof active }
    ).overflowObservers = active;
    const Original = window.ResizeObserver;
    window.ResizeObserver = class extends Original {
      observe(target: Element, options?: ResizeObserverOptions) {
        if (target.classList.contains("shared-overflow-text")) {
          if (!active.has(this)) active.set(this, new Set());
          active.get(this)!.add(target);
        }
        super.observe(target, options);
      }
      unobserve(target: Element) {
        active.get(this)?.delete(target);
        super.unobserve(target);
      }
      disconnect() {
        active.delete(this);
        super.disconnect();
      }
    };
  });
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: /Rows per page/ }).click();
  await page.getByRole("option", { name: "100", exact: true }).click();
  await expect(page.locator("tbody tr[data-row-id]")).toHaveCount(36);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const owners = (
          window as typeof window & {
            overflowObservers: Map<object, Set<Element>>;
          }
        ).overflowObservers;
        return [...owners.values()].filter((nodes) => nodes.size > 0).length;
      }),
    )
    .toBe(1);
  const metrics = await page.evaluate(() => {
    const owners = (
      window as typeof window & { overflowObservers: Map<object, Set<Element>> }
    ).overflowObservers;
    return {
      observed: [...owners.values()].reduce(
        (total, nodes) => total + nodes.size,
        0,
      ),
      total: document.querySelectorAll(".shared-overflow-text").length,
    };
  });
  expect(metrics.observed).toBeGreaterThan(0);
  expect(metrics.observed).toBeLessThan(metrics.total);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const owners = (
          window as typeof window & {
            overflowObservers: Map<object, Set<Element>>;
          }
        ).overflowObservers;
        return [...owners.values()].reduce(
          (total, nodes) => total + nodes.size,
          0,
        );
      }),
    )
    .toBe(0);
});

test("updated template text is remeasured without remounting its row", async ({
  adminPage: page,
  adminApi,
}) => {
  await page.goto("/admin/templates");
  const row = page.locator("tbody tr[data-row-id]").first();
  const text = row.locator(".shared-overflow-text").first();
  await expect(text).not.toHaveAttribute("data-overflow");
  const id = await row.getAttribute("data-row-id");
  await row.getByRole("button", { name: /^Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const panel = page.getByRole("dialog", {
    name: "Edit Template",
    exact: true,
  });
  await panel
    .getByRole("textbox", { name: "Title", exact: true })
    .fill(longTitle);
  await panel
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(panel).toHaveCount(0);
  const updated = page
    .locator(`tr[data-row-id="${id}"] .shared-overflow-text`)
    .first();
  await expect(updated).toHaveAttribute("data-overflow", "true");
  await updated.hover();
  await expect(page.getByRole("tooltip")).toHaveText(longTitle);
});

test.describe("touch text", () => {
  test.use({ hasTouch: true });
  test("tapping a truncated collection name opens its editor on a narrow screen", async ({
    adminPage: page,
    data,
  }) => {
    const name = `WWWWWWWWWWWWWWWWWWWW${data.suffix}`;
    const collection = await data.create({
      name,
      keyword: `touch-${data.suffix}`,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    const text = page.locator(
      `tr[data-row-id="${collection.id}"] strong.shared-overflow-text`,
    );
    await text.scrollIntoViewIfNeeded();
    await expect(text).toHaveAttribute("data-overflow", "true");
    expect((await text.boundingBox())!.width).toBeGreaterThan(0);
    await text.tap();
    const panel = page.getByRole("dialog", {
      name: "Edit Collection",
      exact: true,
    });
    await expect(panel).toBeVisible();
    await expect(
      panel.getByRole("textbox", { name: "Name", exact: true }),
    ).toHaveValue(name);
  });
});

test("dropdown labels stay on one line and preserve pointer and keyboard selection", async ({
  adminPage: page,
  adminApi,
  data,
}) => {
  const name = `WWWWWWWWWWWWWWWWWWWW${data.suffix}`;
  const category = await (
    await adminApi.post("/api/admin/categories", { data: { name } })
  ).json();
  try {
    await page.goto("/admin/templates/add");
    const dialog = page.getByRole("dialog", {
      name: "Add Template",
      exact: true,
    });
    const select = dialog
      .locator(".admin-selector")
      .filter({ hasText: "Category" });
    await select.getByRole("button").click();
    const option = page.getByRole("option", { name, exact: true });
    const label = option.locator(".shared-overflow-text");
    await expect(label).toHaveAttribute("data-overflow", "true");
    expect(
      await label.evaluate((node) => getComputedStyle(node).whiteSpace),
    ).toBe("nowrap");
    await label.hover();
    await expect(page.getByRole("tooltip")).toHaveText(name);
    await label.click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(select.locator(".admin-selector-value")).toHaveText(name);
    await select.getByRole("button").click();
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await page.goto("/admin/templates");
    await page
      .getByRole("button", { name: "Filter by category", exact: true })
      .click();
    const filterLabel = page
      .getByRole("option", { name, exact: true })
      .locator(".shared-overflow-text");
    await expect(filterLabel).toHaveAttribute("data-overflow", "true");
    await filterLabel.hover();
    await expect(page.getByRole("tooltip")).toHaveText(name);
    await filterLabel.click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
  } finally {
    await adminApi.delete(`/api/admin/categories/${category.id}`);
  }
});
