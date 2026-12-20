import assert from "node:assert/strict";
import { test } from "node:test";
import {
  followedServiceSlug,
  nextServiceSeo,
  relatedOptions,
  savedServiceSlugs,
  serviceSlugFromName,
  SERVICE_FAQ_FIELD,
  SERVICE_SECTIONS_FIELD,
  serviceWarnings,
  withFollowedSlugs,
  withOptionalField,
  withServiceFrame,
  withServicePicture,
  type ServiceWarningRow,
} from "@/lib/service-form";

// Fictional names and slugs throughout.
const row = (slug: string, el = `Όνομα ${slug}`, over: Partial<ServiceWarningRow> = {}): ServiceWarningRow => ({
  slug,
  name: { el, en: "" },
  image: null,
  imageAlt: null,
  ...over,
});
const saved = (...slugs: string[]) => new Set(slugs);
const has = (warnings: string[], needle: string) => warnings.some((w) => w.includes(needle));

test("a clean list has no warning, and neither does reordering it or adding a row", () => {
  const clean = [row("consultation"), row("cystoscopy")];
  assert.deepEqual(serviceWarnings(clean, saved("consultation", "cystoscopy")), []);
  assert.deepEqual(serviceWarnings([clean[1], clean[0]], saved("consultation", "cystoscopy")), [], "reordering keeps every address");
  assert.deepEqual(serviceWarnings([...clean, row("new-service")], saved("consultation", "cystoscopy")), [], "a new row is not a lost address");
  assert.deepEqual(serviceWarnings([], saved()), []);
});

test("a missing identifier is named with its row, whitespace included", () => {
  const empty = serviceWarnings([row("consultation"), row("")], saved());
  assert.equal(empty.length, 1);
  assert.match(empty[0], /^Υπηρεσία 2 \(«Όνομα»\): λείπει το αναγνωριστικό/);
  assert.ok(has(serviceWarnings([row("   ")], saved()), "λείπει το αναγνωριστικό"), "a blank slug is a missing one, as Save sees it");
  assert.ok(!has(serviceWarnings([row("   ")], saved()), "δεν είναι έγκυρο"), "and not also an invalid one");
});

test("an identifier the schema would refuse is an invalid one, and a valid one is not", () => {
  for (const bad of ["Prostate Exam", "Ουρολογία", "a/b", "-x", "x-", "x--y", " a", "a_b", "A"]) {
    assert.ok(has(serviceWarnings([row(bad)], saved()), "δεν είναι έγκυρο"), `invalid: ${JSON.stringify(bad)}`);
  }
  for (const good of ["prostate-exam", "a1-b2", "x", "24h-care"]) {
    assert.ok(!has(serviceWarnings([row(good)], saved()), "δεν είναι έγκυρο"), `valid: ${good}`);
  }
});

test("a repeated identifier names the later row and the first one that has it, and is not also called invalid", () => {
  const dup = serviceWarnings([row("a"), row("b"), row("a")], saved());
  assert.equal(dup.length, 1);
  assert.ok(dup[0].startsWith("Υπηρεσία 3") && dup[0].includes("το έχει ήδη η υπηρεσία 1"), dup[0]);
  // Two blank new rows are two missing identifiers, not a duplicate.
  const blanks = serviceWarnings([row(""), row("")], saved());
  assert.equal(blanks.filter((w) => w.includes("λείπει το αναγνωριστικό")).length, 2);
  assert.ok(!has(blanks, "το έχει ήδη"));
});

test("an empty Greek name is advice, and the English name alone does not count", () => {
  assert.ok(has(serviceWarnings([row("a", "  ")], saved()), "λείπει το όνομα"));
  assert.ok(has(serviceWarnings([row("a", "", { name: { el: "", en: "Consultation" } })], saved()), "λείπει το όνομα"));
  assert.ok(!has(serviceWarnings([row("a", "Χ")], saved()), "λείπει το όνομα"));
});

