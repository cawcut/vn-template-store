import { test, expect, login } from "../support/fixtures.js";

test("MCP connection help exposes the setup guide with keyboard access", async ({
  page,
}) => {
  await login(page);
  await page.goto("/admin/settings/api");
  const help = page.getByRole("button", { name: "About MCP Server URL" });
  await help.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", {
    name: "MCP Server URL",
    exact: true,
  });
  await expect(
    dialog.getByText("Connect an MCP client", { exact: true }),
  ).toBeVisible();
  await expect(dialog).toContainText(
    "Add this URL to your MCP client. Select Streamable HTTP and enter your API token as the bearer token.",
  );
  const link = dialog.getByRole("link", { name: "View MCP Setup Guide" });
  await expect(link).toHaveAttribute(
    "href",
    "https://code.claude.com/docs/en/mcp#option-1-add-a-remote-http-server",
  );
  await link.focus();
  await expect(link).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(help).toBeFocused();
});

test("MCP connection help opens on hover and keeps the guide reachable", async ({
  page,
}) => {
  await login(page);
  await page.goto("/admin/settings/api");
  const help = page.getByRole("button", { name: "About MCP Server URL" });
  await help.hover();
  const dialog = page.getByRole("dialog", {
    name: "MCP Server URL",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  const link = dialog.getByRole("link", { name: "View MCP Setup Guide" });
  await link.hover();
  await expect(dialog).toBeVisible();
  await page.getByRole("heading", { name: "API & MCP", exact: true }).hover();
  await expect(dialog).toHaveCount(0);
  await help.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("Create Token keeps footer actions visible and requires a nonblank name", async ({
  page,
}) => {
  await login(page);
  await page.goto("/admin/settings/api");
  await page.getByRole("button", { name: "Create New", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Create Token",
    exact: true,
  });
  const create = dialog.getByRole("button", { name: "Create", exact: true });
  const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
  const name = dialog.getByRole("textbox", { name: "Token Name", exact: true });
  const labelBox = await dialog.locator(".admin-field-label").boundingBox();
  const inputBox = await name.boundingBox();
  expect(labelBox).not.toBeNull();
  expect(inputBox).not.toBeNull();
  expect(labelBox!.y + labelBox!.height).toBeLessThanOrEqual(inputBox!.y);
  await expect(create).toBeVisible();
  await expect(create).toBeDisabled();
  await expect(cancel).toBeVisible();
  await name.fill("   ");
  await expect(create).toBeDisabled();
  await name.fill("Test client");
  await expect(create).toBeEnabled();
  await name.clear();
  await expect(create).toBeDisabled();
  await cancel.click();
  await expect(dialog).toHaveCount(0);
});
