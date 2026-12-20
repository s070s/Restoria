import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import doctorExample from "../../content/examples/doctor.content.json";
import { parseMobile } from "@/lib/messengers";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { phoneDisplay } from "@/lib/shop-pure";
import { buildBusinessJsonLd, buildSameAs } from "@/lib/structured-data";
import el from "../messages/el.json";
import en from "../messages/en.json";

// Data-layer tests for contact.mobile / contact.mobileApps (plan 33). Everything starts from the
// fictional doctor example, never from content/content.json: an instance repo carries its own.
type Raw = Record<string, unknown> & { contact: Record<string, unknown>; pages: { sections: unknown[] }[] };
const raw = (mutate: (doc: Raw) => void = () => {}): Raw => {
  const doc = structuredClone(doctorExample) as unknown as Raw;
  mutate(doc);
  return doc;
};
const doc = (mutate?: (d: Raw) => void): Content => parseContent(raw(mutate));
const readersFor = (content: Content) => createReaders(content, { assertSample: false });

test("schema: an absent mobile is null and both apps default to on", () => {
  const parsed = doc((d) => {
    delete d.contact.mobile;
    delete d.contact.mobileApps;
  });
  assert.equal(parsed.contact.mobile, null);
  assert.deepEqual(parsed.contact.mobileApps, { whatsapp: true, viber: true });
});

test("schema: a valid number is kept exactly as typed; toggles are independent", () => {
  const parsed = doc((d) => {
    d.contact.mobile = "+30 691 234 5678";
    d.contact.mobileApps = { viber: false };
  });
  assert.equal(parsed.contact.mobile, "+30 691 234 5678");
  assert.deepEqual(parsed.contact.mobileApps, { whatsapp: true, viber: false });
});

test("schema: an unusable number fails the parse and names contact.mobile", () => {
  for (const bad of ["210 123 4567", "+30 210 123 4567", "abc", "", "07700 900123", 6912345678]) {
    assert.throws(
      () => parseContent(raw((d) => (d.contact.mobile = bad))),
      /"mobile"/,
      `contact.mobile ${JSON.stringify(bad)} must be rejected`,
    );
  }
  assert.throws(() => parseContent(raw((d) => (d.contact.mobileApps = { whatsapp: "yes" }))), /whatsapp/);
});

test("the shipped example carries the flagged placeholder number", () => {
  const parsed = doc();
  assert.equal(parsed.contact.mobile, "+44 7700 900123");
  assert.equal(parseMobile(parsed.contact.mobile)?.placeholder, true);
});

test("readers: getContactFacts().messengers is derived from mobile + toggles", () => {
  const both = readersFor(doc()).getContactFacts().messengers;
  assert.deepEqual(both, [
    { key: "whatsapp", label: "WhatsApp", href: "https://wa.me/447700900123", external: true },
    { key: "viber", label: "Viber", href: "viber://chat?number=%2B447700900123", external: false },
  ]);
  const waOnly = readersFor(doc((d) => (d.contact.mobileApps = { viber: false }))).getContactFacts().messengers;
  assert.deepEqual(waOnly.map((l) => l.key), ["whatsapp"]);
  const none = readersFor(doc((d) => (d.contact.mobileApps = { whatsapp: false, viber: false }))).getContactFacts().messengers;
  assert.deepEqual(none, []);
  const noNumber = readersFor(doc((d) => (d.contact.mobile = null))).getContactFacts().messengers;
  assert.deepEqual(noNumber, []);
});

test("readers: a live-preview draft that predates the field (no mobileApps) still yields both links", () => {
  const draft = doc();
  Reflect.deleteProperty(draft.contact, "mobileApps");
  assert.deepEqual(readersFor(draft).getContactFacts().messengers.map((l) => l.key), ["whatsapp", "viber"]);
});

test("readers: a document without a mobile gains only an empty messengers array", () => {
  const withoutMobile = parseContent(
    raw((d) => {
      delete d.contact.mobile;
    }),
  );
  const facts = readersFor(withoutMobile).getContactFacts();
  assert.deepEqual(facts.messengers, []);
  assert.equal(facts.phone, "+302101234567");
});

test("JSON-LD never carries the mobile: telephone stays the landline, sameAs has no chat link", () => {
  const content = doc((d) => {
    d.contact.mobile = "+30 691 234 5678";
    d.contact.socials = { instagram: "https://www.instagram.com/example_clinic" };
  });
  const readers = readersFor(content);
  const contact = readers.getContactFacts();
  assert.equal(contact.messengers.length, 2, "the mobile is set, so the chat links exist");
  assert.equal(contact.phone, "+302101234567", "the landline is untouched");

  const sameAs = buildSameAs(contact.social, readers.getPresence());
  const ld = JSON.stringify(
    buildBusinessJsonLd({
      vertical: "doctor",
      url: "https://example-clinic.gr",
      locale: "el",
      name: "Example",
      image: "https://example-clinic.gr/og.jpg",
      telephone: phoneDisplay(contact),
      address: contact.address,
      coords: null,
      hours: contact.hours,
      sameAs,
    }),
  );
  assert.ok(sameAs.includes("https://www.instagram.com/example_clinic"), "socials still reach sameAs");
  for (const leak of ["wa.me", "viber", "306912345678", "6912345678"]) {
    assert.ok(!ld.includes(leak), `JSON-LD must not contain ${leak}`);
    assert.ok(!Object.values(contact.social).some((v) => String(v).includes(leak)), `contact.social must not contain ${leak}`);
  }
  assert.ok(
    ld.includes(`"telephone":${JSON.stringify(phoneDisplay({ phone: "+302101234567" }))}`),
    "telephone is the display form of the landline, not of the mobile",
  );

  // the component itself: no non-comment line of json-ld.tsx may mention the mobile or the chat links
  const code = readFileSync(resolve("src/components/shared/json-ld.tsx"), "utf8")
    .split(/\r?\n/)
    .filter((line) => !/^\s*(\/\/|\/\*|\*)/.test(line))
    .join("\n");
  assert.doesNotMatch(code, /messengers|mobile/i);
});

test("messages: common.chatOn exists in both catalogues and takes the app name", () => {
  // the buttons' accessible name; read with a literal t("chatOn", { app }) by the footer/menu/contact components
  for (const messages of [el, en]) {
    assert.ok(messages.common.chatOn.includes("{app}"), messages.common.chatOn);
  }
  assert.equal(el.common.chatOn.replace("{app}", "WhatsApp"), "Συνομιλία στο WhatsApp");
  assert.equal(en.common.chatOn.replace("{app}", "Viber"), "Chat on Viber");
});
