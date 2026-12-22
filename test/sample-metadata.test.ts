import assert from "node:assert/strict";
import test from "node:test";
import { parseSampleMetadata } from "../web/src/pages/admin/pages/templates/sampleMetadata.js";

test("imports sample metadata and converts milliseconds to seconds without losing precision", () => {
  assert.deepEqual(
    parseSampleMetadata(
      JSON.stringify({ template: { duration: 12345, clips: 8 } }),
    ),
    { duration: "12.345", clips: "8" },
  );
});

test("supports direct metadata, partial values, BOM and zero", () => {
  assert.deepEqual(parseSampleMetadata('\uFEFF{"duration":0,"clips":0}'), {
    duration: "0",
    clips: "0",
  });
  assert.deepEqual(
    parseSampleMetadata('{"template":{"clips":4,"duration":null}}'),
    { clips: "4" },
  );
  assert.deepEqual(parseSampleMetadata('{"duration":3000}'), { duration: "3" });
});

test("rejects malformed or missing metadata", () => {
  for (const text of [
    "{",
    "null",
    "[]",
    "{}",
    '{"template":[]}',
    '{"template":null}',
    '{"template":{"title":"Test"}}',
  ]) {
    assert.throws(() => parseSampleMetadata(text));
  }
});

test("rejects invalid numeric fields before importing any values", () => {
  for (const value of [-1, 1.5, "3000", true, Number.MAX_SAFE_INTEGER + 1]) {
    for (const field of ["duration", "clips"]) {
      assert.throws(() =>
        parseSampleMetadata(
          JSON.stringify({
            template: { duration: 3000, clips: 4, [field]: value },
          }),
        ),
      );
    }
  }
});

test("sample import validates the clips payload with the Footages display label", () => {
  assert.throws(
    () => parseSampleMetadata('{"clips":-1}'),
    /Footages must be a non-negative whole number/,
  );
  assert.throws(
    () => parseSampleMetadata("{}"),
    /No duration or footages found/,
  );
  assert.deepEqual(parseSampleMetadata('{"clips":1}'), { clips: "1" });
});
