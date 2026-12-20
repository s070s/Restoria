import assert from "node:assert/strict";
import { test } from "node:test";
import { ROUTE_PATH } from "./seo";
import { pageLabel } from "./page-labels";

test("pageLabel names the slugs the engine defines in Greek", () => {
  assert.equal(pageLabel({ slug: "home" }), "Αρχική");
  assert.equal(pageLabel({ slug: "contact" }), "Επικοινωνία");
  assert.equal(pageLabel({ slug: "services" }), "Υπηρεσίες");
});

test("every route the engine defines has a Greek name, not a bare path", () => {
  for (const slug of Object.keys(ROUTE_PATH)) {
    assert.ok(!pageLabel({ slug }).startsWith("/"), `"${slug}" has no entry in FIXED_SLUG_LABELS_EL`);
  }
});

test("pageLabel falls back to the path for a slug nobody has named", () => {
  assert.equal(pageLabel({ slug: "x" }), "/x");
  assert.equal(pageLabel({ slug: "x", nav: null }), "/x");
});

test("pageLabel does not find inherited object properties", () => {
  assert.equal(pageLabel({ slug: "constructor" }), "/constructor");
  assert.equal(pageLabel({ slug: "toString" }), "/toString");
});

test("a page's own nav label wins over the fixed name", () => {
  assert.equal(pageLabel({ slug: "x", nav: { label: { el: "Χ" } } }), "Χ");
  assert.equal(pageLabel({ slug: "home", nav: { label: { el: "Καλωσήρθατε" } } }), "Καλωσήρθατε");
});

test("a blank nav label is ignored", () => {
  assert.equal(pageLabel({ slug: "about", nav: { label: { el: "" } } }), "Σχετικά");
  assert.equal(pageLabel({ slug: "about", nav: { label: { el: "   " } } }), "Σχετικά");
  assert.equal(pageLabel({ slug: "about", nav: { label: {} } }), "Σχετικά");
  assert.equal(pageLabel({ slug: "about", nav: {} }), "Σχετικά");
});
