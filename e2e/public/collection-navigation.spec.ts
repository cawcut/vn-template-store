import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";

test("Showcase searches stay out of URLs and retain their page scope", async ({
  page,
  data,
}) => {
  await page.goto("/");
  const search = page.getByRole("searchbox");
  await search.fill("no-match-98765");
  await search.press("Enter");
  await expect(page.getByText("No Matching Templates")).toBeVisible();
  await expect(page).toHaveURL(
    (url) => url.pathname === "/" && !url.searchParams.has("q"),
  );
  await page
    .getByRole("button", { name: "Clear Search", exact: true })
    .click();
  await expect(search).toHaveValue("");
  await expect(page.locator(".showcase-card").first()).toBeVisible();
  await search.fill("Journey 01");
  await search.press("Enter");
  await expect(page.locator(".showcase-title")).toHaveText(["Journey 01"]);
  await page.locator(".showcase-card a").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL((url) => !url.searchParams.has("q"));
  await page.getByRole("button", { name: "Close template details" }).click();
  await expect(search).toHaveValue("Journey 01");
  await expect(page.locator(".showcase-title")).toHaveText(["Journey 01"]);

  await page.goto("/collections");
  await search.fill(data.daily.name);
  await search.press("Enter");
  await expect(page.locator(".collection-card")).toHaveCount(1);
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/collections" && !url.searchParams.has("q"),
  );
  await search.fill("does-not-exist");
  await search.press("Enter");
  await expect(page.getByText("No Matching Collections")).toBeVisible();
  await page.getByRole("button", { name: "Clear Search", exact: true }).click();
  await expect(search).toHaveValue("");
  await expect(
    page.locator(".collection-card").filter({ hasText: data.travel.name }),
  ).toBeVisible();
});

test("categories remain available when returning home without IndexedDB", async ({
  page,
  data,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { value: undefined });
  });
  await page.goto("/");
  await expect(page.getByRole("tablist")).toBeVisible();
  await page
    .locator(".collection-card")
    .filter({ hasText: data.travel.name })
    .click();
  await expect(page.locator(".showcase-card").first()).toBeVisible();
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/public/categories", async (route) => {
    await held;
    await route.continue();
  });
  try {
    await page
      .getByLabel("Breadcrumb", { exact: true })
      .getByRole("link", { name: "Templates", exact: true })
      .click();
    await expect(page.getByRole("tablist")).toBeVisible();
    await expect(
      page.locator(".collection-card").filter({ hasText: data.travel.name }),
    ).toBeVisible();
  } finally {
    release();
  }
});

test("Showcase displays cached categories and collections while refreshing them", async ({
  page,
  data,
}) => {
  await page.goto("/");
  await expect(page.getByRole("tablist")).toBeVisible();
  await expect(
    page.locator(".collection-card").filter({ hasText: data.travel.name }),
  ).toBeVisible();
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  for (const path of ["categories", "collections"]) {
    await page.route(`**/api/public/${path}`, async (route) => {
      await held;
      await route.continue();
    });
  }
  try {
    await page.reload();
    await expect(page.getByRole("tablist")).toBeVisible();
    await expect(
      page.locator(".collection-card").filter({ hasText: data.travel.name }),
    ).toBeVisible();
    await page.getByRole("link", { name: "View All", exact: true }).click();
    await expect(
      page.locator(".collection-card").filter({ hasText: data.travel.name }),
    ).toBeVisible();
    await expect(
      page.getByRole("status", { name: "Loading collections", exact: true }),
    ).toHaveCount(0);
  } finally {
    release();
  }
});

