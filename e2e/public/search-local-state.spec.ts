import { test, expect } from "../support/fixtures.js";

for (const scope of ["home", "collection", "tag"] as const) {
  test(`search stays local and reserves a blank result count while loading in ${scope}`, async ({
    page,
    data,
  }) => {
    const path =
      scope === "home"
        ? "/"
        : scope === "tag"
          ? "/tag/journey"
          : `/collection/${data.travel.id}`;
    await page.goto(path);
    await expect(page.locator(".showcase-card").first()).toBeVisible();
    const address = page.url();
    const count = page.locator(".showcase-result-count");
    await expect(count).toContainText("Showing");
    const height = (await count.boundingBox())!.height;
    let release!: () => void;
    let waiting = false;
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/public/**", async (route) => {
      if (
        new URL(route.request().url()).searchParams.get("q") === "Journey 01"
      ) {
        waiting = true;
        await hold;
      }
      await route.continue();
    });
    const search = page.getByRole("searchbox");
    await search.fill("Journey 01");
    await expect(count).toHaveText("");
    expect((await count.boundingBox())!.height).toBe(height);
    await search.press("Enter");
    await expect.poll(() => waiting).toBe(true);
    await expect(count).toHaveText("");
    expect((await count.boundingBox())!.height).toBe(height);
    expect(page.url()).toBe(address);
    release();
    await expect(page.locator(".showcase-title")).toHaveText(["Journey 01"]);
    await expect(count).toContainText("Showing 1 of 1 template");
    await page.locator(".showcase-card a").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(new URL(page.url()).searchParams.has("q")).toBe(false);
    await page.getByRole("button", { name: "Close template details" }).click();
    await expect(search).toHaveValue("Journey 01");
    await expect(page.locator(".showcase-title")).toHaveText(["Journey 01"]);
    expect(page.url()).toBe(address);
    await page.reload();
    await expect(page.getByRole("searchbox")).toHaveValue("");
  });
}

test("old query links initialize search then remove its value from the address", async ({
  page,
  data,
}) => {
  void data;
  await page.goto("/?q=Journey%2001");
  await expect(page.getByRole("searchbox")).toHaveValue("Journey 01");
  await expect(page.locator(".showcase-title")).toHaveText(["Journey 01"]);
  expect(new URL(page.url()).searchParams.has("q")).toBe(false);
});
