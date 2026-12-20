import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { HERO_BACKDROP_FADE, HERO_BACKDROP_FADE_NO_BIO, HERO_BACKDROP_SIDE_FADE, heroBackdropStyleSheet, usesClearBackdrop } from "@/lib/hero-backdrop";
import { BAND_LAST_ATTRIBUTE, sectionLookStyleSheet } from "@/lib/section-look";
import { BLEND_STEPS } from "@/lib/test-fixtures/blend-steps";

/*
 * RS-SECTION-LOOK-2: the split hero's background that ends before the text (`doctor-hero` `backdropBehindText: "clear"`): the
 * stylesheet is written only for a site that uses it, and eases the photo out along the same smoothstep as the band blends.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DOCTOR = parseContent(JSON.parse(readFileSync(join(HERE, "..", "..", "content", "examples", "doctor.content.json"), "utf8")));
const FIXED_NOW = Date.UTC(2026, 8, 29, 12, 0, 0);
const SMOOTHSTEP = (x: number) => x * x * (3 - 2 * x);

/** The first doctor hero of `content` (the example has one). */
function heroOf(content: Content) {
  for (const page of content.pages) {
    for (const section of page.sections) if ("type" in section && section.type === "doctor-hero") return section;
  }
  throw new Error("the example has a hero");
}

function withClearHero(): Content {
  const copy = structuredClone(DOCTOR);
  const hero = heroOf(copy);
  hero.props = { ...hero.props, layout: "split", backdropBehindText: "clear" };
  return copy;
}

test("a site that does not use the option gets no CSS for it: not in the stylesheet, not in the markup it reads", () => {
  assert.equal(heroBackdropStyleSheet(false), "");
  assert.equal(usesClearBackdrop(DOCTOR), false);
  const readers = createReaders(DOCTOR, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW });
  assert.ok(!readers.getThemeStyleSheet().includes("data-hero-backdrop"));
  const all = structuredClone(DOCTOR);
  const hero = heroOf(all);
  hero.props = { ...hero.props, backdropBehindText: "all" };
  assert.equal(usesClearBackdrop(all), false, "«Πίσω από όλο το κείμενο» is the hero as it was");
});

test("a site that uses it gets the sheet in its theme stylesheet; the option is found wherever a hero stores it", () => {
  const clear = withClearHero();
  assert.equal(usesClearBackdrop(clear), true);
  const readers = createReaders(clear, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW });
  assert.ok(readers.getThemeStyleSheet().includes(heroBackdropStyleSheet(true)));
  const inBlock = { pages: [], blocks: { hero: { sections: [{ type: "doctor-hero", props: { backdropBehindText: "clear" } }] } } } as unknown as Pick<Content, "pages" | "blocks">;
  assert.equal(usesClearBackdrop(inBlock), true, "a shared block's hero too");
});

