import { test, expect } from '../support/fixtures.js'

test('media options are managed by the deployment rather than Admin', async ({ adminPage: page, adminApi }) => {
  await page.goto('/admin/settings/media-optimization')
  await expect(page.getByRole('heading', { name: 'General', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Media Optimization', exact: true })).toHaveCount(0)
  const endpoint = '/api/admin/media-optimization'
  expect((await adminApi.get(endpoint)).status()).toBe(404)
  expect((await adminApi.put(endpoint, { data: { preview_quality: 'original' } })).status()).toBe(404)
})
