import assert from "node:assert/strict";
import { test } from "node:test";
import { greeklishSlug } from "@/lib/slug";
import { parseClientPreset } from "../lib/client-preset";
import { presetFileFromIntake } from "./demo-preset";
import type { IntakeFacts, PipelineEntry } from "./types";

/** The intake record → client preset mapping (RS-FOLLOW-INTAKE-DEMO): every field, what is missing, bad phone and e-mail. */

const FACTS: IntakeFacts = {
  vertical: "doctor",
  seed: {
    identity: { name: { el: "Ιατρείο Το Πηγάδι", en: "To Pigadi Practice" }, brandLine: { el: "Παθολογικό Ιατρείο", en: "General Practice" }, domain: null },
    contact: {
      phone: "210 1234567",
      email: "info@pigadi.example",
      address: { street: "Οδός Αθηνάς 1", zip: "11111", area: "Κέντρο", city: "Αθήνα", full: "Οδός Αθηνάς 1, Κέντρο, 11111 Αθήνα" },
      coords: { lat: 37.97, lng: 23.72 },
      hours: [
        { day: "monday", open: true, ranges: [{ open: "09:00", close: "13:00" }, { open: "17:00", close: "20:00" }] },
        { day: "tuesday", open: false, ranges: [] },
        { day: "friday", open: true, ranges: [{ open: "9:00", close: "14.30" }] },
      ],
      socials: { instagram: "https://www.instagram.com/pigadi", facebook: null, tiktok: "" },
    },
    presence: { google: "https://www.google.com/maps/place/pigadi", googleMaps: "https://maps.google.com/?cid=1", doctoranytime: null },
    noindex: true,
  } as unknown as IntakeFacts["seed"],
  items: [{ name: "Κυστεοσκόπηση", price: "60", description: "Εξέταση της κύστης" }, { name: "Υπέρηχος" }],
  photos: [{ filename: "storefront.jpg", caption: "Storefront" }],
  submittedAt: "2026-09-22T10:00:00.000Z",
  notes: "Δοκιμαστικό (demo) site.",
};

function entryWith(change: (facts: Record<string, unknown>) => void = () => {}, slug = "to-pigadi"): Pick<PipelineEntry, "slug" | "facts"> {
  const facts = structuredClone(FACTS) as unknown as Record<string, unknown>;
  change(facts);
  return { slug, facts: facts as unknown as IntakeFacts };
}

/** `facts.seed.contact` as a plain object a test can change. */
function contactOf(facts: Record<string, unknown>): Record<string, unknown> {
  return (facts.seed as { contact: Record<string, unknown> }).contact;
}

test("every field of a full record lands in its preset field, and the file passes parseClientPreset", () => {
  const file = presetFileFromIntake(entryWith());
  assert.deepEqual(file, {
    presetVersion: 1,
    vertical: "doctor",
    displayName: "Ιατρείο Το Πηγάδι",
    slug: "to-pigadi",
    practice: { name: { el: "Ιατρείο Το Πηγάδι", en: "To Pigadi Practice" }, brandLine: { el: "Παθολογικό Ιατρείο", en: "General Practice" } },
    contact: {
      phone: "210 1234567",
      email: "info@pigadi.example",
      address: { street: "Οδός Αθηνάς 1", zip: "11111", area: "Κέντρο", city: "Αθήνα" },
      coords: { lat: 37.97, lng: 23.72 },
    },
    hours: {
      monday: ["09:00-13:00", "17:00-20:00"],
      tuesday: [],
      wednesday: [],
      thursday: [],
      friday: ["09:00-14:30"],
      saturday: [],
      sunday: [],
    },
    services: [
      { slug: greeklishSlug("Κυστεοσκόπηση"), name: "Κυστεοσκόπηση", description: "Εξέταση της κύστης" },
      { slug: greeklishSlug("Υπέρηχος"), name: "Υπέρηχος" },
    ],
    links: {
      google: "https://www.google.com/maps/place/pigadi",
      googleMaps: "https://maps.google.com/?cid=1",
      instagram: "https://www.instagram.com/pigadi",
    },
  });
  const checked = parseClientPreset(file);
  assert.ok(checked.ok, JSON.stringify(!checked.ok && checked.problems));
});

