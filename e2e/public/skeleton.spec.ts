import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 390]) {
  test(`template skeleton dimensions and counts stay stable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/public/templates?*", async (route) => {
      await held;
      await route.continue();
    });
    try {
      await page.goto("/");
      const skeleton = page.getByRole("status", {
        name: "Loading templates",
        exact: true,
      });
      await expect(skeleton).toBeVisible();
      const columns = await skeleton.evaluate((node) =>
        Number(
          getComputedStyle(node).getPropertyValue("--showcase-column-count"),
        ),
      );
      const cards = skeleton.locator(".showcase-skeleton-card");
      await expect(cards).toHaveCount(columns * 2 + 2);
      const dimensions = await cards.first().evaluate((node) => {
        const bounds = node.getBoundingClientRect();
        const block = node
          .querySelector(".ui-skeleton-block")!
          .getBoundingClientRect();
        const style = getComputedStyle(node);
        return {
          height: bounds.height,
          expectedHeight: parseFloat(
            style.getPropertyValue("--showcase-cover-height"),
          ),
          width: bounds.width,
          blockWidth: block.width,
          blockHeight: block.height,
        };
      });
      expect(dimensions.height).toBeCloseTo(dimensions.expectedHeight);
      expect(dimensions.blockHeight).toBeCloseTo(dimensions.height);
      expect(dimensions.blockWidth).toBeCloseTo(dimensions.width);
      await expect(cards.first().locator(".app-image")).toHaveCount(0);
      await expect(cards.first().locator(".ui-skeleton-gradient")).toHaveCount(
        1,
      );
      const gradient = cards.first().locator(".ui-skeleton-gradient");
      await expect
        .poll(() =>
          gradient.evaluate(
            (node) => getComputedStyle(node, "::after").animationName,
          ),
        )
        .toBe("none");
      await page.emulateMedia({ reducedMotion: "no-preference" });
      const animation = await gradient.evaluate((node) => ({
        duration: getComputedStyle(node, "::after").animationDuration,
        delay: getComputedStyle(node, "::before").animationDelay,
      }));
      expect(animation).toEqual({ duration: "3s", delay: "1.5s" });
    } finally {
      release();
    }
    await expect(page.locator(".showcase-card").first()).toBeVisible();
  });
}

test("template detail preserves its tag, copy, and QR skeleton dimensions", async ({
  page,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/public/templates/36", async (route) => {
    await held;
    await route.continue();
  });
  try {
    await page.goto("/template/36");
    const skeleton = page.getByRole("status", {
      name: "Loading template details",
      exact: true,
    });
    await expect(skeleton).toBeVisible();
    const tags = skeleton.locator(".showcase-skeleton-tags .ui-skeleton-block");
    await expect(tags).toHaveCount(3);
    await expect(tags.first()).toHaveCSS("height", "24px");
    const copy = skeleton.locator(".showcase-skeleton-copy .ui-skeleton-block");
    await expect(copy).toHaveCount(2);
    await expect(copy.first()).toHaveCSS("height", "16px");
    await expect(
      skeleton.locator(".showcase-skeleton-app .ui-skeleton-block"),
    ).toHaveCSS("height", "96px");
    await expect(skeleton).toHaveCSS("min-height", "240px");
    const widths = await skeleton.evaluate((node) => {
      const tags = node.querySelector(".showcase-skeleton-tags")!;
      return [...tags.children].map(
        (tag) =>
          tag.getBoundingClientRect().width /
          tags.getBoundingClientRect().width,
      );
    });
    for (const [index, ratio] of widths.entries()) {
      expect(ratio).toBeCloseTo(index === 2 ? 0.18 : 0.24, 2);
    }
  } finally {
    release();
  }
  await expect(
    page.getByRole("dialog").getByText("Use VN app to scan"),
  ).toBeVisible();
});

test("collection directory keeps three full-height skeleton cards", async ({
  page,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/public/collections", async (route) => {
    await held;
    await route.continue();
  });
  try {
    await page.goto("/collections");
    const cards = page
      .getByRole("status", { name: "Loading collections", exact: true })
      .locator(".collection-placeholder");
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toHaveCSS("min-height", "240px");
    const block = cards.first().locator(".ui-skeleton-block");
    expect((await block.boundingBox())!.height).toBeGreaterThanOrEqual(240);
  } finally {
    release();
  }
});

test("admin table skeleton keeps its existing rows and bar dimensions", async ({
  adminPage: page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { value: undefined });
  });
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/api\/admin\/collections(?:\?|$)/, async (route) => {
    await held;
    await route.continue();
  });
  try {
    await page.reload();
    const table = page.locator(".admin-table-skeleton");
    await expect(table).toBeVisible();
    await expect(table.locator("tbody tr")).toHaveCount(6);
    await expect(table.locator(".admin-table-skeleton-bar").first()).toHaveCSS(
      "height",
      "16px",
    );
    await expect(
      table.locator(".admin-table-skeleton-bar .ui-skeleton-block").first(),
    ).toHaveCSS("height", "16px");
  } finally {
    release();
  }
});
