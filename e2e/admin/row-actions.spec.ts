import { test, expect } from '../support/fixtures.js';

test('row clicks edit while selection, switches and menus stay independent', async ({ adminPage: page }) => {
  for (const [route, entity] of [
    ['/admin/categories', 'Category'],
    ['/admin/collections', 'Collection'],
    ['/admin/templates', 'Template'],
  ]) {
    await page.goto(route);
    const row = page.locator('tbody tr').first();
    await expect(row).toBeVisible();
    const checkbox = row.getByRole('checkbox');
    await checkbox.locator('xpath=ancestor::label[1]').click();
    await expect(checkbox).toBeChecked();
    await expect(page.getByRole('dialog', { name: /^Edit / })).toHaveCount(0);
    await checkbox.locator('xpath=ancestor::label[1]').click();
    const toggle = row.getByRole('switch').first();
    await toggle.locator('xpath=ancestor::label[1]').click();
    await expect(page.getByRole('dialog', { name: /^Edit / })).toHaveCount(0);
    await toggle.locator('xpath=ancestor::label[1]').click();
    await row.getByRole('button', { name: /^Actions for/ }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expect(page.getByRole('dialog', { name: /^Edit / })).toHaveCount(0);
    await page.keyboard.press('Escape');
    // Text and unused cell space share the same default edit action.
    if (entity === 'Template') await row.locator('td').nth(2).click();
    else await row.locator('strong').first().click();
    await expect(page.getByRole('dialog', { name: `Edit ${entity}`, exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
  }
});
