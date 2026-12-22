import { test, expect } from '../support/fixtures.js'
import { editCollection } from '../support/actions.js'

test('collection keyword suggests tags and replaces the single keyword', async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const panel = await editCollection(page, data.travel.name)
  const input = panel.getByLabel(/^Keyword/)
  await input.fill('#')
  await expect(
    page.getByRole('option').filter({ hasText: '#journey' })
  ).toBeVisible()
  const inputBox = await input.boundingBox()
  const popupBox = await page.locator('.tag-suggestions').boundingBox()
  expect(Math.abs(inputBox!.width - popupBox!.width)).toBeLessThan(2)
  await page.getByRole('option').filter({ hasText: '#daily' }).click()
  await expect(input).toHaveValue('#daily')
  await input.fill('#jour')
  await expect(
    page.getByRole('option').filter({ hasText: '#journey' })
  ).toBeVisible()
  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(input).toHaveValue('#journey')
  await expect(panel.locator('.admin-input-tag-chip')).toHaveCount(0)
  await input.fill('#')
  await page.screenshot({
    path: 'test-results/screenshots/tags/collection-keyword.png',
  })
  await page.getByRole('option').filter({ hasText: '#daily' }).click()
  await panel
    .getByRole('button', { name: 'Save Changes', exact: true })
    .click()
  await expect(panel).not.toBeVisible()
  const saved = await (await adminApi.get(`/api/admin/collections`)).json()
  expect(
    saved.items.find((item: { id: number }) => item.id === data.travel.id)
      .keyword
  ).toBe('#daily')
  const templates = await (
    await adminApi.get(`/api/admin/collections/${data.travel.id}/templates`)
  ).json()
  expect(templates.total).toBe(6)
})
