import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

function setup(production = true, pathname = "/", measurementId = "G-TEST123") {
  const scripts: unknown[] = [];
  const dataLayer: unknown[] = [{ event: "existing" }];
  const window = {
    location: { origin: "https://store.example", pathname },
    dataLayer,
    __GA_MEASUREMENT_ID__: measurementId,
  };
  const document = {
    documentElement: { lang: "en" },
    referrer: "https://source.example/?token=private#fragment",
    createElement: () => ({}),
    head: { append: (script: unknown) => scripts.push(script) },
  };
  const source = readFileSync("web/src/analytics/events.ts", "utf8").replace(
    "import.meta.env.PROD",
    String(production),
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const context = {
    exports: {} as Record<string, (...args: any[]) => any>,
    window,
    document,
    URL,
  };
  vm.runInNewContext(compiled, context);
  return { ...context, scripts, dataLayer };
}

test("preserves an existing queue, loads one Google tag and strips page query data", () => {
  const state = setup();
  state.exports.trackEvent("page_view");
  state.exports.trackEvent("Use_Template_Click", { template_id: 7 });
  assert.equal(state.scripts.length, 1);
  assert.equal(
    (state.scripts[0] as { src: string }).src,
    "https://www.googletagmanager.com/gtag/js?id=G-TEST123",
  );
  assert.equal((state.dataLayer[0] as { event: string }).event, "existing");
  assert.equal(
    (state.dataLayer.at(-1) as IArguments)[2].page_location,
    "https://store.example/",
  );
  const commands = state.dataLayer
    .slice(1)
    .map((item) => Array.from(item as IArguments));
  assert.equal(commands[1][0], "config");
  assert.equal(commands[1][1], "G-TEST123");
  assert.equal(commands[1][2].send_page_view, false);
  assert.equal(commands.at(-1)![0], "event");
  assert.equal(commands.at(-1)![1], "Use_Template_Click");
  assert.equal(commands.at(-1)![2].send_to, "G-TEST123");
  assert.equal(commands.at(-1)![2].page_referrer, "https://source.example/");
  assert.equal(state.exports.cleanPath("/search?q=private#token"), "/search");
});

test("does not load a container or enqueue events in development or admin", () => {
  for (const [production, path] of [
    [false, "/"],
    [true, "/admin"],
    [true, "/admin/templates"],
    [true, "/login"],
  ] as const) {
    const state = setup(production, path);
    state.exports.trackEvent("page_view");
    assert.equal(state.scripts.length, 0);
    assert.equal(state.dataLayer.length, 1);
  }
});

test("stops application events after navigating from storefront into admin", () => {
  const state = setup();
  state.exports.trackEvent("page_view");
  const count = state.dataLayer.length;
  state.window.location.pathname = "/admin/templates";
  state.exports.trackEvent("Use_Template_Click");
  assert.equal(state.dataLayer.length, count);
});

test("does not initialize analytics when no valid measurement ID is configured", () => {
  for (const id of ["", "disabled", "GTM-EXAMPLE", "G-X&other=1"]) {
    const state = setup(true, "/", id);
    state.exports.trackEvent("page_view");
    assert.equal(state.scripts.length, 0);
    assert.equal(state.dataLayer.length, 1);
  }
});
