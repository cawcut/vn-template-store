import { test, expect } from '../support/fixtures.js';

for (const width of [1440, 390]) test(`Showcase native scrolling reserves no extra gutter at ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/tag/journey');
  const scroll = page.locator('.showcase-scroll');
  const card = page.locator('.showcase-card a').first();
  await expect(card).toBeVisible();
  await expect(scroll).toHaveCSS('scrollbar-gutter', 'auto');
  const initial = await scroll.evaluate(e => ({ width:e.getBoundingClientRect().width, client:e.clientWidth }));
  expect(Math.abs(initial.width - initial.client)).toBeLessThan(1);
  await scroll.hover(); await page.mouse.wheel(0, 500);
  await expect.poll(() => scroll.evaluate(e => e.scrollTop)).toBeGreaterThan(0);
  await card.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const detail = page.locator('.showcase-detail');
  await expect(detail).toHaveCSS('scrollbar-gutter', 'auto');
  const detailWidth = await detail.evaluate(e => ({ width:e.getBoundingClientRect().width, client:e.clientWidth }));
  expect(Math.abs(detailWidth.width - detailWidth.client)).toBeLessThan(1);
  await page.getByRole('button', { name:'Close template details', exact:true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await scroll.evaluate(e => e.clientWidth)).toBe(initial.client);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
