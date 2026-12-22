import test from "node:test";
import assert from "node:assert/strict";
import { showcaseTitle } from "../src/showcase-title.js";

test("showcase title orders available route context before store identity", () => {
  assert.equal(
    showcaseTitle("Template", "Travel", "Studio"),
    "Template - Travel - Studio",
  );
  assert.equal(
    showcaseTitle("Template", undefined, "Studio"),
    "Template - Studio",
  );
  assert.equal(showcaseTitle(undefined, "Travel", "Studio"), "Travel - Studio");
  assert.equal(showcaseTitle(undefined, undefined, "Studio"), "Studio");
  assert.equal(
    showcaseTitle("Template", "  ", ""),
    "Template - VN Template Store",
  );
});
