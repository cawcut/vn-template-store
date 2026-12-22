import { clickBulkAction, dragCollectionBefore } from '../support/actions.js';
import { test, expect } from '../support/fixtures.js';
import {
  collectionRow,
  clickSwitch,
  editCollection,
  imageFile,
  setImageFiles,
  selectRow,
} from '../support/actions.js';

const fail = {
  status: 503,
  contentType: 'application/json',
  body: JSON.stringify({
    error: 'simulated_failure',
    message: 'Simulated update failure',
  }),
};

test('list request errors show Retry instead of an empty-state prompt', async ({
  adminPage: page,
  data,
}) => {
  await page.route('**/api/admin/collections', (route) =>
    route.request().method() === 'GET' ? route.fulfill(fail) : route.continue(),
  );
  await page.reload();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Could not reload the list' }),
  ).toBeVisible();
  await expect(
    page.getByText('No Collections Yet', { exact: true }),
  ).toHaveCount(0);
  await page.unroute('**/api/admin/collections');
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(collectionRow(page, data.travel.name)).toBeVisible();
});

test('failed switch updates roll back and keep authoritative data intact', async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const row = collectionRow(page, data.travel.name);
  await page.route(`**/api/admin/collections/${data.travel.id}`, (route) =>
    route.fulfill(fail),
  );
  const response = page.waitForResponse((result) =>
    result.url().endsWith(`/api/admin/collections/${data.travel.id}`),
  );
  await clickSwitch(row, `Publish ${data.travel.name}`);
  await expect(
    row.getByRole('switch', {
      name: `Publish ${data.travel.name}`,
      exact: true,
    }),
  ).not.toBeChecked();
  expect((await response).status()).toBe(503);
  await expect(
    row.getByRole('switch', {
      name: `Publish ${data.travel.name}`,
      exact: true,
    }),
  ).toBeChecked();
  await expect(
    page.getByText('Simulated update failure', { exact: true }).first(),
  ).toBeVisible();
  const items = await (await adminApi.get('/api/admin/collections')).json();
  expect(
    items.items.find((item: { id: number }) => item.id === data.travel.id)
      .visible,
  ).toBe(true);
});

test('batch controls lock while a mutation is in flight', async ({
  adminPage: page,
  data,
}) => {
  await selectRow(page, data.travel.name);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/admin/collections/bulk', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await clickBulkAction(page, 'Unpublish');
    await expect(
      page.getByRole('button', { name: 'More Actions', exact: true }),
    ).toBeDisabled();
    await expect(
      collectionRow(page, data.travel.name).getByRole('checkbox'),
    ).toBeDisabled();
  } finally {
    release();
  }
  await expect(
    page.getByRole('group', { name: 'Selected item actions' }),
  ).toHaveCount(0);
});

test('upload failure keeps the draft and permits retry without closing the editor', async ({
  adminPage: page,
  data,
}) => {
  const panel = await editCollection(page, data.daily.name);
  const field = panel.getByRole('group', {
    name: 'Banner Image',
    exact: true,
  });
  await setImageFiles(field, await imageFile(page));
  await panel
    .getByRole('textbox', { name: 'Description', exact: true })
    .fill('Keep this draft.');
  await page.route('**/api/admin/uploads', (route) => route.fulfill(fail));
  await panel
    .getByRole('button', { name: 'Save Changes', exact: true })
    .click();
  await expect(page.getByRole('region', { name: 'Notifications' })).toContainText('Simulated update failure');
  await expect(
    panel.getByRole('textbox', { name: 'Description', exact: true }),
  ).toHaveValue('Keep this draft.');
  await page
    .getByRole('button', { name: 'Dismiss notification', exact: true })
    .click();
  await page.unroute('**/api/admin/uploads');
  await panel
    .getByRole('button', { name: 'Save Changes', exact: true })
    .click();
  await expect(panel).not.toBeVisible();
});

