import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { bandPositions, hasSectionRenderer, SectionRenderer, type SectionEditorMarks, type SectionSlotProps } from "@/components/sections";
import { leavingNumber, typingNumber } from "@/lib/number-draft";
import { SectionLookEditor } from "@/app/admin/section-look-editor";
import { renderStars } from "@/components/parts/review-parts";
import { ServiceDetail } from "@/components/services/service-detail";
import { bandFrameClass, legalBandFrame, pageFrameClass } from "@/lib/page-rules";
import { serviceDetailProps } from "@/lib/service-detail-props";
import { toneClass } from "@/lib/tone";
import { clampLoadTiming, numberDefault } from "@/lib/animation/edit";
import { animationProblems } from "@/lib/animation/checks";
import { sectionWrapperMotion } from "@/lib/animation/resolve";
import { DURATION, ENTER_IN, ENTER_LOAD, ENTER_OUT, enterPlayRules, FOLLOW_ITEM, FOLLOW_RANGE, FOLLOW_TIMELINE, followRules } from "@/lib/animation/css-enter";
import { ROOT } from "@/lib/animation/css-selectors";
import { BASE_CSS_TEXT } from "@/lib/base-palette";
import { resolveSections, visibleSectionIndices, type ResolvedSection } from "@/lib/content-resolve";
import { bandColorValue, contrastRatio, darkenedText, mixInOklab, NORMAL_TEXT_MINIMUM, resolvePalette, stopsShortfall, tintTextColors, validateThemeContrast } from "@/lib/contrast";
import { readStoredTheme } from "@/lib/editor-style";
import { ENTER_EXTRA_MAX, isEnterExtra, MOTION_VALUES, motionStyleSheet, resolveEnterExtra, withEnterExtra } from "@/lib/motion";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { FOCUS_ZONES, focusOpacity, readFocusNumbers, zoneDistance } from "@/lib/section-focus";
import { heroBackdropStyleSheet } from "@/lib/hero-backdrop";
import {
  BLEND_BOOK_SPACE,
  BLEND_FRACTIONS,
  BLEND_LENGTH_RANGE,
  BLEND_REACH,
  effectiveFocusFloor,
  effectiveFocusReach,
  FOCUS_FLOOR_RANGE,
  FOCUS_REACH_RANGE,
  resolveBlendLength,
  resolveFocusFloor,
  resolveFocusReach,
  resolveSectionBackground,
  resolveTintAmount,
  TINT_PERCENT_RANGE,
  withBlendLength,
  withFocusFloor,
  withFocusReach,
  withTintPercent,
  withTintStrength,
  BOOK_BAND_CLASS,
  bookBandClass,
  DEFAULT_SECTION_BACKGROUND,
  FOCUS_BLOCK_SELECTOR,
  FOCUS_LOAD_GUARD_SHARE,
  FOCUS_MIN_OPACITY,
  FOCUS_NOSCRIPT_CSS,
  FOCUS_STRENGTHS,
  FOCUS_STRONG_MIN_OPACITY,
  HERO_VEIL_ASSUMED,
  resolveFocusStrength,
  resolveTintStrength,
  SECTION_BAND_COLORS,
  SECTION_BAND_EDGES,
  SHEET_OVERLAP,
  SHEET_RADIUS,
  sectionLookAttributes,
  sectionLookStyleSheet,
  TINT_BRAND_VARIABLE,
  TINT_COLOR,
  TINT_PERCENTS,
  TINT_STRENGTHS,
  withBandColor,
  withFocusStrength,
  withSectionBackground,
  withSectionFocus,
  type SectionBackground,
  type SectionLookTheme,
} from "@/lib/section-look";
import { sectionKey } from "@/lib/section-keys";
import { DEVICE_QUERIES, FOCUS_JOIN_NAMES } from "@/lib/animation/css-selectors";
import { SITE_HEADER_HEIGHT_VARIABLE } from "@/lib/site-header-height";
import { kitTokens, THEME_KITS } from "@/lib/theme-kits";
import { BLEND_STEPS } from "@/lib/test-fixtures/blend-steps";
import { renderPreview } from "@/lib/test-fixtures/preview-canvas";
import { lookStyleSheet } from "@/lib/theme";
import el from "@/messages/el.json";

/*
 * RS-SITE-LOOK-01: the sections' bands (`theme.sections.background`), the focus (`theme.sections.focus`) and the extra entrance
 * time (`theme.motion.enterExtra`): the schema, nothing written when unset, the CSS and markup when set, the text contrast on every
 * allowed band colour in every look kit, the one place the duration is added, and the script's choice of section.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DOCTOR = parseContent(JSON.parse(readFileSync(join(HERE, "..", "..", "content", "examples", "doctor.content.json"), "utf8")));
const HIS = parseContent(JSON.parse(readFileSync(join(HERE, "test-fixtures", "dr-deigmatias", "content.json"), "utf8")));
const FIXED_NOW = Date.UTC(2026, 8, 29, 12, 0, 0);

/** Every word the three settings write into a page or its stylesheet; none may appear for a site that sets nothing. */
const MARKERS = ["section-band", "data-band", "data-focus", "--motion-enter", "prefers-reduced-motion:no-preference"];

const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;

function readersOf(doc: Content) {
  return createReaders(doc, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW });
}

function renderPage(doc: Content, slug: string, editor?: SectionEditorMarks): string {
  const readers = readersOf(doc);
  const page = readers.getPage(slug, "el");
  assert.ok(page, slug);
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections: page.sections, locale: "el", readers, editor })));
}

function changed(doc: Content, change: (copy: Content) => void): Content {
  const copy = structuredClone(doc);
  change(copy);
  return copy;
}

const WITH_LOOK = changed(DOCTOR, (copy) => {
  copy.theme.sections = { background: { pattern: "alternate", colors: ["background", "surface"], edge: "soft" }, focus: "fadeBlur" };
});

/* ---- the schema ---- */

test("the schema accepts the three settings and refuses what is not a keyword, a colour, a count or a step", () => {
  const parse = (change: (copy: Content) => void) => parseContent(changed(DOCTOR, change));
  assert.doesNotThrow(() => parse((copy) => (copy.theme.sections = { background: { pattern: "flow", colors: ["background", "surface", "muted"], edge: "hard" }, focus: "fade" })));
  for (const focusStrength of FOCUS_STRENGTHS) assert.doesNotThrow(() => parse((copy) => (copy.theme.sections = { focus: "fade", focusStrength })), focusStrength);
  for (const tint of TINT_STRENGTHS) assert.doesNotThrow(() => parse((copy) => (copy.theme.sections = { background: { pattern: "alternate", colors: ["background", "tint"], edge: "soft", tint } })), tint);
  assert.doesNotThrow(() => parse((copy) => (copy.theme.motion = { enterExtra: 350 })));
  assert.doesNotThrow(() => parse((copy) => (copy.theme.motion = { enterExtra: 0 })));
  const refused: [string, (copy: Content) => void][] = [
    ["pattern", (copy) => (copy.theme.sections = { background: { pattern: "stripes" as "flow", colors: ["background"], edge: "soft" } })],
    ["edge", (copy) => (copy.theme.sections = { background: { pattern: "flow", colors: ["background"], edge: "wavy" as "soft" } })],
    ["no colour", (copy) => (copy.theme.sections = { background: { pattern: "flow", colors: [], edge: "soft" } })],
    ["four colours", (copy) => (copy.theme.sections = { background: { pattern: "flow", colors: ["background", "surface", "muted", "secondary"], edge: "soft" } })],
    ["a colour that is not allowed", (copy) => (copy.theme.sections = { background: { pattern: "flow", colors: ["gold" as "muted"], edge: "soft" } })],
    ["missing edge", (copy) => (copy.theme.sections = { background: { pattern: "flow", colors: ["muted"] } as SectionBackground })],
    ["tint strength", (copy) => (copy.theme.sections = { background: { pattern: "alternate", colors: ["tint"], edge: "soft", tint: "bold" as "soft" } })],
    ["focus", (copy) => (copy.theme.sections = { focus: "shake" as "fade" })],
    ["focus strength", (copy) => (copy.theme.sections = { focus: "fade", focusStrength: "extreme" as "soft" })],
    ["enterExtra off the step", (copy) => (copy.theme.motion = { enterExtra: 120 })],
    ["enterExtra above the maximum", (copy) => (copy.theme.motion = { enterExtra: 1050 })],
    ["enterExtra negative", (copy) => (copy.theme.motion = { enterExtra: -50 })],
    ["enterExtra fractional", (copy) => (copy.theme.motion = { enterExtra: 50.5 })],
  ];
  for (const [name, change] of refused) assert.throws(() => parse(change), `${name} is refused`);
});

test("the editor's reader of a stored theme gives the schema's verdicts for the new keys", () => {
  const base = { tokens: {}, fonts: {}, textStyles: {}, baseFontSize: null };
  const accepted = readStoredTheme({ ...base, sections: { background: { pattern: "alternate", colors: ["muted"], edge: "hard" }, focus: "fade" }, motion: { enterExtra: 250, level: "calm" } });
  assert.deepEqual(accepted?.sections, { focus: "fade", background: { pattern: "alternate", colors: ["muted"], edge: "hard" } });
  assert.deepEqual(accepted?.motion, { level: "calm", enterExtra: 250 });
  assert.equal(readStoredTheme({ ...base, sections: { focus: "shake" } }), null);
  assert.equal(readStoredTheme({ ...base, sections: { background: { pattern: "flow", colors: ["gold"], edge: "soft" } } }), null);
  assert.equal(readStoredTheme({ ...base, motion: { enterExtra: 125 } }), null);
  assert.deepEqual(readStoredTheme({ ...base, sections: { background: { pattern: "alternate", colors: ["tint"], edge: "soft", tint: "strong" } } })?.sections?.background?.tint, "strong");
  assert.equal(readStoredTheme({ ...base, sections: { background: { pattern: "alternate", colors: ["tint"], edge: "soft", tint: "bold" } } }), null);
  assert.equal(readStoredTheme({ ...base, sections: { focus: "fade", focusStrength: "strong" } })?.sections?.focusStrength, "strong");
  assert.equal(readStoredTheme({ ...base, sections: { focus: "fade", focusStrength: "extreme" } }), null);
  assert.equal(readStoredTheme({ ...base, sections: { focus: "fade" } })?.sections?.focusStrength, undefined, "nothing is added for a site that never chose");
  assert.equal(readStoredTheme(base)?.sections, undefined);
});

/* ---- unset: nothing is written ---- */

test("a site that sets none of the three writes no wrapper, attribute, class or CSS in any page or in its stylesheet", () => {
  assert.equal(DOCTOR.theme.sections, undefined);
  assert.equal(DOCTOR.theme.motion?.enterExtra, undefined);
  const readers = readersOf(DOCTOR);
  const styles = readers.getThemeStyleSheet();
  for (const marker of MARKERS) assert.ok(!styles.includes(marker), `the stylesheet holds ${marker}`);
  for (const page of DOCTOR.pages) {
    const html = renderPage(DOCTOR, page.slug);
    for (const marker of MARKERS) assert.ok(!html.includes(marker), `${page.slug} holds ${marker}`);
  }
  assert.equal(sectionLookStyleSheet({}), "");
  assert.equal(sectionLookAttributes({}, 0), null);
  assert.equal(sectionLookAttributes({ sections: {} }, 3), null);
  assert.equal(motionStyleSheet({ motion: {} }), "");
  assert.equal(motionStyleSheet({}), "");
});

test("an invalid stored value (a document that skipped validation) is as good as none", () => {
  const broken = { sections: { background: { pattern: "flow", colors: [], edge: "soft" }, focus: "shake" } } as never;
  assert.equal(sectionLookStyleSheet(broken), "");
  assert.equal(sectionLookAttributes(broken, 0), null);
  assert.equal(resolveEnterExtra({ motion: { enterExtra: 77 } }), 0);
});

/* ---- the band and the focus when set ---- */

/**
 * How far the visible part of a block is from the middle of the visible area, in pixels: 0 when the part covers the middle (so a
 * tall block crossing it is 0 whatever its height), else the gap from the middle to the part's nearest edge. A block with no
 * visible part is half the area away (the farthest). `top` and `bottom` are the block's edges in window coordinates; the area is
 * the window from `topInset` (the header's bottom edge) to `viewportHeight`. The exact geometry the script's steps (`zoneDistance`) approximate.
 */
function focusDistance(top: number, bottom: number, viewportHeight: number, topInset = 0): number {
  const areaHeight = viewportHeight - topInset;
  const middle = topInset + areaHeight / 2;
  const visibleTop = Math.max(top, topInset);
  const visibleBottom = Math.min(bottom, viewportHeight);
  if (areaHeight <= 0 || visibleTop >= visibleBottom) return Math.max(areaHeight / 2, 0);
  if (visibleTop > middle) return visibleTop - middle;
  if (visibleBottom < middle) return middle - visibleBottom;
  return 0;
}

/** The Owner's smoothstep, written again here: the test does not borrow the code's. */
const SMOOTHSTEP = (x: number) => x * x * (3 - 2 * x);
/** `[percent, position]` of every stop of a gradient written as `color-mix(in oklab,<toward> P%,<base>) Q%`; the end stops that are a plain colour read as 0 or 100. */
function easedStops(gradient: string, toward: string, base: string): [number, number][] {
  const stops: [number, number][] = [];
  const mixStop = new RegExp(`color-mix\\(in oklab,${toward.replace(/[()]/g, "\\$&")} ([0-9.]+)%,${base.replace(/[()]/g, "\\$&")}\\) ([0-9.]+)%`, "g");
  for (const match of gradient.matchAll(mixStop)) stops.push([Number(match[1]), Number(match[2])]);
  return stops;
}

test("alternate soft (blend across the edge): one smoothstep over both reaches, nine oklab stops per half, the halves meeting at the 50/50 mix with the same slope", () => {
  const css = sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["background", "surface"], edge: "soft" } } });
  assert.ok(css.includes(":root:root .section-band{display:flow-root}"));
  assert.ok(css.includes(":root:root .section-band:not([data-band-first]){margin-top:-1px}"), "each band overlaps the one above by a pixel: no hairline on a fractional pixel");
  // Each band names its own colour, the colour above and the colour below; the layers (written once) read them.
  assert.ok(css.includes('[data-band="0"]{background-color:var(--background);--blend-own:var(--background);--blend-top:var(--surface);--blend-bottom:var(--surface)}'));
  assert.ok(css.includes('[data-band="1"]{background-color:var(--surface);--blend-own:var(--surface);--blend-top:var(--background);--blend-bottom:var(--background)}'));
  assert.equal(BLEND_REACH, "min(180px,45%,24svh)", "180 px, never more than 45% of the band, never more than 24% of the window (a phone held sideways)");
  assert.equal(BLEND_STEPS, 8);
  assert.deepEqual([...BLEND_FRACTIONS], Array.from({ length: BLEND_STEPS + 1 }, (_value, step) => step / BLEND_STEPS), "the stop positions are written out (no top-level call for the bundle) and follow BLEND_STEPS");
  const layers = css.match(/:root:root \.section-band\{--blend-bottom-layer:(.*?);background-image:(.*?),var\(--blend-bottom-layer\);background-size:100% min\(180px,45%,24svh\),100% min\(180px,45%,24svh\);background-position:top,bottom;background-repeat:no-repeat\}/);
  assert.ok(layers, "the layers are written once, for every band; the bottom one is a variable a band may replace");
  const top = layers?.[2] ?? "";
  const bottom = (layers?.[1] ?? "").replace("linear-gradient(to bottom,var(--blend-own) 0%", "");
  const above = easedStops(top, "var(--blend-own)", "var(--blend-top)");
  const below = easedStops(bottom, "var(--blend-bottom)", "var(--blend-own)");
  // The upper band draws the first half of the curve (shares 0 to 50%), the lower one the second half (50% to 100%).
  assert.equal(below.length, BLEND_STEPS, "the outer stop is the plain colour, the others a mix");
  assert.equal(above.length, BLEND_STEPS, "the inner stop is the plain colour, the others a mix");
  below.forEach(([percent, position], index) => {
    const fraction = (index + 1) / BLEND_STEPS;
    assert.ok(Math.abs(percent - 100 * SMOOTHSTEP(fraction / 2)) <= 0.05, `bottom stop ${index + 1}: ${percent}`);
    assert.ok(Math.abs(position - 100 * fraction) <= 0.01);
  });
  above.forEach(([percent, position], index) => {
    const fraction = index / BLEND_STEPS;
    assert.ok(Math.abs(percent - 100 * SMOOTHSTEP(0.5 + fraction / 2)) <= 0.05, `top stop ${index}: ${percent}`);
    assert.ok(Math.abs(position - 100 * fraction) <= 0.01);
  });
  assert.equal(below[below.length - 1][0], 50, "the bottom ends in the 50/50 mix");
  assert.equal(above[0][0], 50, "the top starts from the same mix");
  assert.ok(top.endsWith("var(--blend-own) 100%)") && bottom.includes("var(--blend-bottom)"));
  // Same slope on both sides of the boundary (the curve is symmetric), and no step of the curve is steeper than 1.5 times a straight line's.
  const lastBottomStep = below[below.length - 1][0] - below[below.length - 2][0];
  const firstTopStep = above[1][0] - above[0][0];
  assert.ok(Math.abs(lastBottomStep - firstTopStep) <= 0.1, `slopes at the boundary: ${lastBottomStep} / ${firstTopStep}`);
  assert.ok(lastBottomStep <= (1.5 * 50) / BLEND_STEPS + 0.1);
  // First band: no top fade (its top variable is its own colour); last band: the bottom blends into the footer's colour.
  assert.ok(css.includes(':root:root .section-band[data-band="0"][data-band-first]{--blend-top:var(--background)}'));
  assert.ok(css.includes(':root:root .section-band[data-band="1"][data-band-last]{--blend-bottom:var(--surface)}'), "a last band in the footer's colour ends in it");
  assert.ok(css.includes(':root:root .section-band[data-band="0"][data-band-last]{--blend-bottom:var(--surface)}'));
  assert.ok(!css.includes("data-focus") && !css.includes("6rem"));
});

