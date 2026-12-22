import { test, expect } from "@playwright/test";

const items = [false, true, false, true, true].map((featured, index) => ({
  id: index + 1,
  uuid: `collection-${index + 1}`,
  name: `Collection ${index + 1}`,
  description: "",
  cover_url: "",
  banner_url: "",
  featured,
  template_count: 1,
}));

test("homepage and directory collection cards use banner artwork", async ({
  page,
}) => {
  const bannerUrl = "/files/banner.png?artwork=banner";
  const coverUrl = "/files/cover.png?artwork=cover";
  await page.route("**/api/public/collections", (route) =>
    route.fulfill({
      json: {
        items: [{ ...items[0], banner_url: bannerUrl, cover_url: coverUrl }],
      },
    }),
  );
  const collectionRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).searchParams.has("artwork"))
      collectionRequests.push(request.url());
  });
  const image = page.locator(".collection-card .app-image");
  await page.goto("/collections");
  await expect(image).toHaveAttribute("data-state", "loaded");
  expect(collectionRequests.some((url) => url.endsWith(bannerUrl))).toBe(true);
  expect(collectionRequests.some((url) => url.endsWith(coverUrl))).toBe(false);

  collectionRequests.length = 0;
  await page.goto("/");
  await expect(image).toHaveAttribute("data-state", "loaded");
  expect(collectionRequests.some((url) => url.endsWith(bannerUrl))).toBe(true);
  expect(collectionRequests.some((url) => url.endsWith(coverUrl))).toBe(false);
});

test("homepage search stays available after a query with no matches", async ({
  page,
}) => {
  let releaseTemplates!: () => void;
  const waitForRelease = new Promise<void>((resolve) => {
    releaseTemplates = resolve;
  });
  await page.route("**/api/public/templates?*", async (route) => {
    await waitForRelease;
    await route.continue();
  });
  await page.goto("/");
  const search = page.getByRole("searchbox");
  try {
    await expect(
      page.getByRole("status", { name: "Loading templates" }),
    ).toBeVisible();
    await expect(search).toHaveCount(0);
  } finally {
    releaseTemplates();
  }
  await expect(search).toBeVisible();
  await search.fill("no-matching-template-98765");
  await search.press("Enter");
  await expect(page.getByText("No Matching Templates")).toBeVisible();
  await expect(page.getByText("Showing 0 of 0 templates")).toHaveCount(0);
  await expect(search).toBeVisible();
  await expect(search).toHaveValue("no-matching-template-98765");
  const title = page.getByRole("heading", {
    name: "Make a Video with VN Templates",
    exact: true,
  });
  await expect(title).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Browse Templates" }),
  ).toHaveCount(0);

  await search.fill("Journey 01");
  await search.press("Enter");
  await expect(page.getByText("Showing 1 of 1 template")).toBeVisible();
  await expect(title).toBeVisible();
});

