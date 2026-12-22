import { test, expect } from '../support/fixtures.js'
import { editCollection } from '../support/actions.js'

test('add panels use stacked labels and show footer actions only for changed drafts', async ({
  adminPage: page,
}) => {
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport)
    for (const [route, entity, field] of [
      ['/admin/categories', 'Category', 'Name'],
      ['/admin/collections', 'Collection', 'Name'],
      ['/admin/templates', 'Template', 'Title'],
    ]) {
      await page.goto(route)
      await page
        .getByRole('button', { name: `Add ${entity}`, exact: true })
        .click()
      const dialog = page.getByRole('dialog', {
        name: `Add ${entity}`,
        exact: true,
      })
      const input = dialog.getByRole('textbox', { name: field, exact: true })
      await expect(input).toBeVisible()
      const label = input.locator('xpath=../label')
      await expect(label).toHaveCSS('font-size', '13px')
      await expect(label).toHaveCSS('color', 'rgb(128, 136, 147)')
      const positions = await input.evaluate((element) => {
        const label = element
          .parentElement!.querySelector('label')!
          .getBoundingClientRect()
        const control = element.getBoundingClientRect()
        return {
          labelBottom: label.bottom,
          inputTop: control.top,
          offset: Math.abs(label.x - control.x),
        }
      })
      expect(positions.labelBottom).toBeLessThanOrEqual(positions.inputTop)
      expect(positions.offset).toBeLessThanOrEqual(1)
      const card = dialog.locator('.category-panel-section').first()
      await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)')
      await expect(card).toHaveCSS('border-radius', '4px')
      await expect(card).toHaveCSS('padding', '16px')
      await expect(dialog.locator('.admin-modal-footer')).toHaveCount(0)
      await input.fill('Draft fixture')
      const footer = dialog.locator('.admin-modal-footer')
      await expect(
        footer.getByRole('button', { name: 'Add', exact: true })
      ).toBeVisible()
      await expect(footer).toBeInViewport()
      const footerBox = (await footer.boundingBox())!
      expect(
        Math.abs(footerBox.y + footerBox.height - viewport.height)
      ).toBeLessThanOrEqual(16)
      await dialog.locator('.admin-modal-body').evaluate((element) => {
        element.scrollTop = element.scrollHeight
      })
      await expect(footer).toBeInViewport()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        )
      ).toBe(true)
      await page.screenshot({
        path: `/tmp/admin-form-${entity.toLowerCase()}-${viewport.width}.png`,
      })
      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
      await expect(dialog).toHaveCount(0)
    }
  }
})

test('edit panels hide unchanged actions and discard cancelled edits', async ({
  adminPage: page,
  data,
}) => {
  const verify = async (
    dialog: ReturnType<typeof page.getByRole>,
    field: string
  ) => {
    const input = dialog.getByRole('textbox', { name: field, exact: true })
    const original = await input.inputValue()
    await expect(dialog.locator('.admin-modal-footer')).toHaveCount(0)
    await input.fill(`${original} revised`)
    await expect(
      dialog.getByRole('button', { name: 'Save Changes', exact: true })
    ).toBeVisible()
    await input.fill(original)
    await expect(dialog.locator('.admin-modal-footer')).toHaveCount(0)
    await input.fill(`${original} discarded`)
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page
      .getByRole('button', { name: /^Actions for / })
      .first()
      .click()
    await page.getByRole('menuitem', { name: 'Edit', exact: true }).click()
    await expect(input).toHaveValue(original)
    await expect(dialog.locator('.admin-modal-footer')).toHaveCount(0)
    await dialog
      .getByRole('button', { name: /^Close (dialog|panel)$/, exact: true })
      .click()
  }
  await verify(await editCollection(page, data.travel.name), 'Name')
  await page.goto('/admin/categories')
  const category = page
    .getByRole('grid', { name: 'Categories', exact: true })
    .locator('tbody tr')
    .first()
  await category.getByRole('button', { name: /^Actions for / }).click()
  await page.getByRole('menuitem', { name: 'Edit', exact: true }).click()
  const categoryDialog = page.getByRole('dialog', {
    name: 'Edit Category',
    exact: true,
  })
  await expect(
    categoryDialog.getByRole('button', {
      name: 'Select templates',
      exact: true,
    })
  ).toBeVisible()
  await verify(categoryDialog, 'Name')
  await page.goto('/admin/templates')
  await page
    .locator('.admin-template-row')
    .first()
    .getByRole('button', { name: /^Actions for / })
    .click()
  await page.getByRole('menuitem', { name: 'Edit', exact: true }).click()
  await verify(
    page.getByRole('dialog', { name: 'Edit Template', exact: true }),
    'Title'
  )
})

