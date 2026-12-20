import assert from "node:assert/strict";
import { test } from "node:test";
import { assertNoSampleContentOnIndexableSite, buildMapEmbedUrl } from "./content-resolve";
import { builtReaders } from "./content";

/**
 * `assertNoSampleContentOnIndexableSite` takes exactly what it needs to
 * decide (a count and the noindex flag), so the guard's logic is tested here
 * as a pure function; its wiring into `getOffers()`/`getTestimonials()` —
 * gated by `createReaders()`'s `assertSample` — is covered in
 * `readers.test.ts`.
 */

test("sample content on an indexable site (noindex: false) throws a named error", () => {
  assert.throws(
    () => assertNoSampleContentOnIndexableSite("testimonial", 2, false),
    /content\.json: 2 sample testimonial\(s\) on a site with identity\.noindex=false/,
  );
});

test("sample content on a prospect demo (noindex: true) does not throw", () => {
  assert.doesNotThrow(() => assertNoSampleContentOnIndexableSite("offer", 3, true));
});

test("no sample content (count 0) never throws, regardless of noindex", () => {
  assert.doesNotThrow(() => assertNoSampleContentOnIndexableSite("offer", 0, false));
  assert.doesNotThrow(() => assertNoSampleContentOnIndexableSite("offer", 0, true));
});

test("the error names the specific kind and count", () => {
  assert.throws(
    () => assertNoSampleContentOnIndexableSite("offer", 5, false),
    /5 sample offer\(s\)/,
  );
});

test("builtReaders.getContact() reads through to the real content.json's contact block", () => {
  const contact = builtReaders.getContact();
  assert.ok(contact.phone.length > 0);
  assert.ok(contact.address.full.length > 0);
});

test("buildMapEmbedUrl prefers a cid pulled out of presence.googleMaps", () => {
  const url = buildMapEmbedUrl(
    "https://maps.google.com/?cid=123456789",
    { lat: 37.9, lng: 23.7 },
  );
  assert.equal(url, "https://maps.google.com/maps?cid=123456789&output=embed");
});

test("buildMapEmbedUrl ignores a non-numeric cid and falls back to coords", () => {
  const url = buildMapEmbedUrl(
    "https://maps.google.com/?cid=not-a-number",
    { lat: 37.9, lng: 23.7 },
  );
  assert.equal(url, "https://maps.google.com/maps?q=37.9,23.7&z=16&output=embed");
});

test("buildMapEmbedUrl falls back to a geocoded address query when there is no cid", () => {
  const url = buildMapEmbedUrl(null, { lat: 37.9, lng: 23.7 }, "Odos 1, Ilioupoli");
  assert.equal(url, "https://maps.google.com/maps?q=Odos%201%2C%20Ilioupoli&z=16&output=embed");
});

test("buildMapEmbedUrl falls back to bare lat/lng when there is no cid or query", () => {
  const url = buildMapEmbedUrl(null, { lat: 37.9, lng: 23.7 });
  assert.equal(url, "https://maps.google.com/maps?q=37.9,23.7&z=16&output=embed");
});

test("buildMapEmbedUrl returns null when there is neither a cid nor coords", () => {
  assert.equal(buildMapEmbedUrl(null, null), null);
});

test("buildMapEmbedUrl tolerates a malformed googleMaps URL, falling back to coords", () => {
  const url = buildMapEmbedUrl("not a url", { lat: 37.9, lng: 23.7 });
  assert.equal(url, "https://maps.google.com/maps?q=37.9,23.7&z=16&output=embed");
});
