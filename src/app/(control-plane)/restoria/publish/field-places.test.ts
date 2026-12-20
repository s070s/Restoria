import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { setUiLanguage } from "@/lib/ui-text";
import { fieldPlace, fieldPlaceLinks, fieldPlaceList, placeOfDottedPath } from "./field-places";

/** Where a field is, in the editor's words (finding 9 of the test handover), on the real doctor example. */

const EXAMPLE: unknown = JSON.parse(readFileSync(join(process.cwd(), "content", "examples", "doctor.content.json"), "utf8"));

test("a section's field: the page's tab name, the section's outline name, the field's label and the language", () => {
  assert.deepEqual(fieldPlace(EXAMPLE, ["pages", 0, "sections", 0, "props", "doctorName", "en"]), {
    where: "Αρχική → 1. Κεντρική εικόνα → Όνομα ιατρού",
    locale: "en",
  });
  assert.equal(fieldPlace(EXAMPLE, ["pages", 1, "sections", 0, "props", "title", "el"]).where, "Ο ιατρός → 1. Παρουσίαση ιατρού → Τίτλος");
});

test("a page setting is under «Ρυθμίσεις σελίδας» and its group's heading", () => {
  assert.equal(
    fieldPlace(EXAMPLE, ["pages", 0, "seo", "title", "el"]).where,
    "Αρχική → Ρυθμίσεις σελίδας → Google και κοινοποίηση → Τίτλος στο Google",
  );
  assert.equal(fieldPlace(EXAMPLE, ["pages", 2, "nav", "label", "en"]).where, "Όλες οι υπηρεσίες → Ρυθμίσεις σελίδας → Μενού → Τίτλος σελίδας");
});

test("a page setting names each part in the interface language", async (context) => {
  context.after(() => setUiLanguage("el"));
  await setUiLanguage("en");
  const where = fieldPlace(EXAMPLE, ["pages", 0, "seo", "title", "el"]).where;
  assert.ok(where.includes("Page settings → Google and sharing → "), where);
  assert.ok(!/[Α-Ωα-ω]{4}/.test(where.split(" → ").slice(1).join(" ")), where);
  assert.equal(fieldPlace(EXAMPLE, ["pages", 2, "nav", "label", "en"]).where.split(" → ").slice(1, 3).join(" → "), "Page settings → Menus");
});

test("site fields by their label; a service by its number and name", () => {
  assert.deepEqual(fieldPlace(EXAMPLE, ["contact", "mobile"]), { where: "Κινητό τηλέφωνο", locale: null });
  assert.equal(fieldPlace(EXAMPLE, ["practice", "doctorName", "el"]).where, "Όνομα ιατρού");
  assert.equal(
    fieldPlace(EXAMPLE, ["practice", "services", 1, "seo", "description", "en"]).where,
    "Υπηρεσία 2 «Ιατρική συμβουλή» → Περιγραφή στο Google",
  );
});

test("the two languages of one field, and one field of several list rows, become one line", () => {
  const legal = (row: number, locale: string) => ["pages", 5, "sections", 0, "props", "sections", row, "p", locale];
  const places = fieldPlaceList(EXAMPLE, [
    ["pages", 0, "seo", "title", "el"],
    ["pages", 0, "seo", "title", "en"],
    legal(0, "el"),
    legal(0, "en"),
    legal(3, "en"),
    ["contact", "phone"],
  ]);
  assert.deepEqual(places, [
    "Αρχική → Ρυθμίσεις σελίδας → Google και κοινοποίηση → Τίτλος στο Google (ΕΛ και EN)",
    "Πολιτική απορρήτου → 1. Νομικό κείμενο → Κείμενο παραγράφου (ΕΛ και EN)",
    "Τηλέφωνο",
  ]);
});

