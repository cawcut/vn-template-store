import { test, expect } from '../support/fixtures.js';
import { apiURL, webURL } from '../support/environment.js';

test.beforeEach(() => {
  test.skip(process.env.E2E_CAPACITY !== '1', 'Requires the isolated capacity fixture.');
  test.setTimeout(120_000);
});

for (const width of [1440, 390]) {
  test(`collection no-match copy, icon and clear action at ${width}`, async ({ page, data }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/collections');
    const search = page.getByRole('searchbox');
    await search.fill('no-match-testpoint-fixture');
    await search.press('Enter');
    const empty = page.locator('.showcase-empty');
    await expect(empty.getByText('No Matching Collections', { exact: true })).toBeVisible();
    await expect(empty.getByText('Try a different search keyword.', { exact: true })).toBeVisible();
    await expect(empty.locator('svg').first()).toBeVisible();
    await expect(search).toHaveValue('no-match-testpoint-fixture');
    await empty.getByRole('button', { name: 'Clear Search', exact: true }).click();
    await expect(search).toHaveValue('');
    await expect(page.locator('.collection-card').filter({ hasText: data.travel.name })).toBeVisible();
  });

  test(`direct fourth page and accessible pagination controls at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const reads: string[] = [];
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname === '/showcase-data') reads.push(url.searchParams.get('path') || '');
      if (url.pathname.startsWith('/api/public/templates') && url.pathname !== '/api/public/templates/uses') reads.push('dynamic-api');
    });
    const response = await page.goto(apiURL + '/tag/capacity/page/4');
    expect(response!.status()).toBe(200);
    expect(((await response!.text()).match(/class="showcase-card"/g) || []).length).toBe(24);
    const nav = page.getByRole('navigation', { name: 'Pagination', exact: true });
    await nav.scrollIntoViewIfNeeded();
    const current = nav.getByRole('link', { name: 'Page 4', exact: true });
    await expect(current).toHaveAttribute('aria-current', 'page');
    const colors = await current.evaluate(element => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor.match(/\d+/g)!.slice(0, 3).map(Number), foreground: style.color.match(/\d+/g)!.slice(0, 3).map(Number), radius: style.borderRadius };
    });
    expect(colors.background.every(channel => channel < 64)).toBe(true);
    expect(colors.foreground.every(channel => channel > 200)).toBe(true);
    expect(colors.radius).toBe('50%');
    await page.waitForLoadState('networkidle');
    expect(reads).toEqual([]);
    const gap = nav.getByText('…', { exact: true }).first();
    await expect(gap).toBeVisible();
    await expect(gap).toHaveJSProperty('tagName', 'SPAN');
    expect(await nav.evaluate(element => element.scrollWidth <= innerWidth)).toBe(true);
    const five = nav.getByRole('link', { name: 'Page 5', exact: true });
    await five.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/tag\/capacity\/page\/5$/);
    await expect(nav.getByRole('link', { name: 'Page 5', exact: true })).toHaveAttribute('aria-current', 'page');
    await nav.getByRole('link', { name: 'Page 10', exact: true }).click();
    await expect(page).toHaveURL(/\/tag\/capacity\/page\/10$/);
    await expect(nav.getByRole('link', { name: 'Next page', exact: true })).toHaveAttribute('aria-disabled', 'true');
    await nav.getByRole('link', { name: 'Page 1', exact: true }).click();
    await expect(page).toHaveURL(/\/tag\/capacity$/);
    await expect(nav.getByRole('link', { name: 'Previous page', exact: true })).toHaveAttribute('aria-disabled', 'true');
    expect(reads).not.toContain('dynamic-api');
    expect(reads).not.toContain('/tag/capacity/page/2');
    expect(reads).not.toContain('/tag/capacity/page/3');
  });
}

test('published page types expose consistent metadata without JavaScript', async ({ browser, request, data }) => {
  const categories = await (await request.get(apiURL + '/api/public/categories')).json();
  const collection = await (await request.get(apiURL + `/api/public/collections/${data.travel.id}`)).json();
  const routes = ['/', '/collections', `/category/${categories.items[0].slug}`, '/tag/capacity', '/tag/capacity/page/4', `/collection/${collection.slug}`, `/collection/${collection.slug}/page/2`, '/template/journey-36/36'];
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    for (const path of routes) {
      const response = await page.goto(apiURL + path, { waitUntil: 'domcontentloaded' });
      expect(response!.status(), path).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('h1')).toHaveCount(1);
      expect((await page.locator('h1').textContent())!.trim(), path).not.toBe('');
      const title = await page.title();
      expect(title.trim(), path).not.toBe('');
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', webURL + '/en' + path);
      const description = await page.locator('meta[name=description]').getAttribute('content');
      expect(description?.trim(), path).toBeTruthy();
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
      await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', description!);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', webURL + '/en' + path);
      const seed = JSON.parse((await page.locator('#showcase-data').textContent())!);
      if (seed.meta.image) {
        await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', seed.meta.image);
        expect(new URL(seed.meta.image).origin, path).toBe(new URL(webURL).origin);
      } else await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
      const schema = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
      expect(schema['@type'], path).toBe('BreadcrumbList');
      expect(schema.itemListElement.at(-1).item, path).toBe(webURL + path);
    }
  } finally { await context.close(); }
});

test('canonical numbered routes reject malformed pages and normalize query pages', async ({ request }) => {
  for (const value of ['0', '-1', 'abc', '1.5', '01', '999']) {
    expect((await request.get(apiURL + '/tag/capacity/page/' + value, { maxRedirects: 0 })).status(), value).toBe(404);
  }
  for (const [path, target] of [
    ['/tag/capacity/page/1', '/tag/capacity'],
    ['/tag/capacity?page=1', '/tag/capacity'],
    ['/tag/capacity?page=2', '/tag/capacity/page/2'],
  ]) {
    const response = await request.get(apiURL + path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(301);
    expect(response.headers().location, path).toBe(target);
    expect((await request.get(apiURL + target, { maxRedirects: 0 })).status(), target).toBe(200);
  }
});
