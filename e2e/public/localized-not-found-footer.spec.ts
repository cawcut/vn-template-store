import { test, expect } from "../support/fixtures.js";
import { apiURL, webURL } from "../support/environment.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildServer } from "../../src/server.js";
const expected = {
  en: [
    "404 - Not Found",
    "Sorry, it appears the page you're looking for no longer exists or may have been moved.",
    "Contact Support",
  ],
  "pt-BR": [
    "404 - P\u00e1gina n\u00e3o encontrada",
    "Desculpe, parece que a p\u00e1gina que voc\u00ea procura n\u00e3o existe mais ou foi movida.",
    "Suporte",
  ],
  "es-ES": [
    "404 - P\u00e1gina no encontrada",
    "Lo sentimos, parece que la p\u00e1gina que buscas ya no existe o ha sido movida.",
    "Soporte",
  ],
  "fr-FR": [
    "404 - Page introuvable",
    "D\u00e9sol\u00e9, la page que vous recherchez n'existe plus ou a \u00e9t\u00e9 d\u00e9plac\u00e9e.",
    "Assistance",
  ],
  ko: [
    "404 - \ud398\uc774\uc9c0\ub97c \ucc3e\uc744 \uc218 \uc5c6\uc74c",
    "\uc8c4\uc1a1\ud569\ub2c8\ub2e4. \ucc3e\uc73c\uc2dc\ub294 \ud398\uc774\uc9c0\uac00 \uc874\uc7ac\ud558\uc9c0 \uc54a\uac70\ub098 \uc774\ub3d9\ub418\uc5c8\uc744 \uc218 \uc788\uc2b5\ub2c8\ub2e4.",
    "\uace0\uac1d \uc9c0\uc6d0",
  ],
  hi: [
    "404 - \u092a\u0947\u091c \u0928\u0939\u0940\u0902 \u092e\u093f\u0932\u093e",
    "\u0915\u094d\u0937\u092e\u093e \u0915\u0930\u0947\u0902, \u0932\u0917\u0924\u093e \u0939\u0948 \u091c\u093f\u0938 \u092a\u0947\u091c \u0915\u094b \u0906\u092a \u0916\u094b\u091c \u0930\u0939\u0947 \u0939\u0948\u0902 \u0935\u0939 \u0905\u092c \u092e\u094c\u091c\u0942\u0926 \u0928\u0939\u0940\u0902 \u0939\u0948 \u092f\u093e \u0909\u0938\u0947 \u0938\u094d\u0925\u093e\u0928\u093e\u0902\u0924\u0930\u093f\u0924 \u0915\u0930 \u0926\u093f\u092f\u093e \u0917\u092f\u093e \u0939\u0948\u0964",
    "\u0939\u092e\u0938\u0947 \u0938\u0902\u092a\u0930\u094d\u0915 \u0915\u0930\u0947\u0902",
  ],
  ja: [
    "404 - \u30da\u30fc\u30b8\u304c\u898b\u3064\u304b\u308a\u307e\u305b\u3093",
    "\u7533\u3057\u8a33\u3042\u308a\u307e\u305b\u3093\u3002\u304a\u63a2\u3057\u306e\u30da\u30fc\u30b8\u306f\u5b58\u5728\u3057\u306a\u3044\u304b\u3001\u79fb\u52d5\u3055\u308c\u305f\u53ef\u80fd\u6027\u304c\u3042\u308a\u307e\u3059\u3002",
    "\u304a\u554f\u3044\u5408\u308f\u305b",
  ],
  "zh-CN": [
    "404 - \u9875\u9762\u672a\u627e\u5230",
    "\u62b1\u6b49\uff0c\u60a8\u8bbf\u95ee\u7684\u9875\u9762\u53ef\u80fd\u5df2\u4e0d\u5b58\u5728\u6216\u5df2\u88ab\u79fb\u52a8\u3002",
    "\u8054\u7cfb\u652f\u6301",
  ],
  "zh-TW": [
    "404 - \u627e\u4e0d\u5230\u9801\u9762",
    "\u62b1\u6b49\uff0c\u60a8\u8981\u5c0b\u627e\u7684\u9801\u9762\u53ef\u80fd\u5df2\u4e0d\u5b58\u5728\u6216\u5df2\u88ab\u79fb\u52d5\u3002",
    "\u806f\u7d61\u5ba2\u670d",
  ],
};

