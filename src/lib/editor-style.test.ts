import assert from "node:assert/strict";
import { test } from "node:test";
import {
  colorRemovedText,
  colorToAdd,
  FONT_NAMES,
  FONT_WEIGHT_BOUNDS,
  fontRemovedText,
  inheritedSizeText,
  isUsedName,
  LINE_HEIGHT_BOUNDS,
  newColorPair,
  readStoredKits,
  readStoredTheme,
  removeColorToken,
  removeFontKey,
  withLetterCase,
  letterCaseOf,
  readingOf,
  withReading,
  SIZE_BOUNDS,
  sizeWithBreakpoint,
  TEXT_STYLE_NAMES,
  UNSET_SIZE,
  unusedNames,
} from "./editor-style";
import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReadingEditor } from "@/app/admin/style-editor";
import { leavingNumber, typingNumber } from "./number-draft";
import { parseContent, type Content } from "./schema";
import { DOCTOR_EXAMPLE, loadContent, sourceText } from "./test-fixtures/spec-harness";
import { editorShellSource } from "./test-fixtures/editor-shell-source";

type Theme = Content["theme"];

type SelectElement = ReactElement<{ onChange: (event: { target: { value: string } }) => void }>;

/** The first `<select>` of an element tree that is plain markup (a component that returns host elements only). */
function findSelect(node: unknown): SelectElement | null {
  if (!isValidElement<{ children?: unknown }>(node)) return null;
  if (node.type === "select") return node as SelectElement;
  const children = Array.isArray(node.props.children) ? node.props.children : [node.props.children];
  for (const child of children) {
    const found = findSelect(child);
    if (found) return found;
  }
  return null;
}

const DOCTOR = loadContent(DOCTOR_EXAMPLE);
/** The frozen coverage document: a second stored theme. */
const COVERAGE = loadContent("src/lib/test-fixtures/golden/coverage.content.json");
const PAIR = { light: "#ffffff", dark: "#111111" };

/** Whether the save would take `theme` in an otherwise valid document. */
function schemaAccepts(theme: unknown): boolean {
  try {
    parseContent({ ...DOCTOR, theme });
    return true;
  } catch {
    return false;
  }
}

test("«+ Προσθήκη χρώματος» adds the colour the list shows, also on a second click", () => {
  assert.equal(colorToAdd(["accent", "muted"], "accent"), "accent");
  // After «accent» is added it is no longer free: the list shows «muted», and that is what the next click adds.
  assert.equal(colorToAdd(["muted", "border"], "accent"), "muted");
  assert.equal(colorToAdd([], "accent"), "");
});

// Changed in plan 39 (audit 38 THEME-07, THEME-12): weights are 100–900, sizes 0.5–10 rem and line heights 0.8–3;
// an emptied size box now means «not set» (tablet and phone follow the larger screen) instead of keeping the size.
test("a text style's weight is a whole number from 100 to 900; an emptied box keeps the stored weight", () => {
  assert.equal(typingNumber("450.5", false, FONT_WEIGHT_BOUNDS).kind, "wait", "not stored while typing");
  assert.equal(leavingNumber("450.5", false, FONT_WEIGHT_BOUNDS).store, 450);
  assert.equal(leavingNumber("0", false, FONT_WEIGHT_BOUNDS).store, 100);
  assert.equal(leavingNumber("5000", false, FONT_WEIGHT_BOUNDS).store, 900);
  assert.equal(typingNumber("7", false, FONT_WEIGHT_BOUNDS).kind, "wait", "the 7 of 700 is not stored as 100");
  assert.deepEqual(typingNumber("700", false, FONT_WEIGHT_BOUNDS), { kind: "store", value: 700 });
  // `DraftNumberInput` without `onEmpty` writes nothing for an emptied box: the weight stays.
  assert.deepEqual(typingNumber("", false, FONT_WEIGHT_BOUNDS), { kind: "empty" });
  assert.equal(leavingNumber("", false, FONT_WEIGHT_BOUNDS).store, null);
  const source = sourceText("src/app/admin/style-editor.tsx");
  assert.match(source, /bounds=\{FONT_WEIGHT_BOUNDS\}\s+value=\{style\.weight\}\s+onCommit=\{\(weight\) => onPatch\(\{ weight \}\)\}\s+\/>/);
});

