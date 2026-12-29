import {
  test as base,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildServer } from "../../src/server.js";
import {
  openPasswordResetDatabase,
  passwordResetTarget,
  resetAdminPassword,
} from "../../src/admin-password-reset.js";
import { webURL } from "../support/environment.js";

type Store = {
  dataDir: string;
  app: Awaited<ReturnType<typeof buildServer>>;
  url: string;
  email: string;
  initial: string;
  current: string;
  next: string;
};
const test = base.extend<{ store: Store }>({
  store: async ({ page }, use) => {
    const directory = mkdtempSync(path.join(tmpdir(), "vn-password-ui-"));
    const suffix = randomBytes(12).toString("hex");
    const email = "password-ui@example.test";
    const initial = `Initial-${suffix}-1!`;
    const current = `Current-${suffix}-2!`;
    const next = `Changed-${suffix}-3!`;
    const app = await buildServer({
      env: {
        DATA_DIR: directory,
        PUBLIC_URL: webURL,
        ADMIN_EMAIL: email,
        ADMIN_PASSWORD: initial,
        AUTH_SECRET: randomBytes(32).toString("hex"),
        AUTH_RATE_LIMIT: "off",
        STORE_NAME: "Password UI Test",
        GTM_CONTAINER_ID: "disabled",
        GA_MEASUREMENT_ID: "disabled",
      },
      logger: false,
    });
    let closing = false;
    try {
      const url = await app.listen({ host: "127.0.0.1", port: 0 });
      // Exercise actual HTTP handlers and cookies, using a private database for each test.
      await page.route(
        (url) => url.pathname.startsWith("/api/"),
        async (route) => {
          const original = new URL(route.request().url());
          try {
            const response = await route.fetch({
              url: url + original.pathname + original.search,
            });
            await route.fulfill({ response });
          } catch {
            if (!closing) {
              await route.abort("failed");
              throw new Error(
                `Isolated API transport failed: ${route.request().method()} ${original.pathname}`,
              );
            }
          }
        },
      );
      await use({
        app,
        url,
        email,
        initial,
        current,
        next,
        dataDir: directory,
      });
    } finally {
      closing = true;
      await page.unrouteAll({ behavior: "wait" });
      await page.close();
      await app.close();
      rmSync(directory, { recursive: true, force: true });
    }
  },
});
test.setTimeout(60_000);

const rules =
  "At least 8 characters, including uppercase and lowercase letters, numbers, and symbols.";