test("alternate soft: a section's own background fades its top and bottom edges by the same reach (a mask on the background layer only), the first has no top fade, the footer's top starts from the last band's mix", () => {
  const css = sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["background", "surface"], edge: "soft" } } });
  assert.ok(css.includes(":root:root .section-band{--blend-top-alpha:0;--blend-mask:linear-gradient(to bottom,rgba(0,0,0,var(--blend-top-alpha)) 0,"));
  assert.ok(css.includes("}:root:root .section-band[data-band-under-header]{--blend-top-alpha:1}"));
  // The mask is one variable, eased at both ends: the top rises from the variable over the second half of the curve, the bottom fades along the whole of it.
  const mask = css.match(/--blend-mask:(linear-gradient\(to bottom,.*?\));--blend-mask-photo:/)?.[1] ?? "";
  assert.equal(mask.split("rgba(0,0,0,").length - 1, 2 * (BLEND_STEPS + 1), "nine stops at the top, nine at the bottom");
  const bottomAlphas = [...mask.matchAll(/rgba\(0,0,0,([0-9.]+)\) (?:calc\(100% - |100%)/g)].map((match) => Number(match[1]));
  assert.equal(bottomAlphas.length, BLEND_STEPS + 1);
  bottomAlphas.forEach((alpha, step) => assert.ok(Math.abs(alpha - (1 - SMOOTHSTEP(step / BLEND_STEPS))) <= 0.001, `bottom alpha ${step}: ${alpha}`));
  assert.equal(bottomAlphas[0], 1);
  assert.equal(bottomAlphas[BLEND_STEPS], 0, "the layer is gone at the band's bottom edge");
  assert.ok(css.includes("-webkit-mask-image:var(--blend-mask);mask-image:var(--blend-mask)"));
  // The hero's photo and its veil are faded by two masks; the photo's is balanced against the veil's so that together they fade exactly as the veiled photo would
  // (a veil at 62% in the balance: photo alpha = t(1-v)/(1-vt)), instead of dipping on the way.
  const photoMask = css.match(/--blend-mask-photo:(linear-gradient\(to bottom,.*?\))\}/)?.[1] ?? "";
  const photoBottom = [...photoMask.matchAll(/rgba\(0,0,0,([0-9.]+)\) (?:calc\(100% - |100%)/g)].map((match) => Number(match[1]));
  assert.equal(photoBottom.length, BLEND_STEPS + 1);
  photoBottom.forEach((alpha, step) => {
    const veil = 1 - SMOOTHSTEP(step / BLEND_STEPS);
    assert.ok(Math.abs(alpha - (veil * (1 - HERO_VEIL_ASSUMED)) / (1 - HERO_VEIL_ASSUMED * veil)) <= 0.001, `photo alpha ${step}: ${alpha}`);
    assert.ok(alpha <= veil + 1e-9, "the photo fades no later than its veil");
  });
  assert.ok(/section>picture>img\[style\*="absolute"\][^{]*\{-webkit-mask-image:var\(--blend-mask-photo\)/.test(css), "the photo takes the balanced mask");
  assert.ok(/section>div\[aria-hidden="true"\]\[class\*="inset-0"\]\{-webkit-mask-image:var\(--blend-mask\);/.test(css), "the veil takes the plain mask");
  // A band that holds a background of its own shows the NEXT band's colour flat under the faded layer (no lighter plateau), and the next band starts flat.
  const owned = css.match(/:root:root \.section-band:has\(([^{]*?)\)\{background-image:(linear-gradient\(to bottom,color-mix\(in oklab,var\(--blend-top\) 50%,var\(--blend-own\)\),color-mix\(in oklab,var\(--blend-top\) 50%,var\(--blend-own\)\)\)),(linear-gradient\(to bottom,var\(--blend-bottom\),var\(--blend-bottom\)\))\}/);
  assert.ok(owned, "the band with a background of its own: flat boundary colour above, flat next colour below");
  assert.ok(owned?.[1].includes('section>picture>img[style*="absolute"]') && owned[1].includes('section[data-hero-layout="centered"]') && owned[1].includes('section[class*="--tone-fade"]'));
  // An inset custom root (a card inside its own margins, `part-classes.ts`) keeps the eased layers under it: it is in neither the flat-layer list nor the next band's rule.
  for (const inset of ["section.bg-surface", "section.bg-background", "section.bg-muted", "section.bg-gold"]) assert.ok(!owned?.[1].includes(inset), `${inset} is not a flat-layer trigger`);
  assert.ok(css.includes(")+.section-band{--blend-top:var(--blend-own)}"), "the band after it starts flat in its own colour");
  const nextRule = css.match(/:root:root \.section-band:has\(([^{]*?)\)\+\.section-band\{--blend-top:var\(--blend-own\)\}/)?.[1] ?? "";
  assert.equal(nextRule, owned?.[1], "the next band's rule asks the same question as the flat layers");
  for (const inset of ["section.bg-surface", "section.bg-background", "section.bg-muted", "section.bg-gold"]) assert.ok(!nextRule.includes(inset), `${inset} does not start the next band flat`);
  // The tones and the hero move their colour to a masked ::before; the hero's photo and veil carry the mask themselves.
  // The «surface» tone (exactly `class="bg-surface"`, tone.ts) spans the band: it is a flat-layer trigger and starts the next band flat.
  assert.ok(owned?.[1].includes('section[class="bg-surface"]') && nextRule.includes('section[class="bg-surface"]'), "the surface tone is full width");
  for (const owner of ['section[class="bg-surface"]', "section.bg-surface", "section.bg-background", "section.bg-muted", "section.bg-gold", 'section[class*="--tone-tint"]', 'section[class*="--tone-fade"]', 'section[class*="--tone-glow"]', 'section[data-hero-layout="centered"]', 'section[data-hero-layout="full-bleed"]']) {
    assert.ok(css.includes(`.section-band ${owner}::before{content:""`), owner);
  }
  assert.ok(css.includes('.section-band section>picture>img[style*="absolute"],:root:root .section-band section>img[style*="absolute"]{-webkit-mask-image'));
  assert.ok(css.includes(':root:root .section-band section>div[aria-hidden="true"][class*="inset-0"]{-webkit-mask-image'));
  // The photo matches with either spelling of its style (server `position:absolute`, React in the browser `position: absolute;`).
  const photoSelector = css.match(/section>img\[style\*="([^"]+)"\]/)?.[1] ?? "";
  assert.ok(photoSelector !== "" && 'position: absolute;top:0'.includes(photoSelector) && "position:absolute;top:0".includes(photoSelector), "the photo selector holds for both spellings");
  assert.ok(css.includes('section.bg-muted::before{content:"";position:absolute;inset:0;z-index:-100;pointer-events:none;border-radius:inherit;'), "the colour layer keeps the section's rounded corners");
  assert.ok(!/section\.bg-surface\s*\{[^}]*mask/.test(css), "the section itself is never masked: its text and images stay whole");
  // The footer's top is the second half of the same curve, from the last band's colour (set once on the body) into its own.
  assert.ok(css.includes('body:has(.section-band[data-band="0"][data-band-last]){--blend-last:var(--background)}'));
  assert.ok(css.includes('body:has(.section-band[data-band="1"][data-band-last]){--blend-last:var(--surface)}'));
  const footer = css.match(/footer\.bg-surface::before\{content:"";position:absolute;inset:-1px 0 0;z-index:-1;pointer-events:none;background-color:var\(--surface\);background-image:(linear-gradient\(to bottom,.*?\))\}/)?.[1] ?? "";
  const footerShares = [...footer.matchAll(/color-mix\(in oklab,var\(--surface\) ([0-9.]+)%,var\(--blend-last\)\)/g)].map((match) => Number(match[1]));
  assert.equal(footerShares.length, BLEND_STEPS);
  footerShares.forEach((share, step) => assert.ok(Math.abs(share - 100 * SMOOTHSTEP(0.5 + step / BLEND_STEPS / 2)) <= 0.05, `footer stop ${step}: ${share}`));
  assert.equal(footerShares[0], 50, "it starts at the colour the last band's bottom ended in");
  assert.ok(footer.endsWith("var(--surface) min(180px,45%,24svh))"), "and ends in the footer's own colour");
  // A last band whose own background already faded into the footer's colour leaves the footer's top flat.
  assert.ok(css.includes("footer.bg-surface::before{background-image:none}"));
  // The frame's padding shows no strip of page colour above the first band or under the last.
  assert.ok(css.includes(":root:root main:has(.section-band[data-band-last]){padding-bottom:0}"));
  assert.ok(css.includes('main:has(.section-band[data-band-first][data-band="0"]){background-color:var(--background)}'));
  // Hard edges and the flow keep their lines and their own backgrounds.
  for (const edge of ["hard"] as const) assert.ok(!sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["background", "surface"], edge } } }).includes("mask-image"));
  assert.ok(!sectionLookStyleSheet({ sections: { background: { pattern: "flow", colors: ["background", "surface"], edge: "soft" } } }).includes("mask-image"));
});

test("alternate hard: a solid colour per slot and nothing that fades; one colour is a plain band whatever the edge, blending only into the footer", () => {
  const hard = sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["background", "muted", "surface"], edge: "hard" } } });
  assert.ok(!hard.includes("linear-gradient") && !hard.includes("color-mix"));
  for (const [slot, color] of [["0", "background"], ["1", "muted"], ["2", "surface"]]) assert.ok(hard.includes(`[data-band="${slot}"]{background-color:var(--${color})}`));
  const single = sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["surface"], edge: "soft" } } });
  assert.ok(single.includes('[data-band="0"]{background-color:var(--surface)}'), "solid");
  assert.ok(!single.includes("[data-band-first]{--blend-top") && !single.includes(")+.section-band"), "every boundary is between equal colours");
  assert.ok(single.includes('[data-band="0"][data-band-last]{--blend-own:var(--surface);--blend-top:var(--surface);--blend-bottom:var(--surface)}'));
  assert.ok(single.includes(":root:root .section-band[data-band-last]{--blend-bottom-layer:"), "only the last band draws a blend (into the footer)");
  assert.ok(!single.includes(":root:root .section-band{--blend-bottom-layer:"));
});

test("flow: each band runs from its colour to the next one's, the last back to the first, for one to three colours", () => {
  const flow = (colors: SectionBackground["colors"]) => sectionLookStyleSheet({ sections: { background: { pattern: "flow", colors, edge: "soft" } } });
  assert.ok(flow(["surface"]).includes("linear-gradient(to bottom,var(--surface),var(--surface))"));
  const two = flow(["background", "surface"]);
  assert.ok(two.includes('[data-band="0"]{background-color:var(--background);background-image:linear-gradient(to bottom,var(--background),var(--surface))}'));
  assert.ok(two.includes("linear-gradient(to bottom,var(--surface),var(--background))"));
  const three = flow(["background", "surface", "muted"]);
  assert.ok(three.includes('[data-band="1"]{background-color:var(--surface);background-image:linear-gradient(to bottom,var(--surface),var(--muted))}'));
  assert.ok(three.includes("linear-gradient(to bottom,var(--muted),var(--background))"));
  assert.ok(!three.includes("6rem") && !three.includes("color-mix") && !three.includes("mask-image"), "the flow is as it was");
});

test("the focus: every block fades by its own place, as scroll-driven animations where the browser has them and as the script where it has not; never with reduced motion or in print", () => {
  const fade = sectionLookStyleSheet({ sections: { focus: "fade" } });
  const header = "var(--site-header-height,4rem)";
  const area = `(100dvh - ${header})`;
  const view = `view(block ${header} 0px)`;
  // The numbers are not inherited: each block runs its own animations and reads its own values; the guard is 0 until the first band's scroll animation runs.
  assert.ok(fade.startsWith('@property --focus-in{syntax:"<number>";inherits:false;initial-value:1}@property --focus-out{syntax:"<number>";inherits:false;initial-value:1}@property --focus-guard{syntax:"<number>";inherits:false;initial-value:0}'));
  assert.ok(fade.includes("@keyframes focus-in{from{--focus-in:0.4}to{--focus-in:1}}@keyframes focus-out{from{--focus-out:1}to{--focus-out:0.4}}@keyframes focus-guard{from{--focus-guard:1}to{--focus-guard:0}}"));
  assert.ok(fade.includes("@media screen and (prefers-reduced-motion:no-preference){@supports (animation-timeline:view()){"), "driven where supported, only on screen without reduced motion");
  assert.equal(SITE_HEADER_HEIGHT_VARIABLE, "--site-header-height", "the variable the navbar writes and globals.css reads");
  // The two halves of a block's view range, measured in the visible area (the window below the header): it rises while its top travels from the area's
  // bottom edge to the middle, falls while its bottom travels from the middle to the area's top edge, and is 1 between (a tall block covers the middle).
  const rise = `cover 0% cover calc(${area} / 2)`;
  const fall = `cover calc(100% - ${area} / 2) cover 100%`;
  const later = `animation:focus-in linear both,focus-out linear both;animation-timeline:${view},${view};animation-range:${rise},${fall};filter:opacity(min(var(--focus-in),var(--focus-out)))`;
  // The same rule hands the engine's play lists the block's focus animations (`FOCUS_JOIN`: each value starts with its comma).
  const laterJoin = `--ra-focus-a:,focus-in linear both,focus-out linear both;--ra-focus-t:,${view},${view};--ra-focus-r:,${rise},${fall};--ra-focus-p:,running,running`;
  assert.ok(fade.includes(`${later};${laterJoin}}`), "a block of a later band");
  // The first band's blocks add the guard (at the top of the page it lifts only the upper fade, free after a quarter of the area's height of scrolling).
  const guarded = `animation:focus-in linear both,focus-out linear both,focus-guard linear both;animation-timeline:${view},${view},scroll(root block);animation-range:${rise},${fall},0px calc(${area} * 0.25);filter:opacity(min(var(--focus-in),max(var(--focus-out),var(--focus-guard))))`;
  const firstJoin = `--ra-focus-a:,focus-in linear both,focus-out linear both,focus-guard linear both;--ra-focus-t:,${view},${view},scroll(root block);--ra-focus-r:,${rise},${fall},0px calc(${area} * 0.25);--ra-focus-p:,running,running,running`;
  assert.ok(fade.includes(`${guarded};${firstJoin}}`), "a block of the first band");
  assert.equal(FOCUS_LOAD_GUARD_SHARE, 0.25);
  // A block holding a keyboard focus is in no rule (so it is sharp); with only the first band on the page nothing fades (the rules wait for a later band).
  const gate = ":root:root:has([data-focus-section]:not([data-band-first]))";
  const rules = fade.split("}").filter((rule) => /animation:[^;]*focus-in/.test(rule));
  assert.equal(rules.length, 32, "the later and the first band, each with its own-animation variants (reveal, welcome, photo, the engine's entrances), the off scope and the three devices' still blocks");
  for (const whole of rules) {
    const rule = whole.replace(/^@media [^{]*\{/, "");
    assert.ok(rule.startsWith(gate) || rule.startsWith(`${ROOT}${ROOT}${gate}`), rule.slice(0, 80));
    assert.ok(rule.includes(":not(:focus-visible,:has(:focus-visible)){"), "a keyboard focus keeps its block sharp");
  }
  // Blocks that already run an animation list it first (one `animation` per element): the engine's reveal, the hero's welcome, a lazy photo's fade.
  assert.ok(fade.includes("{animation:reveal-rise var(--motion-reveal-duration,0.7s) cubic-bezier(0.21,0.47,0.32,0.98) var(--reveal-delay,0s) both,focus-in linear both,focus-out linear both;animation-timeline:auto,"));
  assert.ok(fade.includes("{animation:hero-welcome var(--motion-welcome-duration) ease-out backwards,focus-in linear both,focus-out linear both,focus-guard linear both;animation-timeline:auto,"));
  assert.ok(fade.includes("{animation:soft-fade linear both,focus-in linear both,focus-out linear both;animation-timeline:view(),"));
  assert.ok(fade.includes(':is([data-motion="calm"],[data-motion="lively"])'), "the welcome and the photo fade run only at the site's calm or lively level");
  // No scroll box owns a block's timeline: a hero's `overflow-hidden` becomes `clip`; a box with an overflow rule is one block (below).
  assert.ok(fade.includes(`${gate} [data-focus-section] section[class*="overflow-"]{overflow:clip}`));
  // No JavaScript is needed to draw it, and none fades it: the stylesheet's own timelines, no transition on the blocks (their own hover transitions are left alone).
  assert.ok(!fade.includes("transition") && !fade.includes("--focus-opacity") && !fade.includes("@supports not"), "the fallback is the script's Web Animation, not a rule");
  assert.ok(!fade.includes("@media print") && !fade.includes("data-section-focus"), "no rule waits for an attribute the script sets");
  // The contract: the fade is on the CONTENT only. No rule sets an opacity, and the blocks (below) are never the band, a layer of the band, the header or the footer.
  assert.ok(!fade.replace(/filter:opacity\([^;}]*\)/g, "").includes("opacity:"), "no rule sets an opacity on the band or anything else");
  // The blocks: found from a band down through plain wrappers; boxes, scrolling boxes and carousels are one block; decorative layers and own entrances are none.
  const blocks = FOCUS_BLOCK_SELECTOR;
  assert.ok(blocks.startsWith("[data-focus-section] :not("), "a block is inside a band: the header and the footer are never one");
  assert.ok(blocks.includes(":not([data-focus-section] :not("), "and has only plain wrappers between it and its band");
  assert.ok(!blocks.includes("::before") && !blocks.includes("section-band"), "only elements, never a layer of the band");
  for (const plain of ["section", "[data-band-frame]", ".contents", '[style*="display:contents"]', "div", "picture", "header"]) assert.ok(blocks.includes(plain), `${plain} is a wrapper`);
  assert.ok(blocks.includes(":is(div,picture,header,ul,ol):not("), "a list with a frame of its own (a border, a background) is one block, a plain one only the place its items sit in");
  assert.ok(!blocks.includes(",ul,ol,"), "ul and ol are wrappers only without a box mark");
  for (const box of ['[class*="border"]', '[class*="bg-"]', '[class*="rounded"]', '[class*="shadow"]', '[class*="ring-"]', '[class*="overflow-"]', '[style*="overflow"]', "[aria-roledescription]"]) {
    assert.ok(blocks.includes(box), `${box} makes a box one block`);
  }
  // `aria-hidden` excludes only layers positioned out of flow: the review stars row (in flow) is a block, a `pointer-events-none absolute inset-0` layer is not.
  const hiddenClause = /\[aria-hidden="true"\]:is\(([^)]*)\)/.exec(blocks)?.[1] ?? "";
  const excludedHidden = (attributes: { class: string; style?: string }): boolean =>
    [...hiddenClause.matchAll(/\[(class|style)\*="([^"]+)"\]/g)].some(([, name, part]) => (name === "class" ? attributes.class : (attributes.style ?? "")).includes(part));
  // The stars row's class as the engine really writes it, so a positioning class added to it later fails here.
  const starsClass = /class="([^"]*)"/.exec(renderToStaticMarkup(createElement("div", null, renderStars("s", 5, ""))))?.[1] ?? "";
  assert.ok(starsClass.length > 0, "the stars row has a class");
  assert.equal(excludedHidden({ class: starsClass }), false, "the review stars row (aria-hidden, in flow) is a block");
  assert.equal(excludedHidden({ class: "text-muted-foreground/50" }), false, "an in-flow separator is a block");
  assert.equal(excludedHidden({ class: "pointer-events-none absolute inset-x-0 top-0" }), true, "an absolute layer is no block");
  assert.equal(excludedHidden({ class: "pointer-events-none fixed inset-0" }), true, "a fixed layer is no block");
  assert.equal(excludedHidden({ class: "x", style: "position:absolute" }), true, "a layer positioned by its style is no block");
  assert.ok(!blocks.replace(/\[aria-hidden="true"\]:is\([^)]*\)/g, "").includes("aria-hidden"), "no bare aria-hidden exclusion is left");
  for (const layer of ["[data-hero-backdrop]", 'img[style*="absolute"]', 'picture:has(>img[style*="absolute"])', "dialog"]) {
    assert.ok(blocks.includes(layer), `${layer} is no block`);
  }
  assert.ok(!blocks.includes("data-ra-"), "an element with an entrance of its own is a block like any other: its list carries the entrance first");
  // No JavaScript: a <noscript> style keeps every block sharp.
  assert.equal(FOCUS_NOSCRIPT_CSS, `${FOCUS_BLOCK_SELECTOR}{filter:none!important}`);
  const sections = readFileSync(join(HERE, "..", "components", "sections", "index.tsx"), "utf8");
  assert.ok(sections.includes("<noscript>") && sections.includes("<style>{FOCUS_NOSCRIPT_CSS}</style>"), "the section renderer draws the no-JavaScript style next to the script");
  assert.ok(!readFileSync(join(HERE, "..", "components", "shared", "section-focus-lazy.tsx"), "utf8").includes("<style>"), "the selector never ships in the client chunk");
  // The stored `fadeBlur` stays valid and draws exactly like `fade`: the blur is gone.
  assert.equal(sectionLookStyleSheet({ sections: { focus: "fadeBlur" } }), fade);
  assert.ok(!fade.includes("blur") && !fade.includes('data-focus="out"'));
  assert.ok(!fade.includes("section-band"), "a site with only the focus has no band");
  assert.equal(FOCUS_MIN_OPACITY, 0.4, "40% at the visible area's top and bottom edges");
});