test("sizes and line heights stay in a sensible range; 0, -2 and 500 are not stored (THEME-12)", () => {
  assert.equal(typingNumber("0", false, SIZE_BOUNDS).kind, "wait");
  assert.equal(leavingNumber("-2", false, SIZE_BOUNDS).store, 0.5);
  assert.equal(leavingNumber("500", false, SIZE_BOUNDS).store, 10);
  assert.deepEqual(typingNumber("1.3", false, SIZE_BOUNDS), { kind: "store", value: 1.3 });
  assert.equal(leavingNumber("0", false, LINE_HEIGHT_BOUNDS).store, 0.8);
  assert.deepEqual(typingNumber("1.5", false, LINE_HEIGHT_BOUNDS), { kind: "store", value: 1.5 });
  const source = sourceText("src/app/admin/style-editor.tsx");
  assert.equal(source.match(/bounds=\{SIZE_BOUNDS\}/g)?.length, 1);
  assert.match(source, /bounds=\{LINE_HEIGHT_BOUNDS\}/);
  assert.match(source, /onEmpty=\{\(\) => setSize\(breakpoint, UNSET_SIZE\)\}/);
  assert.match(source, /onEmpty=\{\(\) => onPatch\(\{ lineHeight: undefined \}\)\}/);
});

test("tablet and phone follow the desktop size while unset or equal to it (THEME-07)", () => {
  // «1.3» typed into the desktop box of a style with no sizes: «1» first, then «1.3» — every screen 1.3.
  const first = sizeWithBreakpoint(undefined, "desktop", 1);
  assert.deepEqual(first, { desktop: 1, tablet: 0, mobile: 0 });
  assert.deepEqual(sizeWithBreakpoint(first, "desktop", 1.3), { desktop: 1.3, tablet: 0, mobile: 0 });
  // Equal sizes keep following; a size of its own stays.
  assert.deepEqual(sizeWithBreakpoint({ desktop: 1, tablet: 1, mobile: 1 }, "desktop", 2), { desktop: 2, tablet: 2, mobile: 2 });
  assert.deepEqual(sizeWithBreakpoint({ desktop: 2, tablet: 1.5, mobile: 1 }, "desktop", 3), { desktop: 3, tablet: 1.5, mobile: 1 });
  assert.deepEqual(sizeWithBreakpoint({ desktop: 2, tablet: 1.5, mobile: 1.5 }, "tablet", 1.2), { desktop: 2, tablet: 1.2, mobile: 1.2 });
  assert.deepEqual(sizeWithBreakpoint({ desktop: 2, tablet: 1.5, mobile: 1 }, "mobile", 0.9), { desktop: 2, tablet: 1.5, mobile: 0.9 });
  // Emptying a box unsets it (and what followed it); with nothing left the style has no size at all.
  assert.deepEqual(sizeWithBreakpoint({ desktop: 2, tablet: 1.5, mobile: 1 }, "tablet", UNSET_SIZE), { desktop: 2, tablet: 0, mobile: 1 });
  assert.equal(sizeWithBreakpoint({ desktop: 2, tablet: 2, mobile: 0 }, "desktop", UNSET_SIZE), undefined);
  // An empty box shows the size it follows.
  assert.equal(inheritedSizeText({ desktop: 1.3, tablet: 0, mobile: 0 }, "mobile"), "1.3");
  assert.equal(inheritedSizeText({ desktop: 1.3, tablet: 1.1, mobile: 0 }, "mobile"), "1.1");
  assert.equal(inheritedSizeText({ desktop: 1.3, tablet: 0, mobile: 0 }, "desktop"), undefined);
  assert.equal(inheritedSizeText(undefined, "tablet"), undefined);
});

