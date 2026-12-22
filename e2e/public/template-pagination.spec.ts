import { test, expect } from '../support/fixtures.js';

test('template detail timeout preserves the preview and retries in the same dialog', async ({
  page,
}) => {
  let requests = 0;
  await page.route('**/api/public/templates/36', async (route) => {
    if (++requests === 1) return; // Leave the first request pending until it times out.
    await route.continue();
  });
  await page.goto('/');
  await page.clock.install();
  await page.locator('.showcase-card[data-template-id="36"] a').click();
  const dialog = page.getByRole('dialog');
  const title = dialog.getByRole('heading', { name: 'Journey 36' });
  const preview = dialog.locator('.showcase-media video');
  await expect(title).toBeVisible();
  await expect(preview).toBeVisible();
  await expect(preview).not.toHaveClass(/showcase-video-loading/);
  await expect.poll(() => requests).toBe(1);
  const openedDialog = await dialog.elementHandle();
  const loadedPreview = await preview.elementHandle();
  const detailUrl = page.url();

  await page.clock.fastForward(10_001);
  const errorState = dialog.getByRole('alert');
  await expect(errorState.getByText(/^Couldn't load$/i)).toBeVisible();
  await expect(errorState.locator('.ui-empty-icon svg')).toBeVisible();
  await expect(errorState).toHaveCSS('align-items', 'center');
  await expect(title).toBeVisible();
  await expect(preview).toBeVisible();
  await expect(
    dialog.getByRole('status', {
      name: 'Loading template details',
    }),
  ).toHaveCount(0);
  await expect(
    page.getByText('Network error, please try again later.'),
  ).toHaveCount(0);

  const retry = dialog.getByRole('button', { name: 'Try Again', exact: true });
  await expect(retry).toHaveCSS('background-color', 'rgb(33, 36, 39)');
  await retry.click();
  await expect(
    dialog.getByRole('button', { name: 'Save QR Code' }),
  ).toBeVisible();
  await expect(retry).toHaveCount(0);
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await expect(page).toHaveURL(detailUrl);
  expect(requests).toBe(2);
  expect(
    await dialog.evaluate((node, original) => node === original, openedDialog),
  ).toBe(true);
  expect(
    await preview.evaluate(
      (node, original) => node === original,
      loadedPreview,
    ),
  ).toBe(true);
});

test('scrolling past the newest templates reaches the oldest template', async ({
  page,
  data,
}) => {
  await page.goto('/');
  await expect(
    page.getByText('Showing 24 of 36 templates', { exact: true }),
  ).toBeVisible();
  await page.locator('.showcase-scroll').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(
    page.getByText('Showing 36 of 36 templates', { exact: true }),
  ).toBeVisible();
  await page.locator('.showcase-scroll').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const oldest = page.locator('.showcase-card[data-template-id="1"]');
  await expect(oldest).toBeVisible();
  await oldest.getByRole('link').click();
  await expect(
    page
      .getByRole('dialog')
      .getByRole('heading', { name: 'Journey 01', exact: true }),
  ).toBeVisible();
});

test('next-page failure keeps loaded templates and offers a working retry', async ({
  page,
  data,
}) => {
  await page.route('**/api/public/templates?*', (route) => {
    if (new URL(route.request().url()).searchParams.get('page') === '2') {
      return route.fulfill({
        status: 503,
        json: { message: 'Temporary next-page failure' },
      });
    }
    return route.continue();
  });
  await page.goto('/');
  await expect(
    page.getByText('Showing 24 of 36 templates', { exact: true }),
  ).toBeVisible();
  await page.locator('.showcase-scroll').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(
    page.getByRole('alert').filter({ hasText: /Couldn't load/i }),
  ).toBeVisible();
  await expect(
    page.getByText('Showing 24 of 36 templates', { exact: true }),
  ).toBeVisible();
  await page.unroute('**/api/public/templates?*');
  await page.getByRole('button', { name: 'Try Again', exact: true }).click();
  await expect(
    page.getByText('Showing 36 of 36 templates', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('alert').filter({ hasText: /Couldn't load/i }),
  ).toHaveCount(0);
});

test('manual keyboard loading works without intersection observation', async ({
  page,
  data,
}) => {
  await page.addInitScript(() => {
    window.IntersectionObserver = class {
      root = null;
      rootMargin = '';
      thresholds = [];
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;
  });
  await page.goto('/');
  const more = page.getByRole('button', { name: 'Load more', exact: true });
  await expect(more).toBeVisible();
  await more.focus();
  await expect(more).toBeFocused();
  await more.press('Enter');
  await expect(
    page.getByText('Showing 36 of 36 templates', { exact: true }),
  ).toBeVisible();
  await expect(more).toHaveCount(0);
});