test("below md the photo's bottom edge eases out over the bio's 5rem gap; from md its left edge eases in sideways over 180 px (never more than a fifth of the window)", () => {
  assert.equal(HERO_BACKDROP_FADE, "5rem", "the bio keeps `mt-20` (recipes.ts) = 5rem below the buttons");
  assert.equal(HERO_BACKDROP_SIDE_FADE, "min(11.25rem,20vw)");
  const css = heroBackdropStyleSheet(true);
  const [stacked, wide] = css.split("@media (min-width:768px){");
  // Stacked: nine stops from opaque down to nothing at the box's bottom edge, along the smoothstep.
  const bottom = stacked.match(/\[data-hero-backdrop\]\{-webkit-mask-image:linear-gradient\(to bottom,(.*?)\);mask-image/)?.[1] ?? "";
  const bottomAlphas = [...bottom.matchAll(/rgba\(0,0,0,([0-9.]+)\)/g)].map((match) => Number(match[1]));
  assert.equal(bottomAlphas.length, BLEND_STEPS + 1);
  bottomAlphas.forEach((alpha, step) => assert.ok(Math.abs(alpha - (1 - SMOOTHSTEP(step / BLEND_STEPS))) <= 0.001, `stacked stop ${step}: ${alpha}`));
  assert.ok(bottom.startsWith("rgba(0,0,0,1) calc(100% - var(--hero-backdrop-fade,5rem)),") && bottom.endsWith("rgba(0,0,0,0) 100%"), "the fade length is a variable that defaults to the bio's 5rem");
  assert.ok(bottom.includes("calc(100% - var(--hero-backdrop-fade,5rem)*0.5)"), "every stop is a share of that length");
  // A box with no bio under it ends at the section's bottom padding: it fades over 3rem instead.
  assert.equal(HERO_BACKDROP_FADE_NO_BIO, "3rem");
  assert.ok(stacked.includes("[data-hero-backdrop][data-hero-backdrop-no-bio]{--hero-backdrop-fade:3rem}"));
  assert.ok(!wide.includes("--hero-backdrop-fade"), "from md the fade is sideways, the length does not matter");
  // Wide: nothing at the left edge, then up to opaque over the side fade.
  const side = wide.match(/\[data-hero-backdrop\]\{-webkit-mask-image:linear-gradient\(to right,(.*?)\);mask-image/)?.[1] ?? "";
  const sideAlphas = [...side.matchAll(/rgba\(0,0,0,([0-9.]+)\)/g)].map((match) => Number(match[1]));
  assert.equal(sideAlphas.length, BLEND_STEPS + 1);
  sideAlphas.forEach((alpha, step) => assert.ok(Math.abs(alpha - SMOOTHSTEP(step / BLEND_STEPS)) <= 0.001, `side stop ${step}: ${alpha}`));
  assert.ok(side.startsWith("rgba(0,0,0,0) 0,") && side.endsWith("rgba(0,0,0,1) min(11.25rem,20vw)"));
});

test("the photo and the veil keep the band's blends; the hero's band eases the whole way into the next band's colour and the next band starts flat, so the edge is one colour from side to side", () => {
  const css = heroBackdropStyleSheet(true);
  assert.ok(css.includes(":root:root [data-hero-backdrop-layers]{-webkit-mask-image:var(--blend-mask-top)"), "the photo, veil and scrim are masked as ONE group (a veil faded by its own mask dips the pixel), never the text");
  assert.ok(!css.includes("picture>img"), "no layer of its own is masked");
  assert.ok(css.includes("mask-image:var(--blend-mask-top)"), "below md: the top blend only");
  const wide = css.slice(css.indexOf("@media (min-width:768px)"));
  assert.ok(wide.includes("mask-image:var(--blend-mask)"), "from md: the band's whole mask (the bottom fades straight into the next band's colour)");
  assert.ok(!css.includes("--blend-mask-clear"));
  const topMask = css.match(/--blend-mask-top:(linear-gradient\(to bottom,.*?\))\}/)?.[1] ?? "";
  assert.ok(topMask.includes("var(--blend-top-alpha)") && !topMask.includes("calc(100% - "), "the top blend only");
  assert.ok(wide.includes('[data-hero-backdrop]::before{content:"";position:absolute;inset:auto 0 0;height:min(180px,45%,24svh);background:var(--blend-bottom)}'), "a flat layer of the next band's colour under the photo");
  assert.ok(css.indexOf("::before") > css.indexOf("@media (min-width:768px)"), "the flat layer is a computer-width rule: the stacked photo ends above the bio");
  // The band that holds the box: its bottom layer is the whole curve, the next band starts in its own colour, the footer's top is flat after it.
  const whole = css.match(/\.section-band:has\(\[data-hero-backdrop\]\)\{--blend-bottom-layer:(linear-gradient\(to bottom,.*?\))\}/)?.[1] ?? "";
  const shares = [...whole.matchAll(/color-mix\(in oklab,var\(--blend-bottom\) ([0-9.]+)%,var\(--blend-own\)\)/g)].map((match) => Number(match[1]));
  assert.equal(shares.length, BLEND_STEPS - 1, "the two end stops are the plain colours");
  shares.forEach((share, step) => assert.ok(Math.abs(share - 100 * SMOOTHSTEP((step + 1) / BLEND_STEPS)) <= 0.05, `whole-curve stop ${step + 1}: ${share}`));
  assert.ok(whole.endsWith("var(--blend-bottom) 100%)"));
  assert.ok(css.includes(":has([data-hero-backdrop])+.section-band{--blend-top:var(--blend-own)}"));
  assert.ok(css.includes("[data-band-last] [data-hero-backdrop]) footer.bg-surface::before{background-image:none}"));
  assert.ok(BAND_LAST_ATTRIBUTE === "data-band-last" && css.includes(`[${BAND_LAST_ATTRIBUTE}] [data-hero-backdrop])`), "the last band's attribute comes from section-look");
  // It replaces a variable the soft band's layers read: a site whose bands are not soft (flow, hard) is not touched by it.
  const soft = sectionLookStyleSheet({ sections: { background: { pattern: "alternate", colors: ["background", "surface"], edge: "soft" } } });
  assert.ok(soft.includes("--blend-bottom-layer:linear-gradient") && soft.includes("var(--blend-bottom-layer);background-size"));
  assert.ok(!sectionLookStyleSheet({ sections: { background: { pattern: "flow", colors: ["background", "surface"], edge: "soft" } } }).includes("--blend-bottom-layer"));
});
