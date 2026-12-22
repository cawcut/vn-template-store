import { test, expect, login } from "../support/fixtures.js";

test("empty collection directory and admin list show their correct initial states", async ({
  page,
}) => {
  await page.goto("/collections");
  await expect(
    page.getByText("No templates available yet", { exact: true }),
  ).toBeVisible();
  await login(page);
  await page.goto("/admin/collections");
  await expect(page.getByText("No Collections", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add Collection", exact: true }).first(),
  ).toBeEnabled();
});