function fields(root: Page | Locator) {
  return {
    current: root.getByLabel(/^Current Password/),
    next: root.getByLabel(/^New Password/),
    confirm: root.getByLabel(/^Confirm New Password/),
  };
}
function field(input: Locator) {
  return input.locator("..").locator("..");
}
async function inlineError(page: Page, input: Locator, message: string) {
  const error = field(input).locator(".admin-input-error");
  await expect(error).toHaveText(message);
  await expect(error).toBeVisible();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(field(input).locator('[slot="description"]')).toHaveCount(0);
  expect((await error.boundingBox())!.y).toBeGreaterThanOrEqual(
    (await input.boundingBox())!.y + (await input.boundingBox())!.height,
  );
  const borderIsError = await input.evaluate((element) => {
    const marker = document.createElement("span");
    marker.style.color = "var(--color-input-border-invalid)";
    element.parentElement!.append(marker);
    const matches =
      getComputedStyle(element).borderTopColor ===
      getComputedStyle(marker).color;
    marker.remove();
    return matches;
  });
  expect(borderIsError).toBe(true);
  await expect(page.locator(".admin-toast-error")).toHaveCount(0);
}
async function login(page: Page, store: Store, password: string) {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?/);
  await page.getByLabel("Username or email").fill(store.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
}
async function prepareAccount(store: Store) {
  const signed = await store.app.inject({
    method: "POST",
    url: "/api/auth/sign-in/email",
    headers: { origin: webURL },
    payload: { email: store.email, password: store.initial },
  });
  expect(signed.statusCode).toBe(200);
  const cookie = signed.cookies
    .map((value) => `${value.name}=${value.value}`)
    .join("; ");
  const changed = await store.app.inject({
    method: "POST",
    url: "/api/admin/password",
    headers: { origin: webURL, cookie },
    payload: { current_password: store.initial, new_password: store.current },
  });
  expect(changed.statusCode).toBe(200);
}
async function validateLocalRules(
  page: Page,
  root: Page | Locator,
  store: Store,
  current: string,
) {
  const input = fields(root);
  const submit = root.getByRole("button", {
    name: "Change Password",
    exact: true,
  });
  await expect(submit).toBeDisabled();
  await input.current.fill(current);
  await expect(submit).toBeDisabled();
  await expect(field(input.next).getByText(rules)).toBeVisible();
  const description = await field(input.next)
    .locator('[slot="description"]')
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return { alignment: style.textAlign, color: style.color };
    });
  expect(["left", "start"]).toContain(description.alignment);
  expect(description.color).not.toBe("rgb(0, 0, 0)");
  for (const [value, message] of [
    ["Short1!", "Use at least 8 characters."],
    ["lowercase1!", "Include at least one uppercase letter."],
    ["UPPERCASE1!", "Include at least one lowercase letter."],
    ["MixedCase!", "Include at least one number."],
    ["MixedCase1", "Include at least one symbol."],
    [current, "Choose a password different from your current password."],
  ]) {
    await input.next.fill(value);
    await expect(field(input.next).locator(".admin-input-error")).toBeHidden();
    await input.next.blur();
    await inlineError(page, input.next, message);
    await expect(submit).toBeDisabled();
  }
  await input.next.fill(store.next);
  await input.next.blur();
  await expect(field(input.next).getByText(rules)).toBeVisible();
  await expect(submit).toBeDisabled();
  await input.confirm.fill("Not-a-match-1!");
  await input.confirm.blur();
  await inlineError(page, input.confirm, "Passwords do not match.");
  await expect(submit).toBeDisabled();
  await input.confirm.fill(store.next);
  await input.confirm.blur();
  await expect(field(input.confirm).locator(".admin-input-error")).toBeHidden();
  await expect(submit).toBeEnabled();
  for (const item of [input.current, input.next, input.confirm]) {
    await expect(item).toHaveAttribute("type", "password");
    await field(item).getByRole("button", { name: "Show password" }).click();
    await expect(item).toHaveAttribute("type", "text");
    await field(item).getByRole("button", { name: "Hide password" }).click();
    await expect(item).toHaveAttribute("type", "password");
  }
}

