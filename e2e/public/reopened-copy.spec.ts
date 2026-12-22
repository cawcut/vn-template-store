import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";
const subtitles = [
  [
    "zh-CN",
    "\u9884\u89c8\u6a21\u677f\uff0c\u5728VN App\u5185\u626b\u63cf\u4e8c\u7ef4\u7801\uff0c\u6dfb\u52a0\u60a8\u81ea\u5df1\u7684\u7167\u7247\u548c\u89c6\u9891\u3002",
  ],
  [
    "zh-TW",
    "\u9810\u89bd\u6a21\u677f\uff0c\u5728 VN \u61c9\u7528\u7a0b\u5f0f\u5167\u6383\u63cf\u4e8c\u7dad\u78bc\uff0c\u65b0\u589e\u60a8\u81ea\u5df1\u7684\u7167\u7247\u548c\u5f71\u7247\u3002",
  ],
];
test("approved Chinese home subtitles and Traditional Chinese counts survive static rendering and refresh", async ({
  page,
  data,
}) => {
  void data;
  test.setTimeout(90000);
  for (const [locale, subtitle] of subtitles) {
    const url = apiURL + "/" + locale + "/";
    // The first content request also publishes the disposable store's snapshots.
    const response = await page.request.get(url, { timeout: 30000 });
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain(subtitle);
    await page.goto(url);
    await expect(page.locator(".showcase-introduction p")).toHaveText(subtitle);
    await page.reload();
    await expect(page.locator(".showcase-introduction p")).toHaveText(subtitle);
  }
  const url = apiURL + "/zh-TW/tag/journey/page/2";
  const response = await page.request.get(url);
  expect(await response.text()).toContain(
    "\u986f\u793a 6 / 30 \u500b\u6a21\u677f",
  );
  await page.goto(url);
  await expect(page.locator(".showcase-result-count")).toHaveText(
    "\u986f\u793a 6 / 30 \u500b\u6a21\u677f",
  );
  await page.reload();
  await expect(page.locator(".showcase-result-count")).toHaveText(
    "\u986f\u793a 6 / 30 \u500b\u6a21\u677f",
  );
});
test("Portuguese reset copy is shared by all three search scopes and Download VN stays title case", async ({
  page,
  data,
}) => {
  await page.goto(apiURL + "/pt-BR/");
  await expect(page.locator(".showcase-header-download")).toHaveText(
    "Baixar VN",
  );
  await page.locator(".showcase-card a").first().click();
  await expect(
    page.getByRole("dialog").locator(".showcase-app-download a"),
  ).toHaveText("Baixar VN");
  for (const [path, title, description, action] of [
    [
      "/pt-BR/",
      "Nenhum modelo correspondente",
      "Tente uma palavra-chave de pesquisa diferente.",
      "Limpar pesquisa",
    ],
    [
      "/pt-BR/collection/" + data.travel.id,
      "Nenhum modelo correspondente",
      "Tente uma palavra-chave de pesquisa diferente.",
      "Limpar pesquisa",
    ],
    [
      "/pt-BR/collections",
      "Nenhuma cole\u00e7\u00e3o correspondente",
      "Tente uma palavra-chave de pesquisa diferente.",
      "Limpar pesquisa",
    ],
  ]) {
    await page.goto(apiURL + path);
    await page.getByRole("searchbox").fill("reopened-copy-no-results");
    await page.getByRole("searchbox").press("Enter");
    const empty = page.locator(".showcase-empty");
    await expect(empty.getByText(title, { exact: true })).toBeVisible();
    await expect(empty.getByText(description, { exact: true })).toBeVisible();
    await expect(
      empty.getByRole("button", { name: action, exact: true }),
    ).toBeVisible();
    await empty.getByRole("button", { name: action, exact: true }).click();
    await expect(
      page
        .locator(
          path.endsWith("/collections") ? ".collection-card" : ".showcase-card",
        )
        .first(),
    ).toBeVisible();
  }
});
