import { mkdirSync } from 'node:fs'
import { test, expect, login } from '../support/fixtures.js'

test('tag suggestions defer template requests, support keyboard, empty state and normal search', async ({
  page,
}) => {
  await page.goto('/')
  const input = page.locator('.showcase-search input')
  await expect(input).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.screenshot({
    path: 'test-results/screenshots/tags/search-placeholder.png',
  })
  const requests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/public/templates'))
      requests.push(request.url())
  })
  await input.fill('#')
  await expect(page.getByRole('status', { name: 'Loading tags' })).toBeVisible()
  await expect(
    page.getByRole('option').filter({ hasText: '#journey' })
  ).toBeVisible()
  mkdirSync('test-results/screenshots/tags', { recursive: true })
  await page.screenshot({ path: 'test-results/screenshots/tags/public-tags.png' })
  expect(requests).toHaveLength(0)
  await input.fill('#missingtag')
  await expect(page.getByText('No Results', { exact: true })).toBeVisible()
  expect(requests).toHaveLength(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await input.fill('#jour')
  await expect(
    page.getByRole('option').filter({ hasText: '#journey' })
  ).toBeVisible()
  const box = await page.locator('.tag-suggestions').boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(390)
  await page.screenshot({ path: 'test-results/screenshots/tags/mobile-tags.png' })
  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(page).toHaveURL(/\/tag\//)
  await expect.poll(() => requests.length).toBeGreaterThan(0)
  await page.goto('/')
  await page.getByRole('searchbox').fill('#daily')
  await page.getByRole('option').filter({ hasText: '#daily' }).click()
  await expect(page).toHaveURL(/\/tag\//)
  await page.goto('/')
  await page.getByRole('searchbox').fill('Journey')
  await expect(page.getByRole('searchbox')).toHaveValue('Journey')
  await expect(page.locator('.showcase-card').first()).toContainText('Journey')
})

test('admin tag input prefixes new tags and selects existing tags without duplicates', async ({
  page,
}) => {
  await login(page)
  await page.goto('/admin/templates')
  await page
    .getByRole('button', { name: 'Actions for Journey 36', exact: true })
    .click()
  await page.getByRole('menuitem', { name: 'Edit', exact: true }).click()
  const input = page.locator('.admin-input-tag input').first()
  await expect(input).toBeVisible()
  await input.fill('NewTag')
  await input.press('Enter')
  await expect(
    page.locator('.admin-input-tag-chip').filter({ hasText: '#NewTag' })
  ).toHaveCount(1)
  await input.fill('#')
  await expect(
    page.getByRole('option').filter({ hasText: '#daily' }).getByLabel('Added')
  ).toBeVisible()
  await page.screenshot({ path: 'test-results/screenshots/tags/admin-tags.png' })
  await input.fill('#jour')
  await page.getByRole('option').filter({ hasText: '#journey' }).click()
  await expect(
    page.locator('.admin-input-tag-chip').filter({ hasText: '#journey' })
  ).toHaveCount(1)
  await expect(input).toHaveValue('')
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/admin/templates/36') &&
      response.request().method() === 'PATCH'
  )
  await page
    .getByRole('button', { name: 'Save Changes', exact: true })
    .click()
  expect((await saved).ok()).toBeTruthy()
  const detail = await page.request.get('/api/admin/templates/36')
  expect((await detail.json()).tags).toEqual(
    expect.arrayContaining(['#NewTag', '#journey'])
  )
})

test('hashtag Enter without a selected suggestion searches the typed tag', async ({
  page,
}) => {
  await page.goto('/')
  const input = page.locator('.showcase-search input')
  await input.fill('#journey')
  await input.press('Enter')
  await expect(page).toHaveURL(/\/tag\//)
  await expect(page.locator('.showcase-card').first()).toBeVisible()
})
