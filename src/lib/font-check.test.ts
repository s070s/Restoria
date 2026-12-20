import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import {
  encodeGoogleFamily,
  fixableFamily,
  fontProblems,
  shownWeight,
  textStyleWeightProblem,
  weightsForFamily,
  weightsForTypedFamily,
  type GoogleFamilyInfo,
} from "@/lib/font-check";
import { BUNDLED_FONTS } from "@/lib/bundled-fonts";
import { googleFamilyName } from "@/lib/fonts-codegen";
import { GOOGLE_FONT_DATA } from "@/lib/google-fonts-data";
import { FONT_LIST_FAMILIES, GOOGLE_FONT_FAMILIES, googleFamilyInfo, SUGGESTED_FAMILIES } from "@/lib/google-fonts";
import type { Content } from "@/lib/schema";
import { THEME_KITS } from "@/lib/theme-kits";
import { sourceText } from "./test-fixtures/spec-harness";

/*
 * The shared font check (audit 38 THEME-01, THEME-02, THEME-13) and the Google family list it reads, generated from
 * the font data `next/font/google` validates every call with.
 */

type FontRef = Content["theme"]["fonts"][string];

const METADATA: Record<string, { weights: string[]; subsets: string[] }> = JSON.parse(
  readFileSync(createRequire(import.meta.url).resolve("next/dist/compiled/@next/font/dist/google/font-data.json"), "utf8"),
);

const google = (family: string, weights: number[] = []): FontRef => ({ family, source: "google", url: null, fallback: "sans-serif", weights });
const texts = (font: FontRef, media?: ReadonlySet<string>) => fontProblems(font, googleFamilyInfo, media).map((problem) => problem.text);
const blocking = (font: FontRef, media?: ReadonlySet<string>) => fontProblems(font, googleFamilyInfo, media).filter((problem) => problem.blocking);

test("the generated family list is Next's font data, family for family (run scripts/gen-google-fonts.mjs after a Next upgrade)", () => {
  assert.deepEqual(Object.keys(GOOGLE_FONT_DATA), Object.keys(METADATA));
  for (const [family, metadata] of Object.entries(METADATA)) assert.equal(GOOGLE_FONT_DATA[family], encodeGoogleFamily(metadata), family);
  assert.equal(GOOGLE_FONT_FAMILIES.length, Object.keys(METADATA).length);
  // Every family passes the codegen's name rule, so a name picked from the list always builds.
  assert.ok(GOOGLE_FONT_FAMILIES.every((family) => googleFamilyName(family) === family));
  assert.deepEqual(googleFamilyInfo("Manrope"), { weights: ["200", "300", "400", "500", "600", "700", "800", "variable"], greek: true });
  assert.equal(googleFamilyInfo("constructor"), undefined);
});

