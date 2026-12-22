import { test, expect } from '../support/fixtures.js';

test('collections search and each filter hide the drag column and all ordering actions, clearing restores them', async ({
  adminPage: page,
  data,
}) => {
  const grid = page.getByRole('grid', { name: 'Collections', exact: true });
  const filter = async (name: string, option: string) => {
    await page
      .getByRole('button', { name: `Filter by ${name}`, exact: true })
      .click();
    await page.getByRole('option', { name: option, exact: true }).click();
  };
  const blocked = async () => {
    await expect(grid.locator('thead .admin-order-column')).toHaveCount(0);
    await expect(grid.getByRole('button', { name: /^Reorder / })).toHaveCount(
      0,
    );
    expect(await grid.locator('tbody tr[draggable=true]').count()).toBe(0);
    await grid
      .locator('tbody tr')
      .first()
      .getByRole('checkbox')
      .locator('xpath=ancestor::label[1]')
      .click();
    const bar = page.getByRole('group', { name: 'Selected item actions' });
    await expect(
      bar.getByRole('button', { name: 'Sort', exact: true }),
    ).toHaveCount(0);
    await bar
      .getByRole('button', { name: 'More Actions', exact: true })
      .click();
    await expect(page.getByRole('menuitem', { name: /^Move to / })).toHaveCount(
      0,
    );
    await expect(
      bar.getByRole('button', { name: 'Publish', exact: true }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await bar
      .getByRole('button', { name: 'Clear Selection', exact: true })
      .click();
  };
  await expect(grid.locator('thead .admin-order-column')).toBeVisible();
  const search = page.getByRole('searchbox', {
    name: 'Search collections',
    exact: true,
  });
  await search.fill(data.travel.name);
  await search.press('Enter');
  await expect(grid.locator('tbody tr')).toHaveCount(1);
  await blocked();
  await search.clear();
  await search.press('Enter');
  await expect(grid.locator('thead .admin-order-column')).toBeVisible();
  await filter('status', 'Published');
  await blocked();
  await filter('status', 'All');
  await filter('hot', 'Hot');
  await blocked();
  await filter('hot', 'All');
  await expect(grid.locator('thead .admin-order-column')).toBeVisible();
});

test('category search and collection-template search/status/category filters block sorting and restore on reset', async ({
  adminPage: page,
  data,
}) => {
  await page.goto('/admin/categories');
  const categoryGrid = page.getByRole('grid', {
    name: 'Categories',
    exact: true,
  });
  const categoryName = await categoryGrid
    .locator('tbody tr strong')
    .first()
    .textContent();
  const categorySearch = page.getByRole('searchbox', {
    name: 'Search categories',
    exact: true,
  });
  await categorySearch.fill(categoryName!);
  await categorySearch.press('Enter');
  await expect(categoryGrid.locator('thead .admin-order-column')).toHaveCount(
    0,
  );
  await categoryGrid
    .locator('tbody tr')
    .first()
    .getByRole('checkbox')
    .locator('xpath=ancestor::label[1]')
    .click();
  await expect(
    page
      .getByRole('group', { name: 'Selected category actions' })
      .getByRole('button', { name: 'Sort', exact: true }),
  ).toHaveCount(0);
  await categorySearch.clear();
  await categorySearch.press('Enter');
  await expect(categoryGrid.locator('thead .admin-order-column')).toBeVisible();
  await page.goto(`/admin/collections/${data.travel.id}/templates`);
  const table = page.getByRole('table');
  const blocked = async () => {
    await expect(table.locator('thead .admin-order-column')).toHaveCount(0);
    await expect(table.getByRole('button', { name: /^Reorder / })).toHaveCount(
      0,
    );
    expect(await table.locator('tbody tr[draggable=true]').count()).toBe(0);
    if (!(await table.locator('tbody tr').count())) return;
    await table
      .locator('tbody tr')
      .first()
      .getByRole('checkbox')
      .locator('xpath=ancestor::label[1]')
      .click();
    const bar = page.getByRole('group', { name: 'Selected template actions' });
    await expect(
      bar.getByRole('button', { name: 'Sort', exact: true }),
    ).toHaveCount(0);
    await bar
      .getByRole('button', { name: 'More Actions', exact: true })
      .click();
    await expect(page.getByRole('menuitem', { name: /^Move to / })).toHaveCount(
      0,
    );
    await page.keyboard.press('Escape');
    await bar
      .getByRole('button', { name: 'Clear Selection', exact: true })
      .click();
  };
  const search = page.getByRole('searchbox', {
    name: 'Search templates',
    exact: true,
  });
  await search.fill('Journey 30');
  await search.press('Enter');
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await blocked();
  await search.clear();
  await search.press('Enter');
  await expect(table.locator('thead .admin-order-column')).toBeVisible();
  await page
    .getByRole('button', { name: 'Filter by status', exact: true })
    .click();
  await page.getByRole('option', { name: 'Published', exact: true }).click();
  await expect(table.locator('tbody tr').first()).toBeVisible();
  await blocked();
  await page
    .getByRole('button', { name: 'Filter by status', exact: true })
    .click();
  await page.getByRole('option', { name: 'All', exact: true }).click();
  await expect(table.locator('thead .admin-order-column')).toBeVisible();
  await page
    .getByRole('button', { name: 'Filter by category', exact: true })
    .click();
  await page.getByRole('option', { name: 'Lifestyle', exact: true }).click();
  await expect(table.locator('tbody tr').first()).toBeVisible();
  await blocked();
  await page
    .getByRole('button', { name: 'Filter by category', exact: true })
    .click();
  await page.getByRole('option', { name: 'All', exact: true }).click();
  await expect(table.locator('thead .admin-order-column')).toBeVisible();
});
