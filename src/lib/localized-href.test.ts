import assert from "node:assert/strict";
import { test } from "node:test";
import { isSitePath, localizedHref } from "./localized-href";

test("localizedHref drops a language typed in front of a site path", () => {
  assert.equal(localizedHref("/el/contact"), "/contact");
  assert.equal(localizedHref("/en/contact"), "/contact");
  assert.equal(localizedHref("/el"), "/");
  assert.equal(localizedHref("/en/"), "/");
  assert.equal(localizedHref("/el/services/knee#top"), "/services/knee#top");
  assert.equal(localizedHref("/el?x=1"), "/?x=1");
  assert.equal(localizedHref("/el#book"), "/#book");
});

test("localizedHref keeps a site path without a language as it is", () => {
  for (const href of ["/", "/contact", "/elevator", "/english-menu", "/services/en"]) {
    assert.equal(localizedHref(href), href, href);
  }
});

test("localizedHref leaves every link that is not a site path untouched", () => {
  for (const href of ["https://example.gr/el/x", "mailto:info@example.gr", "tel:+302101234567", "#modal-booking", "//evil.example/el"]) {
    assert.equal(localizedHref(href), href, href);
  }
});

test("isSitePath: one leading slash, never the //host form", () => {
  assert.equal(isSitePath("/contact"), true);
  assert.equal(isSitePath("//evil.example"), false);
  assert.equal(isSitePath("/\\evil.example"), false);
  assert.equal(isSitePath("#x"), false);
  assert.equal(isSitePath("https://x.gr"), false);
});