test('single-word Add submits category, collection and template forms successfully', async ({
  adminPage: page,
  data,
  adminApi,
}) => {
  const created: Array<[string, number]> = []
  try {
    for (const [route, entity, name] of [
      ['/admin/categories', 'Category', `Panel category ${data.suffix}`],
      ['/admin/collections', 'Collection', `Panel collection ${data.suffix}`],
    ]) {
      await page.goto(route)
      await page
        .getByRole('button', { name: `Add ${entity}`, exact: true })
        .click()
      const dialog = page.getByRole('dialog', {
        name: `Add ${entity}`,
        exact: true,
      })
      await dialog
        .getByRole('textbox', { name: 'Name', exact: true })
        .fill(name)
      if (entity === 'Collection')
        await dialog
          .getByRole('textbox', { name: 'Keyword', exact: true })
          .fill('journey')
      const path = entity === 'Category' ? 'categories' : 'collections'
      const saved = page.waitForResponse(
        (response) =>
          response.url().endsWith(`/api/admin/${path}`) &&
          response.request().method() === 'POST'
      )
      await dialog.getByRole('button', { name: 'Add', exact: true }).click()
      const response = await saved
      expect(response.status()).toBe(201)
      created.push([path, (await response.json()).id])
      await expect(dialog).toHaveCount(0)
      await expect(page.getByText(name, { exact: true })).toBeVisible()
    }
    await page.goto('/admin/templates')
    await page
      .getByRole('button', { name: 'Add Template', exact: true })
      .click()
    const dialog = page.getByRole('dialog', {
      name: 'Add Template',
      exact: true,
    })
    await dialog
      .getByRole('textbox', { name: 'Title', exact: true })
      .fill(`Panel template ${data.suffix}`)
    await expect(
      dialog.getByRole('button', { name: 'Browse VNT file', exact: true })
    ).toBeEnabled()
    const cover = await page.request.get('/files/cover.png')
    const preview = await page.request.get('/files/preview.webm')
    await expect(
      dialog.getByRole('button', { name: 'Import sample.json', exact: true })
    ).toHaveCount(0)
    const fileFields = dialog.locator('.template-file-field')
    await expect(fileFields).toHaveCount(3)
    await fileFields
      .filter({
        has: page.getByRole('button', { name: 'Browse VNT file', exact: true }),
      })
      .locator('input[type=file]')
      .setInputFiles({
        name: 'panel.vnt',
        mimeType: 'application/octet-stream',
        buffer: Buffer.from('Panel test template'),
      })
    await expect(
      dialog.getByRole('button', { name: 'Browse Cover image', exact: true })
    ).toBeVisible()
    await expect(
      dialog.getByRole('button', { name: 'Browse Preview video', exact: true })
    ).toBeVisible()
    await fileFields
      .filter({
        has: page.getByRole('button', {
          name: 'Browse Cover image',
          exact: true,
        }),
      })
      .locator('input[type=file]')
      .setInputFiles({
        name: 'cover.png',
        mimeType: 'image/png',
        buffer: await cover.body(),
      })
    await fileFields
      .filter({
        has: page.getByRole('button', {
          name: 'Browse Preview video',
          exact: true,
        }),
      })
      .locator('input[type=file]')
      .setInputFiles({
        name: 'preview.webm',
        mimeType: 'video/webm',
        buffer: await preview.body(),
      })
    await expect(
      dialog.locator('.template-file-picker .admin-upload-prompt')
    ).toHaveCount(0)
    await expect(
      dialog.getByRole('button', { name: 'Change cover image', exact: true })
    ).toBeVisible()
    await expect(
      dialog.getByRole('button', { name: 'Remove cover image', exact: true })
    ).toBeVisible()
    await expect(
      dialog.locator('.template-file-card-cover .template-file-info')
    ).toContainText(/\d+ × \d+ px/)
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/admin/templates') &&
        response.request().method() === 'POST'
    )
    await dialog.getByRole('button', { name: 'Add', exact: true }).click()
    const response = await saved
    expect(response.status()).toBe(201)
    created.push(['templates', (await response.json()).id])
    await expect(dialog).toHaveCount(0)
    await expect(
      page.getByRole('cell', {
        name: `Panel template ${data.suffix}`,
        exact: true,
      })
    ).toBeVisible()
  } finally {
    for (const [path, id] of created.reverse())
      await adminApi.delete(`/api/admin/${path}/${id}`)
  }
})

