import { test, expect } from '../support/fixtures.js';

test('Showcase centers list errors and empty results in the remaining viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1120, height: 800 });
  const error = page.locator('.showcase-load-error');
  const empty = page.locator('.showcase-empty');
  const centerOffset = (panel: typeof error) =>
    panel.evaluate((element) => {
      const viewport = element
        .closest('.showcase-scroll')!
        .getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      const first = element.firstElementChild!.getBoundingClientRect();
      const last = element.lastElementChild!.getBoundingClientRect();
      const contentCenter = (first.top + last.bottom) / 2;
      return Math.abs(contentCenter - (bounds.top + viewport.bottom) / 2);
    });

  await page.goto('/collections');
  await page.evaluate(() =>
    window.showcaseDebug!('offline', { target: 'collection-list' }),
  );
  await expect(page.getByLabel('Breadcrumb')).toContainText('Collections');
  await expect(error).toBeVisible();
  await expect.poll(() => centerOffset(error)).toBeLessThan(2);

  await page.goto('/');
  await page.evaluate(() => {
    window.showcaseDebug!('off', { reload: false });
    window.showcaseDebug!('offline', { target: 'template-list' });
  });
  await expect(error).toBeVisible();
  await expect.poll(() => centerOffset(error)).toBeLessThan(2);

  await page.route('**/api/public/templates?*', (route) =>
    route.fulfill({ json: { items: [], page: 1, page_size: 24, total: 0 } }),
  );
  await page.route('**/api/public/collections', (route) =>
    route.fulfill({ json: { items: [] } }),
  );
  await page.evaluate(() => window.showcaseDebug!('off'));
  await expect(
    empty.getByText('No templates available yet', { exact: true }),
  ).toBeVisible();
  await expect(empty.getByText('New templates will appear here once they’re published.', { exact: true })).toBeVisible();
  await expect(empty.getByRole('link', { name: 'More Templates' })).toHaveCount(0);
  await expect.poll(() => centerOffset(empty)).toBeLessThan(2);

  const search = page.getByRole('searchbox');
  await expect(search).toHaveCount(0);
  await page.goto('/?q=no-matching-template-98765');
  await expect(
    empty.getByText('No Matching Templates', { exact: true }),
  ).toBeVisible();
  await expect(search).toHaveCount(0);
  await expect.poll(() => centerOffset(empty)).toBeLessThan(2);
});

test('Showcase template-list debug hides the homepage Collections carousel', async ({
  page,
  data,
}) => {
  await page.goto('/');
  const collections = page.getByRole('region', {
    name: 'Collections',
    exact: true,
  });
  const title = page.getByRole('heading', {
    name: 'Make a Video with VN Templates',
    exact: true,
  });
  const browseTitle = page.getByRole('heading', {
    name: 'Browse Templates',
    exact: true,
  });
  await expect(
    collections.getByText(data.travel.name, { exact: true }),
  ).toBeVisible();

  for (const mode of ['loading', 'timeout', 'api-error', 'offline'] as const) {
    await page.evaluate(
      (mode) => window.showcaseDebug!(mode, { target: 'template-list' }),
      mode,
    );
    if (mode === 'loading') {
      await expect(
        page.getByRole('status', { name: 'Loading templates' }),
      ).toBeVisible();
    } else {
      await expect(page.getByRole('alert')).toBeVisible();
    }
    await expect(title).toBeVisible();
    await expect(browseTitle).toHaveCount(0);
    await expect(collections).toHaveCount(0);
  }

  await page.evaluate(() =>
    window.showcaseDebug!('off', { target: 'template-list' }),
  );
  await expect(collections).toBeVisible();
  await expect(browseTitle).toBeVisible();
});

