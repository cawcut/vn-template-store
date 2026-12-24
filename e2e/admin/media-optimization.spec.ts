import { test, expect } from '../support/fixtures.js'

test('Admin can save media optimization settings', async ({ adminPage: page, adminApi }) => {
  const endpoint = '/api/admin/media-optimization'
  const initial = await (await adminApi.get(endpoint)).json()
  try {
    await page.goto('/admin/settings/media-optimization')
    await expect(page.getByRole('heading', { name: 'Media Optimization', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Media Optimization', exact: true })).toBeVisible()
    await page.getByRole('button', { name: /List cover long edge/ }).click()
    await page.getByRole('option', { name: '480 px', exact: true }).click()
    await page.getByRole('button', { name: /Preview quality/ }).click()
    await page.getByRole('option', { name: 'Keep Original', exact: true }).click()
    await expect(page.getByRole('button', { name: /Preview video long edge/ })).toBeDisabled()
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click()
    await expect(page.getByRole('group', { name: 'Unsaved changes' })).toHaveCount(0)
    const settings = await (await adminApi.get(endpoint)).json()
    expect(settings).toEqual({ ...initial, cover_max_edge: 480, preview_quality: 'original' })
    await page.reload()
    await expect(page.getByRole('button', { name: /Preview quality/ })).toContainText('Keep Original')
  } finally {
    expect((await adminApi.put(endpoint, { data: initial })).ok()).toBe(true)
  }
})
