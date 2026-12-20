import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EnglishEnabledContext, LocaleProvider } from "@/app/admin/locale-context";
import { LocalizedField, LocalizedListField, MediaPicker, NullableNumberField, NullableTextField, NumberField, OptionalNumberField, TextField, ToggleRow, missingLocales, nextFieldLocale, shownListLocale } from "@/app/admin/field-kit";
import { GreekDateLine, greekDateText } from "@/app/admin/greek-date-line";
import { MotionEditor } from "@/app/admin/motion-editor";
import { OPTIONAL_WORD, OptionalMark } from "@/app/admin/required-mark";
import { unitWithRange } from "@/app/admin/number-slider-field";
import { RichTextInput } from "@/app/admin/rich-text-field";
import { editorLabels } from "@/lib/editor-labels.el";
import type { Content } from "@/lib/schema";

/**
 * Batch shell-c of RS-AUDIT-COMPONENTS (EDITOR-PANELS-16): the field widgets carry no unused per-device prop. This file sits in `src/lib/` because that is
 * where the `npm test` globs run it.
 */

test("EDITOR-PANELS-16: no field widget takes the unused perDevice prop any more", () => {
  const fieldKit = readFileSync(resolve(process.cwd(), "src/app/admin/field-kit.tsx"), "utf8");
  assert.doesNotMatch(fieldKit, /perDevice|CurrentDeviceBadge/);
  const badge = readFileSync(resolve(process.cwd(), "src/app/admin/ui-kit/device-badge.tsx"), "utf8");
  assert.doesNotMatch(badge, /CurrentDeviceBadge/);
});

/**
 * UXF-35: the field kit's keyboard, language and number behaviour. The components are drawn with the server renderer (the real
 * producer) and the markup is read the way a browser's tab order and a screen reader read it.
 */
process.env.TZ = "Europe/Athens";

const LOCALE_GROUP = /<div class="locale-tabs"[^>]*role="toolbar"[^>]*>(.*?)<\/div>/g;

function draw(element: ReactElement): string {
  return renderToStaticMarkup(createElement(LocaleProvider, null, element));
}

function localeGroups(html: string): string[] {
  return [...html.matchAll(LOCALE_GROUP)].map((match) => match[1]);
}

function tabIndexes(group: string): string[] {
  return [...group.matchAll(/<button[^>]*tabindex="(-?\d+)"/g)].map((match) => match[1]);
}

const GREEK_AND_ENGLISH = { el: "Καλημέρα", en: "Good morning" };
const NAME_PATH = "practice.name.el";
const NO_CHANGE = () => undefined;

test("UXF-35: a bilingual box costs one Tab stop: the ΕΛ/EN group has one tabbable button, the other is reached with the arrow keys", () => {
  const html = draw(createElement(LocalizedField, { path: NAME_PATH, value: GREEK_AND_ENGLISH, onChange: NO_CHANGE }));
  const groups = localeGroups(html);
  assert.equal(groups.length, 1);
  assert.deepEqual(tabIndexes(groups[0]).sort(), ["-1", "0"]);
  assert.match(groups[0], /<button[^>]*aria-pressed="true"[^>]*tabindex="0"|<button[^>]*tabindex="0"[^>]*aria-pressed="true"/);
});

test("RS-UI-E09-b: a field draws label, control, help line, then the problem line; aria-describedby lists the help first", () => {
  const html = draw(createElement(TextField, { path: "contact.phone", value: "12", type: "tel", onChange: NO_CHANGE }));
  const at = (needle: string) => html.indexOf(needle);
  assert.ok(at("<label") < at("<input") && at("<input") < at('class="field-desc"') && at('class="field-desc"') < at(' role="status"'), "label, input, help, problem");
  const descId = /<p id="([^"]+-desc)" class="field-desc"/.exec(html)?.[1];
  assert.ok(descId, "the field has a help line");
  assert.match(html, new RegExp(`aria-describedby="${descId} [^"]*-problem"`), "the help id comes first");
});

