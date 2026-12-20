import assert from "node:assert/strict";
import { test } from "node:test";
import { SITE_GROUP_HINTS } from "@/app/admin/tab-site";
import { registry } from "@/components/sections";
import { SECTION_CATEGORIES, SECTION_TYPE_SET, SECTION_TYPES, sectionLabel, sectionTypeLabel, sectionTypesFor } from "@/lib/section-types";
import { EN as FIELD_SPECS_EN } from "@/lib/ui-text/en/field-specs";

test("UXF3-G (C2-12, C2-18): the two link sections say where their links come from, and the office card names the doctor", () => {
  const description = (type: string) => SECTION_TYPES.find((entry) => entry.type === type)?.description ?? "";
  const presence = description("presence-links");
  assert.doesNotMatch(presence, /κοινωνικά δίκτυα/, "the platform buttons are directories and maps, not social media");
  assert.match(presence, /«Ρυθμίσεις ιστότοπου» → «Διαδίκτυο»/);
  assert.match(description("social-links"), /κοινωνικά δίκτυα, από τις «Ρυθμίσεις ιστότοπου» → «Διαδίκτυο», και όποιον άλλο σύνδεσμο προσθέσετε εδώ\.$/);
  assert.equal(SITE_GROUP_HINTS.practice, "Εδώ ορίζετε τα στοιχεία του ιατρού: το ονοματεπώνυμό του, την ειδικότητα, τους τίτλους, τις υπηρεσίες και το βιογραφικό.");
  // UXF3-E2 review F3: the English description names the platform as its own settings field does.
  assert.ok(FIELD_SPECS_EN[presence].includes(FIELD_SPECS_EN["Χρυσός Οδηγός"]), FIELD_SPECS_EN[presence]);
});

test("SECTION_TYPES lists exactly the section registry's real keys", () => {
  const registryTypes = Object.keys(registry).sort();
  const labeledTypes = SECTION_TYPES.map((t) => t.type).sort();
  assert.deepEqual(
    labeledTypes,
    registryTypes,
    "src/lib/section-types.ts has drifted from src/components/sections/index.tsx's registry — " +
      "add/remove/rename an entry in both places together",
  );
});

test("UXF2-B8-D B8-17: no catalogue category is called «Για προχωρημένους» (that is the settings fold's name); the builders' group is «Από την αρχή»", () => {
  assert.ok(!SECTION_CATEGORIES.some((category) => (category.label as string) === "Για προχωρημένους"));
  assert.equal(SECTION_CATEGORIES.find((category) => category.id === "scratch")?.label, "Από την αρχή");
});

test("SECTION_TYPE_SET is exactly the registry's keys — what the page rules test a page's sections against", () => {
  assert.deepEqual([...SECTION_TYPE_SET].sort(), Object.keys(registry).sort());
  assert.equal(SECTION_TYPE_SET.size, SECTION_TYPES.length, "a type listed twice would hide a drifted entry");
});

test("sectionTypesFor('doctor') offers every type not hidden from the picker, the doctor's own and the shared ones", () => {
  const offered = sectionTypesFor("doctor").map((t) => t.type);
  assert.deepEqual(offered, SECTION_TYPES.filter((t) => !t.hiddenInPicker).map((t) => t.type));
  assert.ok(offered.includes("doctor-hero"));
  assert.ok(offered.includes("prose"));
});

test("every section type serves at least one vertical", () => {
  for (const t of SECTION_TYPES) {
    assert.ok(
      t.verticals === "all" || t.verticals.length > 0,
      `"${t.type}" declares an empty verticals list, so no document could ever add it`,
    );
  }
});

test("sectionTypeLabel gives the Greek label, and the raw type for one it does not know", () => {
  assert.equal(sectionTypeLabel("reviews-strip"), "Λωρίδα κριτικών");
  assert.equal(sectionTypeLabel("nope"), "nope");
});

test("sectionLabel names a typed section by its Greek label", () => {
  assert.equal(sectionLabel({ type: "doctor-hero" }), "Κεντρική εικόνα");
  assert.equal(sectionLabel({ type: "made-up-type" }), "made-up-type");
});

test("sectionLabel names a block placement by its block and whether it stays in sync", () => {
  assert.equal(
    sectionLabel({ $ref: "footer-cta", mode: "synced" }),
    "Κοινή ενότητα «footer-cta» (συγχρονισμένη)",
  );
  assert.equal(
    sectionLabel({ $ref: "footer-cta", mode: "copy" }),
    "Κοινή ενότητα «footer-cta» (ανεξάρτητο αντίγραφο)",
  );
});
