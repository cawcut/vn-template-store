import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect } from '../support/fixtures.js';
import { workflowFixture } from '../support/environment.js';

// workflow-qr.svg encodes VN://template?uuid=<workflowFixture.uuid>, the
// link a CawCut share card carries. The fixture template is made up.
const qrSvg = readFileSync(new URL('../support/workflow-qr.svg', import.meta.url), 'utf8');
const link = `VN://template?uuid=${workflowFixture.uuid}`;

// Opens Add Template with the Workflow type chosen.
async function addWorkflow(page: Page) {
  await page.goto('/admin/templates');
  await page.getByRole('button', { name: 'Add Template', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add Template', exact: true });
  await dialog.getByRole('button', { name: /Template Type/ }).first().click();
  await page.getByRole('option', { name: 'Workflow', exact: true }).click();
  return dialog;
}

test('adds a Workflow template from a CawCut link, then refuses it twice', async ({ adminPage: page }) => {
  let dialog = await addWorkflow(page);
  await expect(dialog.getByText('Cover Image')).toHaveCount(0);
  await expect(dialog.getByRole('textbox', { name: 'Title', exact: true })).toBeDisabled();
  await dialog.getByRole('textbox', { name: 'Template link' }).fill(link);
  await dialog.getByRole('button', { name: 'Look up', exact: true }).click();
  await expect(dialog.getByText(`uuid ${workflowFixture.uuid}`)).toBeVisible();
  await expect(dialog.getByText(workflowFixture.workflowId)).toBeVisible();
  await expect(dialog.getByText('5 credits per run')).toBeVisible();
  await expect(dialog.getByText('Text 1 · Images 1 · Videos 0')).toBeVisible();
  const title = dialog.getByRole('textbox', { name: 'Title', exact: true });
  await expect(title).toHaveValue(workflowFixture.title);
  await dialog.screenshot({ path: 'test-results/screenshots/workflow-source.png' });
  await title.fill('Story time');

  const imported = page.waitForResponse(
    (response) => response.url().endsWith('/api/admin/templates/import') && response.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  const response = await imported;
  expect(response.status()).toBe(201);
  const template = await response.json();
  expect(template.creation_type).toBe(7);
  expect(template.title).toBe('Story time');
  expect(template.status).toBe('listed');
  expect(template.workflow.public_workflow_id).toBe(workflowFixture.workflowId);
  expect(template.workflow.intro_files).toHaveLength(1);
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('table').getByText('Story time')).toBeVisible();

  // The edit panel shows VN's workflow fields read-only.
  await page.goto(`/admin/templates/${template.id}/edit`);
  const panel = page.getByRole('dialog', { name: 'Edit Template' });
  await expect(panel.getByText(workflowFixture.workflowId)).toBeVisible();
  await expect(panel.getByRole('textbox', { name: 'Workflow ID' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  dialog = await addWorkflow(page);
  await dialog.getByRole('textbox', { name: 'Template link' }).fill(workflowFixture.uuid);
  await dialog.getByRole('button', { name: 'Look up', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('This template is already in the store.');
  await expect(dialog.getByRole('link', { name: 'Open template' })).toHaveAttribute('href', `/admin/templates/${template.id}/edit`);
  await expect(dialog.getByRole('button', { name: 'Add', exact: true })).toBeDisabled();
});

test('reads the link from a share image QR code', async ({ adminPage: page, context }) => {
  const canvas = await context.newPage();
  await canvas.setContent(`<body style="margin:0;background:#fff">${qrSvg}</body>`);
  const image = await canvas.locator('svg').screenshot();
  await canvas.close();

  const dialog = await addWorkflow(page);
  await dialog.locator('input[type=file]').setInputFiles({ name: 'share.png', mimeType: 'image/png', buffer: image });
  await expect(dialog.getByText(`uuid ${workflowFixture.uuid}`)).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(workflowFixture.title);
  await expect(dialog.getByRole('button', { name: 'Add', exact: true })).toBeEnabled();
});

test('says when a QR code belongs to another store', async ({ adminPage: page }) => {
  const dialog = await addWorkflow(page);
  await dialog
    .getByRole('textbox', { name: 'Template link' })
    .fill(`VN://template?uuid=${workflowFixture.uuid}&host=store.example.com`);
  await dialog.getByRole('button', { name: 'Look up', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('This QR code is from another template store, not from CawCut.');
  await expect(dialog.getByRole('button', { name: 'Add', exact: true })).toBeDisabled();
});
