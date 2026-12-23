import { test, expect } from '../support/fixtures.js';

test('collection navigation paints templates without waiting for metadata', async ({ page, data }) => {
  await page.goto('/collections');
  const card = page.locator('.collection-card').filter({ hasText: data.travel.name });
  await expect(card).toBeVisible();
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/public/collections/by-name?*', async (route) => {
    await held;
    await route.continue();
  });
  try {
    await card.click();
    await expect(page).toHaveURL(/\/collection\/[^/?]+$/);
    await expect(page.locator('.showcase-card')).toHaveCount(24);
    await expect(page.getByRole('status', { name: 'Loading collection', exact: true })).toHaveCount(0);
  } finally {
    release();
  }
});

test('failed numbered page does not paint the previous page as a success and can retry', async ({ page }) => {
  await page.goto('/tag/journey');
  await expect(page.locator('.showcase-card')).toHaveCount(24);
  let failing = true;
  await page.route(/\/api\/public\/templates(?:\/search)?\?/, (route) => {
    const url = new URL(route.request().url());
    return failing && url.searchParams.get('page') === '2'
      ? route.fulfill({ status: 503, json: { error: 'unavailable' } })
      : route.continue();
  });
  await page.getByRole('link', { name: 'Page 2', exact: true }).click();
  await expect(page).toHaveURL(/\/tag\/journey\/page\/2$/);
  await expect(page.getByText("Couldn't Load", { exact: true })).toBeVisible();
  await expect(page.locator('.showcase-card')).toHaveCount(0);
  failing = false;
  await page.getByRole('button', { name: 'Try Again', exact: true }).click();
  await expect(page.locator('.showcase-card')).toHaveCount(6);
  await expect(page).toHaveURL(/\/tag\/journey\/page\/2$/);
});

test('refreshing a clean preview URL restores its scoped search draft', async ({ page, data }) => {
  const collection = await (await page.request.get(`/api/public/collections/${data.travel.id}`)).json();
  await page.goto(`/collection/${collection.slug}`);
  await page.getByRole('searchbox').fill('Journey 30');
  await page.getByRole('searchbox').press('Enter');
  await expect(page.locator('.showcase-card')).toHaveCount(1);
  await page.locator('.showcase-card a').click();
  await expect(page).toHaveURL(/\/template\/[^/]+\/30$/);
  await page.reload();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', {name:'Close template details',exact:true}).click();
  await expect(page.getByRole('searchbox')).toHaveValue('Journey 30');
  await expect(page.locator('.showcase-card')).toHaveCount(1);
});