test("renderStars: with a label the row is an image named by it; without one it stays decorative (UXF-37)", () => {
  const labelled = renderToStaticMarkup(createElement("div", null, renderStars("s", 5, "", {}, "5 στα 5")));
  assert.ok(labelled.includes('role="img"') && labelled.includes('aria-label="5 στα 5"'), labelled);
  assert.ok(!labelled.includes('aria-hidden="true" class') && !/<div[^>]*role="img"[^>]*aria-hidden/.test(labelled), "the labelled row is not hidden");
  const decorative = renderToStaticMarkup(createElement("div", null, renderStars("s", 5, "")));
  assert.ok(decorative.includes("aria-hidden") && !decorative.includes('role="img"'), decorative);
});

test("the focus and the animation engine: a block with an entrance or a follow runs both (the entrance first) and outranks the engine's rules; under «Χωρίς κίνηση» only the focus runs", () => {
  const fade = sectionLookStyleSheet({ sections: { focus: "fade" } });
  const header = "var(--site-header-height,4rem)";
  const area = `(100dvh - ${header})`;
  const view = `view(block ${header} 0px)`;
  const rise = `cover 0% cover calc(${area} / 2)`;
  const fall = `cover calc(100% - ${area} / 2) cover 100%`;
  const focus = "focus-in linear both,focus-out linear both";
  const gate = ":root:root:has([data-focus-section]:not([data-band-first]))";
  const ownFade = "filter:opacity(min(var(--focus-in),var(--focus-out)))";
  const rules = fade.split("}").filter((rule) => rule.includes("{animation:"));
  const withBody = (body: string) => rules.filter((rule) => rule.endsWith(`{${body}`));
  const later = (own: { animation: string; timeline: string; range: string }) =>
    `animation:${own.animation},${focus};animation-timeline:${own.timeline},${view},${view};animation-range:${own.range},${rise},${fall};${ownFade}`;
  const states: Array<[string, string]> = [
    ['[data-ra-state="in"]', ENTER_IN],
    ['[data-ra-state="out"]', ENTER_OUT],
  ];
  // The engine's play in each state: first in the list, no timeline of its own; the block's own timelines after it.
  for (const [extra, animation] of states) {
    const found = withBody(later({ animation, timeline: "auto", range: "normal" })).filter((rule) => rule.includes(`)${extra}:not(:focus-visible`));
    assert.equal(found.length, 1, `${extra}: one rule for the later bands' blocks`);
    assert.ok(found[0].startsWith(`${ROOT}${ROOT}${gate}`), "above the engine's :root:root rules");
    assert.ok(enterPlayRules().some((rule) => rule.includes(`animation:${animation}`)), "the very string the engine writes");
  }
  assert.equal(withBody(later({ animation: ENTER_LOAD, timeline: "auto", range: "normal" })).length, 1, "a load entrance");
  assert.ok(enterPlayRules().some((rule) => rule.includes(`animation:${ENTER_LOAD}`)));
  // A follow alone, and after each entrance (`animation:<entrance>,<follow>`: the engine's order).
  const follow = { animation: FOLLOW_ITEM, timeline: FOLLOW_TIMELINE, range: FOLLOW_RANGE };
  assert.equal(withBody(later(follow)).filter((rule) => rule.includes(")[data-ra-follow]:not([data-ra-play]):not(:focus-visible")).length, 1, "a follow alone");
  assert.ok(followRules(["fade"], true).join("").includes(`animation:${FOLLOW_ITEM};animation-timeline:${FOLLOW_TIMELINE};animation-range:${FOLLOW_RANGE}`), "the very strings the engine writes");
  for (const animation of [ENTER_IN, ENTER_OUT, ENTER_LOAD]) {
    const both = { animation: `${animation},${FOLLOW_ITEM}`, timeline: `auto,${FOLLOW_TIMELINE}`, range: `normal,${FOLLOW_RANGE}` };
    assert.equal(withBody(later(both)).length, 1, `${animation} then the follow`);
    assert.ok(followRules(["fade"], true).join("").includes(`animation:${animation},${FOLLOW_ITEM}`), "the engine's own order");
  }
  // Every entrance rule outranks the engine's: `:root:root` plus up to seven levels, and this sheet's own welcome rule.
  const engineRules = rules.filter((rule) => !rule.includes("data-ra-still") && !rule.includes(":where([data-ra-play])") && /\[data-ra-(state|follow)|data-ra-enter-on/.test(rule));
  const restRules = engineRules.filter((rule) => rule.includes("[data-ra-follow][data-ra-play]:where("));
  const entranceRules = engineRules.filter((rule) => !restRules.includes(rule));
  assert.equal(entranceRules.length, 14, "seven forms for each of the two kinds of band");
  for (const rule of entranceRules) assert.ok(rule.startsWith(`${ROOT}${ROOT}${gate}`), rule.slice(0, 60));
  // A play runs only outside a scroll entrance: the `in` and `out` rules reach a play block too, every other entrance or follow rule leaves it to the
  // engine's play list (it ends with the focus, `FOCUS_JOIN`).
  for (const rule of entranceRules) {
    const scrollEntrance = rule.includes('[data-ra-state="in"]') || rule.includes('[data-ra-state="out"]');
    assert.equal(rule.includes(":not([data-ra-play])"), !scrollEntrance, `an entrance rule and a play: ${rule.slice(0, 120)}`);
  }
  // A block with a follow and a play, at rest: one rule per kind of band keeps its follow and the fade (its rank between the engine's rules:
  // `animation-css.test.ts`, the focus test).
  assert.equal(restRules.length, 2, "the later and the first band");
  assert.ok(restRules[0].endsWith(`{${later(follow)}`), "the follow, then the focus");
  assert.ok(restRules[1].includes(`{animation:${FOLLOW_ITEM},${focus},focus-guard linear both;`), "the first band adds the guard");
  // Under «Χωρίς κίνηση» (`globals.css`: `animation: none !important` on the animated elements) only the focus runs again, with !important and no other animation.
  const off = rules.filter((rule) => rule.includes(':is([data-motion="off"] *)'));
  assert.equal(off.length, 2, "the later and the first band");
  const important = (range: string, timeline: string, animation: string) => `animation:${animation}!important;animation-timeline:${timeline}!important;animation-range:${range}!important;`;
  assert.ok(off[0].endsWith(`{${important(`${rise},${fall}`, `${view},${view}`, focus)}${ownFade}`), "later bands");
  assert.ok(off[1].includes(`animation:${focus},focus-guard linear both!important;`), "first band");
  assert.ok(off.every((rule) => !rule.includes("reveal-rise") && !rule.includes("hero-welcome") && !rule.includes("soft-fade") && !rule.includes("--ra-")), "no other animation under off");
  const globals = readFileSync(join(HERE, "..", "app", "globals.css"), "utf8");
  assert.ok(/\[data-motion="off"\]\s*:is\([^)]*\.reveal-in[^)]*\)\s*\{\s*animation: none !important;/.test(globals), "the rule the focus outranks is still there");
  // Without the focus nothing is written, so a site that does not use it is as it was.
  assert.equal(sectionLookStyleSheet({}), "");
});

test("the menu is solid: the bar, the phone header, the floating pill and the bottom tab bar have an opaque background, no transparency and no blur; the action bar keeps its own", () => {
  const navbar = readFileSync(join(HERE, "..", "components", "layout", "navbar.tsx"), "utf8");
  const classes = readFileSync(join(HERE, "..", "components", "layout", "navbar-classes.ts"), "utf8");
  assert.ok(navbar.includes('"border-b border-border bg-background"') && navbar.includes("max-lg:border-b max-lg:border-border max-lg:bg-background\"") && !navbar.includes("bg-transparent"), "the header is solid on every page, the home hero included");
  assert.ok(!/bg-background\/\d+|backdrop-blur/.test(navbar), "no see-through header in the navbar");
  assert.ok(!/(?:bg-background\/\d+|backdrop-blur)[^"]*transition-shadow/.test(classes) && classes.includes("border border-border bg-background transition-shadow"), "the pill is solid");
  const tabBar = readFileSync(join(HERE, "..", "components", "layout", "mobile-tab-bar.tsx"), "utf8");
  assert.ok(tabBar.includes("border-t border-border bg-background pb-") && !/bg-background\/\d+|backdrop-blur/.test(tabBar), "the bottom tab bar is solid");
  assert.ok(readFileSync(join(HERE, "..", "components", "layout", "mobile-action-bar.tsx"), "utf8").includes("bg-background "), "the action bar is solid too");
});

test("tint: a soft mix of the brand colour (--gold, the headings' colour) into the page's background, --surface where color-mix is missing, never transparent", () => {
  const css = sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["background", TINT_COLOR], edge: "soft" } } });
  assert.ok(css.startsWith(":root:root{--section-tint:var(--surface)}@supports (color:color-mix(in oklab,red,red)){:root:root{--section-tint:color-mix(in oklab,var(--gold) 8%,var(--background))}}"));
  // Every use of the band reads the one variable, so the fallback and the dark theme (the tokens swap, the mix follows) cover them all.
  assert.ok(css.includes('[data-band="1"]{background-color:var(--section-tint);--blend-own:var(--section-tint);--blend-top:var(--background);--blend-bottom:var(--background)}'));
  assert.ok(!css.includes("var(--tint)"));
  // The variable is written only when a band uses the tint: a look without it is as it was.
  const hard = sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["tint"], edge: "hard" } } });
  assert.ok(hard.includes("{background-color:var(--section-tint)}"));
  const flow = sectionLookStyleSheet({ sections: { background: { pattern: "flow", colors: ["background", "tint"], edge: "soft" } } });
  assert.ok(flow.includes("linear-gradient(to bottom,var(--background),var(--section-tint))"));
  assert.ok(sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["background", "surface"], edge: "soft" } } }).includes("--section-tint") === false);
});

test("the focus strength: soft is the default (unset or named), strong has its own keyframes and ranges, the content-only contract holds for both; a site with the focus off is byte for byte what it was", () => {
  const sheetOf = (focusStrength?: "soft" | "strong") => sectionLookStyleSheet({ sections: { focus: "fade" as const, ...(focusStrength ? { focusStrength } : {}) } });
  const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);
  // The pin of every site with the focus OFF (sha-256 of the stylesheets and the wrappers' attributes of five looks, none with a focus): the
  // per-block focus changed none of it. The same hash came out of the code before RS-FOCUS-BLOCKS (main 9362f9f7, with RS-BOOK-BAND-SPACE).
  const offLooks = [
    { sections: { background: { pattern: "alternate", colors: ["background", "surface"], edge: "soft" } } },
    { sections: { background: { pattern: "alternate", colors: ["background", "tint", "muted"], edge: "hard", tint: "strong" } } },
    { sections: { background: { pattern: "flow", colors: ["background", "tint"], edge: "soft", tint: "medium" } } },
    { sections: { background: { pattern: "alternate", colors: ["surface"], edge: "soft" } } },
    {},
  ] as SectionLookTheme[];
  const offOutput = offLooks.map((look) => sectionLookStyleSheet(look)).join("\n") + JSON.stringify(offLooks.map((look) => [0, 1, 2].map((position) => sectionLookAttributes(look, position, true, position === 2, position === 0))));
  assert.equal(hash(offOutput), "d56f4610bfed52e4", "the output of a site with the focus off changed");
  assert.ok(!offOutput.includes("focus"), "nothing of the focus is written without it");
  // The soft pin changed on purpose (RS-FOCUS-BLOCKS: every block fades by its own place, measured under the header): it is the one sheet this work rewrote.
  assert.notEqual(hash(sheetOf()), "d955f6ac1974a176", "the old per-section sheet is gone");
  assert.equal(sheetOf("soft"), sheetOf(), "soft = unset");
  assert.equal(sectionLookStyleSheet({ sections: { focus: "fadeBlur", focusStrength: "soft" } }), sheetOf());
  assert.deepEqual(sectionLookAttributes({ sections: { focus: "fade", focusStrength: "soft" } }, 3), { "data-focus-section": "" }, "the markup of soft is what it was");
  // A strength without a focus writes nothing; a value that skipped validation is soft.
  assert.equal(sectionLookStyleSheet({ sections: { focusStrength: "strong" } }), "");
  assert.equal(sectionLookAttributes({ sections: { focusStrength: "strong" } }, 3), null);
  assert.equal(sectionLookStyleSheet({ sections: { focus: "fade", focusStrength: "extreme" } } as never), sheetOf());
  assert.equal(resolveFocusStrength({}), "soft");
  assert.equal(resolveFocusStrength({ sections: { focusStrength: "strong" } }), "strong");
  const strong = sheetOf("strong");
  assert.notEqual(strong, sheetOf());
  assert.equal(FOCUS_STRONG_MIN_OPACITY, 0.2);
  assert.ok(strong.includes("@keyframes focus-in{from{--focus-in:0.2}to{--focus-in:1}}@keyframes focus-out{from{--focus-out:1}to{--focus-out:0.2}}"));
  // In the visible area (`area`): the rise ends with the block's top at the middle (area / 2) and starts a third of the area earlier; the fall mirrors it; flat 0.2 outside both.
  const header = "var(--site-header-height,4rem)";
  const area = `(100dvh - ${header})`;
  const view = `view(block ${header} 0px)`;
  const rise = `cover calc(${area} / 2 - ${area} / 3) cover calc(${area} / 2)`;
  const fall = `cover calc(100% - ${area} / 2) cover calc(100% - ${area} / 2 + ${area} / 3)`;
  assert.ok(strong.includes(`animation:focus-in linear both,focus-out linear both;animation-timeline:${view},${view};animation-range:${rise},${fall};filter:opacity(min(var(--focus-in),var(--focus-out)));--ra-focus-a:,`));
  assert.ok(strong.includes(`animation-timeline:${view},${view},scroll(root block);animation-range:${rise},${fall},0px calc(${area} * 0.25);filter:opacity(min(var(--focus-in),max(`), "the first band's blocks: the same ranges and the guard (on the upper fade)");
  // The rest of the rules are the same ones: blocks only, keyboard focus, one section, reduced motion.
  for (const rule of [":not(:focus-visible,:has(:focus-visible)){animation:", ":root:root:has([data-focus-section]:not([data-band-first])) :where(", "@media screen and (prefers-reduced-motion:no-preference){@supports (animation-timeline:view()){"]) {
    assert.ok(strong.includes(rule), rule);
  }
  assert.ok(!strong.replace(/filter:opacity\([^;}]*\)/g, "").includes("opacity:"), "no rule sets an opacity on the band or anything else");
  assert.ok(!strong.includes("--focus-in:0.4") && !strong.includes("--focus-out:0.4"), "strong holds no soft value");
  // The markup of strong carries the value the script reads; the band's own class and attributes are otherwise the same.
  assert.deepEqual(sectionLookAttributes({ sections: { focus: "fade", focusStrength: "strong" } }, 3), { "data-focus-section": "strong" });
  assert.deepEqual(sectionLookAttributes({ sections: { focus: "fade", focusStrength: "strong" } }, 3, false), null);
  // The editor's writes: soft is stored as nothing, and the strength goes with the focus.
  const chosen = withFocusStrength<SectionLookTheme>(withSectionFocus<SectionLookTheme>({}, "fade"), "strong");
  assert.deepEqual(chosen, { sections: { focus: "fade", focusStrength: "strong" } });
  assert.deepEqual(withFocusStrength(chosen, "soft"), { sections: { focus: "fade" } });
  assert.deepEqual(withFocusStrength(chosen, null), { sections: { focus: "fade" } });
  assert.deepEqual(withSectionFocus(chosen, null), {});
});

test("tint strength: soft 8%, medium 18%, strong 30%; unset is soft and writes exactly what soft writes (a site without the key is byte for byte what it was)", () => {
  assert.deepEqual(TINT_PERCENTS, { soft: 8, medium: 18, strong: 30 });
  const sheet = (tint?: (typeof TINT_STRENGTHS)[number]) => sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["background", "tint"], edge: "soft", ...(tint ? { tint } : {}) } } });
  assert.equal(sheet("soft"), sheet(), "soft = unset");
  for (const strength of TINT_STRENGTHS) assert.ok(sheet(strength).includes(`color-mix(in oklab,var(--gold) ${TINT_PERCENTS[strength]}%,var(--background))`), strength);
  assert.equal(resolveTintStrength(null), "soft");
  assert.equal(resolveTintStrength({}), "soft");
  assert.equal(resolveTintStrength({ tint: "strong" }), "strong");
  // A stored value that skipped validation is as good as none.
  const broken = sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["background", "tint"], edge: "soft", tint: "bold" } } } as never);
  assert.equal(broken, sheet());
  assert.equal(bandColorValue(new Map([["gold", "#1e5f8c"], ["background", "#ffffff"]]), TINT_COLOR, "strong"), mixInOklab("#1e5f8c", 30, "#ffffff"));
  // The unset example stays unset, and its stylesheet carries no look at all.
  assert.equal(DOCTOR.theme.sections, undefined);
});

/** The contrast of the brand colour on the tint of `tokens` at `strength`, in one mode, with the darkened shade the stylesheet puts there (when there is one). */
function brandOnTint(tokens: Content["theme"]["tokens"], strength: (typeof TINT_STRENGTHS)[number], mode: "light" | "dark") {
  const palette = resolvePalette(BASE_CSS_TEXT, tokens, mode);
  const tint = bandColorValue(palette, TINT_COLOR, strength);
  const shade = tintTextColors(tokens, strength)[mode][TINT_BRAND_VARIABLE];
  const brand = palette.get(TINT_BRAND_VARIABLE) ?? "";
  return { tint, brand, shade, plain: contrastRatio(brand, tint), shown: contrastRatio(shade ?? brand, tint) };
}

