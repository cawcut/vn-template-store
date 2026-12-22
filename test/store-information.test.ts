import { test } from "node:test";
import assert from "node:assert/strict";
import { presentationSchema } from "../src/showcase-presentation.js";

test("store information accepts optional values and valid contact methods", () => {
  for (const contact of [
    "",
    "support@example.com",
    "mailto:support@example.com",
    "https://example.com/support",
    "http://intranet/support",
  ]) {
    assert.equal(
      presentationSchema.safeParse({
        operator: "Sample Studio",
        terms: "https://example.com/terms",
        privacy: "",
        contact,
      }).success,
      true,
    );
  }
});
test("store information rejects unsafe links and excessive lengths", () => {
  for (const terms of [
    "https://",
    "javascript:alert(1)",
    "https://user:pass@example.com",
  ]) {
    assert.equal(presentationSchema.safeParse({ terms }).success, false);
  }
  for (const contact of ["invalid", "mailto:invalid", "ftp://example.com"]) {
    assert.equal(presentationSchema.safeParse({ contact }).success, false);
  }
  assert.equal(
    presentationSchema.safeParse({ operator: "a".repeat(65) }).success,
    false,
  );
  assert.equal(
    presentationSchema.safeParse({
      privacy: "https://example.com/" + "a".repeat(2048),
    }).success,
    false,
  );
});

test("policy links accept HTTP and HTTPS internal addresses and empty fields", () => {
  for (const url of [
    "",
    "http://intranet/terms",
    "http://192.168.1.1/privacy",
    "https://example.com/terms",
  ]) {
    assert.equal(
      presentationSchema.safeParse({
        terms: url,
        privacy: url,
        operator: "",
        contact: "",
      }).success,
      true,
    );
  }
});

test("legacy stored links remain readable and unchanged links survive unrelated saves", async () => {
  const { getPresentation, parsePresentationUpdate } = await import(
    "../src/showcase-presentation.js"
  );
  const { openDatabase } = await import("../src/db.js");
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const folder = mkdtempSync(tmpdir() + "/legacy-presentation-");
  const db = openDatabase(folder);
  try {
    const legacy = {
      terms: "http://",
      privacy: "https://user:pass@example.com/privacy",
      contact: "mailto:support@example.com?subject=Help",
      seo: {},
    };
    db.prepare("UPDATE showcase_presentation SET content=? WHERE id=1").run(
      JSON.stringify(legacy),
    );
    const saved = getPresentation(db);
    assert.equal(saved.contact, legacy.contact);
    assert.equal(saved.terms, legacy.terms);
    assert.equal(saved.privacy, legacy.privacy);
    const updated = parsePresentationUpdate(
      { ...saved, logo: "https://example.com/new-logo.png" },
      saved,
    );
    assert.equal(updated.success, true);
    if (updated.success) assert.equal(updated.data.contact, legacy.contact);
    assert.equal(
      parsePresentationUpdate(
        { ...saved, contact: "mailto:other@example.com?subject=New" },
        saved,
      ).success,
      false,
    );
    assert.equal(
      parsePresentationUpdate({ ...saved, terms: "http://?" }, saved).success,
      false,
    );
    assert.equal(
      parsePresentationUpdate(
        { ...saved, contact: "", terms: "http://intranet/terms", privacy: "" },
        saved,
      ).success,
      true,
    );
  } finally {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

test("shared email rule and server agree for valid and invalid email input", async () => {
  const { isStoreEmail } = await import("../src/store-contact.js");
  const cases: [string, boolean][] = [
    ["support@example.com", true],
    ["sales+help@example.co.uk", true],
    ["mailto:support@example.com", true],
    ["MAILTO:support@example.com", true],
    ["first.last@example.com", true],
    ["first..last@example.com", false],
    [".first@example.com", false],
    ["first.@example.com", false],
    ["support@example.c", false],
    ["support@localhost", false],
    ["support name@example.com", false],
    ["support@example.com?subject=Help", false],
    ["mailto:invalid", false],
  ];
  for (const [value, expected] of cases) {
    assert.equal(isStoreEmail(value), expected, value);
    assert.equal(
      presentationSchema.safeParse({ contact: value }).success,
      expected,
      value,
    );
  }
});

test("legacy scheme-only HTTP URLs survive reads and unrelated updates", async () => {
  const { getPresentation, parsePresentationUpdate } = await import(
    "../src/showcase-presentation.js"
  );
  const { openDatabase } = await import("../src/db.js");
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const folder = mkdtempSync(tmpdir() + "/legacy-url-");
  const db = openDatabase(folder);
  try {
    const legacy = {
      terms: "https:example.com/terms",
      privacy: "http:intranet/privacy",
      contact: "https:example.com/support",
    };
    db.prepare("UPDATE showcase_presentation SET content=? WHERE id=1").run(
      JSON.stringify(legacy),
    );
    const saved = getPresentation(db);
    assert.equal(saved.terms, legacy.terms);
    assert.equal(saved.privacy, legacy.privacy);
    assert.equal(saved.contact, legacy.contact);
    assert.equal(
      parsePresentationUpdate({ ...saved, operator: "New Studio" }, saved)
        .success,
      true,
    );
    assert.equal(
      parsePresentationUpdate(
        { ...saved, terms: "https:example.com/new" },
        saved,
      ).success,
      false,
    );
  } finally {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
