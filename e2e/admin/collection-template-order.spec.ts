import { test, expect } from '../support/fixtures.js';
import { collectionRow } from '../support/actions.js';

const templateRows = (page: Parameters<typeof collectionRow>[0]) =>
  page
    .getByRole('region', { name: 'Templates table', exact: true })
    .locator('tbody tr');

test('collection contents save immediately when a grip is dragged', async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  await page.goto(`/admin/collections/${data.travel.id}/templates`);
  await page.getByRole('button', { name: /Rows per page/ }).click();
  await page.getByRole('option', { name: '100', exact: true }).click();
  const rows = templateRows(page);
  await expect(rows).toHaveCount(30);
  const target = rows.filter({ hasText: 'Journey 28' });
  const box = (await target.boundingBox())!;
  const saved = page.waitForResponse(
    (response) =>
      response
        .url()
        .endsWith(`/api/admin/collections/${data.travel.id}/sort`) &&
      response.request().method() === 'PUT',
  );
  await page
    .getByRole('button', { name: 'Reorder Journey 30', exact: true })
    .locator('xpath=parent::*')
    .dragTo(target, { targetPosition: { x: 150, y: box.height - 2 } });
  expect((await saved).status()).toBe(204);
  await expect(rows.nth(2)).toContainText('Journey 30');
  const result = (
    await (
      await adminApi.get(
        `/api/admin/collections/${data.travel.id}/templates?page_size=100`,
      )
    ).json()
  ).items;
  expect(
    result.slice(0, 3).map((item: { title: string }) => item.title),
  ).toEqual(['Journey 29', 'Journey 28', 'Journey 30']);
  expect(result.every((item: { sorted: boolean }) => item.sorted)).toBe(true);
});

test('collection template multi-selection moves a stable group', async ({
  adminPage: page,
  data,
}) => {
  await collectionRow(page, data.daily.name)
    .getByRole('button', { name: /templates in/ })
    .click();
  const rows = templateRows(page);
  await expect(rows).toHaveCount(6);
  for (const name of ['Journey 32', 'Journey 34'])
    await rows
      .filter({ hasText: name })
      .getByRole('checkbox')
      .locator('xpath=ancestor::label[1]')
      .click();
  await page
    .getByRole('button', { name: 'Reorder Journey 32', exact: true })
    .locator('xpath=parent::*')
    .dragTo(rows.filter({ hasText: 'Journey 36' }), {
      targetPosition: { x: 150, y: 2 },
    });
  await expect
    .poll(async () => (await rows.allTextContents()).slice(0, 2).join(' '))
    .toMatch(/Journey 34.*Journey 32/);
});

test('keyboard drag exposes an operable reorder path', async ({
  adminPage: page,
  data,
}, testInfo) => {
  const handle = collectionRow(page, data.third.name).getByRole('button', {
    name: `Reorder ${data.third.name}`,
    exact: true,
  });
  await expect(async () => {
    await handle.focus();
    await expect(handle).toBeFocused({ timeout: 500 });
  }).toPass();
  await page.keyboard.press('Space');
  await testInfo.attach('keyboard-drag-start', {
    body: await page.locator('body').ariaSnapshot(),
    contentType: 'text/plain',
  });
  await expect(page.locator('[data-dragging=true]')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  const response = page.waitForResponse(
    (result) => result.url().endsWith('/api/admin/collections/order'),
    { timeout: 5000 },
  );
  await page.keyboard.press('Enter');
  expect((await response).status()).toBe(200);
});

test('collection uses the shared template list for search, edits, bulk tags and details', async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  await page.goto(`/admin/collections/${data.daily.id}/templates`);
  const rows = page.locator('.admin-template-row');
  await expect(rows).toHaveCount(6);
  await expect(
    page
      .getByRole('columnheader')
      .filter({ hasText: /Category|Publish|Created/ }),
  ).toHaveCount(3);
  const first = rows.filter({ hasText: 'Journey 36' });
  const editedId = await first.getAttribute('data-key');
  await first.getByRole('button', { name: 'Actions for Journey 36' }).click();
  await page.getByRole('menuitem', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Template' });
  await edit
    .getByRole('textbox', { name: 'Title', exact: true })
    .fill('Updated Journey');
  await edit.getByRole('button', { name: 'Save Changes' }).click();
  await expect(edit).toHaveCount(0);
  await expect(rows.filter({ hasText: 'Updated Journey' })).toBeVisible();
  const search = page.getByRole('searchbox', {
    name: 'Search templates',
    exact: true,
  });
  await search.fill('Updated Journey');
  await search.press('Enter');
  await expect(rows).toHaveCount(1);
  await rows.getByRole('button', {name:'Actions for Updated Journey'}).click();
  await page.getByRole('menuitem', {name:'Preview',exact:true}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page
    .getByRole('button', { name: 'Close template details', exact: true })
    .click();
  await expect(page.locator('.showcase-overlay')).toHaveCount(0);
  await expect(rows.getByRole('button', {name:'Actions for Updated Journey',exact:true})).toBeFocused();
  await expect(search).toHaveValue('Updated Journey');
  const selection = rows.getByRole('checkbox');
  await selection.locator('xpath=ancestor::label[1]').click();
  await expect(selection).toBeChecked();
  await page.getByRole('button', { name: 'More Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Tags', exact: true }).click();
  const tags = page.getByRole('dialog', { name: 'Change Tags' });
  await tags.getByRole('button', { name: /Action/ }).click();
  await page
    .getByRole('option', { name: 'Replace All Tags', exact: true })
    .click();
  await tags.getByRole('button', { name: 'Apply Changes' }).click();
  await expect(tags).toHaveCount(0);
  await expect(rows).toHaveCount(0);
  await expect(
    page.getByText("We Couldn't Find a Match", { exact: true }),
  ).toBeVisible();
  await adminApi.patch(`/api/admin/templates/${editedId}`, {
    data: { title: 'Journey 36', tags: ['daily'] },
  });
});

test('collection shared list supports narrow layout, keyboard selection, drag and refresh', async ({
  adminPage: page,
  data,
}) => {
  await page.goto(`/admin/collections/${data.daily.id}/templates`);
  const rows = page.locator('.admin-template-row');
  await expect(rows).toHaveCount(6);
  const saved = page.waitForResponse((response) => response.request().method() === 'PUT' && response.url().endsWith(`/collections/${data.daily.id}/sort`));
  await rows
    .filter({ hasText: 'Journey 32' })
    .dragTo(rows.filter({ hasText: 'Journey 36' }));
  await expect
    .poll(async () => (await rows.allTextContents())[0])
    .toContain('Journey 32');
  await page.setViewportSize({ width: 390, height: 844 });
  const checkbox = rows.first().getByRole('checkbox');
  await checkbox.focus();
  await page.keyboard.press('Space');
  await expect(page.getByText('1 selected', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'More Actions', exact: true }),
  ).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: '/tmp/collection-template-shared-mobile.png' });
  expect((await saved).ok()).toBeTruthy();
  await page.reload();
  await expect(rows).toHaveCount(6);
  await expect(rows.first()).toContainText('Journey 32');
});
