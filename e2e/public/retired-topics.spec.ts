import { test, expect } from "../support/fixtures.js";
import { apiURL, webURL } from "../support/environment.js";
import { mkdirSync } from "node:fs";

test("removed collections and tags retain their headers with empty template lists", async ({
  page,
  request,
  adminApi,
  data,
}) => {
  test.setTimeout(120_000);
  const tag = "retired-" + data.suffix;
  const title = "Retired collection " + data.suffix;
  const description = "The original collection description.";
  const templates = await (
    await adminApi.get("/api/admin/templates?page_size=100")
  ).json();
  const affected = templates.items.slice(0, 25);
  expect(affected).toHaveLength(25);
  const setTags = async (tags: string[]) => {
    for (const template of affected)
      expect(
        (
          await adminApi.patch("/api/admin/templates/" + template.id, {
            data: { tags },
          })
        ).ok(),
      ).toBeTruthy();
  };
  await setTags([tag]);
  const collection = await data.create({
    name: title,
    keyword: tag,
    description,
    banner_file_id: data.travel.banner_file_id,
    featured: true,
  });
  const publish = async () => {
    expect(
      (
        await adminApi.post("/api/admin/showcase/publish", { data: {} })
      ).status(),
    ).toBe(202);
    await expect
      .poll(
        async () =>
          (await (await adminApi.get("/api/admin/showcase")).json()).state,
        { timeout: 45_000 },
      )
      .toBe("published");
  };
  await request.get(apiURL + "/");
  await publish();
  const publicCollection = await (
    await request.get(apiURL + "/api/public/collections/" + collection.id)
  ).json();
  const collectionPath = "/collection/" + publicCollection.slug;
  const tagPath = "/tag/" + tag;
  await page.goto(apiURL + collectionPath);
  const hero = page.locator(".collection-detail-hero");
  await expect(
    hero.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await expect(hero.locator("img")).toBeVisible();
  await expect(page.locator(".showcase-card").first()).toBeVisible();
  expect(
    (
      await adminApi.patch("/api/admin/collections/" + collection.id, {
        data: { visible: false },
      })
    ).ok(),
  ).toBeTruthy();
  await publish();
  for (const stage of ["unlisted", "deleted"]) {
    if (stage === "deleted") {
      expect(
        (await adminApi.delete("/api/admin/collections/" + collection.id)).ok(),
      ).toBeTruthy();
      await publish();
    }
    expect((await page.goto(apiURL + collectionPath))?.status()).toBe(200);
    await expect(
      hero.getByRole("heading", { name: publicCollection.slug, exact: true }),
    ).toBeVisible();
    await expect(hero.getByText(description)).toHaveCount(0);
    await expect(hero.locator("img")).toHaveCount(0);
    await expect(hero.getByText("HOT", { exact: true })).toHaveCount(0);
    await expect(
      page.getByText("No templates available yet", { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".showcase-card")).toHaveCount(0);
    expect(page.url()).toBe(apiURL + collectionPath);
    expect(
      (await page.goto(apiURL + collectionPath + "/page/2"))?.status(),
    ).toBe(200);
    await expect(
      hero.getByRole("heading", { name: publicCollection.slug, exact: true }),
    ).toBeVisible();
    await expect(page.locator(".showcase-card")).toHaveCount(0);
    await page.goto(apiURL + collectionPath);
    await page.reload();
    await expect(
      hero.getByRole("heading", { name: publicCollection.slug, exact: true }),
    ).toBeVisible();
  }
  await page.goto(apiURL + tagPath);
  await expect(page.locator(".showcase-card").first()).toBeVisible();
  const gradient = await hero.evaluate((element) =>
    getComputedStyle(element).getPropertyValue("--topic-gradient"),
  );
  await setTags([]);
  await publish();
  expect((await page.goto(apiURL + tagPath))?.status()).toBe(200);
  await expect(
    hero.getByRole("heading", { name: tag, exact: true }),
  ).toBeVisible();
  expect(
    await hero.evaluate((element) =>
      getComputedStyle(element).getPropertyValue("--topic-gradient"),
    ),
  ).toBe(gradient);
  await expect(
    page.getByText("No templates available yet", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".showcase-card")).toHaveCount(0);
  await page.reload();
  await expect(
    hero.getByRole("heading", { name: tag, exact: true }),
  ).toBeVisible();
  expect((await page.goto(apiURL + tagPath + "/page/2"))?.status()).toBe(200);
  await expect(
    hero.getByRole("heading", { name: tag, exact: true }),
  ).toBeVisible();
  await expect(page.locator(".showcase-card")).toHaveCount(0);
  await page.goto(webURL + collectionPath);
  await expect(
    hero.getByRole("heading", { name: publicCollection.slug, exact: true }),
  ).toBeVisible();
  await expect(hero.locator("img")).toHaveCount(0);
  await expect(hero.getByText("HOT", { exact: true })).toHaveCount(0);
  await expect(
    page.getByText("No templates available yet", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".showcase-card")).toHaveCount(0);
  await page.goto(webURL + tagPath);
  await expect(
    hero.getByRole("heading", { name: tag, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("No templates available yet", { exact: true }),
  ).toBeVisible();
  const sitemap = await (await request.get(apiURL + "/sitemap.xml")).text();
  expect(sitemap).not.toContain(tagPath);
  expect(sitemap).not.toContain(collectionPath);
  mkdirSync("test-results/screenshots/retired-topics", { recursive: true });
  await page.screenshot({
    path: "test-results/screenshots/retired-topics/tag.png",
    fullPage: true,
  });
  await page.goto(apiURL + collectionPath);
  await page.screenshot({
    path: "test-results/screenshots/retired-topics/collection.png",
    fullPage: true,
  });
});
