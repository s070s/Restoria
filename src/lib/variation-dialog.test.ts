import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import VariationDialog, { OrderReplacedHint, outcomeText } from "@/app/admin/variation-dialog";
import { rollSection } from "@/app/admin/tab-pages";
import { SectionLookEditor } from "@/app/admin/section-look-editor";
import { KitGroupList, TokenRow } from "@/app/admin/style-editor";
import { EDITOR_GLOSSARY } from "@/lib/editor-glossary";
import { THEME_KITS } from "@/lib/theme-kits";
import { withSectionBackground } from "@/lib/section-look";
import { specFor } from "@/lib/field-specs";
import { parseContent } from "@/lib/schema";
import { editorTypeLabel } from "@/lib/section-ops";
import { sectionVariationAnnouncement } from "@/lib/variation";
import { editorShellSource } from "./test-fixtures/editor-shell-source";

/*
 * The site variation's entry points (plan 34, DESIGN §10 "Operator addition 2026-09-30 (3)"): the dialog's Greek
 * choices and buttons, the Επεξεργασία menu item that opens it, and the section dice and Στυλ button wiring.
 */

const html = renderToStaticMarkup(createElement(VariationDialog, { content: parseContent(doctorExample), onApply() {}, onClose() {} }));

test("the dialog offers the three parts, the seed, «Άλλη παραλλαγή» and «Εφαρμογή»", () => {
  assert.match(html, /Τυχαία παραλλαγή ιστότοπου/);
  for (const label of ["Χρώματα και γραμματοσειρές", "Διατάξεις ενοτήτων", "Σειρά ενοτήτων", "Παραλλαγή εμφάνισης", "Άλλη παραλλαγή", "Εφαρμογή", "Κλείσιμο"]) {
    assert.ok(html.includes(label), label);
  }
  // Colours and layouts on, the order off (DEFAULT_SITE_CHOICES).
  assert.equal(html.match(/type="checkbox" checked=""/g)?.length, 2);
  assert.match(html, /value="\d{1,4}"/);
});

test("the dialog speaks its hint and its error, and leaves the preview visible", () => {
  // The nothing-chosen hint's live region is there from the start (empty while something is chosen).
  assert.match(html, /<p class="admin-dialog-hint" role="status"><\/p>/);
  // The applied variation is said inside the modal: the shell's live region is inert while it is open.
  assert.match(html, /<p class="admin-dialog-hint" role="status">Δεν έχει εφαρμοστεί ακόμη καμία παραλλαγή\.<\/p>/);
  // A rejected number is said at once, like the editor's other dialog errors (PromptDialog).
  assert.match(readFileSync("src/app/admin/variation-dialog.tsx", "utf8"), /className="admin-dialog-error" role="alert"/);
  // Docked in a corner over the sidebar, with no dimming backdrop: each «Άλλη παραλλαγή» is judged on the preview.
  assert.match(html, /<dialog class="admin-dialog variation-dialog"/);
  assert.match(html, /\.admin-dialog\.variation-dialog::backdrop \{ background: transparent; \}/);
});

test("«Περισσότερα» opens the dialog, which commits each variation as one undo step", () => {
  const shell = editorShellSource();
  // The menu is built from plain facts (`editor-menus.ts`); `openDialog` is the frame's `setDialog`.
  assert.match(shell, /label: "Τυχαία παραλλαγή ιστότοπου…", onSelect: \(\) => openDialog\(\{ kind: "variation" \}\)/);
  assert.match(shell, /openDialog: setDialog,/);
  assert.match(shell, /<VariationDialog content=\{content\} onApply=\{commit\}/);
});