test("an empty Greek name says the site shows the identifier, and only when there is one", () => {
  const warned = serviceWarnings([row("cystoscopy", "")], saved());
  assert.ok(has(warned, "ο ιστότοπος δείχνει στη θέση του το αναγνωριστικό «cystoscopy»"), warned.join("|"));
  assert.ok(!has(serviceWarnings([row("", "")], saved()), "ο ιστότοπος δείχνει"), "no identifier, no promise of one");
});

test("a saved address that was renamed or deleted is named — and only then", () => {
  const renamed = serviceWarnings([row("consultation"), row("cystoscopy-2")], saved("consultation", "cystoscopy"));
  assert.equal(renamed.length, 1);
  assert.ok(renamed[0].includes("/services/cystoscopy ") && renamed[0].includes("σταματήσει να δουλεύει") && renamed[0].includes("Αναίρεση"), renamed[0]);
  assert.ok(has(serviceWarnings([row("consultation")], saved("consultation", "cystoscopy")), "/services/cystoscopy "), "deleting a saved row warns too");
  // A row added this session and then removed loses no address: only what was saved is watched.
  assert.deepEqual(serviceWarnings([row("consultation")], saved("consultation")), []);
  // Nothing was saved (an empty list opened): there is nothing to lose.
  assert.deepEqual(serviceWarnings([row("a")], saved()), []);
});

test("a photo must be a media-library path, and should have a description", () => {
  const withPhoto = (image: string, alt: string | null) => row("a", "Χ", { image, imageAlt: alt === null ? null : { el: alt, en: "" } });
  assert.ok(has(serviceWarnings([withPhoto("media/x.jpg", "Χ")], saved()), "των «Πολυμέσων»"));
  assert.ok(has(serviceWarnings([withPhoto("https://example.gr/x.jpg", "Χ")], saved()), "των «Πολυμέσων»"));
  assert.ok(has(serviceWarnings([withPhoto("content/media/", "Χ")], saved()), "των «Πολυμέσων»"), "the bare folder is no file");
  assert.ok(has(serviceWarnings([withPhoto("content/media/services/x.jpg", null)], saved()), "δεν έχει περιγραφή"));
  assert.ok(has(serviceWarnings([withPhoto("content/media/services/x.jpg", "  ")], saved()), "δεν έχει περιγραφή"));
  assert.deepEqual(serviceWarnings([withPhoto("content/media/services/x.jpg", "Το ιατρείο")], saved()), []);
  // No photo, no photo warning; an emptied path is no photo either.
  assert.deepEqual(serviceWarnings([row("a", "Χ")], saved()), []);
  assert.deepEqual(serviceWarnings([row("a", "Χ", { image: "  " })], saved()), []);
});

test("the warnings are plain Greek: the developer word is in the field label, not in the sentences", () => {
  const rows = [row(""), row("Bad Slug", ""), row("dup"), row("dup", "Χ", { image: "x.jpg" }), row("kept", "Χ", { image: "content/media/x.jpg" })];
  const all = serviceWarnings(rows, saved("gone"));
  assert.ok(all.length >= 6, all.join(" | "));
  for (const warning of all) assert.doesNotMatch(warning.replace("«Bad Slug»", ""), /slug/i, warning);
});

test("nextServiceSeo keeps the object only while one of its two texts is set, and keeps the other text when one changes", () => {
  const title = { el: "Τίτλος", en: "Title" };
  const description = { el: "Περιγραφή", en: "Description" };
  assert.deepEqual(nextServiceSeo(null, { title }), { title, description: null });
  assert.deepEqual(nextServiceSeo(null, { description }), { title: null, description });
  assert.deepEqual(nextServiceSeo({ title, description: null }, { description }), { title, description });
  assert.deepEqual(nextServiceSeo({ title, description }, { title: null }), { title: null, description }, "clearing one keeps the other");
  assert.equal(nextServiceSeo({ title, description: null }, { title: null }), null, "both empty: the schema default, not an object of nulls");
  assert.equal(nextServiceSeo({ title: null, description }, { description: null }), null);
  assert.equal(nextServiceSeo(null, {}), null);
  // Only the two known keys are ever written: the schema is strict about it.
  assert.deepEqual(Object.keys(nextServiceSeo(null, { title })!).sort(), ["description", "title"]);
});

