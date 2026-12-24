import { test, expect } from "../support/fixtures.js";

test("production storefront queues conversion events without sending live analytics", async ({
  page,
}) => {
  test.skip(
    process.env.E2E_ANALYTICS !== "production",
    "Requires the production analytics preview configuration",
  );
  await page.route("https://www.googletagmanager.com/**", (route) =>
    route.abort(),
  );
  await page.addInitScript(() => {
    document.addEventListener("click", (event) => {
      const link = (event.target as Element)?.closest?.("a");
      if (
        link &&
        /^https?:/.test(link.href) &&
        new URL(link.href).origin !== location.origin
      )
        event.preventDefault();
    });
  });
  const events = () =>
    page.evaluate(() =>
      ((window as any).dataLayer ?? [])
        .filter((item: any) => item[0] === "event")
        .map((item: any) => ({ event: item[1], ...item[2] })),
    );
  await page.goto("/");
  await expect(page.locator(".showcase-card a").first()).toBeVisible();
  await expect
    .poll(
      async () =>
        (await events()).filter((item: any) => item.event === "page_view")
          .length,
    )
    .toBe(1);
  await page.locator(".showcase-card a").first().click();
  await expect
    .poll(
      async () =>
        (await events()).filter(
          (item: any) => item.event === "Template_Preview_Open",
        ).length,
    )
    .toBe(1);
  const preview = (await events()).find(
    (item: any) => item.event === "Template_Preview_Open",
  );
  const detailUrl = page.url();
  expect(preview.display_mode).toBe("modal");
  expect(preview.card_position).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".showcase-app-open-primary").click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect
    .poll(
      async () =>
        (await events()).filter(
          (item: any) => item.event === "Use_Template_Click",
        ).length,
    )
    .toBe(1);
  await page.locator(".showcase-close").click();
  await expect(page.locator(".showcase-modal")).toHaveCount(0);
  const search = page.getByRole("searchbox");
  await search.fill("analytics-no-results-xyz");
  await search.press("Enter");
  await expect
    .poll(
      async () =>
        (await events()).filter((item: any) => item.event === "search").length,
    )
    .toBe(1);
  expect(
    (await events()).find((item: any) => item.event === "search").result_count,
  ).toBe(0);
  await page.locator(".showcase-header-download").click();
  await expect
    .poll(
      async () =>
        (await events()).filter(
          (item: any) => item.event === "Download_Click_Nav",
        ).length,
    )
    .toBe(1);
  await page.goto("/about");
  await page
    .locator('a[href*="github.com/cawcut/vn-template-store/blob/main/LICENSE"]')
    .click();
  await expect
    .poll(
      async () =>
        (await events()).filter(
          (item: any) => item.event === "Outbound_Link_Click",
        ).length,
    )
    .toBe(1);
  await page.locator('.store-about-cta-actions a[href$="/how-to-use"]').focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/how-to-use$/);
  await expect
    .poll(
      async () =>
        (await events()).filter(
          (item: any) => item.event === "How_To_Use_Click",
        ).length,
    )
    .toBe(1);
  const guide = (await events()).find(
    (item: any) => item.event === "How_To_Use_Click",
  );
  expect(guide.source_page).toBe("/about");
  expect(guide.link_position).toBe("about");
  await page
    .locator(
      '.showcase-footer a[href="https://vlognow.me/help/templates/template-store"]',
    )
    .click();
  await expect
    .poll(
      async () =>
        (await events()).filter(
          (item: any) => item.event === "How_To_Use_Click",
        ).length,
    )
    .toBe(2);
  const footerGuide = (await events())
    .filter((item: any) => item.event === "How_To_Use_Click")
    .at(-1);
  expect(footerGuide.link_position).toBe("footer");
  expect(footerGuide.source_page).toBe("/how-to-use");
  expect(
    (await events()).filter(
      (item: any) => item.event === "Outbound_Link_Click",
    ),
  ).toHaveLength(1);
  await page.goto(detailUrl);
  await expect
    .poll(
      async () =>
        (await events()).filter(
          (item: any) => item.event === "Template_Preview_Open",
        ).length,
    )
    .toBe(1);
  expect(
    (await events()).find((item: any) => item.event === "Template_Preview_Open")
      .display_mode,
  ).toBe("standalone");
  await page.reload();
  await expect
    .poll(
      async () =>
        (await events()).filter((item: any) => item.event === "page_view")
          .length,
    )
    .toBe(1);
  await page.goto("/login");
  expect(await events()).toHaveLength(0);
});
