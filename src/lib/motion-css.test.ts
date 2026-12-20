import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { animationStyleSheet } from "@/lib/animation/css";
import { ENTER_EFFECTS, FOLLOW_EFFECTS } from "@/lib/animation/vocabulary";
import { MOTION_VARIABLE_NAMES } from "@/lib/motion";
import { REVIEWS_GROUP_BUTTON_CLASS, REVIEWS_GROUP_CARD_CLASS } from "@/lib/parts/recipes";

/**
 * DRK1112: what `globals.css` does with the motion level — read as text, with a small block parser, so a rule that moves
 * something without a reduced-motion answer, a level gate or a safe property fails here, not in a visitor's eyes.
 */

interface Rule {
  selector: string;
  /** The `@media` / `@supports` conditions the rule sits in, outermost first. */
  conditions: string[];
  declarations: Map<string, string>;
}

interface Keyframes {
  name: string;
  properties: Set<string>;
}

const CSS = readFileSync("src/app/globals.css", "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");
const GROUP_AT_RULES = /^@(media|supports|layer|container)\b/;

/** The declarations of one block body as property → value (a nested rule would not parse here; the file has none). */
function readDeclarations(body: string): Map<string, string> {
  const declarations = new Map<string, string>();
  for (const part of body.split(";")) {
    const colon = part.indexOf(":");
    if (colon <= 0) continue;
    declarations.set(part.slice(0, colon).trim(), part.slice(colon + 1).trim());
  }
  return declarations;
}

/** Walks `text`'s blocks, collecting style rules (with their conditions) and keyframes. */
function walk(text: string, conditions: string[], rules: Rule[], keyframes: Keyframes[]) {
  let position = 0;
  while (position < text.length) {
    const open = text.indexOf("{", position);
    if (open < 0) return;
    let depth = 1;
    let close = open + 1;
    while (depth > 0 && close < text.length) {
      if (text[close] === "{") depth++;
      if (text[close] === "}") depth--;
      close++;
    }
    const body = text.slice(open + 1, close - 1);
    // A prelude starts after the last `;` or `}` before the `{` (the file's `@import` and `@custom-variant` lines end in `;`).
    const before = text.slice(position, open);
    const prelude = before.slice(Math.max(before.lastIndexOf(";"), before.lastIndexOf("}")) + 1).trim();
    position = close;
    if (prelude.startsWith("@keyframes")) {
      const properties = new Set<string>();
      for (const frame of body.matchAll(/\{([^{}]*)\}/g)) for (const name of readDeclarations(frame[1]).keys()) properties.add(name);
      keyframes.push({ name: prelude.replace("@keyframes", "").trim(), properties });
    } else if (GROUP_AT_RULES.test(prelude)) {
      walk(body, [...conditions, prelude.replace(/\s+/g, " ")], rules, keyframes);
    } else if (prelude && !prelude.startsWith("@")) {
      rules.push({ selector: prelude.replace(/\s+/g, " "), conditions, declarations: readDeclarations(body) });
    }
  }
}

const rules: Rule[] = [];
const keyframes: Keyframes[] = [];
walk(CSS, [], rules, keyframes);

const REDUCE = "(prefers-reduced-motion: reduce)";
const NO_PREFERENCE = "(prefers-reduced-motion: no-preference)";
const inReduce = (rule: Rule) => rule.conditions.some((condition) => condition.includes(REDUCE));
const inNoPreference = (rule: Rule) => rule.conditions.some((condition) => condition.includes(NO_PREFERENCE));
const printing = (rule: Rule) => rule.conditions.some((condition) => condition.startsWith("@media print"));

/** A rule that moves something over time: an animation that is not `none`, or a transition with a duration. */
function movesOverTime(rule: Rule): boolean {
  const animation = rule.declarations.get("animation") ?? rule.declarations.get("animation-name");
  if (animation !== undefined && !/^none\b/.test(animation)) return true;
  return ["transition", "transition-duration", "transition-property"].some((name) => rule.declarations.has(name));
}

