import { test, expect } from "../support/fixtures.js";
import { imageFile, editCollection } from "../support/actions.js";

for (const width of [1440, 390])
  test(`settings field geometry and headings at ${width}`, async ({
    adminPage: page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/settings/general");
    const name = page.getByRole("textbox", { name: "Name", exact: true });
    await expect(name).toBeEnabled();
    await expect(name).toHaveAttribute("maxlength", "64");
    await expect(
      page
        .locator(".admin-settings-fields")
        .first()
        .locator(":scope > .admin-settings-field")
        .first(),
    ).toContainText("Logo");
    await expect(
      page.locator(".admin-settings-section > h2:visible"),
    ).toHaveCount(0);
    const description = page.getByRole("textbox", {
      name: "Description",
      exact: true,
    });
    const nameBox = (await name.boundingBox())!;
    const descriptionBox = (await description.boundingBox())!;
    expect(
      Math.abs(
        nameBox.x + nameBox.width - descriptionBox.x - descriptionBox.width,
      ),
    ).toBeLessThan(1);
    const row = page.locator(".admin-settings-field").filter({ has: name });
    const label = (await row.locator("label").boundingBox())!;
    expect(
      Math.abs(label.y + label.height / 2 - nameBox.y - nameBox.height / 2),
    ).toBeLessThan(1);
    const descriptionRow = page
      .locator(".admin-settings-field")
      .filter({ has: description });
    const descriptionLabel = (await descriptionRow
      .locator("label")
      .boundingBox())!;
    expect(Math.abs(descriptionLabel.y - descriptionBox.y)).toBeLessThan(1);
    const infoBox = (await descriptionRow
      .getByRole("button", { name: "About Description" })
      .boundingBox())!;
    expect(infoBox.x - descriptionLabel.x - descriptionLabel.width).toBeCloseTo(
      4,
      0,
    );
    const icon = page.locator(".settings-logo-preview");
    await expect(icon).toBeEnabled();
    expect((await icon.boundingBox())!.width).toBe(32);
    await page
      .getByRole("button", { name: "Change Icon", exact: true })
      .last()
      .hover();
    await expect(page.getByRole("tooltip")).toContainText(
      "JPG or PNG, up to 10 MB. 512 x 512 px recommended.",
    );
    await page.keyboard.press("Escape");
    await name.fill("x".repeat(80));
    await expect(name).toHaveValue("x".repeat(64));
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.goto("/admin/settings/publishing");
    await expect(page).toHaveURL(/\/settings\/general$/);
    await page.goto("/admin/settings/vn-app");
    await expect(
      page.locator(".admin-settings-section > h2:visible"),
    ).toHaveCount(0);
    await page.goto("/admin/settings/footer");
    await expect(page).not.toHaveURL(/\/settings\/footer$/);
    await expect(
      page.getByRole("link", { name: "Footer", exact: true }),
    ).toHaveCount(0);
  });

test("logo selection validates files, saves replacements and cancels pending uploads", async ({
  adminPage: page,
  adminApi,
}) => {
  const original = await (await adminApi.get("/api/admin/presentation")).json();
  try {
    await page.goto("/admin/settings/general");
    await expect(
      page.getByRole("textbox", { name: "Name", exact: true }),
    ).toBeEnabled();
    const input = page.locator(".settings-logo-picker input[type=file]").last();
    await input.setInputFiles({
      name: "invalid.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from("<svg/>"),
    });
    await expect(page.getByRole("alert")).toContainText(
      "Choose a non-empty JPG or PNG",
    );
    await expect(
      page.getByRole("group", { name: "Unsaved changes" }),
    ).toHaveCount(0);
    await input.setInputFiles({
      name: "large.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
    });
    await expect(page.getByRole("alert")).toContainText(
      "Choose a non-empty JPG or PNG",
    );
    await input.setInputFiles(await imageFile(page, "logo.png"));
    await expect(
      page.getByRole("button", { name: "Save Changes", exact: true }),
    ).toBeEnabled();
    await expect(page.locator(".settings-logo-preview img")).toBeVisible();
    await page
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(
      page.getByRole("group", { name: "Unsaved changes" }),
    ).toHaveCount(0);
    const saved = (await (await adminApi.get("/api/admin/presentation")).json())
      .logo;
    expect(saved).toContain("/files/");
    await page.reload();
    await expect(page.locator(".settings-logo-preview img")).toHaveAttribute(
      "src",
      saved,
    );
    const chooser = page.waitForEvent("filechooser");
    await page.locator(".settings-logo-preview").click();
    await (
      await chooser
    ).setFiles(await imageFile(page, "replacement-logo.png"));
    await expect(
      page.getByRole("button", { name: "Save Changes", exact: true }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.locator(".settings-logo-preview img")).toHaveAttribute(
      "src",
      saved,
    );
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/admin/uploads", async (route) => {
      await gate;
      await route.continue().catch(() => {});
    });
    try {
      await page
        .locator(".settings-logo-picker input[type=file]")
        .last()
        .setInputFiles(await imageFile(page, "pending-logo.png"));
      const footer = page.getByRole("group", { name: "Unsaved changes" });
      await expect(footer).toBeVisible();
      await expect(
        footer.getByRole("button", { name: "Save Changes", exact: true }),
      ).toBeDisabled();
      await footer.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(footer).toHaveCount(0);
      await expect(page.locator(".settings-logo-preview img")).toHaveAttribute(
        "src",
        saved,
      );
    } finally {
      release();
    }
  } finally {
    expect(
      (await adminApi.put("/api/admin/presentation", { data: original })).ok(),
    ).toBeTruthy();
  }
});
