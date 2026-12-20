import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { editorLabels, type EditorLabel } from "./editor-labels.el";
import {
  emptyLocales,
  fieldLabelForPath,
  localeSuffix,
  localeTabName,
  localizedFieldLabel,
  stripLocaleSuffix,
} from "./field-labels";

test("localizedFieldLabel gives the English tab the .en sibling's label and description", () => {
  const en = localizedFieldLabel("identity.name.el", "en");
  assert.equal(en.label, editorLabels["identity.name.en"].label);
  assert.equal(en.description, editorLabels["identity.name.en"].description);
  assert.doesNotMatch(en.label, /\((Ελληνικά|Αγγλικά)\)$/, "the ΕΛ/EN tabs name the language");
});

test("localizedFieldLabel gives the Greek tab the .el entry itself", () => {
  const el = localizedFieldLabel("identity.name.el", "el");
  assert.equal(el.label, editorLabels["identity.name.el"].label);
  assert.equal(el.description, editorLabels["identity.name.el"].description);
});

test("localizedFieldLabel derives the label when a leaf has no entry at all", () => {
  assert.equal(localizedFieldLabel("x.y.el", "en").label, "x.y (Αγγλικά)");
  assert.equal(localizedFieldLabel("x.y.el", "el").label, "x.y (Ελληνικά)");
  assert.equal(localizedFieldLabel("x.y.el", "en").description, "");
});

test("localizedFieldLabel, with only the .el entry, swaps its language tail and keeps its description", () => {
  const labels: Record<string, EditorLabel> = {
    "a.title.el": { label: "Τίτλος (Ελληνικά)", description: "Ο τίτλος." },
    "a.group.el": { label: "Τίτλος (Εκπαίδευση)", description: "" },
  };
  assert.deepEqual(localizedFieldLabel("a.title.el", "en", labels), { label: "Τίτλος (Αγγλικά)", description: "Ο τίτλος." });
  // A parenthesis that is not a language stays.
  assert.equal(localizedFieldLabel("a.group.el", "en", labels).label, "Τίτλος (Εκπαίδευση) (Αγγλικά)");
});

test("localizedFieldLabel leaves a path with no .el tail as its own entry (or the path)", () => {
  // A section prop names no language in its label, so there is nothing to follow.
  assert.equal(localizedFieldLabel("contact.phone", "en").label, editorLabels["contact.phone"].label);
  assert.equal(localizedFieldLabel("sections.doctor-hero.doctorName", "en").label, editorLabels["sections.doctor-hero.doctorName"].label);
  assert.deepEqual(localizedFieldLabel("no.such.path", "en"), { label: "no.such.path", description: "" });
});

test("stripLocaleSuffix removes only a trailing (Ελληνικά)/(Αγγλικά) and localeSuffix names the language", () => {
  assert.equal(stripLocaleSuffix("Τομέας εξειδίκευσης (Ελληνικά)"), "Τομέας εξειδίκευσης");
  assert.equal(stripLocaleSuffix("Τομέας εξειδίκευσης (Αγγλικά) "), "Τομέας εξειδίκευσης");
  assert.equal(stripLocaleSuffix("Τίτλος (Εκπαίδευση)"), "Τίτλος (Εκπαίδευση)");
  assert.equal(localeSuffix("el"), " (Ελληνικά)");
  assert.equal(localeSuffix("en"), " (Αγγλικά)");
});

test("emptyLocales flags the half of a bilingual value that holds nothing, blank or whitespace only", () => {
  assert.deepEqual(emptyLocales({ el: "Καλημέρα", en: "Good morning" }), { el: false, en: false });
  assert.deepEqual(emptyLocales({ el: "Καλημέρα", en: "" }), { el: false, en: true });
  assert.deepEqual(emptyLocales({ el: "", en: "Good morning" }), { el: true, en: false });
  assert.deepEqual(emptyLocales({ el: "  \n ", en: "\t" }), { el: true, en: true }, "whitespace is nothing");
});

test("localeTabName keeps the visible ΕΛ/EN in the name, spells the language out, and adds « — κενό» only when empty", () => {
  assert.equal(localeTabName("el", false), "ΕΛ — Ελληνικά");
  assert.equal(localeTabName("en", false), "EN — Αγγλικά");
  assert.equal(localeTabName("en", true), "EN — Αγγλικά — κενό");
  assert.equal(localeTabName("el", true), "ΕΛ — Ελληνικά — κενό");
});

test("fieldLabelForPath reads a zod issue path against the labels, dropping list positions", () => {
  assert.equal(fieldLabelForPath(["practice", "services", 0, "slug"]), editorLabels["practice.services.slug"].label);
  assert.equal(fieldLabelForPath(["contact", "hours", 2, "ranges", 0, "open"]), editorLabels["contact.hours.ranges.open"].label);
  assert.equal(fieldLabelForPath(["identity", "name", "en"]), `${editorLabels["identity.name.en"].label} (Αγγλικά)`, "a leaf named outside its tabs keeps its language");
});

test("fieldLabelForPath names a bilingual pair by its Greek leaf without the language tail", () => {
  assert.equal(fieldLabelForPath(["identity", "name"]), "Όνομα ιατρείου");
  const labels: Record<string, EditorLabel> = { "a.title.el": { label: "Τίτλος (Ελληνικά)", description: "" } };
  assert.equal(fieldLabelForPath(["a", "title"], labels), "Τίτλος");
});

test("fieldLabelForPath falls back to the nearest labelled enclosing path, and to null when nothing is labelled", () => {
  // A section's own prop has no label of its own: the section's props do.
  assert.equal(fieldLabelForPath(["pages", 0, "sections", 1, "props", "title"]), editorLabels["pages.sections.props"].label);
  assert.equal(fieldLabelForPath(["theme", "tokens", "light", "primary"]), editorLabels["theme.tokens.light"].label);
  assert.equal(fieldLabelForPath([]), null);
  assert.equal(fieldLabelForPath([0, 1]), null, "positions alone name nothing");
  assert.equal(fieldLabelForPath(["no", "such", "field"]), null);
});

test("AUD-03-a-001: every written <LocalizedField path> in the admin forms has an editor label, so no field shows its raw path", () => {
  const adminFolder = resolve(process.cwd(), "src/app/admin");
  const pathPattern = /<LocalizedField[^>]*?\spath="([^"]+)"/g;
  let checked = 0;
  for (const file of readdirSync(adminFolder).filter((name) => name.endsWith(".tsx"))) {
    const source = readFileSync(resolve(adminFolder, file), "utf8");
    for (const match of source.matchAll(pathPattern)) {
      assert.ok(match[1] in editorLabels, `${file}: ${match[1]} has no editor label (a pair is written with its .el leaf)`);
      checked += 1;
    }
  }
  assert.ok(checked > 10, "the check found the LocalizedField paths");
});
