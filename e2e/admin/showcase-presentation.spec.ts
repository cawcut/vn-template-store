import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";

test("published metadata uses store content and ignores legacy SEO overrides", async ({
  adminPage: page,
  adminApi,
  data,
}) => {
  test.setTimeout(90000);
  void data;
  const settings = await (await adminApi.get("/api/admin/settings")).json();
  const original = await (await adminApi.get("/api/admin/presentation")).json();
  try {
    await adminApi.put("/api/admin/presentation", {
      data: {
        ...original,
        seo: {
          ...original.seo,
          templates: {
            title: "Obsolete SEO override",
            description: "Obsolete description",
            image: "",
            keywords: "private-keywords",
          },
        },
      },
    });
    await page.goto("/admin/settings/general");
    const name = page.getByRole("textbox", { name: "Name", exact: true });
    await expect(name).toBeEnabled();
    await name.fill("Content SEO Store");
    await page
      .getByRole("textbox", { name: "Description", exact: true })
      .fill("Video templates for real memories.");
    const preview = page.getByRole("article", {
      name: "Search Preview",
      exact: true,
    });
    await expect(preview).toContainText("Content SEO Store");
    await expect(preview).toContainText("Video templates for real memories.");
    await page
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(
      page.getByRole("group", { name: "Unsaved changes" }),
    ).toHaveCount(0);
    expect((await adminApi.post("/api/admin/showcase/publish")).status()).toBe(
      202,
    );
    await expect
      .poll(
        async () =>
          await (await page.request.get(apiURL + "/")).text(),
        { timeout: 30000 },
      )
      .toContain("<title>Content SEO Store</title>");
    const html = await (await page.request.get(apiURL + "/")).text();
    expect(html).toContain('content="Video templates for real memories."');
    expect(html).not.toContain("Obsolete SEO override");
    expect(html).not.toContain("private-keywords");
  } finally {
    await adminApi.put("/api/admin/settings", {
      data: { store_name: settings.store_name },
    });
    await adminApi.put("/api/admin/presentation", { data: original });
  }
});