test("removing a font clears it from the text styles that used it and the notice names them (THEME-06)", () => {
  const theme: Theme = {
    ...DOCTOR.theme,
    textStyles: {
      heading1: { fontRef: "heading", weight: 700, letterSpacing: 0 },
      heading2: { fontRef: "heading", weight: 700, letterSpacing: 0 },
      body: { fontRef: "body", weight: 400, letterSpacing: 0 },
    },
  };
  const result = removeFontKey(theme, "heading");
  assert.deepEqual(Object.keys(result.theme.fonts), ["body"]);
  assert.deepEqual(result.unfontedStyles, ["heading1", "heading2"]);
  assert.equal(result.theme.textStyles.heading1.fontRef, "");
  assert.equal(result.theme.textStyles.body.fontRef, "body");
  assert.equal(schemaAccepts(result.theme), true);
  // The notices use the plain names the rows show (plan 41), not the code names.
  assert.equal(fontRemovedText("heading", []), "Η γραμματοσειρά «Τίτλοι» αφαιρέθηκε.");
  assert.equal(fontRemovedText("body", ["body"]), "Η γραμματοσειρά «Κείμενο» αφαιρέθηκε. Το στυλ κειμένου «Κείμενο» δεν έχει πια δική του γραμματοσειρά.");
  assert.equal(
    fontRemovedText("heading", result.unfontedStyles),
    "Η γραμματοσειρά «Τίτλοι» αφαιρέθηκε. Τα στυλ κειμένου «Τίτλος 1», «Τίτλος 2» δεν έχουν πια δική τους γραμματοσειρά.",
  );
  assert.equal(fontRemovedText("caption", []), "Η γραμματοσειρά «caption» αφαιρέθηκε.", "a name the site does not read stays as stored");
  // A style naming a font the theme lacks shows it as missing instead of another font.
  assert.match(sourceText("src/app/admin/style-editor.tsx"), /\{missingFont \? <option value=\{style\.fontRef\}>\{ui\("— λείπει: \{name\} —", \{ name: style\.fontRef \}\)\}<\/option> : null\}/);
});

test("fonts and text styles are added from the names the site reads, never typed (THEME-10, THEME-11)", () => {
  assert.deepEqual(unusedNames(FONT_NAMES, { heading: {} }).map((name) => name.key), ["body"]);
  assert.deepEqual(unusedNames(TEXT_STYLE_NAMES, { body: {}, kicker: {} }).map((name) => name.key), ["heading1", "heading2", "heading3", "menu", "buttons", "cardText"]);
  assert.equal(unusedNames(FONT_NAMES, { heading: {}, body: {} }).length, 0);
  assert.equal(isUsedName(TEXT_STYLE_NAMES, "caption"), false);
  const source = sourceText("src/app/admin/style-editor.tsx");
  assert.doesNotMatch(source, /Όνομα νέας γραμματοσειράς|Όνομα νέου στυλ κειμένου/);
  assert.match(source, /selectLabel=\{ui\("Νέα γραμματοσειρά"\)\}/);
  assert.match(source, /selectLabel=\{ui\("Νέο στυλ"\)\}/);
  assert.match(source, /aria-label=\{selectLabel\}/);
});

test("removing a colour clears it from the text styles that used it, so the save still takes the theme", () => {
  const theme: Theme = {
    ...DOCTOR.theme,
    tokens: { "--accent": PAIR, "--muted": PAIR },
    textStyles: {
      lead: { fontRef: "", weight: 400, letterSpacing: 0, colorToken: "--accent" },
      note: { fontRef: "", weight: 400, letterSpacing: 0, colorToken: "--muted" },
    },
  };
  assert.equal(schemaAccepts({ ...theme, tokens: { "--muted": PAIR } }), false, "a dangling colorToken is refused");
  const result = removeColorToken(theme, "--accent");
  assert.deepEqual(result.uncoloredStyles, ["lead"]);
  assert.deepEqual(Object.keys(result.theme.tokens), ["--muted"]);
  assert.equal("colorToken" in result.theme.textStyles.lead, false);
  assert.equal(result.theme.textStyles.note.colorToken, "--muted");
  assert.equal(schemaAccepts(result.theme), true);
  assert.equal(colorRemovedText("--muted", []), "Το χρώμα «--muted» αφαιρέθηκε.");
  assert.equal(colorRemovedText("--accent", ["lead"]), "Το χρώμα «--accent» αφαιρέθηκε. Το στυλ κειμένου «lead» δεν έχει πια δικό του χρώμα.");
  assert.match(colorRemovedText("--accent", ["a", "b"]), /Τα στυλ κειμένου «a», «b» δεν έχουν πια δικό τους χρώμα\.$/);
});

