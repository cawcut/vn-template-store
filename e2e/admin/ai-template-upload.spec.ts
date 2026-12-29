import { test, expect } from '../support/fixtures.js';

for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
test(`admin uploads an AI ZIP and shows its type when editing at ${viewport.width}px`, async ({ adminPage: page, adminApi, data }) => {
  await page.setViewportSize(viewport);
  await page.goto('/admin/templates');
  await page.getByRole('button', { name: 'Add Template', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add Template', exact: true });
  await dialog.getByRole('button', { name: /Template Type/ }).click();
  await page.getByRole('option', { name: 'VN AI', exact: true }).click();
  const title = `AI upload ${data.suffix}`;
  await dialog.getByRole('textbox', { name: 'Title', exact: true }).fill(title);
  const cover = await (await page.request.get('/files/cover.png')).body();
  await dialog.locator('.template-file-field').nth(0).locator('input[type=file]').setInputFiles({ name: 'effect.zip', mimeType: 'application/zip', buffer: Buffer.from('AI ZIP') });
  await dialog.locator('.template-file-field').nth(1).locator('input[type=file]').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: cover });
  const add = dialog.getByRole('button', { name: 'Add', exact: true });
  await expect(add).toBeEnabled();
  const result = page.waitForResponse(response => response.url().endsWith('/api/admin/templates') && response.request().method() === 'POST');
  await add.click();
  const response = await result;
  expect(response.status()).toBe(201);
  const item = await response.json();
  expect(item.creation_type).toBe(5);
  try {
    await expect(dialog).not.toBeVisible();
    await page.getByRole('button', { name: `Actions for ${title}`, exact: true }).click();
    await page.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Edit Template', exact: true }).getByRole('button', { name: /Template Type/ })).toContainText('VN AI');
  } finally {
    await adminApi.delete(`/api/admin/templates/${item.id}`);
  }
});

}
