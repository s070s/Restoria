import assert from "node:assert/strict";
import { test } from "node:test";
import { parseContent } from "@/lib/schema";
import { kitOf, THEME_KITS } from "@/lib/theme-kits";
import { applyQuickstartDesign, designChoiceLists, invalidDesignChoices, layoutDrawsPortrait, readDesign } from "./quickstart-design";
import { rec, sectionsOfType, type Doc } from "./quickstart-smart";
import { engineRoot } from "./sites";
import { exampleSeed } from "./site-seeds";

/** The design choices: lists generated from the editor's own constants, applied after the variation, read back for the export. */

const base = () => exampleSeed("doctor", engineRoot()).content;
const heroLayout = (content: ReturnType<typeof base>) => rec(sectionsOfType(content as unknown as Doc, "doctor-hero")[0].section.props).layout;

test("the choice lists come from the editor's constants", () => {
  const lists = designChoiceLists();
  assert.deepEqual(lists.style, THEME_KITS.map((kit) => kit.id));
  assert.ok(lists.home.includes("split") && lists.phoneMenu.includes("drawer"));
  assert.ok(lists.about.length > 0 && lists.services.length > 0 && lists.contact.length > 0, "layouts are read from the field specs");
});

test("a style, a layout and a phone menu are applied; the result is a valid document", () => {
  const kit = THEME_KITS[1];
  const applied = applyQuickstartDesign(base(), { style: kit.id, home: "full-bleed", phoneMenu: "tabs" });
  assert.equal(kitOf(applied.theme)?.id, kit.id);
  assert.equal(heroLayout(applied), "full-bleed");
  assert.equal(applied.site.header.mobileMenu, "tabs");
  assert.doesNotThrow(() => parseContent(JSON.parse(JSON.stringify(applied))));
});

test("palette changes the colours only and fonts the fonts only", () => {
  const [first, second] = THEME_KITS;
  const start = applyQuickstartDesign(base(), { style: first.id });
  const palette = applyQuickstartDesign(start, { palette: second.id });
  assert.notDeepEqual(palette.theme.tokens, start.theme.tokens);
  assert.deepEqual(palette.theme.fonts, start.theme.fonts);
  const fonts = applyQuickstartDesign(start, { fonts: second.id });
  assert.deepEqual(fonts.theme.tokens, start.theme.tokens);
});

test("an unknown value is skipped and listed; the same input gives the same output", () => {
  const same = applyQuickstartDesign(base(), { style: "nope", about: "nope" });
  assert.deepEqual(same.theme, applyQuickstartDesign(base(), {}).theme);
  assert.deepEqual(invalidDesignChoices({ style: "nope", home: "split" }), [{ key: "style", value: "nope" }]);
  assert.deepEqual(applyQuickstartDesign(base(), { home: "text-only" }), applyQuickstartDesign(base(), { home: "text-only" }));
});

test("a removed kit's id (lavender, coral, terracotta, the red and purple ones) is an unknown style: listed, skipped, no crash", () => {
  const removed = ["lavender", "coral", "terracotta", "plum", "burgundy", "hc-red"];
  const start = applyQuickstartDesign(base(), {});
  for (const id of removed) {
    assert.ok(!designChoiceLists().style.includes(id) && !designChoiceLists().palette.includes(id) && !designChoiceLists().fonts.includes(id), id);
    assert.deepEqual(invalidDesignChoices({ style: id, palette: id, fonts: id }), [{ key: "style", value: id }, { key: "palette", value: id }, { key: "fonts", value: id }]);
    assert.deepEqual(applyQuickstartDesign(base(), { style: id, palette: id, fonts: id }).theme, start.theme, `${id} changes nothing`);
  }
});

test("a site whose colours match no kit (made with a removed one) exports no style and keeps its colours", () => {
  const withKit = applyQuickstartDesign(base(), { style: THEME_KITS[0].id });
  const custom = { ...withKit, theme: { ...withKit.theme, tokens: { ...withKit.theme.tokens, "--gold": { light: "#5b3f8f", dark: "#b9a0ea" } } } };
  assert.equal(kitOf(custom.theme), undefined);
  assert.equal(readDesign(custom, 7).style, undefined);
  assert.deepEqual(applyQuickstartDesign(custom, { home: "centered" }).theme.tokens, custom.theme.tokens, "other choices leave the colours alone");
});

test("the portrait-free fix: a portrait layout is replaced on a site with no portrait, never when the file names it", () => {
  const forced = structuredClone(base());
  const hero = sectionsOfType(forced as unknown as Doc, "doctor-hero")[0].section;
  rec(hero.props).layout = "split";
  rec(hero.props).portrait = null;
  assert.equal(layoutDrawsPortrait(String(heroLayout(applyQuickstartDesign(forced, {})))), false);
  assert.equal(heroLayout(applyQuickstartDesign(forced, { home: "split" })), "split");
  rec(hero.props).portrait = "content/media/client/portrait.jpg";
  assert.equal(heroLayout(applyQuickstartDesign(forced, {})), "split", "with a portrait the layout stays");
});