test('Showcase search errors keep the homepage title', async ({ page }) => {
  await page.goto('/');
  const title = page.getByRole('heading', {
    name: 'Make a Video with VN Templates',
    exact: true,
  });
  const originalTitle = await title.elementHandle();
  await page.evaluate(() =>
    window.showcaseDebug!('api-error', {
      path: 'templates/search',
      reload: false,
    }),
  );
  const search = page.getByRole('searchbox');
  await search.fill('Journey');
  await search.press('Enter');
  await expect(
    page.getByRole('alert').getByText(/^Couldn't load$/i),
  ).toBeVisible();
  await expect(title).toBeVisible();
  expect(
    await title.evaluate((node, original) => node === original, originalTitle),
  ).toBe(true);
  await expect(
    page.getByRole('heading', { name: 'Browse Templates' }),
  ).toHaveCount(0);
});

test('Showcase keeps the collection title and description when its detail request fails', async ({
  page,
  data,
}) => {
  await page.goto('/collections');
  await page.evaluate(() =>
    window.showcaseDebug!('api-error', {
      target: 'collection-detail',
      reload: false,
    }),
  );
  await page.getByRole('link').filter({ hasText: data.travel.name }).click();
  await expect(
    page.getByRole('alert').getByText(/^Couldn't load$/i),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: data.travel.name, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Adventure stories and travel inspiration.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByLabel('Breadcrumb')).toContainText(data.travel.name);
  const heading = page.getByRole('heading', {
    name: data.travel.name,
    exact: true,
  });
  const breadcrumb = page.getByLabel('Breadcrumb');
  const originalHeading = await heading.elementHandle();
  const originalBreadcrumb = await breadcrumb.elementHandle();
  await page.getByRole('button', { name: 'Try Again', exact: true }).click();
  await expect(page.locator('.showcase-card').first()).toBeVisible();
  expect(
    await heading.evaluate(
      (node, original) => node === original,
      originalHeading,
    ),
  ).toBe(true);
  expect(
    await breadcrumb.evaluate(
      (node, original) => node === original,
      originalBreadcrumb,
    ),
  ).toBe(true);
});

test('Showcase homepage retains its introduction when discovery fails', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() =>
    window.showcaseDebug!('api-error', { target: 'collection-list' }),
  );
  await expect(
    page.getByRole('alert').getByText(/^Couldn't load$/i),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'Make a Video with VN Templates',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Preview a template, scan its QR code in the VN app, and add your own photos and videos.',
      { exact: true },
    ),
  ).toBeVisible();
});

test('Showcase category request retries without clearing loaded templates', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() =>
    window.showcaseDebug!('offline', { path: 'categories' }),
  );
  await expect(
    page.getByRole('alert').getByText('Network Error', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('.showcase-card').first()).toBeVisible();
  await page.getByRole('button', { name: 'Try Again', exact: true }).click();
  await expect(
    page.getByRole('tab', { name: 'All', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('Showcase tag suggestions use the shared error and retry without clearing the input', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() =>
    window.showcaseDebug!('offline', { path: 'tags', reload: false }),
  );
  const input = page.locator('.showcase-search input');
  await input.fill('#jour');
  const suggestions = page.locator('.tag-suggestions');
  await expect(
    suggestions.getByRole('alert').getByText('Network Error', { exact: true }),
  ).toBeVisible();
  await suggestions
    .getByRole('button', { name: 'Try Again', exact: true })
    .click();
  await expect(
    suggestions.getByRole('option').filter({ hasText: '#journey' }),
  ).toBeVisible();
  await expect(input).toHaveValue('#jour');
});

test('Showcase keeps independent modes for lists, previews, and collection details', async ({
  page,
  data,
}) => {
  await page.goto('/');
  await page.evaluate(() => {
    window.showcaseDebug!('loading', {
      target: 'template-list',
      reload: false,
    });
    window.showcaseDebug!('timeout', {
      target: 'template-preview',
      reload: false,
    });
    window.showcaseDebug!('api-error', {
      target: 'collection-list',
      reload: false,
    });
    window.showcaseDebug!('offline', {
      target: 'collection-detail',
      reload: false,
    });
  });

  await page.goto('/template/36?q=Journey');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/^Couldn't load$/i)).toBeVisible();
  await dialog.getByRole('button', { name: 'Try Again', exact: true }).click();
  await expect(
    dialog.getByRole('heading', { name: 'Journey 36' }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Close template details' }).click();
  const templateSkeleton = page.getByRole('status', {
    name: 'Loading templates',
  });
  await expect(templateSkeleton).toBeVisible();

  await page.goto('/collections');
  const requestError = page.getByText(/^Couldn't load$/i);
  await expect(requestError).toBeVisible();
  await expect(
    page.getByRole('alert').locator('.lucide-circle-alert'),
  ).toBeVisible();
  await page.goto(`/collection/${encodeURIComponent(data.travel.name)}`);
  await expect(page.getByText('Network Error', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Breadcrumb')).toContainText(data.travel.name);
  await expect(
    page.getByText('Please check your connection.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('alert').locator('.lucide-wifi-off'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Try Again', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: data.travel.name }),
  ).toBeVisible();
  await expect(templateSkeleton).toBeVisible();
});

test('Showcase debug modes can reload a page or let retry use the real API', async ({
  page,
  data,
}) => {
  await page.goto('/collections');
  const card = page.getByText(data.travel.name, { exact: true });
  const loading = page.getByRole('status', { name: 'Loading collections' });
  await expect(card).toBeVisible();

  await page.evaluate(() => window.showcaseDebug!('loading'));
  await expect(loading).toBeVisible();
  await expect(card).toHaveCount(0);
  await page.evaluate(() => window.showcaseDebug!('timeout'));
  await expect(page.getByText(/^Couldn't load$/i)).toBeVisible();
  await expect(
    page.getByLabel('Breadcrumb').locator('[aria-current=page]'),
  ).toHaveText('Collections');
  await expect(loading).toHaveCount(0);

  const retriedRequest = page.waitForResponse('**/api/public/collections');
  await page.getByRole('button', { name: 'Try Again', exact: true }).click();
  expect((await retriedRequest).ok()).toBe(true);
  await expect(card).toBeVisible();
  expect(await page.evaluate(() => window.showcaseDebug!().mode)).toBe(
    'timeout',
  );
  await page.reload();
  await expect(page.getByText(/^Couldn't load$/i)).toBeVisible();
});

test('Showcase debug can target the homepage, collection detail, tag, and template modal APIs', async ({
  page,
  data,
}) => {
  await page.goto('/');
  await page.evaluate(() =>
    window.showcaseDebug!('loading', { path: 'templates' }),
  );
  await expect(
    page.getByRole('status', { name: 'Loading templates' }),
  ).toBeVisible();

  await page.evaluate(
    (id) =>
      window.showcaseDebug!('api-error', {
        path: `collections/${id}`,
        reload: false,
      }),
    data.travel.id,
  );
  await page.goto(`/collection/${data.travel.id}`);
  const requestError = page.getByText(/^Couldn't load$/i);
  await expect(requestError).toBeVisible();
  await expect(page.getByLabel('Breadcrumb')).toContainText('Collection');
  await expect(
    page.getByRole('status', { name: 'Loading collection', exact: true }),
  ).toHaveCount(0);

  await page.evaluate(() =>
    window.showcaseDebug!('offline', {
      path: 'templates/search',
      reload: false,
    }),
  );
  await page.goto('/hot-key/journey');
  await expect(page.getByText('Network Error', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Breadcrumb')).toContainText('journey');
  await expect(
    page.getByRole('heading', { name: 'journey', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Network error, please try again later.'),
  ).toHaveCount(0);
  const retriedSearch = page.waitForResponse(
    '**/api/public/templates/search?*',
  );
  await page.getByRole('button', { name: 'Try Again', exact: true }).click();
  expect((await retriedSearch).ok()).toBe(true);
  await expect(page.locator('.showcase-card').first()).toBeVisible();

  await page.evaluate(() =>
    window.showcaseDebug!('timeout', { path: 'templates/36', reload: false }),
  );
  await page.goto('/template/36');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/^Couldn't load$/i)).toBeVisible();
  await page.evaluate(() => window.showcaseDebug!('off', { reload: false }));
  await dialog.getByRole('button', { name: 'Try Again', exact: true }).click();
  await expect(
    dialog.getByRole('heading', { name: 'Journey 36' }),
  ).toBeVisible();
});