test("Showcase shares the cached store name across pages", async ({
  page,
  data,
}) => {
  const storeName = "Test Template Store";
  let requests = 0;
  let storeUnavailable = false;
  await page.route("**/api/public/store", (route) => {
    requests++;
    return storeUnavailable
      ? route.fulfill({ status: 503 })
      : route.fulfill({ json: { store_name: storeName, site_language: "en" } });
  });
  await page.goto("/");
  await expect(page).toHaveTitle(storeName);
  const initialRequests = requests;
  await page.getByRole("link", { name: "View All", exact: true }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await page
    .locator(".collection-card")
    .filter({ hasText: data.travel.name })
    .click();
  await expect(page).toHaveURL(/\/collection\//);
  await page.locator(".showcase-card a").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.locator("header").getByText(storeName, { exact: true }),
  ).toBeVisible();
  expect(requests).toBe(initialRequests);

  storeUnavailable = true;
  await page.reload();
  await expect(
    page.locator("header").getByText(storeName, { exact: true }),
  ).toBeVisible();
  await expect.poll(() => requests).toBeGreaterThan(initialRequests);
  await expect(page).toHaveTitle(new RegExp(` - ${storeName}$`));
});

test("opening a collection keeps homepage templates out of its loading state", async ({
  page,
  data,
}) => {
  const isCollectionList = (url: URL) =>
    url.pathname === "/api/public/templates" &&
    url.searchParams.get("collection_id") === String(data.travel.id);
  let releaseCollection!: () => void;
  const heldCollection = new Promise<void>((resolve) => {
    releaseCollection = resolve;
  });
  await page.route(isCollectionList, async (route) => {
    await heldCollection;
    await route.continue();
  });

  await page.goto("/");
  const cards = page.locator(".showcase-card");
  await expect(cards.first()).toBeVisible();
  const link = page
    .locator(".collection-card")
    .filter({ hasText: data.travel.name });
  try {
    const request = page.waitForRequest((req) =>
      isCollectionList(new URL(req.url())),
    );
    await link.click();
    await request;
    await expect(
      page.getByRole("status", { name: "Loading templates" }),
    ).toBeVisible();
    await expect(cards).toHaveCount(0);
  } finally {
    releaseCollection();
  }
  await expect(cards.first()).toContainText("Journey 30");
  await expect(cards.filter({ hasText: "Journey 36" })).toHaveCount(0);
});

test("collection entry loads templates while its metadata request is pending", async ({
  page,
  data,
}) => {
  await page.goto("/collections");
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/public/collections/by-name?*", async (route) => {
    await held;
    await route.continue();
  });
  const templates = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === "/api/public/templates" &&
      url.searchParams.get("collection_id") === String(data.travel.id)
    );
  });
  try {
    await page
      .locator(".collection-card")
      .filter({ hasText: data.travel.name })
      .click();
    await expect(page).toHaveURL(/\/collection\/[^/?]+$/);
    expect((await templates).ok()).toBeTruthy();
    await expect(page.locator(".showcase-card").first()).toBeVisible();
    await expect(
      page.getByRole("status", { name: "Loading collection", exact: true }),
    ).toHaveCount(0);
  } finally {
    release();
  }
});

test("name-only collection entry uses one row of template skeletons", async ({
  page,
  data,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/public/collections/by-name?*", async (route) => {
    await held;
    await route.continue();
  });
  try {
    await page.goto(
      `/collection/${encodeURIComponent(data.travel.name)}`,
    );
    await expect(
      page.getByRole("status", { name: "Loading templates", exact: true }),
    ).toBeVisible();
    const skeleton = page.locator(".showcase-skeleton");
    const columns = await skeleton.evaluate((node) =>
      Number(
        getComputedStyle(node).getPropertyValue("--showcase-column-count"),
      ),
    );
    await expect(skeleton.locator(".showcase-skeleton-card")).toHaveCount(
      columns,
    );
    await expect(page.locator(".collection-placeholder")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.locator(".showcase-card").first()).toBeVisible();
});

