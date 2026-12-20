import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { fullAddressFrom } from "@/lib/address";
import { DROPPED_KEYS_IGNORE, findDroppedKeys } from "@/lib/dropped-keys";
import { specFor } from "@/lib/field-specs";
import { clientMessages } from "@/lib/message-namespaces";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import { renderPreview } from "@/lib/test-fixtures/preview-canvas";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";

/**
 * The Doctor's own site stays editable with this engine (plan 56, the Owner's «the editor should be compatible with
 * doctor deigmatias website»). The fixture is his `content/content.json` as his repository holds it (dr-deigmatias
 * main cc986d89), with three of his eleven services kept so the file stays small; everything in it is public on his
 * site. `publish/dr-deigmatias-compat.test.ts` attaches it and plans a publish.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DRK_FIXTURE_FILE = join(HERE, "test-fixtures", "dr-deigmatias", "content.json");
const RAW: unknown = JSON.parse(readFileSync(DRK_FIXTURE_FILE, "utf8"));
const HIS = parseContent(RAW);
// The slideshow and the newsletter form sit in their own chunks: loaded first, so the preview draws them.
await loadLazyComponents();

/** A section placement's type (a shared block is a `$ref`). */
const typeOf = (section: Content["pages"][number]["sections"][number]) => ("type" in section ? section.type : null);

test("his document parses and loses no key, so the editor opens and autosaves it without dropping anything", () => {
  assert.deepEqual(findDroppedKeys(RAW, HIS, { ignore: DROPPED_KEYS_IGNORE }), []);
  assert.equal(HIS.vertical, "doctor");
});

test("every section type of his pages has a field spec, so every section opens in the side panel", () => {
  const types = HIS.pages.flatMap((page) => page.sections.map(typeOf)).filter((type) => type !== null);
  const missing = [...new Set(types)].filter((type) => !specFor(type));
  assert.deepEqual(missing, []);
});

test("every page of his draws in the preview, each section in its own slot", () => {
  for (const page of HIS.pages) {
    const html = renderPreview(HIS, page.slug);
    const slots = [...html.matchAll(/data-section-index="(\d+)"/g)].map((match) => Number(match[1]));
    assert.deepEqual(slots, page.sections.map((_, index) => index), `page ${page.slug}`);
  }
});

test("his own features draw: the slideshow gallery, the phone service rows, the newsletter column and the registration number", () => {
  const gallery = renderPreview(HIS, "gallery");
  assert.match(gallery, /aria-roledescription="καρουζέλ"/, "the «Ο Χώρος» slideshow");
  const home = renderPreview(HIS, "home");
  assert.match(home, /Ενημερωτικό δελτίο/, "the footer's newsletter column");
  const services = HIS.pages.find((page) => page.slug === "home")?.sections.find((section) => typeOf(section) === "services");
  assert.equal((services as { props: { layoutPhone?: string } } | undefined)?.props.layoutPhone, "rows");
  assert.match(renderPreview(HIS, "about"), /Α\.Π\. 1948/, "the registration number on «about»");
  assert.deepEqual(HIS.practice.registrationNo, { el: "Α.Π. 1234", en: "Reg. No. 1234" });
  assert.equal(HIS.redirects.length, 2);
});

test("RS-UX-FIX-05: his stored address line and registration number read exactly as stored, in both languages (nothing a page shows changes)", () => {
  const { address } = HIS.contact;
  assert.notEqual(address.full.trim(), "", "his full line is stored");
  assert.notEqual(address.full, fullAddressFrom(address), "it differs from what his parts would make: deriving over it would change his page");
  const readers = createReaders(HIS, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  // What the pages showed before the line could be derived: the stored line in Greek, the English parts' line in English.
  const english = { street: address.streetEn ?? "", zip: address.zip, area: address.areaEn ?? "", city: address.cityEn ?? "" };
  assert.equal(readers.getContactFacts("el").address.full, address.full);
  assert.equal(readers.getContactFacts("en").address.full, fullAddressFrom(english));
  assert.equal(readers.getContactFacts("en").address.full, "10 Deigmatos Street, Ilioupoli, 16342 Athens");
  assert.equal(readers.getPractice("el").registrationNo, "Α.Π. 1234");
  assert.equal(readers.getPractice("en").registrationNo, "Reg. No. 1234");
});

test("his theme keeps its fonts and letter case: Commissioner headings, Manrope text", () => {
  assert.equal(HIS.theme.fonts.heading.family, "Commissioner");
  assert.equal(HIS.theme.fonts.body.family, "Manrope");
  assert.deepEqual(HIS.theme.letterCase, { titles: "normal", menu: "normal", buttons: "normal" });
});

test("second audit engine-a fixes change nothing on his pages: no free composition, no later booking slot, no media label, the browser's consent texts as before", () => {
  const types = new Set(HIS.pages.flatMap((page) => page.sections.map(typeOf)));
  assert.ok(!types.has("freeform"), "he has no free composition, so the per-section data-el prefix never reaches him");
  for (const page of HIS.pages) {
    const html = renderPreview(HIS, page.slug);
    assert.ok(!html.includes("data-el="), `page ${page.slug}: no placed cell`);
    assert.ok(!html.includes("data-cal-booking"), `page ${page.slug}: no marked booking slot`);
  }
  for (const messages of [elMessages, enMessages]) {
    assert.deepEqual(
      Object.keys(clientMessages(messages as never).consent as object),
      ["mapLabel", "mapDescription", "mapButton", "mapOpen", "videoLabel", "videoDescription", "videoButton", "bookingLabel", "bookingDescription", "bookingButton", "newsletterNotice", "privacyLink"],
    );
  }
});
