import assert from "node:assert/strict";
import { test } from "node:test";
import { setUiLanguage } from "@/lib/ui-text";
import { clientFieldsFromIntake, intakeStartFor } from "./client-record";
import type { IntakeFacts, PipelineEntry } from "./types";

/**
 * The «Πελάτες» record an intake record stands for (RS-UX-FIX-01): the form's business, phone, e-mail and city, the notes and
 * the contact reference in «Σημειώσεις», and what the record adds to «Νέος πελάτης…».
 */

function facts(contact: Record<string, unknown> = {}, notes?: string): IntakeFacts {
  return {
    vertical: "doctor",
    seed: {
      identity: { name: { el: "Ιατρείο Το Πηγάδι", en: "To Pigadi Practice" }, domain: null },
      contact: {
        phone: "210 1234567",
        email: "info@pigadi.example",
        address: { street: "Οδός Αθηνάς 1", zip: "11111", area: "Κέντρο", city: "Αθήνα", full: "Οδός Αθηνάς 1, Κέντρο, 11111 Αθήνα" },
        ...contact,
      },
    } as unknown as IntakeFacts["seed"],
    items: [],
    photos: [],
    submittedAt: "2026-09-22T10:00:00.000Z",
    ...(notes ? { notes } : {}),
  };
}

function entry(overrides: Partial<PipelineEntry> = {}): PipelineEntry {
  return {
    slug: "to-pigadi",
    vertical: "doctor",
    stage: "Ready to build",
    facts: facts(),
    validationErrors: [],
    discoveryRef: null,
    siteSlug: null,
    createdAt: "2026-09-22T10:00:00.000Z",
    updatedAt: "2026-09-22T10:00:00.000Z",
    ...overrides,
  };
}

test("«Νέος πελάτης…» from a record gets the intake record's address and specialty line (RS-ONBOARD-08)", () => {
  const ingest = entry({ facts: facts({ address: { street: "", area: "Κέντρο", city: "Αθήνα", full: "Οδός Αθηνάς 1, Κέντρο, 11111 Αθήνα" } }) });
  (ingest.facts.seed as { identity: Record<string, unknown> }).identity.brandLine = { el: "Ουρολογικό Ιατρείο", en: "Urology Practice" };
  const client = { name: "Ιατρείο Το Πηγάδι", email: "info@pigadi.example", phone: "210 1234567", siteSlug: "" };
  assert.deepEqual(intakeStartFor(client, [ingest]), { addressLine: "Οδός Αθηνάς 1, Κέντρο, 11111 Αθήνα", area: "Κέντρο", specialtyLine: "Ουρολογικό Ιατρείο" });
  const structured = entry({ facts: facts({ address: { street: "Οδός 1", zip: "11111", area: "Κέντρο", city: "Αθήνα", full: "Οδός 1, Αθήνα" } }) });
  assert.deepEqual(intakeStartFor(client, [structured]), { street: "Οδός 1", zip: "11111", area: "Κέντρο" }, "a stored street: its parts as they are");
  for (const address of [{ city: "Αθήνα" }, { area: "Ηλιούπολη", city: "Αθήνα" }, { street: "", full: "", area: "Ηλιούπολη", zip: "16345", city: "Αθήνα" }]) {
    assert.deepEqual(intakeStartFor(client, [entry({ facts: facts({ address }) })]), {}, "a city or an area alone is no address");
  }
  assert.deepEqual(intakeStartFor({ ...client, name: "Άλλος" }, [ingest]), {}, "another client's record adds nothing");
  assert.deepEqual(intakeStartFor({ ...client, email: "other@example.test" }, [ingest]), {}, "the same name with another e-mail is not him");
  assert.deepEqual(intakeStartFor(client, [ingest, entry({ slug: "second" })]), {}, "two records with his name: none is surely his");
  const linked = intakeStartFor({ ...client, name: "Άλλος", siteSlug: "to-pigadi-demo" }, [entry({ siteSlug: "to-pigadi-demo" })]);
  assert.equal(linked.street, "Οδός Αθηνάς 1", "the record linked to the same site");
  const reused = intakeStartFor({ ...client, name: "Άλλος", email: "allos@example.test", siteSlug: "to-pigadi-demo" }, [entry({ siteSlug: "to-pigadi-demo" })]);
  assert.deepEqual(reused, {}, "a link to a reused folder name with another name and e-mail is not his");
});

test("the intake record's business, city, phone and e-mail are the record's; its notes and the contact reference go to «Σημειώσεις»", () => {
  const fields = clientFieldsFromIntake(entry({ facts: facts({}, "Θέλει ραντεβού μέσω φόρμας."), discoveryRef: "https://example.test/lead/42" }));
  assert.ok(fields);
  assert.deepEqual([fields.name, fields.status, fields.city, fields.phone, fields.email, fields.siteSlug], ["Ιατρείο Το Πηγάδι", "prospect", "Αθήνα", "210 1234567", "info@pigadi.example", ""]);
  assert.match(fields.notes, /^Θέλει ραντεβού μέσω φόρμας\.\n.*https:\/\/example\.test\/lead\/42$/);
  assert.equal(clientFieldsFromIntake(entry({ discoveryRef: null }))?.notes, "");
});

test("once the demo is made, the photos the form named are a line of the record's «Σημειώσεις», once, within the notes' limit", () => {
  const withPhotos = { ...facts(), photos: [{ filename: "portrait.jpg" }, { filename: " " }, { filename: "storefront.jpg", caption: "x" }] } as IntakeFacts;
  assert.ok(!clientFieldsFromIntake(entry({ facts: withPhotos }))?.notes.includes("Φωτογραφίες"), "no site yet: no line");
  const made = clientFieldsFromIntake(entry({ facts: withPhotos, siteSlug: "to-pigadi", discoveryRef: "lead-1" }));
  assert.match(made?.notes ?? "", /^Αναφορά επαφής: lead-1\nΦωτογραφίες από τη φόρμα: portrait\.jpg, storefront\.jpg$/);
  const long = clientFieldsFromIntake(entry({ facts: { ...withPhotos, notes: "ν".repeat(5000) } as IntakeFacts, siteSlug: "to-pigadi" }));
  assert.ok((long?.notes.length ?? 0) <= 4000);
});

test("the contact reference is stored in Greek whatever the editor's language, so the same line is found again", async (t) => {
  t.after(() => setUiLanguage("el"));
  const intake = entry({ discoveryRef: "lead-42" });
  await setUiLanguage("en");
  const inEnglish = clientFieldsFromIntake(intake)?.notes;
  await setUiLanguage("el");
  assert.equal(inEnglish, "Αναφορά επαφής: lead-42");
  assert.equal(clientFieldsFromIntake(intake)?.notes, inEnglish);
});

test("a value the record refuses is left out instead of refusing the record, and a record with no business name makes no record", () => {
  const fields = clientFieldsFromIntake(entry({ facts: facts({ phone: "κάλεσέ με", email: "όχι email" }) }));
  assert.deepEqual([fields?.phone, fields?.email, fields?.name], ["", "", "Ιατρείο Το Πηγάδι"]);
  const nameless = { ...facts(), seed: { identity: {}, contact: {} } } as unknown as IntakeFacts;
  assert.equal(clientFieldsFromIntake(entry({ facts: nameless })), null);
  assert.equal(clientFieldsFromIntake(entry({ facts: "not facts" as unknown as IntakeFacts })), null, "a stored record of an unexpected shape never throws");
});
