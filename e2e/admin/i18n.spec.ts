import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildServer } from "../../src/server.js";
import { openDatabase } from "../../src/db.js";
import { insertCategory } from "../../src/categories.js";
import { insertTemplate } from "../../src/templates.js";
import { ownerEmail, ownerPassword } from "../support/environment.js";
import { test, expect } from "../support/fixtures.js";

test("a Japanese storefront uses unprefixed routes for its default language and keeps Admin in English", async ({ page }) => {
  test.setTimeout(90_000);
  const dataDir = mkdtempSync(path.join(tmpdir(), "vn-i18n-e2e-"));
  const port = 3471;
  const origin = `http://127.0.0.1:${port}`;
  const app = await buildServer({
    env: {
      DATA_DIR: dataDir,
      PUBLIC_URL: origin,
      SITE_LANGUAGE: "ja",
      ADMIN_EMAIL: ownerEmail,
      ADMIN_PASSWORD: ownerPassword,
      AUTH_SECRET: process.env.E2E_AUTH_SECRET,
    },
    logger: false,
  });
  try {
    const db = openDatabase(dataDir);
    let templateId: number;
    try {
      db.prepare("UPDATE user SET mustChangePassword = 0").run();
      const categoryId = insertCategory(db, { name: "Travel", icon: "", visible: true });
      templateId = insertTemplate(db, {
        uuid: "11111111111111111111111111111111",
        title: "Journey",
        description: "",
        tags: [],
        categoryId,
        creationType: 3,
        duration: 2000,
        clips: 2,
        pixelWidth: 720,
        pixelHeight: 1280,
        vntFileId: null,
        aiZipFileId: null,
        coverFileId: null,
        previewFileId: null,
        music: [],
        rawParam: {},
      });
    } finally {
      db.close();
    }
    await app.listen({ host: "127.0.0.1", port });

    await page.addInitScript(() => localStorage.setItem("vn-admin-language", "ja"));
    await page.goto(origin + "/login");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
    const login = await page.request.post(origin + "/api/auth/sign-in/email", {
      headers: { origin },
      data: { email: ownerEmail, password: ownerPassword },
    });
    expect(login.ok()).toBeTruthy();

    await page.goto(origin + "/admin/settings/general?debug=language");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { name: "General", exact: true })).toBeVisible();
    const sidebar = page.getByRole("navigation", { name: "Admin navigation" });
    for (const label of ["Categories", "Templates", "Collections", "Settings"]) {
      await expect(sidebar.getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeEnabled();
    await expect(page.getByText("Site Language", { exact: true })).toHaveCount(0);

    await page.goto(origin + "/?source=market");
    await expect(page).toHaveURL(origin + "/?source=market");
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    const detailPath = `/template/journey/${templateId}`;
    const suffix = "?source=market#preview";
    for (const [route, menu] of [
      ["/", ".showcase-locale-pill"],
      ["/category/travel", ".showcase-locale-footer"],
      [detailPath, ".showcase-locale-pill"],
    ]) {
      const alias = await page.request.get(origin + "/ja" + route, { maxRedirects: 0 });
      expect(alias.status(), route).toBe(200);
      expect(await alias.text()).toContain('<html lang="ja"');

      await page.goto(origin + "/ja" + route + suffix);
      if (route === detailPath) {
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(page.getByRole("dialog").locator(".showcase-locale")).toHaveCount(0);
        await page.evaluate((target) => window.location.replace(target), origin + "/en" + route + suffix);
        await expect(page).toHaveURL(origin + "/en" + route + suffix);
        await expect(page.locator("html")).toHaveAttribute("lang", "en");
        await page.evaluate((target) => window.location.replace(target), origin + route + suffix);
        await expect(page).toHaveURL(origin + route + suffix);
        await expect(page.locator("html")).toHaveAttribute("lang", "ja");
        await page.reload();
        await expect(page.getByRole("dialog").locator(".showcase-locale")).toHaveCount(0);
        continue;
      }
      const button = page.locator(menu + " button");
      await button.click();
      await page.getByRole("option", { name: "English", exact: true }).click();
      await expect(page).toHaveURL(origin + "/en" + route + suffix);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await button.click();
      await page.getByRole("option", { name: "日本語", exact: true }).click();
      await expect(page).toHaveURL(origin + route + suffix);
      await expect(page.locator("html")).toHaveAttribute("lang", "ja");
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    }
    await page.goBack();
    await expect(page).toHaveURL(origin + "/category/travel" + suffix);
    await page.goForward();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page).toHaveURL(origin + detailPath + suffix);
  } finally {
    await app.close();
    rmSync(dataDir, { recursive: true, force: true });
  }
});

test("English messages retain labels, plural counts and status copy without translation errors", async ({
  adminPage: page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /MISSING_MESSAGE|FORMATTING_ERROR|IntlError|Invalid hook call/.test(
        message.text(),
      )
    )
      errors.push(message.text());
  });
  await page.goto("/admin/templates");
  await expect(
    page.getByRole("heading", { name: "Templates", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Add Template", exact: true });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: /^Close (dialog|panel)$/ }).click();
  await page.goto("/tag/journey");
  await expect(
    page.getByRole("navigation", { name: "Pagination", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".showcase-card")).toHaveCount(24);
  expect(errors).toEqual([]);
});
