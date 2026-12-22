import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";

test("saving only the store description refreshes public HTML without Publish Now", async ({
  adminPage: page,
  adminApi,
  data,
}) => {
  test.setTimeout(90000);
  void data;
  const original = await (await adminApi.get("/api/admin/presentation")).json();
  const description =
    "Store introduction changes without a manual publication.";
  try {
    await page.request.get(apiURL + "/");
    const before = await (
      await page.request.get(apiURL + "/showcase-status")
    ).json();
    await page.goto("/admin/settings/general");
    const field = page.getByRole("textbox", {
      name: "Description",
      exact: true,
    });
    await expect(field).toBeEnabled();
    await field.fill(description);
    await page
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(
      page.getByRole("group", { name: "Unsaved changes" }),
    ).toHaveCount(0);
    await page.reload();
    await expect(field).toHaveValue(description);
    const status = await (
      await page.request.get(apiURL + "/showcase-status")
    ).json();
    expect(status.invalidationEpoch).toBeGreaterThan(before.invalidationEpoch);
    await expect
      .poll(
        async () =>
          await (await page.request.get(apiURL + "/")).text(),
        { timeout: 30000 },
      )
      .toContain(`name="description" content="${description}"`);
    const html = await (await page.request.get(apiURL + "/")).text();
    expect(html).toContain(`name="description" content="${description}"`);
    await page.goto(apiURL + "/");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      description,
    );
    await page.reload();
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      description,
    );
  } finally {
    expect(
      (await adminApi.put("/api/admin/presentation", { data: original })).ok(),
    ).toBeTruthy();
  }
});