for (const width of [1440, 390]) {
  test(`real initial login, validation, failure, success and re-login at ${width}`, async ({
    page,
    store,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, store, store.initial);
    await expect(page).toHaveURL(/\/admin\/change-password$/);
    await expect(
      page.getByRole("heading", { name: "Change Your Initial Password" }),
    ).toBeVisible();
    await expect(page.locator(".admin-auth-content > p")).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const cardTop = (await page.locator(".admin-auth-card").boundingBox())!.y;
    await validateLocalRules(page, page, store, store.initial);
    const input = fields(page);
    await input.current.fill("Wrong-current-password-1!");
    const failed = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/admin/password") &&
        response.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Change Password", exact: true })
      .click();
    expect((await failed).status()).toBe(400);
    await expect(page).toHaveURL(/\/admin\/change-password$/);
    await inlineError(page, input.current, "Current password is incorrect.");
    await expect(input.next).toHaveValue(store.next);
    await expect(input.confirm).toHaveValue(store.next);
    expect(
      Math.abs(
        (await page.locator(".admin-auth-card").boundingBox())!.y - cardTop,
      ),
    ).toBeLessThan(1);
    await page.screenshot({
      path: `.vscode/test/CAWP-29970/initial-error-${width}.png`,
    });
    await input.current.fill(store.initial);
    await expect(
      field(input.current).locator(".admin-input-error"),
    ).toBeHidden();
    await page
      .getByRole("button", { name: "Change Password", exact: true })
      .click();
    await expect(page).toHaveURL(/\/admin\/templates$/);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Templates", exact: true }),
    ).toBeVisible();
    const old = await store.app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      headers: { origin: webURL },
      payload: { email: store.email, password: store.initial },
    });
    expect(old.statusCode).toBe(401);
    await page.context().clearCookies();
    await login(page, store, store.next);
    await expect(page).toHaveURL(/\/admin\/templates$/);
  });

  test(`real Account password failure, success and session revocation at ${width}`, async ({
    page,
    store,
  }) => {
    await prepareAccount(store);
    const otherSession = await store.app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      headers: { origin: webURL },
      payload: { email: store.email, password: store.current },
    });
    const otherCookie = otherSession.cookies
      .map((value) => `${value.name}=${value.value}`)
      .join("; ");
    await page.setViewportSize({ width, height: 900 });
    await login(page, store, store.current);
    await expect(page).toHaveURL(/\/admin\/templates$/);
    const accountMenu = page.getByRole("button", { name: /^Account menu for/ });
    await expect(accountMenu).toBeVisible();
    await accountMenu.click();
    await page.getByRole("menuitem", { name: "Account Settings" }).click();
    await expect(page).toHaveURL(/\/admin\/account$/);
    const email = page.getByRole("textbox", { name: "Email Address" });
    await expect(email).toHaveAttribute("readonly", "");
    await email.click();
    await expect(email).toHaveCSS("caret-color", "rgba(0, 0, 0, 0)");
    await expect(page.locator(".admin-password-field")).toHaveCount(0);
    const open = page.getByRole("button", {
      name: "Change Password",
      exact: true,
    });
    await expect(open).toHaveClass(/ui-button-inline/);
    await expect(open).toHaveCSS("border-top-width", "0px");
    await open.click();
    const modal = page.getByRole("dialog", { name: "Change Password" });
    const top = (await modal.boundingBox())!.y;
    const labels = await modal
      .locator(".admin-field-label label")
      .allTextContents();
    expect(labels.map((value) => value.replace("*", "").trim())).toEqual([
      "Current Password",
      "New Password",
      "Confirm New Password",
    ]);
    await expect(modal.locator("footer button")).toHaveText([
      "Cancel",
      "Change Password",
    ]);
    await validateLocalRules(page, modal, store, store.current);
    const input = fields(modal);
    await input.current.fill("Wrong-current-password-1!");
    await modal
      .getByRole("button", { name: "Change Password", exact: true })
      .click();
    await inlineError(page, input.current, "Current password is incorrect.");
    expect(Math.abs((await modal.boundingBox())!.y - top)).toBeLessThan(1);
    await expect(input.next).toHaveValue(store.next);
    await expect(input.confirm).toHaveValue(store.next);
    await page.screenshot({
      path: `.vscode/test/CAWP-29970/account-error-${width}.png`,
    });
    await input.current.fill(store.current);
    await modal
      .getByRole("button", { name: "Change Password", exact: true })
      .click();
    await expect(modal).toHaveCount(0);
    await expect(
      page.getByText(
        "Password changed successfully. Other sessions have been signed out.",
      ),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Account", exact: true }),
    ).toBeVisible();
    const expired = await store.app.inject({
      url: "/api/admin/me",
      headers: { cookie: otherCookie },
    });
    expect(expired.statusCode).toBe(401);
    await open.click();
    for (const item of Object.values(fields(page.getByRole("dialog"))))
      await expect(item).toHaveValue("");
  });

  test(`modal dismissal clears every field without submitting at ${width}`, async ({
    page,
    store,
  }) => {
    await prepareAccount(store);
    await page.setViewportSize({ width, height: 900 });
    await login(page, store, store.current);
    await page.goto("/admin/account");
    const open = page.getByRole("button", {
      name: "Change Password",
      exact: true,
    });
    let submissions = 0;
    page.on("request", (request) => {
      if (
        request.url().endsWith("/api/admin/password") &&
        request.method() === "POST"
      )
        submissions++;
    });
    for (const method of ["cancel", "close", "escape", "overlay"]) {
      await open.click();
      const modal = page.getByRole("dialog");
      const input = fields(modal);
      for (const item of Object.values(input))
        await expect(item).toHaveValue("");
      await input.current.fill(store.current);
      await input.next.fill(store.next);
      await input.confirm.fill(store.next);
      await field(input.current)
        .getByRole("button", { name: "Show password" })
        .click();
      if (method === "cancel")
        await modal
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
      if (method === "close")
        await modal.getByRole("button", { name: "Close dialog" }).click();
      if (method === "escape") await page.keyboard.press("Escape");
      if (method === "overlay")
        await page
          .locator(".admin-modal-overlay")
          .click({ position: { x: 2, y: 2 } });
      await expect(modal).toHaveCount(0);
      await expect(open).toBeFocused();
    }
    expect(submissions).toBe(0);
    await open.click();
    for (const item of Object.values(fields(page.getByRole("dialog")))) {
      await expect(item).toHaveValue("");
      await expect(item).toHaveAttribute("type", "password");
    }
  });
}

