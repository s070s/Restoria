import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { addressPartValue, fullAddressDiffersFromParts, fullAddressFrom, localizedAddress, shownFullAddress, withAddressPart, withRegion, type StoredAddress } from "@/lib/address";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";

/** An address as every document before plan 42 stores it: Greek only. */
const GREEK_ONLY: StoredAddress = {
  street: "Λεωφόρος Συγγρού 100",
  zip: "11741",
  area: "Νέος Κόσμος",
  city: "Αθήνα",
  full: "Λεωφόρος Συγγρού 100, Νέος Κόσμος, 11741 Αθήνα",
};
const WITH_ENGLISH: StoredAddress = { ...GREEK_ONLY, streetEn: "100 Syngrou Avenue", areaEn: "Neos Kosmos", cityEn: "Athens" };

test("a Greek page, and an English page of an address with no English part, show the stored address as is", () => {
  const stored = { street: GREEK_ONLY.street, zip: GREEK_ONLY.zip, area: GREEK_ONLY.area, city: GREEK_ONLY.city, full: GREEK_ONLY.full };
  assert.deepEqual(localizedAddress(GREEK_ONLY, "el"), stored);
  assert.deepEqual(localizedAddress(GREEK_ONLY, "en"), stored, "nothing to translate: byte for byte as before");
  assert.deepEqual(localizedAddress({ ...GREEK_ONLY, cityEn: "  " }, "en"), stored, "whitespace is no English");
  assert.equal(localizedAddress(WITH_ENGLISH, "el").street, GREEK_ONLY.street, "the Greek page never shows the English");
});

test("an English page shows the English parts, each falling back to its Greek one, and a whole line built from them", () => {
  assert.deepEqual(localizedAddress(WITH_ENGLISH, "en"), {
    street: "100 Syngrou Avenue",
    zip: "11741",
    area: "Neos Kosmos",
    city: "Athens",
    full: "100 Syngrou Avenue, Neos Kosmos, 11741 Athens",
  });
  const cityOnly = localizedAddress({ ...GREEK_ONLY, cityEn: "Athens" }, "en");
  assert.equal(cityOnly.street, GREEK_ONLY.street);
  assert.equal(cityOnly.full, "Λεωφόρος Συγγρού 100, Νέος Κόσμος, 11741 Athens");
});

test("RS-UX-FIX-05: a whole line stored empty follows the parts on every page; a stored one is never replaced", () => {
  const empty: StoredAddress = { ...GREEK_ONLY, full: "" };
  assert.equal(shownFullAddress(empty), GREEK_ONLY.full);
  assert.equal(shownFullAddress({ ...empty, full: "  " }), GREEK_ONLY.full, "blank is empty");
  assert.equal(localizedAddress(empty, "el").full, GREEK_ONLY.full);
  assert.equal(localizedAddress(empty, "en").full, GREEK_ONLY.full, "no English part: the Greek line");
  assert.equal(localizedAddress({ ...empty, streetEn: "100 Syngrou Avenue" }, "en").full, "100 Syngrou Avenue, Νέος Κόσμος, 11741 Αθήνα");
  const own = { ...GREEK_ONLY, street: "Εγνατίας 100", full: "Το δικό μου κείμενο" };
  assert.equal(shownFullAddress(own), "Το δικό μου κείμενο", "a stored line stays as typed, though the parts differ");
  assert.equal(localizedAddress(own, "el").full, "Το δικό μου κείμενο");
  assert.equal(localizedAddress(own, "en").full, "Το δικό μου κείμενο");
  assert.equal(shownFullAddress({ ...empty, street: "", zip: "", area: "", city: "" }), "", "no parts, no line");
});

test("the whole line leaves out empty parts", () => {
  assert.equal(fullAddressFrom({ street: "Οδός 1", zip: "", area: "", city: "Θεσσαλονίκη" }), "Οδός 1, Θεσσαλονίκη");
  assert.equal(fullAddressFrom({ street: "Οδός 1", zip: "54600", area: "Κέντρο", city: "Θεσσαλονίκη" }), "Οδός 1, Κέντρο, 54600 Θεσσαλονίκη");
});