test("the editor loads the family list on demand, never in its first load", () => {
  const editor = sourceText("src/app/admin/style-editor.tsx");
  assert.match(editor, /import\("@\/lib\/google-fonts"\)/);
  assert.doesNotMatch(editor, /from "@\/lib\/google-fonts(-data)?"/);
  assert.doesNotMatch(sourceText("src/lib/font-check.ts"), /from "@\/lib\/google-fonts/);
});

test("a new family keeps the old weights it has, else none for a variable family, else 400/700 (THEME-01)", () => {
  const playfair = googleFamilyInfo("Playfair Display") as GoogleFamilyInfo;
  assert.deepEqual(weightsForFamily([300, 400, 700], playfair), [400, 700]);
  assert.deepEqual(weightsForFamily([300], playfair), [], "variable: every weight");
  const lato = googleFamilyInfo("Lato") as GoogleFamilyInfo;
  assert.deepEqual(weightsForFamily([200, 500], lato), [400, 700]);
  assert.deepEqual(weightsForFamily([], { weights: ["300", "900"], greek: false }), [300]);
});

test("typing the paired font's name back restores its weights; another family follows weightsForFamily (AUD-02-f-002)", () => {
  const manrope = googleFamilyInfo("Manrope") as GoogleFamilyInfo;
  const body = google("Manrope", [300, 400, 700]);
  assert.deepEqual(weightsForTypedFamily("manrope", [400, 700], manrope, body), [300, 400, 700]);
  assert.deepEqual(weightsForTypedFamily(" Manrope ", [400, 700], manrope, body), [300, 400, 700]);
  const lato = googleFamilyInfo("Lato") as GoogleFamilyInfo;
  assert.deepEqual(weightsForTypedFamily("Lato", [200, 500], lato, body), weightsForFamily([200, 500], lato));
  assert.deepEqual(weightsForTypedFamily("Lato", [200, 500], lato, undefined), weightsForFamily([200, 500], lato));
  const unageo = googleFamilyInfo("Unageo") as GoogleFamilyInfo;
  assert.deepEqual(weightsForTypedFamily("Unageo", [400], unageo, google("Unageo", [400])), [], "a bundled family lists no weights");
});

test("typing a font back after both roles changed restores the weights it opened with (AUD-02-z1-001)", () => {
  const manrope = googleFamilyInfo("Manrope") as GoogleFamilyInfo;
  const opened = google("Manrope", [300, 400, 700]);
  // Τίτλοι was Lora and Κείμενο Roboto Slab: the paired font no longer carries 300.
  assert.deepEqual(weightsForTypedFamily("Manrope", [400, 700], manrope, google("Roboto Slab", [400, 700]), opened), [300, 400, 700]);
  // The second role typed back: the paired font is Manrope [300, 400, 700] again.
  assert.deepEqual(weightsForTypedFamily("manrope", [400, 700], manrope, opened, opened), [300, 400, 700]);
  const lato = googleFamilyInfo("Lato") as GoogleFamilyInfo;
  assert.deepEqual(weightsForTypedFamily("Lato", [300, 400, 700], lato, undefined, opened), weightsForFamily([300, 400, 700], lato), "another family");
});

test("a Google family or weight the build would refuse blocks; an empty name and no Greek only warn (THEME-01, THEME-02)", () => {
  assert.deepEqual(blocking(google("Manrope", [300, 400, 700])), []);
  assert.deepEqual(texts(google("Playfair Display", [300, 400, 700])), [
    "Η «Playfair Display» δεν έχει πάχος 300. Πατήστε «Διόρθωση πάχους».",
    "Η «Playfair Display» δεν έχει ελληνικά γράμματα: τα ελληνικά δείχνονται με την εναλλακτική γραμματοσειρά.",
  ]);
  assert.equal(blocking(google("Lato")).length, 1, "Lato has no variable axis: it needs weights");
  assert.deepEqual(blocking(google("Playfair Display")), [], "a variable family needs none");
  assert.match(blocking(google("Playfair Display!!"))[0].text, /δεν είναι όνομα γραμματοσειράς Google/);
  assert.match(blocking(google("Totally Unknown Font"))[0].text, /δεν υπάρχει στις γραμματοσειρές Google/);
  const empty = fontProblems(google(""), googleFamilyInfo);
  assert.deepEqual(empty, [{ blocking: false, text: "Κενό όνομα: ο ιστότοπος δείχνει την προεπιλεγμένη γραμματοσειρά." }]);
  // Before the list has loaded, only the name's form is checked.
  assert.deepEqual(fontProblems(google("Totally Unknown Font")), []);
  // «Διόρθωση πάχους» is offered exactly for a known family with a weight problem.
  assert.ok(fixableFamily(google("Playfair Display", [300]), googleFamilyInfo));
  assert.equal(fixableFamily(google("Playfair Display", [400]), googleFamilyInfo), null);
  assert.equal(fixableFamily(google("Totally Unknown Font", [300]), googleFamilyInfo), null);
});

test("Unageo, a font the engine carries: known, with Greek, every weight from its one file, nothing to fix (plan 40 F8)", () => {
  const unageo = googleFamilyInfo("Unageo") as GoogleFamilyInfo;
  assert.deepEqual(unageo, { weights: ["300", "400", "500", "600", "700", "800", "900", "variable"], greek: true, bundled: true });
  assert.deepEqual(weightsForFamily([300, 400, 700], unageo), [], "choosing it lists no weights: «όλα (μεταβλητή)»");
  for (const weights of [[], [400], [100, 950]]) {
    assert.deepEqual(fontProblems(google("Unageo", weights), googleFamilyInfo), [], `weights ${weights.join(",")}`);
    assert.equal(fixableFamily(google("Unageo", weights), googleFamilyInfo), null);
  }
  type TextStyle = Content["theme"]["textStyles"][string];
  const kicker: TextStyle = { fontRef: "body", weight: 500, letterSpacing: 0 };
  assert.equal(textStyleWeightProblem("kicker", kicker, { body: google("Unageo", [300, 700]) }), null, "every weight shows as asked");
});

test("the Στυλ list: «Προτεινόμενες» first, then every family once, the engine's own and Google's (plan 40 F8)", () => {
  assert.deepEqual(SUGGESTED_FAMILIES, ["Open Sans", "Manrope", "Unageo"]);
  assert.deepEqual(FONT_LIST_FAMILIES.slice(0, SUGGESTED_FAMILIES.length), SUGGESTED_FAMILIES);
  const every = new Set([...GOOGLE_FONT_FAMILIES, ...BUNDLED_FONTS.map((font) => font.family)]);
  assert.equal(FONT_LIST_FAMILIES.length, every.size, "each family once");
  assert.ok(FONT_LIST_FAMILIES.every((family) => every.has(family) && googleFamilyInfo(family)), "only families the build accepts");
  // The Owner's rule: the group shows only fonts with Greek letters.
  assert.ok(SUGGESTED_FAMILIES.every((family) => googleFamilyInfo(family)?.greek), "every suggested font has Greek");
  // DM Sans has none: it stays in the full list, and its row says so once it is picked.
  assert.ok(FONT_LIST_FAMILIES.indexOf("DM Sans") >= SUGGESTED_FAMILIES.length);
  assert.match(texts(google("DM Sans", [400]))[0], /δεν έχει ελληνικά γράμματα/);
});

test("every built-in kit's fonts pass the check", () => {
  for (const kit of THEME_KITS) {
    for (const font of [kit.heading, kit.body]) assert.deepEqual(blocking(google(font.family, [...font.weights])), [], `${kit.id} ${font.family}`);
  }
});

test("the weight the browser shows for one that is not loaded follows CSS font matching", () => {
  const manrope = [300, 400, 700];
  assert.equal(shownWeight(400, manrope), 400, "a loaded weight shows as it is");
  assert.equal(shownWeight(500, manrope), 400, "400–500: heavier up to 500 first, then lighter");
  assert.equal(shownWeight(450, [300, 500, 700]), 500);
  assert.equal(shownWeight(450, [300, 700]), 300);
  assert.equal(shownWeight(500, [600, 700]), 600, "nothing lighter: the next heavier past 500");
  assert.equal(shownWeight(200, manrope), 300, "below 400 and nothing lighter: the next heavier");
  assert.equal(shownWeight(350, manrope), 300, "below 400: lighter first");
  assert.equal(shownWeight(600, manrope), 700, "above 500: heavier first");
  assert.equal(shownWeight(800, manrope), 700, "above 500 and nothing heavier: the next lighter");
});

test("a text style weight its font does not load is a note with the weight the page shows (A24)", () => {
  type TextStyle = Content["theme"]["textStyles"][string];
  const style = (weight: number, fontRef = "body"): TextStyle => ({ fontRef, weight, letterSpacing: 0 });
  const fonts = { heading: google("Manrope", [300, 400, 700]), body: google("Manrope", [300, 400, 700]) };

  const kicker = textStyleWeightProblem("kicker", style(500), fonts);
  assert.deepEqual(kicker, {
    blocking: false,
    text: "Η «Manrope» δεν φορτώνει πάχος 500 (φορτώνει 300, 400, 700), οπότε δείχνεται το 400. Πατήστε «Διόρθωση πάχους».",
    shownWeight: 400,
  });
  assert.equal(textStyleWeightProblem("kicker", style(400), fonts), null, "a loaded weight is fine");

  // The font is the role the style names, else the style's own element: a heading or the body text.
  const mixed = { heading: google("Lora", [400, 700]), body: google("Manrope", [300]) };
  assert.equal(textStyleWeightProblem("heading1", style(700, "heading"), mixed), null);
  assert.equal(textStyleWeightProblem("heading1", style(700, ""), mixed), null, "no font of its own: the heading's");
  assert.equal(textStyleWeightProblem("heading1", style(700, "accent"), mixed), null, "a font the site does not load: the heading's");
  assert.equal(textStyleWeightProblem("body", style(700, ""), mixed)?.shownWeight, 300, "body text shows the body font");
  assert.equal(textStyleWeightProblem("kicker", style(700, "heading"), mixed), null);

  // Every weight shows as asked: no font for the role (the engine's variable typeface), a variable family, a
  // custom file, a system font, a blank family.
  for (const body of [undefined, google("Manrope"), { ...google("Mine"), source: "custom" as const }, { ...google("Georgia", [400]), source: "system" as const }, google(" ", [400])]) {
    const only: Record<string, FontRef> = body ? { body } : {};
    assert.equal(textStyleWeightProblem("body", style(900), only), null, JSON.stringify(body));
  }
});

test("a custom file must be in content/media/fonts/ and exist; a bad fallback or system name warns (THEME-13)", () => {
  const custom = (url: string | null): FontRef => ({ family: "Mine", source: "custom", url, fallback: "serif", weights: [] });
  const files = new Set(["content/media/fonts/mine.woff2"]);
  assert.deepEqual(blocking(custom("content/media/fonts/mine.woff2"), files), []);
  assert.match(blocking(custom("content/media/fonts/missing.woff2"), files)[0].text, /δεν υπάρχει στον ιστότοπο/);
  assert.match(blocking(custom("https://evil.example/font.woff2"), files)[0].text, /content\/media\/fonts\//);
  assert.deepEqual(blocking(custom(null)), [], "no file yet: the default font, a warning");
  const system: FontRef = { family: "Georgia", source: "system", url: null, fallback: "serif; color:red }", weights: [] };
  const problems = fontProblems(system);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].blocking, false);
  assert.match(problems[0].text, /^Η εναλλακτική «serif; color:red }»/);
  assert.deepEqual(fontProblems({ ...system, fallback: "system-ui, sans-serif" }), []);
  assert.match(texts({ ...system, family: "Bad<b>", fallback: "serif" })[0], /η προεπισκόπηση αγνοεί/);
});
