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

for (const fallback of [false, true]) {
  test(`created token code copies preserve raw formatting (fallback: ${fallback})`, async ({
    page,
  }) => {
    await login(page);
    await page.route("**/api/admin/api-tokens", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            json: {
              id: 90001,
              name: "Test",
              token: "test-token",
              token_prefix: "test",
              created_at: new Date().toISOString(),
              last_used_at: null,
            },
          })
        : route.continue(),
    );
    await page.addInitScript((fallback) => {
      if (fallback) {
        Object.defineProperty(navigator, "clipboard", {
          value: undefined,
          configurable: true,
        });
        document.addEventListener("copy", (event) => {
          const input = document.activeElement as HTMLTextAreaElement;
          const text = input.value.slice(
            input.selectionStart,
            input.selectionEnd,
          );
          (window as any).__copiedCode = text;
          event.clipboardData?.setData("text/plain", text);
          event.preventDefault();
        });
        return;
      }
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            (window as any).__copiedCode = text;
          },
        },
        configurable: true,
      });
    }, fallback);
    await page.goto("/admin/settings/api");
    await page.getByRole("button", { name: "Create New", exact: true }).click();
    await page
      .getByRole("textbox", { name: "Token Name", exact: true })
      .fill("Test");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    const dialog = page.getByRole("dialog", {
      name: "Token Created",
      exact: true,
    });
    await expect(dialog).toBeVisible();
    const blocks = dialog.locator(".code-block");
    await expect(blocks).toHaveCount(4);
    for (const block of await blocks.all()) {
      const box = (await block.boundingBox())!;
      const button = (await block.getByRole("button").boundingBox())!;
      const icon = (await block
        .locator('svg[data-visible="true"]')
        .boundingBox())!;
      expect(
        Math.abs(icon.y + icon.height / 2 - button.y - button.height / 2),
      ).toBeLessThan(1);
      expect(box.x + box.width - button.x - button.width).toBeLessThan(12);
      expect(button.y - box.y).toBeLessThan(12);
      const viewport = block.locator(".code-block-scroll");
      const sizes = await viewport.evaluate((node) => ({
        height: node.clientHeight,
        outer: node.offsetHeight,
        width: node.clientWidth,
        content: node.scrollWidth,
      }));
      expect(sizes.outer).toBe(sizes.height);
      if (sizes.content > sizes.width) {
        const scrollbar = block.getByRole("scrollbar");
        await expect(scrollbar).toHaveAttribute(
          "aria-orientation",
          "horizontal",
        );
        const codeBox = (await block.locator("pre").boundingBox())!;
        const thumbTop = await scrollbar.evaluate(
          (node) =>
            node.getBoundingClientRect().top +
            parseFloat(getComputedStyle(node, "::before").top),
        );
        expect(thumbTop).toBeGreaterThanOrEqual(codeBox.y + codeBox.height);
        await scrollbar.focus();
        await page.keyboard.press("End");
        await expect
          .poll(() => viewport.evaluate((node) => node.scrollLeft))
          .toBeGreaterThan(0);
      }
      const raw = await block.locator("code").textContent();
      await block.getByRole("button").click();
      await expect
        .poll(() => page.evaluate(() => (window as any).__copiedCode))
        .toBe(raw);
      await expect(block.locator("[aria-live]")).toHaveText("Copied");
    }
    const json = await blocks.last().locator("code").textContent();
    expect(json).toContain('\n  "mcpServers": {');
    await expect(blocks.last().locator("[aria-live]")).toHaveText("");
  });
}

test("settings URLs copy without the Clipboard API on HTTP origins", async ({
  page,
}) => {
  await login(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
    });
    document.addEventListener("copy", (event) => {
      const input = document.activeElement as HTMLTextAreaElement;
      const text = input.value.slice(input.selectionStart, input.selectionEnd);
      (window as any).__copiedUrl = text;
      event.clipboardData?.setData("text/plain", text);
      event.preventDefault();
    });
  });
  for (const path of ["api", "vn-app"]) {
    await page.goto("/admin/settings/" + path);
    await expect(page.locator(".api-access-url").first()).toBeVisible();
    const fields = page.locator(".api-access-url");
    await expect(fields).toHaveCount(path === "api" ? 2 : 1);
    for (const field of await fields.all()) {
      const url = await field.locator(":scope > span").textContent();
      await field.getByRole("button").click();
      await expect
        .poll(() => page.evaluate(() => (window as any).__copiedUrl))
        .toBe(url);
      await expect(field.getByRole("button")).toHaveText("CopyCopied");
    }
    await expect(page.locator(".admin-toast-error")).toHaveCount(0);
  }
});

test("API tokens use a table with last-used values and revoke actions", async ({
  page,
}) => {
  await login(page);
  await page.route("**/api/admin/api-tokens", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      json: {
        ...data,
        items: [
          {
            id: 91001,
            name: "open api",
            token_prefix: "hidden-prefix",
            created_at: "2026-12-16T00:00:00Z",
            last_used_at: "2026-12-16T00:00:00Z",
          },
          {
            id: 91002,
            name: "codex",
            token_prefix: "hidden-prefix",
            created_at: "2026-12-16T00:00:00Z",
            last_used_at: null,
          },
        ],
      },
    });
  });
  await page.goto("/admin/settings/api");
  const table = page.getByRole("grid", { name: "API Tokens" });
  await expect(
    table.getByRole("columnheader", { name: "Name", exact: true }),
  ).toBeVisible();
  await expect(
    table.getByRole("columnheader", { name: "Last used", exact: true }),
  ).toBeVisible();
  await expect(table.getByText("Never used", { exact: true })).toBeVisible();
  await expect(table.getByText("Dec 16, 2026", { exact: true })).toBeVisible();
  await expect(table.locator(".shared-overflow-text").first()).toHaveText(
    "open api",
  );
  await expect(table.getByText("hidden-prefix")).toHaveCount(0);
  await table
    .getByRole("button", { name: "Revoke codex", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Revoke Token", exact: true }),
  ).toBeVisible();
});

test("new store key reuses code copy feedback without the Clipboard API", async ({
  page,
}) => {
  await login(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
    });
    document.addEventListener("copy", (event) => {
      const input = document.activeElement as HTMLTextAreaElement;
      (window as any).__storeKeyCopy = input.value;
      event.clipboardData?.setData("text/plain", input.value);
      event.preventDefault();
    });
  });
  await page.route("**/api/admin/store-key", (route) =>
    route.fulfill({ json: { store_key: "test-store-key-for-copy" } }),
  );
  await page.goto("/admin/settings/vn-app");
  await page
    .getByRole("button", { name: "Generate and replace key", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Replace", exact: true })
    .click();
  const block = page.locator(".code-block");
  await expect(block.locator("code")).toHaveText("test-store-key-for-copy");
  await block.getByRole("button", { name: "Copy key", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).__storeKeyCopy))
    .toBe("test-store-key-for-copy");
  await expect(block.locator("svg").nth(1)).toHaveAttribute(
    "data-visible",
    "true",
  );
  await expect(block.locator("svg").first()).toHaveAttribute(
    "data-visible",
    "true",
  );
});
