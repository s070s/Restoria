import assert from "node:assert/strict";
import { test } from "node:test";
import { pageFromSearch, searchWithPage } from "./editor-page-param";

const SLUGS = ["home", "contact", "about"];

test("pageFromSearch: a known slug is returned", () => {
  assert.equal(pageFromSearch("?page=contact", SLUGS), "contact");
  assert.equal(pageFromSearch("?a=1&page=about", SLUGS), "about");
});

test("pageFromSearch: an unknown slug, a missing parameter or an empty search is null", () => {
  assert.equal(pageFromSearch("?page=nope", SLUGS), null);
  assert.equal(pageFromSearch("?a=1", SLUGS), null);
  assert.equal(pageFromSearch("", SLUGS), null);
});

test("searchWithPage: home drops the parameter, another page sets it", () => {
  assert.equal(searchWithPage("?page=contact", "home", "home"), "");
  assert.equal(searchWithPage("", "contact", "home"), "?page=contact");
  assert.equal(searchWithPage("?page=about", "contact", "home"), "?page=contact");
});

test("searchWithPage: every other parameter is kept", () => {
  assert.equal(searchWithPage("?a=1&page=about&b=2", "contact", "home"), "?a=1&page=contact&b=2");
  assert.equal(searchWithPage("?a=1&page=about", "home", "home"), "?a=1");
});