test("a strong tint darkens the small brand-coloured texts inside tint bands only, by the smallest step that reaches 4.5:1; soft and medium on his palette need nothing", () => {
  // dr-deigmatias: --gold #216676 on #ffffff, the same values in dark.
  const his = HIS.theme.tokens;
  assert.equal(resolvePalette(BASE_CSS_TEXT, his, "light").get("gold"), "#216676");
  const strong = brandOnTint(his, "strong", "light");
  assert.ok(strong.plain < NORMAL_TEXT_MINIMUM && strong.plain > 4, `his teal on the 30% tint is ${strong.plain.toFixed(2)}:1`);
  assert.ok(strong.shade && strong.shown >= NORMAL_TEXT_MINIMUM, `darkened to ${strong.shade}: ${strong.shown.toFixed(2)}:1`);
  assert.ok(strong.shown < NORMAL_TEXT_MINIMUM + 0.3, "only as dark as it has to be");
  // Smallest step: the first whole percent of the text colour that reaches 4.5 (plus the hair the search keeps for the browser's rounding), the one before it does not.
  const palette = resolvePalette(BASE_CSS_TEXT, his, "light");
  const foreground = palette.get("foreground") ?? "";
  const ratioAt = (percent: number) => contrastRatio(mixInOklab(foreground, percent, strong.brand), strong.tint);
  const firstPercent = [...Array(101).keys()].find((step) => ratioAt(step) >= NORMAL_TEXT_MINIMUM + 0.05) ?? 100;
  assert.ok(firstPercent > 0 && ratioAt(firstPercent - 1) < NORMAL_TEXT_MINIMUM + 0.05);
  assert.equal(strong.shade, mixInOklab(foreground, firstPercent, strong.brand));
  assert.equal(darkenedText("#216676", "#1a1b1d", strong.tint, 4.55), strong.shade);
  assert.equal(darkenedText("#216676", "#1a1b1d", "#ffffff", 4.55), "#216676", "already readable: the colour itself");
  assert.equal(darkenedText("#6f8f99", "#9a9a9a", "#ffffff", 4.55), null, "a text colour too weak to darken toward gives nothing");
  assert.deepEqual(tintTextColors(his, "soft"), { light: {}, dark: {} }, "soft: no override");
  assert.equal(tintTextColors(his, "medium").light.gold, undefined, "medium: his teal needs no shade");
  assert.equal(tintTextColors(his, "strong").light["muted-foreground"], undefined, "his secondary text is fine on the strong tint");
  const dark = brandOnTint(his, "strong", "dark");
  assert.ok(dark.shade && dark.shown >= NORMAL_TEXT_MINIMUM, `dark mode: ${dark.shade} ${dark.shown.toFixed(2)}:1`);
  // The stylesheet: the shade on the tint bands, in the mode's own block; nothing on the others, nothing for the buttons (--primary).
  const background: SectionBackground = { pattern: "alternate", colors: ["background", "tint", "surface"], edge: "soft", tint: "strong" };
  const css = lookStyleSheet({ tokens: his, sections: { background } });
  assert.ok(css.includes(`:root:root .section-band[data-band="1"]{--gold:${strong.shade}`), "the light shade on the tint's band");
  assert.equal(dark.shade, strong.shade, "his dark palette is the light one, so the shade is too");
  assert.ok(!css.includes("prefers-color-scheme"), "a dark block that only repeats the light rule is not written");
  assert.ok(!/data-band="[02]"\]\{--gold/.test(css) && !css.includes("--primary:"), "no other band, no button colour");
  const soft = lookStyleSheet({ tokens: his, sections: { background: { ...background, tint: "soft" } } });
  assert.ok(!soft.includes("--gold:") && !soft.includes("prefers-color-scheme"), "soft: no override");
  assert.equal(lookStyleSheet({ tokens: his, sections: { background: { ...background, colors: ["background", "surface"] } } }).includes("--gold:"), false, "no tint band, no override");
  // The publish gate judges the shade the page shows, so a strong tint passes on his palette.
  assert.deepEqual(validateThemeContrast(his, ["background", "tint"], "strong"), []);
  assert.deepEqual(validateThemeContrast(his, ["background", "tint"]), []);
});

test("where only the light mode needs the darker shade, the dark block restates the dark mode's own colour (the light rule would otherwise stay on)", () => {
  const tokens = { "--gold": { light: "#216676", dark: "#7ec8d8" }, "--background": { light: "#ffffff", dark: "#0b1215" }, "--foreground": { light: "#1a1b1d", dark: "#f1f5f6" } };
  const colors = tintTextColors(tokens, "strong");
  assert.ok(colors.light.gold, "the light mode is darkened");
  assert.equal(colors.dark.gold, "#7ec8d8", JSON.stringify(colors));
  // A dark value that is not a plain hex (a `color-mix()`, a `var()`) is restated as written too: the light shade never leaks into dark mode.
  const mixed = "color-mix(in srgb, #7ec8d8 90%, white)";
  const notHex = tintTextColors({ ...tokens, "--gold": { light: "#216676", dark: mixed } }, "strong");
  assert.ok(notHex.light.gold, "the light mode is darkened");
  assert.equal(notHex.dark.gold, mixed);
  const css = lookStyleSheet({ tokens: { ...tokens, "--gold": { light: "#216676", dark: mixed } }, sections: { background: { pattern: "alternate", colors: ["background", "tint"], edge: "soft", tint: "strong" } } });
  assert.ok(css.includes(`@media (prefers-color-scheme: dark){:root:root .section-band[data-band="1"]{--gold:${mixed}`), "the dark block restates it");
  // Where the dark colours equal the light ones the dark block would only repeat the light rule.
  const same = lookStyleSheet({ tokens: HIS.theme.tokens, sections: { background: { pattern: "alternate", colors: ["background", "tint"], edge: "soft", tint: "strong" } } });
  assert.ok(same.includes('.section-band[data-band="1"]{--gold:') && !same.includes("prefers-color-scheme"));
});

test("the default tint strength (unset or soft) emits no text override for any kit: a site that never chose a strength is byte for byte what it was", () => {
  const background: SectionBackground = { pattern: "alternate", colors: ["background", "tint"], edge: "soft" };
  let darkened = 0;
  for (const kit of THEME_KITS) {
    const tokens = kitTokens(kit);
    for (const tint of [undefined, "soft"] as const) {
      const css = lookStyleSheet({ tokens, sections: { background: tint ? { ...background, tint } : background } });
      for (const variable of ["--gold:", "--gold-soft:", "--muted-foreground:", "--tint-brand-plain"]) assert.ok(!css.includes(variable), `${kit.id} ${tint ?? "unset"}: ${variable}`);
      assert.ok(!css.includes("prefers-color-scheme"), kit.id);
      assert.equal(css, sectionLookStyleSheet({ sections: { background: tint ? { ...background, tint } : background } }), `${kit.id}: only the band CSS`);
    }
    // The strong tint of the same kit does darken (the test would otherwise pass for a stylesheet that never does).
    if (lookStyleSheet({ tokens, sections: { background: { ...background, tint: "strong" } } }).includes("--gold")) darkened += 1;
  }
  assert.ok(darkened > 0, "some kit needs a darker shade on a strong tint");
});

test("text on the full tint colour outside the tint bands: the band before a tint band takes the same text colours (flow always, soft alternate only with a background of its own, hard never); a bg-gold accent keeps the page's brand colour", () => {
  const strong = (pattern: "alternate" | "flow", edge: "soft" | "hard"): string =>
    lookStyleSheet({ tokens: HIS.theme.tokens, sections: { background: { pattern, colors: ["background", "tint", "surface"], edge, tint: "strong" } } });
  const shade = tintTextColors(HIS.theme.tokens, "strong").light.gold;
  const band = (slot: number) => `:root:root .section-band[data-band="${slot}"]`;
  // Flow: the band before the tint ends in the pure tint, so its slot is in the same rule; the band after it is not.
  const flow = strong("flow", "soft");
  assert.ok(flow.includes(`${band(1)},${band(0)}{--gold:${shade}`), "flow: the tint band and the band before it");
  assert.ok(!flow.includes(`${band(2)}{--gold`) && !flow.includes(`${band(2)}:has(`) && !flow.includes(`${band(2)} .bg-gold`), "flow: not the band after");
  assert.equal(flow.split(":root:root{--tint-brand-plain:var(--gold)}").length - 1, 1, "the root's brand colour is written once");
  // Flow paints the section itself, so a bg-gold root is an accent like any other.
  assert.ok(flow.includes(`${band(1)} .bg-gold,${band(0)} .bg-gold{background-color:var(--tint-brand-plain)}`));
  // Soft alternate: only where the band before holds a background of its own (a hero photo, a tone, the hero's backdrop box), whose bottom fades the whole way into the tint.
  const soft = strong("alternate", "soft");
  assert.ok(soft.includes(`${band(1)}{--gold:${shade}`) && !soft.includes(`${band(1)},`), "soft alternate: the tint band alone in the plain rule");
  const own = soft.match(/\.section-band\[data-band="0"\]:has\(([^{]*)\)\{--gold:/)?.[1] ?? "";
  assert.ok(own.includes('section>picture>img[style*="absolute"]') && own.includes('section[data-hero-layout="centered"]') && own.includes("[data-hero-backdrop]"), "the band before, when it holds a background of its own");
  assert.ok(!own.includes("section.bg-surface") && !own.includes("section.bg-gold"), "an inset custom root only reaches the half-way mix");
  assert.ok(!soft.includes(`${band(2)}:has(`) && !soft.includes(`${band(0)}{--gold`), "no other band, and not a plain band before the tint");
  assert.ok(soft.includes(`${band(0)}:has(`) && soft.includes(".bg-gold,") && soft.split("{background-color:var(--tint-brand-plain)}").length - 1 === 2, "the accents of the tint band and of the band before it");
  assert.ok(own.includes('section[class="bg-surface"]'), "the full-width surface tone counts as a background of its own");
  // Soft alternate: an accent section root keeps its masked ::before; a solid colour on the root would hide its eased edges.
  assert.ok(soft.includes(`${band(1)} :not(section).bg-gold,${band(1)} section.bg-gold::before`), "soft: the accents inside and the root's eased layer");
  assert.ok(!soft.includes('"] .bg-gold,') && !soft.includes('"] .bg-gold{') && !soft.includes(") .bg-gold"), "soft: never the accent section's root itself");
  // A hard edge is a solid band: its text is on its own colour only.
  const hard = strong("alternate", "hard");
  assert.ok(hard.includes(`${band(1)}{--gold:${shade}`) && !hard.includes(":has(") && !hard.includes(`${band(0)}{--gold`));
  // A strength that leaves the colours alone writes no brand colour variable at all.
  assert.ok(!lookStyleSheet({ tokens: HIS.theme.tokens, sections: { background: { pattern: "flow", colors: ["background", "tint"], edge: "soft", tint: "medium" } } }).includes("tint-brand-plain"), "his teal needs no shade on a medium tint");
});

test("a new site's default band is the page colour and a medium tint; the schema accepts tint", () => {
  assert.deepEqual(DEFAULT_SECTION_BACKGROUND.colors, ["background", "tint"]);
  assert.equal(DEFAULT_SECTION_BACKGROUND.tint, "medium");
  assert.doesNotThrow(() => parseContent(changed(DOCTOR, (copy) => (copy.theme.sections = { background: { ...DEFAULT_SECTION_BACKGROUND, colors: [...DEFAULT_SECTION_BACKGROUND.colors] } }))));
  assert.equal(sectionLookAttributes({ sections: { background: DEFAULT_SECTION_BACKGROUND } }, 3)?.["data-band"], "1");
});

test("lookStyleSheet carries the sections' CSS after the shape and the motion", () => {
  const css = lookStyleSheet({ motion: { level: "calm" }, sections: { focus: "fade" } });
  assert.ok(css.indexOf(":root:root{--motion-reveal-distance") < css.indexOf("data-focus-section"));
});

test("a page of a site with the look wraps each section in its band, cycling the colours; the first has no fade", () => {
  const html = renderPage(WITH_LOOK, "home");
  const bands = [...html.matchAll(/<div class="section-band" ([^>]*)>/g)].map((match) => match[1]);
  const homeSections = readersOf(WITH_LOOK).getPage("home", "el")?.sections ?? [];
  assert.ok(bands.length >= 2);
  assert.equal(bands.length, bandPositions(homeSections, "el", readersOf(WITH_LOOK)).filter((place) => place !== null).length, "one band per section that draws something");
  assert.ok(bands[0].includes('data-band="0"') && bands[0].includes("data-band-first"));
  assert.ok(bands[1].includes('data-band="1"') && !bands[1].includes("data-band-first"));
  assert.ok(bands[0].includes("data-band-under-header") && !bands[1].includes("data-band-under-header"), "only a page that opens with the hero has its first band under the header");
  assert.ok(bands.slice(0, -1).every((band) => !band.includes("data-band-last")) && bands[bands.length - 1].includes("data-band-last"), "only the page's last band is marked last");
  if (bands.length > 2) assert.ok(bands[2].includes('data-band="0"'));
  for (const band of bands) assert.ok(band.includes("data-focus-section"));
  const styles = readersOf(WITH_LOOK).getThemeStyleSheet();
  assert.ok(styles.includes('data-band="0"') && styles.includes("data-focus-section"));
});

test("the header and the footer are never banded: the sections' renderer is all that wraps", () => {
  assert.equal(sectionLookAttributes(WITH_LOOK.theme, 0)?.["data-focus-section"], "");
  const shell = readFileSync(join(HERE, "..", "components", "layout", "site-shell.tsx"), "utf8");
  assert.ok(!shell.includes("section-band") && !shell.includes("sectionLookAttributes"));
});

test("in the editor's frame the band is drawn inside the slot and the focus never is", () => {
  const readers = readersOf(WITH_LOOK);
  const rawPage = WITH_LOOK.pages.find((candidate) => candidate.slug === "home");
  assert.ok(rawPage);
  const sections = resolveSections(WITH_LOOK, rawPage.sections, "el");
  const indices = visibleSectionIndices(WITH_LOOK, rawPage.sections);
  const slot = ({ index, children }: SectionSlotProps) => createElement("div", { "data-section-index": index }, children);
  const marks: SectionEditorMarks = { indices, keys: indices.map((index) => sectionKey(rawPage.sections[index])), Slot: slot };
  const html = renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections, locale: "el", readers, editor: marks })));
  assert.match(html, /<div data-section-index="0"><div class="section-band" data-band="0" data-band-first=""[^>]*>/);
  assert.equal((html.match(/data-band-last/g) ?? []).length, 1, "the preview marks the last band too");
  assert.ok(!html.includes("data-focus-section"));
});

/** The `data-band` slots of every band in `html`, in page order. */
function bandSlots(html: string): number[] {
  return [...html.matchAll(/class="section-band" data-band="(\d+)"/g)].map((match) => Number(match[1]));
}

test("a section of an unknown type uses up no band colour, on the site and in the editor's preview alike", () => {
  const unknown = { type: "no-such-section", props: {} } as unknown as ResolvedSection;
  const sections = readersOf(WITH_LOOK).getPage("home", "el")?.sections ?? [];
  assert.ok(sections.length >= 3);
  const readers = readersOf(WITH_LOOK);
  const drawn = sections.filter((_section, place) => bandPositions(sections, "el", readers)[place] !== null);
  assert.ok(drawn.length >= 3);
  assert.deepEqual(bandPositions([drawn[0], unknown, drawn[1], drawn[2]], "el", readers), [0, null, 1, 2], "the unknown one has no band and uses up no colour");
  const site = renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections: [drawn[0], unknown, ...drawn.slice(1)], locale: "el", readers })));
  const slots = bandSlots(site);
  assert.deepEqual(slots, slots.map((_, place) => place % 2), "the colours follow one another with no gap");
  assert.ok(site.includes('data-band-first=""'));
  // The preview cannot be handed an unresolvable entry (it draws nothing then), so it is held to the same helper and checked on a real page.
  const preview = bandSlots(renderPreview(WITH_LOOK, "home"));
  assert.deepEqual(preview, bandSlots(renderPage(WITH_LOOK, "home")), "the preview numbers the bands as the site does");
  const source = readFileSync(join(HERE, "..", "app", "admin", "preview", "PreviewApp.tsx"), "utf8");
  assert.ok(source.includes("bandPositions(sections, locale, readers)") && source.includes("bandPosition={bands[position]}"), "the preview numbers its bands with `bandPositions`");
});

test("a section that draws nothing (an empty insurance list, social links with no entry, a booking calendar without Cal.com) has no band and uses up no colour, on the page and in the preview", () => {
  const emptyInsurance = changed(WITH_LOOK, (copy) => {
    copy.practice.insurance = [];
  });
  const readers = readersOf(emptyInsurance);
  const sections = readers.getPage("home", "el")?.sections ?? [];
  const insuranceAt = sections.findIndex((section) => section.type === "insurance");
  assert.ok(insuranceAt >= 0, "the example's home page holds an insurance section");
  const places = bandPositions(sections, "el", readers);
  assert.equal(places[insuranceAt], null, "an empty insurance has no band");
  const slots = bandSlots(renderPage(emptyInsurance, "home"));
  assert.deepEqual(slots, slots.map((_slot, place) => place % 2), "the colours keep alternating around it: no empty `section-band`");
  assert.ok(!renderPage(emptyInsurance, "home").includes('class="section-band" data-band="0"></div>') && !/<div class="section-band"[^>]*><\/div>/.test(renderPage(emptyInsurance, "home")), "no empty band");
  // The editor's preview numbers its bands as the page does.
  assert.deepEqual(bandSlots(renderPreview(emptyInsurance, "home")), slots);
  // With the insurers back, the section has its band again.
  const full = readersOf(WITH_LOOK);
  const fullSections = full.getPage("home", "el")?.sections ?? [];
  assert.ok(typeof bandPositions(fullSections, "el", full)[fullSections.findIndex((section) => section.type === "insurance")] === "number");
  // A map and a booking calendar say «no heading» (they draw something) but still have their band unless their own data is missing.
  const map = { type: "map-embed", props: {} } as unknown as ResolvedSection;
  assert.equal(typeof bandPositions([map], "el", readers)[0], "number", "the example's map is drawn from the site's facts");
  const booking = { type: "cal-booking", props: {} } as unknown as ResolvedSection;
  assert.equal(bandPositions([booking], "el", readers)[0], null, "without Cal.com the calendar draws nothing");
});

test("services, reviews strip, call-to-action band and freeform without content have no band; with the least content they have one", () => {
  const readers = readersOf(WITH_LOOK);
  const bare = (type: string, props: Record<string, unknown> = {}) => ({ type, props }) as unknown as ResolvedSection;
  const bandOf = (section: ResolvedSection, from: ReturnType<typeof readersOf> = readers) => bandPositions([section], "el", from)[0];
  const stub = (change: Record<string, unknown>) => ({ ...readers, ...change }) as unknown as ReturnType<typeof readersOf>;
  const rating = { average: 4.8, count: 10, asOf: "2026-01-01", featuredReviews: [], sources: [] };
  // services: no service in the practice
  assert.equal(typeof bandOf(bare("services")), "number", "the example lists services");
  const noServices = stub({ getPractice: () => ({ ...readers.getPractice("el"), services: [] }) });
  assert.equal(bandOf(bare("services"), noServices), null, "no service, no band");
  // reviews-strip: no quote and no rating
  const noReviews = stub({ getRating: () => null, getTestimonials: () => [] });
  assert.equal(bandOf(bare("reviews-strip"), noReviews), null, "no quote and no rating, no band");
  assert.equal(typeof bandOf(bare("reviews-strip"), stub({ getRating: () => null, getTestimonials: () => [{ quote: "Great", author: "A" }] })), "number", "one quote");
  assert.equal(typeof bandOf(bare("reviews-strip"), stub({ getRating: () => rating, getTestimonials: () => [] })), "number", "a rating alone");
  assert.equal(bandOf(bare("reviews-strip", { limit: 0 }), stub({ getRating: () => null, getTestimonials: () => [{ quote: "Great", author: "A" }] })), null, "a limit of 0 leaves no quote");
  assert.equal(bandOf(bare("reviews-strip", { layout: "aggregate" }), stub({ getRating: () => null, getTestimonials: () => [{ quote: "Great", author: "A" }] })), null, "the aggregate layout shows no quote");
  // cta-band: no title, no text, no call, no book
  const noActions = stub({ getSiteActions: () => ({ call: null, book: null }) });
  assert.equal(bandOf(bare("cta-band"), noActions), null, "nothing to say, no band");
  assert.equal(typeof bandOf(bare("cta-band", { title: "Call" }), noActions), "number", "a title");
  assert.equal(typeof bandOf(bare("cta-band", { text: "Text" }), noActions), "number", "a text");
  assert.equal(typeof bandOf(bare("cta-band"), stub({ getSiteActions: () => ({ call: { href: "tel:1" }, book: null }) })), "number", "a call button");
  assert.equal(typeof bandOf(bare("cta-band"), stub({ getSiteActions: () => ({ call: null, book: { href: "https://x.gr", label: "Book" } }) })), "number", "a book button");
  // freeform: no element on the canvas, on the page and in the preview alike
  assert.equal(bandOf(bare("freeform")), null, "no elements key");
  assert.equal(bandOf(bare("freeform", { elements: [] })), null, "an empty canvas");
  assert.equal(bandOf(bare("freeform", { elements: "x" })), null, "a stored value that is no list");
  assert.equal(typeof bandOf(bare("freeform", { elements: [{ id: "a", type: "divider" }] })), "number", "one element");
  const withEmptyCanvas = changed(WITH_LOOK, (copy) => {
    const home = copy.pages.find((page) => page.slug === "home");
    assert.ok(home);
    home.sections.splice(1, 0, { type: "freeform", props: { elements: [] } } as never);
  });
  const slots = bandSlots(renderPage(withEmptyCanvas, "home"));
  assert.deepEqual(slots, slots.map((_slot, place) => place % 2), "the colours keep alternating around the empty canvas");
  assert.deepEqual(bandSlots(renderPreview(withEmptyCanvas, "home")), slots, "the preview numbers its bands alike");
});