for (const width of [1440, 390]) {
  test(`homepage categories filter in place and retain Collections at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 760 });
    await page.route("**/api/public/collections", (route) =>
      route.fulfill({ json: { items } }),
    );
    await page.route("**/api/public/templates?*", (route) =>
      new URL(route.request().url()).searchParams.get("category_id") === "2"
        ? route.fulfill({
            json: { items: [], page: 1, page_size: 24, total: 0 },
          })
        : route.continue(),
    );
    await page.goto("/");
    const viewport = page.locator(".showcase-scroll");
    const collections = page.getByRole("region", { name: "Collections" });
    const tabs = page.getByRole("tablist", { name: "Template categories" });
    const travel = tabs.getByRole("tab", { name: "Travel" });
    const lifestyle = tabs.getByRole("tab", { name: "Lifestyle" });
    await expect(page.locator(".showcase-card").first()).toBeVisible();
    await expect(collections).toBeVisible();
    await viewport.evaluate((element) => {
      element.scrollTop = 100;
    });
    const scrollTop = () => viewport.evaluate((element) => element.scrollTop);
    await expect.poll(scrollTop).toBe(100);
    await expect(travel).toBeInViewport({ ratio: 1 });
    const collectionTop = (await collections.boundingBox())!.y;

    await travel.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(travel).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".showcase-grid")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await expect(collections).toBeVisible();
    await expect.poll(scrollTop).toBe(100);
    expect((await collections.boundingBox())!.y).toBeCloseTo(collectionTop);
    await lifestyle.click();
    await expect(lifestyle).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByText("No Matching Templates", { exact: true }),
    ).toBeVisible();
    await expect(collections).toBeVisible();
    await expect.poll(scrollTop).toBe(100);
    await tabs.getByRole("tab", { name: "All", exact: true }).click();
    await expect(page.locator(".showcase-grid")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await expect(page).toHaveURL(/\/$/);
    await expect(collections).toBeVisible();
  });
}

for (const width of [1440, 390]) {
  for (const scenario of ["mixed", "ordinary", "featured", "single", "empty"]) {
    test(`home Collections ${scenario} at ${width}px`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: 1000 });
      const collections =
        scenario === "empty"
          ? []
          : scenario === "single"
            ? items.slice(0, 1)
            : items.map((item) => ({
                ...item,
                featured:
                  scenario === "ordinary"
                    ? false
                    : scenario === "featured"
                      ? true
                      : item.featured,
              }));
      await page.route(/\/api\/public\/collections(?:\?.*)?$/, (route) =>
        route.fulfill({ json: { items: collections } }),
      );
      await page.goto("/");
      await expect(
        page.getByRole("heading", {
          name: "Make a Video with VN Templates",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "Preview a template, scan its QR code in the VN app, and add your own photos and videos.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Browse Templates", exact: true }),
      ).toBeVisible();
      if (scenario === "mixed") {
        const browse = await page
          .locator(".showcase-browse-title")
          .boundingBox();
        const categories = await page
          .getByRole("navigation", { name: "Template categories" })
          .boundingBox();
        expect(browse!.y + browse!.height).toBeLessThanOrEqual(categories!.y);
        await page.screenshot({
          path: testInfo.outputPath("homepage-headings.png"),
        });
      }
      const section = page.getByRole("region", {
        name: "Collections",
        exact: true,
      });
      if (scenario === "empty") {
        await expect(page.locator(".showcase-card").first()).toBeVisible();
        await expect(section).toHaveCount(0);
        await page.goto("/collections");
        await expect(
          page.getByText("No templates available yet"),
        ).toBeVisible();
        await expect(page.getByRole("separator")).toHaveCount(0);
        return;
      }
      await expect(
        section.getByRole("heading", { name: "Collections", exact: true }),
      ).toBeVisible();
      const cards = section.locator(".collection-card");
      await expect(cards).toHaveCount(
        scenario === "single" || width < 700 ? 1 : 3,
      );
      const expected =
        scenario === "mixed"
          ? [2, 4, 5]
          : scenario === "single"
            ? [1]
            : [1, 2, 3];
      expect(
        await cards.evaluateAll((links) =>
          links.map((link) => link.getAttribute("href")),
        ),
      ).toEqual(
        expected
          .slice(0, width < 700 ? 1 : 3)
          .map((id) => `/collection/${encodeURIComponent(items[id - 1].name)}`),
      );
      await expect(section.locator(".collection-featured-badge")).toHaveCount(
        scenario === "ordinary" || scenario === "single"
          ? 0
          : width < 700
            ? 1
            : 3,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const viewAll = section.getByRole("link", {
        name: "View All",
        exact: true,
      });
      await expect(viewAll).toBeVisible();
      await expect(viewAll).toHaveAttribute("href", "/collections");
      if (scenario === "mixed") {
        const badge = section.locator(".collection-featured-badge").first();
        await expect(badge).toHaveText("HOT");
        await expect(badge.locator("svg")).toBeVisible();
        const { color, borderTopColor } = await viewAll.evaluate((link) => {
          const style = getComputedStyle(link);
          return { color: style.color, borderTopColor: style.borderTopColor };
        });
        await viewAll.hover();
        await expect(viewAll).toHaveCSS(
          "background-color",
          "rgb(244, 244, 245)",
        );
        await expect(viewAll).toHaveCSS("border-top-color", borderTopColor);
        await expect(viewAll).toHaveCSS("color", color);
        await viewAll.focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/collections$/);
        await expect(page.locator("main .collection-card")).toHaveCount(
          items.length,
        );
        await page.goBack();
        await expect(viewAll).toBeVisible();
        await viewAll.click();
        await expect(page).toHaveURL(/\/collections$/);
        await page.reload();
        await expect(page.locator("main .collection-card")).toHaveCount(
          items.length,
        );
        await page.goBack();
        await expect(viewAll).toBeVisible();
      }
      await cards.first().click();
      await expect(page).toHaveURL(
        (url) =>
          url.pathname ===
          `/collection/${encodeURIComponent(items[expected[0] - 1].name)}`,
      );
    });
  }
}

test("ordinary collections fill the remaining recommendation slots", async ({
  page,
}) => {
  await page.route(/\/api\/public\/collections(?:\?.*)?$/, (route) =>
    route.fulfill({ json: { items: items.slice(0, 4) } }),
  );
  await page.goto("/");
  const section = page.getByRole("region", {
    name: "Collections",
    exact: true,
  });
  await expect(section.locator(".collection-card")).toHaveCount(3);
  expect(
    await section.locator(".collection-card h2").allTextContents(),
  ).toEqual(["Collection 2", "Collection 4", "Collection 1"]);
  await expect(section.locator(".collection-featured-badge")).toHaveCount(2);
});

for (const width of [1440, 390]) {
  test(`collection edge controls browse all items at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.route(/\/api\/public\/collections(?:\?.*)?$/, (route) =>
      route.fulfill({
        json: { items: items.map((item) => ({ ...item, featured: false })) },
      }),
    );
    await page.goto("/");
    const section = page.getByRole("region", {
      name: "Collections",
      exact: true,
    });
    const cards = section.locator(".collection-card");
    const previous = section.getByRole("button", {
      name: width < 700 ? "Previous collection" : "Previous collections",
      exact: true,
    });
    const next = section.getByRole("button", {
      name: width < 700 ? "Next collection" : "Next collections",
      exact: true,
    });
    await expect(cards).toHaveCount(width < 700 ? 1 : 3);
    await expect(previous).toHaveCount(0);
    await expect(next).toHaveCSS("opacity", "0");
    await cards.last().locator(".collection-cover").hover();
    await expect(next).toHaveCSS("opacity", "1");
    await page.screenshot({ path: testInfo.outputPath("edge-next.png") });
    await next.click();
    await expect(cards.first().locator("h2")).toHaveText("Collection 2");
    await expect(previous).toHaveCount(1);
    await expect(next).toHaveCount(1);
    await cards.first().locator(".collection-cover").hover();
    await expect(previous).toHaveCSS("opacity", "1");
    await previous.click();
    await expect(cards.first().locator("h2")).toHaveText("Collection 1");
    await expect(previous).toHaveCount(0);
    await cards.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(cards.first().locator("h2")).toHaveText("Collection 2");
    await cards.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(cards.first().locator("h2")).toHaveText("Collection 3");
    if (width >= 700) await expect(next).toHaveCount(0);
    await page.setViewportSize({
      width: width < 700 ? 1440 : 390,
      height: 1000,
    });
    await expect(cards).toHaveCount(width < 700 ? 3 : 1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("touch swipes change collections without opening a card or wrapping", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(/\/api\/public\/collections(?:\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        items: items.slice(0, 2).map((item) => ({ ...item, featured: false })),
      },
    }),
  );
  await page.goto("/");
  const grid = page.locator(".collection-carousel-stage .collection-grid");
  await expect(grid.locator(".collection-card")).toHaveCount(1);
  const first = grid.locator(".collection-card h2");
  await expect(first).toHaveText("Collection 1");
  await grid.dispatchEvent("touchstart", {
    touches: [{ identifier: 1, clientX: 300, clientY: 200 }],
  });
  await grid.dispatchEvent("touchend", {
    changedTouches: [{ identifier: 1, clientX: 40, clientY: 210 }],
  });
  await expect(first).toHaveText("Collection 2");
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("button", {
      name: "Next collection",
      exact: true,
    }),
  ).toHaveCount(0);
  await grid.dispatchEvent("touchstart", {
    touches: [{ identifier: 2, clientX: 40, clientY: 200 }],
  });
  await grid.dispatchEvent("touchend", {
    changedTouches: [{ identifier: 2, clientX: 300, clientY: 210 }],
  });
  await expect(first).toHaveText("Collection 1");
});

