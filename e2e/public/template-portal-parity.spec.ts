import { test, expect } from '../support/fixtures.js';

test('template hover and information match portal styling', async ({ page, data }) => {
  await page.goto(`/collection/${data.daily.id}`);
  const card = page.locator('.showcase-card').first();
  await card.hover();
  await expect(card.locator('.showcase-cover')).toHaveCSS('box-shadow', 'rgba(33, 35, 39, 0.26) 0px 10px 28px 0px');
  await expect(card.locator('.showcase-card-meta svg').first()).toHaveAttribute('viewBox', '0 0 12 12');
  await expect(card.locator('.showcase-card-meta')).toHaveCSS('font-size', '12px');
  await card.locator('a').click();
  const info = page.locator('.showcase-detail');
  await expect(info.locator('.showcase-meta')).toBeVisible();
  await expect(info.locator('h1')).toHaveCSS('font-size', '23px');
  await expect(info.locator('h1')).toHaveCSS('line-height', '32px');
  await expect(info.locator('.showcase-meta')).toHaveCSS('padding-top', '16px');
  await expect(info.locator('.showcase-meta svg').first()).toHaveCSS('width', '16px');
  await expect(info.locator('.showcase-tags')).toHaveCSS('padding-top', '20px');
  const description = info.locator('.showcase-description').first();
  if (await description.count()) {
    await expect(description).toHaveCSS('padding-top', '12px');
    expect(await description.evaluate(node => Boolean(node.compareDocumentPosition(node.parentElement!.querySelector('.showcase-meta')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  }
});

test('collection hover matches portal shadow', async ({ page, data }) => {
  void data;
  await page.goto('/collections');
  const card = page.locator('.collection-card').first();
  await card.hover();
  await expect(card.locator('.collection-cover')).toHaveCSS('box-shadow', 'rgba(33, 35, 39, 0.16) 0px 6px 16px 0px');
  await expect(card).toHaveCSS('text-decoration-line', 'none');
});