test('mixed file drops fill every template slot and keep the first valid file per type', async ({
  adminPage: page,
}) => {
  await page.goto('/admin/templates')
  const cover = await (await page.request.get('/files/cover.png')).body()
  const preview = await (await page.request.get('/files/preview.webm')).body()
  const uploads: string[] = []
  const uploadedNames: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/uploads'))
      uploads.push(request.url())
    if (request.method() === 'POST' && request.url().endsWith('/uploads'))
      uploadedNames.push(request.postDataJSON().file_name)
  })
  for (const targetLabel of ['VNT file', 'Cover image', 'Preview video']) {
    await page
      .getByRole('button', { name: 'Add Template', exact: true })
      .click()
    const dialog = page.getByRole('dialog', {
      name: 'Add Template',
      exact: true,
    })
    const transfer = await page.evaluateHandle(
      ({ cover, preview }) => {
        const transfer = new DataTransfer()
        Object.defineProperty(DataTransferItem.prototype, 'webkitGetAsEntry', {
          configurable: true,
          value: () => ({ isFile: true, isDirectory: false }),
        })
        for (const [name, type, bytes] of [
          ['sample.json', 'application/json', [123, 125]],
          ['empty.vnt', 'application/octet-stream', []],
          ['notes.txt', 'text/plain', [65]],
          ['first.vnt', 'application/octet-stream', [1, 2, 3]],
          ['ignored.vnt', 'application/octet-stream', [4, 5, 6]],
          ['first.png', 'image/png', cover],
          ['ignored.png', 'image/png', cover],
          ['first.webm', 'video/webm', preview],
          ['ignored.webm', 'video/webm', preview],
        ] as Array<[string, string, number[]]>) {
          transfer.items.add(new File([new Uint8Array(bytes)], name, { type }))
        }
        return transfer
      },
      { cover: [...cover], preview: [...preview] }
    )
    const target = dialog
      .locator('.template-file-field')
      .filter({
        has: page.getByRole('button', {
          name: `Upload ${targetLabel}`,
          exact: true,
        }),
      })
      .locator('.template-file-dropzone')
    await target.scrollIntoViewIfNeeded()
    const box = (await target.boundingBox())!
    const event = {
      dataTransfer: transfer,
      clientX: box.x + box.width / 2,
      clientY: box.y + box.height / 2,
    }
    await page.locator('body').dispatchEvent('dragenter', event)
    await target.dispatchEvent('dragenter', event)
    await target.dispatchEvent('dragover', event)
    await target.dispatchEvent('drop', event)
    for (const [kind, format] of [
      ['vnt', 'VNT'],
      ['cover', 'PNG'],
      ['preview', 'WEBM'],
    ]) {
      await expect(
        dialog.locator(`.template-file-card-${kind} .template-file-info`)
      ).toContainText(format)
    }
    await expect(dialog.locator('.admin-upload-dropzone')).toHaveCount(0)
    for (const actions of await dialog
      .locator('.template-file-actions')
      .all()) {
      await expect(actions).toHaveCSS('gap', '16px')
      await expect(
        actions.getByRole('button', { name: /^Remove / })
      ).toHaveAttribute('data-tone', 'destructive')
    }
    await expect(dialog.locator('.template-file-conflict')).toHaveCount(0)
    await expect(dialog.locator('.template-file-errors')).toHaveCount(0)
    await expect(dialog.locator('.admin-upload-prompt')).toHaveCount(0)
    await expect(
      dialog.getByRole('button', { name: 'Add', exact: true })
    ).toBeEnabled()
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
    await transfer.dispose()
  }
  expect(uploads.filter((url) => url.endsWith('/uploads'))).toHaveLength(9)
  expect(uploadedNames).toEqual(
    Array.from({ length: 3 }, () => [
      'first.vnt',
      'first.png',
      'first.webm',
    ]).flat()
  )
})

