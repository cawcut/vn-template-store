import { expect, type Locator, type Page } from '@playwright/test'

export function collectionRow(page: Page, name: string) {
  return page
    .getByRole('grid', { name: 'Collections', exact: true })
    .getByRole('row')
    .filter({ has: page.getByText(name, { exact: true }) })
}
export async function selectRow(page: Page, name: string) {
  const checkbox = collectionRow(page, name).getByRole('checkbox')
  await checkbox.locator('xpath=ancestor::label[1]').click()
  await expect(checkbox).toBeChecked()
}
export async function clickSwitch(scope: Locator, name: string) {
  const input = scope.getByRole('switch', { name, exact: true })
  await input.locator('xpath=ancestor::label[1]').click()
}
export async function editCollection(page: Page, name: string) {
  await collectionRow(page, name)
    .getByRole('button', { name: `Actions for ${name}` })
    .click()
  await page.getByRole('menuitem', { name: 'Edit', exact: true }).click()
  const panel = page.getByRole('dialog', {
    name: 'Edit Collection',
    exact: true,
  })
  await expect(panel).toBeVisible()
  return panel
}
export async function chooseOption(page: Page, name: string, option: string) {
  await page.getByRole('button', { name, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}
export async function orderNames(page: Page) {
  return collectionRowNames(page)
}
async function collectionRowNames(page: Page) {
  return page
    .getByRole('grid', { name: 'Collections', exact: true })
    .locator('tbody tr strong')
    .allTextContents()
}
export async function imageFile(page: Page, name = 'cover.png') {
  const response = await page.request.get('/files/cover.png')
  expect(response.ok()).toBeTruthy()
  return { name, mimeType: 'image/png', buffer: await response.body() }
}

export async function setImageFiles(
  field: Locator,
  files: Parameters<Locator['setInputFiles']>[0]
) {
  await expect(
    field.getByRole('button', {
      name: /^(Choose Image|Change .+)$/,
    })
  ).toBeEnabled()
  await field.locator('input[type=file]').setInputFiles(files)
}

export async function clickBulkAction(page: Page, name: string) {
  const bar = page.locator('.template-bulk-actions');
  const inline = bar.getByRole('button', {name, exact: true});
  if (await inline.count()) await inline.click();
  else {
    await bar.getByRole('button', {name: 'More Actions', exact: true}).click();
    await page.getByRole('menuitem', {name, exact: true}).click();
  }
}

export async function dragCollectionBefore(page: Page, sourceName: string, targetName: string) {
  const source = await collectionRow(page, sourceName).locator('.admin-sort-pointer-handle').boundingBox();
  const target = await collectionRow(page, targetName).boundingBox();
  expect(source).not.toBeNull(); expect(target).not.toBeNull();
  await page.mouse.move(source!.x + source!.width / 2, source!.y + source!.height / 2);
  await page.mouse.down();
  await page.mouse.move(target!.x + 80, target!.y + 2, { steps: 12 });
  await page.mouse.up();
}
