import { test, expect } from "../support/fixtures.js";
import { imageFile } from "../support/actions.js";

for (const width of [1440, 390]) {
  test(`logo actions and layout remain stable at ${width}`, async ({
    adminPage: page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.route("**/api/admin/presentation", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), logo: "" },
      });
    });
    await page.goto("/admin/settings/general");
    const picker = page.locator(".settings-logo-picker");
    await expect(
      picker.getByRole("button", { name: "Change", exact: true }).last(),
    ).toBeEnabled();
    await expect(
      picker.getByRole("button", { name: "Reset", exact: true }),
    ).toBeDisabled();
    await expect(
      picker.getByRole("button", { name: "Reset", exact: true }),
    ).toHaveCSS("color", "rgb(153, 197, 255)");
    const name = page.getByRole("textbox", { name: "Name", exact: true });
    const before = await name.boundingBox();
    let uploads = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        request.url().endsWith("/api/admin/uploads")
      )
        uploads++;
    });
    await picker
      .locator("input[type=file]")
      .setInputFiles(await imageFile(page, "logo.png"));
    await expect(picker.locator(".settings-logo-preview img")).toHaveAttribute(
      "src",
      /^blob:/,
    );
    await expect(picker.getByRole("status")).toHaveCount(0);
    expect(uploads).toBe(0);
    await expect(
      picker.getByRole("button", { name: "Change", exact: true }).last(),
    ).toBeEnabled();
    const footer = page.getByRole("group", { name: "Unsaved changes" });
    await footer.getByRole("button", { name: "Cancel", exact: true }).click();
    expect(uploads).toBe(0);
    await picker
      .locator("input[type=file]")
      .setInputFiles(await imageFile(page, "logo.png"));
    const after = await name.boundingBox();
    expect(after!.x).toBe(before!.x);
    expect(after!.y).toBe(before!.y);
    const change = await picker
      .getByRole("button", { name: "Change", exact: true })
      .last()
      .boundingBox();
    const remove = await picker
      .getByRole("button", { name: "Reset", exact: true })
      .boundingBox();
    expect(remove!.x - change!.x - change!.width).toBeCloseTo(16, 0);
    const resetButton = picker.getByRole("button", {
      name: "Reset",
      exact: true,
    });
    await resetButton.focus();
    await expect(resetButton).toHaveCSS("outline-style", "none");
    const inputColor = await name.evaluate(
      (element) => getComputedStyle(element).color,
    );
    const inputBackground = await name.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );
    const buttonColor = await resetButton.evaluate(
      (element) => getComputedStyle(element).color,
    );
    let releaseSave!: () => void;
    const saveGate = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    await page.route("**/api/admin/uploads", async (route) => {
      await saveGate;
      await route.continue();
    });
    await page.unroute("**/api/admin/presentation");
    await page
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(page.locator(".settings-form-fields")).toHaveAttribute(
      "inert",
      "",
    );
    await expect(name).toHaveCSS("color", inputColor);
    await expect(name).toHaveCSS("background-color", inputBackground);
    await expect(resetButton).toHaveCSS("color", buttonColor);
    releaseSave();
    await expect(footer).toHaveCount(0);
    expect(uploads).toBe(1);
    await picker.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(
      picker.getByRole("button", { name: "Change", exact: true }).last(),
    ).toBeVisible();
    await expect(
      picker.getByRole("button", { name: "Reset", exact: true }),
    ).toBeDisabled();
    await expect(footer).toBeVisible();
    await footer.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(footer).toHaveCount(0);
  });
}
