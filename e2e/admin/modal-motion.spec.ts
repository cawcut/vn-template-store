import { test, expect, login } from "../support/fixtures.js";

for (const reduced of [false, true]) {
  test(`admin modal opening respects reduced motion: ${reduced}`, async ({
    page,
  }) => {
    await page.emulateMedia({
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    await login(page);
    await page.goto("/admin/settings/api");
    await page.evaluate(() => {
      (window as any).__modalAnimations = [];
      document.addEventListener("animationstart", (event) => {
        const element = event.target as HTMLElement;
        if (element.matches(".admin-modal, .admin-modal-overlay")) {
          (window as any).__modalAnimations.push({
            name: event.animationName,
            duration: getComputedStyle(element).animationDuration,
          });
        }
      });
    });
    await page.getByRole("button", { name: "Create New", exact: true }).click();
    const dialog = page.getByRole("dialog", {
      name: "Create Token",
      exact: true,
    });
    await expect(dialog).toBeVisible();
    if (reduced) {
      await expect(page.locator(".admin-modal")).toHaveCSS(
        "animation-name",
        "none",
      );
    } else {
      await expect
        .poll(() => page.evaluate(() => (window as any).__modalAnimations))
        .toEqual(
          expect.arrayContaining([
            { name: "modal-spring-up", duration: "0.32s" },
            { name: "modal-fade-in", duration: "0.1s" },
          ]),
        );
    }
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });
}
