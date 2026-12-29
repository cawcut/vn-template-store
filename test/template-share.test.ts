import test from "node:test";
import assert from "node:assert/strict";
import {
  canShareToPlatforms,
  platformShareUrl,
  templateShareUrl,
  shareNetworks,
} from "../web/src/utils/templateShare.js";
import type { TemplateDetail } from "../web/src/api/showcase.js";
const detail = {
  id: 126,
  title: "Travel & memories",
  showcase_url: "https://store.example.test/jp/",
} as TemplateDetail;

test("public share links preserve only explicit market and locale prefixes", () => {
  for (const [pathname, expected] of [
    ["/template/slug/126", "/template/126"],
    ["/zh-CN/template/slug/126", "/zh-CN/template/126"],
    ["/jp/ja/template/slug/126", "/jp/ja/template/126"],
    ["/jp/template/slug/126", "/jp/template/126"],
  ])
    assert.equal(
      templateShareUrl(detail, { pathname, origin: "https://store.test" }),
      "https://store.test" + expected,
    );
});

test("Admin preview shares the configured public domain and market", () => {
  assert.equal(
    templateShareUrl(
      detail,
      { pathname: "/admin/templates/126", origin: "https://admin.test" },
      true,
    ),
    "https://store.example.test/jp/template/126",
  );
});

test("platform links encode the exact selected template title and short link", () => {
  const short = "https://store.test/zh-CN/template/126";
  for (const network of shareNetworks) {
    const url = new URL(platformShareUrl(network.service, short, detail.title));
    assert.equal(url.origin, "https://www.addtoany.com");
    assert.equal(url.pathname, "/add_to/" + network.service);
    assert.equal(url.searchParams.get("linkurl"), short);
    assert.equal(url.searchParams.get("linkname"), detail.title);
  }
});

test("Telegram is hidden while the three web platform entries remain", () => {
  assert.deepEqual(
    shareNetworks.map((network) => network.service),
    ["facebook", "x", "pinterest"],
  );
});

test("development share base replaces origin and market without duplicating prefixes", () => {
  for (const [pathname, expected] of [
    ["/template/126", "/jp/template/126"],
    ["/zh-CN/template/126", "/jp/zh-CN/template/126"],
    ["/jp/ja/template/126", "/jp/ja/template/126"],
    ["/kr/ko/template/126", "/jp/ko/template/126"],
    ["/admin/templates/126", "/jp/template/126"],
  ]) {
    assert.equal(
      templateShareUrl(
        detail,
        { pathname, origin: "http://localhost:8889" },
        pathname.includes("/admin"),
        "https://template.vlognow.me/jp/",
      ),
      "https://template.vlognow.me" + expected,
    );
  }
});

test("fixed development share link overrides local IDs, locales and Admin URLs", () => {
  const fixed = "https://template.vlognow.me/jp/template/9";
  for (const pathname of [
    "/template/126",
    "/zh-CN/template/126",
    "/jp/ja/template/126",
    "/admin/templates/126",
  ]) {
    const link = templateShareUrl(
      detail,
      { pathname, origin: "http://localhost:8889" },
      pathname.includes("/admin"),
      "https://store.test/jp/",
      fixed,
    );
    assert.equal(link, fixed);
    for (const network of shareNetworks)
      assert.equal(
        new URL(
          platformShareUrl(network.service, link, detail.title),
        ).searchParams.get("linkurl"),
        fixed,
      );
  }
});

test("platform sharing is hidden for local destinations and shown for public overrides", () => {
  for (const url of [
    "http://192.168.1.2/template/9",
    "http://10.1.2.3/template/9",
    "https://172.16.0.1/template/9",
    "http://172.31.255.1",
    "http://127.0.0.1:3000",
    "http://localhost:3000",
    "http://foo.localhost",
    "http://store.local",
    "http://169.254.1.2",
    "http://[::1]",
    "http://[fd00::1]",
    "http://[fe80::1]",
    "not a URL",
  ])
    assert.equal(canShareToPlatforms(url), false, url);
  for (const url of [
    "https://template.vlognow.me/jp/template/9",
    "https://store.example.test/template/126",
    "http://172.32.0.1",
    "https://[2001:4860:4860::8888]/",
  ])
    assert.equal(canShareToPlatforms(url), true, url);
});
