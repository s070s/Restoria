import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { registry } from "@/components/sections";
import { resolveLocale } from "@/lib/content-resolve";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import { isShortStatement, prosePreset, proseStatementPreset, STATEMENT_MAX_CHARS } from "@/lib/parts/presets/prose";
import { PROSE_STATEMENT_BOX_CLASS, PROSE_STATEMENT_TEXT_CLASS, type PresetTree } from "@/lib/parts/recipes";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent, parseMarkup, siteHtml } from "@/lib/test-fixtures/spec-harness";
import { PROSE_WIDTHS, resolveProseWidth } from "@/lib/text-variants";

/*
 * «Δήλωση» (RS-UI-V08), a look of the text section: one short paragraph large and centred; a longer body reads as in the
 * narrow column.
 */

const SHORT = "Κάθε ασθενής έχει τον χρόνο του: δεν βιαζόμαστε ποτέ.";

const draw = (preset: PresetTree) => parseMarkup(siteHtml(drawPreset(preset, "h2", NO_SITE_DATA) as ReactNode, "el"));

test("isShortStatement: one plain paragraph of at most the limit", () => {
  assert.equal(STATEMENT_MAX_CHARS, 280);
  assert.ok(isShortStatement(SHORT));
  assert.ok(isShortStatement(`  ${"α".repeat(STATEMENT_MAX_CHARS)}\n`), "the limit counts the trimmed text");
});

test("isShortStatement: two paragraphs, a longer text, a list, a heading, a quote and an empty body are not one", () => {
  const others = [`${SHORT}\n\n${SHORT}`, "α".repeat(STATEMENT_MAX_CHARS + 1), "- ένα", `${SHORT}\n* δύο`, "### Τίτλος", "1. ένα", "> λόγια", "", "  \n "];
  for (const body of others) assert.ok(!isShortStatement(body), JSON.stringify(body));
});

test("isShortStatement: a body with a mark, a note or a line break is not one, so no mark shows as typed", () => {
  const formatted = ["Με **x** μέσα.", "Με *x* μέσα.", "Δείτε [εδώ](/contact).", "!> x", "Μία γραμμή\nδεύτερη γραμμή", "Αστερίσκος \\* με διαφυγή"];
  for (const body of formatted) {
    assert.ok(!isShortStatement(body), JSON.stringify(body));
    assert.deepEqual(proseStatementPreset({ body }), prosePreset({ body, width: "narrow" }));
  }
});

test("statement: a short body draws the heading and one large centred paragraph", () => {
  const markup = draw(proseStatementPreset({ heading: "Πώς δουλεύουμε", body: ` ${SHORT}\n` }));
  const [box] = markup.querySelectorAll("section");
  assert.equal(box.attrs.class, PROSE_STATEMENT_BOX_CLASS);
  assert.deepEqual(
    box.children.map((child) => child.tag),
    ["h2", "p"],
  );
  const [paragraph, ...more] = markup.querySelectorAll("p");
  assert.equal(more.length, 0);
  assert.equal(paragraph.text, SHORT);
  assert.ok(paragraph.attrs.class.endsWith(PROSE_STATEMENT_TEXT_CLASS), paragraph.attrs.class);
});

test("statement: without a heading the paragraph stands alone with no space above it", () => {
  const markup = draw(proseStatementPreset({ body: SHORT }));
  assert.equal(markup.querySelectorAll("h2").length, 0);
  assert.equal(markup.querySelector("p")?.attrs.class, PROSE_STATEMENT_TEXT_CLASS);
});

test("statement: the text section's width «statement» draws this tree, and it is offered after the present widths", () => {
  assert.deepEqual(PROSE_WIDTHS.slice(0, 3), ["narrow", "wide", "statement"]);
  assert.equal(resolveProseWidth(undefined), "narrow");
  const input = { heading: "Τίτλος", body: SHORT };
  assert.deepEqual(prosePreset({ ...input, width: "statement" }), proseStatementPreset(input));
});

test("statement: a long or empty body is exactly the narrow column", () => {
  for (const body of [`${SHORT}\n\n${SHORT}`, "α".repeat(STATEMENT_MAX_CHARS + 1), undefined]) {
    const input = { heading: "Τίτλος", body };
    assert.deepEqual(proseStatementPreset(input), prosePreset({ ...input, width: "narrow" }));
  }
});

/** A text section as the editor stores it, with a one-sentence body. */
const STORED = {
  heading: { el: "Πώς δουλεύουμε", en: "How we work" },
  body: { el: SHORT, en: "Every patient gets their time: we never rush." },
};

test("«Δήλωση»: the editor offers it after the present widths, the preview follows, and switching back is identical", () => {
  const { chosen } = assertLookSwitch({ type: "prose", look: "statement", variant: "width", bag: STORED });
  const paragraph = parseMarkup(chosen).querySelector("p");
  assert.equal(paragraph?.text, SHORT);
  assert.ok(paragraph?.attrs.class.endsWith(PROSE_STATEMENT_TEXT_CLASS), chosen);
});

test("«Δήλωση»: a three-paragraph body renders byte for byte as the narrow column", () => {
  const long = { el: [SHORT, SHORT, SHORT].join("\n\n"), en: "One.\n\nTwo.\n\nThree." };
  const draw = (width: string) => {
    const node = registry.prose({ props: resolveLocale({ ...STORED, body: long, width }, "el"), locale: "el", as: "h2", readers: fixedReaders(loadContent(DOCTOR_EXAMPLE)) });
    return siteHtml(node as ReactNode, "el");
  };
  assert.equal(draw("statement"), draw("narrow"));
});
