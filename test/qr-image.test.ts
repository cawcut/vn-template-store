import test from "node:test";
import assert from "node:assert/strict";
import { saveQRImage } from "../web/src/utils/qrImage.js";
const image = "data:image/png;base64,iVBORw0KGgo=";
test("iOS shares a PNG file synchronously from the user action instead of downloading", async () => {
  let shares = 0;
  const result = saveQRImage(image, "vn-template-1-qr.png", {
    ios: true,
    canShare: (data) => data.files?.[0]?.type === "image/png",
    share: async (data) => {
      shares++;
      const file = data.files![0];
      assert.equal(file.name, "vn-template-1-qr.png");
      assert.deepEqual(
        Array.from(new Uint8Array(await file.arrayBuffer())),
        [137, 80, 78, 71, 13, 10, 26, 10],
      );
    },
    download: () => assert.fail("iOS must not download to Files"),
  });
  assert.equal(shares, 1);
  assert.equal(await result, "shared");
});
test("iOS missing file-share support or denied permission requests a real image preview", async () => {
  for (const share of [
    undefined,
    async () => {
      throw new DOMException("Denied", "NotAllowedError");
    },
  ]) {
    assert.equal(
      await saveQRImage(image, "qr.png", {
        ios: true,
        canShare: () => true,
        share,
        download: () => assert.fail(),
      }),
      "preview",
    );
  }
  assert.equal(
    await saveQRImage(image, "qr.png", {
      ios: true,
      canShare: () => false,
      share: async () => assert.fail(),
      download: () => assert.fail(),
    }),
    "preview",
  );
});
test("cancelling native sharing never creates a download or opens a fallback preview", async () => {
  assert.equal(
    await saveQRImage(image, "qr.png", {
      ios: true,
      canShare: () => true,
      share: async () => {
        throw new DOMException("Cancelled", "AbortError");
      },
      download: () => assert.fail(),
    }),
    "cancelled",
  );
});
test("non-iOS devices preserve the existing PNG file download", async () => {
  let downloads = 0;
  assert.equal(
    await saveQRImage(image, "qr.png", {
      ios: false,
      download: (url, name) => {
        downloads++;
        assert.equal(url, image);
        assert.equal(name, "qr.png");
      },
    }),
    "downloaded",
  );
  assert.equal(downloads, 1);
});