test('a successful create followed by failed refresh is not submitted twice', async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  let failRefresh = false;
  let posts = 0;
  await page.route('**/api/admin/collections', (route) => {
    if (route.request().method() === 'POST') posts++;
    if (route.request().method() === 'GET' && failRefresh) {
      failRefresh = false;
      return route.fulfill(fail);
    }
    return route.continue();
  });
  await page
    .getByRole('button', { name: 'Add Collection', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Add Collection',
    exact: true,
  });
  const name = `Refresh ${data.suffix}`;
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
  await dialog
    .getByRole('textbox', { name: 'Keyword', exact: true })
    .fill('journey');
  failRefresh = true;
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/admin/collections') &&
      response.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  data.track((await (await saved).json()).id);
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Could not reload' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(collectionRow(page, name)).toBeVisible();
  expect(posts).toBe(1);
  const items = await (await adminApi.get('/api/admin/collections')).json();
  expect(
    items.items.filter((item: { name: string }) => item.name === name),
  ).toHaveLength(1);
});

test('anonymous visitors are redirected away from collection administration', async ({
  page,
}) => {
  await page.goto('/admin/collections');
  await expect(page).toHaveURL(/\/login/);
  await expect(
    page.getByRole('button', { name: 'Sign In', exact: true }),
  ).toBeVisible();
});

test('failed optimistic reordering restores the original order and keeps selection', async ({
  adminPage: page,
  data,
}) => {
  const names = async () =>
    page
      .getByRole('grid', { name: 'Collections', exact: true })
      .locator('tbody tr strong')
      .allTextContents();
  const original = await names();
  await selectRow(page, data.third.name);
  await page.route('**/api/admin/collections/order', (route) =>
    route.fulfill(fail),
  );
  const response = page.waitForResponse((result) =>
    result.url().endsWith('/api/admin/collections/order'),
  );
  await dragCollectionBefore(page, data.third.name, data.travel.name);
  expect((await response).status()).toBe(503);
  await expect.poll(names).toEqual(original);
  await expect(
    collectionRow(page, data.third.name).getByRole('checkbox'),
  ).toBeChecked();
});

test('rapid switch reversal cancels the pending write', async ({
  adminPage: page,
  data,
}) => {
  let writes = 0;
  page.on('request', (request) => {
    if (
      request.method() === 'PATCH' &&
      request.url().endsWith(`/api/admin/collections/${data.travel.id}`)
    )
      writes++;
  });
  const row = collectionRow(page, data.travel.name);
  await clickSwitch(row, `Publish ${data.travel.name}`);
  await clickSwitch(row, `Publish ${data.travel.name}`);
  await page.waitForTimeout(500); // Observe the switch's full 400 ms debounce window.
  expect(writes).toBe(0);
  await expect(
    row.getByRole('switch', {
      name: `Publish ${data.travel.name}`,
      exact: true,
    }),
  ).toBeChecked();
});

test('error notification leaves the save retry action unobstructed', async ({
  adminPage: page,
  data,
}, testInfo) => {
  const panel = await editCollection(page, data.travel.name);
  await panel
    .getByRole('textbox', { name: 'Description', exact: true })
    .fill('Retry after a failed save.');
  await page.route(`**/api/admin/collections/${data.travel.id}`, (route) =>
    route.fulfill(fail),
  );
  const save = panel.getByRole('button', {
    name: 'Save Changes',
    exact: true,
  });
  await save.click();
  await expect(
    page.getByRole('region', { name: 'Notifications' }),
  ).toBeVisible();
  await expect(save).toBeEnabled();
  const clickable = await save.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(
      box.x + box.width / 2,
      box.y + box.height / 2,
    );
    return hit !== null && element.contains(hit);
  });
  await page.screenshot({
    path: testInfo.outputPath('toast-save-overlap.png'),
  });
  expect(clickable, 'Error feedback must not cover the Save/Retry button').toBe(
    true,
  );
});