test("a «Σύνθεση» field is named by its part, never by the schema path (AUD-06-v-002)", () => {
  const content = {
    pages: [
      {
        slug: "",
        sections: [
          { type: "hero", props: {} },
          { type: "parts", props: { root: { kind: "stack", children: [{ id: "title", kind: "text", props: { text: { el: "Α", en: "A" } } }] } } },
        ],
      },
    ],
  };
  const links = fieldPlaceLinks(content, [
    ["pages", 0, "sections", 1, "props", "root", "children", 0, "props", "text", "el"],
  ]);
  assert.equal(links.length, 1);
  assert.ok(links[0].label.endsWith("2. Σύνθεση → Κείμενο (ΕΛ)"), links[0].label);
  assert.ok(!links[0].label.includes("props.root"), links[0].label);
});

test("fieldPlaceLinks: the same places, each with the path it was first found at («Μετάβαση»)", () => {
  const links = fieldPlaceLinks(EXAMPLE, [["pages", 0, "seo", "title", "en"], ["pages", 0, "seo", "title", "el"], ["contact", "phone"]]);
  assert.deepEqual(links, [
    { label: "Αρχική → Ρυθμίσεις σελίδας → Google και κοινοποίηση → Τίτλος στο Google (ΕΛ και EN)", path: ["pages", 0, "seo", "title", "en"] },
    { label: "Τηλέφωνο", path: ["contact", "phone"] },
  ]);
});

test("a shared block's field is named by the block; a field no label names keeps its path", () => {
  const doc = {
    pages: [{ slug: "home", sections: [{ $ref: "kefalida", mode: "synced" }, { type: "doctor-hero", props: { mystery: "x" } }] }],
    blocks: { kefalida: { type: "doctor-hero", props: { doctorName: { el: "Α", en: "A" } } } },
  };
  assert.equal(fieldPlace(doc, ["blocks", "kefalida", "props", "doctorName", "el"]).where, "Κοινή ενότητα «kefalida» → Όνομα ιατρού");
  assert.equal(fieldPlace(doc, ["pages", 0, "sections", 1, "props", "mystery"]).where, "Αρχική → 2. Κεντρική εικόνα → props.mystery");
  assert.equal(fieldPlace(doc, ["futureFeature", "enabled"]).where, "futureFeature.enabled");
  assert.equal(fieldPlace(doc, ["pages", 7, "seo"]).where, "pages.7.seo", "a page that is not there: the path");
});

test("a featured review, whichever field of it: one line «Κριτικές → «author», αρ. n» that opens the review row (plan 62)", () => {
  assert.equal(fieldPlace(EXAMPLE, ["rating", "featuredReviews", 0, "sourceUrl"]).where, "Κριτικές → «Μαρία Κ.», αρ. 1");
  assert.deepEqual(fieldPlace(EXAMPLE, ["rating", "featuredReviews", 1]), {
    where: "Κριτικές → «Γιώργος Α.», αρ. 2",
    locale: null,
    linkPath: ["rating", "featuredReviews", 1],
  });
  const links = fieldPlaceLinks(EXAMPLE, [["rating", "featuredReviews", 0, "text"], ["rating", "featuredReviews", 0, "sourceUrl"], ["rating", "average"]]);
  assert.deepEqual(links, [
    { label: "Κριτικές → «Μαρία Κ.», αρ. 1", path: ["rating", "featuredReviews", 0] },
    { label: "Μέση βαθμολογία", path: ["rating", "average"] },
  ]);
  // A review with no author (or one that is gone) is still named by its number.
  assert.equal(fieldPlace({ rating: { featuredReviews: [{ author: " " }] } }, ["rating", "featuredReviews", 0, "text"]).where, "Κριτικές → αρ. 1");
});

test("a dotted issue path (UXF-41, R-099) reads as the editor's place, never as the schema path with «practice» in it", () => {
  assert.equal(placeOfDottedPath(EXAMPLE, "practice.services.0.seo.title.el"), "Υπηρεσία 1 «Κυστεοσκόπηση» → Τίτλος στο Google (ΕΛ)");
  // A service the document does not have still reads as the field's label, not as the path.
  assert.equal(placeOfDottedPath({}, "practice.services.0.seo.title.el"), "Τίτλος στο Google (ΕΛ)");
  // A path no label names stays as it is (a file name, an unknown key).
  assert.equal(placeOfDottedPath({}, "content/content.json"), "content/content.json");
});
