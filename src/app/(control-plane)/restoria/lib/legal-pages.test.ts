import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { skipInSiteRepository } from "@/lib/test-fixtures/site-repository";
import { applyClientPreset, parseClientPresetText } from "./client-preset";
import { siteLeftovers } from "./client-leftovers";
import { exampleSeed } from "./site-seeds";
import { fillLegalPlaceholders, holdsPlaceholder, ownershipSentence, type LegalFacts } from "./legal-pages";

/** The legal pages' ownership sentence and the fill of the example's placeholders. */

/** The engine's template library (`templates/`) is not shipped to a site repository (`RESTORIA_ONLY_PATHS`). */
const TEMPLATES_SKIP = skipInSiteRepository("templates/ is engine-only and not shipped (RESTORIA_ONLY_PATHS)");

const NOBODY = { el: "", en: "" };
const FACTS: LegalFacts = {
  legalName: { el: "Ιωαννίδου Ελένη", en: "Eleni Ioannidou" },
  practiceName: NOBODY,
  doctorName: NOBODY,
  vatNumber: "",
  registeredAddress: "",
  street: "Οδός Παραδείγματος 1",
  city: "Αθήνα",
  email: "info@example.gr",
};

test("the sentence names the legal name, the street and city, and the privacy mailbox", () => {
  assert.deepEqual(ownershipSentence(FACTS), {
    el: "Ο ιστότοπος αυτός ανήκει στο Ιωαννίδου Ελένη, Οδός Παραδείγματος 1, Αθήνα. Για τα προσωπικά σας δεδομένα: info@example.gr.",
    en: "This website belongs to Eleni Ioannidou, Οδός Παραδείγματος 1, Αθήνα. For your personal data: info@example.gr.",
  });
});

test("the registered address wins over the street, the practice name over the doctor's, and a missing English name is the Greek one", () => {
  const facts: LegalFacts = { ...FACTS, legalName: NOBODY, practiceName: { el: "Ιατρείο Ελένης", en: "" }, doctorName: { el: "Δρ. Ε", en: "Dr E" }, registeredAddress: "Έδρα 5", email: "" };
  assert.deepEqual(ownershipSentence(facts), { el: "Ο ιστότοπος αυτός ανήκει στο Ιατρείο Ελένης, Έδρα 5.", en: "This website belongs to Ιατρείο Ελένης, Έδρα 5." });
});

test("the doctor's name is the last choice, and no address leaves the sentence without one", () => {
  const facts: LegalFacts = { ...FACTS, legalName: NOBODY, doctorName: { el: "Δρ. Ε", en: "Dr E" }, street: "", city: "", email: "" };
  assert.deepEqual(ownershipSentence(facts), { el: "Ο ιστότοπος αυτός ανήκει στο Δρ. Ε.", en: "This website belongs to Dr E." });
});

test("a placeholder is found with or without accents and capitals, in either language", () => {
  assert.equal(holdsPlaceholder({ el: "Ενδεικτικό κείμενο", en: "" }), true);
  assert.equal(holdsPlaceholder({ el: "", en: "This is PLACEHOLDER text" }), true);
  assert.equal(holdsPlaceholder({ el: "Δικό του κείμενο", en: "His own text" }), false);
  assert.equal(holdsPlaceholder("Ενδεικτικό κείμενο"), false);
  assert.equal(holdsPlaceholder(undefined), false);
});

function legalPage(slug: string, entries: unknown[]) {
  return { slug, sections: [{ type: "legal", props: { sections: entries } }] };
}

test("only the entries that hold a marker are replaced, on the three legal pages only", () => {
  const own = { h: { el: "Α", en: "A" }, p: { el: "Δικό του", en: "His own" } };
  const placeholder = { h: { el: "Β", en: "B" }, p: { el: "Ενδεικτικό κείμενο.", en: "Placeholder text." } };
  const sentence = { el: "Ο ιστότοπος…", en: "This website…" };
  const content = { pages: [legalPage("privacy", [own, placeholder]), legalPage("terms", [placeholder]), legalPage("cookies", []), legalPage("contact", [placeholder])] };
  fillLegalPlaceholders(content, sentence);
  const entriesOf = (slug: string) => (content.pages.find((page) => page.slug === slug)?.sections[0].props.sections ?? []) as unknown[];
  assert.deepEqual(entriesOf("privacy"), [own, { h: placeholder.h, p: sentence }]);
  assert.deepEqual(entriesOf("terms"), [{ h: placeholder.h, p: sentence }]);
  assert.deepEqual(entriesOf("cookies"), []);
  assert.deepEqual(entriesOf("contact"), [placeholder], "a page that is not a legal page stays");
});