test('template Publish is a draft, reverting hides actions, and Save updates the list', async ({
  adminPage: page,
  adminApi,
}) => {
  const original = (await (await adminApi.get('/api/admin/templates')).json())
    .items[0]
  let writes = 0
  page.on('request', (request) => {
    if (
      request.method() === 'PATCH' &&
      request.url().endsWith(`/api/admin/templates/${original.id}`)
    )
      writes++
  })
  await page.goto('/admin/templates')
  const openEdit = async () => {
    await page
      .getByRole('button', {
        name: `Actions for ${original.title}`,
        exact: true,
      })
      .click()
    await page.getByRole('menuitem', { name: 'Edit', exact: true }).click()
    return page.getByRole('dialog', { name: 'Edit Template', exact: true })
  }
  try {
    let dialog = await openEdit()
    const publish = dialog.getByRole('switch', { name: 'Publish', exact: true })
    await expect(publish).toBeChecked({ checked: original.status === 'listed' })
    await expect(dialog.locator('.admin-modal-footer')).toHaveCount(0)
    await publish.focus()
    await page.keyboard.press('Space')
    await expect(
      dialog.getByRole('button', { name: 'Save Changes', exact: true })
    ).toBeVisible()
    expect(writes).toBe(0)
    await dialog.getByRole('switch', { name: 'Publish', exact: true }).focus()
    await page.keyboard.press('Space')
    await expect(dialog.locator('.admin-modal-footer')).toHaveCount(0)
    await dialog.getByRole('switch', { name: 'Publish', exact: true }).focus()
    await page.keyboard.press('Space')
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
    expect(writes).toBe(0)
    dialog = await openEdit()
    await expect(
      dialog.getByRole('switch', { name: 'Publish', exact: true })
    ).toBeChecked({ checked: original.status === 'listed' })
    await dialog.getByRole('switch', { name: 'Publish', exact: true }).focus()
    await page.keyboard.press('Space')
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === 'PATCH' &&
        response.url().endsWith(`/api/admin/templates/${original.id}`)
    )
    await dialog
      .getByRole('button', { name: 'Save Changes', exact: true })
      .click()
    const response = await saved
    expect(response.ok()).toBe(true)
    const status = original.status === 'listed' ? 'unlisted' : 'listed'
    expect((await response.json()).status).toBe(status)
    await expect(dialog).not.toBeVisible()
    await expect(
      page.getByRole('switch', {
        name: `Publish ${original.title}`,
        exact: true,
      })
    ).toBeChecked({ checked: status === 'listed' })
    dialog = await openEdit()
    await expect(dialog.locator('.admin-modal-footer')).toHaveCount(0)
    await dialog
      .getByRole('button', { name: /^Close (dialog|panel)$/, exact: true })
      .click()
  } finally {
    await adminApi.patch(`/api/admin/templates/${original.id}`, {
      data: { status: original.status },
    })
  }
})