test("a stored theme passes the browser check exactly when the save's schema takes it", () => {
  const style = { fontRef: "body", weight: 400 };
  const themes: unknown[] = [
    DOCTOR.theme,
    COVERAGE.theme,
    {},
    { tokens: { "--accent": PAIR }, textStyles: { lead: { ...style, colorToken: "--accent", sizeRem: { desktop: 2, tablet: 1.5, mobile: 1 } } } },
    { fonts: { body: { family: "Inter", source: "google", fallback: "sans-serif" } }, baseFontSize: 106.25 },
    { tokens: { accent: PAIR } },
    { tokens: { "--accent": { light: "red;}", dark: "#000" } } },
    { tokens: { "--accent": { light: "#fff" } } },
    { fonts: { body: { family: "Inter", source: "cdn", fallback: "serif" } } },
    { fonts: { body: { family: "Inter", source: "google", fallback: "serif", weights: [400.5] } } },
    { textStyles: { lead: { ...style, weight: 450.5 } } },
    { textStyles: { lead: { ...style, colorToken: "--missing" } } },
    { textStyles: { lead: { ...style, sizeRem: { desktop: 1 } } } },
    { textStyles: { lead: { fontRef: "body" } } },
    { baseFontSize: 0 },
    { letterCase: {} },
    { letterCase: { titles: "normal", menu: "upper" } },
    { letterCase: { labels: "lower" } },
    { letterCase: { buttons: null } },
    { letterCase: "normal" },
    { reading: "comfortable" },
    { reading: "default" },
    { reading: null },
    { reading: true },
    { shape: { corners: "soft", buttons: "rounded", menuBar: "floating" } },
    { shape: {} },
    { shape: { corners: "oval" } },
    { shape: { buttons: "pill", menuBar: 1 } },
    { shape: "round" },
    { motion: { level: "calm" } },
    { motion: {} },
    { motion: { level: "wild" } },
    { motion: "calm" },
    { tokens: [] },
    null,
    "theme",
  ];
  for (const theme of themes) {
    assert.equal(readStoredTheme(theme) !== null, schemaAccepts(theme), JSON.stringify(theme));
  }
});

test("a stored theme comes back as the schema reads it: defaults filled in, unknown keys left out", () => {
  for (const content of [DOCTOR, COVERAGE]) assert.deepEqual(readStoredTheme(content.theme), content.theme);
  const raw = {
    fonts: { body: { family: "Inter", source: "google", fallback: "sans-serif", extra: 1 } },
    textStyles: { lead: { fontRef: "body", weight: 400 } },
    letterCase: { menu: "normal", other: "normal" },
    shape: { corners: "round", other: "x" },
    motion: { level: "lively", other: "x" },
    older: true,
  };
  const parsed = parseContent({ ...DOCTOR, theme: raw }).theme;
  assert.deepEqual(readStoredTheme(raw), parsed);
});

test("saved style combinations: an unusable one is skipped, broken storage gives none", () => {
  const good = { name: "Σκούρο", theme: DOCTOR.theme };
  const text = JSON.stringify([good, { name: "Παλιό", theme: { tokens: "x" } }, { name: "", theme: DOCTOR.theme }, { theme: DOCTOR.theme }, "x"]);
  assert.deepEqual(readStoredKits(text), [good]);
  assert.deepEqual(readStoredKits(null), []);
  assert.deepEqual(readStoredKits("{not json"), []);
  assert.deepEqual(readStoredKits(JSON.stringify({ name: "x", theme: DOCTOR.theme })), []);
  const source = sourceText("src/app/admin/style-editor.tsx");
  assert.doesNotMatch(source, /JSON\.parse/, "the panel trusts no stored JSON itself");
  assert.match(source, /return readStoredKits\(window\.localStorage\.getItem\(KIT_STORAGE_KEY\)\);/);
});

