import { test, expect } from '../support/fixtures.js';
import { selectRow } from '../support/actions.js';
import { mediaIds } from '../support/environment.js';

test('all ordering menu buttons are removed; selected category and banner groups save when dragged', async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const checkActions = async () => {
    await expect(
      page.getByRole('button', { name: 'Sort', exact: true }),
    ).toHaveCount(0);
    const more = page.getByRole('button', {
      name: 'More Actions',
      exact: true,
    });
    if (await more.count()) {
      await more.click();
      await expect(
        page.getByRole('menuitem', {
          name: /Move to |Clear Manual Order|Sort/,
        }),
      ).toHaveCount(0);
      await page.keyboard.press('Escape');
    }
  };
  await selectRow(page, data.daily.name);
  await checkActions();
  await page.goto('/admin/categories');
  const original = (await (await adminApi.get('/api/admin/categories')).json())
    .items;
  const createdCategory = await adminApi.post('/api/admin/categories', {
    data: { name: `Group ${data.suffix}` },
  });
  const extra = await createdCategory.json();
  try {
    await page.reload();
    const grid = page.getByRole('grid', { name: 'Categories', exact: true });
    for (const item of [original[1], extra])
      await grid
        .getByRole('row')
        .filter({ has: page.getByText(item.name, { exact: true }) })
        .getByRole('checkbox')
        .locator('xpath=ancestor::label[1]')
        .click();
    await checkActions();
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/admin/categories/order') &&
        response.request().method() === 'PUT',
    );
    await grid
      .getByRole('button', { name: `Reorder ${extra.name}`, exact: true })
      .locator('xpath=parent::*')
      .dragTo(grid.locator('tbody tr').first(), {
        targetPosition: { x: 150, y: 2 },
      });
    expect((await saved).ok()).toBe(true);
    const current = (await (await adminApi.get('/api/admin/categories')).json())
      .items;
    expect(current.slice(0, 2).map((item: { id: number }) => item.id)).toEqual([
      original[1].id,
      extra.id,
    ]);
  } finally {
    await adminApi.delete(`/api/admin/categories/${extra.id}`);
    await adminApi.put('/api/admin/categories/order', {
      data: { ids: original.map((item: { id: number }) => item.id) },
    });
  }
  const banners = [];
  for (let index = 0; index < 3; index++) {
    const response = await adminApi.post('/api/admin/banners', {
      data: {
        title: `Drag ${index} ${data.suffix}`,
        image_file_id: mediaIds.banner,
        target_type: 'collection',
        target_id: data.travel.id,
      },
    });
    expect(response.status()).toBe(201);
    banners.push(await response.json());
  }
  await page.goto('/admin/banners');
  const grid = page.getByRole('grid', { name: 'Banners', exact: true });
  for (const item of banners.slice(1))
    await grid
      .getByRole('row')
      .filter({ hasText: item.title })
      .getByRole('checkbox')
      .locator('xpath=ancestor::label[1]')
      .click();
  await checkActions();
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/admin/banners/order') &&
      response.request().method() === 'PUT',
  );
  await grid
    .getByRole('button', { name: `Reorder ${banners[2].title}`, exact: true })
    .locator('xpath=parent::*')
    .dragTo(grid.getByRole('row').filter({ hasText: banners[0].title }), {
      targetPosition: { x: 150, y: 2 },
    });
  expect((await saved).ok()).toBe(true);
  expect(
    (await (await adminApi.get('/api/admin/banners')).json()).items
      .slice(0, 2)
      .map((item: { id: number }) => item.id),
  ).toEqual([banners[1].id, banners[2].id]);
  await expect(page.getByRole('group', { name: 'Sort actions' })).toHaveCount(
    0,
  );
});

test('failed direct group drag restores the saved order and keeps the selected group for retry', async ({
  adminPage: page,
  data,
}) => {
  const grid = page.getByRole('grid', { name: 'Collections', exact: true });
  await expect(grid.locator('tbody tr strong').first()).toBeVisible();
  const original = await grid.locator('tbody tr strong').allTextContents();
  await selectRow(page, data.daily.name);
  await selectRow(page, data.third.name);
  const endpoint = '**/api/admin/collections/order';
  await page.route(endpoint, (route) =>
    route.fulfill({ status: 500, json: { message: 'Test reorder failure' } }),
  );
  await page
    .getByRole('button', { name: `Reorder ${data.daily.name}`, exact: true })
    .locator('xpath=parent::*')
    .dragTo(grid.locator('tbody tr').first(), {
      targetPosition: { x: 150, y: 2 },
    });
  await expect
    .poll(() => grid.locator('tbody tr strong').allTextContents())
    .toEqual(original);
  await expect(page.getByText('2 selected', { exact: true })).toBeVisible();
  await page.unroute(endpoint);
  await expect(
    page.getByRole('button', { name: 'More Actions', exact: true }),
  ).toBeEnabled();
});
