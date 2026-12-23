import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";
import { mkdirSync } from "node:fs";
const evidence = "test-results/screenshots";

test("published HTML includes public content and hydrates without duplicate reads", async ({
  page,
  data,
}) => {
  void data;
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.request.get(apiURL + "/");
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain("showcase-data");
  expect(html).toContain("Journey 36");
  expect(html).toContain('rel="canonical"');
  expect(html).not.toContain("has_store_key");
  let reads = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/public/") && !request.url().includes("/api/public/templates/uses?")) reads++;
  });
  await page.goto(apiURL + "/");
  await expect(page.locator(".showcase-card").first()).toBeVisible();
  expect(reads).toBe(0);
  expect(errors).toEqual([]);
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({
    path: evidence + "/static-home.png",
    fullPage: true,
  });
  await page.locator(".showcase-card a").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/\/template\/[^/]+\/\d+$/);
  await page.getByRole("button", { name: "Close template details" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("tag details use numbered pages and keep preview return context", async ({
  page,
}) => {
  await page.goto("/tag/journey");
  const pagination = page.getByRole("navigation", { name: "Pagination" });
  await expect(pagination).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Load more", exact: true }),
  ).toHaveCount(0);
  await pagination.getByRole("link", { name: "Page 2", exact: true }).click();
  await expect(page).toHaveURL(/\/tag\/journey\/page\/2$/);
  await expect(page.locator(".showcase-card")).toHaveCount(6);
  await page.locator(".showcase-card a").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close template details" }).click();
  await expect(page).toHaveURL(/\/tag\/journey\/page\/2$/);
  await expect(page.locator(".showcase-card")).toHaveCount(6);
});

test("static pagination exposes full pages, self canonicals and real missing pages", async ({
  request,
}) => {
  test.setTimeout(90_000);
  await expect.poll(async () => (await (await request.get(apiURL + '/showcase-status')).json()).state, { timeout: 45_000 }).toBe('published');
  const result = await request.get(apiURL + "/tag/journey/page/2");
  const publishStatus = await (
    await request.get(apiURL + "/showcase-status")
  ).json();
  expect(result.status(), JSON.stringify(publishStatus)).toBe(200);
  const html = await result.text();
  expect((html.match(/class="showcase-card"/g) || []).length).toBe(6);
  expect(html).toContain("/tag/journey/page/2");
  expect(
    (await request.get(apiURL + "/tag/journey/page/999")).status(),
  ).toBe(404);
  expect(
    (await request.get(apiURL + "/tag/journey/page/0")).status(),
  ).toBe(404);
  const first = await request.get(apiURL + "/tag/journey/page/1", {
    maxRedirects: 0,
  });
  expect(first.status()).toBe(301);
  const search = await request.get(apiURL + "/?q=unmatched");
  expect(await search.text()).toContain("noindex,follow");
});

test("search state and error retry retain existing copy and interaction", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByRole("searchbox");
  await expect(input).toBeVisible();
  await input.fill("no-match-cawadmin-28331");
  await input.press("Enter");
  await expect(
    page.getByText("No Matching Templates", { exact: true }),
  ).toBeVisible();
  await expect(page.locator("meta[name=robots]")).toHaveAttribute(
    "content",
    "noindex,follow",
  );
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({
    path: evidence + "/search-empty.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Clear Filters", exact: true })
    .click();
  await expect(page.locator(".showcase-card").first()).toBeVisible();
  await expect(page.locator("meta[name=robots]")).toHaveCount(0);
  let failing = true;
  await page.route("**/api/public/templates/search?*", (route) =>
    failing
      ? route.fulfill({ status: 503, json: { error: "unavailable" } })
      : route.continue(),
  );
  await input.fill("Journey");
  await input.press("Enter");
  await expect(page.getByText("Couldn't Load", { exact: true })).toBeVisible();
  await page.screenshot({
    path: evidence + "/search-error.png",
    fullPage: true,
  });
  failing = false;
  await page.getByRole("button", { name: "Try Again", exact: true }).click();
  await expect(page.locator(".showcase-card").first()).toBeVisible();
});

test("production preview refresh preserves a tag page without hydration errors", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(apiURL + "/tag/journey/page/2");
  await expect(page.locator(".showcase-card")).toHaveCount(6);
  await page.locator(".showcase-card a").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close template details" }).click();
  await expect(page).toHaveURL(/\/tag\/journey\/page\/2$/);
  await expect(page.locator(".showcase-card")).toHaveCount(6);
  expect(errors).toEqual([]);
});

test('legacy HTTP routes redirect to published canonical pages',async({request,data})=>{
  test.setTimeout(90_000);
  const collection=await (await request.get(apiURL+`/api/public/collections/${data.daily.id}`)).json();
  expect((await request.get(apiURL+'/',{maxRedirects:0})).status()).toBe(200);
  const cases=[
    ['/templates','/'],
    ['/templates/collections','/collections'],
    [`/collections/${data.daily.id}`,`/collection/${collection.slug}`],
    [`/templates/collection/${data.daily.id}`,`/collection/${collection.slug}`],
    ['/templates/hot-key/journey','/tag/journey'],
    ['/templates?tag=journey&source=legacy','/tag/journey?source=legacy'],
    ['/templates/template/36','/template/journey-36/36'],
    ['/templates/36?source=legacy','/template/journey-36/36?source=legacy'],
    ['/ja/templates/tag/journey/page/2','/ja/tag/journey/page/2'],
    ['/templates/search?q=Journey','/search?q=Journey'],
  ];
  for(const [legacy,target] of cases){
    const redirect=await request.get(apiURL+legacy,{maxRedirects:0});
    expect(redirect.status(),legacy).toBe(301);
    expect(redirect.headers().location,legacy).toBe(target);
    expect((await request.get(apiURL+target)).status(),target).toBe(200);
  }
});

test('every published scope reuses embedded content after a refresh', async ({ page, request, data }) => {
  test.setTimeout(120_000);
  const catalog = await (await request.get(apiURL + '/api/public/categories')).json();
  const collection = await (await request.get(apiURL + `/api/public/collections/${data.travel.id}`)).json();
  const empty = await (await request.get(apiURL + `/api/public/collections/${data.empty.id}`)).json();
  const routes = [
    '/',
    `/category/${catalog.items[0].slug}`,
    '/collections',
    `/collection/${collection.slug}`,
    `/collection/${collection.slug}/page/2`,
    `/collection/${empty.slug}`,
    '/tag/journey',
    '/tag/journey/page/2',
    '/template/journey-36/36',
  ];
  const errors: string[] = [];
  const reads: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/public/') && !request.url().includes('/api/public/templates/uses?')) reads.push(request.url());
  });
  for (const route of routes) {
    await page.goto(apiURL + route);
    await expect(page.locator('#showcase-data')).toHaveCount(1);
    await page.reload();
    await expect(page.locator('.showcase-header')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(reads, route).toEqual([]);
    expect(errors, route).toEqual([]);
  }
});
