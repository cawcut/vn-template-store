import { test, expect } from "../support/fixtures.js";

for (const [module, entity, action, field] of [
  ["collections", "Collection", "Publish", "Name"],
  ["categories", "Category", "Show Visibility", "Name"],
  ["templates", "Template", "Publish", "Title"],
] as const) {
  for (const operation of ["single", "bulk"] as const) {
    test(`Add ${entity} stays usable during ${operation} table requests`, async ({
      adminPage: page,
      data,
    }) => {
      void data;
      await page.goto(`/admin/${module}`);
      const row = page.locator("tbody tr").first();
      await expect(row).toBeVisible();
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let started!: () => void;
      const requestStarted = new Promise<void>((resolve) => {
        started = resolve;
      });
      await page.route(`**/api/admin/${module}/**`, async (route) => {
        if (route.request().method() !== "PATCH") return route.continue();
        started();
        await gate;
        await route.continue();
      });
      if (operation === "single") {
        await row
          .getByRole("switch")
          .first()
          .locator("xpath=ancestor::label[1]")
          .click();
      } else {
        await row
          .getByRole("checkbox")
          .locator("xpath=ancestor::label[1]")
          .click();
        const actions = page.locator(".template-bulk-actions");
        const button = actions.getByRole("button", {
          name: action,
          exact: true,
        });
        if (!(await button.count())) {
          await actions
            .getByRole("button", { name: "More Actions", exact: true })
            .click();
          await page
            .getByRole("menuitem", { name: action, exact: true })
            .click();
        } else await button.click();
      }
      try {
        await requestStarted;
        const add = page.getByRole("button", {
          name: `Add ${entity}`,
          exact: true,
        });
        await expect(add).toBeEnabled();
        await add.click();
        const panel = page.getByRole("dialog", {
          name: `Add ${entity}`,
          exact: true,
        });
        await expect(panel).toBeVisible();
        await panel
          .getByRole("textbox", { name: field, exact: true })
          .fill("Pending request draft");
        const saved = page.waitForResponse(
          (response) =>
            response.request().method() === "PATCH" &&
            response.url().includes(`/api/admin/${module}/`),
        );
        release();
        expect((await saved).ok()).toBeTruthy();
        await expect(
          panel.getByRole("textbox", { name: field, exact: true }),
        ).toHaveValue("Pending request draft");
        await expect(panel).toBeVisible();
      } finally {
        release();
      }
    });
  }
}