const reduceRules = rules.filter(inReduce);
const reduceText = reduceRules.map((rule) => rule.selector).join(" | ");

test("the parser read the file: the entrance, the reduced-motion block and the keyframes are all found", () => {
  assert.ok(rules.some((rule) => rule.selector === ".reveal-in"), ".reveal-in");
  assert.ok(reduceRules.length >= 6, `reduced-motion rules: ${reduceRules.length}`);
  for (const name of ["reveal-rise", "hero-welcome", "header-shadow", "soft-fade"]) assert.ok(keyframes.some((frame) => frame.name === name), name);
});

test("the entrance reads the level's variables, with today's 32 px over 0.7 s as the fallback of a site that sets no level", () => {
  const pending = rules.find((rule) => rule.selector === ".reveal-pending" && !inReduce(rule) && !printing(rule));
  assert.equal(pending?.declarations.get("transform"), "translateY(var(--motion-reveal-distance, 32px))");
  const entering = rules.find((rule) => rule.selector === ".reveal-in" && !inReduce(rule) && !printing(rule));
  assert.match(entering?.declarations.get("animation") ?? "", /^reveal-rise var\(--motion-reveal-duration, 0\.7s\) cubic-bezier\(0\.21, 0\.47, 0\.32, 0\.98\) var\(--reveal-delay, 0s\) both$/);
});

