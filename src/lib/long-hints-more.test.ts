import assert from "node:assert/strict";
import { test } from "node:test";
import { LOOK_HINT_MAX_WORDS } from "./test-fixtures/section-look-hint-words";
import { sourceText } from "./test-fixtures/spec-harness";
import { ENGLISH } from "./ui-text/english";

// UXF3-K (C2-16): the long help of the outline and of the forms tab is one visible line, the rest behind «Περισσότερα».

const OUTLINE_SHORT = "Σύρετε τη λαβή ⋮⋮ ή πατήστε τη για περισσότερες ενέργειες.";
const FORMS_SHORT = "Κάθε φόρμα έχει έλεγχο κατά των spam· ρυθμίζεται μία φορά με «Ρύθμιση ελέγχου κατά των spam…».";

test("UXF3-K: the outline's help is one line plus «Περισσότερα», and the long sentence sits only inside the MoreHint", () => {
  const source = sourceText("src/app/admin/outline.tsx");
  assert.match(source, /import \{ MoreHint \} from "\.\/more-hint";/);
  assert.ok(source.includes(`OUTLINE_HELP_SHORT = "${OUTLINE_SHORT}"`), "the visible line");
  assert.match(source, /<MoreHint hint=\{\{ short: OUTLINE_HELP_SHORT, more: oneStep \? OUTLINE_HELP_ONE_STEP : OUTLINE_HELP_TWO_STEPS \}\} about=\{ui\("Ενότητες"\)\} \/>/);
  // Each long variant is written once, as a constant, and only the MoreHint uses it.
  assert.equal(source.match(/Σύρετε τη λαβή ⋮⋮ μιας ενότητας/g)?.length, 2);
  assert.equal(source.match(/OUTLINE_HELP_ONE_STEP/g)?.length, 2);
  assert.equal(source.match(/OUTLINE_HELP_TWO_STEPS/g)?.length, 2);
  assert.ok(OUTLINE_SHORT.split(/\s+/).length <= LOOK_HINT_MAX_WORDS);
  assert.equal(ENGLISH[OUTLINE_SHORT], "Drag the ⋮⋮ handle, or press it for more actions.");
});

test("UXF3-K: the forms tab's help is one line plus «Περισσότερα», with the 10 MB sentence inside", () => {
  const source = sourceText("src/app/admin/forms-builder.tsx");
  assert.ok(source.includes(`short: "${FORMS_SHORT}"`), "the visible line");
  assert.match(source, /<MoreHint hint=\{FORMS_HELP\}/);
  assert.ok(FORMS_SHORT.split(/\s+/).length <= LOOK_HINT_MAX_WORDS);
  assert.ok(!FORMS_SHORT.includes("10 MB"));
  assert.match(source, /more: "Κάθε υποβολή περιορίζεται σε 10 MB συνολικά/);
  assert.equal(ENGLISH[FORMS_SHORT], "Every form has a spam check; you set it up once with “Set up the spam check…”.");
});
