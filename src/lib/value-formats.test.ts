import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DOMAIN_PATTERN,
  isDomainName,
  isEmailAddress,
  isGemiNumber,
  isGreekPostalCode,
  isHttpUrl,
  isPhoneNumber,
  vatNumberFault,
} from "@/lib/value-formats";

/** Plan 62 H4: one rule per format, read by the schema, the editor, the newsletter form and the control plane. */

test("e-mail: ordinary addresses pass; spaces, quotes, brackets and a missing part do not; empty passes the `is` check", () => {
  for (const good of ["info@iatreio.gr", "first.last+news@sub.example.gr", "o'brien@example.ie", "UPPER@EXAMPLE.COM"]) assert.equal(isEmailAddress(good), true, good);
  for (const bad of ["info@iatreio", "info iatreio.gr", "info@", "@iatreio.gr", "a@b.c", "a b@c.gr", '"a"@c.gr', "a@c.gr,b@d.gr", "a<b>@c.gr", "two..dots@example.com"]) {
    assert.equal(isEmailAddress(bad), false, bad);
  }
  assert.equal(isEmailAddress(""), true);
});

test("phone: digits with spaces, dots, dashes, brackets, a slash and a leading +; at least five digits", () => {
  for (const good of ["210 1234567", "+30 210 1234567", "(210) 123-4567", "2310.000.000", "2310/000000"]) assert.equal(isPhoneNumber(good), true, good);
  for (const bad of ["1234", "phone", "21Ο 1234567", "+30 69x", "call me"]) assert.equal(isPhoneNumber(bad), false, bad);
  assert.equal(isPhoneNumber(""), true);
});

test("domain: dot-separated labels ending in letters or an xn-- label; no scheme, slash, space or port", () => {
  for (const good of ["iatreio.gr", "www.iatreio-papadopoulou.gr", "xn--qxam.xn--qxam", "dr.example.co.uk", "WWW.EXAMPLE.GR"]) assert.equal(isDomainName(good), true, good);
  for (const bad of ["iatreio", "https://iatreio.gr", "iatreio.gr/page", "iatreio .gr", "iatreio.gr:8080", "-a.gr", "a.g"]) assert.equal(isDomainName(bad), false, bad);
  assert.equal(isDomainName(""), true);
  assert.equal(DOMAIN_PATTERN.test("a.bc"), true);
});

test("ΤΚ, ΑΦΜ and ΓΕΜΗ: the shared checks (the callers only warn)", () => {
  for (const good of ["54621", "546 21", ""]) assert.equal(isGreekPostalCode(good), true, good);
  for (const bad of ["5462", "546 2", "ΤΚ546", "5 4621"]) assert.equal(isGreekPostalCode(bad), false, bad);
  assert.equal(vatNumberFault("123456709"), null, "9 digits whose last is the check digit");
  assert.equal(vatNumberFault(""), null);
  assert.equal(vatNumberFault("123456708"), "check-digit");
  assert.equal(vatNumberFault("12345"), "format");
  assert.equal(vatNumberFault("12345670a"), "format");
  for (const good of ["", "123456789", "1234567890", "123456789012"]) assert.equal(isGemiNumber(good), true, good);
  for (const bad of ["12345678", "1234567890123", "12ab", "1234 5678 9012"]) assert.equal(isGemiNumber(bad), false, bad);
});

test("web address: only http and https with the double slash", () => {
  for (const good of ["https://www.facebook.com/dr", " http://x.gr ", "HTTPS://X.GR"]) assert.equal(isHttpUrl(good), true, good);
  for (const bad of ["www.x.gr", "https:x.gr", "javascript:alert(1)", "ftp://x.gr", ""]) assert.equal(isHttpUrl(bad), false, bad);
});