test("an article (look={false}) gets no band and no focus fade; a page still does", () => {
  const readers = readersOf(WITH_LOOK);
  const sections = readers.getPage("home", "el")?.sections ?? [];
  const draw = (look?: boolean) =>
    renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections, locale: "el", readers, ...(look === undefined ? {} : { look }) })));
  const article = draw(false);
  assert.ok(!article.includes("section-band") && !article.includes("data-band") && !article.includes("data-focus-section"));
  assert.ok(draw().includes("section-band") && draw(true).includes("data-focus-section"));
  const post = readFileSync(join(HERE, "..", "app", "[locale]", "blog", "[slug]", "page.tsx"), "utf8");
  assert.match(post, /<SectionRenderer [^>]*look=\{false\}/, "the blog post page draws its sections as an article");
  for (const name of ["[slug]", "about", "contact", "gallery", "privacy", "terms", "cookies"]) {
    const page = readFileSync(join(HERE, "..", "app", "[locale]", name, "page.tsx"), "utf8");
    assert.ok(!page.includes("look={false}"), `${name} is a page of the site: it keeps the look`);
  }
});

test("a theme with the band only (or the focus only) writes only that", () => {
  assert.deepEqual(sectionLookAttributes({ sections: { background: DEFAULT_SECTION_BACKGROUND } }, 3), { "data-band": "1" });
  assert.deepEqual(sectionLookAttributes({ sections: { focus: "fade" } }, 3), { "data-focus-section": "" });
  assert.deepEqual(sectionLookAttributes({ sections: { focus: "fade" } }, 3, false), null);
});

/* ---- the editor's writes ---- */

test("the editor's writes store nothing for «none» and drop `sections` with its last key", () => {
  const withBand = withSectionBackground({}, DEFAULT_SECTION_BACKGROUND);
  assert.deepEqual(withBand, { sections: { background: DEFAULT_SECTION_BACKGROUND } });
  const both = withSectionFocus(withBand, "fadeBlur");
  assert.deepEqual(withSectionBackground(both, null), { sections: { focus: "fadeBlur" } });
  assert.deepEqual(withSectionFocus(withSectionBackground(both, null), null), {});
  assert.deepEqual(withEnterExtra({ motion: { level: "calm" } }, 0), { motion: { level: "calm" } });
  assert.deepEqual(withEnterExtra({ motion: { enterExtra: 300 } }, 0), {});
  assert.deepEqual(withEnterExtra({}, 300), { motion: { enterExtra: 300 } });
});

test("colours are set one slot at a time, the list stays contiguous and holds at most three", () => {
  const start: SectionBackground = { pattern: "flow", colors: ["background"], edge: "soft" };
  assert.deepEqual(withBandColor(start, 1, "surface").colors, ["background", "surface"]);
  assert.equal(withBandColor(start, 2, "surface"), start, "a slot beyond the next free one is refused");
  const three = withBandColor(withBandColor(start, 1, "surface"), 2, "muted");
  assert.deepEqual(three.colors, ["background", "surface", "muted"]);
  assert.equal(withBandColor(three, 3, "muted"), three);
  assert.deepEqual(withBandColor(three, 1, null).colors, ["background"], "removing the second removes the third");
  assert.deepEqual(withBandColor(three, 0, null).colors, ["background"], "never fewer than one");
});

/* ---- contrast ---- */

const PALETTES: { name: string; tokens: Content["theme"]["tokens"] }[] = [
  { name: "base palette", tokens: {} },
  ...THEME_KITS.map((kit) => ({ name: kit.id, tokens: kitTokens(kit) })),
  { name: "the doctor example", tokens: DOCTOR.theme.tokens },
  { name: "dr-deigmatias", tokens: HIS.theme.tokens },
];

test("foreground and muted-foreground reach AA (4.5:1) on every allowed band colour, and on every blend of two of them, in every kit, light and dark", () => {
  const needs = [
    { token: "foreground", minimum: NORMAL_TEXT_MINIMUM },
    { token: "muted-foreground", minimum: NORMAL_TEXT_MINIMUM },
  ];
  for (const strength of TINT_STRENGTHS) {
    for (const { name, tokens } of PALETTES) {
      for (const mode of ["light", "dark"] as const) {
        const palette = resolvePalette(BASE_CSS_TEXT, tokens, mode);
        // Inside a tint band the page shows the darker shades of the brand colour and the secondary text (`tintTextColors`).
        const tintPalette = new Map(palette);
        for (const [variable, shade] of Object.entries(tintTextColors(tokens, strength)[mode])) tintPalette.set(variable, shade);
        for (const color of SECTION_BAND_COLORS) {
          const background = bandColorValue(palette, color, strength);
          assert.match(background, /^#[0-9a-f]{6}$/i, `${name} ${mode} ${color} is a plain colour`);
          const shown = color === TINT_COLOR ? tintPalette : palette;
          if (color === TINT_COLOR) {
            const brandRatio = contrastRatio(shown.get(TINT_BRAND_VARIABLE) ?? "", background);
            assert.ok(brandRatio >= NORMAL_TEXT_MINIMUM, `${name} ${mode} ${strength}: the brand colour on the tint is ${brandRatio.toFixed(2)}:1`);
          }
          for (const need of needs) {
            const ratio = contrastRatio(shown.get(need.token) ?? "", background);
            assert.ok(ratio >= need.minimum, `${name} ${mode} ${strength}: ${need.token} on ${color} is ${ratio.toFixed(2)}:1`);
          }
          for (const other of SECTION_BAND_COLORS) {
            const otherColor = bandColorValue(palette, other, strength);
            // A plain soft alternate band's text is seen on its own colour and, toward a neighbour, on the colours up to the 50/50 mix where the blend meets the next band's.
            const halfway = mixInOklab(otherColor, 50, background);
            const shortfall = stopsShortfall(shown, [background, halfway], needs);
            assert.equal(shortfall, null, `${name} ${mode} ${strength}: ${color} to ${other}: ${JSON.stringify(shortfall)}`);
            // A flow band, and a band whose own background fades the whole way into the next band, end in the next band's full colour: the band before a tint band shows the tint's text colours (`tintTextRules`).
            const wholeShown = color === TINT_COLOR || other === TINT_COLOR ? tintPalette : palette;
            const wholeShortfall = stopsShortfall(wholeShown, [background, otherColor], needs);
            assert.equal(wholeShortfall, null, `${name} ${mode} ${strength}: ${color} flows into ${other}: ${JSON.stringify(wholeShortfall)}`);
          }
        }
      }
    }
  }
});

test("the tint is color-mix(in oklab, brand 8/18/30%, background): the maths matches the browser's, a darker background gives a darker tint, and an unreadable colour gives none", () => {
  assert.equal(mixInOklab("#000000", 50, "#ffffff"), "#636363", "the oklab midpoint of black and white");
  assert.equal(mixInOklab("#1e5f8c", 0, "#ffffff"), "#ffffff");
  assert.equal(mixInOklab("#1e5f8c", 100, "#ffffff"), "#1e5f8c");
  const light = new Map([["gold", "#1e5f8c"], ["background", "#ffffff"]]);
  const dark = new Map([["gold", "#1e5f8c"], ["background", "#101820"]]);
  const lightTint = bandColorValue(light, TINT_COLOR);
  const darkTint = bandColorValue(dark, TINT_COLOR);
  assert.ok(contrastRatio(lightTint, "#ffffff") > 1.05 && contrastRatio(lightTint, "#ffffff") < 1.3, `a soft tint of the page: ${lightTint}`);
  assert.ok(contrastRatio(darkTint, "#101820") > 1 && contrastRatio(darkTint, "#101820") < 1.3, `the dark tint sits on the dark background: ${darkTint}`);
  assert.equal(bandColorValue(new Map([["gold", "color-mix(in srgb, red 50%, blue)"], ["background", "#ffffff"]]), TINT_COLOR), "");
  assert.equal(bandColorValue(light, "background"), "#ffffff");
});

test("the live contrast check judges the band colours (the tint included); an unset look gives the old result", () => {
  const kit = THEME_KITS[0];
  const tokens = kitTokens(kit);
  assert.deepEqual(validateThemeContrast(tokens), validateThemeContrast(tokens, []));
  assert.deepEqual(validateThemeContrast(tokens, ["background", "surface", "secondary", "muted", "tint"]), []);
  const edited = { ...tokens, "--muted": { light: "#7a7a7a", dark: tokens["--muted"].dark }, "--muted-foreground": { light: "#8a8a8a", dark: tokens["--muted-foreground"].dark } };
  assert.deepEqual(validateThemeContrast(edited), validateThemeContrast(edited, []), "no band set: nothing new is judged");
  const withBand = validateThemeContrast(edited, ["background", "muted"]);
  assert.ok(withBand.some((failure) => failure.message.includes("--muted-foreground") && failure.message.includes("--muted ")), "the text on the edited band is refused");
  // Text on the tint is judged as the page shows it there: a muted text that is readable on the page but not on its tint is darkened toward the body text (nothing to refuse) ...
  const tintEdge = { ...tokens, "--background": { light: "#ffffff", dark: tokens["--background"].dark }, "--muted-foreground": { light: "#767676", dark: tokens["--muted-foreground"].dark }, "--gold": { light: "#000000", dark: tokens["--gold"].dark } };
  assert.ok(contrastRatio("#767676", "#ffffff") >= NORMAL_TEXT_MINIMUM);
  assert.equal(validateThemeContrast(tintEdge, ["tint"], "strong").some((failure) => failure.message.includes("--tint")), false);
  assert.ok(validateThemeContrast(tintEdge, ["tint"]).some((failure) => failure.message.includes("--muted-foreground") && failure.message.includes("--tint")), "at the default strength nothing is darkened, so the plain colour is what is judged");
  // ... and refused only when the body text is too weak to darken toward.
  const weakBody = { ...tintEdge, "--foreground": { light: "#8a8a8a", dark: tokens["--foreground"].dark } };
  assert.ok(validateThemeContrast(weakBody, ["tint"], "strong").some((failure) => failure.message.includes("--muted-foreground") && failure.message.includes("--tint")));
  assert.equal(validateThemeContrast(tintEdge, ["background"]).some((failure) => failure.message.includes("--tint")), false);
  // The brand colour is text on the tint (headings, links), judged as the page shows it there (darkened toward the body text where it falls short): refused when even that cannot reach 4.5:1, and only on the tint.
  const paleBrand = { ...tokens, "--background": { light: "#ffffff", dark: tokens["--background"].dark }, "--gold": { light: "#6f8f99", dark: tokens["--gold"].dark } };
  assert.equal(validateThemeContrast(paleBrand, ["tint"], "strong").some((failure) => failure.message.includes("--gold") && failure.message.includes("--tint")), false, "a pale brand colour is darkened on the tint: nothing to refuse there");
  const weakText = { ...paleBrand, "--foreground": { light: "#8a8a8a", dark: tokens["--foreground"].dark } };
  assert.ok(validateThemeContrast(weakText, ["tint"], "strong").some((failure) => failure.message.includes("--gold") && failure.message.includes("--tint")), "with a body text too weak to darken toward, the brand colour on the tint is refused");
  assert.equal(validateThemeContrast(paleBrand, ["background", "muted"]).some((failure) => failure.message.includes("--gold") && failure.message.includes("--muted ")), false, "the other bands do not judge the brand colour");
});

/* ---- the extra entrance time ---- */

test("enterExtra is whole multiples of 50 from 0 to 1000", () => {
  for (let ms = 0; ms <= ENTER_EXTRA_MAX; ms += 50) assert.ok(isEnterExtra(ms), String(ms));
  for (const bad of [-50, 25, 1050, 1.5, "100", null, undefined, Number.NaN]) assert.ok(!isEnterExtra(bad), String(bad));
});

test("the extra is added once, to the level's reveal duration (or the engine's 700 ms with no level); off stays 0 and nothing else changes", () => {
  assert.equal(motionStyleSheet({ motion: { enterExtra: 350 } }), ":root:root{--motion-reveal-duration:1050ms}");
  const calm = motionStyleSheet({ motion: { level: "calm", enterExtra: 350 } });
  assert.ok(calm.includes(`--motion-reveal-duration:${parseFloat(MOTION_VALUES.calm["--motion-reveal-duration"]) + 350}ms`));
  assert.equal(calm.replace(/--motion-reveal-duration:[^;}]+/, ""), motionStyleSheet({ motion: { level: "calm" } }).replace(/--motion-reveal-duration:[^;}]+/, ""));
  assert.ok(motionStyleSheet({ motion: { level: "lively", enterExtra: 1000 } }).includes("--motion-reveal-duration:1900ms"));
  assert.equal(motionStyleSheet({ motion: { level: "off", enterExtra: 500 } }), motionStyleSheet({ motion: { level: "off" } }));
  assert.equal(motionStyleSheet({ motion: { level: "calm", enterExtra: 0 } }), motionStyleSheet({ motion: { level: "calm" } }));
});

test("an entrance that stores its own duration reads that and never the level's: it is untouched by the extra", () => {
  assert.ok(DURATION.startsWith("var(--ra-enter-dur,"), "the entrance's own variable comes first");
  assert.ok(DURATION.includes("var(--motion-reveal-duration,"), "the default is the level's reveal duration, where the extra is added");
  const own = sectionWrapperMotion({ animation: { enter: { effect: "fade", duration: 1400 } } });
  assert.equal(own?.style?.["--ra-enter-dur" as never], "1400ms");
  const standard = sectionWrapperMotion({ animation: { enter: { effect: "fade" } } });
  assert.equal(standard?.style?.["--ra-enter-dur" as never], undefined, "a default-duration entrance writes no duration, so it follows the stylesheet's");
});

test("the editor shows, and the load rule counts, the default duration with the extra added", () => {
  assert.equal(numberDefault("enter", "duration", "fade", "calm").value, 750);
  assert.equal(numberDefault("enter", "duration", "fade", "calm", 350).value, 1100);
  assert.equal(numberDefault("enter", "duration", "fade", null, 350).value, 1050);
  assert.equal(numberDefault("enter", "duration", "fade", "off", 350).value, 700);
  assert.equal(numberDefault("hover", "duration", "lift", "calm", 350).value, 220, "only the entrance is slowed");
  assert.equal(clampLoadTiming({ effect: "fade", delay: 500 }, "calm"), null);
  assert.deepEqual(clampLoadTiming({ effect: "fade", delay: 500 }, "calm", 350), { delay: 400 });
  const load = { enter: { effect: "fade", trigger: "load", delay: 600 } };
  assert.ok(!animationProblems(load, "section").some((problem) => problem.id === "load_too_slow"));
  assert.ok(animationProblems(load, "section", { enterExtra: 350 }).some((problem) => problem.id === "load_too_slow"));
  assert.ok(!animationProblems({ enter: { ...load.enter, duration: 700 } }, "section", { enterExtra: 350 }).some((problem) => problem.id === "load_too_slow"), "an explicit duration is not extended");
});

/* ---- the script's choice ---- */

test("the focus maths: the visible part's distance from the middle of the window, and the opacity at that distance (1 at the middle, 0.4 half a window away)", () => {
  // The primary phone, the same phone sideways, a larger phone sideways, and a desktop.
  for (const windowHeight of [812, 375, 390, 1080]) {
    const half = windowHeight / 2;
    // A section covering the middle (a short one, a tall one, the whole window): distance 0, opacity 1, whatever its height.
    for (const [top, bottom] of [[half - 40, half + 40], [-3 * windowHeight, 5 * windowHeight], [0, windowHeight], [half - 1, half + 1000]]) {
      assert.equal(focusDistance(top, bottom, windowHeight), 0, `${windowHeight}: ${top}..${bottom}`);
      assert.equal(focusOpacity(0, windowHeight), 1);
    }
    // Entering at the bottom edge: half a window away, the minimum; its top at the middle: 0.
    assert.equal(focusDistance(windowHeight, windowHeight + 400, windowHeight), half);
    assert.equal(focusDistance(half, half + 400, windowHeight), 0);
    // Leaving at the top edge, and fully off the window (the farthest).
    assert.equal(focusDistance(-400, 0, windowHeight), half);
    assert.equal(focusDistance(-900, -500, windowHeight), half);
    assert.equal(focusDistance(windowHeight + 10, windowHeight + 500, windowHeight), half);
    // Above the middle and below it: the gap to the nearest visible edge.
    assert.equal(focusDistance(-100, half - 50, windowHeight), 50);
    assert.equal(focusDistance(half + 70, half + 900, windowHeight), 70);
    // The curve: a straight line from 1 at the middle to the minimum at half a window, flat beyond, and the fade scales with the window.
    assert.equal(focusOpacity(half, windowHeight), FOCUS_MIN_OPACITY);
    assert.ok(Math.abs(focusOpacity(half / 2, windowHeight) - (1 + FOCUS_MIN_OPACITY) / 2) < 1e-9, "halfway is halfway");
    assert.equal(focusOpacity(half * 3, windowHeight), FOCUS_MIN_OPACITY);
    assert.equal(focusOpacity(-5, windowHeight), 1);
  }
  // A section filling most of a short (sideways) window is never dimmed: it covers the middle.
  assert.equal(focusOpacity(focusDistance(20, 340, 375), 375), 1);
  assert.equal(focusOpacity(focusDistance(-1000, 300, 375), 375), 1, "a tall section crossing the middle");
  // The same section 100 px past the middle is dimmed more in a short window than in a tall one: the fade distance scales.
  assert.ok(focusOpacity(100, 375) < focusOpacity(100, 812));
  assert.equal(focusDistance(100, 200, 0), 0);
  // The script's strips: the narrowest strip a section touches gives its distance, in steps of half a window / FOCUS_ZONES.
  for (const windowHeight of [812, 375]) {
    const half = windowHeight / 2;
    assert.equal(zoneDistance(1, windowHeight), 0, "a section in the narrowest strip is at the middle");
    assert.equal(zoneDistance(FOCUS_ZONES, windowHeight), half * (FOCUS_ZONES - 1) / FOCUS_ZONES);
    assert.equal(zoneDistance(null, windowHeight), half, "in no strip: off screen, the farthest");
    assert.equal(zoneDistance(FOCUS_ZONES + 1, windowHeight), half);
    assert.ok(zoneDistance(4, windowHeight) > zoneDistance(3, windowHeight), "farther strips are farther");
    assert.ok(focusOpacity(zoneDistance(1, windowHeight), windowHeight) === 1 && focusOpacity(zoneDistance(null, windowHeight), windowHeight) === FOCUS_MIN_OPACITY);
  }
  assert.equal(focusOpacity(50, 0), 1, "a window with no height");
  // The soft curve is what it was whether the strength is named or not.
  for (const distance of [0, 40, 187, 400]) assert.equal(focusOpacity(distance, 812, "soft"), focusOpacity(distance, 812));
});