test("RS-UI-E09-b: a problem line starts with an aria-hidden icon: a circle when it blocks the save, a triangle for a warning; none without a problem", () => {
  const blocking = draw(createElement(TextField, { path: "contact.phone", value: "12", type: "tel", onChange: NO_CHANGE, problem: { text: "Σφάλμα.", blocksSave: true } }));
  assert.match(blocking, /<p id="[^"]*-problem" role="status" class="save-status save-status-error"><svg[^>]*lucide-circle-alert[^>]*aria-hidden="true"[^>]*>.*?<\/svg><span>Σφάλμα\.<\/span><\/p>/);
  const warning = draw(createElement(TextField, { path: "contact.phone", value: "12", type: "tel", onChange: NO_CHANGE, problem: { text: "Προσοχή.", blocksSave: false } }));
  assert.match(warning, /<p id="[^"]*-problem" role="status" class="save-status save-status-warn"><svg[^>]*lucide-triangle-alert[^>]*aria-hidden="true"[^>]*>.*?<\/svg><span>Προσοχή\.<\/span><\/p>/);
  const none = draw(createElement(TextField, { path: "contact.phone", value: "2310123456", type: "tel", onChange: NO_CHANGE, problem: null }));
  assert.match(none, /<p id="[^"]*-problem" role="status" class="visually-hidden"><\/p>/);
});

test("RS-UI-E09-b: an optional text box says «προαιρετικό» in its label, a required one the «*»; numbers, toggles and choices say neither; so does a bilingual field", () => {
  const label = (html: string) => /<label[^>]*>.*?<\/label>/.exec(html)?.[0] ?? "";
  const optional = label(draw(createElement(TextField, { path: "contact.phone", value: "", type: "tel", onChange: NO_CHANGE })));
  assert.ok(optional.includes("optional-mark") && !optional.includes("required-mark"), optional);
  const nullable = label(draw(createElement(NullableTextField, { path: "practice.services.reviewedAt", type: "date", value: null, onChange: NO_CHANGE })));
  assert.ok(nullable.includes("optional-mark"), nullable);
  const required = label(draw(createElement(TextField, { path: "practice.services.slug", value: "a", onChange: NO_CHANGE })));
  assert.ok(required.includes("required-mark") && !required.includes("optional-mark"), required);
  const readOnly = label(draw(createElement(TextField, { path: "contact.phone", value: "x", readOnly: true, onChange: NO_CHANGE })));
  assert.ok(!readOnly.includes("optional-mark"), "a read-only value is not an optional field");
  const number = draw(createElement(NumberField, { path: "pages.nav.order", value: 3, min: 0, max: 999, step: 1, onChange: NO_CHANGE }));
  const nullableNumber = draw(createElement(NullableNumberField, { path: "practice.services.duration", min: 1, value: 5, onChange: NO_CHANGE }));
  assert.ok(!label(number).includes("optional-mark") && !label(nullableNumber).includes("optional-mark"), "numbers always hold a value");
  const toggle = draw(createElement(ToggleRow, { id: "t", checked: true, onChange: NO_CHANGE, label: "Κάτι" }));
  assert.ok(!toggle.includes("optional-mark"));
  const localized = label(draw(createElement(LocalizedField, { path: "practice.services.group.el", value: GREEK_AND_ENGLISH, onChange: NO_CHANGE })));
  assert.ok(localized.includes("optional-mark"), localized);
});

test("RS-UI-E09-c: a read-only text box is a readonly input (never disabled) with a copy button beside it; an editable one has none", () => {
  const readOnly = draw(createElement(TextField, { path: "contact.phone", value: "2310123456", readOnly: true, onChange: NO_CHANGE }));
  assert.match(readOnly, /<div class="kit-copy-row"><input [^>]*readOnly=""[^>]*\/><button type="button" class="kit-icon-button kit-copy-button" aria-label="Αντιγραφή: Τηλέφωνο"/);
  assert.doesNotMatch(readOnly, /<input[^>]* disabled/);
  const editable = draw(createElement(TextField, { path: "contact.phone", value: "2310123456", onChange: NO_CHANGE }));
  assert.ok(!editable.includes("kit-copy"));
  const multiline = draw(createElement(TextField, { path: "contact.phone", value: "x", multiline: true, readOnly: true, onChange: NO_CHANGE }));
  assert.ok(!multiline.includes("kit-copy"), "only a single-line box carries the button");
});

