import assert from "node:assert/strict";
import { test } from "node:test";
import { routeParam } from "@/lib/route-param";

test("routeParam decodes a percent-encoded Greek name", () => {
  assert.equal(routeParam("%CE%95%CE%BD%CE%B7%CE%BC%CE%AD%CF%81%CF%89%CF%83%CE%B7"), "Ενημέρωση");
});

test("routeParam leaves an ASCII value as it is", () => {
  assert.equal(routeParam("first-test-post"), "first-test-post");
});

test("routeParam decodes %20 and %25", () => {
  assert.equal(routeParam("a%20b%25"), "a b%");
});

test("routeParam returns a malformed value as it is", () => {
  assert.equal(routeParam("%E0%A4%A"), "%E0%A4%A");
});