test("the doctor, the specialty, the photos and the price are never invented from a record that has none", () => {
  const file = presetFileFromIntake(entryWith()) as Record<string, unknown>;
  assert.equal("doctor" in file, false, "a business name is not a doctor's name: the example's stays and is listed");
  assert.equal("photos" in file, false);
  assert.equal("photosFolder" in file, false);
  assert.equal("cloudflare" in file, false);
  assert.equal("legal" in file, false);
  assert.equal(JSON.stringify(file).includes("price"), false);
  assert.equal(JSON.stringify(file).includes("60"), false);
});

test("RS-UX-FIX-03: the record's colour tokens are not a client-file field", () => {
  const tokens = { "--gold": { light: "#8a1c3b", dark: "#e6a0b4" } };
  assert.equal(JSON.stringify(presetFileFromIntake(entryWith((facts) => ((facts.seed as Record<string, unknown>).themeTokens = tokens)))).includes("#8a1c3b"), false, "the colours are not a client-file field");
});

test("a Greek-only name is written as plain text, the practice's line and the domain only when given", () => {
  const file = presetFileFromIntake(
    entryWith((facts) => {
      const identity = (facts.seed as { identity: Record<string, unknown> }).identity;
      identity.name = { el: "  Ιατρείο Α  ", en: "" };
      delete identity.brandLine;
      identity.domain = "iatreio-a.gr";
    }),
  ) as { displayName: string; practice: Record<string, unknown>; domain: string };
  assert.equal(file.displayName, "Ιατρείο Α");
  assert.deepEqual(file.practice, { name: "Ιατρείο Α" });
  assert.equal(file.domain, "iatreio-a.gr");
  assert.equal("domain" in (presetFileFromIntake(entryWith()) as object), false, "a null domain is left out");
});

test("missing fields are left out of the file (so the site lists them as the example's), and the file still passes", () => {
  const file = presetFileFromIntake(
    entryWith((facts) => {
      const seed = facts.seed as Record<string, unknown>;
      seed.contact = { phone: "", email: null, address: { street: "", zip: "", area: "", city: "", full: "" } };
      delete seed.presence;
      facts.items = [];
    }),
  ) as Record<string, unknown>;
  assert.deepEqual(Object.keys(file).sort(), ["displayName", "practice", "presetVersion", "slug", "vertical"]);
  const checked = parseClientPreset(file);
  assert.ok(checked.ok, JSON.stringify(!checked.ok && checked.problems));
});

test("a scraped address that holds the whole line in `full` becomes the street, without the city and postal code it repeats", () => {
  const file = presetFileFromIntake(
    entryWith((facts) => {
      contactOf(facts).address = { street: "", zip: "", area: "Κέντρο", city: "Θεσσαλονίκη", full: "Τσιμισκή 10, 54623 Θεσσαλονίκη" };
    }),
  ) as { contact: { address: Record<string, string> } };
  assert.deepEqual(file.contact.address, { street: "Τσιμισκή 10", zip: "54623", area: "Κέντρο", city: "Θεσσαλονίκη" });
  const plain = presetFileFromIntake(
    entryWith((facts) => {
      contactOf(facts).address = { street: "", zip: "", area: "", city: "Θεσσαλονίκη", full: "Τσιμισκή 10" };
    }),
  ) as { contact: { address: Record<string, string> } };
  assert.deepEqual(plain.contact.address, { street: "Τσιμισκή 10", zip: "", area: "", city: "Θεσσαλονίκη" });
});