for (const width of [1440, 390]) {
  test(`collection transitions animate smoothly in both directions at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.route(/\/api\/public\/collections(?:\?.*)?$/, (route) =>
      route.fulfill({
        json: { items: items.map((item) => ({ ...item, featured: false })) },
      }),
    );
    await page.goto("/");
    const stage = page.locator(".collection-carousel-stage");
    const current = stage.locator("[data-current]");
    await current.locator(".collection-cover").last().hover();
    await page
      .getByRole("button", {
        name: width < 700 ? "Next collection" : "Next collections",
        exact: true,
      })
      .click();
    await expect(stage).toHaveAttribute("data-animating", "true");
    const positions = await stage.evaluate((element) => {
      for (const animation of element.getAnimations({ subtree: true })) {
        if (
          animation.effect instanceof KeyframeEffect &&
          animation.effect.target instanceof HTMLElement &&
          animation.effect.target.matches("[data-current], [data-outgoing]")
        ) {
          animation.pause();
          animation.currentTime = 150;
        }
      }
      return ["[data-current]", "[data-outgoing]"].map(
        (selector) =>
          new DOMMatrix(
            getComputedStyle(element.querySelector(selector)!).transform,
          ).m41,
      );
    });
    const stride = await current.evaluate(
      (element) =>
        element
          .querySelector(".collection-carousel-slide")!
          .getBoundingClientRect().width +
        parseFloat(getComputedStyle(element).columnGap),
    );
    const keyframeOffset = await current.evaluate((element) => {
      const effect = element.getAnimations()[0].effect as KeyframeEffect;
      return new DOMMatrix(String(effect.getKeyframes()[0].transform)).m41;
    });
    expect(keyframeOffset).toBeCloseTo(stride, 1);
    expect(positions[0]).toBeGreaterThan(0);
    expect(positions[1]).toBeLessThan(0);
    await expect(stage.locator("[data-outgoing]")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await page.screenshot({
      path: testInfo.outputPath("transition-midpoint.png"),
    });
    await stage.evaluate((element) =>
      element
        .getAnimations({ subtree: true })
        .forEach((animation) => animation.play()),
    );
    await expect(stage).not.toHaveAttribute("data-animating", "true");
    await expect(stage.locator("[data-outgoing]")).toHaveCount(0);
    await current.locator(".collection-card").first().focus();
    await page.keyboard.press("ArrowLeft");
    await expect(stage).toHaveAttribute("data-animating", "true");
    expect(
      await current.evaluate((element) => {
        const animation = element.getAnimations()[0];
        animation.pause();
        animation.currentTime = 150;
        return new DOMMatrix(getComputedStyle(element).transform).m41;
      }),
    ).toBeLessThan(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(stage).not.toHaveAttribute("data-animating", "true");
    await expect(current.locator(".collection-card h2").first()).toHaveText(
      "Collection 1",
    );
  });
}