test("the strong focus maths: 1 at the middle, 0.2 already a third of a window away (a straight line between), flat beyond", () => {
  for (const windowHeight of [812, 375, 1024, 800]) {
    const third = windowHeight / 3;
    assert.equal(focusOpacity(0, windowHeight, "strong"), 1);
    assert.ok(Math.abs(focusOpacity(third / 2, windowHeight, "strong") - 0.6) < 1e-9, "halfway to a third is the middle of 1 and 0.2");
    assert.ok(Math.abs(focusOpacity(windowHeight / 6, windowHeight, "strong") - 0.6) < 1e-9, "a sixth of a window");
    assert.ok(Math.abs(focusOpacity(third, windowHeight, "strong") - FOCUS_STRONG_MIN_OPACITY) < 1e-9, "a third of a window");
    assert.ok(Math.abs(focusOpacity(windowHeight / 2, windowHeight, "strong") - FOCUS_STRONG_MIN_OPACITY) < 1e-9, "the edge");
    assert.ok(Math.abs(focusOpacity(windowHeight * 5, windowHeight, "strong") - FOCUS_STRONG_MIN_OPACITY) < 1e-9);
    assert.equal(focusOpacity(-5, windowHeight, "strong"), 1);
    // Stronger than soft everywhere away from the middle.
    assert.ok(focusOpacity(windowHeight / 6, windowHeight, "strong") < focusOpacity(windowHeight / 6, windowHeight, "soft"));
    // The script's strips: the outermost strips are at the floor, the middle one at 1, and it falls strip by strip.
    assert.ok(Math.abs(focusOpacity(zoneDistance(FOCUS_ZONES, windowHeight), windowHeight, "strong") - FOCUS_STRONG_MIN_OPACITY) < 1e-9);
    assert.equal(focusOpacity(zoneDistance(1, windowHeight), windowHeight, "strong"), 1);
    assert.ok(focusOpacity(zoneDistance(4, windowHeight), windowHeight, "strong") > focusOpacity(zoneDistance(5, windowHeight), windowHeight, "strong"));
  }
  assert.equal(focusOpacity(50, 0, "strong"), 1, "a window with no height");
});

test("the focus maths under the header: the visible area starts at the header's bottom edge, its middle is the clear middle, the top fade mirrors the bottom fade", () => {
  for (const [windowHeight, header] of [[800, 85], [812, 68], [375, 56], [1080, 96]]) {
    const area = windowHeight - header;
    const middle = header + area / 2;
    // A block under the menu (its bottom at the header's edge, then fully above it) is the farthest; one covering the middle is 0.
    assert.equal(focusDistance(header - 60, header, windowHeight, header), area / 2, "scrolled out under the menu: the minimum");
    assert.equal(focusDistance(-500, header - 1, windowHeight, header), area / 2);
    assert.equal(focusDistance(middle - 10, middle + 10, windowHeight, header), 0);
    assert.equal(focusDistance(header - 300, windowHeight + 300, windowHeight, header), 0, "a tall block crossing the middle");
    // The same distance from the middle fades the same above and below it: a heading just under the menu equals a block just entering at the bottom.
    for (const distance of [0, 40, area / 6, area / 3, area / 2]) {
      const above = focusDistance(middle - distance - 50, middle - distance, windowHeight, header);
      const below = focusDistance(middle + distance, middle + distance + 50, windowHeight, header);
      assert.ok(Math.abs(above - below) < 1e-9, `${windowHeight}: ${distance}`);
      for (const strength of ["soft", "strong"] as const) assert.ok(Math.abs(focusOpacity(above, area, strength) - focusOpacity(below, area, strength)) < 1e-9, `${windowHeight} ${strength}: top = bottom`);
    }
    // Part of the block is hidden under the menu: only the part below the header counts.
    assert.equal(focusDistance(header - 200, header + 30, windowHeight, header), middle - (header + 30));
    // The minimum is at the area's edges, a third of the area away for the strong one.
    assert.equal(focusOpacity(area / 2, area), FOCUS_MIN_OPACITY);
    assert.ok(Math.abs(focusOpacity(area / 3, area, "strong") - FOCUS_STRONG_MIN_OPACITY) < 1e-9);
    // The script's strips measure the same area.
    assert.equal(zoneDistance(FOCUS_ZONES, area), (area / 2) * (FOCUS_ZONES - 1) / FOCUS_ZONES);
    assert.equal(zoneDistance(null, area), area / 2);
  }
  assert.equal(focusDistance(100, 200, 800, 0), focusDistance(100, 200, 800), "no header: the whole window");
  assert.equal(focusDistance(100, 200, 100, 100), 0, "a window no taller than the header has no area");
});

test("the focus script takes the strength from the band's attribute, and the editor offers it only while the focus is on", () => {
  const script = readFileSync(join(HERE, "..", "components", "shared", "section-focus.tsx"), "utf8");
  assert.ok(script.includes("band?.getAttribute(FOCUS_SECTION_ATTRIBUTE) === FOCUS_STRONG_ATTRIBUTE_VALUE") && script.includes("strong: state.strong,") && readFileSync(join(HERE, "section-focus.ts"), "utf8").includes('input.strong ? "strong" : "soft"'));
  const editor = readFileSync(join(HERE, "..", "app", "admin", "section-look-editor.tsx"), "utf8");
  assert.ok(/\{focus !== null \? \(\s*<LookRow\s+label="Ένταση εστίασης"/.test(editor), "the row is drawn only with the focus on");
  assert.ok(editor.includes("withFocusStrength(value, next as FocusStrength)") && editor.includes("keys={FOCUS_STRENGTHS}"));
  assert.ok(editor.includes('soft: "Ήπια"') && editor.includes('strong: "Έντονη"'));
  // Drawn: no focus, no row; the focus on, the row with its two choices and the stored value selected.
  const html = (theme: Content["theme"]) => renderToStaticMarkup(createElement(SectionLookEditor, { value: theme, onChange: () => undefined }));
  const label = 'aria-label="Όψη ενοτήτων: Ένταση εστίασης"';
  assert.ok(!html(DOCTOR.theme).includes(label));
  assert.ok(!html(withFocusStrength(DOCTOR.theme, "strong")).includes(label), "a strength with no focus is not offered");
  const soft = html(withSectionFocus(DOCTOR.theme, "fade"));
  assert.ok(soft.includes(label) && soft.includes(">Ήπια</option>") && soft.includes(">Έντονη</option>"));
  assert.ok(/<option value="soft" selected="">/.test(soft));
  assert.ok(/<option value="strong" selected="">/.test(html(withFocusStrength(withSectionFocus(DOCTOR.theme, "fade"), "strong"))));
});

test("the focus script reads only what the observer reports: blocks from the stylesheet's own selector, the area under the header, no scroll handler, reduced motion respected, lazy", () => {
  const script = readFileSync(join(HERE, "..", "components", "shared", "section-focus.tsx"), "utf8");
  assert.ok(script.includes("new IntersectionObserver") && script.includes("rootMargin: zoneMargin(zone, top, areaHeight), threshold: 0"), "strips around the middle of the area under the header, reported on entering and leaving");
  assert.ok(script.includes("querySelectorAll<HTMLElement>(FOCUS_BLOCK_SELECTOR)"), "the blocks are the stylesheet's own list");
  assert.ok(script.includes('CSS.supports?.("animation-timeline: view()") === true) return undefined'), "where the stylesheet's scroll-driven animation exists, the script does nothing");
  assert.ok(script.includes("blockOpacity({ distance: zoneDistance(nearest, areaHeight), areaHeight, strong: state.strong"), "the opacity is the maths' of the visible area");
  assert.ok(!script.includes("holdsText") && !script.includes("FOCUS_TEXT_"), "one floor for every kind of block: no text floor");
  assert.ok(script.includes("atTop && state.firstBand && state.top < areaTop + areaHeight / 2") && script.includes("state.top = entry.boundingClientRect.top"), "at the top only the first band's upper blocks are held sharp, as the stylesheet's guard");
  assert.ok(script.includes("document.querySelector(FOCUS_JUMP_TARGET_ELEMENT_SELECTOR)"), "the jump target is the band-limited one");
  assert.ok(script.includes("block.animate(") && !script.includes("style.setProperty") && !script.includes("transition:"), "a Web Animation of the filter: the block's own transitions and animations are left alone");
  assert.ok(script.includes("prefers-reduced-motion: reduce"), "it never dims for a visitor who asked for less motion");
  assert.ok(!script.includes("setAttribute"), "it sets no attribute on <html>: the stylesheet needs nothing from it");
  assert.ok(!/addEventListener\("scroll"|onscroll|requestAnimationFrame/.test(script), "no scroll handler");
  assert.equal(script.match(/getBoundingClientRect/g)?.length, 1, "the only layout read is the header's bottom edge, when the observers are made");
  assert.ok(script.includes("atTop && state.firstBand"), "the page's first band is in focus at load");
  assert.ok(script.includes('CSS.supports?.("selector(:focus-visible)")') && script.includes("supportsFocusVisible && active"), "no `:focus-visible` is asked of a browser that throws on it");
  assert.ok(script.includes("block.contains(keyboard)"), "the block holding a keyboard focus stays sharp");
  assert.ok(script.includes('addEventListener("resize", measureAgain, { passive: true })') && script.includes('removeEventListener("resize", measureAgain)') && script.includes("new ResizeObserver(measureAgain)"), "a resize (a turned phone) or a header that changes height measures again, and is cleaned up");
  assert.ok(/measureAgain = \(\) => \{[\s\S]*stopObserving\(\);[\s\S]*observe\(\);/.test(script) && script.includes("observers.forEach((observer) => observer.disconnect())"), "the observer is started anew: every block is reported afresh");
  assert.ok(readFileSync(join(HERE, "..", "components", "shared", "section-focus-lazy.tsx"), "utf8").includes("dynamic(() => import("), "the script stays in its own lazy chunk");
});

/* ---- the pages with a layout of their own ---- */

test("a service's page bands its own blocks only for a site with the look; any other site's page is what it was", () => {
  const draw = (doc: Content) => {
    const readers = readersOf(doc);
    const slug = readers.getServicePages("el")[0]?.slug;
    assert.ok(slug, "the example has a service page");
    const texts = {
      services: createTranslator({ locale: "el", messages: el, namespace: "services" }),
      nav: createTranslator({ locale: "el", messages: el, namespace: "nav" }),
      servicePage: createTranslator({ locale: "el", messages: el, namespace: "servicePage" }),
      easyUse: createTranslator({ locale: "el", messages: el, namespace: "easyUse" }),
    };
    const props = serviceDetailProps(readers, "el", slug, texts);
    assert.ok(props);
    return { props, html: renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(ServiceDetail, props))) };
  };
  const plain = draw(DOCTOR);
  assert.equal(plain.props.look, undefined, "no look set: no key at all");
  for (const marker of MARKERS) assert.ok(!plain.html.includes(marker), `the unset page holds ${marker}`);
  const banded = draw(WITH_LOOK);
  const bands = [...banded.html.matchAll(/<div class="section-band" ([^>]*)>/g)].map((match) => match[1]);
  assert.ok(bands.length >= 2, "the intro and the booking call or the other services");
  assert.ok(bands[0].includes('data-band="0"') && bands[0].includes("data-band-first") && bands[1].includes('data-band="1"'));
  assert.ok(bands[bands.length - 1].includes("data-band-last") && bands.slice(0, -1).every((band) => !band.includes("data-band-last")));
  assert.ok(bands.every((band) => band.includes("data-focus-section")), "the focus applies to the same bands");
  assert.equal((banded.html.match(/<h1[ >]/g) ?? []).length, 1, "still one <h1>");
  // The route draws the focus script for the page, and the blog's list and the legal pages take the look too.
  const route = readFileSync(join(HERE, "..", "app", "[locale]", "services", "[service]", "page.tsx"), "utf8");
  assert.ok(route.includes("resolveSectionFocus(builtReaders.content.theme) !== null ? <SectionFocus />"));
  const blog = readFileSync(join(HERE, "..", "app", "[locale]", "blog", "page.tsx"), "utf8");
  assert.ok(blog.includes("hasSectionLook(theme)") && blog.includes("withSectionBand("));
  for (const slug of ["privacy", "terms", "cookies"]) {
    // The legal routes draw through the shared helper, which holds the band frame.
    const route = readFileSync(join(HERE, "..", "app", "[locale]", slug, "page.tsx"), "utf8");
    const legal = readFileSync(join(HERE, "..", "app", "[locale]", "section-page.tsx"), "utf8");
    assert.ok(route.includes("renderLegalPage(") && legal.includes("legalBandFrame(") && legal.includes("bandFrame={bandFrame}"), `${slug} runs its band the full width`);
  }
});

test("the booking card's band on a service page gets room for both blends, only with a soft alternate band", () => {
  const space = "min(180px,24svh)";
  assert.equal(BLEND_BOOK_SPACE, space);
  assert.equal(bookBandClass({ sections: { background: { pattern: "alternate", colors: ["background", "surface"], edge: "soft" } } }), BOOK_BAND_CLASS);
  const none: SectionLookTheme[] = [
    {},
    { sections: { focus: "fade" } },
    { sections: { background: { pattern: "alternate", colors: ["background", "surface"], edge: "hard" } } },
    { sections: { background: { pattern: "flow", colors: ["background", "surface"], edge: "soft" } } },
    { sections: { background: { pattern: "alternate", colors: ["background"], edge: "soft" } } },
  ];
  for (const theme of none) {
    assert.equal(bookBandClass(theme), "");
    assert.ok(!sectionLookStyleSheet(theme).includes(BOOK_BAND_CLASS), "the other looks write no rule");
  }
  const css = sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["background", "surface"], edge: "soft" } } });
  assert.ok(css.includes(`.${BOOK_BAND_CLASS}{padding-top:${space};padding-bottom:calc(${space} + 2.5rem)}`));
  assert.ok(css.includes(`@media (min-width:48rem){:root:root .section-band .${BOOK_BAND_CLASS}{padding-top:${space};padding-bottom:calc(${space} + 3.5rem)}}`));
  type DetailProps = NonNullable<ReturnType<typeof serviceDetailProps>>;
  const draw = (doc: Content, edit: (props: DetailProps) => DetailProps = (props) => props) => {
    const readers = readersOf(doc);
    const slug = readers.getServicePages("el")[0]?.slug;
    assert.ok(slug);
    const texts = {
      services: createTranslator({ locale: "el", messages: el, namespace: "services" }),
      nav: createTranslator({ locale: "el", messages: el, namespace: "nav" }),
      servicePage: createTranslator({ locale: "el", messages: el, namespace: "servicePage" }),
      easyUse: createTranslator({ locale: "el", messages: el, namespace: "easyUse" }),
    };
    const props = serviceDetailProps(readers, "el", slug, texts);
    assert.ok(props);
    return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(ServiceDetail, edit(props))));
  };
  const withSpace = draw(WITH_LOOK);
  assert.equal((withSpace.match(new RegExp(BOOK_BAND_CLASS, "g")) ?? []).length, 1, "the booking card's column only");
  // The class sits on the booking card's own column: its title follows before the next band opens.
  const afterClass = withSpace.slice(withSpace.indexOf(BOOK_BAND_CLASS));
  const titleAt = afterClass.indexOf(el.services.bookTitle);
  const nextBandAt = afterClass.indexOf("section-band");
  assert.ok(titleAt > 0 && (nextBandAt === -1 || titleAt < nextBandAt), "the room is on the booking card's band");
  // No booking button and no phone: the band (if any) holds no card, so it gets no room.
  assert.ok(!draw(WITH_LOOK, (props) => ({ ...props, cta: null, phone: null })).includes(BOOK_BAND_CLASS), "no card, no room");
  // BOOK_BAND_GAPS in section-look.ts repeats this column's bottom space: a change here must change it there too.
  const detailSource = readFileSync(join(HERE, "..", "components", "services", "service-detail.tsx"), "utf8");
  assert.ok(detailSource.includes('const BAND_BOTTOM_SPACE = "pb-10 md:pb-14"'), "BAND_BOTTOM_SPACE changed: update BOOK_BAND_GAPS in section-look.ts");
  const hard = changed(WITH_LOOK, (copy) => {
    copy.theme.sections = { background: { pattern: "alternate", colors: ["background", "surface"], edge: "hard" } };
  });
  assert.ok(!draw(hard).includes(BOOK_BAND_CLASS), "a hard edge's page is what it was");
  assert.ok(!draw(DOCTOR).includes(BOOK_BAND_CLASS));
});

test("a legal page's reading column moves inside its band with a section background, and stays on the <main> without one", () => {
  assert.equal(legalBandFrame("privacy", false), undefined);
  assert.equal(legalBandFrame("about", true), undefined, "only the legal pages have the narrow column");
  const frame = legalBandFrame("terms", true);
  assert.ok(frame);
  // Together the column and the two paddings are the `<main>`'s old frame; each band holds only the column.
  assert.deepEqual([...`${frame.column} ${frame.top} ${frame.bottom}`.split(" ")].sort(), pageFrameClass("terms").split(" ").sort());
  assert.equal(bandFrameClass(frame, false, false), "mx-auto max-w-3xl px-4 md:px-6");
  assert.equal(bandFrameClass(frame, true, false), "mx-auto max-w-3xl px-4 md:px-6 pt-24 md:pt-28");
  assert.equal(bandFrameClass(frame, false, true), "mx-auto max-w-3xl px-4 md:px-6 pb-12");
  assert.equal(bandFrameClass(frame, true, true), "mx-auto max-w-3xl px-4 md:px-6 pt-24 md:pt-28 pb-12");
  const readers = readersOf(WITH_LOOK);
  const sections = (readers.getPage("home", "el")?.sections ?? []).slice(0, 3);
  const draw = (from: ReturnType<typeof readersOf>) =>
    renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections, locale: "el", readers: from, bandFrame: frame })));
  const frames = [...draw(readers).matchAll(/<div class="section-band"[^>]*><div class="(mx-auto max-w-3xl[^"]*)"[^>]*>/g)].map((match) => match[1]);
  assert.equal(frames.length, 3, "every band holds the column");
  assert.equal(draw(readers).split('data-band-frame=""').length - 1, 3, "with the focus the column is marked, so the fade finds the content inside it");
  assert.ok(!draw(readersOf(changed(WITH_LOOK, (copy) => { delete copy.theme.sections!.focus; }))).includes("data-band-frame"), "without the focus the column is not marked");
  assert.ok(frames[0].includes("pt-24") && !frames[0].includes("pb-12"), "the top padding once, on the first band");
  assert.ok(!frames[1].includes("pt-24") && !frames[1].includes("pb-12"), "none in a band between");
  assert.ok(frames[2].includes("pb-12") && !frames[2].includes("pt-24"), "the bottom padding once, on the last band");
  const bare = draw(readersOf(DOCTOR));
  assert.ok(!bare.includes("max-w-3xl"), "a site without the look never gets the frame wrapper");
  // The editor's preview frames a legal page the same way.
  const preview = readFileSync(join(HERE, "..", "app", "admin", "preview", "PreviewApp.tsx"), "utf8");
  assert.ok(preview.includes("legalBandFrame(page.slug,") && preview.includes("bandFrameClass(bandFrame,") && preview.includes("!legalFrame ? pageFrameClass"), "the preview takes the frame off <main> and into the bands");
});

