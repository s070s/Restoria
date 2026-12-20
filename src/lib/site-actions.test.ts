import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import {
  MOBILE_BAR_DEFAULT,
  MOBILE_BAR_ITEMS,
  mobileBarItems,
  mobileBarSettings,
  siteActions,
  type SiteActionsInput,
} from "@/lib/site-actions";

/**
 * Plan 34 (DESIGN §5.3): call / book / directions from the content the owner already keeps, the book-label
 * rule (W0 review round 2), and the mobile bar's reader defaults. The document is a fixed file, the doctor
 * example, so this suite never depends on what `content/content.json` currently holds.
 */

const read = (path: string): Content => parseContent(JSON.parse(readFileSync(resolve(process.cwd(), path), "utf8")));
const DOCTOR = read("content/examples/doctor.content.json");

const readers = (doc: Content) => createReaders(doc, { assertSample: false });
const edit = (doc: Content, mutate: (d: Content) => void): Content => {
  const copy = structuredClone(doc);
  mutate(copy);
  return copy;
};

const INPUT: SiteActionsInput = {
  phone: "+30 210 123 4567",
  address: "Λεωφόρος Συγγρού 100, 11741 Αθήνα",
  headerCta: { label: { el: "Ραντεβού", en: "Book" }, href: "https://www.doctoranytime.gr/x" },
  doctoranytime: "https://www.doctoranytime.gr/profile",
  googleMaps: "https://maps.google.com/?cid=1",
};

// --- the book-label rule -------------------------------------------------------------------------

test("book: on a clinic the header CTA is the target, so the action reads «Ραντεβού» and opens DoctorAnytime in a new tab", () => {
  const href = "https://www.doctoranytime.gr/giatros/example-papadopoulos";
  assert.deepEqual(readers(DOCTOR).getSiteActions("el").book, { href, external: true, label: "Ραντεβού" });
  assert.deepEqual(readers(DOCTOR).getSiteActions("en").book, { href, external: true, label: "Book" });
});

test("book: without a header CTA the DoctorAnytime profile is the target, with no label (the caller's neutral wording)", () => {
  const doc = edit(DOCTOR, (d) => {
    d.site.header.cta = null;
  });
  assert.deepEqual(readers(doc).getSiteActions("el").book, {
    href: "https://www.doctoranytime.gr/giatros/example-papadopoulos",
    external: true,
    label: null,
  });
});

test("book: a header CTA that does not resolve (no label, or an unsafe link) falls through to DoctorAnytime, then to none", () => {
  for (const cta of [
    { label: { el: "", en: "" }, href: "/order" },
    { label: { el: "Ραντεβού", en: "Book" }, href: "javascript:alert(1)" },
  ]) {
    const withProfile = siteActions({ ...INPUT, headerCta: cta }, "el");
    assert.deepEqual(withProfile.book, { href: "https://www.doctoranytime.gr/profile", external: true, label: null }, JSON.stringify(cta));
    const without = siteActions({ ...INPUT, headerCta: cta, doctoranytime: null }, "el");
    assert.equal(without.book, null, JSON.stringify(cta));
  }
  // UXF-33 (UX-009): an EMPTY link follows the DoctorAnytime profile, with the button's own text; without a profile it is none.
  const empty = { label: { el: "Ραντεβού", en: "Book" }, href: "" };
  assert.deepEqual(siteActions({ ...INPUT, headerCta: empty }, "el").book, { href: "https://www.doctoranytime.gr/profile", external: true, label: "Ραντεβού" });
  assert.equal(siteActions({ ...INPUT, headerCta: empty, doctoranytime: null }, "el").book, null);
  // The profile must be an http(s) link: anything else is no booking target.
  for (const profile of ["javascript:alert(1)", "/relative", "mailto:x@example.gr", "  "]) {
    assert.equal(siteActions({ ...INPUT, headerCta: null, doctoranytime: profile }, "el").book, null, profile);
  }
});

test("book: a header CTA to a site path or a tel: link keeps its label and stays in the tab", () => {
  const order = siteActions({ ...INPUT, headerCta: { label: { el: "Παραγγελία", en: "Order" }, href: "/order" } }, "en");
  assert.deepEqual(order.book, { href: "/order", external: false, label: "Order" });
  const call = siteActions({ ...INPUT, headerCta: { label: { el: "Κλήση", en: "" }, href: "tel:+302101234567" } }, "en");
  assert.deepEqual(call.book, { href: "tel:+302101234567", external: false, label: "Κλήση" }, "an untranslated English label falls back to Greek");
});

// --- call and directions ---------------------------------------------------------------------------

test("call: tel: + the phone without spaces, the header's own rule; no digit, no call", () => {
  assert.deepEqual(siteActions(INPUT, "el").call, { href: "tel:+302101234567", external: false });
  assert.deepEqual(readers(DOCTOR).getSiteActions("el").call, { href: "tel:+302101234567", external: false });
  for (const phone of ["", "   ", "—", null, undefined]) {
    assert.equal(siteActions({ ...INPUT, phone }, "el").call, null, String(phone));
  }
});

