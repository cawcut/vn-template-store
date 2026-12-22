import assert from "node:assert/strict";
import test from "node:test";
import { contentSeo } from "../src/content-seo.js";

test("page metadata derives from content and uses store image only as fallback", () => {
  const base = {
    storeName: "Creator Store",
    storeDescription: "Videos by a creator.",
    storeLogo: "https://example.test/logo.png",
  };
  assert.deepEqual(
    contentSeo({
      ...base,
      name: "Christmas",
      description: " Festive\n memories. ",
      image: "https://example.test/banner.jpg",
    }),
    {
      title: "Christmas – Creator Store",
      description: "Festive memories.",
      image: "https://example.test/banner.jpg",
    },
  );
  assert.deepEqual(contentSeo({ ...base, name: "" }), {
    title: "Creator Store",
    description: base.storeDescription,
    image: base.storeLogo,
  });
  assert.equal(
    contentSeo({ ...base, name: "Christmas", page: 2 }).title,
    "Christmas – Creator Store – Page 2",
  );
  assert.equal(
    contentSeo({ ...base, name: "Creator Store" }).title,
    "Creator Store",
  );
});
test("missing content has a readable fallback and markup is not used as search description", () => {
  assert.equal(
    contentSeo({
      name: "Travel",
      description: "<b>Summer</b>  trips",
      storeName: "Shop",
    }).description,
    "Summer trips",
  );
  assert.equal(
    contentSeo({ name: "Travel", storeName: "Shop" }).description,
    "Browse Travel in Shop.",
  );
  assert.equal(contentSeo({ name: "", storeName: "Shop" }).image, "");
});

for (const storeName of ["", "   ", "<b></b>"]) {
  test(`empty store name produces a default browser title for ${JSON.stringify(storeName)}`, () => {
    assert.equal(
      contentSeo({ name: "", storeName }).title,
      "VN Template Store",
    );
    assert.equal(
      contentSeo({ name: "Travel", storeName, page: 2 }).title,
      "Travel – VN Template Store – Page 2",
    );
  });
}
