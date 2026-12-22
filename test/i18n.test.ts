import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import {
  currentLanguageScope,
  languageStorageKeys,
  readLanguagePreference,
  writeLanguagePreference,
  subscribeLanguage,
  normalizeLocale,
} from "../web/src/i18n/languageStore.js";
import { mergeMessages } from "../web/src/i18n/mergeMessages.js";
import {
  formatMessage,
  registerMessages,
  translate,
} from "../web/src/i18n/runtime.js";

const requireWeb = createRequire(
  new URL("../web/package.json", import.meta.url),
);
const { createTranslator } = await import(
  pathToFileURL(requireWeb.resolve("use-intl/core")).href
);
const { parse } = requireWeb("@formatjs/icu-messageformat-parser");
const messages = JSON.parse(
  readFileSync(
    new URL("../web/src/i18n/messages/en.json", import.meta.url),
    "utf8",
  ),
);

function storage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

test("English catalog messages parse and format, including variables and rich text", () => {
  const t = createTranslator({
    locale: "en",
    messages,
    onError: (error: Error) => {
      throw error;
    },
  });
  function check(node: Record<string, unknown>, prefix = "") {
    for (const [key, value] of Object.entries(node)) {
      const full = prefix ? prefix + "." + key : key;
      if (typeof value !== "string") {
        assert.ok(value && typeof value === "object");
        check(value as Record<string, unknown>, full);
        continue;
      }
      assert.ok(value.trim(), full);
      const values: Record<string, unknown> = {};
      function argumentsFor(
        elements: {
          type: number;
          value?: string;
          options?: Record<string, { value: unknown[] }>;
          children?: unknown[];
        }[],
      ) {
        for (const item of elements) {
          if (item.type === 1) values[item.value!] ??= "sample";
          if ([2, 3, 4, 6].includes(item.type))
            values[item.value!] =
              item.type === 3 || item.type === 4
                ? new Date("2026-01-01T00:00:00Z")
                : 1;
          if (item.type === 5)
            values[item.value!] = Object.keys(item.options!)[0];
          if (item.type === 8) {
            values[item.value!] = (chunks: unknown) => chunks;
            argumentsFor(item.children as never);
          }
          if (item.options)
            for (const branch of Object.values(item.options))
              argumentsFor(branch.value as never);
        }
      }
      argumentsFor(parse(value));
      assert.doesNotThrow(() => t.rich(full, values), full);
    }
  }
  check(messages);
});

test("ICU counts distinguish zero, one, multiple and fractional values", () => {
  const t = createTranslator({ locale: "en", messages });
  for (const [count, expected] of [
    [0, "templates"],
    [1, "template"],
    [2, "templates"],
    [1.5, "templates"],
  ] as const)
    assert.equal(t("common.nouns.template", { count }), expected);
  assert.equal(
    t("admin.contentImageField.chooseOneImageFor", { label: "Banner Image" }),
    "Choose one image for Banner Image.",
  );
  assert.equal(t("common.nouns.category", { count: 1 }), "category");
  assert.equal(t("common.nouns.category", { count: 2 }), "categories");
  assert.equal(
    t("common.counts.showingTemplates", { visible: 1, total: 1 }),
    "Showing 1 of 1 template",
  );
  assert.equal(
    t("common.counts.showingTemplates", { visible: 2, total: 2 }),
    "Showing 2 of 2 templates",
  );
  assert.equal(
    t("common.validation.maxLength", { label: "Name", count: 1 }),
    "Name must be 1 character or fewer.",
  );
  assert.equal(
    t("common.validation.maxLength", { label: "Name", count: 2 }),
    "Name must be 2 characters or fewer.",
  );
});

test("admin and showcase preferences use independent persistent keys and ignore shared legacy keys", () => {
  const target = storage({ language: "zh-CN", locale: "fr" });
  assert.equal(readLanguagePreference("admin", target), "en");
  assert.equal(readLanguagePreference("showcase", target), "en");
  writeLanguagePreference("admin", "ja", target);
  assert.equal(readLanguagePreference("admin", target), "ja");
  assert.equal(readLanguagePreference("showcase", target), "en");
  writeLanguagePreference("showcase", "ko", target);
  assert.equal(readLanguagePreference("admin", target), "ja");
  assert.equal(readLanguagePreference("showcase", target), "ko");
  assert.equal(target.values.get(languageStorageKeys.admin), "ja");
  assert.equal(target.values.get(languageStorageKeys.showcase), "ko");
});