test("the tax id follows the name when it is given, in both languages", () => {
  assert.deepEqual(ownershipSentence({ ...FACTS, vatNumber: "123456789" }), {
    el: "Ο ιστότοπος αυτός ανήκει στο Ιωαννίδου Ελένη, ΑΦΜ 123456789, Οδός Παραδείγματος 1, Αθήνα. Για τα προσωπικά σας δεδομένα: info@example.gr.",
    en: "This website belongs to Eleni Ioannidou, Tax ID (ΑΦΜ) 123456789, Οδός Παραδείγματος 1, Αθήνα. For your personal data: info@example.gr.",
  });
});

test("a tax id without an address still stands after the name", () => {
  const facts: LegalFacts = { ...FACTS, vatNumber: "123456789", street: "", city: "", email: "" };
  assert.deepEqual(ownershipSentence(facts), { el: "Ο ιστότοπος αυτός ανήκει στο Ιωαννίδου Ελένη, ΑΦΜ 123456789.", en: "This website belongs to Eleni Ioannidou, Tax ID (ΑΦΜ) 123456789." });
});

const ENGINE = process.cwd();
const exampleDoctor = () => exampleSeed("doctor", ENGINE).content;

function examplePreset() {
  const result = parseClientPresetText(readFileSync(join(ENGINE, "templates", "clients", "example-doctor.json"), "utf8"));
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  return result.preset;
}

/** The legal pages of a content document by slug, each as the text of its sections. */
function legalTexts(content: Record<string, unknown>, slug: string): string {
  const pages = content.pages as { slug: string }[];
  return JSON.stringify(pages.find((page) => page.slug === slug));
}

test("a site made from a client file has no placeholder left on its privacy, terms and cookies pages, and the pages that held one now hold his name, tax id and address", { skip: TEMPLATES_SKIP }, () => {
  const example = exampleDoctor();
  const applied = applyClientPreset(example, examplePreset());
  const pages = applied.content.pages as { slug: string }[];
  const leftovers = siteLeftovers(example, applied.content, applied.unfilled);
  assert.ok(leftovers.length > 0, "the site still has the example's other parts to fill");
  const inLegalPage = leftovers.filter((leftover) => {
    const [root, index] = leftover.path.split(".");
    return root === "pages" && ["privacy", "terms", "cookies"].includes(pages[Number(index)]?.slug);
  });
  assert.deepEqual(inLegalPage, []);
  // The example's cookies page has no placeholder sentence: only its privacy and terms pages hold one.
  for (const slug of ["privacy", "terms"]) {
    const text = legalTexts(applied.content, slug);
    for (const fact of ["Ελένη Ιωαννίδου", "000000000", "Οδός Παραδείγματος 1"]) assert.ok(text.includes(fact), slug + " holds " + fact);
  }
});

test("a sample site (the example kept) keeps the placeholders", { skip: TEMPLATES_SKIP }, () => {
  const applied = applyClientPreset(exampleDoctor(), examplePreset(), undefined, { keepExampleContent: true });
  for (const slug of ["privacy", "terms"]) assert.ok(/ενδεικτικ|placeholder/i.test(legalTexts(applied.content, slug)), slug);
});

/** Every contact-details section of a content document. */
function contactSections(content: Record<string, unknown>): { props: Record<string, unknown> }[] {
  const pages = content.pages as { sections: { type: string; props: Record<string, unknown> }[] }[];
  return pages.flatMap((page) => page.sections).filter((section) => section.type === "contact-details");
}

test("a site made from a client file starts with an empty parking card, a sample site keeps the example's", { skip: TEMPLATES_SKIP }, () => {
  const example = exampleDoctor();
  assert.ok(contactSections(example).some((section) => section.props.parkingBody), "the example has a parking line");
  const sections = contactSections(applyClientPreset(example, examplePreset()).content);
  assert.ok(sections.length > 0);
  for (const section of sections) {
    assert.deepEqual(section.props.parkingTitle, { el: "", en: "" });
    assert.deepEqual(section.props.parkingBody, { el: "", en: "" });
  }
  const sample = contactSections(applyClientPreset(example, examplePreset(), undefined, { keepExampleContent: true }).content);
  assert.ok(sample.some((section) => section.props.parkingBody));
});

test("the example's parking line is no leftover of a plain example document", { skip: TEMPLATES_SKIP }, () => {
  const example = exampleDoctor();
  assert.ok(!siteLeftovers(example, example, []).some((leftover) => leftover.path.endsWith(".parkingBody.el")));
});

test("dr-deigmatias's own legal texts are never touched: the fill leaves his content deep-equal", () => {
  const fixture = JSON.parse(readFileSync(join(ENGINE, "src", "lib", "test-fixtures", "dr-deigmatias", "content.json"), "utf8")) as Record<string, unknown>;
  const copy = structuredClone(fixture);
  fillLegalPlaceholders(copy, { el: "Ο ιστότοπος αυτός ανήκει στο Κάποιος.", en: "This website belongs to Someone." });
  assert.deepEqual(copy, fixture);
});