test("the English spellings of the area and city go over when the record has them", () => {
  const file = presetFileFromIntake(
    entryWith((facts) => {
      contactOf(facts).address = { street: "Οδός 1", zip: "", area: "Κέντρο", city: "Αθήνα", areaEn: "Centre", cityEn: " Athens ", full: "" };
    }),
  ) as { contact: { address: Record<string, string> } };
  assert.deepEqual(file.contact.address, { street: "Οδός 1", zip: "", area: "Κέντρο", city: "Αθήνα", areaEn: "Centre", cityEn: "Athens" });
});

test("an address with no street and no whole line stays a problem of the street, as in «Νέος πελάτης…»", () => {
  const result = parseClientPreset(
    presetFileFromIntake(
      entryWith((facts) => {
        contactOf(facts).address = { street: "", zip: "", area: "", city: "Αθήνα", full: "" };
      }),
    ),
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.deepEqual(result.problems.map((problem) => problem.field), ["contact.address.street"]);
});

test("the values are passed as they are: the mapping adds no phone or e-mail rule of its own", () => {
  const file = presetFileFromIntake(
    entryWith((facts) => {
      contactOf(facts).phone = "  +30 (210) 123-4567 ";
      contactOf(facts).email = " Info@Pigadi.Example ";
    }),
  ) as { contact: { phone: string; email: string } };
  assert.equal(file.contact.phone, "+30 (210) 123-4567");
  assert.equal(file.contact.email, "Info@Pigadi.Example");
});

test("hours: an unknown day is skipped, a legacy `times` text is read, nothing given leaves the example's hours", () => {
  const file = presetFileFromIntake(
    entryWith((facts) => {
      contactOf(facts).hours = [
        { day: "someday", open: true, ranges: [{ open: "09:00", close: "10:00" }] },
        { day: "wednesday", open: true, times: "10:00-12:00" },
        "not a day",
        { day: "saturday", open: false },
      ];
    }),
  ) as { hours: Record<string, string[]> };
  assert.deepEqual(file.hours, { monday: [], tuesday: [], wednesday: ["10:00-12:00"], thursday: [], friday: [], saturday: [], sunday: [] });
  const none = presetFileFromIntake(entryWith((facts) => (contactOf(facts).hours = []))) as Record<string, unknown>;
  assert.equal("hours" in none, false);
});

test("services get unique latin slugs, even for the same or an all-Greek-punctuation name", () => {
  const file = presetFileFromIntake(
    entryWith((facts) => {
      facts.items = [{ name: "Υπέρηχος" }, { name: "Υπέρηχος" }, { name: "Υπέρηχος" }, { name: "!!!" }, { name: "  " }];
    }),
  ) as { services: { slug: string; name: string }[] };
  const slugs = file.services.map((service) => service.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.equal(slugs[0], greeklishSlug("Υπέρηχος"));
  assert.equal(slugs[1], `${greeklishSlug("Υπέρηχος")}-2`);
  assert.equal(slugs[2], `${greeklishSlug("Υπέρηχος")}-3`);
  assert.equal(file.services.length, 4, "a blank name is left out");
  const checked = parseClientPreset({ ...(presetFileFromIntake(entryWith((facts) => (facts.items = [{ name: "Υπέρηχος" }, { name: "Υπέρηχος" }]))) as object) });
  assert.ok(checked.ok);
});

test("a record whose facts are not the expected shapes does not throw: its problems are listed", () => {
  const result = parseClientPreset(
    presetFileFromIntake(
      entryWith((facts) => {
        const seed = facts.seed as Record<string, unknown>;
        seed.contact = { phone: 12345, email: ["a@b.gr"], address: "Οδός 1", coords: "37,23", hours: "daily", socials: "x" };
        seed.presence = "links";
        facts.items = "services";
      }),
    ),
  );
  assert.ok(!result.ok);
  if (!result.ok) assert.deepEqual(result.problems.map((problem) => problem.field), ["contact.coords"]);
});