test("DRK1112: the roundness choices are stored for a value that is not today's look; empty or today's value stores nothing", () => {
  const lists = designChoiceLists();
  assert.deepEqual(lists.corners, ["square", "standard", "soft", "round"]);
  assert.deepEqual(lists.buttons, ["pill", "rounded"]);
  assert.deepEqual(lists.menuBar, ["bar", "floating"]);
  assert.deepEqual(lists.motion, ["off", "calm", "lively"]);
  const set = applyQuickstartDesign(base(), { corners: "round", buttons: "rounded", menuBar: "floating" });
  assert.deepEqual(set.theme.shape, { corners: "round", buttons: "rounded", menuBar: "floating" });
  assert.doesNotThrow(() => parseContent(JSON.parse(JSON.stringify(set))));
  for (const design of [{}, { corners: "standard", buttons: "pill", menuBar: "bar" }]) {
    assert.ok(!Object.hasOwn(applyQuickstartDesign(base(), design).theme, "shape"), JSON.stringify(design));
  }
  assert.deepEqual(applyQuickstartDesign(base(), { corners: "soft" }).theme.shape, { corners: "soft" });
});

test("DRK1112: a new site's motion is calm unless the file names a level; an unknown level is skipped and listed", () => {
  assert.deepEqual(applyQuickstartDesign(base(), {}).theme.motion, { level: "calm", enterExtra: 350 });
  assert.deepEqual(applyQuickstartDesign(base(), { motion: "lively" }).theme.motion, { level: "lively", enterExtra: 350 });
  assert.deepEqual(applyQuickstartDesign(base(), { motion: "off" }).theme.motion, { level: "off", enterExtra: 350 });
  assert.deepEqual(applyQuickstartDesign(base(), { motion: "wild" }).theme.motion, { level: "calm", enterExtra: 350 }, "an unknown value falls back to the calm set");
  assert.deepEqual(invalidDesignChoices({ motion: "wild", corners: "oval", buttons: "pill" }), [
    { key: "corners", value: "oval" },
    { key: "motion", value: "wild" },
  ]);
  assert.deepEqual(applyQuickstartDesign(base(), { corners: "oval" }).theme, applyQuickstartDesign(base(), {}).theme);
});

/** Every key name of `value`, at any depth. */
function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => [key, ...keysOf(child)]);
}

test("RS-ANIM-06: a new site starts calm with no animation key anywhere and no site component defaults", () => {
  for (const design of [{}, { style: THEME_KITS[1].id, home: "full-bleed", corners: "soft", buttons: "rounded", menuBar: "floating" }]) {
    const content = applyQuickstartDesign(base(), design);
    assert.deepEqual(content.theme.motion, { level: "calm", enterExtra: 350 }, JSON.stringify(design));
    assert.ok(!Object.hasOwn(content.theme.motion ?? {}, "components"), "no theme.motion.components");
    const keys = keysOf(content);
    assert.ok(!keys.includes("animation"), "no animation key in any section, element or part");
    assert.ok(!keys.includes("components"), "no component defaults anywhere");
  }
});

test("DRK1112: readDesign gives the three roundness choices (today's keywords when none is set) and the level only when the site has one", () => {
  const plain = readDesign(base());
  assert.deepEqual([plain.corners, plain.buttons, plain.menuBar, plain.motion], ["standard", "pill", "bar", undefined]);
  const applied = readDesign(applyQuickstartDesign(base(), { corners: "round", buttons: "rounded", menuBar: "floating", motion: "lively" }));
  assert.deepEqual([applied.corners, applied.buttons, applied.menuBar, applied.motion], ["round", "rounded", "floating", "lively"]);
  // What the export writes, read back as the file's choices, builds the same theme again.
  const again = applyQuickstartDesign(base(), readDesign(applyQuickstartDesign(base(), { corners: "soft", motion: "off" })) as Record<string, string>);
  assert.deepEqual(again.theme.shape, { corners: "soft" });
  assert.deepEqual(again.theme.motion, { level: "off", enterExtra: 350 });
});

test("RS-SITE-LOOK-01: a new site gets alternating page and medium brand-tint bands with a soft edge, the focus (a spotlight) and 350 ms of extra entrance time; the example it is cut from stays unset", () => {
  assert.equal(base().theme.sections, undefined);
  assert.equal(base().theme.motion?.enterExtra, undefined);
  for (const design of [{}, { style: THEME_KITS[1].id, motion: "lively" }]) {
    const { theme } = applyQuickstartDesign(base(), design);
    assert.deepEqual(theme.sections, { background: { pattern: "alternate", colors: ["background", "tint"], edge: "soft", tint: "medium" }, focus: "fade" }, JSON.stringify(design));
    assert.equal(theme.motion?.enterExtra, 350);
    assert.doesNotThrow(() => parseContent(JSON.parse(JSON.stringify(applyQuickstartDesign(base(), design)))));
  }
});

test("readDesign gives the kit, the layouts, the phone menu and the kept seed", () => {
  const applied = applyQuickstartDesign(base(), { style: THEME_KITS[2].id, home: "centered" });
  const design = readDesign(applied, 42);
  assert.equal(design.style, THEME_KITS[2].id);
  assert.equal(design.home, "centered");
  assert.equal(design.phoneMenu, "drawer");
  assert.equal(design.seed, 42);
});