test("a section with the plain tone paints nothing of its own, so the band colour shows; a surface tone keeps its colour and fades at its edges", () => {
  const css = sectionLookStyleSheet({ sections: { background: DEFAULT_SECTION_BACKGROUND } });
  // The only rules that touch a section's own colour name the tone classes: `plain` has none (toneClass("plain") is "").
  assert.equal(toneClass("plain"), "");
  assert.ok(css.includes("section.bg-surface") && !/section\.bg-plain|section:not/.test(css));
});

test("the focus and the engine's plays and still blocks: the properties its lists end with are registered (never inherited), and a block that stands still on a device keeps the focus, with !important, per device", () => {
  const fade = sectionLookStyleSheet({ sections: { focus: "fade" } });
  for (const name of Object.values(FOCUS_JOIN_NAMES)) assert.ok(fade.includes(`@property ${name}{syntax:"*";inherits:false}`), name);
  // The engine writes the same names the focus sets (one source: `css-selectors.ts`).
  assert.deepEqual(Object.values(FOCUS_JOIN_NAMES), ["--ra-focus-a", "--ra-focus-p", "--ra-focus-t", "--ra-focus-r"]);
  for (const [device, query] of Object.entries(DEVICE_QUERIES)) {
    const still = fade.split("}").filter((rule) => rule.includes(`[data-ra-still~="${device}"]`) && rule.includes("focus-in"));
    assert.equal(still.length, 2, `${device}: the later and the first band`);
    assert.ok(fade.includes(`@media ${query}{:root:root:has(`), `${device}: inside its own media query`);
    for (const rule of still) assert.ok(/animation:[^;]*focus-in[^;]*!important;animation-timeline:[^;]*!important;animation-range:[^;]*!important;/.test(rule), `${device}: the focus only, !important`);
  }
  // No focus, nothing of it (the engine's own sheet is pinned in animation-css.test.ts).
  assert.ok(!sectionLookStyleSheet({ sections: { background: { pattern: "flow", colors: ["background", "tint"], edge: "soft" } } }).includes("ra-focus"));
});

/* ---- the four numbers: focusFloor, focusReach, background.tintPercent, background.blendLength ---- */

const SOFT_BAND: SectionBackground = { pattern: "alternate", colors: ["background", "surface"], edge: "soft" };
const FOCUS_HEADER = "var(--site-header-height,4rem)";
const FOCUS_AREA = `(100dvh - ${FOCUS_HEADER})`;

test("the four numbers: the schema takes whole numbers inside the ranges and refuses the rest; the resolvers and the editor's reader agree", () => {
  assert.deepEqual([FOCUS_FLOOR_RANGE, FOCUS_REACH_RANGE, TINT_PERCENT_RANGE, BLEND_LENGTH_RANGE], [{ min: 0, max: 90 }, { min: 10, max: 50 }, { min: 0, max: 40 }, { min: 20, max: 300 }]);
  const parse = (sections: Content["theme"]["sections"]) => parseContent(changed(DOCTOR, (copy) => (copy.theme.sections = sections)));
  const withNumbers = (focusFloor: number, focusReach: number, tintPercent: number, blendLength: number) => ({
    focus: "fade" as const,
    focusFloor,
    focusReach,
    background: { ...SOFT_BAND, colors: ["background", "tint"] as SectionBackground["colors"], tintPercent, blendLength },
  });
  for (const numbers of [withNumbers(0, 10, 0, 20), withNumbers(90, 50, 40, 300), withNumbers(40, 33, 8, 180)]) assert.doesNotThrow(() => parse(numbers));
  const refused: [string, Content["theme"]["sections"]][] = [
    ["floor below 0", withNumbers(-1, 10, 0, 20)],
    ["floor above 90", withNumbers(91, 10, 0, 20)],
    ["reach below 10", withNumbers(0, 9, 0, 20)],
    ["reach above 50", withNumbers(0, 51, 0, 20)],
    ["tint percent above 40", withNumbers(0, 10, 41, 20)],
    ["tint percent below 0", withNumbers(0, 10, -1, 20)],
    ["blend length below 20", withNumbers(0, 10, 0, 19)],
    ["blend length above 300", withNumbers(0, 10, 0, 301)],
    ["a fraction", withNumbers(40.5, 10, 0, 20)],
    ["a string", { focus: "fade", focusFloor: "40" as unknown as number }],
  ];
  for (const [name, sections] of refused) assert.throws(() => parse(sections), `${name} is refused`);
  // The resolvers ignore a stored value that skipped validation, as they do a keyword that is not one.
  const broken = { sections: { focus: "fade", focusFloor: 95, focusReach: 5.5, background: { ...SOFT_BAND, tintPercent: "9", blendLength: 400 } } } as never;
  assert.equal(resolveFocusFloor(broken), undefined);
  assert.equal(resolveFocusReach(broken), undefined);
  assert.equal(resolveBlendLength(broken), undefined);
  assert.deepEqual(resolveSectionBackground(broken), SOFT_BAND);
  assert.equal(resolveTintAmount(resolveSectionBackground(broken)), "soft");
  assert.equal(resolveTintAmount({ tint: "strong", tintPercent: 12 }), 12, "a custom percent wins over the keyword");
  // The editor's reader gives the same verdicts and keeps the numbers.
  const base = { tokens: {}, fonts: {}, textStyles: {}, baseFontSize: null };
  assert.deepEqual(readStoredTheme({ ...base, sections: withNumbers(0, 10, 0, 20) })?.sections, withNumbers(0, 10, 0, 20));
  for (const [name, sections] of refused) assert.equal(readStoredTheme({ ...base, sections }), null, name);
});

test("the focus floor and reach are baked into the keyframes and ranges; the presets and a site without them are exactly what they were", () => {
  const sheetOf = (more: object = {}, strength?: "strong") => sectionLookStyleSheet({ sections: { focus: "fade", ...(strength ? { focusStrength: strength } : {}), ...more } } as SectionLookTheme);
  // Soft with a floor of 10% and a reach of 20%: the keyframes fall to 0.1 and the ranges end a fifth of the visible area from the middle.
  const custom = sheetOf({ focusFloor: 10, focusReach: 20 });
  assert.ok(custom.includes("@keyframes focus-in{from{--focus-in:0.1}to{--focus-in:1}}@keyframes focus-out{from{--focus-out:1}to{--focus-out:0.1}}"));
  const rise = `cover calc(${FOCUS_AREA} / 2 - ${FOCUS_AREA} * 0.2) cover calc(${FOCUS_AREA} / 2)`;
  const fall = `cover calc(100% - ${FOCUS_AREA} / 2) cover calc(100% - ${FOCUS_AREA} / 2 + ${FOCUS_AREA} * 0.2)`;
  assert.ok(custom.includes(`animation-range:${rise},${fall};filter:opacity(min(`), "the ranges of a later band's blocks");
  assert.ok(custom.includes(`animation-range:${rise},${fall},0px calc(${FOCUS_AREA} * 0.25);filter:opacity(min(var(--focus-in),max(`), "the first band's blocks: the same ranges and the guard (on the upper fade)");
  assert.ok(!custom.includes("--focus-in:0.4") && !custom.includes(`cover 0%`) && !custom.includes("cover 100%"), "no preset number is left");
  // A floor alone keeps the strength's own reach; a reach alone keeps its floor; floor 0 is fully transparent.
  assert.ok(sheetOf({ focusFloor: 0 }).includes("--focus-in:0}") && sheetOf({ focusFloor: 0 }).includes("cover 0%"));
  assert.ok(sheetOf({ focusReach: 25 }, "strong").includes("--focus-in:0.2}"));
  assert.ok(sheetOf({ focusFloor: 55 }, "strong").includes(`${FOCUS_AREA} / 3`) && sheetOf({ focusFloor: 55 }, "strong").includes("--focus-in:0.55}"));
  // The preset's own numbers stored as numbers draw the preset: soft 40 / 50 is the unset soft sheet, a reach of 50 is the edge.
  assert.equal(sheetOf({ focusFloor: 40, focusReach: 50 }), sheetOf());
  assert.notEqual(sheetOf({ focusReach: 30 }), sheetOf());
  // Nothing without a focus; a value out of range is ignored.
  assert.equal(sectionLookStyleSheet({ sections: { focusFloor: 10, focusReach: 20 } }), "");
  assert.equal(sheetOf({ focusFloor: 95, focusReach: 5 }), sheetOf());
  assert.equal(sheetOf({ focusFloor: 95, focusReach: 5 }, "strong"), sheetOf({}, "strong"));
  // The effective values (what the editor's sliders show): the preset's, or the stored number.
  assert.deepEqual([effectiveFocusFloor({}), effectiveFocusReach({})], [40, 50]);
  assert.deepEqual([effectiveFocusFloor({ sections: { focusStrength: "strong" } }), Math.round(effectiveFocusReach({ sections: { focusStrength: "strong" } }))], [20, 33]);
  assert.deepEqual([effectiveFocusFloor({ sections: { focusFloor: 7, focusReach: 12 } }), effectiveFocusReach({ sections: { focusFloor: 7, focusReach: 12 } })], [7, 12]);
});

test("the band carries the custom floor and reach as attributes only when the site stores them (the fallback script reads them); everything else is as it was", () => {
  const attributes = (sections: object, withFocus = true) => sectionLookAttributes({ sections } as SectionLookTheme, 3, withFocus);
  assert.deepEqual(attributes({ focus: "fade" }), { "data-focus-section": "" }, "no number: no new attribute");
  assert.deepEqual(attributes({ focus: "fade", focusStrength: "strong" }), { "data-focus-section": "strong" });
  assert.deepEqual(attributes({ focus: "fade", focusFloor: 15 }), { "data-focus-section": "", "data-focus-floor": "15" });
  assert.deepEqual(attributes({ focus: "fade", focusStrength: "strong", focusFloor: 0, focusReach: 25 }), { "data-focus-section": "strong", "data-focus-floor": "0", "data-focus-reach": "25" });
  assert.deepEqual(attributes({ focus: "fade", focusFloor: 95, focusReach: 9 }), { "data-focus-section": "" }, "invalid numbers are not written");
  assert.equal(attributes({ focus: "fade", focusFloor: 15 }, false), null, "the editor's preview draws no focus, so no attribute");
  assert.equal(attributes({ focusFloor: 15 }), null, "numbers without a focus write nothing");
  // The script's maths with them: the floor and the distance where it is reached.
  assert.deepEqual(readFocusNumbers(null, null), {});
  assert.deepEqual(readFocusNumbers("15", "25"), { floor: 15, reach: 25 });
  assert.deepEqual(readFocusNumbers("0", ""), { floor: 0 });
  assert.deepEqual(readFocusNumbers("95", "9"), {}, "out of range is ignored, like the stylesheet's resolvers");
  assert.deepEqual(readFocusNumbers("abc", "2.5"), {});
  const area = 800;
  assert.equal(focusOpacity(0, area, "soft", { floor: 10, reach: 25 }), 1);
  assert.ok(Math.abs(focusOpacity(200, area, "soft", { floor: 10, reach: 25 }) - 0.1) < 1e-9, "the floor is reached at a quarter of the area from the middle");
  assert.ok(Math.abs(focusOpacity(600, area, "soft", { floor: 10, reach: 25 }) - 0.1) < 1e-9, "flat beyond");
  assert.ok(Math.abs(focusOpacity(100, area, "soft", { floor: 10, reach: 25 }) - 0.55) < 1e-9, "a straight line between");
  assert.ok(Math.abs(focusOpacity(400, area, "soft", { floor: 60 }) - 0.6) < 1e-9, "a floor alone keeps the soft reach (the edge)");
  assert.ok(Math.abs(focusOpacity(area / 3, area, "strong", { reach: 50 }) - (1 - 0.8 * (area / 3 / (area / 2)))) < 1e-9, "a reach alone keeps the strong floor");
  for (const strength of FOCUS_STRENGTHS) for (const distance of [0, 50, 133, 267, 400, 900]) {
    assert.equal(focusOpacity(distance, area, strength, {}), focusOpacity(distance, area, strength), "no numbers = the preset");
  }
  // The script wires them in.
  const script = readFileSync(join(HERE, "..", "components", "shared", "section-focus.tsx"), "utf8");
  assert.ok(script.includes("readFocusNumbers(band?.getAttribute(FOCUS_FLOOR_ATTRIBUTE)") && script.includes("state.numbers"));
});

test("tintPercent: the tint mixes exactly that percent, the text contrast follows it (the same search as medium and strong), keywords are unchanged", () => {
  const his = HIS.theme.tokens;
  const band = (extra: object = {}): SectionBackground => ({ pattern: "alternate", colors: ["background", "tint", "surface"], edge: "soft", ...extra }) as SectionBackground;
  const sheet = (extra: object = {}) => lookStyleSheet({ tokens: his, sections: { background: band(extra) } });
  assert.ok(sheet({ tintPercent: 25 }).includes("color-mix(in oklab,var(--gold) 25%,var(--background))"));
  assert.ok(sheet({ tintPercent: 0 }).includes("color-mix(in oklab,var(--gold) 0%,var(--background))"));
  assert.ok(!sheet({ tint: "strong", tintPercent: 12 }).includes(" 30%,var(--background)"), "a custom percent replaces the keyword's");
  // A custom percent equal to a keyword's draws that keyword's sheet (medium and strong), text overrides included.
  assert.equal(sheet({ tintPercent: 30 }), sheet({ tint: "strong" }));
  assert.equal(sheet({ tintPercent: 18 }), sheet({ tint: "medium" }));
  assert.equal(sheet({ tint: "strong", tintPercent: 999 }), sheet({ tint: "strong" }), "an invalid number is ignored");
  // On his teal the brand colour falls under 4.5:1 on a 40% tint; the shade the stylesheet writes reaches it.
  const palette = resolvePalette(BASE_CSS_TEXT, his, "light");
  const tint = bandColorValue(palette, TINT_COLOR, 40);
  assert.equal(tint, mixInOklab("#216676", 40, "#ffffff"));
  const shade = tintTextColors(his, 40).light[TINT_BRAND_VARIABLE];
  assert.ok(shade && contrastRatio("#216676", tint) < NORMAL_TEXT_MINIMUM && contrastRatio(shade, tint) >= NORMAL_TEXT_MINIMUM, `40% tint: ${shade}`);
  assert.ok(sheet({ tintPercent: 40 }).includes(`:root:root .section-band[data-band="1"]{--gold:${shade}`));
  assert.deepEqual(tintTextColors(his, 30), tintTextColors(his, "strong"));
  assert.deepEqual(tintTextColors(his, "soft"), { light: {}, dark: {} }, "the keyword soft: still no override");
  // The live check and the publish gates judge the percent the page shows.
  const weakBody = { ...his, "--foreground": { light: "#8a8a8a", dark: his["--foreground"].dark }, "--muted-foreground": { light: "#767676", dark: his["--muted-foreground"].dark } };
  assert.deepEqual(validateThemeContrast(weakBody, ["tint"], 30), validateThemeContrast(weakBody, ["tint"], "strong"));
  assert.deepEqual(validateThemeContrast(his, ["tint"], 40), []);
  // Choosing a keyword again drops the number; the number never changes the keyword.
  assert.deepEqual(withTintStrength(band({ tintPercent: 25 }), "medium"), band({ tint: "medium" }));
  assert.deepEqual(withTintPercent(band({ tint: "medium" }), 25), band({ tint: "medium", tintPercent: 25 }));
  assert.deepEqual(withTintPercent(band({ tint: "medium", tintPercent: 25 }), null), band({ tint: "medium" }));
});

test("blendLength replaces the 180 px in every soft blend: the layers, the masks, the footer, the booking band's space and the hero backdrop; the caps stay", () => {
  const sheetOf = (extra: object = {}, colors: SectionBackground["colors"] = ["background", "surface"]) => sectionLookStyleSheet({ sections: { background: { ...SOFT_BAND, colors, ...extra } } });
  const reach = "min(90px,45%,24svh)";
  const sheet = sheetOf({ blendLength: 90 });
  assert.ok(sheet.includes(`background-size:100% ${reach},100% ${reach}`), "the band's two blend layers");
  assert.ok(sheet.includes(`rgba(0,0,0,1) ${reach}`), "the mask of a section's own background");
  assert.ok(sheet.includes(`calc(100% - ${reach}`), "the mask's bottom fade");
  assert.ok(sheet.includes(`var(--blend-last)) 0,color-mix(in oklab,var(--surface) 59.3%,var(--blend-last)) calc(${reach}*0.125)`), "the footer's gradient");
  assert.ok(!sheet.includes("180px"), "no preset length is left");
  assert.ok(sheet.includes("padding-top:min(90px,24svh);padding-bottom:calc(min(90px,24svh) + 2.5rem)"), "the booking band's extra space, the window cap kept");
  // 180 stored draws the default, byte for byte; no key is the default.
  assert.equal(sheetOf({ blendLength: 180 }), sheetOf());
  assert.ok(sheetOf().includes(`background-size:100% ${BLEND_REACH},100% ${BLEND_REACH}`) && sheetOf().includes(`padding-top:${BLEND_BOOK_SPACE}`));
  assert.equal(sheetOf({ blendLength: 19 }), sheetOf(), "out of range is ignored");
  // It means something only for a soft alternate edge: a hard edge or a flow draws what it drew.
  const hard: SectionBackground = { ...SOFT_BAND, edge: "hard" };
  const flow: SectionBackground = { ...SOFT_BAND, pattern: "flow" };
  for (const other of [hard, flow]) {
    assert.equal(sectionLookStyleSheet({ sections: { background: { ...other, blendLength: 90 } } }), sectionLookStyleSheet({ sections: { background: other } }));
    assert.equal(resolveBlendLength({ sections: { background: { ...other, blendLength: 90 } } }), undefined);
  }
  assert.equal(resolveBlendLength({ sections: { background: { ...SOFT_BAND, blendLength: 90 } } }), 90);
  // The hero backdrop's foot and top mask follow it too (`readers` passes `resolveBlendLength`); without it the sheet is the old one.
  const backdrop = heroBackdropStyleSheet(true, 90);
  assert.ok(backdrop.includes(`height:${reach}`) && !backdrop.includes(BLEND_REACH));
  assert.equal(heroBackdropStyleSheet(true), heroBackdropStyleSheet(true, undefined));
  assert.ok(heroBackdropStyleSheet(true).includes(`height:${BLEND_REACH}`));
  assert.equal(heroBackdropStyleSheet(true, 180), heroBackdropStyleSheet(true));
  const readers = readersOf(changed(DOCTOR, (copy) => (copy.theme.sections = { background: { ...SOFT_BAND, blendLength: 90 } })));
  assert.ok(readers.getThemeStyleSheet().includes(`background-size:100% ${reach}`));
  // The writer clamps to the range and removes the key.
  assert.equal(withBlendLength(SOFT_BAND, 5).blendLength, 20);
  assert.equal(withBlendLength(SOFT_BAND, 1000).blendLength, 300);
  assert.equal(withBlendLength(SOFT_BAND, 120.4).blendLength, 120);
  assert.deepEqual(withBlendLength(withBlendLength(SOFT_BAND, 120), null), SOFT_BAND);
});

