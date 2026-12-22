import assert from "node:assert/strict";
import test from "node:test";
import { pluralize } from "../web/src/utils/pluralize.js";

test("English count labels use singular only for one", () => {
  for (const noun of [
    "template",
    "collection",
    "item",
    "file",
    "use",
    "tag",
    "character",
  ]) {
    assert.equal(pluralize(0, noun), `${noun}s`);
    assert.equal(pluralize(1, noun), noun);
    assert.equal(pluralize(2, noun), `${noun}s`);
    assert.equal(pluralize(1.5, noun), `${noun}s`);
  }
});

test("explicit irregular and existing plural labels are preserved", () => {
  assert.equal(pluralize(1, "category", "categories"), "category");
  assert.equal(pluralize(0, "category", "categories"), "categories");
  assert.equal(pluralize(2, "category", "categories"), "categories");
  assert.equal(pluralize(1, "person", "people"), "person");
  assert.equal(pluralize(2, "person", "people"), "people");
});

test("legacy clip noun keys display footage terminology with correct inflection", () => {
  for (const [count, expected] of [
    [0, "footages"],
    [1, "footage"],
    [2, "footages"],
    [1.5, "footages"],
  ] as const) {
    assert.equal(pluralize(count, "clip"), expected);
    assert.equal(
      pluralize(count, "Clip"),
      expected[0].toUpperCase() + expected.slice(1),
    );
  }
});
