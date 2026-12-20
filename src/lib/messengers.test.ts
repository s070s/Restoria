import assert from "node:assert/strict";
import { test } from "node:test";
import { isPlaceholderMobile, messengerLinks, parseMobile, viberHref, whatsappHref } from "@/lib/messengers";

const digits = (raw: unknown) => parseMobile(raw)?.digits ?? null;

test("Greek mobile: every way people type it gives the same digits", () => {
  for (const raw of [
    "6912345678",
    "691 234 5678",
    "691-234-5678",
    "+30 691 234 5678",
    "+306912345678",
    "0030 691 234 5678",
    "(+30) 691 234 5678",
    "30 6912345678",
    "  +30 691 234 5678 ",
    "+30.691.234.5678",
    "+30\u00a0691\u00a0234\u00a05678", // non-breaking spaces (copied from a web page)
    "\u202a+30 691 234 5678\u202c", // LRE ... PDF marks added when copying from WhatsApp/Contacts
    "\u200e+30 691 234 5678\u200f", // LRM / RLM
    "+30\u200b691\u2060234\u20665678\u2069\ufeff", // zero-width space, word joiner, bidi isolate, BOM
  ]) {
    assert.equal(digits(raw), "306912345678", JSON.stringify(raw));
  }
  const m = parseMobile("691 234 5678")!;
  assert.deepEqual([m.e164, m.national, m.placeholder], ["+306912345678", "6912345678", false]);
});

test("Greek numbers that are not mobiles are rejected, never guessed", () => {
  for (const raw of [
    "+30 210 123 4567", // a Greek landline (the fictional example clinic's)
    "2101234567",
    "302101234567",
    "6812345678",
    "691234567", // 9 digits
    "69123456789", // 11 digits
    "+30 6912345",
  ]) {
    assert.equal(parseMobile(raw), null, raw);
  }
});

test("foreign numbers need an explicit country code", () => {
  assert.equal(digits("+44 7700 900123"), "447700900123");
  assert.equal(digits("0044 7700 900123"), "447700900123");
  assert.equal(digits("+1 (202) 555-0100"), "12025550100");
  assert.equal(parseMobile("07700 900123"), null); // national number, country unknown
  assert.equal(parseMobile("+1234567"), null); // 7 digits
  assert.equal(parseMobile("+1234567890123456"), null); // 16 digits
});

test("junk and non-strings never throw and give null", () => {
  for (const raw of [
    "",
    "   ",
    "abc",
    "+",
    "+30",
    "+30 69x 234 5678",
    "+306912345678x",
    "69+12345678",
    "tel:+306912345678",
    null,
    undefined,
    6912345678,
    {},
    [],
  ]) {
    assert.equal(parseMobile(raw), null, String(raw));
  }
});

test("placeholder ranges are flagged; a real-looking number is not", () => {
  assert.equal(parseMobile("+44 7700 900123")!.placeholder, true);
  assert.equal(parseMobile("+44 7700 900999")!.placeholder, true);
  assert.equal(parseMobile("+44 7700 901000")!.placeholder, false);
  assert.equal(parseMobile("+30 690 000 0000")!.placeholder, true);
  assert.equal(parseMobile("6912345678")!.placeholder, false);
  // the one predicate audit-content and seo-checklist share: false for junk, true only for a usable placeholder
  assert.equal(isPlaceholderMobile("+44 7700 900123"), true);
  assert.equal(isPlaceholderMobile("+30 691 234 5678"), false);
  for (const raw of [null, undefined, "", "junk", 447700900123]) assert.equal(isPlaceholderMobile(raw), false, String(raw));
});

test("hrefs", () => {
  const m = parseMobile("+30 691 234 5678")!;
  assert.equal(whatsappHref(m), "https://wa.me/306912345678");
  assert.equal(
    whatsappHref(m, "Γεια σας"),
    "https://wa.me/306912345678?text=%CE%93%CE%B5%CE%B9%CE%B1%20%CF%83%CE%B1%CF%82",
  );
  assert.equal(viberHref(m), "viber://chat?number=%2B306912345678");
});

test("messengerLinks: order, toggles, no number", () => {
  assert.deepEqual(messengerLinks(null), []);
  assert.deepEqual(messengerLinks("nonsense"), []);
  assert.deepEqual(messengerLinks("6912345678").map((l) => l.key), ["whatsapp", "viber"]);
  assert.deepEqual(messengerLinks("6912345678", { viber: false }).map((l) => l.key), ["whatsapp"]);
  assert.deepEqual(messengerLinks("6912345678", { whatsapp: false }).map((l) => l.key), ["viber"]);
  assert.deepEqual(messengerLinks("6912345678", { whatsapp: false, viber: false }), []);
  const [wa, vb] = messengerLinks("6912345678");
  assert.deepEqual([wa.external, vb.external], [true, false]);
  assert.ok(wa.href.startsWith("https://wa.me/") && vb.href.startsWith("viber://"));
  assert.deepEqual([wa.label, vb.label], ["WhatsApp", "Viber"]);
});

test("messengerLinks: a missing or null toggle object means both apps on", () => {
  // a live-preview draft may predate the field; the readers pass contact.mobileApps straight through
  assert.deepEqual(messengerLinks("6912345678", null).map((l) => l.key), ["whatsapp", "viber"]);
  assert.deepEqual(messengerLinks("6912345678", undefined).map((l) => l.key), ["whatsapp", "viber"]);
});
