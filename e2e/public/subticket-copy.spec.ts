import { test, expect } from "../support/fixtures.js";
import { apiURL } from "../support/environment.js";
const cases = [
  ["pt-BR", "Exibindo 6 de 30 modelos", "0 usos", "3 clipes", "Mais modelos"],
  [
    "es-ES",
    "Mostrando 6 de 30 plantillas",
    "0 usos",
    "3 fragmentos",
    "M\u00e1s plantillas",
  ],
  [
    "fr-FR",
    "Affichage de 6 sur 30 mod\u00e8les",
    "0 utilisation",
    "3 extraits",
    "Plus de mod\u00e8les",
  ],
  [
    "ko",
    "\ud15c\ud50c\ub9bf 30\uac1c \uc911 6\uac1c \ud45c\uc2dc",
    "\uc0ac\uc6a9 \ud69f\uc218 0",
    "3 \ud074\ub9bd",
    "\ud15c\ud50c\ub9bf \ub354 \ubcf4\uae30",
  ],
  [
    "hi",
    "30 \u092e\u0947\u0902 \u0938\u0947 6 \u091f\u0947\u092e\u094d\u092a\u094d\u0932\u0947\u091f \u0926\u093f\u0916 \u0930\u0939\u0947 \u0939\u0948\u0902",
    "0 \u0909\u092a\u092f\u094b\u0917",
    "3 \u0915\u094d\u0932\u093f\u092a",
    "\u0914\u0930 \u091f\u0947\u092e\u094d\u092a\u0932\u0947\u091f",
  ],
  [
    "ja",
    "30\u4ef6\u4e2d6\u4ef6\u306e\u30c6\u30f3\u30d7\u30ec\u30fc\u30c8\u3092\u8868\u793a",
    "0 \u56de\u306e\u4f7f\u7528",
    "3 \u30af\u30ea\u30c3\u30d7",
    "\u30c6\u30f3\u30d7\u30ec\u30fc\u30c8\u3092\u3082\u3063\u3068\u898b\u308b",
  ],
  [
    "zh-CN",
    "\u663e\u793a 6 / 30 \u4e2a\u6a21\u677f",
    "0 \u6b21\u4f7f\u7528",
    "3 \u4e2a\u7247\u6bb5",
    "\u66f4\u591a\u6a21\u677f",
  ],
  [
    "zh-TW",
    "\u986f\u793a 6 / 30 \u500b\u6a21\u677f",
    "0 \u6b21\u4f7f\u7528",
    "3 \u500b\u7247\u6bb5",
    "\u66f4\u591a\u6a21\u677f",
  ],
];
test("localized counts render in static HTML and remain translated after hydration", async ({
  page,
  data,
}) => {
  void data;
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [locale, count, uses, clips, more] of cases) {
    const url = apiURL + "/" + locale + "/tag/journey/page/2";
    const response = await page.request.get(url);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain(count);
    await page.goto(url);
    await expect(page.locator(".showcase-result-count")).toHaveText(count);
    await expect(page.locator(".collection-more-templates")).toHaveText(more);
    await page.locator(".showcase-card a").first().click();
    await expect(
      page.getByRole("dialog").locator(".showcase-meta"),
    ).toContainText(uses);
    await expect(
      page.getByRole("dialog").locator(".showcase-meta"),
    ).toContainText(clips);
    const detail = await page.request.get(page.url());
    const html = await detail.text();
    expect(html).toContain(uses);
    expect(html).toContain(clips);
    await page.goto(apiURL + "/" + locale + "/collections");
    const collectionCount = page
      .locator(".collection-card")
      .filter({
        has: page.getByRole("heading", { name: data.travel.name, exact: true }),
      })
      .locator(".collection-card-title > span");
    await expect(collectionCount).toBeVisible();
    await expect(collectionCount).not.toContainText(/?/i);
    if (locale === "ja")
      await expect(collectionCount).toHaveText(/^[0-9]+\u4ef6$/);
    await page.goto(url);
    await page.locator(".showcase-card a").first().click();
    await page.reload();
    await expect(
      page.getByRole("dialog").locator(".showcase-meta"),
    ).toContainText(clips);
  }
  expect(errors).toEqual([]);
});
test("Portuguese empty states and search copy use Portuguese across shared pages", async ({
  page,
  data,
}) => {
  void data;
  await page.goto(apiURL + "/pt-BR/");
  await expect(page.getByRole("searchbox")).toHaveAttribute(
    "placeholder",
    "Busque por nome ou digite # para etiquetas",
  );
  await page.getByRole("searchbox").fill("subticket-no-result-30198");
  await page.getByRole("searchbox").press("Enter");
  await expect(
    page.getByText("Nenhum modelo correspondente", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Tente uma palavra-chave de pesquisa diferente.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page
      .locator(".showcase-empty")
      .getByRole("button", { name: "Limpar pesquisa", exact: true }),
  ).toBeVisible();
  await page.goto(apiURL + "/pt-BR/collections");
  await page.getByRole("searchbox").fill("subticket-no-result-30198");
  await page.getByRole("searchbox").press("Enter");
  await expect(
    page.getByText("Nenhuma cole\u00e7\u00e3o correspondente", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator(".showcase-empty")
      .getByRole("button", { name: "Limpar pesquisa", exact: true }),
  ).toBeVisible();
});