test("all nine locales render translated 404 HTML and footer links before and after hydration", async ({
  page,
  browser,
  adminApi,
  data,
}) => {
  void data;
  test.setTimeout(180000);
  const original = await (await adminApi.get("/api/admin/presentation")).json();
  const plainContext = await browser.newContext({ javaScriptEnabled: false });
  const plain = await plainContext.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    expect(
      (
        await adminApi.put("/api/admin/presentation", {
          data: {
            ...original,
            operator: "Example Operator",
            terms: "https://example.test/terms",
            privacy: "https://example.test/privacy",
            contact: "help@example.test",
          },
        })
      ).ok(),
    ).toBeTruthy();
    expect(
      (await page.request.get(apiURL + "/en/", { timeout: 45000 })).status(),
    ).toBe(200);
    for (const [locale, [title, description, support]] of Object.entries(
      expected,
    )) {
      for (const topic of ["collection", "tag"]) {
        const url =
          apiURL + "/" + locale + "/" + topic + "/missing-localized-topic";
        expect((await plain.goto(url))?.status()).toBe(404);
        await expect(plain.locator("html")).toHaveAttribute("lang", locale);
        await expect(plain).toHaveTitle(title);
        await expect(
          plain.getByRole("heading", { name: title, exact: true }),
        ).toBeVisible();
        await expect(plain.locator(".showcase-not-found p")).toHaveText(
          description,
        );
        await expect(plain.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          "noindex,follow",
        );
        await expect(
          plain.locator(
            '.showcase-footer nav a[href="mailto:help@example.test"]',
          ),
        ).toHaveText(support);
        expect((await page.goto(url))?.status()).toBe(404);
        await expect(page).toHaveTitle(title);
        await expect(page.locator(".showcase-not-found h1")).toHaveText(title);
        await expect(page.locator(".showcase-not-found p")).toHaveText(
          description,
        );
        await expect(
          page.locator(
            '.showcase-footer nav a[href="mailto:help@example.test"]',
          ),
        ).toHaveText(support);
        await expect(
          page.locator(".showcase-footer nav a").nth(0),
        ).toHaveAttribute("href", "https://example.test/terms");
        await expect(
          page.locator(".showcase-footer nav a").nth(1),
        ).toHaveAttribute("href", "https://example.test/privacy");
        expect((await page.reload())?.status()).toBe(404);
        await expect(page.locator(".showcase-not-found h1")).toHaveText(title);
      }
    }
    expect(errors).toEqual([]);
  } finally {
    await plainContext.close();
    expect(
      (await adminApi.put("/api/admin/presentation", { data: original })).ok(),
    ).toBeTruthy();
  }
});

test("404 language switching and mobile footer keep translated content and navigation", async ({
  page,
  data,
}) => {
  void data;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(apiURL + "/zh-TW/tag/missing-localized-topic");
  await expect(page.locator(".showcase-not-found h1")).toHaveText(
    expected["zh-TW"][0],
  );
  await page.locator(".showcase-locale-pill button").click();
  await page
    .getByRole("option", {
      name: "\u0939\u093f\u0928\u094d\u0926\u0940",
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/\/hi\/tag\/missing-localized-topic$/);
  await expect(page.locator(".showcase-not-found h1")).toHaveText(
    expected.hi[0],
  );
  await expect(page.locator(".showcase-not-found p")).toHaveText(
    expected.hi[1],
  );
  await expect(page).toHaveTitle(expected.hi[0]);
  expect((await page.reload())?.status()).toBe(404);
  await expect(page.locator(".showcase-not-found h1")).toHaveText(
    expected.hi[0],
  );
  await page.locator(".showcase-brand").click();
  await expect(page.locator(".showcase-card").first()).toBeVisible();
  await page.evaluate(() => {
    history.pushState({}, "", "/hi/collection/missing-client-topic");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.locator(".showcase-not-found h1")).toHaveText(
    expected.hi[0],
  );
  await page.screenshot({
    path: "test-results/screenshots/not-found/not-found-mobile.png",
    fullPage: true,
  });
  await page.goto(webURL + "/ja/tag/missing-client-topic");
  await expect(page.locator(".showcase-not-found h1")).toHaveText(
    expected.ja[0],
  );
});

test("unprefixed market 404 follows the installed site language with explicit locale override", async () => {
  test.setTimeout(90000);
  const directory = mkdtempSync(path.join(tmpdir(), "vn-localized-404-"));
  const app = await buildServer({
    logger: false,
    env: {
      DATA_DIR: directory,
      PUBLIC_URL: "https://origin.example.test",
      SHOWCASE_PUBLIC_URL: "https://store.example.test/jp",
      SITE_LANGUAGE: "ja",
      STORE_NAME: "Regional Store",
      AUTH_SECRET: process.env.E2E_AUTH_SECRET,
    },
  });
  try {
    for (const [route, locale] of [
      ["/jp/tag/missing", "ja"],
      ["/jp/en/collection/missing", "en"],
    ]) {
      const response = await app.inject({ method: "GET", url: route });
      expect(response.statusCode).toBe(404);
      expect(response.body).toContain('<html lang="' + locale + '">');
      expect(response.body).toContain(
        "<title>" + expected[locale as keyof typeof expected][0] + "</title>",
      );
      expect(response.body).toContain("noindex,follow");
    }
  } finally {
    await app.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
