import { test, expect } from "../support/fixtures.js";
import { imageFile } from "../support/actions.js";

for (const width of [1440, 390])
  test(`settings grid and dirty footer match the form contract at ${width}`, async ({
    adminPage: page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/settings/general");
    const input = page.getByRole("textbox", { name: "Name", exact: true });
    await expect(input).toBeEnabled();
    const original = await input.inputValue();
    await expect(
      page.getByRole("group", { name: "Unsaved changes" }),
    ).toHaveCount(0);
    const label = page
      .locator(".admin-settings-field")
      .filter({ has: input })
      .locator("label");
    const labelBox = await label.boundingBox();
    const inputBox = await input.boundingBox();
    expect(labelBox!.x).toBeLessThan(inputBox!.x);
    await expect(
      page.getByRole("button", { name: "About Description", exact: true }),
    ).toHaveCount(0);
    await input.fill(original + " Draft");
    const footer = page.getByRole("group", { name: "Unsaved changes" });
    await expect(footer).toBeVisible();
    await expect(footer.getByRole("button")).toHaveText([
      "Save Changes",
      "Cancel",
    ]);
    const box = await footer.boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(902);
    expect(box!.y + box!.height).toBeGreaterThan(850);
    await page.screenshot({
      path: `test-results/screenshots/settings/layout-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await footer.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(input).toHaveValue(original);
    await expect(footer).toHaveCount(0);
    await input.fill("  ");
    await page
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(
      page.getByText("Store name is required.", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(input).toHaveValue(original);
    await input.fill(original + " ");
    await expect(footer).toHaveCount(0);
  });

test("settings navigation uses replace, remembers the section and protects unsaved values", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/templates");
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/general$/);
  const name = page.getByRole("textbox", { name: "Name", exact: true });
  await expect(name).toBeEnabled();
  await name.fill("Unsaved store name");
  const nav = page.getByRole("navigation", { name: "Settings sections" });
  await nav
    .getByRole("link", { name: "VN App Connection", exact: true })
    .click();
  const confirm = page.getByRole("dialog", {
    name: "Unsaved changes",
    exact: true,
  });
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText(
    "You have unsaved changes. Are you sure you want to leave this page?",
  );
  await confirm.getByRole("button", { name: "Stay", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/general$/);
  await expect(name).toHaveValue("Unsaved store name");
  await nav
    .getByRole("link", { name: "VN App Connection", exact: true })
    .click();
  await confirm
    .getByRole("button", { name: "Leave Without Saving", exact: true })
    .click();
  await expect(page).toHaveURL(/\/settings\/vn-app$/);
  await nav.getByRole("link", { name: "API & MCP", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/api$/);
  await expect(
    nav.getByRole("link", { name: "API & MCP", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/templates$/);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/api$/);
  await page.reload();
  await expect(
    nav.getByRole("link", { name: "API & MCP", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  const general = nav.getByRole("link", { name: "General", exact: true });
  await general.focus();
  await page.keyboard.press("Space");
  await expect(general).toHaveAttribute("aria-current", "page");
  const footer = nav.getByRole("link", {
    name: "VN App Connection",
    exact: true,
  });
  await footer.focus();
  await page.keyboard.press("Enter");
  await expect(footer).toHaveAttribute("aria-current", "page");
});

test("browser back is blocked until an edited settings form is discarded", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/templates");
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Name", exact: true });
  await expect(input).toBeEnabled();
  await input.fill("Back protection draft");
  await expect(
    page.getByRole("group", { name: "Unsaved changes" }),
  ).toBeVisible();
  await page.goBack();
  const confirm = page.getByRole("dialog", {
    name: "Unsaved changes",
    exact: true,
  });
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText(
    "You have unsaved changes. Are you sure you want to leave this page?",
  );
  await confirm.getByRole("button", { name: "Stay", exact: true }).click();
  await expect(input).toHaveValue("Back protection draft");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
});

test("failed settings saves retain edits and can be retried", async ({
  adminPage: page,
  adminApi,
}) => {
  const original = await (await adminApi.get("/api/admin/settings")).json();
  try {
    await page.goto("/admin/settings/general");
    const input = page.getByRole("textbox", { name: "Name", exact: true });
    await expect(input).toBeEnabled();
    await input.fill("Retry store fixture");
    await page.route("**/api/admin/settings", (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({
            status: 503,
            json: { message: "Settings fixture failure" },
          })
        : route.continue(),
    );
    await page
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Save Changes", exact: true }),
    ).toBeEnabled();
    await expect(input).toHaveValue("Retry store fixture");
    await page.unroute("**/api/admin/settings");
    await page
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(
      page.getByRole("group", { name: "Unsaved changes" }),
    ).toHaveCount(0);
    await page.reload();
    await expect(input).toHaveValue("Retry store fixture");
  } finally {
    expect(
      (
        await adminApi.put("/api/admin/settings", {
          data: { store_name: original.store_name },
        })
      ).ok(),
    ).toBeTruthy();
  }
});

test("refresh warns before discarding unsaved settings", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/settings/general");
  const input = page.getByRole("textbox", { name: "Name", exact: true });
  await expect(input).toBeEnabled();
  await input.click();
  await input.fill("Refresh draft fixture");
  await expect(
    page.getByRole("group", { name: "Unsaved changes" }),
  ).toBeVisible();
  const prompt = page.waitForEvent("dialog");
  const reload = page.reload().catch(() => null);
  const dialog = await prompt;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await reload;
  await expect(input).toHaveValue("Refresh draft fixture");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
});

test("merged software updates section remains available without restoring publishing", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/settings/software-updates");
  await expect(
    page.getByRole("heading", { name: "Software Updates", exact: true }),
  ).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Settings sections" });
  await expect(
    nav.getByRole("link", { name: "Software Updates", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    nav.getByRole("link", { name: "Publishing", exact: true }),
  ).toHaveCount(0);
  await expect(
    nav.getByRole("heading", { name: "Website", exact: true }),
  ).toHaveCount(0);
});
