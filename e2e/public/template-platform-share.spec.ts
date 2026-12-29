import { test, expect } from "../support/fixtures.js";
import { webURL } from "../support/environment.js";

test.use({ baseURL: "http://share.example.test" });
test.beforeEach(async ({ page }) => {
  await page.route("http://share.example.test/**", async (route) => {
    const source = new URL(route.request().url());
    const response = await route.fetch({
      url: webURL + source.pathname + source.search,
    });
    await route.fulfill({ response });
  });
});

for (const width of [1440, 390]) {
  for (const mode of ["page", "modal"]) {
    test(`platform sharing in ${mode} at ${width}`, async ({ page, data }) => {
      void data;
      await page.setViewportSize({ width, height: 800 });
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: async (text: string) => {
              (window as any).copiedShare = text;
            },
          },
        });
      });
      // Check the readable fallback too; third-party icon availability must not block sharing.
      await page.route("https://static.addtoany.com/**", (route) =>
        route.abort(),
      );
      if (mode === "modal") {
        await page.goto("/");
        await page.locator(".showcase-card a").first().click();
        await expect(page.locator(".showcase-overlay")).toBeVisible();
      } else await page.goto("/template/journey-33/33?source=list");
      const trigger = page.locator(".showcase-share");
      if (width === 390) {
        const alignment = await page
          .locator(".showcase-detail-title")
          .evaluate((node) => {
            const button = node.querySelector(".showcase-share")!;
            return Math.abs(
              node.getBoundingClientRect().right -
                button.getBoundingClientRect().right,
            );
          });
        expect(alignment).toBeLessThan(1);
      }
      await trigger.click();
      const dialog = page.getByRole("dialog", {
        name: "Share Template",
        exact: true,
      });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("link")).toHaveCount(3);
      const link = dialog.getByLabel("Template Link", { exact: true });
      const url = await link.inputValue();
      expect(new URL(url).pathname).toMatch(/^\/template\/\d+$/);
      expect(new URL(url).search).toBe("");
      const facebook = dialog.getByRole("link", { name: "Share on Facebook" });
      const target = new URL((await facebook.getAttribute("href"))!);
      expect(target.origin).toBe("https://www.addtoany.com");
      expect(target.pathname).toBe("/add_to/facebook");
      expect(target.searchParams.get("linkurl")).toBe(url);
      expect(target.searchParams.get("linkname")).toBeTruthy();
      await expect(facebook).toHaveAttribute("target", "_blank");
      await expect(facebook).toHaveAttribute("rel", "noopener noreferrer");
      await dialog.locator(".template-share-copy").click();
      await expect(
        dialog.getByRole("button", { name: "Copied", exact: true }),
      ).toBeVisible();
      expect(await page.evaluate(() => (window as any).copiedShare)).toBe(url);
      await expect(dialog.locator(".template-share-copy svg")).toHaveCSS(
        "color",
        "rgb(57, 204, 100)",
      );
      if (width === 390) {
        const sheet = await page.locator(".template-share-sheet").boundingBox();
        expect(sheet!.x).toBe(0);
        expect(Math.abs(sheet!.y + sheet!.height - 800)).toBeLessThan(2);
      } else {
        const button = await trigger.boundingBox();
        const popover = await page
          .locator(".template-share-popover")
          .boundingBox();
        expect(
          Math.abs(popover!.x + popover!.width - button!.x - button!.width),
        ).toBeLessThan(2);
      }
      await page.screenshot({
        path: `.vscode/test/CAWP-31235/platform-${mode}-${width}.png`,
      });
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
      if (mode === "modal")
        await expect(page.locator(".showcase-overlay")).toBeVisible();
      await trigger.click();
      await expect(
        page.getByRole("dialog", { name: "Share Template", exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Close sharing", exact: true })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Share Template", exact: true }),
      ).toHaveCount(0);
    });
  }
}

test("copy failure leaves the template link available for manual copying", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new Error("denied");
        },
      },
    });
    document.execCommand = () => false;
  });
  await page.goto("/template/journey-33/33");
  await page.locator(".showcase-share").click();
  const dialog = page.getByRole("dialog", { name: "Share Template" });
  await dialog.locator(".template-share-copy").click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Could not copy the link. Please try again.",
  );
  await expect(dialog.getByLabel("Template Link")).not.toHaveValue("");
  await expect(
    dialog.getByRole("button", { name: "Copied", exact: true }),
  ).toHaveCount(0);
});

test("all three platform entries open their provider without losing the template preview", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.context().route("https://www.addtoany.com/add_to/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Share provider test</title><p>Share destination</p>",
    }),
  );
  await page.goto("/template/journey-33/33");
  for (const [platform, service] of [
    ["Facebook", "facebook"],
    ["X", "x"],
    ["Pinterest", "pinterest"],
  ]) {
    const dialog = page.getByRole("dialog", {
      name: "Share Template",
      exact: true,
    });
    if (!(await dialog.isVisible()))
      await page.locator(".showcase-share").click();
    await expect(dialog.getByRole("link")).toHaveCount(3);
    await expect(
      dialog.getByRole("link", { name: "Share on WhatsApp", exact: true }),
    ).toHaveCount(0);
    await expect(
      dialog.getByRole("link", { name: "Share on Email", exact: true }),
    ).toHaveCount(0);
    const pending = page.waitForEvent("popup");
    await dialog
      .getByRole("link", { name: "Share on " + platform, exact: true })
      .click();
    const destination = await pending;
    await destination.waitForLoadState("domcontentloaded");
    const target = new URL(destination.url());
    expect(target.pathname).toBe("/add_to/" + service);
    expect(new URL(target.searchParams.get("linkurl")!).pathname).toBe(
      "/template/33",
    );
    expect(target.searchParams.get("linkname")).toBe("Journey 33");
    await destination.close();
    await expect(page).toHaveURL(/\/template\/journey-33\/33$/);
  }
});

test("local share destinations hide the platform row without hiding copy or poster actions", async ({
  page,
}) => {
  await page.goto(webURL + "/template/journey-33/33");
  await page.locator(".showcase-share").click();
  const dialog = page.getByRole("dialog", {
    name: "Share Template",
    exact: true,
  });
  await expect(dialog.locator(".template-share-networks")).toHaveCount(0);
  await expect(dialog.locator(".template-share-copy")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Create a Poster", exact: false }),
  ).toBeVisible();
});
