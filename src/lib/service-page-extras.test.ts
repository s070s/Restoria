import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseContent } from "@/lib/schema";
import { curatedRelatedSlugs, resolveServiceExtras } from "@/lib/service-page-extras";
import { parseRichParagraph } from "@/lib/rich-text";

/** Plan 36 WP3: a service's procedure-page fields, read from the document and resolved for a locale. */

const EXAMPLE = JSON.parse(readFileSync(join(process.cwd(), "content", "examples", "doctor.content.json"), "utf8"));
const LABELS = { contents: "Περιεχόμενα", faq: "Συχνές ερωτήσεις", reviewed: "Τελευταίος έλεγχος" };
const text = (el: string, en = "") => ({ el, en });

/** The example with every new field on its first service and the site's note. */
function fullDocument() {
  const raw = JSON.parse(JSON.stringify(EXAMPLE));
  const [first, second] = raw.practice.services;
  first.sections = [
    { heading: text("Πώς γίνεται", "How it is done"), text: text("Πρώτη.\n\nΔεύτερη.", "First.") },
    { heading: text(""), text: text("Χωρίς τίτλο.") },
    { heading: text(" "), text: text(" ") },
  ];
  first.faq = [
    { q: text("Πονάει;", "Does it hurt?"), a: text("Ελάχιστα.", "Barely.") },
    { q: text("Μισή ερώτηση;"), a: text("") },
  ];
  first.related = [second.slug, "no-such-service"];
  first.reviewedAt = "2026-10-04";
  raw.site.serviceNote = text("Δεν αντικαθιστά την εξέταση.", "Not a substitute for an examination.");
  return { content: parseContent(raw), slug: first.slug as string, other: second.slug as string };
}

test("a service with none of the fields resolves to nothing (and curates nothing)", () => {
  const content = parseContent(EXAMPLE);
  const slug = content.vertical === "doctor" ? content.practice.services[0].slug : "";
  assert.deepEqual(resolveServiceExtras(content, slug, "el", LABELS), { parts: [], faq: [], note: null, reviewed: null, labels: LABELS });
  assert.deepEqual(curatedRelatedSlugs(content, slug), []);
});

test("every field, in Greek: titled and untitled parts, complete questions only, the long date and the note", () => {
  const { content, slug, other } = fullDocument();
  const extras = resolveServiceExtras(content, slug, "el", LABELS);
  assert.deepEqual(extras.parts, [
    { heading: "Πώς γίνεται", paragraphs: ["Πρώτη.", "Δεύτερη."] },
    { heading: "", paragraphs: ["Χωρίς τίτλο."] },
  ], "a part with neither a title nor text is left out");
  assert.deepEqual(extras.faq, [{ q: "Πονάει;", paragraphs: ["Ελάχιστα."], group: null }], "a question without an answer is left out");
  assert.equal(extras.note, "Δεν αντικαθιστά την εξέταση.");
  assert.deepEqual(extras.reviewed, { iso: "2026-10-04", date: "4 Οκτωβρίου 2026" });
  assert.deepEqual(curatedRelatedSlugs(content, slug), [other, "no-such-service"], "as written: the page skips unknown ones");
});

test("in English the English text is used, and a blank English falls back to the Greek", () => {
  const { content, slug } = fullDocument();
  const extras = resolveServiceExtras(content, slug, "en", LABELS);
  assert.deepEqual(extras.parts[0], { heading: "How it is done", paragraphs: ["First."] });
  assert.deepEqual(extras.parts[1], { heading: "", paragraphs: ["Χωρίς τίτλο."] });
  assert.equal(extras.faq[0].q, "Does it hurt?");
  assert.equal(extras.reviewed?.date, "4 October 2026");
  assert.equal(extras.note, "Not a substitute for an examination.");
});

test("an unknown slug resolves to nothing", () => {
  const { content } = fullDocument();
  assert.deepEqual(resolveServiceExtras(content, "no-such-service", "el", LABELS).parts, []);
  assert.deepEqual(curatedRelatedSlugs(content, "no-such-service"), []);
  assert.equal(resolveServiceExtras(content, "no-such-service", "el", LABELS).faq.length, 0);
});

test("a paragraph of «• »/«- » lines is a list without the marks; any other paragraph stays a paragraph (plan 41, now rich text)", () => {
  assert.deepEqual(parseRichParagraph("• Πρώτο\n- Δεύτερο  \n"), {
    kind: "bullets",
    items: [[{ kind: "text", text: "Πρώτο" }], [{ kind: "text", text: "Δεύτερο" }]],
  });
  assert.equal(parseRichParagraph("Κείμενο\n• όχι λίστα").kind, "paragraph", "one plain line keeps it a paragraph");
  assert.equal(parseRichParagraph("Η μέθοδος - χωρίς τομές").kind, "paragraph", "a dash inside a line is not a mark");
  assert.equal(parseRichParagraph("").kind, "paragraph");
});