test("a section's dice roll is one committed change with its notice sentence, so it has its own undo step and «Αναίρεση» (EDITOR-PANELS-13)", () => {
  const home = parseContent(doctorExample).pages.find((page) => page.slug === "home")!;
  const section = home.sections.find((entry) => "type" in entry && specFor(entry.type)?.variant)!;
  assert.ok("type" in section);
  const roll = rollSection(section.type, section.props, true, Math.random);
  assert.ok(roll, "a section with variants rolls a new look");
  assert.notEqual(roll.props, section.props);
  assert.equal(roll.text, sectionVariationAnnouncement(editorTypeLabel(section.type)));
  assert.equal(rollSection("no-such-section", {}, false, Math.random), null, "a type that cannot vary offers nothing to commit");
  // The dice commits (`commit`, which sets the step and offers «Αναίρεση»), it does not write through `setContent`.
  const pages = readFileSync("src/app/admin/tab-pages.tsx", "utf8");
  const dice = pages.slice(pages.indexOf("function SectionDice("), pages.indexOf("const PAGES_TAB_STYLES"));
  assert.match(dice, /onCommitProps\(roll\.props, roll\.text\)/);
  assert.doesNotMatch(dice, /onProps|announce\(/);
});

test("the section settings carry the dice and the Στυλ tab the built-in kits and «Τυχαίο στυλ»", () => {
  const pages = readFileSync("src/app/admin/tab-pages.tsx", "utf8");
  assert.match(pages, /<SectionDice type=\{section\.type\} props=\{section\.props\} first=\{first\} onCommitProps=\{onCommitProps\} \/>/);
  assert.match(pages, /rollSection\(type, props, first, Math\.random\)/);
  assert.match(pages, /randomizeSection\(props, spec, random, \{ first, change: true \}\)/);
  assert.match(pages, /\{ui\("Τυχαία εμφάνιση ενότητας"\)\}\s*<\/button>/);
  const style = readFileSync("src/app/admin/style-editor.tsx", "utf8");
  assert.match(style, /\{ui\("Τυχαίο στυλ"\)\}\s*<\/button>/);
  // The seventy-nine kits are shown as preview cards (UXF-06), one group per colour family; the list they replaced is gone.
  assert.match(style, /kitsByGroup\(THEME_KITS\)\.map\(\(\{ group, kits: groupKits \}, index\) => \(\s*<details key=\{group\.id\} open=\{index === 0\}>/);
  assert.match(style, /groupKits\.map\(\(kit\) => \(\s*<LookCard key=\{kit\.id\}/);
  assert.doesNotMatch(style, /aria-label=\{ui\("Συνδυασμός στυλ"\)\}/);
  // The dice names its kit directly.
  assert.match(style, /const kit = pickThemeKit\(value, THEME_KITS, Math\.random\);/);
});

test("the same number again saves nothing and says so; «Άλλη παραλλαγή» draws a number with another look (THEME-15, THEME-08)", () => {
  assert.equal(outcomeText(null), "Δεν έχει εφαρμοστεί ακόμη καμία παραλλαγή.");
  assert.equal(outcomeText({ seed: 12, changed: true }), "Εφαρμοσμένη: «Παραλλαγή #12».");
  assert.equal(outcomeText({ seed: 12, changed: false }), "Καμία αλλαγή: η «Παραλλαγή #12» είναι ήδη εφαρμοσμένη.");
  const source = readFileSync("src/app/admin/variation-dialog.tsx", "utf8");
  assert.match(source, /const changed = !sameDocument\(next, content\);\s+if \(changed\) onApply\(/);
  assert.match(source, /rerollSeed\(base, content, choices, SEEDED_THEME_KITS, specFor\)/);
  assert.match(source, /randomizeSite\(base, seed, choices, SEEDED_THEME_KITS, specFor\)/);
});

test("UXF2-B4-J: the three random buttons are named for what they change, and the glossary knows each name", () => {
  const names = ["Τυχαία παραλλαγή ιστότοπου…", "Τυχαία εμφάνιση ενότητας", "Τυχαίο στυλ"];
  for (const name of names) {
    const entry = EDITOR_GLOSSARY.find((candidate) => candidate.name === name);
    assert.ok(entry, name);
    assert.ok(entry.english.length > 0);
  }
  assert.match(readFileSync("src/app/admin/variation-dialog.tsx", "utf8"), /title="Τυχαία παραλλαγή ιστότοπου"/);
});

test("UXF2-B4-J: a colour row shows its role name only; the CSS name is the badge's tooltip", () => {
  const row = renderToStaticMarkup(createElement(TokenRow, { name: "--gold", pair: { light: "#b8893a", dark: "#d4a757" }, onPair() {}, onRemove() {} }));
  assert.match(row, /title="--gold"/);
  const texts = [...row.matchAll(/>([^<>]+)</g)].map((match) => match[1].trim());
  assert.deepEqual(texts.filter((text) => text.startsWith("--")), []);
});

test("UXF2-B4-J: each ready-look group is a details «{group} ({n})» and only the first one starts open", () => {
  const markup = renderToStaticMarkup(createElement(KitGroupList, { value: parseContent(doctorExample).theme, onApply() {} }));
  const groups = [...markup.matchAll(/<details([^>]*)><summary[^>]*>([^<]*)<\/summary>/g)];
  assert.ok(groups.length > 1);
  assert.deepEqual(groups.map((group) => / open=""/.test(group[1])), groups.map((_group, index) => index === 0));
  assert.match(groups[0][2], /^.+ \(\d+\)$/);
  const counted = groups.reduce((sum, group) => sum + Number(/\((\d+)\)$/.exec(group[2])![1]), 0);
  assert.equal(counted, THEME_KITS.length);
});

test("UXF2-B4-J: the four exact sliders sit in one «Ρύθμιση με ακρίβεια» details, closed until one holds a stored value", () => {
  const theme = parseContent(doctorExample).theme;
  const draw = (value: typeof theme) => renderToStaticMarkup(createElement(SectionLookEditor, { value, onChange() {} }));
  const full = withSectionBackground({ ...theme, sections: { focus: "fade" } }, { pattern: "alternate", colors: ["background", "tint"], edge: "soft" });
  const fine = /<details([^>]*)><summary[^>]*>Ρύθμιση με ακρίβεια<\/summary>([\s\S]*?)<\/details>/.exec(draw(full));
  assert.ok(fine, "the details is drawn");
  assert.ok(!/ open=""/.test(fine[1]), "closed with nothing stored");
  for (const label of ["Ένταση απόχρωσης (ακριβής)", "Μήκος μετάβασης", "Ελάχιστη ορατότητα", "Απόσταση εξασθένισης"]) {
    assert.ok(fine[2].includes(label), label);
  }
  const stored = withSectionBackground(full, { pattern: "alternate", colors: ["background", "tint"], edge: "soft", tintPercent: 20 });
  assert.match(draw(stored), /<details[^>]* open=""[^>]*><summary[^>]*>Ρύθμιση με ακρίβεια/);
});

test("UXF2-B4-J review: «Ρύθμιση με ακρίβεια» keeps its own open state, so removing the last number does not fold it away", () => {
  const source = readFileSync("src/app/admin/section-look-editor.tsx", "utf8");
  // Bound to the stored flag, React would close the fold under the Owner the moment «Επαναφορά» removed the last number.
  assert.doesNotMatch(source, /<details open=\{exactSliders\.some/);
  assert.match(source, /<ExactFold anyStored=\{exactSliders\.some\(\(slider\) => slider\.stored\)\}>/);
  assert.match(source, /const \[open, setOpen\] = useExactFoldOpen\(anyStored\);\s*return \(\s*<details open=\{open\} onToggle=\{\(event\) => setOpen\(event\.currentTarget\.open\)\}>/);
  // It opens when a number becomes stored and never closes by itself.
  assert.match(source, /if \(anyStored !== wasStored\) \{\s*setWasStored\(anyStored\);\s*if \(anyStored\) setOpen\(true\);\s*\}/);
});

// UXF3-H (C2-13): ticking «Σειρά ενοτήτων» replaces the Owner's order with the generated one, and the dialog says so.
test("UXF3-H: «Σειρά ενοτήτων» ticked says the current order is replaced («Αναίρεση» brings it back); unticked says nothing", () => {
  const hint = (order: boolean) => renderToStaticMarkup(createElement(OrderReplacedHint, { order }));
  assert.match(hint(true), /αντικαθίσταται/);
  assert.match(hint(true), /«Αναίρεση» τη φέρνει πίσω/);
  assert.doesNotMatch(hint(false), /αντικαθίσταται/);
  assert.equal(hint(false), "");
  assert.match(readFileSync("src/app/admin/variation-dialog.tsx", "utf8"), /<OrderReplacedHint order=\{choices\.order\} \/>/);
  assert.doesNotMatch(html, /αντικαθίσταται/, "the order is off by default, so the dialog opens without the hint");
});
