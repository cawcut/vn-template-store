import assert from "node:assert/strict";
import test from "node:test";
import {
  launchVNApp,
  vnPlatform,
  vnDownloadUrl,
  VN_STORES,
  VN_DOWNLOAD,
  type VNLaunchEnvironment,
} from "../web/src/utils/vnApp.js";

test("VN download destinations distinguish iOS, iPadOS, Android and alternative mobile platforms", () => {
  assert.equal(vnPlatform("iPhone"), "ios");
  assert.equal(vnPlatform("Macintosh", 5), "ios");
  assert.equal(vnPlatform("Macintosh", 0), "desktop");
  assert.equal(vnDownloadUrl("iPad"), VN_STORES.ios);
  assert.equal(vnDownloadUrl("Android Chrome"), VN_STORES.android);
  assert.equal(vnDownloadUrl("Android HUAWEI"), VN_STORES.android);
  assert.equal(vnDownloadUrl("OpenHarmony"), VN_DOWNLOAD);
});
function environment(userAgent = "iPhone") {
  const doc = new EventTarget() as EventTarget & { visibilityState: string };
  doc.visibilityState = "visible";
  const win = new EventTarget();
  let callback: (() => void) | undefined;
  const urls: string[] = [];
  const env: VNLaunchEnvironment = {
    userAgent,
    touchPoints: 0,
    document: doc as unknown as VNLaunchEnvironment["document"],
    window: win as VNLaunchEnvironment["window"],
    navigate: (url) => urls.push(url),
    schedule: (fn) => {
      callback = fn;
      return 1;
    },
    cancel: () => {
      callback = undefined;
    },
  };
  return { env, doc, win, urls, fire: () => callback?.() };
}
test("launch keeps the full template link and falls back to the matching store if still visible", () => {
  for (const ua of ["iPhone", "Android Chrome", "HarmonyOS"]) {
    const e = environment(ua);
    const link = "VN://template?uuid=sample&host=store.example/prefix&tls=0";
    launchVNApp(link, e.env);
    assert.deepEqual(e.urls, [link]);
    e.fire();
    assert.deepEqual(e.urls, [link, vnDownloadUrl(ua)]);
  }
});
test("app handoff, close and cancellation never redirect the returning visitor to a store", () => {
  for (const event of ["visibilitychange", "pagehide", "blur", "cancel"]) {
    const e = environment();
    const dispose = launchVNApp("VN://template?uuid=sample", e.env);
    if (event === "visibilitychange") {
      e.doc.visibilityState = "hidden";
      e.doc.dispatchEvent(new Event(event));
    } else if (event === "cancel") dispose();
    else e.win.dispatchEvent(new Event(event));
    e.doc.visibilityState = "visible";
    e.fire();
    assert.equal(e.urls.length, 1, event);
  }
  const e = environment();
  launchVNApp("VN://template?uuid=sample", e.env);
  e.doc.dispatchEvent(new Event("visibilitychange"));
  e.fire();
  assert.equal(e.urls.length, 2);
});
test("embedded browsers do not attempt a blocked scheme or timed store redirect", () => {
  const e = environment("iPhone MicroMessenger");
  launchVNApp("VN://template?uuid=sample", e.env);
  e.fire();
  assert.deepEqual(e.urls, []);
});
