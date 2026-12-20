import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import doctorExample from "../../content/examples/doctor.content.json";
import { contrastRatio, validateThemeContrast } from "@/lib/contrast";
import { parseContent } from "@/lib/schema";
import { applyKit, KIT_GROUPS, kitById, kitOf, kitsByGroup, kitTokens, SEEDED_THEME_KITS, THEME_KITS, type ThemeKit } from "@/lib/theme-kits";
import { createRng, pickThemeKit, randomizeTheme } from "@/lib/variation";

/*
 * The built-in look kits (plan 34, DESIGN §10 "Operator addition 2026-09-30 (3)"): each one passes the editor's
 * contrast gate in both modes, keeps text on its accent buttons legible, and names only Google fonts that have the
 * Greek subset and the weights it loads — checked against the font data `next/font/google` validates its calls with.
 */

type FontData = Record<string, { weights: string[]; subsets: string[] }>;
const fontData = createRequire(import.meta.url)("next/dist/compiled/@next/font/dist/google/font-data.json") as FontData;

const theme = parseContent(doctorExample).theme;

test("there are seventy-nine kits, with unique ids, Greek names, light accents and font pairs", () => {
  assert.equal(THEME_KITS.length, 79);
  assert.equal(new Set(THEME_KITS.map((kit) => kit.id)).size, THEME_KITS.length);
  assert.equal(new Set(THEME_KITS.map((kit) => kit.name)).size, THEME_KITS.length);
  assert.equal(new Set(THEME_KITS.map((kit) => kit.light.accent)).size, THEME_KITS.length, "no two kits share an accent");
  assert.equal(new Set(THEME_KITS.map((kit) => `${kit.heading.family}/${kit.body.family}`)).size, THEME_KITS.length, "no two kits share a font pair");
  for (const kit of THEME_KITS) assert.match(kit.name, /[α-ωΑ-Ω]/, kit.id);
});

