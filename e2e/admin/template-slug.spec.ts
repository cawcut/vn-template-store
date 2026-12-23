import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";

test("the Admin editor updates the Korean detail URL and published sitemap", async ({
  adminPage,
  adminApi,
  request,
  page,
}) => {
  test.setTimeout(90000);
  const id = 36;
  const endpoint = `/api/admin/templates/${id}`;
  const before = await (await adminApi.get(endpoint)).json();
  const previous = await (
    await request.get(apiURL + `/api/public/templates/${id}`)
  ).json();
  const originalSlug =
    before.slug ?? decodeURIComponent(previous.path.split("/")[2]);
  const title = "스트리트 스냅";
  const slug = "스트리트-스냅";
  const expectedPath = `/template/${encodeURIComponent(slug)}/${id}`;

  try {
    await adminPage.goto(`/admin/templates/${id}/edit`);
    const dialog = adminPage.getByRole("dialog", {
      name: "Edit Template",
      exact: true,
    });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("textbox", { name: "URL slug", exact: true }),
    ).toHaveCount(0);
    await expect(
      dialog.getByRole("button", { name: "Use current title", exact: true }),
    ).toHaveCount(0);
    await dialog
      .getByRole("textbox", { name: "Title", exact: true })
      .fill(title);
    await dialog
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(dialog).toBeHidden();

    const current = await (
      await request.get(apiURL + `/api/public/templates/${id}`)
    ).json();
    expect(current.path).toBe(expectedPath);
    expect(
      (await request.get(apiURL + previous.path, { maxRedirects: 0 })).status(),
    ).toBe(404);
    await expect
      .poll(
        async () =>
          (
            await request.get(apiURL + expectedPath, { timeout: 30000 })
          ).status(),
        { timeout: 30000 },
      )
      .toBe(200);
    await expect
      .poll(async () => {
        const sitemap = await (
          await request.get(apiURL + "/sitemap.xml")
        ).text();
        return (
          sitemap.includes(expectedPath) &&
          !sitemap.includes(previous.path + "</loc>")
        );
      })
      .toBe(true);
    await expect
      .poll(async () => {
        const home = await (await request.get(apiURL + "/")).text();
        return (
          home.includes(`href="${expectedPath}"`) &&
          !home.includes(`href="${previous.path}"`)
        );
      })
      .toBe(true);
    await page.goto(previous.path);
    await expect(
      page.getByRole("heading", { name: "Template Not Found", exact: true }),
    ).toBeVisible();

    const customSlug = "나만의-슬러그";
    const custom = await adminApi.patch(endpoint, {
      data: { slug: customSlug },
    });
    expect(custom.ok()).toBe(true);
    expect((await custom.json()).slug).toBe(customSlug);

    await adminPage.goto(`/admin/templates/${id}/edit`);
    const description = "Description updated without changing the title.";
    await dialog
      .getByRole("textbox", { name: "Description", exact: true })
      .fill(description);
    await dialog
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(dialog).toBeHidden();
    const updated = await (await adminApi.get(endpoint)).json();
    expect(updated.description).toBe(description);
    expect(updated.slug).toBe(customSlug);
  } finally {
    const restored = await adminApi.patch(endpoint, {
      data: {
        title: before.title,
        description: before.description,
        slug: originalSlug,
      },
    });
    expect(restored.ok()).toBe(true);
  }
});