test("language subscribers are isolated and blocked storage retains an in-memory preference", () => {
  let admin = 0,
    showcase = 0;
  const a = subscribeLanguage("admin", () => admin++),
    b = subscribeLanguage("showcase", () => showcase++);
  const target = storage();
  writeLanguagePreference("admin", "fr", target);
  assert.deepEqual([admin, showcase], [1, 0]);
  writeLanguagePreference("showcase", "pt-BR", target);
  assert.deepEqual([admin, showcase], [1, 1]);
  a();
  b();
  const blocked = {
    getItem() {
      throw new Error("Storage unavailable");
    },
    setItem() {
      throw new Error("Storage unavailable");
    },
  };
  writeLanguagePreference("admin", "de", blocked);
  assert.equal(readLanguagePreference("admin", blocked), "de");
  assert.equal(normalizeLocale("../../bad"), "en");
  assert.equal(normalizeLocale("pt-br"), "pt-BR");
});

test("Admin translation helpers use English on standalone and market-prefixed routes", (t) => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const location = { pathname: "/" };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location },
  });
  t.after(() => {
    if (previousWindow)
      Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  });
  registerMessages("admin", { admin: messages.admin });

  for (const prefix of ["", "/jp", "/kr", "/in", "/cn"]) {
    location.pathname = prefix + "/admin/settings/software-updates";
    assert.equal(
      translate("admin.settings.softwareUpdates"),
      "Software Updates",
      location.pathname,
    );
    assert.equal(
      translate("admin.settings.integrations"),
      "Integrations",
      location.pathname,
    );
    location.pathname = prefix + "/login";
    assert.equal(currentLanguageScope(), "admin", location.pathname);
  }
  location.pathname = "/jp/ja/templates";
  assert.equal(currentLanguageScope(), "showcase");
});

test("missing and blank translations fall back deeply without altering English", () => {
  const base = {
    common: {
      actions: { cancel: "Cancel", save: "Save" },
      error: { title: "Error" },
    },
  };
  const result = mergeMessages(base, {
    common: { actions: { cancel: "Translated cancel", save: "" } },
  });
  assert.deepEqual(result, {
    common: {
      actions: { cancel: "Translated cancel", save: "Save" },
      error: { title: "Error" },
    },
  });
  assert.equal(base.common.actions.cancel, "Cancel");
  registerMessages(
    "admin",
    { common: { fields: { name: "Admin translation sample" } } },
    "fr",
  );
  assert.equal(
    formatMessage("admin", "common.fields.name", undefined, "fr"),
    "Admin translation sample",
  );
  assert.equal(
    formatMessage("showcase", "common.fields.name", undefined, "fr"),
    "Name",
  );
  assert.equal(
    formatMessage("admin", "common.fields.name", undefined, "en"),
    "Name",
  );
});

test("Showcase locale catalogs match English keys and parse ICU messages", async () => {
  const { showcaseLocales } = await import("../src/showcase-locales.js");
  const flatten = (
    node: Record<string, unknown>,
    prefix = "",
  ): Record<string, string> =>
    Object.assign(
      {},
      ...Object.entries(node).map(([key, value]) =>
        typeof value === "string"
          ? { [prefix + key]: value }
          : flatten(value as Record<string, unknown>, prefix + key + "."),
      ),
    );
  const source = flatten({
    common: messages.common,
    showcase: messages.showcase,
  });
  function argumentsIn(message: string) {
    const names = new Set<string>();
    const visit = (value: unknown) => {
      if (!value || typeof value !== "object") return;
      const node = value as Record<string, unknown>;
      if ([1, 2, 3, 4, 5, 6, 8].includes(Number(node.type)))
        names.add(String(node.value));
      Object.values(node).forEach(visit);
    };
    visit(parse(message));
    return [...names].sort();
  }
  for (const locale of showcaseLocales) {
    const catalog = JSON.parse(
      readFileSync(
        new URL(`../web/src/i18n/messages/${locale}.json`, import.meta.url),
        "utf8",
      ),
    );
    const translated = flatten({
      common: catalog.common,
      showcase: catalog.showcase,
    });
    assert.deepEqual(
      Object.keys(translated).sort(),
      Object.keys(source).sort(),
      locale,
    );
    for (const [key, value] of Object.entries(translated)) {
      assert.ok(value.trim(), `${locale}: ${key}`);
      assert.doesNotThrow(() => parse(value), `${locale}: ${key}`);
      assert.deepEqual(
        argumentsIn(value),
        argumentsIn(source[key]),
        `${locale}: ${key}: ICU arguments`,
      );
      for (const brand of ["VN", "VNT", "Safari", "JSON"]) {
        if (new RegExp(`\\b${brand}\\b`).test(source[key]))
          assert.match(
            value,
            new RegExp(`\\b${brand}\\b`),
            `${locale}: ${key}: preserve ${brand}`,
          );
      }
      assert.ok(
        !value.includes(
          "\u0938\u0947\u091f\u093f\u0902\u0917 \u091c\u093e\u0928\u0915\u093e\u0930\u0940 \u0909\u092a\u0932\u092c\u094d\u0927 \u0939\u0948",
        ),
        `${locale}: ${key}: unrelated placeholder`,
      );
      assert.ok(
        !value.includes(
          "\u8a73\u7d30\u3092\u78ba\u8a8d\u3057\u3066\u304f\u3060\u3055\u3044",
        ),
        `${locale}: ${key}: unrelated placeholder`,
      );
    }
  }
});