// Perceptual colour distance (Euclidean in OKLab, scaled by 100 so one unit is about a just-noticeable step).
function srgbChannelToLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function hexToOklab(hex: string): [number, number, number] {
  const [red, green, blue] = [1, 3, 5].map((start) => srgbChannelToLinear(parseInt(hex.slice(start, start + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function colorDistance(first: string, second: string): number {
  const [l1, a1, b1] = hexToOklab(first);
  const [l2, a2, b2] = hexToOklab(second);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2) * 100;
}

const MIN_ACCENT_DISTANCE = 4;

test("no two kits have near-identical accents (light and dark distance together at least 4 in OKLab)", () => {
  for (let first = 0; first < THEME_KITS.length; first++) {
    for (let second = first + 1; second < THEME_KITS.length; second++) {
      const a = THEME_KITS[first];
      const b = THEME_KITS[second];
      const distance = Math.hypot(colorDistance(a.light.accent, b.light.accent), colorDistance(a.dark.accent, b.dark.accent));
      assert.ok(distance >= MIN_ACCENT_DISTANCE, `${a.id} and ${b.id} look too alike: ${distance.toFixed(2)}`);
    }
  }
});

// The seven kits the seeds draw from (the original ten, minus lavender, coral and terracotta, which the Owner removed
// on 2026-11-13 with every red and purple kit). A seed picks `kits[n]` by position, so these ids and their order are
// the recipe of every «Παραλλαγή #n», quick-start seed, fixture and golden: new kits are only ever appended.
const ORIGINAL_KIT_IDS = ["gold", "sea", "sage", "graphite", "navy", "olive", "teal"];
// The 45 kits added from colorhunt's most popular palettes (RS-PAL-01 decision, RS-PAL-02 build), in colorhunt rank
// order: positions 35 to 79 of `THEME_KITS`, appended after the 34 that existed before.
const COLORHUNT_KIT_IDS = [
  "classic-blue",
  "latte",
  "harbour",
  "caramel",
  "fern",
  "spring-leaf",
  "dusty-blue",
  "cocoa",
  "royal-blue",
  "celadon",
  "fjord",
  "seaweed",
  "coastal",
  "seafoam",
  "ink-blue",
  "deep-sea",
  "juniper",
  "amber",
  "wheat",
  "twilight-blue",
  "reed",
  "sea-glass",
  "jade",
  "toffee",
  "mist-blue",
  "dusk-blue",
  "meadow",
  "teal-sand",
  "lapis",
  "cornflower",
  "mocha",
  "grass",
  "apricot-meadow",
  "kingfisher",
  "smoky-teal",
  "bottle-green",
  "linen-teal",
  "khaki",
  "deep-lake",
  "deep-teal",
  "citrus",
  "sandstone",
  "lime-sorbet",
  "ochre",
  "azure",
];
// What `randomizeTheme` gives for these seeds on the example doctor theme with seven kits (with ten kits, seeds 2 and
// 3 gave coral and seed 77 gave terracotta; the other six picks happen to be the same).
const SEEDED_PICKS: Readonly<Record<number, string>> = { 1: "navy", 2: "olive", 3: "olive", 7: "gold", 42: "navy", 77: "sage", 1234: "gold", 4321: "gold", 99999: "teal" };

test("the 45 colorhunt kits are appended in order after the 34 earlier kits", () => {
  assert.equal(COLORHUNT_KIT_IDS.length, 45);
  assert.deepEqual(THEME_KITS.slice(34).map((kit) => kit.id), COLORHUNT_KIT_IDS);
  assert.equal(THEME_KITS.length, 34 + COLORHUNT_KIT_IDS.length);
});

test("seeded picks draw from the seven original kits and give the kits pinned here", () => {
  assert.deepEqual(THEME_KITS.slice(0, ORIGINAL_KIT_IDS.length).map((kit) => kit.id), ORIGINAL_KIT_IDS, "the first seven never move");
  assert.deepEqual(SEEDED_THEME_KITS.map((kit) => kit.id), ORIGINAL_KIT_IDS);
  for (const [seed, id] of Object.entries(SEEDED_PICKS)) {
    assert.equal(kitOf(randomizeTheme(theme, SEEDED_THEME_KITS, createRng(Number(seed))))?.id, id, `seed ${seed}`);
  }
});

// Kits the Owner removed (no red or purple look). A site stores its colours and fonts in its own content, so one made
// with such a kit must go on loading and editing: its colours simply match no kit any more.
const REMOVED_KITS: readonly ThemeKit[] = [
  {
    id: "lavender",
    name: "Λεβάντα",
    group: "neutral",
    light: { background: "#f8f6fb", surface: "#eeeaf5", subtle: "#e2dcee", foreground: "#211b2e", muted: "#574e69", accent: "#5b3f8f", accentSoft: "#6d4fa8", onAccent: "#ffffff", destructive: "#b3261e" },
    dark: { background: "#14111b", surface: "#1d1926", subtle: "#2a2436", foreground: "#ece8f4", muted: "#aea5c2", accent: "#b9a0ea", accentSoft: "#ccb9f0", onAccent: "#14111b", destructive: "#f2876f" },
    heading: { family: "Piazzolla", serif: true, weights: [400, 700] },
    body: { family: "Commissioner", serif: false, weights: [300, 400, 500, 700] },
  },
  {
    id: "coral",
    name: "Κοραλλί",
    group: "warm",
    light: { background: "#fff8f5", surface: "#fbeae3", subtle: "#f4dcd2", foreground: "#2b1712", muted: "#6d4f47", accent: "#a63b25", accentSoft: "#bf4a31", onAccent: "#ffffff", destructive: "#9b1c1c" },
    dark: { background: "#1b1210", surface: "#261916", subtle: "#352420", foreground: "#f7e9e4", muted: "#c9aaa1", accent: "#f0937d", accentSoft: "#f4ad9c", onAccent: "#1b1210", destructive: "#ff8a8a" },
    heading: { family: "Alegreya", serif: true, weights: [400, 700] },
    body: { family: "Alegreya Sans", serif: false, weights: [300, 400, 500, 700] },
  },
  {
    id: "terracotta",
    name: "Τερακότα",
    group: "warm",
    light: { background: "#fbf6f2", surface: "#f3e9e1", subtle: "#eadbd0", foreground: "#2a1a12", muted: "#6a5045", accent: "#9c4a26", accentSoft: "#b4592f", onAccent: "#ffffff", destructive: "#b3261e" },
    dark: { background: "#1a110d", surface: "#241812", subtle: "#33231b", foreground: "#f4e8e0", muted: "#c2a596", accent: "#e39a73", accentSoft: "#ecb293", onAccent: "#1a110d", destructive: "#f2876f" },
    heading: { family: "Noto Serif", serif: true, weights: [400, 700] },
    body: { family: "Noto Sans", serif: false, weights: [300, 400, 500, 700] },
  },
];

test("a site made with a removed kit still loads and edits: it keeps its colours and fonts and matches no kit", () => {
  for (const removed of REMOVED_KITS) {
    assert.equal(kitById(removed.id), undefined, `${removed.id} is gone from the list`);
    const stored = applyKit(theme, removed);
    const reloaded = parseContent({ ...doctorExample, theme: stored }).theme;
    assert.deepEqual(reloaded.tokens, stored.tokens, `${removed.id}: the colours load as stored`);
    assert.deepEqual(reloaded.fonts, stored.fonts, `${removed.id}: the fonts load as stored`);
    assert.equal(kitOf(reloaded), undefined, `${removed.id}: no kit is shown as selected`);
    assert.deepEqual(validateThemeContrast(kitTokens(removed)), [], `${removed.id}: the stored colours still pass the gate`);
    // «Τυχαία εμφάνιση» and applying a kit from the list work on it as on any custom theme.
    const next = pickThemeKit(reloaded, THEME_KITS, createRng(5));
    assert.ok(next, `${removed.id}: a random kit is chosen`);
    assert.equal(kitOf(applyKit(reloaded, next))?.id, next.id);
  }
});

test("no kit is red or purple: the removed ones and the purple family are gone", () => {
  const removedIds = ["lavender", "coral", "terracotta", "plum", "burgundy", "rose", "mauve", "orchid", "raspberry", "lilac", "fog", "blush", "cinnamon", "clay", "peach", "hc-red"];
  for (const id of removedIds) assert.equal(kitById(id), undefined, id);
  assert.ok(!KIT_GROUPS.some((group) => (group.id as string) === "plum"), "the purple family is gone");
});

/** HSL hue (degrees) and saturation (0-1) of a #rrggbb colour. */
function hueAndSaturation(hex: string): { hue: number; saturation: number } {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const spread = max - min;
  if (spread === 0) return { hue: 0, saturation: 0 };
  const lightness = (max + min) / 2;
  const saturation = spread / (1 - Math.abs(2 * lightness - 1));
  const sector = max === red ? ((green - blue) / spread + 6) % 6 : max === green ? (blue - red) / spread + 2 : (red - green) / spread + 4;
  return { hue: sector * 60, saturation };
}

/** Red, pink and purple accents sit outside this hue band (degrees); greys below the saturation floor have no hue to judge. */
const ALLOWED_HUE_MIN = 20;
const ALLOWED_HUE_MAX = 260;
const HUE_SATURATION_FLOOR = 0.15;

test("no kit is red or purple: every coloured accent's hue is between orange and blue-violet", () => {
  for (const kit of THEME_KITS) {
    for (const mode of ["light", "dark"] as const) {
      for (const role of ["accent", "accentSoft"] as const) {
        const colour = kit[mode][role];
        const { hue, saturation } = hueAndSaturation(colour);
        if (saturation < HUE_SATURATION_FLOOR) continue;
        assert.ok(hue >= ALLOWED_HUE_MIN && hue <= ALLOWED_HUE_MAX, `${kit.id} ${mode} ${role} ${colour}: hue ${hue.toFixed(0)}°`);
      }
    }
  }
});

test("every kit sits in one colour family, and the families list every kit once", () => {
  const groups = kitsByGroup();
  assert.equal(groups.length, KIT_GROUPS.length, "every family has kits");
  assert.deepEqual(groups.flatMap((entry) => entry.kits.map((kit) => kit.id)).sort(), THEME_KITS.map((kit) => kit.id).sort());
  for (const { group, kits } of groups) {
    assert.match(group.name, /[α-ωΑ-Ω]/, group.id);
    for (const kit of kits) assert.equal(kit.group, group.id, kit.id);
  }
  assert.deepEqual(kitsByGroup([]), []);
});

test("every light palette is light and every dark palette is dark, not the light one turned over", () => {
  for (const kit of THEME_KITS) {
    for (const ground of [kit.light.background, kit.light.surface]) assert.ok(contrastRatio(ground, "#ffffff") <= 1.25, `${kit.id}: light ${ground}`);
    for (const ground of [kit.dark.background, kit.dark.surface]) assert.ok(contrastRatio(ground, "#000000") <= 1.5, `${kit.id}: dark ${ground}`);
    assert.notEqual(kit.dark.accent, kit.light.accent, kit.id);
  }
});

test("the high-contrast kits read at 7:1 or better in both modes", () => {
  const kits = THEME_KITS.filter((kit) => kit.group === "contrast");
  assert.ok(kits.length >= 2);
  for (const kit of kits) {
    for (const mode of [kit.light, kit.dark]) {
      for (const ground of [mode.background, mode.surface]) {
        for (const text of [mode.foreground, mode.muted, mode.accent]) assert.ok(contrastRatio(text, ground) >= 7, `${kit.id}: ${text} on ${ground}`);
      }
      assert.ok(contrastRatio(mode.onAccent, mode.accent) >= 7, `${kit.id}: text on the accent`);
    }
  }
});

test("every kit passes the contrast gate in both modes", () => {
  for (const kit of THEME_KITS) {
    assert.deepEqual(validateThemeContrast(kitTokens(kit)), [], kit.id);
  }
});

test("text on a kit's accent buttons reads at 4.5:1 in both modes", () => {
  for (const kit of THEME_KITS) {
    for (const mode of [kit.light, kit.dark]) {
      const ratio = contrastRatio(mode.onAccent, mode.accent);
      assert.ok(ratio >= 4.5, `${kit.id}: ${ratio.toFixed(2)}:1`);
    }
  }
});

test("every kit font is a Google family with the Greek subset and the weights it loads", () => {
  for (const kit of THEME_KITS) {
    for (const font of [kit.heading, kit.body]) {
      const data = fontData[font.family];
      assert.ok(data, `${kit.id}: ${font.family} is not a Google family`);
      assert.ok(data.subsets.includes("greek"), `${kit.id}: ${font.family} has no Greek subset`);
      for (const weight of font.weights) assert.ok(data.weights.includes(String(weight)), `${kit.id}: ${font.family} has no weight ${weight}`);
    }
  }
});

test("applying a kit sets its tokens and fonts, keeps everything else, and the result still parses", () => {
  const custom = { ...theme, tokens: { ...theme.tokens, "--radius": { light: "0.5rem", dark: "0.5rem" } } };
  for (const kit of THEME_KITS) {
    const next = applyKit(custom, kit);
    assert.deepEqual(next.textStyles, custom.textStyles, kit.id);
    assert.equal(next.baseFontSize, custom.baseFontSize, kit.id);
    assert.deepEqual(next.tokens["--radius"], { light: "0.5rem", dark: "0.5rem" }, `${kit.id}: other tokens stay`);
    assert.equal(next.fonts.heading.family, kit.heading.family);
    assert.equal(next.fonts.body.family, kit.body.family);
    assert.doesNotThrow(() => parseContent({ ...doctorExample, theme: next }), kit.id);
  }
});

test("kitOf recognises the kit a theme shows, and no kit on the example's own theme", () => {
  assert.equal(kitOf(theme), undefined);
  for (const kit of THEME_KITS) assert.equal(kitOf(applyKit(theme, kit))?.id, kit.id);
  assert.equal(kitById("sea")?.name, "Θαλασσί");
  assert.equal(kitById("nope"), undefined);
});
