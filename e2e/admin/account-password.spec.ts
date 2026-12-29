import { test, expect } from "../support/fixtures.js";
import type { Locator, Page } from "@playwright/test";

async function expectInlineError(page: Page, input: Locator, message: string) {
  const field = input.locator("..").locator("..");
  const error = field.locator(".admin-input-error");
  await expect(error).toHaveText(message);
  await expect(error).toBeVisible();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(field.locator('[slot="description"]')).toHaveCount(0);
  const inputBox = (await input.boundingBox())!;
  const errorBox = (await error.boundingBox())!;
  expect(errorBox.y).toBeGreaterThanOrEqual(inputBox.y + inputBox.height);
  await expect(page.locator(".admin-toast-error")).toHaveCount(0);
}

for (const width of [1440, 390]) {
  test(`account password interaction at ${width}`, async ({
    adminPage: page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/account");
    const email = page.getByRole("textbox", { name: "Email Address" });
    await expect(email).toHaveAttribute("readonly", "");
    await email.click();
    await expect(email).toHaveCSS("caret-color", "rgba(0, 0, 0, 0)");
    const open = page.getByRole("button", {
      name: "Change Password",
      exact: true,
    });
    await expect(open).toHaveClass(/ui-button-inline/);
    await expect(page.locator("input[type=password]")).toHaveCount(0);
    await open.click();
    const dialog = page.getByRole("dialog");
    const openingTop = (await dialog.boundingBox())!.y;
    const expectStableTop = async () => {
      expect(
        Math.abs((await dialog.boundingBox())!.y - openingTop),
      ).toBeLessThan(1);
    };
    const current = dialog.getByLabel(/^Current Password/);
    const next = dialog.getByLabel(/^New Password/);
    const confirm = dialog.getByLabel(/^Confirm New Password/);
    const submit = dialog.getByRole("button", {
      name: "Change Password",
      exact: true,
    });
    for (const button of await dialog
      .locator(".admin-password-wrap button")
      .all()) {
      const box = (await button.boundingBox())!;
      const icon = (await button.locator("svg").boundingBox())!;
      expect(box.width).toBe(20);
      expect(box.height).toBe(20);
      expect(
        Math.abs(box.y + box.height / 2 - icon.y - icon.height / 2),
      ).toBeLessThan(1);
      expect(
        Math.abs(box.x + box.width / 2 - icon.x - icon.width / 2),
      ).toBeLessThan(1);
    }
    await expect(submit).toBeDisabled();
    await current.focus();
    await current.blur();
    await expect(
      dialog.getByText("Current Password is required."),
    ).toBeVisible();
    await current.fill("existing-test-password");
    await next.fill("short");
    await expect(dialog.getByText("Use at least 8 characters.")).toBeHidden();
    await next.blur();
    await expectInlineError(page, next, "Use at least 8 characters.");
    await expectStableTop();
    for (const [value, message] of [
      ["lowercase1!", "Include at least one uppercase letter."],
      ["UPPERCASE1!", "Include at least one lowercase letter."],
      ["MixedCase!", "Include at least one number."],
      ["MixedCase1", "Include at least one symbol."],
    ]) {
      await next.fill(value);
      await next.blur();
      await expectInlineError(page, next, message);
      await expectStableTop();
      await expect(submit).toBeDisabled();
    }
    await next.fill("Abcdef1!");
    await next.blur();
    await expect(dialog.locator('[slot="description"]')).toBeVisible();
    await expectStableTop();
    await confirm.fill("different");
    await confirm.blur();
    await expectInlineError(page, confirm, "Passwords do not match.");
    await expectStableTop();
    await confirm.fill("Abcdef1!");
    await confirm.blur();
    await expect(dialog.getByText("Passwords do not match.")).toBeHidden();
    await expect(submit).toBeEnabled();
    await dialog.getByRole("button", { name: "Show password" }).nth(1).click();
    await expect(next).toHaveAttribute("type", "text");
    await page.route("**/api/admin/password", (route) =>
      route.fulfill({
        status: 400,
        json: {
          error: "wrong_password",
          message: "The current password is not correct",
        },
      }),
    );
    await submit.click();
    await expectInlineError(page, current, "Current password is incorrect.");
    await expectStableTop();
    await expect(next).toHaveValue("Abcdef1!");
    await expect(page.locator(".admin-toast-error")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await open.click();
    await expect(page.getByLabel(/^Current Password/)).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
  });
}

for (const width of [1440, 390]) {
  test(`initial password page validates policy and keeps failed input at ${width}`, async ({
    adminPage: page,
  }) => {
    await page.route("**/api/admin/me", (route) =>
      route.fulfill({
        json: {
          email: "password-test@example.test",
          must_change_password: true,
        },
      }),
    );
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/admin/change-password");
    await expect(
      page.getByRole("heading", { name: "Change Your Initial Password" }),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".admin-auth-content > p")).toHaveCount(0);
    const hint = page
      .locator(".admin-password-field")
      .filter({ hasText: "New Password" })
      .filter({ has: page.locator('input[autocomplete="new-password"]') })
      .first()
      .locator('[slot="description"]');
    await expect(hint).toContainText(
      "At least 8 characters, including uppercase and lowercase letters, numbers, and symbols.",
    );
    const current = page.getByLabel(/^Current Password/);
    const next = page.getByLabel(/^New Password/);
    const confirm = page.getByLabel(/^Confirm New Password/);
    await expect(
      page.getByText(
        "At least 8 characters, including uppercase and lowercase letters, numbers, and symbols.",
      ),
    ).toBeVisible();
    await current.fill("Existing-password1!");
    await next.fill("Existing-password1!");
    await next.blur();
    await expect(
      page.getByText("Choose a password different from your current password."),
    ).toBeVisible();
    await next.fill("x".repeat(129));
    await next.blur();
    await expect(
      page.getByText("Use no more than 128 characters."),
    ).toBeVisible();
    await next.fill("Abcdef1!");
    await confirm.fill("Abcdef1!");
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/admin/password") &&
        response.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Change Password", exact: true })
      .click();
    const response = await responsePromise;
    expect(response.status()).toBe(400);
    expect((await response.json()).error).toBe("wrong_password");
    await expect(page).toHaveURL(/\/admin\/change-password$/);
    await expectInlineError(page, current, "Current password is incorrect.");
    await expect(current).toHaveValue("Existing-password1!");
    await expect(next).toHaveValue("Abcdef1!");
    await expect(confirm).toHaveValue("Abcdef1!");
    await current.fill("corrected-password");
    await expect(page.getByText("Current password is incorrect.")).toBeHidden();
  });
}

test("successful account password submission closes the modal and reports success", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/account");
  await page
    .getByRole("button", { name: "Change Password", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Current Password/).fill("Existing-password1!");
  await dialog.getByLabel(/^New Password/).fill("Abcdef1!");
  await dialog.getByLabel(/^Confirm New Password/).fill("Abcdef1!");
  await page.route("**/api/admin/password", (route) =>
    route.fulfill({ json: { ok: true } }),
  );
  await dialog
    .getByRole("button", { name: "Change Password", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByText(
      "Password changed successfully. Other sessions have been signed out.",
    ),
  ).toBeVisible();
});
