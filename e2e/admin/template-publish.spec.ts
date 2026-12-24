import { test, expect } from "../support/fixtures.js";

for (const published of [true, false]) {
  test(`create a template with publish ${published ? "enabled" : "disabled"}`, async ({
    adminPage: page,
    data,
  }) => {
    await page.goto("/admin/templates");
    await page
      .getByRole("button", { name: "Add Template", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Add Template",
      exact: true,
    });
    const publish = dialog.getByRole("switch", {
      name: "Publish",
      exact: true,
    });
    await expect(publish).toBeChecked();
    if (!published) {
      await publish.focus();
      await page.keyboard.press("Space");
      await expect(publish).not.toBeChecked();
    }
    await dialog
      .getByRole("textbox", { name: "Title", exact: true })
      .fill(`Publish ${published} ${data.suffix}`);
    const fields = dialog.locator(".template-file-field");
    await fields
      .nth(0)
      .locator("input[type=file]")
      .setInputFiles({
        name: "publish.vnt",
        mimeType: "application/octet-stream",
        buffer: Buffer.from("template"),
      });
    const cover = await (await page.request.get("/files/cover.png")).body();
    await fields.nth(1).locator("input[type=file]").setInputFiles({
      name: "cover.png",
      mimeType: "image/png",
      buffer: cover,
    });
    const created = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/admin/templates") &&
        response.request().method() === "POST",
    );
    await expect(
      dialog.getByRole("button", { name: "Add", exact: true }),
    ).toBeEnabled();
    if (published) {
      await dialog
        .getByRole("button", { name: "About Files", exact: true })
        .click();
      const help = page.getByRole("tooltip");
      await expect(help).toHaveText(
        "Select files to upload automatically. When uploads finish, click Add.",
      );
      await expect(help.locator("strong")).toHaveText("Add");
      await expect(help.getByRole("button")).toHaveCount(0);
      await expect(help.getByRole("link")).toHaveCount(0);
      await dialog
        .getByRole("heading", { name: "Add Template", exact: true })
        .hover();
    }
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    expect(response.request().postDataJSON().status).toBe(
      published ? "listed" : "unlisted",
    );
    expect((await response.json()).status).toBe(
      published ? "listed" : "unlisted",
    );
    await expect(dialog).toHaveCount(0);
  });
}