test("RS-UI-E09-a: OptionalMark is the required-mark stylesheet and a muted «προαιρετικό» a screen reader reads", () => {
  assert.equal(OPTIONAL_WORD, "προαιρετικό");
  const html = renderToStaticMarkup(createElement(OptionalMark));
  assert.match(html, /^<style[^>]*>[^]*<\/style><span class="optional-mark"> προαιρετικό<\/span>$/);
  assert.ok(!html.includes("aria-hidden"), "the word is read, unlike the «*»");
  assert.match(html, /\.optional-mark \{ color: [^;]+; font-weight: 400; font-size: 0\.85em; \}/);
});

test("RS-UI-E07-d: a field's ΕΛ/EN toolbar keeps its role and name and holds exactly its two buttons in one kit-track", () => {
  const html = draw(createElement(LocalizedField, { path: NAME_PATH, value: GREEK_AND_ENGLISH, onChange: NO_CHANGE }));
  assert.match(html, /<div class="locale-tabs"[^>]*role="toolbar"[^>]*aria-label="Γλώσσα πεδίου"|<div class="locale-tabs"[^>]*aria-label="Γλώσσα πεδίου"[^>]*role="toolbar"/);
  const [group] = localeGroups(html).map((markup) => markup.replace(/<style[^>]*>[^]*?<\/style>/g, ""));
  assert.match(group, /^<span class="kit-track">(<button[^>]*>.*?<\/button>){2}<\/span>$/);
});

test("UXF-35: the ΕΛ/EN group comes after the box, so Tab goes label, box, one language stop", () => {
  const html = draw(createElement(LocalizedField, { path: NAME_PATH, value: GREEK_AND_ENGLISH, onChange: NO_CHANGE }));
  assert.ok(html.indexOf("<input") < html.indexOf('class="locale-tabs"'), "the box is drawn before the language group");
});

test("UXF-35: the arrow keys move between ΕΛ and EN, Home and End jump, other keys do nothing", () => {
  assert.equal(nextFieldLocale("el", "ArrowRight"), "en");
  assert.equal(nextFieldLocale("en", "ArrowRight"), "el");
  assert.equal(nextFieldLocale("en", "ArrowLeft"), "el");
  assert.equal(nextFieldLocale("el", "ArrowLeft"), "en");
  assert.equal(nextFieldLocale("en", "Home"), "el");
  assert.equal(nextFieldLocale("el", "End"), "en");
  assert.equal(nextFieldLocale("el", "a"), null);
  assert.equal(nextFieldLocale("el", "Tab"), null);
});

test("UXF-35: the text box, the text area and the rich text box carry the language they show in `lang`", () => {
  const input = draw(createElement(LocalizedField, { path: NAME_PATH, value: GREEK_AND_ENGLISH, onChange: NO_CHANGE }));
  assert.match(input, /<input[^>]*lang="el"/);
  const area = draw(createElement(LocalizedField, { path: NAME_PATH, value: GREEK_AND_ENGLISH, multiline: true, onChange: NO_CHANGE }));
  assert.match(area, /<textarea[^>]*lang="el"/);
  const rich = draw(createElement(LocalizedField, { path: NAME_PATH, value: GREEK_AND_ENGLISH, rich: true, onChange: NO_CHANGE }));
  assert.match(rich, /role="textbox"[^>]*lang="el"|lang="el"[^>]*role="textbox"/);
  const english = renderToStaticMarkup(createElement(RichTextInput, { id: "x", value: "", lang: "en", onChange: NO_CHANGE }));
  assert.match(english, /role="textbox"[^>]*lang="en"|lang="en"[^>]*role="textbox"/);
});

test("UXF-35: an empty half says «Λείπει το EN» in words next to the pair, and a full pair says nothing", () => {
  const missing = draw(createElement(LocalizedField, { path: NAME_PATH, value: { el: "Καλημέρα", en: "" }, onChange: NO_CHANGE }));
  assert.match(missing, /Λείπει το EN/);
  assert.doesNotMatch(missing, /Λείπει το ΕΛ/);
  const full = draw(createElement(LocalizedField, { path: NAME_PATH, value: GREEK_AND_ENGLISH, onChange: NO_CHANGE }));
  assert.doesNotMatch(full, /Λείπει το/);
  const greekMissing = draw(createElement(LocalizedField, { path: NAME_PATH, value: { el: "", en: "Good morning" }, onChange: NO_CHANGE }));
  assert.match(greekMissing, /Λείπει το ΕΛ/);
  assert.doesNotMatch(greekMissing, /Λείπει το EN/);
});