test("every --motion-* variable the stylesheet reads is one motion.ts writes", () => {
  const read = new Set([...CSS.matchAll(/var\((--motion-[a-z-]+)/g)].map((match) => match[1]));
  assert.ok(read.size >= 6, [...read].join(", "));
  for (const name of read) assert.ok((MOTION_VARIABLE_NAMES as readonly string[]).includes(name), name);
});

test("only opacity, transform, translate and box-shadow are animated by the keyframes: nothing shifts the layout", () => {
  const allowed = new Set(["opacity", "transform", "translate", "box-shadow"]);
  for (const frame of keyframes) {
    for (const property of frame.properties) assert.ok(allowed.has(property), `@keyframes ${frame.name} animates ${property}`);
  }
});

test("every rule that moves something over time is inside no-preference, answered in the reduced-motion block, or a motion-off rule", () => {
  const unanswered = rules.filter((rule) => {
    if (!movesOverTime(rule) || inReduce(rule) || inNoPreference(rule) || printing(rule)) return false;
    // A transition of colours or shadows (never a position) and the opt-out rules need no answer of their own.
    const property = rule.declarations.get("transition-property") ?? rule.declarations.get("transition") ?? "";
    if (rule.declarations.has("animation") === false && !/translate|transform|opacity/.test(property)) return false;
    if (rule.selector.startsWith('[data-motion="off"]') || rule.selector.startsWith(':root[data-motion="off"]')) return false;
    return !reduceText.includes(rule.selector.split(":")[0].trim()) && !reduceText.includes(rule.selector);
  });
  assert.deepEqual(unanswered.map((rule) => rule.selector), []);
});

test("the reduced-motion block: nothing animates, no transition lasts, smooth scrolling is off, a block waiting for its entrance shows", () => {
  const block = reduceRules.map((rule) => ({ selector: rule.selector, declarations: rule.declarations }));
  const universal = block.find((rule) => rule.selector.startsWith(":root[data-motion],"));
  assert.equal(universal?.declarations.get("transition-duration"), "0.01ms !important");
  assert.equal(universal?.declarations.get("scroll-behavior"), "auto !important");
  const animated = block.filter((rule) => rule.declarations.get("animation") === "none !important").map((rule) => rule.selector).join(" | ");
  for (const selector of [
    '[class*="animate-"]',
    ".reveal-in",
    ".ff-enter-fade",
    ".ff-enter-slide-up",
    ".top-rows-return",
    ".m-button",
    "h1 + p.font-display",
    '[data-slot="sheet-content"]',
    '[data-slot="sheet-overlay"]',
    "img[loading=\"lazy\"]",
    "main",
  ]) {
    assert.ok(animated.includes(selector), `reduced motion stops ${selector}`);
  }
  const pending = block.find((rule) => rule.selector === ":root[data-motion] .reveal-pending" && rule.declarations.get("opacity") === "1 !important");
  assert.equal(pending?.declarations.get("transform"), "none !important", "a block waiting for its entrance is shown, in place");
  const lifting = block.find((rule) => rule.selector.includes(".m-card"));
  assert.equal(lifting?.declarations.get("translate"), "none !important", "cards and buttons do not lift");
});

test("under reduced motion the only animation left is position-driven (the menu bar's shadow: no time passes)", () => {
  const stillAnimating = reduceRules.filter((rule) => {
    const animation = rule.declarations.get("animation");
    return animation !== undefined && !animation.startsWith("none");
  });
  assert.deepEqual(stillAnimating.map((rule) => rule.selector.includes("header.fixed")), [true]);
  for (const rule of stillAnimating) {
    assert.match(rule.declarations.get("animation-timeline") ?? "", /^scroll\(/);
    assert.equal(rule.declarations.get("animation-range"), "0 1px", "the shadow is there from the first pixel, with no fade");
  }
});

test("every movement rule of the motion block is gated on the level, so a site that sets no level looks and moves as it did", () => {
  // The motion block starts with the lift's shadow rule (the comments are stripped, so it is found by its selector).
  const start = rules.findIndex((rule) => rule.selector.includes(".m-button:is(:hover, :focus-visible)"));
  assert.ok(start > 0, "the motion block is in the file");
  const block = rules.slice(start).filter((rule) => !rule.selector.startsWith('[data-motion="off"]') && !rule.selector.startsWith(':root[data-motion="off"]'));
  assert.ok(block.length >= 12, `rules in the motion block: ${block.length}`);
  const ungated = block.filter((rule) => !rule.selector.includes("[data-motion"));
  assert.deepEqual(ungated.map((rule) => rule.selector), [], "a rule of the motion block (reduced-motion rules included) that names no level");
  assert.ok(block.some(inReduce), "the reduced-motion rules of the motion block are checked too");
  for (const rule of rules.filter((candidate) => candidate.declarations.has("translate") && !inReduce(candidate) && !candidate.selector.startsWith("[data-motion"))) {
    assert.match(rule.selector, /\[data-motion="(calm"\], \[data-motion="lively|calm|lively)"\]/, rule.selector);
  }
});

test("the level off, and a section's wrapper, switch every movement off, and win over the level's rules", () => {
  const off = rules.filter((rule) => rule.selector.startsWith('[data-motion="off"]'));
  const text = off.map((rule) => `${rule.selector} { ${[...rule.declarations].map(([name, value]) => `${name}: ${value}`).join("; ")} }`).join("\n");
  assert.match(text, /\.reveal-pending \{ opacity: 1 !important; transform: none !important \}/, "a block waiting for its entrance is shown");
  assert.match(text, /\.reveal-in[\s\S]*animation: none !important/);
  assert.match(text, /\.m-card[\s\S]*translate: none !important/, "no lift");
  assert.match(text, /\.m-button[\s\S]*animation: none !important/, "no welcome");
  assert.match(text, /\[data-slot="sheet-content"\][\s\S]*animation: none !important/, "the phone menu opens at once");
  assert.match(text, /\.service-accordion::details-content \{ transition: none !important \}/);
  assert.match(text, /img\[loading="lazy"\][\s\S]*animation: none !important/, "the photo fade stops");
  assert.match(text, /\[class\*="animate-"\][\s\S]*animation: none !important/, "animate-* classes stop");
  const cardChildren = off.find((rule) => rule.selector === '[data-motion="off"] :is(.m-card, [data-audio-facade]) *');
  assert.equal(cardChildren?.declarations.get("scale"), "none !important", "a card's photo and icon do not grow");
  assert.equal(cardChildren?.declarations.get("translate"), "none !important", "a card's arrow does not slide");
  assert.equal(cardChildren?.declarations.get("transition-duration"), "0s !important");
  const root = rules.find((rule) => rule.selector === ':root[data-motion="off"]');
  assert.equal(root?.declarations.get("scroll-behavior"), "auto !important", "smooth scrolling is off with the level");
});

test("the level's own rules: calm and lively for the lift, the welcome, the menu bar and (DRK1113) the photo and page fades, never a site with no level or off", () => {
  const selectors = rules.map((rule) => rule.selector);
  const both = ':root:is([data-motion="calm"], [data-motion="lively"])';
  const fades = selectors.filter((selector) => selector === `${both} img[loading="lazy"]` || selector === `${both} main`);
  assert.equal(fades.length, 2, "the photo fade and the page fade are gated on calm and lively together");
  assert.ok(!selectors.some((selector) => selector.startsWith(':root[data-motion="lively"] img') || selector.startsWith(':root[data-motion="lively"] main')), "no lively-only fade is left");
  const calmSheet = selectors.filter((selector) => selector.startsWith(':root[data-motion="calm"] [data-slot="sheet-content"]'));
  assert.equal(calmSheet.length, 6, "calm's phone menu: the two durations and the four sides");
  const header = rules.filter((rule) => rule.selector.includes("header.fixed.inset-x-0.top-0") && !inReduce(rule));
  assert.equal(header.length, 1);
  assert.equal(header[0].declarations.get("animation-range"), "0 48px");
  assert.ok(header[0].conditions.some((condition) => condition === "@supports (animation-timeline: scroll())"), "only where the browser has scroll timelines");
  assert.ok(inNoPreference(header[0]));
});

test("the lift's shadow keeps Tailwind's focus ring: the ring variables come first in every hover/focus shadow rule (buttons and cards)", () => {
  const lifts = rules.filter((rule) => rule.declarations.has("box-shadow") && /\.m-(button|card)/.test(rule.selector));
  assert.ok(lifts.some((rule) => rule.selector.includes(".m-button:is(:hover, :focus-visible)")), "buttons");
  assert.ok(lifts.some((rule) => rule.selector.includes(".m-card")), "cards");
  for (const rule of lifts) {
    const shadow = rule.declarations.get("box-shadow") ?? "";
    assert.match(shadow, /^var\(--tw-ring-offset-shadow, 0 0 #0000\),\s*var\(--tw-ring-shadow, 0 0 #0000\),/, rule.selector);
  }
});

test("the menu bar's scroll shadow skips a floating bar (its pill card draws its own shadow, the full-width header stays clear)", () => {
  const shadows = rules.filter((rule) => rule.selector.includes("header.fixed.inset-x-0.top-0"));
  assert.ok(shadows.length >= 2, "the scroll shadow and its reduced-motion twin are found");
  for (const rule of shadows) assert.ok(rule.selector.includes(":not([data-shape-floating])"), rule.selector);
});

test("a card that is itself the link lifts like a card that holds one (social-links and review link cards)", () => {
  const lifting = rules.filter((rule) => rule.declarations.has("translate") && rule.selector.includes(".m-card") && !rule.selector.includes("data-motion=\"off\""));
  assert.ok(lifting.length > 0, "the lift rule is found");
  for (const rule of lifting.filter((candidate) => !inReduce(candidate))) assert.ok(rule.selector.includes(".m-card:not(.m-card-static):is(a[href], :has(a[href]))"), rule.selector);
});

test("the reviews strip's group card stays put: only its buttons lift (they are .m-button)", () => {
  const cardRules = rules.filter((rule) => (rule.declarations.has("translate") || rule.declarations.has("box-shadow")) && rule.selector.includes(".m-card") && !rule.selector.includes("data-motion=\"off\"") && !inReduce(rule));
  assert.ok(cardRules.length > 0, "the card lift rules are found");
  for (const rule of cardRules) assert.ok(rule.selector.includes(".m-card-static"), `${rule.selector} must exclude .m-card-static`);
  assert.ok(REVIEWS_GROUP_CARD_CLASS.split(" ").includes("m-card-static"), "the group card carries m-card-static");
  assert.ok(REVIEWS_GROUP_BUTTON_CLASS.split(" ").includes("m-button"), "the group card's buttons lift as buttons");
  // Tailwind's `transition-colors` leaves `translate` and `box-shadow` out: the lift would jump instead of gliding.
  const transition = REVIEWS_GROUP_BUTTON_CLASS.split(" ").find((name) => name.startsWith("transition"));
  assert.ok(transition === "transition-all" || (transition?.includes("translate") && transition.includes("box-shadow")), `the buttons transition the lift: ${transition}`);
});

test("an audio card's play button stops growing with motion off and under reduced motion", () => {
  assert.ok(rules.some((rule) => rule.selector.includes('[data-motion="off"] :is(.m-card, [data-audio-facade]) *') && rule.declarations.get("scale") === "none !important"), "off");
  assert.ok(reduceRules.some((rule) => rule.selector.includes("[data-audio-facade] *") && rule.declarations.get("scale") === "none !important"), "reduced motion");
});

test("the generated entrance and follow sheet (RS-ANIM-03) obeys the same two rules: safe keyframe properties, and every moving rule answered under reduced motion and by «no motion»", () => {
  const section = (animation: object) => ({ type: "prose", props: {}, animation });
  const enter = ENTER_EFFECTS.filter((effect) => effect !== "none").map((effect) => section({ enter: { effect } }));
  const follow = FOLLOW_EFFECTS.filter((effect) => effect !== "none").map((effect) => ({ type: "freeform", props: { elements: [{ layout: { animation: { follow: { effect } } } }] } }));
  const generated = animationStyleSheet({ pages: [{ sections: [...enter, ...follow] }], blocks: {}, theme: {} } as never);
  const generatedRules: Rule[] = [];
  const generatedKeyframes: Keyframes[] = [];
  walk(generated, [], generatedRules, generatedKeyframes);
  assert.ok(generatedKeyframes.length >= ENTER_EFFECTS.length, "the parser read the generated keyframes");
  const allowed = new Set(["opacity", "transform", "translate", "box-shadow"]);
  for (const frame of generatedKeyframes) for (const property of frame.properties) assert.ok(allowed.has(property), `@keyframes ${frame.name} animates ${property}`);
  // The generated sheet is minified, so its media condition has no space after the colon.
  const reducedHere = (rule: Rule) => rule.conditions.some((condition) => condition.includes("prefers-reduced-motion:reduce"));
  const moving = generatedRules.filter((rule) => movesOverTime(rule) && !reducedHere(rule) && !printing(rule) && !rule.selector.startsWith('[data-motion="off"]') && !rule.declarations.get("animation")?.startsWith("none"));
  assert.ok(moving.length >= 4, "the rules that run an animation are found");
  const stoppedByReduce = generatedRules.filter((rule) => reducedHere(rule) && rule.declarations.get("animation") === "none!important").map((rule) => rule.selector).join(" | ");
  const stoppedByOff = generatedRules.filter((rule) => rule.selector.startsWith('[data-motion="off"]') && rule.declarations.get("animation") === "none!important").map((rule) => rule.selector).join(" | ");
  // Each family a rule animates through is named by the rule that stops it: the waiting state, a load entrance, a section wrapper's children, a follow.
  for (const family of ["[data-ra-state]", "[data-ra-enter]", '[data-ra-scope="section"][data-ra-enter] > *', "[data-ra-follow]"]) assert.ok(stoppedByReduce.includes(family), `reduced motion stops ${family}`);
  for (const family of ["[data-ra-state]", "[data-ra-enter]", "[data-ra-scope] > *", "[data-ra-follow]"]) assert.ok(stoppedByOff.includes(family), `«no motion» stops ${family}`);
});
