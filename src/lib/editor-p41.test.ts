import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readFileSync } from "node:fs";
import { ADMIN_STYLES } from "@/app/admin/admin-styles";
import { LANGUAGE_PILL_MIN_WIDTH } from "./admin-palette";
import { FALLBACK_STACKS, FONT_NAMES, isFallbackStack, knownNameLabel, TEXT_STYLE_NAMES } from "./editor-style";
import { boundsNote, outsideRangeWarning, shownNumber } from "./editor-values";
import { changeNumberBox, settleNumberBox, shownNumberNote } from "./number-draft";
import { dayRowProblem, weekdayLabel } from "./hours-edit";
import { isBrevoId, newsletterCheckSentence, newsletterSetupSentence } from "./newsletter-setup";
import { hasLanguage, otherLanguages, withNamedLanguage, withOtherLanguages } from "./practice-languages";
import { lengthNote } from "./seo-lengths";
import { setUiLanguage } from "./ui-text";

/** Live-test findings in the site editor (plan 41). */

function sourceText(path: string): string {
  return readFileSync(path, "utf8");
}

afterEach(async () => {
  await setUiLanguage("el");
});

test("EN mode: the SEO length counter, its warning and the hours editor's day names are English", async () => {
  await setUiLanguage("en");
  assert.deepEqual(lengthNote("abc", 60), { counter: "3 of 60 characters", warning: null });
  assert.equal(lengthNote("x".repeat(61), 60).warning, "Text too long: search engines will cut it. Keep it to 60 characters.");
  assert.equal(weekdayLabel("monday"), "Monday");
  assert.equal(weekdayLabel("sunday"), "Sunday");
  assert.match(dayRowProblem({ day: "monday", open: true, ranges: [{ open: "18:00", close: "10:00" }] }) ?? "", /^Monday: The closing time/);
  await setUiLanguage("el");
  assert.equal(weekdayLabel("monday"), "Δευτέρα");
  assert.equal(lengthNote("abc", 60).counter, "3 από 60 χαρακτήρες");
});

test("Στυλ: font and text-style rows show plain names and a visible name above each control", async () => {
  assert.equal(knownNameLabel(FONT_NAMES, "heading"), "Τίτλοι");
  assert.equal(knownNameLabel(TEXT_STYLE_NAMES, "heading1"), "Τίτλος 1");
  assert.equal(knownNameLabel(TEXT_STYLE_NAMES, "kicker"), "Υπέρτιτλος");
  assert.equal(knownNameLabel(TEXT_STYLE_NAMES, "caption"), "caption", "an unknown name stays as stored");
  await setUiLanguage("en");
  assert.equal(knownNameLabel(FONT_NAMES, "body"), "Text");
  const source = sourceText("src/app/admin/style-editor.tsx");
  assert.match(source, /<RowField label=\{familyLabel\}>/);
  assert.match(source, /<RowField label=\{fontLabel\}>/);
  assert.match(source, /<RowField label=\{ui\("Πάχος"\)\}>/);
  assert.doesNotMatch(source, /\{name\.key\} — /, "the add lists show plain names only");
});

test("Newsletter: a Brevo id is a whole number from 1, a −3 is said under the field, and the warning agrees in number", async () => {
  assert.equal(isBrevoId(12), true);
  assert.equal(isBrevoId("12"), true);
  assert.equal(isBrevoId(-3), false);
  assert.equal(isBrevoId("-3"), false);
  assert.equal(isBrevoId(0), false);
  assert.equal(isBrevoId(2.5), false);
  assert.equal(isBrevoId(null), false);
  assert.equal(outsideRangeWarning(-3, { min: 1 }), "Η τιμή πρέπει να είναι τουλάχιστον 1.");
  const one = newsletterSetupSentence(["template"]) ?? "";
  assert.match(one, /δεν έχει οριστεί «Πρότυπο email»\. Μέχρι να συμπληρωθεί,/);
  assert.match(newsletterSetupSentence(["list", "template"]) ?? "", /δεν έχουν οριστεί .*\. Μέχρι να συμπληρωθούν,/);
  assert.match(newsletterCheckSentence(["list"]) ?? "", /Συμπληρώστε το στις «Ρυθμίσεις ιστότοπου»/);
  const source = sourceText("src/app/admin/newsletter-settings.tsx");
  assert.equal(source.match(/min=\{MIN_BREVO_ID\}/g)?.length, 2, "the list and the template field");
  await setUiLanguage("en");
  assert.equal(outsideRangeWarning(-3, { min: 1 }), "The value must be at least 1.");
  assert.equal(boundsNote(12, 5, { min: 0, max: 5 }), "The value must be from 0 to 5; 5 was kept.");
});