test("UXF-35 M3: an optional box left empty in both languages draws no «Λείπει» words, only the dot and the «κενό» of the button names", () => {
  const html = draw(createElement(LocalizedField, { path: NAME_PATH, value: { el: "", en: "" }, onChange: NO_CHANGE }));
  assert.doesNotMatch(html, /Λείπει το/);
  assert.equal([...html.matchAll(/class="locale-dot"/g)].length, 2, "the dots stay");
  assert.match(html, /κενό/);
  assert.deepEqual(missingLocales({ el: "", en: "" }, true), { el: false, en: false });
});

test("UXF-35 M3: a Greek-only site (English off) never says «Λείπει το EN», though it still says «Λείπει το ΕΛ»", () => {
  const off = (value: { el: string; en: string }) =>
    draw(createElement(EnglishEnabledContext, { value: false }, createElement(LocalizedField, { path: NAME_PATH, value, onChange: NO_CHANGE })));
  assert.doesNotMatch(off({ el: "Καλημέρα", en: "" }), /Λείπει το EN/);
  assert.match(off({ el: "", en: "Good morning" }), /Λείπει το ΕΛ/);
  const on = draw(createElement(EnglishEnabledContext, { value: true }, createElement(LocalizedField, { path: NAME_PATH, value: { el: "Καλημέρα", en: "" }, onChange: NO_CHANGE })));
  assert.match(on, /Λείπει το EN/);
  assert.deepEqual(missingLocales({ el: "Καλημέρα", en: "" }, false), { el: false, en: false });
});

test("UXF-35 L1: the ΕΛ/EN pair is a toolbar with a name, so a screen reader hands the arrow keys to it", () => {
  const html = draw(createElement(LocalizedField, { path: NAME_PATH, value: GREEK_AND_ENGLISH, onChange: NO_CHANGE }));
  assert.match(html, /<div class="locale-tabs"[^>]*role="toolbar"[^>]*aria-label="Γλώσσα πεδίου"|<div class="locale-tabs"[^>]*aria-label="Γλώσσα πεδίου"[^>]*role="toolbar"/);
  assert.doesNotMatch(html, /class="locale-tabs"[^>]*role="group"/);
  assert.match(html, /aria-pressed="true"/);
});

test("UXF-35: a list of bilingual rows has one ΕΛ/EN group for the whole list, and every row's box carries lang", () => {
  const rows = [GREEK_AND_ENGLISH, { el: "Καλησπέρα", en: "" }, { el: "Καληνύχτα", en: "Good night" }];
  const html = draw(createElement(LocalizedListField, { path: "practice.expertise.el", value: rows, onChange: NO_CHANGE }));
  const groups = localeGroups(html);
  assert.equal(groups.length, 1, "one pair for three rows");
  assert.deepEqual(tabIndexes(groups[0]).sort(), ["-1", "0"]);
  assert.equal([...html.matchAll(/<input[^>]*lang="el"/g)].length, 3);
  assert.match(html, /Λείπει το EN/);
});

test("UXF-35: a date box has lang el (Firefox and Safari draw it in Greek)", () => {
  const html = draw(createElement(NullableTextField, { path: "practice.services.reviewedAt", type: "date", value: "2026-03-14", onChange: NO_CHANGE }));
  assert.match(html, /<input[^>]*type="date"[^>]*lang="el"|<input[^>]*lang="el"[^>]*type="date"/);
  const required = draw(createElement(TextField, { path: "rating.asOf", type: "date", value: "2026-03-14", onChange: NO_CHANGE }));
  assert.match(required, /<input[^>]*type="date"[^>]*lang="el"|<input[^>]*lang="el"[^>]*type="date"/);
});