test("directions: the place's Google Maps link first, else a Maps directions link to the full address, else none", () => {
  assert.deepEqual(readers(DOCTOR).getSiteActions("el").directions, { href: "https://maps.google.com/?cid=123456789", external: true });
  const noMapsLink = edit(DOCTOR, (d) => {
    d.presence.googleMaps = null;
  });
  assert.deepEqual(readers(noMapsLink).getSiteActions("el").directions, {
    href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(DOCTOR.contact.address.full.trim())}`,
    external: true,
  });
  const byAddress = siteActions({ ...INPUT, googleMaps: null, address: "  Οδός 1 & 2, Αθήνα  " }, "el").directions;
  assert.deepEqual(byAddress, {
    href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent("Οδός 1 & 2, Αθήνα")}`,
    external: true,
  });
  assert.ok(byAddress?.href.endsWith("%201%20%26%202%2C%20%CE%91%CE%B8%CE%AE%CE%BD%CE%B1"), "trimmed, and & and , cannot break the query");
  assert.equal(siteActions({ ...INPUT, googleMaps: "javascript:alert(1)", address: "" }, "el").directions, null);
  assert.equal(siteActions({ ...INPUT, googleMaps: null, address: null }, "el").directions, null);
});

// --- the mobile bar ---------------------------------------------------------------------------------

test("mobile bar reader defaults: a document without site.mobileBar reads it off with all three buttons ticked", () => {
  assert.deepEqual(MOBILE_BAR_DEFAULT, { enabled: false, items: ["call", "book", "directions"] });
  assert.deepEqual(mobileBarSettings(undefined), { enabled: false, items: [...MOBILE_BAR_ITEMS] });
  assert.deepEqual(mobileBarSettings(null), MOBILE_BAR_DEFAULT);
  assert.equal(DOCTOR.site.mobileBar, undefined, "the parse writes no default into the document");
  assert.deepEqual(readers(DOCTOR).getMobileBar("el"), [], "off by default: no bar, markup unchanged");
});

test("mobile bar settings: the stored order is kept, unknown and repeated items are dropped", () => {
  assert.deepEqual(mobileBarSettings({ enabled: true, items: ["directions", "call", "directions", "fax"] }), {
    enabled: true,
    items: ["directions", "call"],
  });
  assert.deepEqual(mobileBarSettings({ enabled: false, items: [] }), { enabled: false, items: [] });
});

test("mobile bar: when on, the chosen buttons in order, each with the bar's own short word (no stored text)", () => {
  const doc = edit(DOCTOR, (d) => {
    d.site.mobileBar = { enabled: true, items: ["call", "book", "directions"] };
  });
  assert.deepEqual(readers(doc).getMobileBar("el"), [
    { kind: "call", href: "tel:+302101234567", external: false, label: null },
    { kind: "book", href: "https://www.doctoranytime.gr/giatros/example-papadopoulos", external: true, label: null },
    { kind: "directions", href: "https://maps.google.com/?cid=123456789", external: true, label: null },
  ]);
});

test("mobile bar: a button whose data is missing is left out, and a bar with nothing to show is empty", () => {
  const on = { enabled: true, items: [...MOBILE_BAR_ITEMS] };
  const noBook = siteActions({ ...INPUT, headerCta: null, doctoranytime: null }, "el");
  assert.deepEqual(
    mobileBarItems(on, noBook).map((item) => item.kind),
    ["call", "directions"],
  );
  const nothing = siteActions({ phone: "", address: "", headerCta: null, doctoranytime: null, googleMaps: null }, "el");
  assert.deepEqual(nothing, { call: null, book: null, directions: null });
  assert.deepEqual(mobileBarItems(on, nothing), []);
  assert.deepEqual(mobileBarItems({ enabled: false, items: [...MOBILE_BAR_ITEMS] }, siteActions(INPUT, "el")), [], "off means no buttons");
});

test("UXF-39 (R-155): a stored site.mobileBar.bookLabel is the book button's text; without it the bar's own short word, never the header button's text", () => {
  const on = { enabled: true, items: [...MOBILE_BAR_ITEMS] };
  const actions = siteActions(INPUT, "el");
  assert.equal(mobileBarItems(on, actions).find((item) => item.kind === "book")?.label, null, "no stored text: the bar's own message (Owner 2026-12-01: one short line)");
  assert.equal(mobileBarItems(on, actions, "Κλείστε ραντεβού").find((item) => item.kind === "book")?.label, "Κλείστε ραντεβού");
  assert.equal(mobileBarItems(on, actions, "   ").find((item) => item.kind === "book")?.label, null, "a blank text is no text");
  const profileOnly = siteActions({ ...INPUT, headerCta: null }, "el");
  assert.equal(mobileBarItems(on, profileOnly).find((item) => item.kind === "book")?.label, null, "no header button: the bar's own message too");
  assert.equal(mobileBarItems(on, profileOnly, "Κλείστε ραντεβού").find((item) => item.kind === "book")?.label, "Κλείστε ραντεβού");
  assert.ok(mobileBarItems(on, actions, "Κλείστε ραντεβού").filter((item) => item.kind !== "book").every((item) => item.label === null), "only the book button carries a text");
  assert.deepEqual(mobileBarItems({ enabled: false, items: [...MOBILE_BAR_ITEMS] }, actions, "Κλείστε ραντεβού"), [], "off means no buttons");
});

test("site.mobileBar is schema-checked: only the three known buttons, and both keys are required once the object exists", () => {
  const raw = (mobileBar: unknown) => {
    const doc = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
    doc.site.mobileBar = mobileBar;
    return doc;
  };
  assert.deepEqual(parseContent(raw({ enabled: true, items: ["book"] })).site.mobileBar, { enabled: true, items: ["book"] });
  assert.throws(() => parseContent(raw({ enabled: true, items: ["fax"] })));
  assert.throws(() => parseContent(raw({ enabled: true })));
  assert.throws(() => parseContent(raw({ items: ["call"] })));
});