// --- plan 36 WP0: the procedure-page fields ---------------------------------------------------------

test("withOptionalField: a value is set, and an empty one removes the key instead of storing null, \"\" or []", () => {
  const service = { slug: "cystoscopy" } as { slug: string; related?: string[]; reviewedAt?: string | null };
  assert.deepEqual(withOptionalField(service, "related", ["consultation"]), { slug: "cystoscopy", related: ["consultation"] });
  assert.equal(withOptionalField(service, "related", []), service, "nothing to remove: the very same object");
  for (const empty of [null, ""] as const) {
    const cleared = withOptionalField({ ...service, reviewedAt: "2026-10-04" }, "reviewedAt", empty);
    assert.deepEqual(cleared, service);
    assert.ok(!("reviewedAt" in cleared));
  }
  assert.ok(!("related" in withOptionalField({ ...service, related: ["consultation"] }, "related", [])));
});

test("the page lists start their rows with the keys the schema needs, as bilingual blanks", () => {
  assert.deepEqual(SERVICE_SECTIONS_FIELD.newItem, { heading: { el: "", en: "" }, text: { el: "", en: "" } });
  assert.deepEqual(SERVICE_FAQ_FIELD.newItem, { q: { el: "", en: "" }, a: { el: "", en: "" } });
  for (const field of [SERVICE_SECTIONS_FIELD, SERVICE_FAQ_FIELD]) {
    assert.deepEqual(field.fields.map((sub) => sub.name), Object.keys(field.newItem));
    // The answer and the section text are paragraphs; the heading and the question are one line.
    assert.deepEqual(field.fields.map((sub) => sub.kind === "text" && sub.localized && sub.multiline === true), [false, true]);
  }
});

test("relatedOptions: every other service once, by its Greek name, then a stored identifier that names none", () => {
  const rows = [row("consultation"), row("cystoscopy", "", { related: ["consultation", "gone", "cystoscopy"] }), row(""), row("consultation")];
  assert.deepEqual(relatedOptions(rows, 0), [{ value: "cystoscopy", label: "cystoscopy" }], "no name: the identifier; a blank or repeated row is not offered");
  assert.deepEqual(relatedOptions(rows, 1), [
    { value: "consultation", label: "Όνομα consultation" },
    { value: "gone", label: "«gone» (δεν υπάρχει πια)" },
    { value: "cystoscopy", label: "«cystoscopy» (η ίδια η υπηρεσία)" },
  ]);
});

test("a related service that is the row itself or no longer in the list is a warning, never a Save failure", () => {
  const rows = [row("consultation", "Επίσκεψη", { related: ["cystoscopy", "gone", "consultation"] }), row("cystoscopy")];
  const warnings = serviceWarnings(rows, saved());
  assert.equal(warnings.length, 2, warnings.join(" | "));
  assert.ok(has(warnings, "Υπηρεσία 1 («Επίσκεψη»): η σχετική υπηρεσία «gone» δεν υπάρχει πια"));
  assert.ok(has(warnings, "προτείνει τον εαυτό της"));
  for (const warning of warnings) assert.ok(!warning.includes("η αποθήκευση δεν θα πετύχει"), warning);
  assert.deepEqual(serviceWarnings([row("consultation", "Χ", { related: ["cystoscopy"] }), row("cystoscopy")], saved()), []);
});