test("a site that stores none of the four numbers is byte for byte what it was: invalid or absent keys change no stylesheet, no attribute, no markup", () => {
  const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);
  const looks = [
    { sections: { background: { ...SOFT_BAND, colors: ["background", "tint", "muted"], tint: "medium" }, focus: "fade" } },
    { sections: { background: { pattern: "alternate", colors: ["background", "tint"], edge: "hard", tint: "strong" }, focus: "fade", focusStrength: "strong" } },
    { sections: { background: { pattern: "flow", colors: ["background", "tint"], edge: "soft" }, focus: "fadeBlur" } },
    { sections: { background: SOFT_BAND } },
    { sections: { focus: "fade", focusStrength: "strong" } },
  ] as SectionLookTheme[];
  const outputOf = (list: SectionLookTheme[]) => list.map((look) => sectionLookStyleSheet(look) + JSON.stringify([0, 1, 2].map((position) => sectionLookAttributes(look, position, true, position === 2, position === 0))) + bookBandClass(look)).join("\n");
  // The same looks with every new key invalid (ignored by the resolvers) or undefined.
  const noisy = looks.map((look) => ({
    sections: { ...look.sections, focusFloor: 200, focusReach: 1, ...(look.sections?.background ? { background: { ...look.sections.background, tintPercent: 41, blendLength: 3 } } : {}) },
  })) as SectionLookTheme[];
  assert.equal(outputOf(noisy), outputOf(looks));
  assert.equal(hash(outputOf(noisy)), hash(outputOf(looks)));
  for (const look of looks) assert.ok(!/data-focus-(floor|reach)/.test(outputOf([look])), "no new attribute without a number");
  // And through the readers: the example's own stylesheet and page markup do not mention a number.
  const markup = renderPage(WITH_LOOK, "home");
  assert.ok(!markup.includes("data-focus-floor") && !markup.includes("data-focus-reach"));
});

test("the editor draws four sliders with number boxes (the «Κίνηση» pair): each shows the preset's value or the stored one, only where it applies; the writers clamp and drop numbers when a preset is picked", () => {
  const html = (theme: Content["theme"]) => renderToStaticMarkup(createElement(SectionLookEditor, { value: theme, onChange: () => undefined }));
  const slider = (markup: string, label: string) => {
    // The field of one label: from its marker to the paragraph that ends it.
    const field = markup.split(`data-section-look-slider="${label}"`)[1]?.split("</p>")[0];
    if (field === undefined) return null;
    const range = /<input type="range"[^>]* value="(\d+)"/.exec(field);
    const box = /<input id="[^"]*-number" type="number"[^>]* value="(\d+)"/.exec(field);
    assert.ok(field.includes(`aria-label="Όψη ενοτήτων: ${label}"`), "the slider is named");
    return { slider: Number(range?.[1]), box: Number(box?.[1]) };
  };
  const withSections = (sections: Content["theme"]["sections"]): Content["theme"] => ({ ...DOCTOR.theme, sections });
  // No look: no slider. Focus on: the two fade sliders at the soft preset (40, 50); strong: 20 and 33; stored numbers win.
  const none = html(DOCTOR.theme);
  for (const label of ["Ελάχιστη ορατότητα", "Απόσταση εξασθένισης", "Ένταση απόχρωσης (ακριβής)", "Μήκος μετάβασης"]) assert.equal(slider(none, label), null, label);
  assert.deepEqual([slider(html(withSections({ focus: "fade" })), "Ελάχιστη ορατότητα"), slider(html(withSections({ focus: "fade" })), "Απόσταση εξασθένισης")], [{ slider: 40, box: 40 }, { slider: 50, box: 50 }]);
  const strongOn = html(withSections({ focus: "fade", focusStrength: "strong" }));
  assert.deepEqual([slider(strongOn, "Ελάχιστη ορατότητα"), slider(strongOn, "Απόσταση εξασθένισης")], [{ slider: 20, box: 20 }, { slider: 33, box: 33 }]);
  const stored = html(withSections({ focus: "fade", focusFloor: 15, focusReach: 22 }));
  assert.deepEqual([slider(stored, "Ελάχιστη ορατότητα"), slider(stored, "Απόσταση εξασθένισης")], [{ slider: 15, box: 15 }, { slider: 22, box: 22 }]);
  assert.ok(stored.includes("Επαναφορά: Ελάχιστη ορατότητα") && !html(withSections({ focus: "fade" })).includes("Επαναφορά: "), "a reset only while a number is stored");
  assert.equal(slider(html(withSections({ focusFloor: 15 })), "Ελάχιστη ορατότητα"), null, "the fade sliders only while the focus is on");
  // The tint slider: only with a tint colour, the keyword's percent (soft 8, medium 18) or the stored one.
  const tinted = (extra: object = {}) => html(withSections({ background: { ...SOFT_BAND, colors: ["background", "tint"], ...extra } as SectionBackground }));
  assert.equal(slider(tinted(), "Ένταση απόχρωσης (ακριβής)")?.slider, 8);
  assert.equal(slider(tinted({ tint: "medium" }), "Ένταση απόχρωσης (ακριβής)")?.slider, 18);
  assert.equal(slider(tinted({ tint: "medium", tintPercent: 25 }), "Ένταση απόχρωσης (ακριβής)")?.slider, 25);
  assert.equal(slider(html(withSections({ background: SOFT_BAND })), "Ένταση απόχρωσης (ακριβής)"), null, "no tint colour, no slider");
  // The blend length: only for alternate + soft; 180 until one is stored.
  assert.deepEqual(slider(html(withSections({ background: SOFT_BAND })), "Μήκος μετάβασης"), { slider: 180, box: 180 });
  assert.equal(slider(html(withSections({ background: { ...SOFT_BAND, blendLength: 90 } })), "Μήκος μετάβασης")?.box, 90);
  assert.equal(slider(html(withSections({ background: { ...SOFT_BAND, edge: "hard" } })), "Μήκος μετάβασης"), null);
  assert.equal(slider(html(withSections({ background: { ...SOFT_BAND, pattern: "flow" } })), "Μήκος μετάβασης"), null);
  // The writers: clamped integers; a preset removes its group's numbers; removing the focus removes the fade numbers.
  assert.deepEqual(withFocusFloor<SectionLookTheme>({}, 500).sections, { focusFloor: 90 });
  assert.deepEqual(withFocusFloor<SectionLookTheme>({}, -3).sections, { focusFloor: 0 });
  assert.deepEqual(withFocusReach<SectionLookTheme>({}, 3).sections, { focusReach: 10 });
  assert.deepEqual(withFocusReach<SectionLookTheme>({}, 80.6).sections, { focusReach: 50 });
  assert.deepEqual(withTintPercent(SOFT_BAND, 99).tintPercent, 40);
  const faded: SectionLookTheme = { sections: { focus: "fade", focusStrength: "strong", focusFloor: 15, focusReach: 22 } };
  assert.deepEqual(withFocusStrength(faded, "strong").sections, { focus: "fade", focusStrength: "strong" }, "picking a preset drops both numbers");
  assert.deepEqual(withFocusStrength(faded, "soft").sections, { focus: "fade" });
  assert.deepEqual(withFocusFloor(faded, null).sections, { focus: "fade", focusStrength: "strong", focusReach: 22 });
  assert.deepEqual(withSectionFocus(faded, null), {}, "no focus, no fade numbers stored");
  assert.deepEqual(withFocusFloor(withFocusFloor<SectionLookTheme>({}, 15), null), {}, "the last key removed removes `sections`");
  // Each is a normal theme edit: the editor (a component without hooks, so it can be called) hands the whole edited theme to `onChange`.
  const writes: Content["theme"][] = [];
  const theme = withSections({ background: { ...SOFT_BAND, colors: ["background", "tint"] }, focus: "fade" });
  const tree = SectionLookEditor({ value: theme, onChange: (next) => writes.push(next) });
  controlProps(tree, "Ελάχιστη ορατότητα")?.onSet?.(15);
  controlProps(tree, "Απόσταση εξασθένισης")?.onSet?.(22);
  controlProps(tree, "Ένταση απόχρωσης (ακριβής)")?.onSet?.(25);
  controlProps(tree, "Μήκος μετάβασης")?.onSet?.(90);
  controlProps(tree, "Ένταση απόχρωσης")?.onChange?.("medium");
  const background = resolveSectionBackground(theme);
  assert.ok(background);
  assert.deepEqual(writes, [
    withFocusFloor(theme, 15),
    withFocusReach(theme, 22),
    withSectionBackground(theme, withTintPercent(background, 25)),
    withSectionBackground(theme, withBlendLength(background, 90)),
    withSectionBackground(theme, withTintStrength(background, "medium")),
  ]);
});

/** The props of the control labelled `label` in a rendered (not mounted) element tree. */
type ControlProps = { label?: string; onSet?: (next: number | null) => void; onChange?: (next: string) => void; children?: unknown };
function controlProps(node: unknown, label: string): ControlProps | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = controlProps(child, label);
      if (found) return found;
    }
    return null;
  }
  if (typeof node !== "object" || node === null || !("props" in node)) return null;
  const props = (node as { props: ControlProps }).props;
  return props.label === label ? props : controlProps(props.children, label);
}

test("the number box of a slider: typing stores only whole numbers inside the range, leaving clamps and stores, an empty box stores nothing", () => {
  // «150» typed into the blend length (20-300): the half-typed «1» and «15» are out of range and store nothing; only «150» is stored.
  const blend = { ...BLEND_LENGTH_RANGE, step: 1 };
  const stored: number[] = [];
  for (const text of ["1", "15", "150"]) {
    const typing = typingNumber(text, false, blend);
    if (typing.kind === "store") stored.push(typing.value);
  }
  assert.deepEqual(stored, [150]);
  const halfTyped = typingNumber("15", false, blend);
  assert.equal(halfTyped.kind, "wait", "a half-typed number stores nothing");
  assert.match(halfTyped.kind === "wait" ? (halfTyped.note ?? "") : "", /20/, "and the line names the range");
  assert.equal(typingNumber("500", false, blend).kind, "wait", "500 is not stored while typing");
  assert.equal(typingNumber("90.5", false, blend).kind, "wait", "a fraction is not a whole number");
  assert.deepEqual(typingNumber("", false, blend), { kind: "empty" }, "an empty box stores nothing");
  assert.equal(typingNumber("-", true, blend).kind, "wait", "text that is no number stores nothing");
  assert.deepEqual(typingNumber("20", false, blend), { kind: "store", value: 20 }, "the range's own ends are stored");
  // Leaving the box: an out-of-range number is clamped and stored; an in-range, empty or untouched box stores nothing more.
  assert.equal(leavingNumber("500", false, blend).store, 300);
  assert.equal(leavingNumber("1", false, blend).store, 20);
  assert.equal(leavingNumber("90.4", false, blend).store, 90);
  assert.equal(leavingNumber("150", false, blend).store, null);
  assert.equal(leavingNumber("", false, blend).store, null);
  assert.equal(leavingNumber(null, false, blend).store, null);
  assert.equal(leavingNumber("95", false, { ...FOCUS_FLOOR_RANGE, step: 1 }).store, 90);
});

test("dr-deigmatias's own look (alternate soft tint 15%, strong fade down to 25%): keyframes, range, attributes, tint and its text colour", () => {
  const sections: Content["theme"]["sections"] = { background: { pattern: "alternate", colors: ["background", "tint"], edge: "soft", tint: "medium", tintPercent: 15 }, focus: "fade", focusStrength: "strong", focusFloor: 25 };
  const theme: Content["theme"] = { ...HIS.theme, sections };
  const sheet = sectionLookStyleSheet(theme);
  assert.ok(sheet.includes("@keyframes focus-in{from{--focus-in:0.25}to{--focus-in:1}}@keyframes focus-out{from{--focus-out:1}to{--focus-out:0.25}}"), "the keyframes fall to 0.25");
  assert.ok(sheet.includes("(100dvh - var(--site-header-height,4rem)) / 3)"), "the strong range: a third of the visible area");
  assert.ok(
    sheet.includes("cover calc((100dvh - var(--site-header-height,4rem)) / 2 - (100dvh - var(--site-header-height,4rem)) / 3) cover calc((100dvh - var(--site-header-height,4rem)) / 2)"),
    "the strong rise",
  );
  assert.ok(!sheet.includes("cover 0% cover calc("), "not the soft range");
  const attributes = sectionLookAttributes(theme, 3);
  assert.equal(attributes?.["data-focus-section"], "strong");
  assert.equal(attributes?.["data-focus-floor"], "25");
  assert.ok(attributes && !("data-focus-reach" in attributes), "no reach stored, no reach attribute");
  assert.ok(sheet.includes("--section-tint:color-mix(in oklab,var(--gold) 15%,var(--background))"), "the 15% tint");
  const background = resolveSectionBackground(theme);
  assert.equal(tintTextColors(HIS.theme.tokens, resolveTintAmount(background)).light["gold-soft"], "#276e80", "the brand-coloured small text on the 15% tint, light theme");
});

/* ---- the «sheet» edge (RS-UI-V06) ---- */

test("sheet edge: the editor offers it third, shows the stored one, and a page's stylesheet follows it there and back", () => {
  const html = (theme: Content["theme"]) => renderToStaticMarkup(createElement(SectionLookEditor, { value: theme, onChange: () => undefined }));
  const background = (edge: SectionBackground["edge"]): SectionBackground => ({ pattern: "alternate", colors: ["background", "surface"], edge });
  const themed = (edge: SectionBackground["edge"]) => withSectionBackground(DOCTOR.theme, background(edge));
  const row = html(themed("sheet")).match(/aria-label="Όψη ενοτήτων: Όριο ανάμεσα στις ενότητες"[^>]*>(.*?)<\/select>/)?.[1] ?? "";
  assert.deepEqual([...row.matchAll(/<option value="([^"]+)"/g)].map((option) => option[1]), ["soft", "hard", "sheet"]);
  assert.ok(row.includes('<option value="sheet" selected="">Φύλλο (κάθε ενότητα πάνω στην προηγούμενη, με στρογγυλές γωνίες)</option>'), row);
  const pageStyles = (edge: SectionBackground["edge"]) => readersOf(changed(DOCTOR, (copy) => (copy.theme = themed(edge)))).getThemeStyleSheet();
  assert.ok(pageStyles("sheet").includes(SHEET_RULE));
  const hard = pageStyles("hard");
  const back = readersOf(changed(DOCTOR, (copy) => (copy.theme = withSectionBackground(themed("sheet"), background("hard"))))).getThemeStyleSheet();
  assert.equal(back, hard);
});

const edgeTheme = (edge: SectionBackground["edge"]): SectionLookTheme => ({ sections: { background: { pattern: "alternate", colors: ["background", "surface"], edge } } });
const SHEET_RULE = `:root:root .section-band:not([data-band-first]){position:relative;margin-top:-2rem;border-top-left-radius:clamp(1.5rem,4vw,3rem);border-top-right-radius:clamp(1.5rem,4vw,3rem);overflow:clip}:root:root .section-band:not([data-band-last]){padding-bottom:2rem}`;

test("sheet edge: the third keyword, accepted by the schema and by the editor's reader, and nothing like it", () => {
  assert.deepEqual([...SECTION_BAND_EDGES], ["soft", "hard", "sheet"]);
  const parse = (edge: string) =>
    parseContent(changed(DOCTOR, (copy) => (copy.theme.sections = { background: { pattern: "alternate", colors: ["background", "surface"], edge: edge as "sheet" } })));
  assert.doesNotThrow(() => parse("sheet"));
  assert.throws(() => parse("sheets"));
  const stored = { tokens: {}, fonts: {}, textStyles: {}, baseFontSize: null, ...edgeTheme("sheet") };
  assert.equal(readStoredTheme(stored)?.sections?.background?.edge, "sheet");
});

test("sheet edge: each band after the first lies over the one above, which gets that room at its foot, in solid colours with no blend", () => {
  assert.deepEqual([SHEET_OVERLAP, SHEET_RADIUS], ["2rem", "clamp(1.5rem,4vw,3rem)"]);
  const css = sectionLookStyleSheet(edgeTheme("sheet"));
  assert.equal(css, sectionLookStyleSheet(edgeTheme("hard")).replace("{display:flow-root}", `{display:flow-root}${SHEET_RULE}`));
  assert.equal(css.split(SHEET_RULE).length, 2, "written once");
  assert.ok(!css.includes("--blend-") && !css.includes("background-image"), css);
  const flow = sectionLookStyleSheet({ sections: { background: { pattern: "flow", colors: ["background", "surface"], edge: "sheet" } } });
  assert.ok(!flow.includes("overflow:clip"), "only the alternating pattern has an edge");
});

test("sheet edge: the soft and the hard stylesheets are what they were before it", () => {
  // Captured from the code before the sheet edge was added, for the same two themes.
  const digest = (edge: "soft" | "hard") => createHash("sha256").update(sectionLookStyleSheet(edgeTheme(edge))).digest("hex");
  assert.equal(digest("soft"), "d23145b54a3f6b01e7732a5dd748ae439d664a97d8d9394f41e7c915248d7765");
  assert.equal(digest("hard"), "d0e61f0817a5fd470845d104e252c02411501cca26336970fa87a2fbaebdc1e1");
});

test("the contact skip link's target sits inside the contact-form band, so a surface section right before it still has a `.section-band` sibling after it", () => {
  const readers = readersOf(WITH_LOOK);
  const bare = (type: string, props: Record<string, unknown> = {}) => ({ type, props }) as unknown as ResolvedSection;
  const sections = [bare("cta-band", { tone: "surface", title: "Call us" }), bare("contact-form", { formId: "contact" })];
  const draw = (editor?: SectionEditorMarks) =>
    renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections, locale: "el", readers, editor })));
  const target = '<span id="page-contact" tabindex="-1" class="sr-only"></span>';
  const html = draw();
  const bands = html.split('<div class="section-band"');
  assert.equal(bands.length, 3, "two bands");
  assert.ok(!bands[1].includes("page-contact"), "the target is not in the first band");
  assert.ok(bands[2].includes(target), "the target is inside the contact-form band");
  assert.ok(/><\/div><div class="section-band" data-band="1"|<\/section><\/div><div class="section-band" data-band="1"/.test(html), "the second band follows the first directly: the `+` sibling rules match");
  // The editor's preview draws the target too, inside the contact-form slot.
  const marks: SectionEditorMarks = { indices: [0, 1], keys: ["a", "b"], Slot: ({ index, children }: SectionSlotProps) => createElement("div", { "data-section-index": index }, children) };
  assert.ok(draw(marks).split('<div data-section-index="1">')[1].includes(target), "the preview has the target");
});

test("an empty concerns section has no band and uses up no colour", () => {
  const readers = readersOf(WITH_LOOK);
  const bare = (type: string, props: Record<string, unknown> = {}) => ({ type, props }) as unknown as ResolvedSection;
  assert.equal(bandPositions([bare("concerns")], "el", readers)[0], null, "no entry, no band");
  assert.equal(bandPositions([bare("concerns", { items: [] })], "el", readers)[0], null, "an empty list, no band");
  assert.equal(typeof bandPositions([bare("concerns", { items: [{ text: "Back pain" }] })], "el", readers)[0], "number", "one entry draws");
});