test("collection presentation and navigation follow the template hierarchy", async ({
  page,
  data,
}) => {
  await page.goto(`/collection/${data.daily.id}`);
  const breadcrumb = page.getByLabel("Breadcrumb", { exact: true });
  await expect(
    breadcrumb.getByRole("link", { name: "Templates", exact: true }),
  ).toHaveAttribute("href", "/");
  await expect(breadcrumb.locator("[aria-current=page]")).toHaveText(
    data.daily.name,
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    data.daily.name,
  );
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await expect(
    page.locator(".collection-detail-hero .collection-featured-badge"),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Collection Templates", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "More Templates", exact: true }),
  ).toHaveAttribute("href", "/");
  await expect(page.locator(".showcase-card a").first()).toHaveAttribute(
    "href",
    /^\/detail\/[^/]+\/\d+$/,
  );
  await breadcrumb
    .getByRole("link", { name: "Templates", exact: true })
    .click();
  await page.getByRole("link", { name: "View All", exact: true }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await page.getByRole("link").filter({ hasText: data.daily.name }).click();
  await expect(page).toHaveURL(/\/collection\/[^/?]+$/);
  await page.getByRole("link", { name: "More Templates", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("tablist")).toBeVisible();
});

test("named collection shows its URL title during errors and survives template refresh", async ({
  page,
  data,
  adminApi,
}) => {
  const name = `Travel ${data.suffix} / 100% #1`;
  const changed = await adminApi.patch(
    `/api/admin/collections/${data.travel.id}`,
    {
      data: { name },
    },
  );
  expect(changed.ok()).toBeTruthy();

  const path = `/collection/${encodeURIComponent(name)}`;
  await page.route(
    "**/api/public/collections/by-name?*",
    (route) => route.fulfill({ status: 503, json: {} }),
    { times: 1 },
  );
  await page.goto(path);
  await expect(page.getByRole("alert")).toContainText("Couldn't Load");
  await expect(page.getByLabel("Breadcrumb")).toContainText(name);
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Try Again" }).click();
  await page.locator(".showcase-card a").first().click();
  await expect(page).toHaveURL(/\/detail\/[^/]+\/\d+$/);
  const templateTitle = await page
    .getByRole("dialog")
    .getByRole("heading")
    .first()
    .innerText();
  await page.reload();
  await expect(page.locator(".showcase-standalone h1")).toHaveText(templateTitle);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByLabel("Breadcrumb")
    .getByRole("link", { name, exact: true })
    .click();
  await expect(page).toHaveURL(/\/collection\/[^/?]+$/);
  await expect(page.locator(".showcase-card").first()).toBeVisible();
});

test("legacy collection and template links preserve context through redirects and refresh", async ({
  page,
  data,
  request,
}) => {
  await page.goto("/collections?q=Daily");
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/collections" && !url.searchParams.has("q"),
  );
  await expect(
    page.getByRole("searchbox", { name: "Search collections" }),
  ).toHaveValue("Daily");
  await page.goto(`/collections/${data.daily.id}?q=Journey&category_id=1`);
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.startsWith("/collection/") &&
      !url.searchParams.has("q"),
  );
  await expect(page.locator(".showcase-card")).toHaveCount(6);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: data.daily.name, exact: true }),
  ).toBeVisible();
  await page.locator(".showcase-card a").first().click();
  await expect(page).toHaveURL(/\/detail\/[^/]+\/\d+$/);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goForward();
  await expect(page.getByRole("dialog")).toBeVisible();
  const legacyPath = `/template/31?collection_id=${data.daily.id}&q=Journey`;
  const redirect = await request.get(apiURL + legacyPath, { maxRedirects: 0 });
  expect(redirect.status()).toBe(301);
  const target = new URL(redirect.headers().location, apiURL);
  expect(target.pathname).toBe("/detail/journey-31/31");
  expect(target.searchParams.get("collection_id")).toBe(String(data.daily.id));
  await page.goto(legacyPath);
  await expect(page).toHaveURL(/\/detail\/journey-31\/31$/);
  await expect(page.locator(".showcase-standalone h1")).toHaveText("Journey 31");
  await page
    .getByLabel("Breadcrumb")
    .getByRole("link", { name: data.daily.name, exact: true })
    .click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.startsWith("/collection/") &&
      !url.searchParams.has("q"),
  );
});

test("Fastify redirects legacy public entries and returns real missing statuses", async ({
  request,
  data,
}) => {
  expect(
    (
      await request.get(apiURL + "/collections", { maxRedirects: 0 })
    ).status(),
  ).toBe(200);
  for (const path of [
    "/templates/collections",
    `/templates/collection/${data.daily.id}`,
    "/templates/hot-key/journey",
    "/templates/detail/1",
    `/collections/${data.daily.id}`,
    "/template/1",
  ]) {
    const redirect = await request.get(apiURL + path, { maxRedirects: 0 });
    expect(redirect.status(), path).toBe(301);
    const response = await request.get(apiURL + path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/html");
  }
  for (const path of [
    "/unknown-collection-page",
    "/collection/missing",
    "/detail/missing/999999",
  ]) {
    expect((await request.get(apiURL + path)).status(), path).toBe(404);
  }
});
