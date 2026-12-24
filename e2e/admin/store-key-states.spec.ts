import { test, expect, login } from "../support/fixtures.js";

for (const configured of [false, true]) {
  test(`store key ${configured ? "replacement" : "creation"} shows a one-time result`, async ({
    page,
  }) => {
    await login(page);
    let hasKey = configured;
    let writes = 0;
    await page.route("**/api/admin/settings", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        json: { ...(await response.json()), has_store_key: hasKey },
      });
    });
    await page.route("**/api/admin/store-key", (route) => {
      writes++;
      hasKey = true;
      return route.fulfill({ json: { store_key: "test-one-time-key" } });
    });
    await page.goto("/admin/settings/vn-app");
    await expect(
      page.getByText(configured ? "Configured" : "Not Configured", {
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: configured ? "Replace Key" : "Create Key",
        exact: true,
      })
      .click();
    if (configured) {
      const confirm = page.getByRole("dialog", {
        name: "Replace Store Key",
        exact: true,
      });
      await expect(confirm).toBeVisible();
      await expect(confirm).toContainText(
        "The current key will stop working immediately. Enter the new key in any VN app connected to this store.",
      );
      expect(writes).toBe(0);
      await confirm
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      expect(writes).toBe(0);
      await expect(confirm).toHaveCount(0);
      await page
        .getByRole("button", { name: "Replace Key", exact: true })
        .click();
      await confirm
        .getByRole("button", { name: "Replace", exact: true })
        .click();
    }
    const result = page.getByRole("dialog", {
      name: "Store Key Created",
      exact: true,
    });
    await expect(result).toBeVisible();
    await expect(result).toContainText(
      "Copy and save this key securely. It's shown only once.",
    );
    await expect(result).toContainText("test-one-time-key");
    expect(writes).toBe(1);
    await result.getByRole("button", { name: "Done", exact: true }).click();
    await expect(result).toHaveCount(0);
    await expect(
      page.getByText("test-one-time-key", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Replace Key", exact: true }),
    ).toBeVisible();
  });
}
