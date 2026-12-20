import assert from "node:assert/strict";
import { test } from "node:test";
import doctorExample from "../../content/examples/doctor.content.json";
import { BASE_CSS_TEXT } from "@/lib/base-palette";
import { contrastRatio, resolvePalette } from "@/lib/contrast";
import { HERO_COLOR_LAYOUT, HERO_PHOTO_LAYOUT } from "@/lib/doctor-hero";
import { parseContent, type Content } from "@/lib/schema";
import {
  STRONG_COLOR_FALLBACK,
  STRONG_COLOR_USERS,
  STRONG_COLOR_VARIABLE,
  STRONG_TEXT_MINIMUM,
  strongColor,
  strongColorStyleSheet,
  usesStrongColor,
} from "@/lib/strong-color";

type Tokens = Content["theme"]["tokens"];

/** The base palette's gold (`#c9a25f`) is too light for white text: it has to come out darker. */
const BASE_GOLD = "#c9a25f";
const DARK_BLUE = "#1d3a5f";
const LIGHT_GOLD = "#f2d98a";
/** A gold the contrast check cannot read as a hex. */
const UNREADABLE_GOLD = "rgb(201 162 95)";

const goldTokens = (light: string, dark: string): Tokens => ({ "--gold": { light, dark } });

test("a gold white text already reads on is kept as it is (lower case)", () => {
  assert.equal(strongColor(goldTokens("#1D3A5F", "#1D3A5F"), "light"), DARK_BLUE);
  assert.ok(contrastRatio("#ffffff", DARK_BLUE) >= STRONG_TEXT_MINIMUM);
});

test("a gold white text does not read on goes darker, in the same hue, until it does", () => {
  for (const [tokens, mode, gold] of [
    [{}, "light", BASE_GOLD],
    [goldTokens(LIGHT_GOLD, LIGHT_GOLD), "light", LIGHT_GOLD],
    [goldTokens(LIGHT_GOLD, LIGHT_GOLD), "dark", LIGHT_GOLD],
  ] as const) {
    const strong = strongColor(tokens, mode);
    assert.notEqual(strong, gold);
    assert.match(strong, /^#[0-9a-f]{6}$/);
    assert.ok(contrastRatio("#ffffff", strong) >= STRONG_TEXT_MINIMUM, `${mode} ${gold} -> ${strong}`);
    assert.ok(contrastRatio("#ffffff", strong) < 6, "the nearest tone, not a near-black");
  }
});

test("the base palette's strong colour is the same in the two themes, and its sheet carries it once", () => {
  const palette = resolvePalette(BASE_CSS_TEXT, {}, "light");
  assert.equal(palette.get("gold")?.toLowerCase(), BASE_GOLD);
  const light = strongColor({}, "light");
  assert.equal(strongColor({}, "dark"), light);
  assert.equal(strongColorStyleSheet({ tokens: {} }, true), `:root:root{${STRONG_COLOR_VARIABLE}:${light}}`);
});

test("a gold the check cannot read falls back to the near-black", () => {
  assert.equal(strongColor(goldTokens(UNREADABLE_GOLD, UNREADABLE_GOLD), "light"), STRONG_COLOR_FALLBACK);
  assert.equal(STRONG_COLOR_FALLBACK, "#262626");
  assert.ok(contrastRatio("#ffffff", STRONG_COLOR_FALLBACK) >= STRONG_TEXT_MINIMUM);
});

test("strongColorStyleSheet: nothing for a site that does not use it; the dark theme's block only when it differs", () => {
  assert.equal(strongColorStyleSheet({ tokens: goldTokens(DARK_BLUE, LIGHT_GOLD) }, false), "");
  const light = strongColor(goldTokens(DARK_BLUE, LIGHT_GOLD), "light");
  const dark = strongColor(goldTokens(DARK_BLUE, LIGHT_GOLD), "dark");
  assert.notEqual(light, dark);
  assert.equal(
    strongColorStyleSheet({ tokens: goldTokens(DARK_BLUE, LIGHT_GOLD) }, true),
    `:root:root{${STRONG_COLOR_VARIABLE}:${light}}@media (prefers-color-scheme: dark){:root:root{${STRONG_COLOR_VARIABLE}:${dark}}}`,
  );
  assert.ok(!strongColorStyleSheet({ tokens: goldTokens(DARK_BLUE, DARK_BLUE) }, true).includes("@media"));
});

/** The doctor example with `sections` as its first page's sections (and `blocks` as its shared blocks). */
function documentWith(sections: unknown[], blocks: Record<string, unknown> = {}): Content {
  const document = structuredClone(doctorExample) as unknown as Content;
  document.pages[0].sections = sections as Content["pages"][number]["sections"];
  document.blocks = blocks as Content["blocks"];
  return parseContent(document);
}

const hero = (props: Record<string, unknown>) => ({ type: "doctor-hero", props });

test("usesStrongColor: only a doctor-hero in the colour look with the strong fill (the fill is strong unless it is 'tint')", () => {
  assert.equal(usesStrongColor(documentWith([hero({ layout: HERO_COLOR_LAYOUT })])), true);
  assert.equal(usesStrongColor(documentWith([hero({ layout: HERO_COLOR_LAYOUT, colorFill: "strong" })])), true);
  assert.equal(usesStrongColor(documentWith([hero({ layout: HERO_COLOR_LAYOUT, colorFill: "odd" })])), true);
  assert.equal(usesStrongColor(documentWith([hero({ layout: HERO_COLOR_LAYOUT, colorFill: "tint" })])), false);
  assert.equal(usesStrongColor(documentWith([hero({ layout: HERO_PHOTO_LAYOUT })])), false);
  assert.equal(usesStrongColor(documentWith([hero({ layout: "centered", colorFill: "strong" })])), false);
  assert.equal(usesStrongColor(documentWith([hero({})])), false);
});

test("usesStrongColor: a shared block and a copy-mode placement of one count, a synced placement through its block", () => {
  const block = (layout: string) => ({ type: "doctor-hero", props: { layout } });
  assert.equal(usesStrongColor(documentWith([], { first: block(HERO_COLOR_LAYOUT) })), true);
  assert.equal(usesStrongColor(documentWith([{ $ref: "first", mode: "synced", props: null }], { first: block(HERO_COLOR_LAYOUT) })), true);
  assert.equal(usesStrongColor(documentWith([{ $ref: "first", mode: "copy", props: { layout: HERO_COLOR_LAYOUT } }], { first: block("centered") })), true);
  assert.equal(usesStrongColor(documentWith([{ $ref: "first", mode: "copy", props: { layout: "centered" } }], { first: block("centered") })), false);
});

test("usesStrongColor is false for the committed doctor example, and the users table names the doctor-hero and the contact details", () => {
  assert.equal(usesStrongColor(parseContent(doctorExample)), false);
  assert.deepEqual(Object.keys(STRONG_COLOR_USERS), ["doctor-hero", "contact-details"]);
});

test("usesStrongColor: a contact-details section only in its 'opening' layout (RS-UI-S17)", () => {
  const contact = (props: Record<string, unknown>) => ({ type: "contact-details", props });
  assert.equal(usesStrongColor(documentWith([contact({ layout: "opening" })])), true);
  for (const layout of [undefined, "cards", "split-with-map", "Opening"]) {
    assert.equal(usesStrongColor(documentWith([contact({ layout })])), false, String(layout));
  }
});
