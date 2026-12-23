import { test, expect } from '../support/fixtures.js'
import { apiURL } from '../support/environment.js'

test('the Admin editor updates the Korean detail URL and published sitemap', async ({ adminPage, adminApi, request, page }) => {
  const id = 36
  const endpoint = `/api/admin/templates/${id}`
  const before = await (await adminApi.get(endpoint)).json()
  const previous = await (await request.get(apiURL + `/api/public/templates/${id}`)).json()
  const originalSlug = before.slug ?? decodeURIComponent(previous.path.split('/')[2])
  const title = '스트리트 스냅'
  const slug = '스트리트-스냅'
  const expectedPath = `/detail/${encodeURIComponent(slug)}/${id}`

  try {
    await adminPage.goto(`/admin/templates/${id}/edit`)
    const dialog = adminPage.getByRole('dialog', { name: 'Edit Template', exact: true })
    const field = dialog.getByRole('textbox', { name: 'URL slug', exact: true })
    await expect(field).toHaveValue(originalSlug)
    await dialog.getByRole('textbox', { name: 'Title', exact: true }).fill(title)
    await expect(field).toHaveValue(slug)
    await field.fill('manual-slug')
    await dialog.getByRole('button', { name: 'Use current title', exact: true }).click()
    await expect(field).toHaveValue(slug)
    await dialog.getByRole('button', { name: 'Save Changes', exact: true }).click()
    await expect(dialog).toBeHidden()

    const current = await (await request.get(apiURL + `/api/public/templates/${id}`)).json()
    expect(current.path).toBe(expectedPath)
    expect((await request.get(apiURL + previous.path, { maxRedirects: 0 })).status()).toBe(404)
    await expect.poll(async () => (await request.get(apiURL + expectedPath)).status()).toBe(200)
    await expect.poll(async () => {
      const sitemap = await (await request.get(apiURL + '/sitemap.xml')).text()
      return sitemap.includes(expectedPath) && !sitemap.includes(previous.path + '</loc>')
    }).toBe(true)
    await expect.poll(async () => {
      const home = await (await request.get(apiURL + '/')).text()
      return home.includes(`href="${expectedPath}"`) && !home.includes(`href="${previous.path}"`)
    }).toBe(true)
    await page.goto(previous.path)
    await expect(page.getByRole('heading', { name: 'Template Not Found', exact: true })).toBeVisible()

    await adminPage.goto(`/admin/templates/${id}/edit`)
    await field.fill('나만의-슬러그')
    await dialog.getByRole('textbox', { name: 'Title', exact: true }).fill('다른 제목')
    await expect(field).toHaveValue('나만의-슬러그')
    await dialog.getByRole('button', { name: 'Save Changes', exact: true }).click()
    await expect(dialog).toBeHidden()
    expect((await (await adminApi.get(endpoint)).json()).slug).toBe('나만의-슬러그')
  } finally {
    const restored = await adminApi.patch(endpoint, { data: { title: before.title, slug: originalSlug } })
    expect(restored.ok()).toBe(true)
  }
})