test("Βαθμολογία: a decimal shows with a comma in Greek, and the «κρατήθηκε» line outlives leaving the field", async () => {
  assert.equal(shownNumber(4.7), "4,7");
  assert.equal(boundsNote(7, 5, { min: 0, max: 5 }), "Η τιμή πρέπει να είναι από 0 έως 5· κρατήθηκε το 5.");
  // «12» typed into the 0–5 rating waits (named range), leaving keeps 5, and the line stays with that value after the field is left.
  const rating = { min: 0, max: 5, step: 0.1, decimal: true, value: 4, emptiable: true, commitOnLeave: false };
  const typed = changeNumberBox(rating, "12", false);
  assert.equal(typed.store, null);
  assert.equal(shownNumberNote(typed.state, 4), "Η τιμή πρέπει να είναι από 0 έως 5.");
  const left = settleNumberBox(rating, "12", false);
  assert.equal(left.store, 5);
  assert.equal(shownNumberNote(left.state, 5), "Η τιμή πρέπει να είναι από 0 έως 5· κρατήθηκε το 5.");
  assert.equal(shownNumberNote(left.state, 3), null, "the line goes when the value moves (an undo)");
  await setUiLanguage("en");
  assert.equal(shownNumber(4.7), "4.7");
  const source = sourceText("src/app/admin/field-kit.tsx");
  assert.match(source, /const stored = decimal \? shownNumber\(value\) : String\(value\);/);
});

test("Γλώσσες: ΕΛ and EN are ticked, any other language is typed by name and stays after them", () => {
  const stored = ["en", "Γερμανικά"];
  assert.equal(hasLanguage(stored, "el"), false);
  assert.equal(hasLanguage([" en "], "en"), true, "a stored « en » counts, as the site trims it");
  assert.deepEqual(otherLanguages(stored), ["Γερμανικά"]);
  assert.deepEqual(withNamedLanguage(stored, "el", true), ["el", "en", "Γερμανικά"]);
  assert.deepEqual(withNamedLanguage(stored, "en", false), ["Γερμανικά"]);
  assert.deepEqual(withOtherLanguages(stored, ["Γερμανικά", ""]), ["en", "Γερμανικά", ""], "a just-added row stays to be typed in");
  const source = sourceText("src/app/admin/practice-forms.tsx");
  assert.match(source, /<LanguagesField value=\{value\.languages\}/);
});

test("Εναλλακτική γραμματοσειρά is a list of safe stacks plus «Άλλη…»; ΑΦΜ and ΓΕΜΗ open the number pad", () => {
  assert.deepEqual(FALLBACK_STACKS.map((stack) => stack.value), ["sans-serif", "serif", "system-ui, sans-serif"]);
  assert.equal(isFallbackStack(" serif "), true);
  assert.equal(isFallbackStack("Georgia, serif"), false, "shown as «Άλλη…» with its text");
  assert.match(sourceText("src/app/admin/style-editor.tsx"), /<option value=\{OTHER_FALLBACK\}>\{ui\("Άλλη…"\)\}<\/option>/);
  const forms = sourceText("src/app/admin/content-forms.tsx") + sourceText("src/app/admin/content-forms-parts.tsx");
  assert.match(forms, /path="identity\.legal\.vatNumber"\r?\n\s+inputMode="numeric"/);
  assert.match(forms, /path="identity\.legal\.gemi"\r?\n\s+inputMode="numeric"/);
});

test("touch: collapsible headers are 44 px tall (24 px elsewhere); every ΕΛ/EN pill shares one min-width", () => {
  assert.match(ADMIN_STYLES, /\.admin-details summary \{[^}]*min-height: 24px/);
  const coarse = ADMIN_STYLES.slice(ADMIN_STYLES.indexOf("@media (pointer: coarse)"));
  assert.match(coarse, /\.editor-details > summary \{ min-height: 44px; \}/);
  assert.match(coarse, /\.admin-details summary \{ min-height: 44px;/);
  assert.match(ADMIN_STYLES, new RegExp(`\\.locale-tab \\{[^}]*min-width: ${LANGUAGE_PILL_MIN_WIDTH.replace(".", "\\.")};`));
  assert.match(sourceText("src/app/admin/ui-language-switch.tsx"), /\.ui-language-button \{[^}]*min-width: \$\{LANGUAGE_PILL_MIN_WIDTH\};/);
});

test("Πολυμέσα: a saved crop is confirmed and its card shown; X/Y/Πλάτος/Ύψος lay out 2+2 or 4 in a row", () => {
  const panel = sourceText("src/app/admin/media-library.tsx");
  assert.match(panel, /showSavedCopy\(path, writtenSentence\("crop", \[path\]\)\);/);
  assert.match(panel, /card\.scrollIntoView\(\{ block: "nearest" \}\);/);
  assert.match(panel, /<figure className="media-card" data-media-path=\{path\}>/);
  assert.match(ADMIN_STYLES, /\.media-editor-fields \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(ADMIN_STYLES, /@container \(min-width: 30rem\) \{ \.media-editor-fields \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \} \}/);
});