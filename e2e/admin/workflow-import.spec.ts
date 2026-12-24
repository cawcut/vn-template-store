import { readFileSync } from 'node:fs';
import { test, expect } from '../support/fixtures.js';
import { workflowFixture } from '../support/environment.js';

// workflow-qr.svg encodes VN://template?uuid=<workflowFixture.uuid>, the
// link a CawCut share card carries. The fixture template is made up.
const qrSvg = readFileSync(new URL('../support/workflow-qr.svg', import.meta.url), 'utf8');
const link = `VN://template?uuid=${workflowFixture.uuid}`;

test('imports a Workflow template from a CawCut link and refuses it twice', async ({ adminPage: page }) => {
  await page.goto('/admin/templates');
  await page.getByRole('button', { name: 'Import from CawCut', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: 'Import Workflow template' });
  await dialog.getByRole('textbox', { name: 'Template link' }).fill(link);
  await dialog.getByRole('button', { name: 'Look up', exact: true }).click();
  const preview = dialog.getByRole('region', { name: 'Template preview' });
  await expect(preview.getByRole('heading', { name: workflowFixture.title })).toBeVisible();
  await expect(preview.getByText(workflowFixture.workflowId)).toBeVisible();
  await expect(preview.getByText('5 credits per run')).toBeVisible();
  await expect(preview.getByText('Text 1 · Images 1 · Videos 0')).toBeVisible();

  const imported = page.waitForResponse(
    (response) => response.url().endsWith('/api/admin/templates/import') && response.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  const response = await imported;
  expect(response.status()).toBe(201);
  const template = await response.json();
  expect(template.creation_type).toBe(7);
  expect(template.status).toBe('unlisted');
  expect(template.workflow.public_workflow_id).toBe(workflowFixture.workflowId);
  expect(template.workflow.intro_files).toHaveLength(1);
  await expect(dialog).toBeHidden();

  // The new template opens for editing, with its workflow fields.
  const panel = page.getByRole('dialog', { name: 'Edit Template' });
  await expect(panel.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(workflowFixture.title);
  await expect(panel.getByRole('textbox', { name: 'Workflow ID' })).toHaveValue(workflowFixture.workflowId);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.getByRole('table').getByText(workflowFixture.title)).toBeVisible();

  await page.getByRole('button', { name: 'Import from CawCut', exact: true }).click();
  dialog = page.getByRole('dialog', { name: 'Import Workflow template' });
  await dialog.getByRole('textbox', { name: 'Template link' }).fill(workflowFixture.uuid);
  await dialog.getByRole('button', { name: 'Look up', exact: true }).click();
  await expect(dialog.getByText('This template is already in the store.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Import', exact: true })).toBeDisabled();
});

test('reads the link from a share image QR code', async ({ adminPage: page, context }) => {
  const canvas = await context.newPage();
  await canvas.setContent(`<body style="margin:0;background:#fff">${qrSvg}</body>`);
  const image = await canvas.locator('svg').screenshot();
  await canvas.close();

  await page.goto('/admin/templates');
  await page.getByRole('button', { name: 'Import from CawCut', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Import Workflow template' });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'share.png', mimeType: 'image/png', buffer: image });
  await expect(dialog.getByRole('textbox', { name: 'Template link' })).toHaveValue(link);
  await expect(
    dialog.getByRole('region', { name: 'Template preview' }).getByRole('heading', { name: workflowFixture.title }),
  ).toBeVisible();
});

test('says when a QR code belongs to another store', async ({ adminPage: page }) => {
  await page.goto('/admin/templates');
  await page.getByRole('button', { name: 'Import from CawCut', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Import Workflow template' });
  await dialog
    .getByRole('textbox', { name: 'Template link' })
    .fill(`VN://template?uuid=${workflowFixture.uuid}&host=store.example.com`);
  await dialog.getByRole('button', { name: 'Look up', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('This QR code is from another template store, not from CawCut.');
  await expect(dialog.getByRole('button', { name: 'Import', exact: true })).toBeDisabled();
});

test('adds a Workflow template by hand', async ({ adminPage: page }) => {
  await page.goto('/admin/templates');
  await page.getByRole('button', { name: 'Add Template', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add Template', exact: true });
  await dialog.getByRole('button', { name: /Template Type/ }).first().click();
  await page.getByRole('option', { name: 'Workflow', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Title', exact: true }).fill('Hand-made workflow');
  await dialog.getByRole('textbox', { name: 'Workflow ID' }).fill('wf-e2e-manual');
  await dialog.getByRole('spinbutton', { name: 'Price' }).fill('3');
  await dialog.getByRole('group', { name: 'Outputs' }).getByRole('spinbutton', { name: 'Images' }).fill('1');
  await dialog.locator('input[type=file][accept*="json"]').setInputFiles({
    name: 'inputs.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ inputs: [{ data_type: 'Text' }, { data_type: 'Video' }] })),
  });
  await expect(dialog.getByText('Inputs: Text 1 · Images 0 · Videos 1')).toBeVisible();
  const cover = await (await page.request.get('/files/cover.png')).body();
  await dialog
    .locator('.template-file-field')
    .first()
    .locator('input[type=file]')
    .setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: cover });
  const created = page.waitForResponse(
    (response) => response.url().endsWith('/api/admin/templates/workflow') && response.request().method() === 'POST',
  );
  await expect(dialog.getByRole('button', { name: 'Add', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const template = await response.json();
  expect(template.creation_type).toBe(7);
  expect(template.workflow).toMatchObject({
    public_workflow_id: 'wf-e2e-manual',
    price: 3,
    payment_type: 'credit',
    inputs: { text_count: 1, image_count: 0, video_count: 1 },
    outputs: { text_count: 0, image_count: 1, video_count: 0 },
  });
  expect(template.workflow.workflow_inputs_file_id).not.toBeNull();
});
