import assert from "node:assert/strict";
import { test } from "node:test";
import { assertValidClientSlug, validateClientSlug } from "./slug";

test("accepts real client slugs from this pack (honorific and premises-name forms)", () => {
  for (const slug of ["dr-deigmatias", "gonia", "psaropoulos", "a"]) {
    assert.deepEqual(validateClientSlug(slug), { ok: true });
  }
});

test("rejects uppercase, accents, underscores, and a leading digit", () => {
  for (const slug of ["Dr-Deigmatias", "δειγματιας", "dr_deigmatias", "1gonia", ""]) {
    const result = validateClientSlug(slug);
    assert.equal(result.ok, false, slug);
    assert.match(result.reason ?? "", /lowercase, hyphenated ASCII/);
  }
});

test("rejects demo-/template- prefixes — a demo repo IS the client repo", () => {
  for (const slug of ["demo-gonia", "template-clinic"]) {
    const result = validateClientSlug(slug);
    assert.equal(result.ok, false, slug);
    assert.match(result.reason ?? "", /forbidden prefix/);
  }
});

test("assertValidClientSlug returns the slug on success and throws its own reason on failure", () => {
  assert.equal(assertValidClientSlug("gonia"), "gonia");
  assert.throws(() => assertValidClientSlug("Bad_Slug"), /lowercase, hyphenated ASCII/);
});
