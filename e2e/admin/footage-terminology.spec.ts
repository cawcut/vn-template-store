import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";

test("Admin metadata and both preview entries use footage singular/plural while keeping clips payloads", async ({
  adminPage: page,
  adminApi,
}) => {
  test.setTimeout(120000);
  const original = await (await adminApi.get("/api/admin/templates/36")).json();
  try {
    for (const count of [1, 2]) {
      await page.goto("/admin/templates/36/edit");
      const panel = page.getByRole("dialog", {
        name: "Edit Template",
        exact: true,
      });
      const field = panel.getByRole("spinbutton", {
        name: "Footages",
        exact: true,
      });
      await expect(field).toBeVisible();
      await panel
        .getByRole("button", { name: "About Footages", exact: true })
        .click();
      await expect(page.getByRole("tooltip")).toHaveText(
        "Enter the number of replaceable footages in the template.",
      );
      await page.keyboard.press("Escape");
      if (count === 1) {
        await field.fill("-1");
        await panel
          .getByRole("button", { name: "Save Changes", exact: true })
          .click();
        await expect(
          panel.getByText("Footages must be a whole number of 0 or greater.", {
            exact: true,
          }),
        ).toBeVisible();
      }
      await field.fill(String(count));
      const saved = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/admin/templates/36") &&
          response.request().method() === "PATCH",
      );
      await panel
        .getByRole("button", { name: "Save Changes", exact: true })
        .click();
      const response = await saved;
      expect(response.ok()).toBeTruthy();
      expect(response.request().postDataJSON()).toMatchObject({ clips: count });
      await expect(panel).toHaveCount(0);
      const label = `${count} ${count === 1 ? "footage" : "footages"}`;
      await page.goto("/admin/templates/36");
      await expect(
        page.getByRole("dialog").locator(".showcase-meta"),
      ).toContainText(label);
      const detail = await (
        await page.request.get(apiURL + "/api/public/templates/36")
      ).json();
      expect(detail.clips).toBe(count);
      await page.goto("/en" + detail.path);
      await expect(page.locator(".showcase-meta")).toContainText(label);
      await page.reload();
      await expect(page.locator(".showcase-meta")).toContainText(label);
      await expect
        .poll(
          async () => {
            const published = await page.request.get(
              apiURL + "/en" + detail.path,
              { timeout: 30000 },
            );
            return (
              published.status() === 200 &&
              (await published.text()).includes(label)
            );
          },
          { timeout: 45000 },
        )
        .toBe(true);
    }
  } finally {
    expect(
      (
        await adminApi.patch("/api/admin/templates/36", {
          data: { clips: original.clips },
        })
      ).ok(),
    ).toBeTruthy();
  }
});