test("UXF-35 M2: the chosen day is written in Greek under every date box (Chromium ignores lang), and the box points at the line", () => {
  const html = draw(createElement(NullableTextField, { path: "practice.services.reviewedAt", type: "date", value: "2026-03-14", onChange: NO_CHANGE }));
  assert.match(html, /<p id="[^"]+-date" class="field-desc" data-greek-date="">14 Μαρτίου 2026<\/p>/);
  const lineId = /<p id="([^"]+-date)"/.exec(html)?.[1] ?? "";
  assert.ok(new RegExp(`<input[^>]*aria-describedby="[^"]*${lineId}`).test(html), "aria-describedby names the line");
  const required = draw(createElement(TextField, { path: "rating.asOf", type: "date", value: "2026-03-14", onChange: NO_CHANGE }));
  assert.match(required, /14 Μαρτίου 2026/);
  const empty = draw(createElement(NullableTextField, { path: "practice.services.reviewedAt", type: "date", value: null, onChange: NO_CHANGE }));
  assert.doesNotMatch(empty, /data-greek-date/, "an empty box writes no day");
  const text = draw(createElement(NullableTextField, { path: "practice.name.el", value: "2026-03-14", onChange: NO_CHANGE }));
  assert.doesNotMatch(text, /data-greek-date/, "only a date box has the line");
});

test("UXF-35 M2: the Greek day is the same in every time zone (the day is parsed by hand and formatted in UTC), and an impossible day writes nothing", () => {
  assert.equal(greekDateText("2026-03-14"), "14 Μαρτίου 2026");
  assert.equal(greekDateText("2026-12-31"), "31 Δεκεμβρίου 2026");
  assert.equal(greekDateText("2026-02-30"), null);
  assert.equal(greekDateText(""), null);
  assert.equal(greekDateText(null), null);
  assert.equal(renderToStaticMarkup(createElement(GreekDateLine, { id: "x", text: null })), "");
  assert.match(renderToStaticMarkup(createElement(GreekDateLine, { id: "x", text: "1 Ιανουαρίου 2027", className: "cp-clients-hint" })), /<p id="x" class="cp-clients-hint"/);
});

