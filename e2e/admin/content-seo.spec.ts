import { test, expect } from "../support/fixtures.js";
import { editCollection, imageFile } from "../support/actions.js";
import { apiURL } from "../support/environment.js";

for (const width of [1440, 390])
  test(`content preview replaces separate SEO fields at ${width}`, async ({
    adminPage: page,
    data,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/collections");
    const panel = await editCollection(page, data.travel.name);
    const preview = panel.getByRole("article", {
      name: "Search Preview",
      exact: true,
    });
    await expect(preview).toContainText(data.travel.name);
    await expect(
      panel.getByRole("textbox", { name: /SEO|Editorial/ }),
    ).toHaveCount(0);
    await expect(
      panel.getByRole("button", { name: "Save Changes", exact: true }),
    ).toHaveCount(0);
    await panel
      .getByRole("textbox", { name: "Name", exact: true })
      .fill("Outdoor Adventures");
    await panel
      .getByRole("textbox", { name: "Description", exact: true })
      .fill("A collection of outdoor memories.");
    await expect(preview).toContainText("Outdoor Adventures");
    await expect(preview).toContainText("A collection of outdoor memories.");
    const field = panel.getByRole("group", {
      name: "Banner Image",
      exact: true,
    });
    await field
      .locator("input[type=file]")
      .setInputFiles(await imageFile(page, "content-cover.png"));
    await expect(preview.locator("img")).toHaveAttribute("src", /^blob:/);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await panel.getByRole("button", { name: "Cancel", exact: true }).click();
    await editCollection(page, data.travel.name);
    await expect(preview).toContainText(data.travel.name);
    await expect(preview).not.toContainText("Outdoor Adventures");
  });

test("retired SEO and tags settings redirect to general and are absent from navigation", async ({
  adminPage: page,
}) => {
  for (const route of ["seo", "tags", "publishing"]) {
    await page.goto("/admin/settings/" + route);
    await expect(page).toHaveURL(/\/settings\/general$/);
    const nav = page.getByRole("navigation", { name: "Settings sections" });
    await expect(
      nav.getByRole("heading", { name: "Website", exact: true }),
    ).toHaveCount(0);
    await expect(nav.getByRole("link")).toHaveCount(4);
    await expect(
      nav.getByRole("link", { name: /^(SEO|Tags|Publishing)$/ }),
    ).toHaveCount(0);
  }
  await page.evaluate(() =>
    sessionStorage.setItem("vn-admin-settings-last-route", "publishing"),
  );
  await page.goto("/admin/settings");
  await expect(page).toHaveURL(/\/settings\/general$/);
});

test("resource edits remain usable when preview identity fails to load", async ({
  adminPage: page,
  data,
}) => {
  await page.route("**/api/admin/presentation", (r) =>
    r.fulfill({ status: 503, json: { message: "Unavailable" } }),
  );
  await page.goto("/admin/collections");
  const panel = await editCollection(page, data.travel.name);
  await expect(panel.getByRole("status")).toContainText(
    "Your content can still be saved.",
  );
  await panel
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("Draft description");
  await expect(
    panel.getByRole("button", { name: "Save Changes", exact: true }),
  ).toBeEnabled();
});

test("collection content is published as metadata even with legacy custom values", async ({
  adminApi,
  data,
  page,
}) => {
  test.setTimeout(90000);
  const original = await (await adminApi.get("/api/admin/presentation")).json();
  try {
    await adminApi.put("/api/admin/presentation", {
      data: {
        ...original,
        seo: {
          ...original.seo,
          [`collection:${data.travel.id}`]: {
            title: "Legacy collection SEO",
            description: "Legacy collection description",
            image: "",
            keywords: "",
          },
        },
      },
    });
    await adminApi.patch(`/api/admin/collections/${data.travel.id}`, {
      data: { description: "Travel memories from the collection content." },
    });
    expect((await adminApi.post("/api/admin/showcase/publish")).status()).toBe(
      202,
    );
    await expect
      .poll(
        async () =>
          await (
            await page.request.get(
              apiURL + `/collection/${data.travel.id}`,
            )
          ).text(),
        { timeout: 30000 },
      )
      .toContain('content="Travel memories from the collection content."');
    const html = await (
      await page.request.get(apiURL + `/collection/${data.travel.id}`)
    ).text();
    expect(html).toContain(data.travel.name);
    expect(html).not.toContain("Legacy collection SEO");
    expect(html).toContain('property="og:image"');
  } finally {
    await adminApi.put("/api/admin/presentation", { data: original });
  }
});