test("removals in the Στυλ tab go through the frame's commit, with «Αναίρεση» in the notice line", () => {
  const tab = sourceText("src/app/admin/tab-style.tsx");
  // Plan 39 (THEME-09): with focus on the notice's «Αναίρεση», since the pressed «Αφαίρεση» is gone with its row.
  assert.match(tab, /commit\(\{ \.\.\.latest\.current, theme: next \}, text, \{ focusUndo: true \}\)/);
  assert.match(editorShellSource(), /if \(options\?\.focusUndo\) setNoticeFocus\(\(n\) => n \+ 1\);/);
  assert.match(tab, /onCommit=\{onCommitTheme\}/);
  const source = sourceText("src/app/admin/style-editor.tsx");
  // A colour's row is its own component (`TokenRow`, plan 39), handed `() => onRemove(name)` for its button.
  for (const call of ["onRemove(name)", "onRemove(key)"]) assert.ok(source.includes(`={() => ${call}}`), call);
  assert.doesNotMatch(source, /function remove\(/, "no row removes itself with a plain onChange");
});

test("«+ Προσθήκη χρώματος» starts from the colour the site shows now, so nothing changes until it is edited (THEME-05)", () => {
  assert.deepEqual(newColorPair("background"), { light: "#0c0b09", dark: "#0c0b09" });
  assert.deepEqual(newColorPair("muted-foreground"), { light: "#a89f91", dark: "#a89f91" });
  assert.deepEqual(newColorPair("not-in-the-palette"), { light: "#ffffff", dark: "#ffffff" });
  const source = sourceText("src/app/admin/style-editor.tsx");
  assert.match(source, /\[`--\$\{shownName\}`\]: newColorPair\(shownName\)/);
});

test("a contrast problem is said on every tab (THEME-14)", () => {
  const shell = editorShellSource();
  assert.match(shell, /if \(contrastWarning\) \{\s+stickyNotices\.push\(\s+<p key="contrast"/);
});

test("contrast no longer holds publishing in the editor: it is a warning, as in the publish list (UXF3-A, C2-02)", () => {
  const gates = sourceText("src/app/admin/shell/use-publish-gates.ts");
  assert.doesNotMatch(gates, /publishLock/);
  assert.match(gates, /const publishBlocked = ratingIssue !== null \|\| redirectIssue !== null \|\| translationIssue !== null;/);
  // The «Στυλ» card's banner says the same: publishing goes ahead (UXF3-A review M1).
  const style = sourceText("src/app/admin/style-editor.tsx");
  assert.doesNotMatch(style, /απενεργοποιημένη μέχρι να διορθωθούν/);
  assert.match(style, /ui\("1 πρόβλημα αντίθεσης — η δημοσίευση συνεχίζει, αλλά διορθώστε το:"\)/);
  assert.match(style, /ui\("\{count\} προβλήματα αντίθεσης — η δημοσίευση συνεχίζει, αλλά διορθώστε τα:"/);
});

test("both save chips (the section panel's and the settings sheet's) say «Προβολή έκδοσης» while a history version is shown (UXF3-B, C2-03)", () => {
  for (const file of ["src/app/admin/ui-kit/inspector-frame.tsx", "src/app/admin/panels/site-settings-sheet.tsx"]) {
    assert.match(sourceText(file), /saveStatusShortLabel\(saveState, \{ previewing \}\)/, file);
  }
  const shell = editorShellSource();
  assert.match(shell, /<SiteSettingsSheet [^>]*previewing=\{previewing\}/);
  assert.match(shell, /<SectionInspector [^>]*previewing=\{previewing\}/);
  assert.match(sourceText("src/app/admin/panels/section-inspector.tsx"), /previewing=\{previewing\}/);
});

test("a tab asks for the site's media list when it comes back, so a photo another tab deleted shows as missing (AUD-17-b-005)", () => {
  const media = sourceText("src/app/admin/shell/use-site-media.ts");
  assert.match(media, /addEventListener\("visibilitychange"/);
  assert.match(media, /addEventListener\("focus"/);
  assert.match(media, /\{ method: "GET" \}[\s\S]*setCommittedMedia\(answer\.media\)/);
});

test("the machine-translation notice opens «Τι λείπει…» and the recovery notice asks before discarding (UXF3-A, C2-01, C2-10)", () => {
  const notices = sourceText("src/app/admin/shell/editor-notices.tsx");
  const translation = notices.slice(notices.indexOf('key="translation-review"'), notices.indexOf("if (redirectIssue)"));
  assert.match(translation, /commands\?\.missing/);
  assert.match(translation, /missing\??\.open\(editorApi\)/);
  assert.match(translation, /Τι λείπει πριν τη δημοσίευση…/);
  assert.match(notices, /ui\("Απόρριψη αλλαγών"\)/);
  const problems = sourceText("src/app/admin/shell/use-save-problems.ts");
  assert.match(problems, /async function discardRecovery\(\) \{\s+const confirmed = await confirm\(\{[^}]*destructive: true/);
  assert.match(problems, /Να απορριφθούν οι αλλαγές που βρέθηκαν; Δεν μπορούν να επανέλθουν\./);
});

test("«Κεφαλαία γράμματα»: «Πεζά» stores the group, «Κεφαλαία» removes it, and the last removal removes letterCase", () => {
  const theme = DOCTOR.theme;
  assert.equal(theme.letterCase, undefined);
  assert.equal(letterCaseOf(theme, "titles"), "upper");
  const titlesNormal = withLetterCase(theme, "titles", "normal");
  assert.deepEqual(titlesNormal.letterCase, { titles: "normal" });
  assert.equal(letterCaseOf(titlesNormal, "titles"), "normal");
  assert.equal(letterCaseOf(titlesNormal, "menu"), "upper");
  const both = withLetterCase(titlesNormal, "labels", "normal");
  assert.deepEqual(both.letterCase, { titles: "normal", labels: "normal" });
  assert.deepEqual(withLetterCase(both, "titles", "upper").letterCase, { labels: "normal" });
  const back = withLetterCase(withLetterCase(both, "titles", "upper"), "labels", "upper");
  assert.ok(!Object.hasOwn(back, "letterCase"), "capitals everywhere stores nothing");
  assert.deepEqual(back, theme);
  assert.equal(theme.letterCase, undefined, "the theme it was given is not changed");
  // The result is a theme the save takes, and a stored combination keeps it.
  assert.deepEqual(parseContent({ ...DOCTOR, theme: both }).theme, both);
  assert.deepEqual(readStoredTheme(both), both);
});

test("«Ανάγνωση κειμένου» select: «Όπως είναι» first, «Άνετη ανάγνωση» second, and a change edits theme.reading", () => {
  const edits: Theme[] = [];
  const element = ReadingEditor({ value: DOCTOR.theme, onChange: (next) => edits.push(next) });
  const html = renderToStaticMarkup(element);
  assert.match(html, /<select[^>]*aria-label="Ανάγνωση κειμένου"/);
  assert.match(html, /<option value="default" selected="">Όπως είναι<\/option><option value="comfortable">Άνετη ανάγνωση<\/option>/);
  const select = findSelect(element);
  assert.ok(select, "the editor holds a select");
  select.props.onChange({ target: { value: "comfortable" } });
  select.props.onChange({ target: { value: "default" } });
  assert.deepEqual(edits, [withReading(DOCTOR.theme, "comfortable"), withReading(DOCTOR.theme, "default")]);
  const comfortableHtml = renderToStaticMarkup(ReadingEditor({ value: withReading(DOCTOR.theme, "comfortable"), onChange: () => undefined }));
  assert.match(comfortableHtml, /<option value="comfortable" selected="">Άνετη ανάγνωση<\/option>/);
});

test("«Ανάγνωση κειμένου»: «Άνετη ανάγνωση» stores the key, «Όπως είναι» removes it, and a stored theme keeps it", () => {
  const theme = DOCTOR.theme;
  assert.equal(readingOf(theme), "default");
  const comfortable = withReading(theme, "comfortable");
  assert.equal(comfortable.reading, "comfortable");
  assert.equal(readingOf(comfortable), "comfortable");
  const back = withReading(comfortable, "default");
  assert.ok(!Object.hasOwn(back, "reading"), "today's sizes store nothing");
  assert.deepEqual(back, theme);
  assert.ok(!Object.hasOwn(theme, "reading"), "the theme it was given is not changed");
  assert.deepEqual(parseContent({ ...DOCTOR, theme: comfortable }).theme, comfortable);
  assert.deepEqual(readStoredTheme(comfortable), comfortable);
  assert.ok(!Object.hasOwn(readStoredTheme(theme) ?? {}, "reading"));
});
