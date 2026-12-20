import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { BASE_CSS_TEXT } from "@/lib/base-palette";
import { contrastRatio, gradientColors, LIGHT_TEXT_MINIMUM, resolvePalette, stopsShortfall, textNeeds } from "@/lib/contrast";
import { BACKGROUND } from "@/lib/parts/style-classes";
import { backgroundShortfall, textColorShortfall } from "@/lib/parts/role-contrast";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { kitTokens, THEME_KITS } from "@/lib/theme-kits";
import { PRESET_TONES, toneClass, type PresetTone } from "@/lib/tone";
import { siteTextNeeds, TONE_RECIPES, toneStops, toneStrength, toneStyleSheet, usedPresetTones } from "@/lib/tone-colors";

/*
 * The background presets built from each site's own colours (plan 62 item 10): every text role reads on every
 * colour of every preset, in the light and the dark theme, for the base palette, every look kit and the Doctor's own
 * colours (light body text: 7:1); each is as strong as that allows; and a site that uses none keeps its theme
 * stylesheet byte for byte.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const HIS: Content = parseContent(JSON.parse(readFileSync(join(HERE, "test-fixtures", "dr-deigmatias", "content.json"), "utf8")));

type Tokens = Content["theme"]["tokens"];
const MODES = ["light", "dark"] as const;

const PALETTES: { name: string; tokens: Tokens; bodyWeight?: number }[] = [
  { name: "base palette", tokens: {} },
  ...THEME_KITS.map((kit) => ({ name: kit.id, tokens: kitTokens(kit) })),
  ...THEME_KITS.map((kit) => ({ name: `${kit.id} with light text`, tokens: kitTokens(kit), bodyWeight: 300 })),
  { name: "dr-deigmatias", tokens: HIS.theme.tokens, bodyWeight: HIS.theme.textStyles.body?.weight },
];

/** The needs held to what the plain base gives, as `tone-colors.ts` does for a site whose own page is under one. */
function heldNeeds(tokens: Tokens, tone: PresetTone, mode: "light" | "dark", bodyWeight?: number) {
  const palette = resolvePalette(BASE_CSS_TEXT, tokens, mode);
  const base = palette.get(TONE_RECIPES[tone].base) ?? "";
  return textNeeds(bodyWeight).map((need) => {
    const value = palette.get(need.token) ?? "";
    if (!/^#[0-9a-f]{6}$/i.test(value) || !/^#[0-9a-f]{6}$/i.test(base)) return need;
    return { ...need, minimum: Math.min(need.minimum, contrastRatio(value, base)) };
  });
}

test("every text role reads on every colour of every preset, light and dark, for every palette", () => {
  for (const { name, tokens, bodyWeight } of PALETTES) {
    for (const tone of PRESET_TONES) {
      for (const mode of MODES) {
        const stops = toneStops(tokens, tone, mode, textNeeds(bodyWeight));
        assert.ok(stops, `${name} ${tone} ${mode}: readable colours`);
        const shortfall = stopsShortfall(resolvePalette(BASE_CSS_TEXT, tokens, mode), stops, heldNeeds(tokens, tone, mode, bodyWeight));
        assert.equal(shortfall, null, `${name} ${tone} ${mode}: ${JSON.stringify(shortfall)}`);
      }
    }
  }
});

test("each preset's strength stays within its own maximum, and shows on the base palette and every look kit", () => {
  for (const { name, tokens, bodyWeight } of PALETTES) {
    for (const tone of PRESET_TONES) {
      for (const mode of MODES) {
        const needs = textNeeds(bodyWeight);
        const strength = toneStrength(tokens, tone, mode, needs);
        assert.ok(strength >= 0 && strength <= TONE_RECIPES[tone].maxPercent, `${name} ${tone} ${mode}`);
      }
    }
  }
  // The look kits and the base palette leave room for every preset to show (never a silent plain background).
  for (const { name, tokens, bodyWeight } of PALETTES.filter((palette) => palette.bodyWeight === undefined)) {
    for (const tone of PRESET_TONES) {
      for (const mode of MODES) assert.ok(toneStrength(tokens, tone, mode, textNeeds(bodyWeight)) > 0, `${name} ${tone} ${mode}`);
    }
  }
});

test("dr-deigmatias: his light body text and grey keep 7:1 on every preset colour", () => {
  const needs = siteTextNeeds(HIS.theme);
  assert.equal(needs.find((need) => need.token === "muted-foreground")?.minimum, LIGHT_TEXT_MINIMUM);
  for (const tone of PRESET_TONES) {
    for (const mode of MODES) {
      const stops = toneStops(HIS.theme.tokens, tone, mode, needs) ?? [];
      for (const color of gradientColors(stops)) {
        assert.ok(contrastRatio("#505359", color) >= LIGHT_TEXT_MINIMUM, `${tone} ${mode} ${color}`);
        assert.ok(contrastRatio("#1a1b1d", color) >= LIGHT_TEXT_MINIMUM, `${tone} ${mode} ${color}`);
      }
    }
  }
});

test("gradientColors: each stop, and three colours between two stops", () => {
  assert.deepEqual(gradientColors(["#ffffff"]), ["#ffffff"]);
  const colors = gradientColors(["#ffffff", "#000000"]);
  assert.equal(colors.length, 5);
  assert.equal(colors[0], "#ffffff");
  assert.equal(colors[4], "#000000");
  assert.equal(colors[2], "#808080");
});

test("textNeeds: 7:1 for the body and secondary text when the body weight is light, 4.5:1 otherwise", () => {
  const minimum = (weight: number | undefined, token: string) => textNeeds(weight).find((need) => need.token === token)?.minimum;
  assert.equal(minimum(300, "foreground"), 7);
  assert.equal(minimum(300, "muted-foreground"), 7);
  assert.equal(minimum(300, "gold"), 4.5);
  assert.equal(minimum(400, "foreground"), 4.5);
  assert.equal(minimum(undefined, "muted-foreground"), 4.5);
  assert.equal(minimum(undefined, "input"), 3);
});

test("stopsShortfall names the role and the colour it misses on", () => {
  const palette = new Map([["foreground", "#777777"]]);
  assert.equal(stopsShortfall(palette, ["#ffffff"], [{ token: "foreground", minimum: 4.5 }])?.token, "foreground");
  assert.equal(stopsShortfall(palette, ["#ffffff"], [{ token: "foreground", minimum: 4 }]), null);
  assert.equal(stopsShortfall(palette, ["#ffffff"], [{ token: "unknown", minimum: 4.5 }]), null, "an unreadable role is skipped");
});

test("toneStyleSheet: nothing for a site that uses no preset, one variable per used preset otherwise", () => {
  assert.equal(toneStyleSheet(HIS.theme, []), "");
  const css = toneStyleSheet(HIS.theme, ["glow", "tint", "glow"]);
  assert.match(css, /^:root:root\{--tone-tint:color-mix\(in srgb, var\(--gold\) \d+%, var\(--background\)\);--tone-glow:color-mix\(in srgb, var\(--gold\) \d+%, var\(--background\)\)\}/);
  assert.doesNotMatch(css, /--tone-fade/);
  // His light and dark colours are the same, so one block says it all.
  assert.doesNotMatch(css, /prefers-color-scheme/);
  // The base palette is dark in both themes too; a kit with a real dark theme gets the dark block when it differs.
  const kitCss = THEME_KITS.map((kit) => toneStyleSheet({ tokens: kitTokens(kit), textStyles: {} }, ["tint", "fade", "glow"]));
  assert.ok(kitCss.every((sheet) => sheet.startsWith(":root:root{--tone-tint:")));
});

test("usedPresetTones finds a section's tone and a «Σύνθεση» box's background, in pages and shared blocks", () => {
  assert.deepEqual([...usedPresetTones(HIS)], [], "his site uses no preset");
  const page = structuredClone(HIS.pages[0]);
  page.sections = [{ type: "faq", props: { tone: "tint" }, hidden: false } as never];
  const blocks = { box: { type: "parts", props: { root: { id: "r", kind: "box", style: { background: "glow" }, children: [] } } } } as never;
  const found = usedPresetTones({ pages: [page], blocks });
  assert.deepEqual([...found].sort(), ["glow", "tint"]);
  assert.deepEqual([...usedPresetTones({ pages: [{ ...page, sections: [{ type: "faq", props: { tone: "surface" } } as never] }], blocks: {} })], []);
});

test("usedPresetTones finds 'tint' for a first screen in «Απαλό χρώμα» (RS-UI-S24), and nothing for «Έντονο χρώμα»", () => {
  const page = structuredClone(HIS.pages[0]);
  const heroWith = (colorFill: string) => ({ type: "doctor-hero", props: { layout: "color-photo", colorFill } }) as never;
  page.sections = [heroWith("tint")];
  assert.deepEqual([...usedPresetTones({ pages: [page], blocks: {} })], ["tint"]);
  page.sections = [heroWith("strong")];
  assert.deepEqual([...usedPresetTones({ pages: [page], blocks: {} })], []);
});

test("his theme stylesheet is byte for byte what it was; a page with a preset adds only its variables", () => {
  const before = createReaders(HIS, { assertSample: false }).getThemeStyleSheet();
  assert.ok(!before.includes("--tone-"));
  const withPreset = structuredClone(HIS);
  const home = withPreset.pages.find((page) => page.slug === "home");
  const section = home?.sections.find((entry) => "type" in entry);
  assert.ok(section && "type" in section);
  section.props = { ...section.props, tone: "fade" };
  const after = createReaders(withPreset, { assertSample: false }).getThemeStyleSheet();
  assert.ok(after.startsWith(before));
  assert.match(after.slice(before.length), /^:root:root\{--tone-fade:color-mix\(in srgb, var\(--surface\) \d+%, var\(--background\)\)\}$/);
});

test("«Σύνθεση»: the preset backgrounds draw with the section classes and are offered on every look kit", () => {
  for (const tone of PRESET_TONES) {
    assert.equal(BACKGROUND[tone], `${toneClass(tone)} text-foreground`);
    for (const kit of THEME_KITS) {
      const tokens = kitTokens(kit);
      assert.equal(backgroundShortfall(tokens, tone), null, `${kit.id} ${tone}`);
      assert.equal(textColorShortfall(tokens, "muted", tone, false), null, `${kit.id} ${tone} muted`);
      assert.equal(textColorShortfall(tokens, "accent", tone, false), null, `${kit.id} ${tone} accent`);
    }
  }
});