test("the editor's ΕΛ/EN value of a part, and writing one back: an emptied English text removes its key", () => {
  assert.deepEqual(addressPartValue(GREEK_ONLY, "area"), { el: "Νέος Κόσμος", en: "" });
  assert.deepEqual(addressPartValue(WITH_ENGLISH, "street"), { el: "Λεωφόρος Συγγρού 100", en: "100 Syngrou Avenue" });
  assert.deepEqual(withAddressPart(GREEK_ONLY, "city", { el: "Αθήνα", en: "Athens" }), { ...GREEK_ONLY, cityEn: "Athens" });
  const changed = withAddressPart(WITH_ENGLISH, "street", { el: "Οδός 2", en: "" });
  assert.equal(changed.street, "Οδός 2");
  assert.ok(!("streetEn" in changed), "an emptied English part is removed, not saved as an empty string");
  assert.equal(changed.cityEn, "Athens", "the other parts stay");
});

test("the readers give each page its address: the footer and contact facts, the directions link; JSON-LD's call stays Greek", () => {
  const raw = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
  raw.contact.address = WITH_ENGLISH;
  const readers = createReaders(parseContent(raw), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  assert.equal(readers.getContactFacts("en").address.city, "Athens");
  assert.equal(readers.getContactFacts("el").address.city, "Αθήνα");
  assert.equal(readers.getContactFacts().address.city, "Αθήνα", "no locale: the Greek address");

  // The directions link reads the address only when the place has no Maps link of its own.
  raw.presence.googleMaps = null;
  const noMaps = createReaders(parseContent(raw), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  assert.match(noMaps.getSiteActions("en").directions?.href ?? "", /destination=100%20Syngrou%20Avenue/);
  assert.match(noMaps.getSiteActions("el").directions?.href ?? "", /destination=%CE%9B/);
});

test("the region is for the structured data only: optional, never defaulted, never shown, removed when emptied (SEO-13)", () => {
  const raw = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
  const unset = parseContent(raw);
  assert.ok(!("region" in unset.contact.address), "a document without a region parses without one");
  raw.contact.address.region = "Αττική";
  const set = parseContent(raw);
  assert.equal(set.contact.address.region, "Αττική");
  const readers = createReaders(set, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  assert.equal(readers.getPracticeSeo("el").addressRegion, "Αττική");
  assert.equal(readers.getContactFacts("en").address.full, localizedAddress(set.contact.address, "en").full, "the region joins no address line");
  assert.ok(!("addressRegion" in readers.getContactFacts()), "the footer's contact facts stay as they were: a golden pins them");
  const bare = createReaders(unset, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  assert.ok(!("addressRegion" in bare.getPracticeSeo("el")));

  assert.equal(withRegion(GREEK_ONLY, "Αττική").region, "Αττική");
  assert.ok(!("region" in withRegion({ ...GREEK_ONLY, region: "Αττική" }, "  ")), "an emptied region is removed, not saved as an empty string");
  assert.deepEqual(withRegion(GREEK_ONLY, ""), GREEK_ONLY, "typing nothing into an address that never had one changes nothing");
});

test("UXF-33 (UX-006): a stored whole line that differs from what the parts make is reported; an empty one or an equal one is not", () => {
  assert.equal(fullAddressDiffersFromParts(GREEK_ONLY), false);
  assert.equal(fullAddressDiffersFromParts({ ...GREEK_ONLY, full: "" }), false, "empty follows the parts");
  assert.equal(fullAddressDiffersFromParts({ ...GREEK_ONLY, full: "  " }), false);
  assert.equal(fullAddressDiffersFromParts({ ...GREEK_ONLY, full: ` ${GREEK_ONLY.full} ` }), false, "spaces around are no difference");
  assert.equal(fullAddressDiffersFromParts({ ...GREEK_ONLY, full: "Λεωφόρος Συγγρού 100, Αττική" }), true);
  assert.equal(fullAddressDiffersFromParts({ ...GREEK_ONLY, city: "Πειραιάς" }), true, "a part changed after the line was written");
  const noParts = { street: "", zip: "", area: "", city: "", full: "Λεωφόρος Συγγρού 100, Αθήνα" };
  assert.equal(fullAddressDiffersFromParts(noParts), false, "a line with no parts is the only address: «Χρήση των μερών» would empty it");
});
