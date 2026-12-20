import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { SITE_FIELD_SPECS } from "@/lib/field-specs/site";
import { createReaders } from "@/lib/readers";
import { linksShown } from "@/lib/readers-site";
import { parseContent, type Content } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import { renderPreview } from "@/lib/test-fixtures/preview-canvas";

/*
 * «Εμφάνιση συνδέσμων» (plan 62 item 9): one site switch, applied once in the readers. Off, the social profiles,
 * the listings (Google, DoctorAnytime, Χρυσός Οδηγός, vrisko) and the review links go; the phone, WhatsApp, Viber,
 * booking and directions stay. The Doctor's own document (it has every kind of link) is the fixture.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const HIS: Content = parseContent(JSON.parse(readFileSync(join(HERE, "test-fixtures", "dr-deigmatias", "content.json"), "utf8")));
await loadLazyComponents();

const LINKEDIN = HIS.contact.socials?.linkedin ?? "";
const GOOGLE_LISTING = HIS.presence.google ?? "";
const DOCTOR_ANYTIME = HIS.presence.doctoranytime ?? "";
const MAPS = HIS.presence.googleMaps ?? "";

function hidden(document: Content = HIS): Content {
  return { ...document, site: { ...document.site, showLinks: false } };
}

const readersOf = (document: Content) => createReaders(document, { assertSample: false });

test("the fixture has the links the switch is about, so the tests below test something", () => {
  assert.ok(LINKEDIN && GOOGLE_LISTING && DOCTOR_ANYTIME && MAPS);
  assert.ok(HIS.rating?.featuredReviews.some((review) => review.sourceUrl !== ""));
});

test("a document without the key shows its links, and the readers hand them over untouched", () => {
  assert.equal(HIS.site.showLinks, undefined);
  assert.equal(linksShown(HIS), true);
  const readers = readersOf(HIS);
  assert.equal(readers.getPresence(), HIS.presence, "the same object as before");
  assert.equal(readers.getContactFacts().social.linkedin, LINKEDIN);
  assert.deepEqual(
    readers.getRating()?.featuredReviews.map((review) => review.sourceUrl),
    HIS.rating?.featuredReviews.map((review) => review.sourceUrl),
  );
});

test("off: the listings, the social profiles and the review links are gone from the readers", () => {
  const readers = readersOf(hidden());
  const presence = readers.getPresence();
  assert.equal(presence.google, null);
  assert.equal(presence.doctoranytime, null);
  assert.equal(presence.xrysosOdigos, null);
  assert.equal(presence.vrisko, null);
  assert.ok(Object.values(readers.getContactFacts().social).every((url) => url === null));
  assert.ok(readers.getRating()?.featuredReviews.every((review) => review.sourceUrl === ""));
  // The reviews themselves stay: only their link to the platform goes.
  assert.equal(readers.getRating()?.featuredReviews.length, HIS.rating?.featuredReviews.length);
});

test("off: the phone, the chat apps, booking and directions stay", () => {
  const before = readersOf(HIS);
  const after = readersOf(hidden());
  assert.equal(after.getPresence().googleMaps, MAPS, "the map and the directions link");
  assert.equal(after.getDoctorAnytimeBooking(), DOCTOR_ANYTIME, "the hero's booking button");
  assert.deepEqual(after.getContactFacts().messengers, before.getContactFacts().messengers);
  assert.equal(after.getContactFacts().phone, before.getContactFacts().phone);
  assert.deepEqual(after.getSiteActions("el"), before.getSiteActions("el"), "call, book and directions");
  assert.deepEqual(after.getMobileBar("el"), before.getMobileBar("el"));
});

test("off: his home page draws no social, listing or review link, and keeps the booking and the phone", () => {
  const shown = renderPreview(HIS, "home");
  const off = renderPreview(hidden(), "home");
  const href = (url: string) => `href="${url.replace(/&/g, "&amp;")}"`;
  assert.ok(shown.includes(href(LINKEDIN)) || shown.includes(href(GOOGLE_LISTING)), "the page shows a link the switch hides");
  assert.ok(!off.includes(href(LINKEDIN)), "no LinkedIn profile");
  assert.ok(!off.includes(href(GOOGLE_LISTING)), "no Google listing or Google review link");
  assert.ok(off.includes(href(DOCTOR_ANYTIME)), "booking on DoctorAnytime stays");
  assert.match(off, /href="tel:/, "the phone stays");
});

test("the switch in the editor: on for a document without the key, and written only when it changes", () => {
  const spec = SITE_FIELD_SPECS.links;
  assert.deepEqual(spec.read(spec.select(HIS)), { showLinks: true });
  assert.equal(spec.write(HIS, { showLinks: true }), HIS, "an untouched document saves as before");
  const off = spec.write(HIS, { showLinks: false });
  assert.equal(off.site.showLinks, false);
  assert.deepEqual(spec.read(spec.select(off)), { showLinks: false });
  const backOn = spec.write(off, { showLinks: true });
  assert.equal(backOn.site.showLinks, true, "turned back on, the key stays (as true)");
  assert.equal(linksShown(backOn), true);
  assert.equal(parseContent(JSON.parse(JSON.stringify(off))).site.showLinks, false, "the schema keeps the key");
});
