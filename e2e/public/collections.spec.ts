import { readFile } from "node:fs/promises";
import { test, expect } from "../support/fixtures.js";

test("default route, featured cards and collection directory expose only available collections", async ({
  page,
  data,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { name: "Collections", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator(".collection-featured")
      .getByRole("link")
      .filter({ hasText: data.travel.name }),
  ).toBeVisible();
  await expect(page.getByText(data.hidden.name, { exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByText(data.empty.name, { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "View All", exact: true }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await expect(
    page.getByRole("heading", { name: "Collections", exact: true }),
  ).toHaveClass("showcase-sr-only");
  const featured = page.getByRole("region", {
    name: "Trending Collections",
    exact: true,
  });
  const unfeatured = page.getByRole("region", {
    name: "More Collections",
    exact: true,
  });
  await expect(
    featured.getByRole("link").filter({ hasText: data.travel.name }),
  ).toBeVisible();
  await expect(
    unfeatured.getByRole("link").filter({ hasText: data.daily.name }),
  ).toBeVisible();
  const hotBadge = featured
    .getByRole("link")
    .filter({ hasText: data.travel.name })
    .locator(".collection-featured-badge");
  await expect(hotBadge).toHaveText("HOT");
  await expect(hotBadge.locator("svg")).toBeVisible();
  await expect(unfeatured.locator(".collection-featured-badge")).toHaveCount(0);
  await expect(page.getByRole("separator")).toHaveCount(1);
  await expect(
    page.locator(".collection-directory-divider + section"),
  ).toHaveAttribute("aria-labelledby", "more-collections-heading");
  await expect(page.getByRole("main")).toHaveCSS("border-bottom-width", "0px");
  await expect(page.getByText(data.hidden.name, { exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByText(data.empty.name, { exact: true })).toHaveCount(0);
});

test("directory search and clear retain the collection browsing scope", async ({
  page,
  data,
}) => {
  await page.goto("/collections");
  const input = page.getByRole("searchbox", {
    name: "Search collections",
    exact: true,
  });
  await input.fill(data.daily.name);
  await input.press("Enter");
  await expect(page.getByText(data.daily.name, { exact: true })).toBeVisible();
  await expect(page.getByText(data.travel.name, { exact: true })).toHaveCount(
    0,
  );
  const featured = page.getByRole("heading", {
    name: "Trending Collections",
    exact: true,
  });
  const unfeatured = page.getByRole("heading", {
    name: "More Collections",
    exact: true,
  });
  await expect(featured).toHaveCount(0);
  await expect(unfeatured).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "All Collections", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("separator")).toHaveCount(0);
  await input.fill(data.travel.name);
  await input.press("Enter");
  await expect(featured).toBeVisible();
  await expect(unfeatured).toHaveCount(0);
  await expect(page.getByRole("separator")).toHaveCount(0);
  await input.fill("does-not-exist");
  await input.press("Enter");
  await expect(
    page.getByText("No Matching Collections", { exact: true }),
  ).toBeVisible();
  await expect(input).toBeVisible();
  await expect(input).toHaveValue("does-not-exist");
  await page.getByRole("button", { name: "Clear Search", exact: true }).click();
  await expect(page.getByText(data.travel.name, { exact: true })).toBeVisible();
  await expect(unfeatured).toBeVisible();
  await expect(page).toHaveURL(/\/collections$/);
});

test("collection header hides category tabs and scoped search can be cleared", async ({
  page,
  data,
}) => {
  await page.goto(`/collection/${data.travel.id}`);
  await expect(
    page.getByRole("heading", { name: data.travel.name, exact: true }),
  ).toBeVisible();
  await expect(page.locator(".collection-detail-hero img")).toBeVisible();
  await expect(
    page.locator('nav[aria-label="Browse"] a[href="/collections"]'),
  ).toHaveAttribute("aria-current", "page");
  const search = page.getByRole("searchbox", {
    name: `Search in ${data.travel.name}`,
    exact: true,
  });
  await search.fill("does-not-exist");
  await search.press("Enter");
  await expect(page.getByText("No Matching Templates")).toBeVisible();
  await expect(search).toBeVisible();
  await expect(search).toHaveValue("does-not-exist");
  await search.fill("Journey 01");
  await search.press("Enter");
  await expect(page.locator(".showcase-card .showcase-title")).toHaveText([
    "Journey 01",
  ]);
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`/collection/${data.travel.id}$`),
  );
  await expect(page.locator(".showcase-card").first()).toBeVisible();
});

test("template detail closes to its collection after direct entry and refresh", async ({
  page,
  data,
}) => {
  await page.goto("/");
  const selectedTab = page.getByRole("tab", { selected: true });
  const { backgroundColor, color } = await selectedTab.evaluate((tab) => {
    const style = getComputedStyle(tab);
    return { backgroundColor: style.backgroundColor, color: style.color };
  });
  await page.goto(`/template/1?collection_id=${data.travel.id}&q=Journey`);
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Journey 01", exact: true }),
  ).toBeVisible();
  const vnLink = dialog.getByRole("link", { name: "Use Template in VN" });
  await expect(vnLink).toHaveAccessibleDescription(
    /Open the VN app.*Scan the QR code.*Add your own photos and videos\./,
  );
  const appGuide = dialog.locator(".showcase-app-guide");
  const guideTitle = appGuide.getByText("Use VN app to scan");
  await guideTitle.scrollIntoViewIfNeeded();
  await expect(appGuide.getByRole("listitem")).toHaveText([
    "Open the VN app",
    "Scan the QR code",
    "Add your own photos and videos.",
  ]);
  await expect
    .poll(() =>
      guideTitle.evaluate((title) => {
        const bounds = title.getBoundingClientRect();
        const target = document.elementFromPoint(
          bounds.x + bounds.width / 2,
          bounds.y + bounds.height / 2,
        );
        return target?.closest("a")?.getAttribute("aria-label");
      }),
    )
    .toBe("Use Template in VN");
  const qr = vnLink.locator("canvas");
  const pngDataUrl = await qr.evaluate((canvas: HTMLCanvasElement) =>
    canvas.toDataURL("image/png"),
  );
  const saveQrCode = appGuide.getByRole("button", { name: "Save QR Code" });
  const guide = appGuide.getByRole("list");
  const captionSize = await guide.evaluate((list) =>
    getComputedStyle(list).getPropertyValue("--font-size-caption").trim(),
  );
  await expect(guide).toHaveCSS("font-size", captionSize);
  await expect(saveQrCode).toHaveCSS("background-color", backgroundColor);
  await expect(saveQrCode).toHaveCSS("color", color);
  const guideBounds = (await guide.boundingBox())!;
  const buttonBounds = (await saveQrCode.boundingBox())!;
  expect(buttonBounds.x).toBeCloseTo(guideBounds.x);
  expect(buttonBounds.y).toBeGreaterThanOrEqual(
    guideBounds.y + guideBounds.height,
  );
  const downloadPromise = page.waitForEvent("download");
  await saveQrCode.focus();
  await page.keyboard.press("Enter");
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("vn-template-1-qr.png");
  const png = await readFile(await download.path());
  expect(png.toString("ascii", 12, 16)).toBe("IHDR");
  expect(png.readUInt32BE(16)).toBeGreaterThanOrEqual(512);
  expect(png.readUInt32BE(20)).toBe(png.readUInt32BE(16));
  expect(png.toString("base64")).toBe(pngDataUrl.split(",")[1]);
  await expect(dialog).toBeVisible();
  await page.reload();
  await expect(
    dialog.getByRole("heading", { name: "Journey 01", exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Close template details", exact: true })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/collection/${data.travel.id}\\?`),
  );
  await expect(
    page.getByRole("heading", { name: data.travel.name, exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveValue("Journey");
});

test("numbered pagination and preview retain focus, page and collection context", async ({
  page,
  data,
}) => {
  await page.goto(`/collection/${data.travel.id}`);
  await expect(page.locator(".showcase-card")).toHaveCount(24);
  await page.getByRole("link", { name: "Page 2", exact: true }).click();
  await expect(page.locator(".showcase-card")).toHaveCount(6);
  const card = page.locator(".showcase-card a").last();
  await card.scrollIntoViewIfNeeded();
  const href = await card.getAttribute("href");
  const before = await page
    .locator(".showcase-scroll")
    .evaluate((element) => element.scrollTop);
  await card.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/\/template\/[^/]+\/\d+$/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/collection\/[^/]+\/page\/2$/);
  await expect(page.locator(".showcase-card")).toHaveCount(6);
  await expect(page.locator(`.showcase-card a[href="${href}"]`)).toBeFocused();
  await expect
    .poll(async () =>
      Math.abs(
        (await page
          .locator(".showcase-scroll")
          .evaluate((element) => element.scrollTop)) - before,
      ),
    )
    .toBeLessThan(10);
  await page.goForward();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("directory breadcrumb returns to templates and history restores the collection query", async ({
  page,
  data,
}) => {
  await page.goto("/collections");
  const search = page.getByRole("searchbox");
  await expect(
    page.getByRole("heading", { name: "Trending Collections", exact: true }),
  ).toBeVisible();
  await expect(search).toHaveAttribute("aria-label", "Search collections");
  await search.fill(data.daily.name);
  await search.press("Enter");
  await expect(page).toHaveURL(
    (url) => url.pathname === "/collections",
  );
  await expect(page.getByText(data.daily.name, { exact: true })).toBeVisible();
  const breadcrumb = page.getByLabel("Breadcrumb", { exact: true });
  await expect(breadcrumb.locator("[aria-current=page]")).toHaveText(
    "Collections",
  );
  await breadcrumb
    .getByRole("link", { name: "Templates", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/$/);
  await page.goBack();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/collections" && !url.searchParams.has("q"),
  );
  await expect(search).toHaveValue(data.daily.name);
  await expect(page.getByText(data.travel.name, { exact: true })).toHaveCount(
    0,
  );
});

test("hidden and deleted collections are not exposed publicly", async ({
  page,
  data,
  adminApi,
}) => {
  await adminApi.delete(`/api/admin/collections/${data.travel.id}`);
  for (const { id } of [data.hidden, data.travel]) {
    const detail = page.waitForResponse(`**/api/public/collections/${id}`);
    await page.goto(`/collection/${id}`);
    expect((await detail).status()).toBe(404);
    await expect(page.getByRole("alert")).toContainText("Couldn't Load");
  }
});

test("an empty public collection retains its header and shows the template empty state", async ({
  page,
  data,
}) => {
  await page.goto(
    `/collection/${encodeURIComponent(data.empty.name)}`,
  );
  await expect(
    page.getByRole("heading", { name: data.empty.name }),
  ).toBeVisible();
  await expect(
    page.getByText("No templates available yet", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("This collection doesn’t have any templates yet."),
  ).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page
    .locator(".showcase-empty")
    .getByRole("link", { name: "More Templates" })
    .click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(".showcase-card").first()).toBeVisible();
});

test("homepage does not request or display independent banners", async ({
  page,
}) => {
  const bannerRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/public/banners")
      bannerRequests.push(request.url());
  });
  await page.goto("/");
  await expect(page.locator(".showcase-card").first()).toBeVisible();
  await expect(page.locator(".home-banner")).toHaveCount(0);
  expect(bannerRequests).toEqual([]);
});

test("desktop hover previews one template and opening detail stops the hover preview", async ({
  page,
  data,
}) => {
  await page.goto(`/collection/${data.daily.id}`);
  const cards = page.locator(".showcase-card");
  await cards.first().hover();
  await expect(cards.first().locator("video")).toHaveCount(1);
  expect(
    await cards
      .first()
      .locator("video")
      .evaluate((video: HTMLVideoElement) => video.muted),
  ).toBe(true);
  await cards.nth(1).hover();
  await expect(cards.first().locator("video")).toHaveCount(0);
  await expect(cards.nth(1).locator("video")).toHaveCount(1);
  await cards.nth(1).getByRole("link").click();
  await expect(page.getByRole("dialog").locator("video")).toBeVisible();
  await expect(page.locator(".showcase-card video")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("hot key search stays available after a query with no matches", async ({
  page,
}) => {
  await page.goto("/hot-key/journey");
  const search = page.getByRole("searchbox");
  await search.fill("does-not-exist");
  await search.press("Enter");
  await expect(page.getByText("No Matching Templates")).toBeVisible();
  await expect(search).toBeVisible();
  await expect(search).toHaveValue("does-not-exist");
  await search.fill("Journey 01");
  await search.press("Enter");
  await expect(page.locator(".showcase-card .showcase-title")).toHaveText([
    "Journey 01",
  ]);
});

test("an empty hot key page links to all templates", async ({ page }) => {
  await page.goto("/hot-key/no-matching-tag-98765");
  await expect(
    page.getByText("No templates available yet", { exact: true }),
  ).toBeVisible();
  await page
    .locator(".showcase-empty")
    .getByRole("link", { name: "More Templates" })
    .click();
  await expect(page).toHaveURL(/\/$/);
});

test("collection directory hides search when there are no collections", async ({
  page,
}) => {
  await page.route("**/api/public/collections", (route) =>
    route.fulfill({ json: { items: [] } }),
  );
  await page.goto("/collections");
  await expect(page.getByText("No templates available yet")).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "More Templates" })).toHaveCount(
    0,
  );
});

test("collection directory timeout replaces the skeleton and retry retains search", async ({
  page,
  data,
}) => {
  let requests = 0;
  await page.route("**/api/public/collections", async (route) => {
    if (++requests === 1) return; // Keep the first request pending until the client times out.
    await route.continue();
  });
  await page.goto(
    `/collections?${new URLSearchParams({ q: data.daily.name })}`,
  );
  const loading = page.getByRole("status", { name: "Loading collections" });
  const input = page.getByRole("searchbox", { name: "Search collections" });
  await expect(loading).toBeVisible();
  await expect(input).toHaveCount(0);
  const retry = page.getByRole("button", { name: "Try Again", exact: true });
  await expect(retry).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/^Couldn't load$/i)).toBeVisible();
  await expect(loading).toHaveCount(0);
  await expect(input).toHaveCount(0);
  expect(requests).toBe(1);

  const filteredUrl = page.url();
  await retry.click();
  await expect(page.getByText(data.daily.name, { exact: true })).toBeVisible();
  await expect(page.getByText(data.travel.name, { exact: true })).toHaveCount(
    0,
  );
  await expect(retry).toHaveCount(0);
  await expect(input).toHaveValue(data.daily.name);
  await expect(page).toHaveURL(filteredUrl);
  expect(requests).toBe(2);
});

for (const stage of ["collection", "templates"]) {
  test(`collection detail retries a timed-out ${stage} request in place`, async ({
    page,
    data,
  }) => {
    let requests = 0;
    const endpoint =
      stage === "collection"
        ? `**/api/public/collections/${data.travel.id}`
        : "**/api/public/templates/search?*";
    await page.route(endpoint, async (route) => {
      if (++requests === 1) return;
      await route.continue();
    });
    await page.goto(`/collection/${data.travel.id}?q=Journey`);
    await expect(page).toHaveURL(
      (url) =>
        url.pathname.startsWith("/collection/") &&
        !url.searchParams.has("q"),
    );
    const filteredUrl = page.url();
    const skeleton = page.getByRole("status", {
      name: "Loading templates",
      exact: true,
    });
    if (stage === "templates") await expect(skeleton).toBeVisible();
    else await expect(page.locator(".showcase-card").first()).toBeVisible();
    const retry = page.getByRole("button", { name: "Try Again", exact: true });
    await expect(retry).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/^Couldn't load$/i)).toBeVisible();
    await expect(skeleton).toHaveCount(0);
    if (stage === "templates")
      await expect(page.getByRole("searchbox")).toHaveCount(0);
    await expect(page).toHaveURL(filteredUrl);

    await retry.click();
    await expect(
      page.getByRole("heading", { name: data.travel.name }),
    ).toBeVisible();
    await expect(page.locator(".showcase-card").first()).toBeVisible();
    await expect(
      page.getByRole("searchbox", { name: `Search in ${data.travel.name}` }),
    ).toHaveValue("Journey");
    await expect(page).toHaveURL(filteredUrl);
    expect(requests).toBe(2);
  });
}

test("directory request failure has a working retry and media failure retains readable content", async ({
  page,
  data,
}) => {
  await page.route("**/api/public/collections", (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: "{}" }),
  );
  await page.goto("/collections");
  await expect(page.getByText(/^Couldn't load$/i)).toBeVisible();
  await page.unroute("**/api/public/collections");
  await page.getByRole("button", { name: "Try Again", exact: true }).click();
  await expect(page.getByText(data.travel.name, { exact: true })).toBeVisible();
  await page.route("**/files/banner.png", (route) => route.abort());
  await page.goto(`/collection/${data.travel.id}`);
  await expect(
    page.getByRole("heading", { name: data.travel.name, exact: true }),
  ).toBeVisible();
  const bannerImage = page.locator(".collection-detail-hero > .app-image");
  await expect(bannerImage).toHaveAttribute("data-state", "error");
  await expect(bannerImage).toBeHidden();
  await expect(page.locator(".collection-detail-hero")).toHaveCSS(
    "background-image",
    /gradient\(/,
  );
  await expect(page.locator(".showcase-card").first()).toBeVisible();
});

test("IME composition and clearing a pending search do not commit stale queries", async ({
  page,
  data,
}) => {
  await data.create({
    name: `\u65c5\u884c ${data.suffix}`,
    keyword: "journey",
  });
  await page.goto("/collections");
  const search = page.getByRole("searchbox", {
    name: "Search collections",
    exact: true,
  });
  await search.dispatchEvent("compositionstart");
  await search.fill("\u65c5\u884c");
  await page.waitForTimeout(400); // Deliberately observe the complete debounce interval.
  await expect(page).toHaveURL(/\/collections$/);
  await search.dispatchEvent("compositionend");
  await expect(search).toHaveValue("\u65c5\u884c");
  await expect(
    page.getByText(`\u65c5\u884c ${data.suffix}`, { exact: true }),
  ).toBeVisible();
  await search.fill("stale-keyword");
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  await page.waitForTimeout(400); // A canceled debounce must not restore the old text.
  await expect(search).toHaveValue("");
  await expect(page).toHaveURL(/\/collections$/);
});

test("collection modal restores list focus and supports browser forward navigation", async ({
  page,
  data,
}) => {
  await page.goto(`/collection/${data.daily.id}`);
  await expect(page.locator(".showcase-card")).toHaveCount(6);
  const card = page.locator(".showcase-card a").last();
  await card.scrollIntoViewIfNeeded();
  const href = await card.getAttribute("href");
  const before = await page
    .locator(".showcase-scroll")
    .evaluate((element) => element.scrollTop);
  await card.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(
    new RegExp(`/collection/${data.daily.id}$`),
  );
  await expect(page.locator(`.showcase-card a[href="${href}"]`)).toBeFocused();
  await expect
    .poll(async () =>
      Math.abs(
        (await page
          .locator(".showcase-scroll")
          .evaluate((element) => element.scrollTop)) - before,
      ),
    )
    .toBeLessThan(10);
  await page.goForward();
  await expect(page.getByRole("dialog")).toBeVisible();
});