// Exact copy approved in reopened CAWP-30637, CAWP-30651 and CAWP-30653.
test("reopened localization tickets retain approved copy", () => {
  const expected = {
    "pt-BR": {
      "common.empty.noTemplatesAvailableYet":
        "Nenhum modelo dispon\u00edvel ainda",
      "common.empty.noMatchingTemplates": "Nenhum modelo correspondente",
      "common.empty.noMatchingCollections":
        "Nenhuma cole\u00e7\u00e3o correspondente",
      "common.empty.noEmojiFoundTryAnotherKeyword":
        "Nenhum emoji encontrado. Tente outra palavra-chave.",
      "common.empty.noResultsFound": "Nenhum resultado encontrado.",
      "common.empty.noResults": "Nenhum resultado",
      "common.empty.thisCollectionDoesnTHaveAnyTemplatesYet":
        "Esta cole\u00e7\u00e3o ainda n\u00e3o tem modelos.",
      "common.empty.tryADifferentCategoryOrSearchKeyword":
        "Tente uma categoria diferente ou uma palavra-chave de pesquisa.",
      "common.empty.tryADifferentSearchKeyword":
        "Tente uma palavra-chave de pesquisa diferente.",
      "common.actions.clearSearch": "Limpar pesquisa",
      "common.actions.clearSearchSentenceCase": "Limpar pesquisa",
      "common.actions.clearSearchTitleCase": "Limpar pesquisa",
      "common.actions.clearFilters": "Limpar filtros",
      "showcase.footer.downloadVN": "Baixar VN",
      "showcase.app.downloadVN": "Baixar VN",
    },
    "zh-CN": {
      "showcase.text.previewATemplateScanItsQRCodeInTheVNApp":
        "\u9884\u89c8\u6a21\u677f\uff0c\u5728VN App\u5185\u626b\u63cf\u4e8c\u7ef4\u7801\uff0c\u6dfb\u52a0\u60a8\u81ea\u5df1\u7684\u7167\u7247\u548c\u89c6\u9891\u3002",
    },
    "zh-TW": {
      "showcase.text.previewATemplateScanItsQRCodeInTheVNApp":
        "\u9810\u89bd\u6a21\u677f\uff0c\u5728 VN \u61c9\u7528\u7a0b\u5f0f\u5167\u6383\u63cf\u4e8c\u7dad\u78bc\uff0c\u65b0\u589e\u60a8\u81ea\u5df1\u7684\u7167\u7247\u548c\u5f71\u7247\u3002",
      "common.counts.showingTemplates":
        "\u986f\u793a {visible} / {total} \u500b\u6a21\u677f",
    },
  };
  for (const [locale, entries] of Object.entries(expected)) {
    const catalog = JSON.parse(
      readFileSync(
        new URL(`../web/src/i18n/messages/${locale}.json`, import.meta.url),
        "utf8",
      ),
    );
    for (const [key, value] of Object.entries(entries)) {
      const actual = key.split(".").reduce((node, part) => node[part], catalog);
      assert.equal(actual, value, `${locale}: ${key}`);
    }
  }
});

test("404 copy matches Portal and footer support matches ticket requirements", () => {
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
  for (const [locale, [title, description, support]] of Object.entries(
    expected,
  )) {
    const catalog = JSON.parse(
      readFileSync(
        new URL(`../web/src/i18n/messages/${locale}.json`, import.meta.url),
        "utf8",
      ),
    );
    const t = createTranslator({
      locale,
      messages: catalog,
      onError: (error: Error) => {
        throw error;
      },
    });
    assert.equal(t("common.error.pageNotFound"), title, locale);
    assert.equal(
      t("common.error.pageNotFoundDescription"),
      description,
      locale,
    );
    assert.equal(t("showcase.footer.support"), support, locale);
  }
});

test("English footage copy covers zero, singular and plural in public and Admin contexts", () => {
  const t = createTranslator({ locale: "en", messages });
  for (const [clips, expected] of [
    [0, "0 footages"],
    [1, "1 footage"],
    [2, "2 footages"],
  ] as const)
    assert.equal(t("showcase.templateDetailPage.other", { clips }), expected);
  assert.equal(t("admin.templateMetadataFields.clips"), "Footages");
  assert.equal(
    t(
      "admin.templateMetadataFields.enterTheNumberOfReplaceableClipsInTheTemplate",
    ),
    "Enter the number of replaceable footages in the template.",
  );
  assert.equal(
    t("admin.templateMetadataFields.clipsMustBeAWholeNumberOf0OrGreater"),
    "Footages must be a whole number of 0 or greater.",
  );
});