test("UXF-35 M2: the control-plane date boxes (domain expiry, client task due date) write the Greek day under the box too", () => {
  const cp = "src/app/(control-plane)/restoria/components";
  const domains = readFileSync(resolve(process.cwd(), `${cp}/domains-section.tsx`), "utf8");
  assert.match(domains, /<input id=\{dateId\} type="date" lang="el"[^\n]*aria-describedby=\{expiresText !== null/);
  assert.match(domains, /<GreekDateLine id=\{`\$\{dateId\}-date`\} text=\{expiresText\} \/>/);
  const tasks = readFileSync(resolve(process.cwd(), `${cp}/client-tasks.tsx`), "utf8");
  assert.match(tasks, /type="date"\s+lang="el"/);
  assert.match(tasks, /<GreekDateLine id=\{`\$\{id\}-dueDate-date`\} text=\{dueText\}/);
});

test("UXF-35: the extra entrance time is the same number box and slider as every other number, in steps of 50, and no 21-item list", () => {
  const html = draw(createElement(MotionEditor, { value: {} as Content["theme"], onChange: NO_CHANGE }));
  assert.doesNotMatch(html, /<select/);
  assert.match(html, /<input[^>]*type="range"[^>]*max="1000"[^>]*step="50"|<input[^>]*type="range"[^>]*step="50"[^>]*max="1000"/);
  assert.match(html, /<input[^>]*type="number"[^>]*step="50"/);
});

test("UXF-35 L2: the extra entrance time says its range and its step beside the unit, and 3 or 375 is not called out of range", () => {
  assert.equal(unitWithRange("ms", { min: 0, max: 1000 }, 50), "ms, από 0 έως 1000, ανά 50");
  assert.equal(unitWithRange("%", { min: 20, max: 300 }, 1), "%, από 20 έως 300");
  const html = draw(createElement(MotionEditor, { value: {} as Content["theme"], onChange: NO_CHANGE }));
  assert.match(html, /ms, από 0 έως 1000, ανά 50/);
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/number-slider-field.tsx"), "utf8");
  assert.doesNotMatch(source, /εκτός ορίων/);
});

test("UXF-35 M1: every number box types through the one hook", () => {
  const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
  const fieldKit = read("src/app/admin/field-kit.tsx");
  assert.equal(fieldKit.match(/useNumberDraft\(\{/g)?.length, 3, "NumberField, NullableNumberField and OptionalNumberField");
  for (const file of [
    "src/app/admin/draft-number-input.tsx",
    "src/app/admin/number-slider-field.tsx",
    "src/app/admin/animation-panel.tsx",
    "src/app/admin/animation-curve-editor.tsx",
    "src/app/admin/animations-behaviors.tsx",
  ]) {
    assert.match(read(file), /useNumberDraft\(\{/, file);
  }
  assert.doesNotMatch(read("src/app/admin/animations-behaviors.tsx"), /valueAsNumber \|\| 0/, "an emptied spacer height no longer writes 0");
  assert.doesNotMatch(read("src/app/admin/animation-panel.tsx"), /clamp\(value\)/, "the repeat box no longer clamps every keystroke");
  assert.doesNotMatch(read("src/app/admin/animation-curve-editor.tsx"), /function typed\(/);
  assert.doesNotMatch(fieldKit, /boundedNumber\(typed/, "NumberField no longer clamps every keystroke");
});

test("UXF-35 M1: the number boxes still draw (a required number, a number that may be absent, a whole number or none)", () => {
  const required = draw(createElement(NumberField, { path: "pages.nav.order", value: 3, min: 0, max: 999, step: 1, onChange: NO_CHANGE }));
  assert.match(required, /<input[^>]*type="number"[^>]*value="3"/);
  const optional = draw(createElement(OptionalNumberField, { path: "spec.backgroundVeil", value: undefined, resolve: (stored: number | undefined) => stored ?? 70, min: 50, max: 95, onChange: NO_CHANGE }));
  assert.match(optional, /value="70"/);
  const nullable = draw(createElement(NullableNumberField, { path: "practice.services.duration", min: 1, value: 0, onChange: NO_CHANGE }));
  assert.match(nullable, /value="0"/);
  assert.match(nullable, /Η τιμή πρέπει να είναι τουλάχιστον 1/, "an advisory range is still said");
});

test("UXF-35 L3: the page-level language switch does not remount the list: the list's own choice only holds while the page language is the one it was made against", () => {
  assert.equal(shownListLocale(null, "el"), "el");
  assert.equal(shownListLocale({ locale: "en", base: "el" }, "el"), "en");
  assert.equal(shownListLocale({ locale: "el", base: "el" }, "en"), "en", "the page language moved on: the old choice is dropped");
  const fieldKit = readFileSync(resolve(process.cwd(), "src/app/admin/field-kit.tsx"), "utf8");
  assert.doesNotMatch(fieldKit, /<LocalizedListBody key=/, "no key: the row keys, the focus and the «Αναίρεση» notice survive the switch");
  assert.match(fieldKit, /<LocalizedListBody \{\.\.\.props\} pageLocale=\{pageLocale\} \/>/);
});

test("UXF-35 L4: in a list, the row that lacks the English says so itself: three rows, one with no English, give one row line", () => {
  const rows = [GREEK_AND_ENGLISH, { el: "Καλησπέρα", en: "" }, { el: "Καληνύχτα", en: "Good night" }];
  const html = draw(createElement(EnglishEnabledContext, { value: true }, createElement(LocalizedListField, { path: "practice.expertise.el", value: rows, onChange: NO_CHANGE })));
  const rowChunks = html.split('class="list-row"').slice(1);
  assert.equal(rowChunks.length, 3);
  assert.deepEqual(
    rowChunks.map((chunk) => chunk.includes("locale-missing")),
    [false, true, false],
  );
  const englishOff = draw(createElement(EnglishEnabledContext, { value: false }, createElement(LocalizedListField, { path: "practice.expertise.el", value: rows, onChange: NO_CHANGE })));
  assert.doesNotMatch(englishOff, /Λείπει το EN/);
});

// UXF2-B7-B (B7-04): these fields describe the doctor, not the Owner: the browser must not offer the Owner's own saved address or phone.
test("UXF2-B7-B B7-04: a contact field asks the browser not to autofill; a field of another area is left as it was", () => {
  const phone = draw(createElement(TextField, { path: "contact.phone", value: "", type: "tel", onChange: NO_CHANGE }));
  assert.match(phone, /<input[^>]*autocomplete="off"/i);
  const email = draw(createElement(NullableTextField, { path: "contact.email", value: null, type: "email", onChange: NO_CHANGE }));
  assert.match(email, /<input[^>]*autocomplete="off"/i);
  const name = draw(createElement(TextField, { path: "practice.name.el", value: "", onChange: NO_CHANGE }));
  assert.doesNotMatch(name, /autocomplete/i);
  // Review F4: the bilingual address parts too; the street is what a browser fills first.
  const street = draw(createElement(LocalizedField, { path: "contact.address.street", value: { el: "", en: "" }, onChange: NO_CHANGE }));
  assert.match(street, /<input[^>]*autocomplete="off"/i);
});

// UXF2-B7-B (B7-08): a screen reader says a live region's change, not a region that arrives already filled.
test("UXF2-B7-B B7-08: a field with no problem still carries its empty role=status line, which the control does not point at", () => {
  const html = draw(createElement(TextField, { path: "contact.phone", value: "2310123456", type: "tel", onChange: NO_CHANGE }));
  const line = html.match(/<p id="([^"]*-problem)" role="status"[^>]*><\/p>/);
  assert.ok(line, "an empty status line with the problem id");
  assert.match(line[0], /class="visually-hidden"/, "no margin or box while empty");
  assert.doesNotMatch(html, new RegExp(`aria-describedby="[^"]*${line[1]}`), "nothing to read while empty");
});

test("UXF2-B7-B B7-08: a problem fills that same line, which the control then points at", () => {
  const html = draw(createElement(TextField, { path: "contact.phone", value: "12", type: "tel", onChange: NO_CHANGE }));
  const line = html.match(/<p id="([^"]*-problem)" role="status" class="save-status save-status-(?:error|warn)"><svg[^>]*aria-hidden="true"[^>]*>.*?<\/svg><span>([^<]+)<\/span><\/p>/);
  assert.ok(line, "the line carries the icon and the problem text");
  assert.match(html, new RegExp(`aria-describedby="[^"]*${line[1]}`));
});

// UXF2-B7-B (B7-10): the spoken name of a tile is the visible one, not the storage path.
test("UXF2-B7-B B7-10: a picker tile is named «Εικόνα: placeholder-1.svg», with no storage path in its name or title", () => {
  const items = [{ path: "content/media/placeholder-1.svg", thumbUrl: "/t.svg" }];
  const html = draw(createElement(MediaPicker, { id: "picker", items, isPicked: () => true, onTile: NO_CHANGE, onClose: NO_CHANGE }));
  const tile = html.match(/<button[^>]*class="media-pick"[^>]*>/)?.[0] ?? "";
  assert.match(tile, /aria-label="Εικόνα: placeholder-1\.svg"/);
  assert.match(tile, /title="Εικόνα: placeholder-1\.svg"/);
  assert.doesNotMatch(tile, /content\/media/);
  assert.match(tile, /aria-pressed="true"/);
  // Review F7: the picker's search box, like the library's, is named by what it searches, and its placeholder is that name.
  const search = html.match(/<input[^>]*placeholder="([^"]*)"[^>]*>/);
  assert.ok(search, "the picker's search box");
  assert.equal(search[1], "Αναζήτηση με όνομα αρχείου…");
  assert.match(search[0], /aria-label="Αναζήτηση με όνομα αρχείου…"/);
});

/** The fields whose description may open with «Προαιρετικό»: a choice or a list draws no «προαιρετικό» mark beside its label. */
const UNMARKED_OPTIONAL_DESCRIPTIONS = ["practice.medicalSpecialty", "practice.services.faq", "practice.services.related", "practice.services.sections", "site.header.groups.page"];

test("RS-UI-E09-b: a field that shows the «προαιρετικό» mark has no description that starts by saying it again", () => {
  const repeats = Object.entries(editorLabels).filter(([, meta]) => /^Προαιρετικ(ό|ός)(?![α-ω])/.test(meta.description));
  assert.deepEqual(repeats.map(([path]) => path).sort(), UNMARKED_OPTIONAL_DESCRIPTIONS);
});
