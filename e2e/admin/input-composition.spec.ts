import { test, expect } from "../support/fixtures.js";

test("panel inputs preserve Chinese IME composition and stay stacked on validation errors", async ({
  adminPage: page,
}) => {
  const session = await page.context().newCDPSession(page);
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Add Template", exact: true });
  const title = panel.getByRole("textbox", { name: "Title", exact: true });
  await title.click();
  await session.send("Input.imeSetComposition", {
    text: "zhong",
    selectionStart: 5,
    selectionEnd: 5,
  });
  await expect(title).toHaveValue("zhong");
  await session.send("Input.imeSetComposition", {
    text: "\u4e2d",
    selectionStart: 1,
    selectionEnd: 1,
  });
  await session.send("Input.insertText", { text: "\u4e2d\u6587" });
  await expect(title).toHaveValue("\u4e2d\u6587");
  await title.fill("");
  await title.evaluate((input: HTMLInputElement) => input.reportValidity());
  await panel
    .getByRole("textbox", { name: "Description", exact: true })
    .click();
  const error = title.locator("..").locator(".admin-input-error");
  await expect(error).toBeVisible();
  const field = title.locator("..");
  await expect(field).toHaveCSS("grid-template-columns", /^\d+(\.\d+)?px$/);
  const tags = panel.locator(".admin-input-tag");
  await tags.locator("input").fill("a".repeat(31));
  await tags.locator("input").press("Enter");
  await expect(tags.locator(".admin-input-tag-error")).toBeVisible();
  await expect(tags).toHaveCSS("grid-template-columns", /^\d+(\.\d+)?px$/);
});

test("Chinese IME works in collection fields, category names, tags, search and settings", async ({
  adminPage: page,
}) => {
  const session = await page.context().newCDPSession(page);
  const compose = async (input: import("@playwright/test").Locator) => {
    await input.fill("");
    await input.click();
    await session.send("Input.imeSetComposition", {
      text: "zhong",
      selectionStart: 5,
      selectionEnd: 5,
    });
    await expect(input).toHaveValue("zhong");
    await session.send("Input.imeSetComposition", {
      text: "\u4e2d",
      selectionStart: 1,
      selectionEnd: 1,
    });
    await session.send("Input.insertText", { text: "\u4e2d\u6587" });
    await expect(input).toHaveValue("\u4e2d\u6587");
  };
  await page.goto("/admin/collections");
  await compose(page.getByRole("searchbox"));
  await page
    .getByRole("button", { name: "Add Collection", exact: true })
    .click();
  let panel = page.getByRole("dialog", { name: "Add Collection", exact: true });
  await compose(panel.getByRole("textbox", { name: "Name", exact: true }));
  await compose(panel.getByRole("textbox", { name: "Keyword", exact: true }));
  await compose(
    panel.getByRole("textbox", { name: "Description", exact: true }),
  );
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.goto("/admin/categories");
  await page.getByRole("button", { name: "Add Category", exact: true }).click();
  panel = page.getByRole("dialog", { name: "Add Category", exact: true });
  await compose(panel.getByRole("textbox", { name: "Name", exact: true }));
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  panel = page.getByRole("dialog", { name: "Add Template", exact: true });
  await compose(
    panel.getByRole("textbox", { name: "Description", exact: true }),
  );
  await compose(panel.locator(".admin-input-tag input"));
  await panel.locator(".admin-input-tag input").press("Enter");
  await expect(panel.locator(".admin-input-tag-chip")).toContainText(
    "\u4e2d\u6587",
  );
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.goto("/admin/settings/general");
  await compose(page.getByRole("textbox").first());
});