for (const width of [1440, 390]) {
  test(`server failure preserves input and prevents repeated submissions at ${width}`, async ({
    page,
    store,
  }) => {
    await prepareAccount(store);
    await page.setViewportSize({ width, height: 900 });
    await login(page, store, store.current);
    await page.goto("/admin/account");
    await page
      .getByRole("button", { name: "Change Password", exact: true })
      .click();
    const modal = page.getByRole("dialog");
    const input = fields(modal);
    await input.current.fill(store.current);
    await input.next.fill(store.next);
    await input.confirm.fill(store.next);
    let requests = 0;
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/admin/password", async (route) => {
      requests++;
      await held;
      await route.fulfill({
        status: 503,
        json: {
          error: "test_unavailable",
          message: "Could not change the password. Try again.",
        },
      });
    });
    try {
      const submit = modal.getByRole("button", {
        name: "Change Password",
        exact: true,
      });
      await submit.click();
      await expect(submit).toBeDisabled();
      await page.keyboard.press("Enter");
      await expect(
        modal.getByRole("button", { name: "Cancel", exact: true }),
      ).toBeDisabled();
      await expect(
        modal.getByRole("button", { name: "Close dialog" }),
      ).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(modal).toBeVisible();
      release();
      const errorToast = page.locator(".admin-toast-error");
      await expect(errorToast).toContainText(
        "Could not change the password. Try again.",
      );
      await expect(errorToast).toHaveCount(1);
      await expect(errorToast).toBeVisible();
      await expect(input.current).toHaveValue(store.current);
      await expect(input.next).toHaveValue(store.next);
      await expect(input.confirm).toHaveValue(store.next);
      await expect(submit).toBeEnabled();
      expect(requests).toBe(1);
    } finally {
      release();
    }
  });
}

test("password modal keeps its header and footer reachable in a short viewport", async ({
  page,
  store,
}) => {
  await prepareAccount(store);
  await page.setViewportSize({ width: 390, height: 420 });
  await login(page, store, store.current);
  await page.goto("/admin/account");
  await page
    .getByRole("button", { name: "Change Password", exact: true })
    .click();
  const modal = page.getByRole("dialog");
  const top = (await modal.boundingBox())!.y;
  const input = fields(modal);
  await input.current.focus();
  await input.current.blur();
  await input.next.fill("short");
  await input.next.blur();
  await input.confirm.fill("different");
  await input.confirm.blur();
  await inlineError(page, input.confirm, "Passwords do not match.");
  const header = (await modal.locator("header").boundingBox())!;
  const footer = (await modal.locator("footer").boundingBox())!;
  expect(Math.abs((await modal.boundingBox())!.y - top)).toBeLessThan(1);
  expect(header.y).toBeGreaterThanOrEqual(16);
  expect(footer.y + footer.height).toBeLessThanOrEqual(405);
  await expect(
    modal.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeInViewport();
  await expect(
    modal.getByRole("button", { name: "Close dialog" }),
  ).toBeInViewport();
});

test("operator recovery signs out the browser and restarts the real initial-password flow", async ({
  page,
  store,
}) => {
  await prepareAccount(store);
  await login(page, store, store.current);
  await expect(page).toHaveURL(/\/admin\/templates$/);
  const db = openPasswordResetDatabase(store.dataDir);
  try {
    const target = passwordResetTarget(db);
    const result = await resetAdminPassword(db, target.id, store.initial);
    expect(result.revokedSessions).toBeGreaterThan(0);
  } finally {
    db.close();
  }
  await page.reload();
  await expect(page).toHaveURL(/\/login\?/);
  await page.getByLabel("Username or email").fill(store.email);
  await page.getByLabel("Password", { exact: true }).fill(store.initial);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/change-password$/);
  const input = fields(page);
  await input.current.fill(store.initial);
  await input.next.fill(store.next);
  await input.confirm.fill(store.next);
  await page
    .getByRole("button", { name: "Change Password", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/templates$/);
});
