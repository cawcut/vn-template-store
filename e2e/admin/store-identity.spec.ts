import { test, expect } from '../support/fixtures.js';
import { imageFile } from '../support/actions.js';
import { apiURL } from '../support/environment.js';

for (const width of [1440, 390]) test(`store logo updates header and tab while footer has fixed download at ${width}`, async ({ adminPage: page, adminApi, data }) => {
  void data;
  test.setTimeout(90_000);
  await page.setViewportSize({ width, height: 900 });
  const original = await (await adminApi.get('/api/admin/presentation')).json();
  const staticIcon = async () => {
    const html = await (await page.request.get(apiURL + '/')).text();
    return html.match(/<link\b[^>]*rel="icon"[^>]*>/)?.[0] ?? '';
  };
  try {
    expect((await adminApi.put('/api/admin/presentation', { data: { ...original, description: 'Independent template creator.', contact: 'mailto:creator@example.test', social: 'https://creator.example.test', terms: 'https://creator.example.test/terms', privacy: 'https://creator.example.test/privacy', copyright: 'Copyright Example Creator' } })).ok()).toBeTruthy();
    await page.goto('/admin/settings/general');
    await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toBeEnabled();
    await page.locator('.settings-logo-picker input[type=file]').setInputFiles(await imageFile(page, `identity-${width}.png`));
    await expect(page.getByRole('button', { name: 'Save Changes', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Unsaved changes' })).toHaveCount(0);
    const logo = (await (await adminApi.get('/api/admin/presentation')).json()).logo;
    await expect.poll(staticIcon, { timeout: 30_000 }).toContain(`href="${logo}"`);
    expect(await staticIcon()).not.toContain('type="image/png"');
    await page.goto('/');
    await expect(page.locator('.showcase-brand img')).toHaveAttribute('src', logo);
    await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', logo);
    await page.reload();
    await expect(page.locator('.showcase-brand img')).toHaveAttribute('src', logo);
    const footer = page.locator('.showcase-footer');
    await expect(footer.locator('.showcase-footer-brand img')).toHaveAttribute('src', logo);
    await expect(footer.getByRole('link', { name: 'Social', exact: true })).toHaveCount(0);
    await expect(footer).toHaveCSS('background-color', 'rgb(0, 0, 0)');
    const scrollWidth = await page.locator('.showcase-scroll').evaluate(element => ({client:element.clientWidth,box:element.getBoundingClientRect().width}));
    expect(Math.abs(scrollWidth.client - scrollWidth.box)).toBeLessThan(1);
    await expect(page.locator('.showcase-scroll')).toHaveCSS('scrollbar-gutter', 'auto');
    const download = footer.getByRole('link', { name: 'Download VN', exact: true });
    await expect(download).toHaveAttribute('href', 'https://vlognow.me/download');
    await expect(download).toHaveAttribute('target', '_blank');
    await expect(download).toHaveCSS('border-top-style', 'none');
    await expect(download).toHaveCSS('padding-left', '0px');
    await expect(download.locator('svg.lucide-external-link')).toHaveCount(1);
    await expect(download.locator('svg.lucide-download')).toHaveCount(0);
    await expect(footer.getByRole('link', { name: 'Contact', exact: true })).toHaveCount(0);
    await expect(footer.getByRole('link', { name: 'Terms', exact: true })).toHaveCount(0);
    await expect(footer).toContainText('Independent template creator.');
    await expect(footer).not.toContainText('Copyright Example Creator');
    await page.getByRole('link', { name: 'View All', exact: true }).click();
    await expect(page.locator('.showcase-brand img')).toHaveAttribute('src', logo);
    await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', logo);
    await footer.scrollIntoViewIfNeeded(); await download.focus(); await expect(download).toBeFocused();
    await expect(footer).toBeInViewport();
    await expect(page.locator('.showcase-footer-content')).toHaveCSS('padding-top', width > 600 ? '48px' : '32px');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width > 600) {
      const brand = (await footer.locator('.showcase-footer-brand').boundingBox())!;
      const link = (await download.boundingBox())!;
      const headerBrand = (await page.locator('.showcase-brand').boundingBox())!;
      const content = page.locator('.showcase-footer-content');
      const contentBox = (await content.boundingBox())!;
      const inset = await content.evaluate(element => parseFloat(getComputedStyle(element).paddingRight));
      expect(Math.abs(brand.y + brand.height / 2 - link.y - link.height / 2)).toBeLessThan(1);
      expect(Math.abs(brand.x - headerBrand.x)).toBeLessThan(1);
      expect(Math.abs(link.x + link.width - contentBox.x - contentBox.width + inset)).toBeLessThan(1);
    }
    await footer.screenshot({ path: `test-results/screenshots/footer-adjustment/footer-${width}.png` });
    expect((await adminApi.put('/api/admin/presentation', { data: { ...original, logo: '' } })).ok()).toBeTruthy();
    await expect.poll(staticIcon, { timeout: 30_000 }).not.toContain(`href="${logo}"`);
    await page.goto('/');
    await expect(page.locator('.showcase-brand img')).toHaveAttribute('src', /vn-logo/);
    await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', /vn-logo/);
    await expect(page.locator('.showcase-footer').getByRole('link', { name: 'Download VN', exact: true })).toBeVisible();
  } finally { expect((await adminApi.put('/api/admin/presentation', { data: original })).ok()).toBeTruthy(); }
});


test('footer settings are hidden for navigation, direct links and remembered routes', async ({adminPage:page,adminApi}) => {
  const original = await (await adminApi.get('/api/admin/presentation')).json();
  await page.goto('/admin/settings/general');
  await expect(page.getByRole('link',{name:'Footer',exact:true})).toHaveCount(0);
  await page.evaluate(() => sessionStorage.setItem('vn-admin-settings-last-route', 'footer'));
  await page.goto('/admin/settings/footer');
  await expect(page).toHaveURL(/\/admin\/settings\/general$/);
  await expect(page.getByRole('textbox',{name:'Contact Link',exact:true})).toHaveCount(0);
  await expect(page.getByRole('textbox',{name:'Copyright Text',exact:true})).toHaveCount(0);
  await expect(page.getByRole('textbox',{name:'Social Link',exact:true})).toHaveCount(0);
  await page.reload(); await expect(page).toHaveURL(/\/admin\/settings\/general$/);
  expect(await (await adminApi.get('/api/admin/presentation')).json()).toEqual(original);
});