test("D4: a new service's identifier follows its Greek name, with the transliteration of the new-page dialog", () => {
  assert.equal(serviceSlugFromName("Έλεγχος υπέρτασης"), "elenxos-ypertasis");
  assert.equal(serviceSlugFromName("!!!"), "", "no letter, no identifier");
  const rows = [row("consultation"), row("", "")];
  assert.equal(followedServiceSlug(rows, 1, "Έλεγχος υπέρτασης", saved("consultation")), "elenxos-ypertasis");
  // Still automatic: the identifier the old name gave follows the new one.
  const typing = [row("consultation"), row("elenxos", "Έλεγχος")];
  assert.equal(followedServiceSlug(typing, 1, "Έλεγχος υπέρτασης", saved("consultation")), "elenxos-ypertasis");
  // Typed by hand: it stays.
  const typed = [row("consultation"), row("blood-pressure", "Έλεγχος")];
  assert.equal(followedServiceSlug(typed, 1, "Έλεγχος υπέρτασης", saved("consultation")), "blood-pressure");
  // Saved before (maybe published): its address never moves with a renamed service.
  const published = [row("elenxos", "Έλεγχος")];
  assert.equal(followedServiceSlug(published, 0, "Έλεγχος υπέρτασης", saved("elenxos")), "elenxos");
  // Never a repeated identifier: the next free number.
  const twins = [row("elenxos-ypertasis"), row("", "")];
  assert.equal(followedServiceSlug(twins, 1, "Έλεγχος υπέρτασης", saved()), "elenxos-ypertasis-2");
  assert.deepEqual([...savedServiceSlugs([row("a"), row(""), row("b")])], ["a", "b"]);
});

test("D4: withFollowedSlugs changes only the row whose name the edit changed, and only when the slug was not edited too", () => {
  const before = [row("consultation"), row("", "")];
  const named = [before[0], { ...before[1], name: { el: "Νέα υπηρεσία", en: "" } }];
  const after = withFollowedSlugs(before, named, saved("consultation"));
  assert.equal(after[1].slug, "nea-ypiresia");
  assert.equal(after[0], before[0], "the other rows stay the same objects");
  const slugEdited = [before[0], { ...before[1], slug: "own", name: { el: "Νέα", en: "" } }];
  assert.equal(withFollowedSlugs(before, slugEdited, saved()), slugEdited, "an edit of the identifier itself is kept");
  const added = [...before, row("", "")];
  assert.equal(withFollowedSlugs(before, added, saved()), added, "adding a row changes no identifier");
});

test("withServiceFrame writes «Ελεύθερη» as \"free\" and «Με πλαίσιο» deletes the key; withServicePicture deletes the frame key with a cleared picture, in the same write", () => {
  const service = { slug: "cystoscopy", image: "content/media/a.png", imageFrame: "free", icon: "content/media/i.svg", iconFrame: "free" } as never;
  const frame = (key: "imageFrame" | "iconFrame", next: "free" | "plain" | null) => withServiceFrame(service, key, next) as Record<string, unknown>;
  assert.equal(frame("imageFrame", "free").imageFrame, "free");
  assert.equal(frame("imageFrame", "plain").imageFrame, "plain", "«Χωρίς φόντο» writes \"plain\"");
  assert.equal(frame("iconFrame", "plain").iconFrame, "plain");
  assert.equal("imageFrame" in frame("imageFrame", null), false, "«Με πλαίσιο» deletes the key, it never writes \"framed\"");
  assert.equal(frame("imageFrame", null).iconFrame, "free", "the other picture's choice is kept");

  const picture = (key: "image" | "icon", next: string | null) => withServicePicture(service, key, next) as Record<string, unknown>;
  assert.deepEqual(picture("image", "content/media/b.png").imageFrame, "free", "picking another image keeps the choice");
  assert.equal(picture("image", "content/media/b.png").image, "content/media/b.png");
  for (const cleared of [null, ""]) {
    const next = picture("image", cleared);
    assert.equal(next.image, null, "an emptied path is stored as null");
    assert.equal("imageFrame" in next, false, `clearing (${JSON.stringify(cleared)}) deletes the frame key`);
    assert.equal(next.iconFrame, "free", "the icon's choice stays");
  }
  const icon = picture("icon", null);
  assert.equal("iconFrame" in icon, false);
  assert.equal(icon.imageFrame, "free");
});
