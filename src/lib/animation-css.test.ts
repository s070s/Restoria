import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { ENTER_FROM, animationStyleSheet } from "@/lib/animation/css";
import { ENTER_LOAD, ENTER_MIDDLE, FOLLOW_ITEM } from "@/lib/animation/css-enter";
import { STILL_QUERIES } from "@/lib/animation/runtime-rules";
import { Animation } from "@/lib/animation/schema";
import { DEVICES, EFFECT_OPTIONS, ENTER_EFFECTS, FOLLOW_EFFECTS, HOVER_EFFECTS, PLAY_EFFECTS } from "@/lib/animation/vocabulary";
import { getPublishedPostBodies } from "@/lib/blog";
import { sectionLookStyleSheet } from "@/lib/section-look";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { fixedReaders } from "@/lib/test-fixtures/spec-harness";

/*
 * RS-ANIM-03: the generated stylesheet of the entrance and follow groups (design 6.2, rules 4, 9-11, 13, 19, 21, 22, 24, 26, 31, 32, 33).
 * The effect ids come from `src/lib/animation/`, and the CSS under test is read as text with a small block parser, so a rule that
 * moves something without an answer, a safe property or enough specificity fails here (this file is scanned by Tailwind like any source).
 */

const ENTER_USED = ENTER_EFFECTS.filter((effect) => effect !== "none");
const FOLLOW_USED = FOLLOW_EFFECTS.filter((effect) => effect !== "none");
const [ENTER_NONE, ENTER_FADE, ENTER_SLIDE, ENTER_ZOOM_IN, , ENTER_FLIP] = ENTER_EFFECTS;
const [, FOLLOW_FADE, FOLLOW_PARALLAX] = FOLLOW_EFFECTS;

interface Rule {
  selector: string;
  conditions: string[];
  declarations: Map<string, string>;
  /** The declaration names in order, so a repeated name (two `animation` lists in one rule) is seen. */
  names: string[];
}

interface Keyframes {
  name: string;
  properties: Set<string>;
  from: string | null;
}

function readDeclarations(body: string): { map: Map<string, string>; names: string[] } {
  const map = new Map<string, string>();
  const names: string[] = [];
  for (const part of body.split(";")) {
    const colon = part.indexOf(":");
    if (colon <= 0) continue;
    const name = part.slice(0, colon).trim();
    names.push(name);
    map.set(name, part.slice(colon + 1).trim());
  }
  return { map, names };
}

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
    const prelude = text.slice(position, open).trim();
    const body = text.slice(open + 1, close - 1);
    position = close;
    if (prelude.startsWith("@keyframes")) {
      const properties = new Set<string>();
      let from: string | null = null;
      for (const frame of body.matchAll(/([a-z0-9%]+)\{([^{}]*)\}/g)) {
        for (const name of readDeclarations(frame[2]).names) properties.add(name);
        if (frame[1] === "from") from = frame[2];
      }
      keyframes.push({ name: prelude.replace("@keyframes", "").trim(), properties, from });
    } else if (/^@(media|supports)\b/.test(prelude)) {
      walk(body, [...conditions, prelude], rules, keyframes);
    } else if (prelude && !prelude.startsWith("@")) {
      const { map, names } = readDeclarations(body);
      rules.push({ selector: prelude, conditions, declarations: map, names });
    }
  }
}

function parse(css: string): { rules: Rule[]; keyframes: Keyframes[] } {
  const rules: Rule[] = [];
  const keyframes: Keyframes[] = [];
  walk(css.replace(/\/\*[\s\S]*?\*\//g, ""), [], rules, keyframes);
  return { rules, keyframes };
}

/** The specificity of a selector list: the strongest of its selectors, as [ids, classes/attributes/pseudo-classes, types]. */
type Specificity = [number, number, number];

function maxSpecificity(list: string): Specificity {
  let best: Specificity = [0, 0, 0];
  for (const selector of splitTopLevel(list)) {
    const value = specificityOf(selector);
    if (value[0] > best[0] || (value[0] === best[0] && (value[1] > best[1] || (value[1] === best[1] && value[2] > best[2])))) best = value;
  }
  return best;
}

function splitTopLevel(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const character of list) {
    if (character === "(" || character === "[") depth++;
    if (character === ")" || character === "]") depth--;
    if (character === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else current += character;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
}

function specificityOf(selector: string): Specificity {
  const total: Specificity = [0, 0, 0];
  let index = 0;
  while (index < selector.length) {
    const character = selector[index];
    if (character === "[") {
      index = selector.indexOf("]", index) + 1;
      total[1]++;
    } else if (character === ".") {
      total[1]++;
      index++;
      while (/[\w-]/.test(selector[index] ?? "")) index++;
    } else if (character === ":") {
      const double = selector[index + 1] === ":";
      index += double ? 2 : 1;
      let name = "";
      while (/[\w-]/.test(selector[index] ?? "")) name += selector[index++];
      let argument = "";
      if (selector[index] === "(") {
        let depth = 1;
        index++;
        while (depth > 0) {
          if (selector[index] === "(") depth++;
          if (selector[index] === ")") depth--;
          if (depth > 0) argument += selector[index];
          index++;
        }
      }
      if (double) total[2]++;
      else if (name === "where") continue;
      else if (name === "is" || name === "not" || name === "has") {
        const inner = maxSpecificity(argument);
        total[0] += inner[0];
        total[1] += inner[1];
        total[2] += inner[2];
      } else total[1]++;
    } else if (/[a-z]/i.test(character)) {
      total[2]++;
      while (/[\w-]/.test(selector[index] ?? "")) index++;
    } else index++;
  }
  return total;
}

const beats = (a: Specificity, b: Specificity) => a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])));
const label = (value: Specificity) => `(${value.join(",")})`;

/** A document whose first page holds the given sections. */
function document(...sections: object[]) {
  return { pages: [{ sections }], blocks: {}, theme: {} };
}

const entrance = (effect: string, extra: object = {}) => ({ type: "prose", props: {}, animation: { enter: { effect, ...extra } } });
const sheetOf = (...sections: object[]) => animationStyleSheet(document(...sections) as never);

/** Every enter effect and every follow effect, one section each (the biggest sheet this task writes). */
const EVERYTHING = animationStyleSheet(
  document(
    ...ENTER_USED.map((effect) => entrance(effect, { direction: "left" })),
    entrance(ENTER_SLIDE, { items: true }),
    { type: "prose", props: {}, animation: { enter: { effect: ENTER_FADE }, reducedMotion: "fade", stillOn: { phone: true, tablet: true, desktop: true } } },
    { type: "freeform", props: { elements: FOLLOW_USED.map((effect) => ({ layout: { animation: { follow: { effect } } } })) } },
  ) as never,
);
const ALL = parse(EVERYTHING);

const GLOBALS = readFileSync("src/app/globals.css", "utf8").replace(/\r\n/g, "\n");
const LEVEL = parse(GLOBALS.replace(/\/\*[\s\S]*?\*\//g, ""));

test("a site that uses no entrance and no follow effect gets no CSS at all (rule 28)", () => {
  assert.equal(animationStyleSheet(document({ type: "prose", props: {} }) as never), "");
  assert.equal(animationStyleSheet(document(entrance(ENTER_NONE)) as never), "", "an explicit none is nothing");
  assert.equal(animationStyleSheet({ pages: [], blocks: {}, theme: {} } as never), "");
});

test("keyframes and rules are written only for the effects the site uses", () => {
  const onlySlide = parse(sheetOf(entrance(ENTER_SLIDE)));
  assert.deepEqual(onlySlide.keyframes.map((frames) => frames.name), [`ra-enter-${ENTER_SLIDE}`], "the slide alone: nobody chose the reduced-motion fade");
  const slideWithFade = parse(sheetOf({ ...entrance(ENTER_SLIDE), animation: { enter: { effect: ENTER_SLIDE }, reducedMotion: "fade" } }));
  assert.deepEqual(slideWithFade.keyframes.map((frames) => frames.name), [`ra-enter-fade`, `ra-enter-${ENTER_SLIDE}`], "the slide and the fade a reduced-motion visitor may get");
  const plainSheet = sheetOf(entrance(ENTER_SLIDE));
  assert.ok(!plainSheet.includes('data-ra-rm="fade"'), "the fade rules of reduced motion only where an element chose them");
  assert.ok(!plainSheet.includes("data-ra-still"), "a device's block only where a stillOn names the device (design rule 26)");
  const phoneOnly = sheetOf({ ...entrance(ENTER_SLIDE), animation: { enter: { effect: ENTER_SLIDE }, stillOn: { phone: true } } });
  assert.ok(phoneOnly.includes('[data-ra-still~="phone"]') && !phoneOnly.includes('[data-ra-still~="tablet"]') && !phoneOnly.includes('[data-ra-still~="desktop"]'), "only the device named");
  assert.ok(!onlySlide.rules.some((rule) => rule.selector.includes(`"${ENTER_ZOOM_IN}"`)), "no rule for an effect the site does not use");
  assert.ok(!sheetOf(entrance(ENTER_SLIDE)).includes("ra-follow-"), "no follow keyframes either");
  const onlyFade = parse(sheetOf(entrance(ENTER_FADE)));
  assert.deepEqual(onlyFade.keyframes.map((frames) => frames.name), [`ra-enter-${ENTER_FADE}`], "the fade effect is its own fade: one keyframes, not two of one name");
  assert.deepEqual(ALL.keyframes.map((frames) => frames.name).filter((name) => name.startsWith("ra-enter-")).sort(), ENTER_USED.map((effect) => `ra-enter-${effect}`).sort());
  assert.deepEqual(ALL.keyframes.map((frames) => frames.name).filter((name) => name.startsWith("ra-follow-")).sort(), FOLLOW_USED.map((effect) => `ra-follow-${effect}`).sort());
});

test("every enter effect starts from one string: the pending rule and the keyframe `from` are the same text (design 6.2)", () => {
  assert.deepEqual(Object.keys(ENTER_FROM).sort(), [...ENTER_USED].sort(), "a start for every effect, and none for an id the schema lacks");
  for (const effect of ENTER_USED) {
    const frames = ALL.keyframes.find((candidate) => candidate.name === `ra-enter-${effect}`);
    assert.equal(frames?.from, ENTER_FROM[effect], `${effect}: the keyframe's from`);
    const pending = ALL.rules.find((rule) => rule.selector.includes(`[data-ra-enter="${effect}"]`) && rule.selector.endsWith('[data-ra-state="pending"]'));
    assert.ok(pending, `${effect}: a pending rule`);
    assert.equal([...pending.declarations].map(([name, value]) => `${name}:${value}`).join(";"), ENTER_FROM[effect], `${effect}: the pending look`);
    assert.ok(pending.selector.includes('[data-ra-scope="section"]') && pending.selector.includes("[data-ra-items]"), `${effect}: acts on the element, a section wrapper's children and the items`);
  }
  assert.ok(Object.keys(ENTER_MIDDLE).every((effect) => ENTER_USED.includes(effect as never)), "a middle frame only for an effect that exists");
});

test("rule 21: keyframes animate only opacity, transform and translate; nothing shifts the layout", () => {
  const allowed = new Set(["opacity", "transform", "translate"]);
  for (const frames of ALL.keyframes) for (const property of frames.properties) assert.ok(allowed.has(property), `@keyframes ${frames.name} animates ${property}`);
  assert.ok(ALL.keyframes.find((frames) => frames.name === `ra-follow-${FOLLOW_PARALLAX}`)?.properties.has("translate"), "a parallax moves by translate, so it composes with an entrance's transform");
  assert.ok(!ALL.keyframes.find((frames) => frames.name === `ra-follow-${FOLLOW_PARALLAX}`)?.properties.has("transform"));
  assert.deepEqual([...(ALL.keyframes.find((frames) => frames.name === `ra-follow-${FOLLOW_FADE}`)?.properties ?? [])], ["opacity"]);
});

test("rule 22: will-change appears only under the running states", () => {
  const withWillChange = ALL.rules.filter((rule) => rule.declarations.has("will-change"));
  assert.ok(withWillChange.length >= 2);
  for (const rule of withWillChange) assert.match(rule.selector, /\[data-ra-state="(in|out)"\]$/, rule.selector);
});

test("rule 31: no element gets two competing animation declarations; several groups are one comma-joined list, the follow last", () => {
  for (const rule of ALL.rules) assert.ok(rule.names.filter((name) => name === "animation").length <= 1, `${rule.selector} declares animation twice`);
  const together = ALL.rules.filter((rule) => rule.selector.includes("[data-ra-follow]") && rule.declarations.has("animation") && rule.selector.includes("[data-ra-enter") && rule.conditions[0]?.startsWith("@supports"));
  assert.equal(together.length, 3, "scroll in, scroll out and load, each with a follow");
  for (const rule of together) {
    const list = rule.declarations.get("animation") ?? "";
    const parts = splitTopLevel(list);
    assert.equal(parts.length, 2, list);
    assert.ok(parts[0].startsWith("var(--ra-n)") && parts[1].startsWith("var(--ra-fn)"), "the entrance first, the follow last");
    assert.equal(rule.declarations.get("animation-timeline"), "auto,view()", "aligned with the list: only the follow has a timeline");
    assert.equal(rule.declarations.get("animation-range"), "normal,var(--ra-fr)");
    assert.ok(rule.conditions.some((condition) => condition.startsWith("@supports (animation-timeline:view())")), "only where the browser has view timelines");
  }
  const outside = ALL.rules.filter((rule) => rule.conditions.length === 0 && rule.selector.includes("data-ra-follow") && rule.declarations.has("animation") && !String(rule.declarations.get("animation")).startsWith("none"));
  assert.deepEqual(outside, [], "outside @supports no follow animation is written: the entrance list alone applies");
});

test("an exit is the entrance backwards, held at its start; a load entrance is a finite animation that ends visible", () => {
  const out = ALL.rules.find((rule) => rule.selector.endsWith('[data-ra-state="out"]') && !rule.selector.includes("data-ra-follow") && rule.conditions.length === 0);
  assert.match(out?.declarations.get("animation") ?? "", /0ms reverse forwards$/);
  const inward = ALL.rules.find((rule) => rule.selector.endsWith('[data-ra-state="in"]') && !rule.selector.includes("data-ra-follow") && rule.conditions.length === 0);
  assert.match(inward?.declarations.get("animation") ?? "", /backwards$/, "plain when it ends, so a later hover or play still works");
  const load = ALL.rules.find((rule) => rule.selector.includes('[data-ra-enter-on="load"]') && !rule.selector.includes("data-ra-follow") && rule.conditions.length === 0);
  assert.match(load?.declarations.get("animation") ?? "", /backwards$/);
  assert.ok(!(load?.declarations.get("animation") ?? "").includes("infinite"), "never endless");
  assert.ok(!(load?.declarations.get("animation") ?? "").includes("--ra-wait"), "a load entrance has no stagger wait");
});

test("rules 9, 10: reduced motion hides and runs nothing, except a `fade` choice, which keeps an opacity-only entrance; off wins", () => {
  const block = ALL.rules.filter((rule) => rule.conditions.includes("@media screen and (prefers-reduced-motion:reduce)"));
  assert.ok(block.length >= 5, "the reduced-motion rules are found");
  for (const rule of block) {
    const animation = rule.declarations.get("animation");
    if (animation === undefined || animation.startsWith("none")) continue;
    assert.match(animation, /^ra-enter-fade /, `${rule.selector}: the only animation left under reduced motion is the fade`);
    assert.ok(animation.endsWith("!important"), "and it outranks the effect's own rule");
    assert.ok(rule.selector.includes('[data-ra-rm="fade"]'), "and only for an element that chose it");
  }
  const stop = block.find((rule) => rule.declarations.get("animation") === "none!important" && rule.selector.includes("[data-ra-state]"));
  assert.ok(stop, "everything with a state, a load entrance or a section child is stopped");
  assert.ok(stop.selector.includes('[data-ra-enter]:not([data-ra-scope])') && stop.selector.includes('[data-ra-scope="section"][data-ra-enter] > *'), "the wrapper's children too");
  assert.equal(stop.declarations.get("opacity"), "1!important");
  assert.ok(stop.selector.includes(':not([data-motion="off"] *)'), "an off scope wins over the fade");
  const pending = block.filter((rule) => rule.selector.endsWith('[data-ra-state="pending"]:not([data-motion="off"] *)'));
  assert.ok(pending.some((rule) => rule.declarations.get("transform") === "none!important" && rule.declarations.has("opacity") === false), "a block already waiting is put back in place");
  assert.ok(pending.some((rule) => rule.declarations.get("opacity") === "0!important"), "a fade still waits hidden");
  const follow = block.find((rule) => rule.selector.includes("[data-ra-follow]") && rule.declarations.get("animation") === "none!important");
  assert.ok(follow, "rule 13: a parallax is off under reduced motion");
  assert.equal(block.filter((rule) => (rule.declarations.get("animation") ?? "").startsWith("ra-enter-fade")).length, 3, "one fade for in, one for out, one for a load entrance");
  const loadFade = block.find((rule) => rule.selector.includes('[data-ra-enter-on="load"][data-ra-rm="fade"]'));
  assert.ok(loadFade, "M2: a load entrance that chose the fade is answered too");
  assert.match(loadFade.declarations.get("animation") ?? "", /^ra-enter-fade .* var\(--ra-enter-delay,0ms\) backwards!important$/, "at its own delay, with no stagger wait");
  assert.equal(loadFade.declarations.get("transform"), "none!important", "and without its movement");
  assert.ok(loadFade.selector.includes('[data-ra-scope="section"][data-ra-enter-on="load"][data-ra-rm="fade"] > *'), "a section wrapper's children too");
  assert.ok(loadFade.selector.endsWith(':not([data-motion="off"] *)'), "off still wins");
  assert.ok(loadFade.selector.includes('[data-ra-rm="fade"]:not([data-ra-scope]):not([data-ra-enter] *)'), "a nested load entrance, which never plays, does not fade either");
  const stopLoad = block.find((rule) => rule.declarations.get("animation") === "none!important" && rule.selector.includes('[data-ra-enter]:not([data-ra-scope])'));
  assert.ok(stopLoad?.selector.includes(':not([data-ra-rm="fade"]'), "the stop rule leaves the load entrances that chose the fade to their own rule");
});

test("rule 11 and the level off: nothing inside moves, a section wrapper's children included, with !important and no prefix", () => {
  const off = ALL.rules.filter((rule) => rule.selector.startsWith('[data-motion="off"]'));
  assert.equal(off.length, 2);
  const stop = off[0];
  for (const part of ["[data-ra-enter]", "[data-ra-hover]", "[data-ra-play]", "[data-ra-follow]", "[data-ra-scope] > *", "[data-ra-state]"]) assert.ok(stop.selector.includes(part), part);
  for (const [name, value] of [["opacity", "1!important"], ["animation", "none!important"], ["transition", "none!important"], ["translate", "none!important"], ["scale", "none!important"], ["rotate", "none!important"]]) assert.equal(stop.declarations.get(name), value, name);
  assert.equal(off[1].declarations.get("transform"), "none!important", "a waiting block is back in place");
});

test("rule 19: print shows everything: nothing waits, nothing is mid-animation", () => {
  const printing = ALL.rules.filter((rule) => rule.conditions.includes("@media print"));
  const state = printing.find((rule) => rule.selector === "[data-ra-state]");
  assert.deepEqual([...(state?.declarations ?? [])], [["opacity", "1!important"], ["transform", "none!important"], ["animation", "none!important"]]);
  const others = printing.find((rule) => rule.selector.includes("[data-ra-follow]"));
  assert.equal(others?.declarations.get("animation"), "none!important", "a load entrance and a follow are stopped too");
});

test("the devices of stillOn: phone, tablet and desktop each stop the element, a section wrapper's children and the items, and put a waiting block back", () => {
  for (const device of DEVICES) {
    const rules = ALL.rules.filter((rule) => rule.selector.includes(`[data-ra-still~="${device}"]`));
    assert.equal(rules.length, 2, device);
    const query = rules[0].conditions[0].replace("@media ", "").replaceAll(" ", "");
    assert.equal(query, STILL_QUERIES[device].replaceAll(" ", ""), `${device}: the script and the stylesheet read the same range`);
    const [stop, pending] = rules;
    for (const [name, value] of [["opacity", "1!important"], ["animation", "none!important"], ["transition", "none!important"], ["translate", "none!important"], ["scale", "none!important"], ["rotate", "none!important"]]) assert.equal(stop.declarations.get(name), value, `${device} ${name}`);
    for (const part of [`[data-ra-scope="section"][data-ra-still~="${device}"] > *`, `[data-ra-items][data-ra-still~="${device}"] [data-ra-state]`]) assert.ok(stop.selector.includes(part), part);
    assert.equal(pending.declarations.get("transform"), "none!important");
  }
});

test("rule 32: an image that enters or plays never gets the level's photo fade, at rest or in any state; the numbers prove it", () => {
  const photoFade = LEVEL.rules.find((rule) => rule.selector.includes('img[loading="lazy"]') && rule.declarations.get("animation-timeline") === "view()");
  assert.ok(photoFade, "the level's photo fade is found in globals.css");
  const fade = maxSpecificity(photoFade.selector);
  const cancel = ALL.rules.find((rule) => rule.selector.includes("img:is(") && rule.declarations.get("animation") === "none");
  assert.ok(cancel, "the cancel rule is written");
  assert.equal(cancel.declarations.get("animation-timeline"), "auto");
  assert.ok(beats(maxSpecificity(cancel.selector), fade), `${label(maxSpecificity(cancel.selector))} must beat ${label(fade)}`);
  assert.ok(cancel.selector.includes(":not(:where([data-ra-follow]"), "an image that follows the scroll keeps its own follow list");
  assert.ok(cancel.selector.includes("[data-ra-enter-on]"), "M1: and so does an image with a load entrance, which has no state to carry it");
  // Every rule that animates and can reach an image outranks the cancel (the cancel sits at (0,4,1)): the states, the load entrance and the combined lists.
  assert.ok(cancel.selector.includes(":where([data-ra-follow],[data-ra-enter-on]:not([data-ra-enter] *))"), "a nested load image, which never plays, keeps the cancel");
  const cancelWeight = maxSpecificity(cancel.selector);
  assert.equal(label(cancelWeight), label([0, 4, 1]), "the cancel stays at (0,4,1)");
  const animating = ALL.rules.filter((rule) => !rule.selector.startsWith("[data-motion") && rule !== cancel && rule.conditions.every((condition) => condition.startsWith("@supports")) && /^(?!none)/.test(rule.declarations.get("animation") ?? "none") && rule.declarations.has("animation") && !rule.selector.includes("img[data-ra-follow]"));
  assert.ok(animating.length >= 6, `the animating rules are found (${animating.length})`);
  for (const rule of animating) {
    for (const part of splitTopLevel(rule.selector.replace(/^:root:root /, ""))) assert.ok(beats(maxSpecificity(rule.selector), cancelWeight) || part.includes("data-ra-follow"), `${rule.selector.slice(0, 70)}: ${label(maxSpecificity(rule.selector))} must beat the cancel ${label(cancelWeight)}`);
  }
  const loadRule = ALL.rules.find((rule) => rule.selector.includes('[data-ra-enter-on="load"]') && !rule.selector.includes("data-ra-follow") && rule.conditions.length === 0 && rule.declarations.has("animation"));
  assert.ok(loadRule && beats(maxSpecificity(loadRule.selector), cancelWeight), "the load entrance outranks the cancel, so an image with one animates");
  const states = ALL.rules.filter((rule) => /\[data-ra-state="(in|out)"\]$/.test(rule.selector) && rule.declarations.has("animation"));
  assert.ok(states.length >= 2);
  for (const rule of states) assert.ok(beats(maxSpecificity(rule.selector), fade), `${rule.selector}: ${label(maxSpecificity(rule.selector))} must beat ${label(fade)}`);
  const follow = ALL.rules.find((rule) => rule.selector.includes("img[data-ra-follow]"));
  assert.ok(follow && beats(maxSpecificity(follow.selector), fade), "a follow on an image beats it too");
  assert.equal(follow.declarations.get("animation-range"), "var(--ra-fr)");
  const photoFadeInState = LEVEL.rules.filter((rule) => rule.declarations.get("animation-timeline") === "view()");
  assert.ok(photoFadeInState.length >= 1);
});

test("rule 33: a .m-button or .m-card with a parallax leaves the level lift: the reset outranks every level rule it overrides and keeps the focus ring", () => {
  const reset = ALL.rules.filter((rule) => rule.selector.includes(":is(.m-button,.m-card)") && rule.selector.includes(`[data-ra-follow="${FOLLOW_PARALLAX}"]`));
  assert.equal(reset.length, 2, "rest and hover/focus");
  const [rest, hover] = reset;
  const lifts = LEVEL.rules.filter((rule) => (rule.declarations.has("translate") || rule.declarations.has("box-shadow") || rule.declarations.has("transition-property")) && /\.m-(button|card)/.test(rule.selector) && !rule.selector.startsWith('[data-motion="off"]') && !rule.conditions.some((condition) => condition.includes("prefers-reduced-motion: reduce")));
  assert.ok(lifts.length >= 3, `the level's lift rules are found (${lifts.length})`);
  for (const rule of lifts) {
    const pressed = rule.selector.includes(":active");
    const onHover = /:(hover|focus-visible|focus-within)/.test(rule.selector);
    if (pressed) continue;
    const target = onHover ? maxSpecificity(hover.selector) : maxSpecificity(rest.selector);
    assert.ok(beats(target, maxSpecificity(rule.selector)), `${onHover ? "hover" : "rest"} reset ${label(target)} must beat ${rule.selector} ${label(maxSpecificity(rule.selector))}`);
  }
  assert.equal(rest.declarations.get("translate"), "none");
  assert.equal(hover.declarations.get("translate"), "none");
  assert.match(hover.declarations.get("box-shadow") ?? "", /^var\(--tw-ring-offset-shadow,0 0 #0000\),var\(--tw-ring-shadow,0 0 #0000\)$/, "the focus ring stays, the lift's shadow goes");
  assert.ok(!hover.declarations.get("box-shadow")?.includes("none"));
  assert.ok(rest.declarations.get("transition-property")?.includes("border-color"), "colours still change");
  assert.ok(!sheetOf(entrance(ENTER_SLIDE)).includes(".m-button"), "no reset without a parallax");
});

test("the entrance outranks the top section's welcome animation of a .m-button (globals.css), in every state it animates", () => {
  const welcome = LEVEL.rules.find((rule) => rule.declarations.get("animation")?.startsWith("hero-welcome"));
  assert.ok(welcome, "the welcome rule is found");
  const target = maxSpecificity(welcome.selector);
  const animating = ALL.rules.filter((rule) => rule.declarations.has("animation") && rule.selector.includes("data-ra-enter") && !rule.selector.startsWith("@") && !String(rule.declarations.get("animation")).startsWith("none"));
  assert.ok(animating.length >= 4);
  for (const rule of animating.filter((candidate) => candidate.conditions.length === 0 || candidate.conditions[0].startsWith("@supports"))) {
    assert.ok(beats(maxSpecificity(rule.selector), target), `${rule.selector.slice(0, 80)}: ${label(maxSpecificity(rule.selector))} must beat the welcome ${label(target)}`);
  }
});

test("rule 36: no generated selector names a site kind; the hook classes appear only beside a data-ra-* mark", () => {
  for (const rule of ALL.rules) {
    for (const part of splitTopLevel(rule.selector)) {
      if (/\.m-(button|card)/.test(part)) assert.ok(part.includes("data-ra-"), `${part}: a hook class without a mark`);
    }
    for (const kind of [".site-button", ".site-card", "svg.", "img[loading", "[data-slot"]) assert.ok(!rule.selector.includes(kind), `${rule.selector} names ${kind}`);
  }
});

test("every generated selector starts with :root:root (or more); the off and print blocks and the keyframes are the exceptions", () => {
  for (const rule of ALL.rules) {
    if (rule.selector.startsWith('[data-motion="off"]') || rule.conditions.includes("@media print")) continue;
    for (const part of splitTopLevel(rule.selector)) assert.ok(part.startsWith(":root:root"), part.slice(0, 70));
  }
});

test("horizontal and diagonal entrances clip <main> sideways, only when one is used (design 6.2)", () => {
  assert.ok(!sheetOf(entrance(ENTER_SLIDE)).includes("overflow-x"), "a rise needs no clip");
  assert.ok(!sheetOf(entrance(ENTER_FADE)).includes("overflow-x"));
  for (const direction of ["left", "right", "upLeft", "downRight"]) assert.ok(sheetOf(entrance(ENTER_SLIDE, { direction })).includes(":root:root main{overflow-x:clip}"), direction);
  assert.ok(sheetOf(entrance(ENTER_FLIP, { direction: "left" })).includes("overflow-x") === false, "a flip turns in place: it never leaves its column");
  assert.ok(EVERYTHING.includes("overflow-x:clip"));
});

test("a flip turns about X for up and down and about Y for left and right", () => {
  const css = sheetOf(entrance(ENTER_FLIP, { direction: "left" }));
  const sides = parse(css).rules.filter((rule) => rule.selector.includes("[data-ra-enter-dir="));
  assert.deepEqual(sides.map((rule) => rule.selector.match(/enter-dir="(\w+)"/)?.[1]), ["down", "left", "right"], "up is the default, so it needs no rule");
  assert.ok(sides.find((rule) => rule.selector.includes('"left"'))?.declarations.has("--ra-flip-y"));
  assert.ok(sides.find((rule) => rule.selector.includes('"down"'))?.declarations.has("--ra-flip-x"));
});

test("rule 26: the sheet of every entrance and follow effect stays within the budget (16 KB for every effect of the design)", () => {
  const size = Buffer.byteLength(EVERYTHING);
  assert.ok(size <= 16 * 1024, `${size} bytes`);
  // RS-ANIM-04 adds hover and play to the same sheet; this is what the entrance half costs, recorded in docs/owner/MOTION-AUDIT/.
  assert.ok(size <= 13 * 1024, `the entrance and follow half grew to ${size} bytes`);
});

test("the document's own animation and a blog post's body: an effect used only in a post gets its rules (design 6.2 gap)", () => {
  const plain = document({ type: "prose", props: {} });
  assert.equal(animationStyleSheet(plain as never), "");
  const post = [entrance(ENTER_ZOOM_IN)];
  const css = animationStyleSheet(plain as never, post);
  assert.ok(css.includes(`@keyframes ra-enter-${ENTER_ZOOM_IN}`), "the post's effect has its keyframes");
  assert.ok(css.includes(`[data-ra-enter="${ENTER_ZOOM_IN}"]`));
  const doc = parseContent(JSON.parse(readFileSync("content/examples/doctor.content.json", "utf8")));
  const readers = createReaders(doc, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, extraSections: () => post });
  assert.ok(readers.getThemeStyleSheet().includes(`ra-enter-${ENTER_ZOOM_IN}`), "the theme stylesheet carries it");
  assert.ok(!fixedReaders(doc).getThemeStyleSheet().includes("ra-enter-"), "without a source the stylesheet is as before");
  let reads = 0;
  const counted = createReaders(doc, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, extraSections: () => { reads++; return post; } });
  counted.getThemeStyleSheet();
  counted.getThemeStyleSheet();
  assert.equal(reads, 1, "the posts are read once per readers, not per page");
});

test("getPublishedPostBodies reads the bodies of the published posts only, and nothing for a site without a blog", () => {
  const folder = mkdtempSync(join(tmpdir(), "anim-blog-"));
  try {
    assert.deepEqual(getPublishedPostBodies(folder), [], "no _index.json: no posts");
    const entry = (slug: string, status: string) => ({ slug, status, title: { el: slug, en: slug }, excerpt: { el: "", en: "" }, coverImage: null, categories: [], tags: [], publishedAt: "2026-01-01", updatedAt: "2026-01-01" });
    writeFileSync(join(folder, "_index.json"), JSON.stringify([entry("one", "published"), entry("two", "draft"), entry("gone", "published")]));
    const body = (effect: string) => [{ type: "prose", props: {}, animation: { enter: { effect } } }];
    writeFileSync(join(folder, "one.json"), JSON.stringify({ ...entry("one", "published"), body: body(ENTER_ZOOM_IN) }));
    writeFileSync(join(folder, "two.json"), JSON.stringify({ ...entry("two", "draft"), body: body(ENTER_FADE) }));
    mkdirSync(join(folder, "empty"));
    const bodies = getPublishedPostBodies(folder);
    assert.equal(bodies.length, 1, "the draft and the post whose file is missing are left out");
    assert.equal((bodies[0] as { animation?: { enter?: { effect?: string } } }).animation?.enter?.effect, ENTER_ZOOM_IN);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("L1: a load entrance inside another entrance does not move twice; L2: a parallax on a .m-button outranks the welcome", () => {
  const load = ALL.rules.find((rule) => rule.selector.includes('[data-ra-enter-on="load"]') && !rule.selector.includes("data-ra-follow") && rule.conditions.length === 0 && rule.declarations.has("animation"));
  assert.ok(load?.selector.includes(":not([data-ra-enter] *)"), "the element form skips what sits inside an entrance");
  const welcome = LEVEL.rules.find((rule) => rule.declarations.get("animation")?.startsWith("hero-welcome"));
  assert.ok(welcome);
  const button = ALL.rules.find((rule) => rule.selector.includes(".m-button[data-ra-follow]") && rule.declarations.has("animation-timeline") && rule.conditions[0]?.startsWith("@supports"));
  assert.ok(button, "the follow rule has a button form");
  const buttonForm = splitTopLevel(button.selector).find((part) => part.includes(".m-button"));
  assert.ok(buttonForm && beats(specificityOf(buttonForm), maxSpecificity(welcome.selector)), `${buttonForm}: ${label(specificityOf(buttonForm ?? ""))} must beat the welcome ${label(maxSpecificity(welcome.selector))}`);
});

test("L7: a light speed leans against the side it comes from: the direction is written and the right side flips the lean", () => {
  const [, , , , , , , LIGHT_SPEED] = ENTER_EFFECTS;
  assert.ok(ENTER_FROM[LIGHT_SPEED].includes("var(--ra-skew,-1)"), "from the right (the default) it leans back, as before");
  const rules = parse(sheetOf(entrance(LIGHT_SPEED, { direction: "right" }))).rules.filter((rule) => rule.selector.includes("[data-ra-enter-dir="));
  assert.deepEqual(rules.map((rule) => rule.selector.match(/enter-dir="(\w+)"/)?.[1]), ["right"]);
  assert.equal(rules[0].declarations.get("--ra-skew"), "1");
});

/*
 * RS-ANIM-04: the hover, attention/loop and click groups (design 2.1, 4.3, 6.2 and 7, rules 1, 2, 4, 5, 7, 8, 14, 15, 21, 22, 31, 33, 34, 36).
 * One fixture holds every effect with every variant, target and trigger, an entrance, a scroll-linked effect and the site's image and icon kinds.
 */

const [, HOVER_LIFT, HOVER_SCALE_UP, HOVER_SCALE_DOWN, HOVER_ROTATE, HOVER_SKEW, HOVER_GLOW, HOVER_FILL, HOVER_LINE, HOVER_FRAME] = HOVER_EFFECTS;
const [, PLAY_PULSE, , , PLAY_SHAKE, PLAY_SWING, , , , , , PLAY_BOB, PLAY_FLASH] = PLAY_EFFECTS;
const HOVER_USED = HOVER_EFFECTS.filter((effect) => effect !== "none");
const PLAY_USED = PLAY_EFFECTS.filter((effect) => effect !== "none");
const TRIGGERS = ["load", "scroll", "click", "hover"] as const;
/** The focus form of every pointer rule (design 6.2): the same declarations outside the hover query. */
const FOCUS_FORM = ":is(:focus-visible,:has(:focus-visible))";
const NOT_FOCUSED = ":not(:focus-visible,:has(:focus-visible))";

/** Every value one hover effect can store: plain, each variant, each target. */
function hoverValues(effect: string): object[] {
  const options = EFFECT_OPTIONS.hover[effect];
  const targets = (options.targets ?? []).filter((target) => target !== "self");
  return [{ effect }, ...(options.variants ?? []).map((variant) => ({ effect, variant })), ...targets.map((target) => ({ effect, target }))];
}

/** Every value one play effect can store: each trigger, each variant, each target. */
function playValues(effect: string): object[] {
  const options = EFFECT_OPTIONS.play[effect];
  const targets = (options.targets ?? []).filter((target) => target !== "self");
  return [
    ...TRIGGERS.map((trigger) => ({ effect, trigger, ...(trigger === "hover" ? { repeat: "infinite" } : {}) })),
    ...(options.variants ?? []).map((variant) => ({ effect, trigger: "click", variant })),
    ...targets.flatMap((target) => TRIGGERS.map((trigger) => ({ effect, trigger, target }))),
  ];
}

const hoverAnimations = [
  ...HOVER_USED.flatMap(hoverValues),
  { effect: HOVER_LIFT, shadow: false },
  { effect: HOVER_SCALE_UP, shadow: true },
  { effect: HOVER_GLOW, tone: "primary" },
].map((hover) => ({ hover }));
const playAnimations = PLAY_USED.flatMap(playValues).map((play) => ({ play }));

/** A document with one freeform section holding the given animations, an entrance section, and the site's kinds. */
function playground(animations: object[], extra: { theme?: object; sections?: object[] } = {}) {
  const elements = animations.map((animation) => ({ layout: { animation: Animation.parse(animation) } }));
  return { pages: [{ sections: [{ type: "freeform", props: { elements } }, ...(extra.sections ?? [])] }], blocks: {}, theme: extra.theme ?? {} } as never;
}

const KINDS = { motion: { components: { image: { hover: { effect: HOVER_SCALE_UP } }, icon: { play: { effect: PLAY_PULSE, trigger: "hover" } } } } };
const FULL_CSS = animationStyleSheet(
  playground([...hoverAnimations, ...playAnimations, { follow: { effect: FOLLOW_PARALLAX } }, { follow: { effect: FOLLOW_FADE } }], {
    theme: KINDS,
    sections: [{ ...entrance(ENTER_SLIDE), animation: { enter: { effect: ENTER_SLIDE }, stillOn: { phone: true, tablet: true, desktop: true }, reducedMotion: "fade" } }, entrance(ENTER_FADE, { trigger: "load" })],
  }),
);
const FULL = parse(FULL_CSS);
const playOnly = (...animations: object[]) => parse(animationStyleSheet(playground(animations)));
const orderOf = (rule: Rule) => FULL.rules.indexOf(rule);
const mentions = (rule: Rule, text: string) => rule.selector.includes(text);

/** The pointer rules: written inside `@media (hover: hover)`, and not the level reset's `:is(:hover, …)` (which names the three states). */
const pointerRules = FULL.rules.filter((rule) => /:hover(?!\))/.test(rule.selector) && !rule.selector.includes(":is(:hover,") && !rule.declarations.has("--ra-pp"));

test("rules 14, 15: every :hover rule sits inside (hover: hover), and has a twin with the same declarations outside it that a keyboard reaches", () => {
  assert.ok(pointerRules.length >= 20, `the pointer rules are found (${pointerRules.length})`);
  for (const rule of pointerRules) {
    assert.ok(rule.conditions.some((condition) => condition.replaceAll(" ", "") === "@media(hover:hover)"), `${rule.selector.slice(0, 90)} is not inside (hover: hover)`);
    const twin = rule.selector.replaceAll(":not(:hover)", NOT_FOCUSED).replaceAll(":hover", FOCUS_FORM);
    const found = FULL.rules.find((candidate) => candidate.selector === twin && candidate.conditions.length === rule.conditions.length - 1 && [...candidate.declarations].join(";") === [...rule.declarations].join(";"));
    assert.ok(found, `${rule.selector.slice(0, 120)}: no focus twin with the same declarations outside the query`);
    assert.ok(!found.conditions.some((condition) => condition.includes("hover:hover")), "the twin is outside the hover query");
  }
  assert.equal(pointerRules.filter((rule) => rule.conditions.every((condition) => !condition.includes("hover:hover"))).length, 0, "no pointer rule outside the query: a tap leaves nothing stuck");
});

test("every hover effect has its rule: moves set translate, scale, rotate or transform; layers set opacity and scale on ::before; variants, targets and shadows have their own", () => {
  const moves: Record<string, string> = { [HOVER_LIFT]: "translate", [HOVER_SCALE_UP]: "scale", [HOVER_SCALE_DOWN]: "scale", [HOVER_ROTATE]: "rotate", [HOVER_SKEW]: "transform" };
  for (const effect of HOVER_USED) {
    const own = pointerRules.filter((rule) => mentions(rule, `[data-ra-hover="${effect}"]`));
    assert.ok(own.length > 0, `${effect}: no pointer rule`);
    if (effect in moves) {
      assert.ok(own.some((rule) => rule.declarations.has(moves[effect]) && !rule.selector.includes("::before")), `${effect}: it does not set ${moves[effect]}`);
    } else {
      const layer = own.filter((rule) => rule.selector.endsWith("::before"));
      assert.ok(layer.length > 0 && layer.every((rule) => rule.declarations.get("opacity") === "1" || rule.declarations.has("scale")), `${effect}: its layer is not animated by opacity and scale`);
    }
    for (const value of hoverValues(effect).slice(1)) {
      const { variant, target } = value as { variant?: string; target?: string };
      if (variant) assert.ok(effect in moves ? own.some((rule) => mentions(rule, `[data-ra-hover-variant="${variant}"]`)) : FULL_CSS.includes(`[data-ra-hover-variant="${variant}"]`), `${effect}: the variant ${variant} has no rule`);
      if (target) assert.ok(own.some((rule) => mentions(rule, `[data-ra-hover-target="${target}"]`) && mentions(rule, target === "icon" ? " svg" : " img")), `${effect}: the target ${target} moves nothing`);
    }
  }
  const lift = pointerRules.find((rule) => mentions(rule, `[data-ra-hover="${HOVER_LIFT}"]`) && rule.declarations.has("translate"));
  assert.match(lift?.declarations.get("translate") ?? "", /var\(--ra-hover-x,0px\) var\(--ra-hover-y,calc\(var\(--motion-lift-distance,4px\) \* -1\)\)/, "up by the level's distance unless the document says otherwise");
  assert.ok(FULL_CSS.includes('[data-ra-hover="lift"]:not([data-ra-hover-shadow="off"])'), "a lift draws its shadow unless it is turned off");
  assert.ok(FULL_CSS.includes('[data-ra-hover="scaleUp"][data-ra-hover-shadow="on"]'), "a grow draws one only when asked");
  assert.ok(FULL_CSS.includes('[data-ra-tone="primary"]{--ra-tone:var(--primary)}'), "a tone is a theme colour, never a free one");
});

test("only the kept effects are written: every effect id in a selector or keyframe name is in the vocabulary (FR-005)", () => {
  for (const [, id] of FULL_CSS.matchAll(/data-ra-hover="(\w+)"/g)) assert.ok(HOVER_USED.includes(id as never), `hover ${id}`);
  for (const [, id] of FULL_CSS.matchAll(/data-ra-play="(\w+)"/g)) assert.ok(PLAY_USED.includes(id as never), `play ${id}`);
  for (const [, id] of FULL_CSS.matchAll(/@keyframes ra-play-(\w+)/g)) assert.ok(PLAY_USED.includes(id as never), `keyframes ${id}`);
  assert.equal(HOVER_USED.length, 9);
  assert.equal(PLAY_USED.length, 12);
  assert.ok(!/radial|shutter|ripple|speech|curl|hollow|float-away/.test(FULL_CSS), "none of the rejected Hover.css groups");
});

test("rule 22 and 21: will-change only under a running state; keyframes animate transform and opacity only; hover transitions only the allowed properties", () => {
  for (const rule of FULL.rules.filter((candidate) => candidate.declarations.has("will-change"))) assert.match(rule.selector, /\[data-ra-state="(in|out|play)"\]/, rule.selector.slice(0, 120));
  assert.ok(FULL.rules.filter((rule) => rule.declarations.has("will-change") && mentions(rule, '[data-ra-state="play"]')).length >= 2, "a click and a scroll play are marked while they run");
  const allowed = new Set(["opacity", "transform", "translate"]);
  for (const frames of FULL.keyframes.filter((candidate) => candidate.name.startsWith("ra-play-"))) {
    for (const property of frames.properties) assert.ok(allowed.has(property), `@keyframes ${frames.name} animates ${property}`);
  }
  const transitioned = new Set(["translate", "scale", "rotate", "transform", "opacity", "color", "background-color", "border-color"]);
  for (const rule of FULL.rules.filter((candidate) => candidate.declarations.has("transition-property") && !candidate.declarations.get("transition-property")?.endsWith("!important"))) {
    for (const property of (rule.declarations.get("transition-property") ?? "").split(",")) assert.ok(transitioned.has(property), `${rule.selector.slice(0, 80)} transitions ${property}`);
  }
  const forbidden = /box-shadow|background|border|filter|clip-path|width|height|top|left|margin|padding/;
  for (const frames of FULL.keyframes) for (const property of frames.properties) assert.ok(!forbidden.test(property), `@keyframes ${frames.name} animates ${property}`);
});

test("rules 1, 2, 4: only a flash changes opacity, once a cycle; its cycle is at least 500 ms whatever the document says; it never plays under reduced motion", () => {
  const dips = (name: string) => {
    const body = FULL_CSS.match(new RegExp(`@keyframes ${name}\\{(.*?)\\}\\}`))?.[1] ?? "";
    return [...body.matchAll(/(?:^|\})([\d.%,]+)\{opacity:([^}]*)/g)].map((frame) => ({ at: frame[1], value: frame[2] }));
  };
  const flash = dips(`ra-play-${PLAY_FLASH}`);
  assert.deepEqual(flash.map((frame) => frame.at), ["0%,100%", "50%"], "one dip per cycle: down once and back");
  assert.equal(flash.filter((frame) => frame.value !== "1").length, 1);
  for (const frames of FULL.keyframes.filter((candidate) => candidate.name.startsWith("ra-play-") && candidate.name !== `ra-play-${PLAY_FLASH}`)) assert.ok(!frames.properties.has("opacity"), `${frames.name} changes opacity`);
  const effect = FULL.rules.find((rule) => rule.selector.endsWith(`[data-ra-play="${PLAY_FLASH}"]`));
  assert.equal(effect?.declarations.get("--ra-pd"), "max(500ms,var(--ra-play-dur,1000ms))", "the cycle is at least 500 ms: at most two flashes a second");
  assert.equal(effect?.declarations.get("--ra-pe"), "var(--ra-play-ease,linear)");
  const reduced = FULL.rules.filter((rule) => rule.conditions.includes("@media screen and (prefers-reduced-motion:reduce)") && mentions(rule, "[data-ra-play]") && rule.declarations.get("animation") === "none!important");
  assert.ok(reduced.length > 0, "a flash, like every play, is stopped under reduced motion");
  assert.ok(reduced.every((rule) => !rule.declarations.has("opacity")), "a block waiting for its fade keeps its own opacity rule");
  assert.ok(reduced.every((rule) => mentions(rule, ':not([data-motion="off"] *)')));
});

/** The finished load entrance a play's list keeps in front of its own (design 6.2): the variables of the rule that sets them on an element with a load entrance, and a declaration read for an element with one (`held`) or without. */
const HELD_RULE = FULL.rules.find((rule) => rule.declarations.has("--ra-hold") && rule.declarations.get("--ra-hold") !== "initial");
const expand = (value: string | undefined, held: boolean) => (value ?? "").replace(/var\(--ra-(hold|hp|ht|hr),\)/g, (_, name: string) => (held ? (HELD_RULE?.declarations.get(`--ra-${name}`) ?? "") : ""));

test("rules 5, 7: an automatic play pauses on hover and focus, and only the play: animation-play-state is a list as long as the animation list", () => {
  const automatic = FULL.rules.filter((rule) => rule.declarations.has("animation") && mentions(rule, "data-ra-play-on") && !mentions(rule, '[data-ra-play-on="hover"]') && !rule.declarations.get("animation")?.startsWith("none"));
  assert.ok(automatic.length >= 6, `the automatic rules are found (${automatic.length})`);
  assert.ok(HELD_RULE, "the rule that gives an element with a load entrance its entrance's item");
  for (const rule of automatic) {
    // Read for an element with a held load entrance and for one without: the lists are aligned either way.
    for (const held of [false, true]) {
      const items = splitTopLevel(expand(rule.declarations.get("animation"), held));
      const states = splitTopLevel(expand(rule.declarations.get("animation-play-state"), held));
      assert.equal(states.length, items.length, `${rule.selector.slice(0, 80)}: ${items.length} animations, ${states.length} play states (held ${held})`);
      items.forEach((entry, index) => {
        const isPlay = entry.startsWith("var(--ra-pn)");
        assert.equal(states[index], isPlay ? "var(--ra-pp,running)" : "running", `${rule.selector.slice(0, 60)} item ${index}: only the play pauses`);
      });
      assert.ok(!expand(rule.declarations.get("animation-timeline"), held).includes("view()") || rule.conditions.some((condition) => condition.startsWith("@supports")), "a scroll-linked item only where view timelines exist");
      const timelines = splitTopLevel(expand(rule.declarations.get("animation-timeline"), held) || "auto");
      assert.ok(timelines.length === 1 || timelines.length === items.length, "the timeline list is aligned too");
      const ranges = rule.declarations.has("animation-range") ? splitTopLevel(expand(rule.declarations.get("animation-range"), held)) : [];
      assert.ok(ranges.length === 0 || ranges.length === items.length, "and so is the range list");
    }
  }
  const withEntrance = automatic.find((rule) => rule.declarations.get("animation")?.startsWith("var(--ra-n)") && mentions(rule, '[data-ra-play-on="load"]') && !mentions(rule, "data-ra-state"));
  assert.ok(withEntrance, "an element with a load entrance and a load play runs them one after the other");
  assert.match(splitTopLevel(withEntrance.declarations.get("animation") ?? "")[1], /calc\(var\(--ra-enter-delay,0ms\) \+ var\(--ra-enter-dur,var\(--motion-reveal-duration,700ms\)\) \+ var\(--ra-play-delay,0ms\)\)/, "its play waits for the entrance");
  const pause = FULL.rules.filter((rule) => rule.declarations.get("--ra-pp") === "paused");
  assert.equal(pause.length, 2, "hover and focus");
  assert.ok(pause[0].conditions.some((condition) => condition.includes("hover:hover")) && mentions(pause[0], ":hover"), "the pointer inside the hover query: a tap does not leave a play paused");
  assert.ok(mentions(pause[1], ":focus-within") && pause[1].conditions.length === 0, "the keyboard on any device");
  const follow = automatic.filter((rule) => rule.declarations.get("animation")?.includes("var(--ra-fn)"));
  assert.ok(follow.length >= 2 && follow.every((rule) => rule.conditions[0]?.startsWith("@supports")), "the scroll-linked item goes last, inside @supports");
  assert.ok(follow.every((rule) => splitTopLevel(rule.declarations.get("animation") ?? "").at(-1)?.startsWith("var(--ra-fn)")));
});

test("rule 8 and FR-002: infinite repeats only where the pointer or keyboard is on the element, so they stop when it leaves; a hover play never rests on a state", () => {
  const hoverStart = pointerRules.filter((rule) => mentions(rule, '[data-ra-play-on="hover"]'));
  assert.ok(hoverStart.length >= 2 && hoverStart.every((rule) => rule.declarations.has("animation")), "the animation exists only while hovered");
  const resting = FULL.rules.filter((rule) => mentions(rule, '[data-ra-play-on="hover"]') && !mentions(rule, ":hover") && !mentions(rule, FOCUS_FORM) && rule.declarations.has("animation"));
  assert.deepEqual(resting, [], "at rest a hover play has no animation: it stops when hover and focus leave");
  const NOT_ENTERING = ":not([data-ra-state=in],[data-ra-state=out])";
  assert.ok(!FULL.rules.some((rule) => mentions(rule, "[data-ra-play-on=\"hover\"]") && mentions({ ...rule, selector: rule.selector.replaceAll(NOT_ENTERING, "") }, "[data-ra-state")), "no state keeps a hover play going");
  assert.ok(hoverStart.every((rule) => splitTopLevel(rule.selector.replace(/^:root:root:root:root :is\(/, "").replace(/\)$/, "")).every((part) => part.includes(NOT_ENTERING))), "a hover play never runs during its own scroll entrance (design 6.2)");
  for (const rule of FULL.rules.filter((candidate) => candidate.declarations.has("animation") && mentions(candidate, "data-ra-play-on") && !mentions(candidate, '[data-ra-play-on="hover"]'))) {
    assert.ok(!(rule.declarations.get("animation") ?? "").includes("infinite"), "an automatic or click play is never written endless: the count comes from the server, cut to 5 s");
  }
});

test("FR-007: an image or icon of a kind is moved by its nearest host, inside the hover query, with the keyboard twin outside; hosts never nest", () => {
  const hosted = pointerRules.filter((rule) => mentions(rule, '[data-ra-trigger="host"]'));
  assert.ok(hosted.length >= 2, "a host rule for the hover and for the hover play");
  for (const rule of hosted) {
    assert.ok(rule.selector.includes("[data-ra-host]:hover "), rule.selector.slice(0, 100));
    assert.ok(rule.selector.includes(":not([data-ra-host] [data-ra-host]:not(:hover) *)"), "an element inside a nested host that is not hovered itself stays put");
  }
  const focus = FULL.rules.filter((rule) => mentions(rule, "[data-ra-host]") && mentions(rule, FOCUS_FORM) && !rule.conditions.some((condition) => condition.includes("hover:hover")));
  assert.equal(focus.length, hosted.length, "each has its focus twin");
  assert.ok(focus.every((rule) => rule.selector.includes(`:not([data-ra-host] [data-ra-host]${NOT_FOCUSED} *)`)));
  assert.ok(!animationStyleSheet(playground(hoverAnimations)).includes("[data-ra-host]"), "no host rule while no site kind of an image or icon sets a hover or a hover play");
  const own = FULL.rules.filter((rule) => mentions(rule, '[data-ra-trigger="host"]') && mentions(rule, '[data-ra-hover-target="'));
  assert.deepEqual(own, [], "a kind has no target: the element is the picture or icon itself");
});

test("rule 33: a .m-button or .m-card with a hover (own or kind, none included) leaves the level lift through a reset; the effect rules written after it outrank the level, keep the ring, and a pressed lift returns to rest", () => {
  const reset = FULL.rules.filter((rule) => mentions(rule, ":is(.m-button,.m-card)") && mentions(rule, "data-ra-hover"));
  assert.equal(reset.length, 2, "rest and hover/focus");
  const [rest, active] = reset;
  assert.ok(mentions(rest, ":is([data-ra-hover],[data-ra-follow=\"parallax\"])"), "a hover and a parallax share the reset");
  const levelRules = LEVEL.rules.filter((rule) => (rule.declarations.has("translate") || rule.declarations.has("box-shadow") || rule.declarations.has("transition-property") || rule.declarations.has("transition-duration")) && /\.m-(button|card)/.test(rule.selector) && !rule.selector.startsWith('[data-motion="off"]') && !rule.conditions.some((condition) => condition.includes("prefers-reduced-motion: reduce")));
  assert.ok(levelRules.length >= 4, `the level's lift rules are found (${levelRules.length})`);
  for (const rule of levelRules.filter((candidate) => !candidate.selector.includes(":active"))) {
    const onHover = /:(hover|focus-visible|focus-within)/.test(rule.selector);
    assert.ok(beats(maxSpecificity((onHover ? active : rest).selector), maxSpecificity(rule.selector)), `${onHover ? "hover" : "rest"} reset must beat ${rule.selector}`);
  }
  assert.match(active.declarations.get("box-shadow") ?? "", /^var\(--tw-ring-offset-shadow,0 0 #0000\),var\(--tw-ring-shadow,0 0 #0000\)$/, "the ring stays, the lift's shadow goes, never none");
  assert.equal(rest.declarations.get("translate"), "none");
  assert.match(rest.declarations.get("transition-property") ?? "", /border-color/, "colours still change");
  assert.match(rest.declarations.get("transition-duration") ?? "", /var\(--ra-hover-dur,var\(--motion-lift-duration/, "the hover's own length, the level's behind it");
  // The effect rules come after the reset, at its specificity or more, so by order (or by weight) they win over it, and over the level.
  const lift = pointerRules.filter((rule) => mentions(rule, `[data-ra-hover="${HOVER_LIFT}"]`) && rule.declarations.has("translate") && !rule.selector.includes("::before") && !rule.selector.includes("[data-ra-host]") && rule.selector.includes(":not([data-ra-hover-target])"));
  assert.ok(lift.length >= 1);
  for (const rule of lift) {
    assert.ok(orderOf(rule) > orderOf(active), "written after the reset");
    assert.ok(!beats(maxSpecificity(active.selector), maxSpecificity(rule.selector)), `${label(maxSpecificity(rule.selector))} must be at least the reset's ${label(maxSpecificity(active.selector))}`);
    for (const level of levelRules) assert.ok(beats(maxSpecificity(rule.selector), maxSpecificity(level.selector)), `${rule.selector.slice(0, 70)} must beat ${level.selector.slice(0, 70)}`);
  }
  const restTransition = FULL.rules.find((rule) => rule.declarations.get("transition-property")?.startsWith("translate,scale") && orderOf(rule) > orderOf(rest));
  assert.ok(restTransition && !beats(maxSpecificity(rest.selector), maxSpecificity(restTransition.selector)), "the effect's own transition is written after the reset and is not weaker");
  const pressed = FULL.rules.find((rule) => mentions(rule, ".m-button") && mentions(rule, ":active") && mentions(rule, "data-ra-hover"));
  assert.equal(pressed?.declarations.get("translate"), "none", "a lift on .m-button returns to rest while pressed");
  assert.ok(pressed && orderOf(pressed) > orderOf(lift[0]) && !beats(maxSpecificity(lift[0].selector), maxSpecificity(pressed.selector)), "after the lift, and not weaker than it (its rule also holds the icon form, a type selector more)");
  const levelPressed = LEVEL.rules.find((rule) => rule.selector.includes(".m-button:active"));
  assert.ok(levelPressed && beats(maxSpecificity(pressed.selector), maxSpecificity(levelPressed.selector)), "and it outranks the level's press rule");
  assert.ok(!mentions(pressed, "[data-ra-hover-target"), "no target: the button itself");
});

test("an own hover none on a level-lifted element writes the reset even when no hover effect is used, and nothing else; the reset is absent with no hover and no parallax", () => {
  const none = parse(animationStyleSheet(playground([{ hover: { effect: "none" } }])));
  const reset = none.rules.filter((rule) => mentions(rule, ":is(.m-button,.m-card)[data-ra-hover]"));
  assert.equal(reset.length, 2, "the element stays still: the level's translate and shadow are reset");
  assert.ok(none.rules.every((rule) => !mentions(rule, '="lift"')), "no effect rules");
  assert.equal(animationStyleSheet(playground([{ hover: { effect: "none" } }], { theme: {} })).includes("@keyframes"), false);
  const play = parse(animationStyleSheet(playground([{ play: { effect: PLAY_PULSE, trigger: "click" } }])));
  assert.ok(!play.rules.some((rule) => mentions(rule, ":is(.m-button,.m-card)")), "a play alone leaves the level lift alone");
  assert.equal(animationStyleSheet(playground([])), "", "a document with no animation writes nothing");
});

test("rule 32 and the welcome: an animation list of a play outranks the top section's welcome and the level's photo fade, in every state it animates", () => {
  const welcome = LEVEL.rules.find((rule) => rule.declarations.get("animation")?.startsWith("hero-welcome"));
  const photoFade = LEVEL.rules.find((rule) => rule.selector.includes('img[loading="lazy"]') && rule.declarations.get("animation-timeline") === "view()");
  assert.ok(welcome && photoFade);
  const animating = FULL.rules.filter((rule) => rule.declarations.has("animation") && mentions(rule, "data-ra-play-on") && !rule.declarations.get("animation")?.startsWith("none"));
  assert.ok(animating.length >= 8, `${animating.length} play rules`);
  for (const rule of animating) {
    assert.ok(beats(maxSpecificity(rule.selector), maxSpecificity(welcome.selector)), `${label(maxSpecificity(rule.selector))} must beat the welcome ${rule.selector.slice(0, 60)}`);
    assert.ok(beats(maxSpecificity(rule.selector), maxSpecificity(photoFade.selector)), `${label(maxSpecificity(rule.selector))} must beat the photo fade`);
    assert.ok(expand(rule.declarations.get("animation-timeline"), false).startsWith("auto"), "and the picture's view timeline is turned off");
  }
});

test("rule 34 and FR-006: a layer has border-radius inherit, sits behind the content and takes no pointer; it animates opacity and scale; a fill grown from the middle clips its element", () => {
  const base = FULL.rules.find((rule) => rule.declarations.get("content") === '""' && rule.selector.endsWith("::before") && rule.declarations.has("pointer-events"));
  assert.ok(base, "the layer's base rule");
  for (const [name, value] of [["position", "absolute"], ["inset", "0"], ["z-index", "-1"], ["border-radius", "inherit"], ["pointer-events", "none"], ["opacity", "0"], ["transition-property", "opacity,scale"]]) assert.equal(base.declarations.get(name), value, name);
  const host = FULL.rules.find((rule) => rule.declarations.get("isolation") === "isolate");
  assert.equal(host?.declarations.get("position"), "relative", "the layer is placed against its element");
  const clip = FULL.rules.find((rule) => rule.declarations.get("overflow") === "hidden");
  assert.ok(clip, "a clipping rule for the round fill");
  for (const variant of EFFECT_OPTIONS.hover[HOVER_FILL].variants ?? []) {
    // Only `round` ends larger than its element; the fills from the middle scale up to 1 inside the box (with its radius), so they need no clip.
    assert.equal(mentions(clip, `[data-ra-hover-variant="${variant}"]`), variant === "round", `${variant}: clipped exactly when it grows beyond the element`);
  }
  for (const rule of FULL.rules.filter((candidate) => candidate.selector.endsWith("::before") && candidate.declarations.has("transition-property"))) assert.equal(rule.declarations.get("transition-property"), "opacity,scale");
  const sweeps = FULL.rules.filter((rule) => mentions(rule, `[data-ra-hover="${HOVER_FILL}"]`) && rule.selector.endsWith("::before") && rule.declarations.has("transform-origin"));
  assert.ok(sweeps.length >= 4, "a sweep grows from the side it names");
  assert.equal(FULL.rules.find((rule) => mentions(rule, `[data-ra-hover="${HOVER_LINE}"]`) && rule.selector.endsWith("::before") && rule.declarations.has("height"))?.declarations.get("scale"), "0 1", "a line grows along its length");
  assert.ok(FULL_CSS.includes(`[data-ra-hover="${HOVER_FRAME}"]::before{box-shadow:inset`), "a frame is drawn once and only fades or scales in");
  // The layer's variants outrank its base (a :where() base), and the on state outranks every variant.
  const rest = FULL.rules.filter((rule) => rule.selector.endsWith("::before") && !rule.conditions.length && mentions(rule, "data-ra-hover") && rule.declarations.has("scale") && !mentions(rule, ":hover") && !mentions(rule, "focus-visible"));
  const active = FULL.rules.find((rule) => rule.conditions.some((condition) => condition.includes("hover:hover")) && rule.declarations.get("scale") === "1" && rule.selector.endsWith("::before"));
  assert.ok(rest.length >= 8 && active);
  const baseWeight = maxSpecificity(base.selector);
  for (const rule of rest) {
    assert.ok(beats(maxSpecificity(rule.selector), baseWeight), `${rule.selector.slice(0, 80)} must outrank the layer's base ${label(baseWeight)}`);
    for (const form of splitTopLevel(active.selector)) if (form.includes(`[data-ra-hover="${HOVER_FILL}"]`)) assert.ok(!beats(maxSpecificity(rule.selector), specificityOf(form)), `the on state must not lose to ${rule.selector.slice(0, 80)}`);
  }
  const round = FULL.rules.find((rule) => mentions(rule, '[data-ra-hover-variant="round"]') && rule.declarations.get("scale") === "1.5");
  const plainOn = splitTopLevel(active.selector).find((form) => form.includes(`[data-ra-hover="${HOVER_FILL}"]`));
  assert.ok(round && plainOn && beats(maxSpecificity(round.selector), specificityOf(plainOn)), "a round fill ends larger than its element, and outranks the plain on state");
});

test("rule 36 and the prefix rule over every hover and play rule: no selector names a kind; a hook class appears only beside a data-ra-* mark; every selector starts with :root:root", () => {
  for (const rule of FULL.rules) {
    if (rule.selector.startsWith('[data-motion="off"]') || rule.conditions.includes("@media print")) continue;
    for (const part of splitTopLevel(rule.selector)) assert.ok(part.startsWith(":root:root"), part.slice(0, 70));
    for (const part of splitTopLevel(rule.selector)) if (/\.m-(button|card)/.test(part)) assert.ok(part.includes("data-ra-"), `${part}: a hook class without a mark`);
    for (const kind of [".site-button", ".site-card", "svg.", "img[loading", "[data-slot"]) assert.ok(!rule.selector.includes(kind), `${rule.selector} names ${kind}`);
  }
});

test("only what the document uses is written: a variant, a target, a trigger or a host nobody sets has no rule", () => {
  const plain = animationStyleSheet(playground([{ hover: { effect: HOVER_FILL } }]));
  assert.ok(!plain.includes("sweepRight") && !plain.includes('[data-ra-hover="fill"][data-ra-hover-target') && !plain.includes("[data-ra-host]") && !plain.includes("@keyframes ra-play"), "a plain fill alone");
  const sweep = animationStyleSheet(playground([{ hover: { effect: HOVER_FILL, variant: "sweepRight" } }]));
  assert.ok(sweep.includes('[data-ra-hover-variant="sweepRight"]') && !sweep.includes('"sweepLeft"') && !sweep.includes("overflow:hidden"), "one sweep, and no clip for a fill that stays inside");
  const click = animationStyleSheet(playground([{ play: { effect: PLAY_SHAKE, trigger: "click" } }]));
  assert.ok(click.includes('[data-ra-state="play"]') && !click.includes('[data-ra-play-on="hover"]') && !click.includes("--ra-pp:paused") && !click.includes("ra-play-shake-y"), "a click play: the state rule, no hover start, no pause, no variants");
  const hoverOnly = animationStyleSheet(playground([{ play: { effect: PLAY_BOB, trigger: "hover", repeat: "infinite" } }]));
  assert.ok(hoverOnly.includes('[data-ra-play-on="hover"]') && !hoverOnly.includes('[data-ra-state="play"]') && !hoverOnly.includes("--ra-pp:paused"), "a hover play needs neither a state nor a pause");
  assert.ok(!hoverOnly.includes("@keyframes ra-enter"), "and no entrance rules without an entrance");
});

test("the guards reach hover and play: devices, reduced motion and the off scope stop the element, the icon or picture inside it, a skew, and make the layers instant; print stops plays", () => {
  for (const device of DEVICES) {
    const rules = FULL.rules.filter((rule) => mentions(rule, `[data-ra-still~="${device}"]`));
    assert.ok(rules.some((rule) => mentions(rule, " svg") && rule.declarations.get("animation") === "none!important" && mentions(rule, "[data-ra-play-target=\"icon\"]")), `${device}: the icon inside`);
    assert.ok(rules.some((rule) => mentions(rule, " img") && rule.declarations.get("transform") === "none!important"), `${device}: the picture inside`);
    assert.ok(rules.some((rule) => mentions(rule, '[data-ra-hover="skewTo"]') && rule.declarations.get("transform") === "none!important"), `${device}: a skew is a transform`);
    assert.ok(rules.some((rule) => rule.selector.endsWith("::before") && rule.declarations.get("transition") === "none!important"), `${device}: the layers change instantly`);
  }
  const reduced = FULL.rules.filter((rule) => rule.conditions.includes("@media screen and (prefers-reduced-motion:reduce)"));
  assert.ok(reduced.some((rule) => mentions(rule, "[data-ra-hover],[data-ra-play]") && rule.declarations.get("scale") === "none!important" && rule.declarations.get("rotate") === "none!important"), "every hover and play, whatever reducedMotion says");
  assert.ok(reduced.some((rule) => rule.selector.endsWith("::before") && rule.declarations.get("transition") === "none!important"), "a glow, fill or line still change, instantly: light, not motion");
  assert.ok(reduced.every((rule) => !(mentions(rule, "[data-ra-hover]") && rule.declarations.has("opacity"))), "reduced motion never forces an opacity onto a hovering element");
  assert.ok(FULL.rules.some((rule) => rule.selector.startsWith('[data-motion="off"]') && mentions(rule, " svg") && rule.declarations.get("animation") === "none!important"), "off: the icon inside");
  assert.ok(FULL.rules.some((rule) => rule.selector.startsWith('[data-motion="off"]') && rule.selector.endsWith("::before")), "off: the layers");
  const print = FULL.rules.find((rule) => rule.conditions.includes("@media print") && mentions(rule, "[data-ra-play]"));
  assert.equal(print?.declarations.get("animation"), "none!important", "paper shows no play mid-way");
  assert.ok(!ALL.rules.some((rule) => mentions(rule, "data-ra-hover-target") || mentions(rule, "data-ra-play-target")), "the entrance and follow sheet is as RS-ANIM-03 wrote it: no target guard in it");
});

test("a swing turns about its top edge; a downward bob and a shake's variants have their own keyframes; the intensity scales every formula", () => {
  const swing = FULL.rules.find((rule) => rule.selector.endsWith(`[data-ra-play="${PLAY_SWING}"]`));
  assert.equal(swing?.declarations.get("transform-origin"), "top center");
  const shakeNames = FULL.keyframes.map((frames) => frames.name).filter((name) => name.startsWith(`ra-play-${PLAY_SHAKE}`));
  assert.deepEqual(shakeNames.sort(), [`ra-play-${PLAY_SHAKE}`, `ra-play-${PLAY_SHAKE}-rotate`, `ra-play-${PLAY_SHAKE}-y`].sort());
  for (const rule of FULL.rules.filter((candidate) => mentions(candidate, "data-ra-play-variant="))) assert.match(rule.declarations.get("--ra-pn") ?? "", /^ra-play-\w+-\w+$/);
  assert.ok(FULL_CSS.includes("var(--ra-play-i,0.5)"), "the default intensity is the middle of the range");
  const bob = FULL.keyframes.find((frames) => frames.name === `ra-play-${PLAY_BOB}`);
  assert.ok(bob);
  for (const frames of FULL.keyframes.filter((candidate) => candidate.name.startsWith("ra-play-") && candidate.name !== `ra-play-${PLAY_FLASH}`)) {
    assert.ok(FULL_CSS.slice(FULL_CSS.indexOf(`@keyframes ${frames.name}`)).split("}}")[0].includes("var(--ra-play-i,0.5)"), `${frames.name} reads the intensity`);
  }
});

test("rule 26: the sheet of every effect, with every variant, target and trigger of the design, an entrance and a scroll-linked effect, stays within the size recorded in docs/owner/MOTION-AUDIT/", () => {
  // Measured with RS-ANIM-04: 40 933 bytes (4 103 compressed) for everything at once. The design's 16 KB was a guess made before the
  // hover and play rules existed; a site writes only the variants, targets and triggers it uses (a click play alone is 9.4 KB, most of it the guards every sheet carries).
  const size = Buffer.byteLength(FULL_CSS);
  assert.ok(size <= 45 * 1024, `${size} bytes`);
  assert.ok(gzipSync(FULL_CSS).length <= 5 * 1024, "compressed");
  for (const used of [hoverAnimations, playAnimations]) assert.ok(Buffer.byteLength(animationStyleSheet(playground(used))) < size, "each half is smaller than the whole");
  const small = Buffer.byteLength(animationStyleSheet(playground([{ play: { effect: PLAY_SHAKE, trigger: "click" } }])));
  assert.ok(small <= 12 * 1024, `a site with one click play writes ${small} bytes`);
});

test("rule 26 (measured caps, second form): every effect once in its plain form, with every entrance and a scroll-linked effect, stays within 32 KB and 4 KB compressed", () => {
  const once = [
    ...HOVER_USED.map((effect) => ({ hover: { effect } })),
    ...PLAY_USED.map((effect) => ({ play: { effect, trigger: "click" } })),
    { follow: { effect: FOLLOW_PARALLAX } },
  ];
  const css = animationStyleSheet(playground(once, { sections: ENTER_USED.map((effect) => entrance(effect)) }));
  assert.ok(Buffer.byteLength(css) <= 32 * 1024, `${Buffer.byteLength(css)} bytes`);
  assert.ok(gzipSync(css).length <= 4 * 1024, `${gzipSync(css).length} bytes compressed`);
});

test("a play keeps a finished load entrance first in its list, so the start and the end of the play never restart it (RS-ANIM-04 review 1, finding 1)", () => {
  assert.ok(HELD_RULE, "the held entrance's variables are written");
  const loadRule = FULL.rules.find((rule) => rule.selector.includes('[data-ra-enter-on="load"]') && !rule.selector.includes("data-ra-follow") && rule.conditions.length === 0 && rule.declarations.has("animation") && !rule.selector.includes("data-ra-play"));
  assert.ok(loadRule);
  assert.equal(HELD_RULE.declarations.get("--ra-hold"), `${loadRule.declarations.get("animation")},`, "the same item, with the same name, so the finished animation stays");
  assert.equal(HELD_RULE.selector, loadRule.selector, "on the elements a load entrance acts on: the element itself, and a section wrapper's children");
  const reset = FULL.rules.find((rule) => rule.declarations.get("--ra-hold") === "initial");
  assert.ok(reset && mentions(reset, "[data-ra-play]") && mentions(reset, "svg,img") && beats(maxSpecificity(HELD_RULE.selector), maxSpecificity(reset.selector)), "a play element nested in an entrance, and the icon or picture inside one, do not inherit the entrance; the entrance's own element wins");
  const plays = FULL.rules.filter((rule) => (rule.declarations.get("animation") ?? "").includes("var(--ra-pn)"));
  assert.ok(plays.length >= 8, `${plays.length} play rules`);
  for (const rule of plays) {
    const animation = rule.declarations.get("animation") ?? "";
    const insideOnly = splitTopLevel(rule.selector.replace(/^:root:root:root:root :is\(/, "").replace(/\)$/, "")).every((part) => / (svg|img)$/.test(part));
    assert.ok(animation.startsWith("var(--ra-hold,)") || animation.startsWith("var(--ra-n)") || insideOnly, `${rule.selector.slice(0, 90)}: a rule that can reach an element with a load entrance keeps its item first (${animation.slice(0, 40)})`);
    if (animation.startsWith("var(--ra-hold,)")) assert.equal(splitTopLevel(expand(animation, true))[0], loadRule.declarations.get("animation"), "read for such an element, the entrance's item is first");
  }
  // A button that plays has no welcome of its own, which would come back whenever its play ended; only where a follow, a running scroll entrance (`in`, `out`) or a load entrance (its own or its section's) writes the list is it skipped.
  const noWelcome = FULL.rules.find((rule) => mentions(rule, ".m-button[data-ra-play]") && rule.declarations.get("animation") === "none");
  assert.ok(noWelcome, "a .m-button that plays loses the top section's welcome");
  assert.ok(mentions(noWelcome, ":not(:where([data-ra-follow],[data-ra-state=in],[data-ra-state=out],"), "not where a follow or a running scroll entrance writes the list");
  // A hero button with a scroll entrance is `done` at once; no entrance rule writes its list then, so the cancel must reach it.
  const skipped = splitTopLevel(noWelcome.selector.slice(noWelcome.selector.indexOf(":not(:where(") + ":not(:where(".length, -2));
  const doneButtonLacks = ["[data-ra-follow]", "[data-ra-state=in]", "[data-ra-state=out]", '[data-ra-enter-on="load"]'];
  assert.ok(skipped.length === 5 && skipped.every((part) => doneButtonLacks.some((mark) => part.startsWith(mark) || part.includes(`${mark} > *`))), `a .m-button[data-ra-enter][data-ra-play][data-ra-state="done"] is not skipped: ${skipped.join(" | ")}`);
  assert.equal(label(maxSpecificity(noWelcome.selector)), label([0, 6, 0]), "the skip list counts for nothing");
  const welcome = LEVEL.rules.find((rule) => rule.declarations.get("animation")?.startsWith("hero-welcome"));
  assert.ok(welcome && beats(maxSpecificity(noWelcome.selector), maxSpecificity(welcome.selector)), "it outranks the welcome");
  const firstPlayRule = FULL.rules.find((rule) => (rule.declarations.get("animation") ?? "").includes("var(--ra-pn)") && mentions(rule, "data-ra-play-on"));
  assert.ok(firstPlayRule && orderOf(noWelcome) < orderOf(firstPlayRule), "written before the play rules");
  for (const rule of FULL.rules.filter((candidate) => mentions(candidate, "data-ra-play-on") && candidate.declarations.has("animation") && !(candidate.declarations.get("animation") ?? "").startsWith("none"))) {
    assert.ok(!beats(maxSpecificity(noWelcome.selector), maxSpecificity(rule.selector)), `${label(maxSpecificity(rule.selector))}: no weaker than the welcome's cancel, so it wins by order`);
  }
  // A hover play never runs during its own scroll entrance (design 6.2): `in` and `out` are excluded on every element form.
  const hoverPlays = pointerRules.filter((rule) => mentions(rule, '[data-ra-play-on="hover"]') && rule.declarations.has("animation"));
  assert.ok(hoverPlays.length >= 2 && hoverPlays.every((rule) => rule.selector.includes(":not([data-ra-state=in],[data-ra-state=out])")));
});

/** The amounts of every translate, rotate and skew in some keyframes text, each as a CSS expression. */
function motionAmounts(text: string): { kind: "move" | "turn"; amount: string }[] {
  const found: { kind: "move" | "turn"; amount: string }[] = [];
  for (const start of text.matchAll(/(translateX|translateY|rotate|skew)\(/g)) {
    let depth = 1;
    let index = (start.index ?? 0) + start[0].length;
    const begin = index;
    while (depth > 0 && index < text.length) {
      if (text[index] === "(") depth++;
      if (text[index] === ")") depth--;
      index++;
    }
    for (const amount of splitTopLevel(text.slice(begin, index - 1))) found.push({ kind: start[1].startsWith("translate") ? "move" : "turn", amount });
  }
  return found;
}

/** A CSS length or angle expression (`calc`, `clamp`, `var` with its fallback) at the full intensity `1`, in the unit of its kind (a percentage counts as one unit per percent). */
function measureAt(amount: string, limits: { move: [string, string]; turn: [string, string] }): number {
  const script = amount
    .replace(/var\(--ra-play-i,0\.5\)/g, "1")
    .replace(/var\(--ra-mv-lo,-1000px\)/g, limits.move[0])
    .replace(/var\(--ra-mv-hi,1000px\)/g, limits.move[1])
    .replace(/var\(--ra-tn-lo,-360deg\)/g, limits.turn[0])
    .replace(/var\(--ra-tn-hi,360deg\)/g, limits.turn[1])
    .replace(/(-?[\d.]+)(px|deg|%)/g, "($1)")
    .replaceAll("calc(", "(");
  return new Function("clamp", `return ${script};`)((low: number, value: number, high: number) => Math.min(Math.max(low, value), high)) as number;
}

test("rule 16: a click play moves at most 12 px and turns at most 8 degrees at the full intensity, in every effect and variant; a hover and an automatic play keep the table's formulas (RS-ANIM-04 review 1, finding 2)", () => {
  const frames = FULL_CSS.match(/@keyframes ra-play-[\w-]+\{.*?\}\}/g) ?? [];
  assert.equal(frames.length, 17, "every effect and variant: the plain forms, shake's y and rotate, wobble's y, pulse's shrink, pop's in");
  const limited = { move: ["(-12)", "(12)"] as [string, string], turn: ["(-8)", "(8)"] as [string, string] };
  const unlimited = { move: ["(-1000)", "(1000)"] as [string, string], turn: ["(-360)", "(360)"] as [string, string] };
  const biggest = (kind: "move" | "turn", limits: typeof limited) => Math.max(0, ...frames.flatMap((text) => motionAmounts(text).filter((entry) => entry.kind === kind).map((entry) => Math.abs(measureAt(entry.amount, limits)))));
  assert.ok(biggest("move", limited) <= 12, `a click play moves ${biggest("move", limited)}`);
  assert.ok(biggest("turn", limited) <= 8, `a click play turns ${biggest("turn", limited)}`);
  assert.ok(biggest("move", limited) >= 12 && biggest("turn", limited) >= 8, "the limits are reached, not just never exceeded: the measure sees the amounts");
  assert.ok(biggest("move", unlimited) >= 30 && biggest("turn", unlimited) >= 25, "without them (a hover play, an automatic play) the table's formulas stand");
  const rule = FULL.rules.find((candidate) => candidate.declarations.has("--ra-mv-hi"));
  assert.ok(rule && rule.selector === ':root:root [data-ra-play-on="click"]', "the limits are set on a click element only");
  assert.deepEqual([...rule.declarations], [["--ra-mv-lo", "-12px"], ["--ra-mv-hi", "12px"], ["--ra-tn-lo", "-8deg"], ["--ra-tn-hi", "8deg"]]);
  // The limits inherit, so a hover or automatic play nested inside a click play gets them back unset, and its own element wins over the click's.
  const nested = FULL.rules.find((candidate) => candidate.declarations.get("--ra-mv-hi") === "initial");
  assert.ok(nested && nested.selector === ':root:root [data-ra-play-on="click"] [data-ra-play-on]:not([data-ra-play-on="click"])', "a nested non-click play is reset");
  assert.deepEqual([...nested.declarations.keys()], ["--ra-mv-lo", "--ra-mv-hi", "--ra-tn-lo", "--ra-tn-hi"]);
  assert.ok(orderOf(nested) > orderOf(rule) && beats(maxSpecificity(nested.selector), maxSpecificity(rule.selector)), "the reset wins on the nested element");
  assert.ok(!animationStyleSheet(playground([{ play: { effect: PLAY_SHAKE, trigger: "hover", repeat: "infinite" } }])).includes("--ra-mv-hi:"), "a site with no click play writes no limit");
});

test("the sections' focus (RS-FOCUS-BLOCKS): with it on, every play list of a block ends with the block's focus animations, in step with its timelines, ranges and play states; with it off the sheet is what it always was", () => {
  const document = playground([...hoverAnimations, ...playAnimations, { follow: { effect: FOLLOW_PARALLAX } }], { theme: KINDS, sections: [entrance(ENTER_FADE, { trigger: "load" })] });
  const off = animationStyleSheet(document);
  assert.equal(animationStyleSheet(document, [], false), off, "no focus is the default");
  assert.ok(!off.includes("--ra-focus"), "nothing of the focus is written without it");
  const onText = animationStyleSheet(document, [], true);
  // A word glued to `var(` would be read as one unknown function (`autovar(`) and drop the whole declaration: the join is always after a space or a `)`.
  assert.deepEqual(onText.match(/[\w-]var\(--ra-focus-/g) ?? [], [], "every focus join stands apart from the item before it");
  const on = parse(onText);
  // The lists of the play on the element itself (the icon or picture inside one is never a block).
  const lists = on.rules.filter((rule) => (rule.declarations.get("animation") ?? "").includes("var(--ra-pn)") && !/ (svg|img)/.test(rule.selector));
  assert.ok(lists.length >= 6, `${lists.length} play lists (automatic, after an entrance, scroll-linked, hover and keyboard)`);
  for (const rule of lists) {
    const where = rule.selector.slice(0, 90);
    assert.ok(rule.declarations.get("animation")?.endsWith("var(--ra-focus-a,)"), `${where}: the list ends with the focus's animations`);
    assert.ok(rule.declarations.get("animation-timeline")?.endsWith("var(--ra-focus-t,)"), `${where}: and its timelines`);
    assert.ok(rule.declarations.get("animation-range")?.endsWith("var(--ra-focus-r,)"), `${where}: and its ranges`);
    const playState = rule.declarations.get("animation-play-state");
    if (playState !== undefined) assert.ok(playState.endsWith("var(--ra-focus-p,)"), `${where}: and its play states (the focus never pauses)`);
  }
  // A button that plays rests with the focus's own list, not `none`.
  assert.ok(on.rules.some((rule) => rule.selector.includes(".m-button[data-ra-play]") && rule.declarations.get("animation") === "none var(--ra-focus-a,)" && rule.declarations.get("animation-timeline")?.endsWith("var(--ra-focus-t,)") && rule.declarations.get("animation-range")?.endsWith("var(--ra-focus-r,)")), "the shorthand resets the timeline and range: both follow it");
  assert.ok(off.includes(".m-button[data-ra-play]") && !off.includes("var(--ra-focus-"), "without the focus it is `none` as before");
  // A block with a follow and a play, at rest: the focus's rule for it (`section-look.ts`) outranks the engine's follow rules and stays
  // below the engine's running play lists that carry the follow, so the follow and the fade run at rest and the play takes over when it starts.
  const restRules = parse(sectionLookStyleSheet({ sections: { focus: "fade" } })).rules.filter((rule) => rule.selector.includes("[data-ra-follow][data-ra-play]:where("));
  assert.equal(restRules.length, 2, "the later and the first band");
  const followAndPlays = ["hover", "click", "load", "scroll"].map((trigger) => ({ follow: { effect: FOLLOW_PARALLAX }, play: { effect: PLAY_SHAKE, trigger } }));
  const both = parse(animationStyleSheet(playground(followAndPlays), [], true)).rules;
  const engineFollow = both.filter((rule) => rule.selector.includes("[data-ra-follow]") && !rule.selector.includes("[data-ra-play") && rule.declarations.has("animation"));
  const playFollow = both.filter((rule) => rule.selector.includes("[data-ra-play") && (rule.declarations.get("animation-timeline") ?? "").includes("view()"));
  assert.ok(engineFollow.length > 0 && playFollow.length > 0, "both kinds of engine rule are written");
  for (const rest of restRules) {
    const rank = maxSpecificity(rest.selector);
    for (const rule of engineFollow) assert.ok(beats(rank, maxSpecificity(rule.selector)), `${label(rank)} above the follow ${rule.selector}`);
    for (const rule of playFollow) assert.ok(beats(maxSpecificity(rule.selector), rank), `the running play ${rule.selector} above ${label(rank)}`);
  }
  // The focus sheet's welcome and photo rules outrank some of the engine's play rules, so they leave a play element to the engine.
  const look = parse(sectionLookStyleSheet({ sections: { focus: "fade" } })).rules;
  const ownAnimationRules = look.filter((rule) => /hero-welcome|soft-fade/.test(rule.declarations.get("animation") ?? ""));
  assert.equal(ownAnimationRules.length, 4, "the welcome and the two photo rules without a play, and the welcome with one at rest");
  const withPlay = ownAnimationRules.filter((rule) => rule.selector.includes(":where([data-ra-play])"));
  assert.equal(withPlay.length, 1);
  for (const rule of ownAnimationRules.filter((candidate) => !withPlay.includes(candidate))) assert.ok(rule.selector.includes(":not([data-ra-play])"), rule.selector.slice(0, 120));
  // With a play the welcome element keeps its welcome and the fade at rest (as without the focus), ranked below every play rule of the engine.
  // (The photo cancel and the button rest rule are rest rules themselves; the reduced-motion and «Χωρίς κίνηση» stops use !important.)
  const enginePlays = parse(animationStyleSheet(playground([...followAndPlays, ...playAnimations]), [], true)).rules.filter(
    (rule) => rule.selector.includes("[data-ra-play") && rule.declarations.has("animation") && !rule.selector.includes(".m-button[data-ra-play]:not(:where(") && !rule.selector.includes("img:is([data-ra-enter],[data-ra-play])") && !(rule.declarations.get("animation") ?? "").includes("!important"),
  );
  assert.ok(enginePlays.length > 0);
  for (const rule of withPlay) {
    const rank = maxSpecificity(rule.selector);
    assert.deepEqual(rank, [0, 6, 0], rule.selector.slice(0, 120));
    for (const play of enginePlays) assert.ok(beats(maxSpecificity(play.selector), rank), `the play ${play.selector.slice(0, 100)} above ${label(rank)}`);
  }
  // A load entrance with the focus on: its lists (alone and with a follow) end with the focus, so a load block with a play keeps the fade at
  // rest (the focus sheet leaves it to the engine); without the focus they are as they were.
  const loadDocument = playground([{ follow: { effect: FOLLOW_PARALLAX } }], { sections: [entrance(ENTER_FADE, { trigger: "load" })] });
  const loadRules = (focus: boolean) => parse(animationStyleSheet(loadDocument, [], focus)).rules.filter((rule) => rule.selector.includes('[data-ra-enter-on="load"]') && rule.declarations.has("animation"));
  const focused = loadRules(true);
  assert.equal(focused.length, 2, "the load entrance, and the load entrance with a follow");
  for (const rule of focused) {
    assert.ok(rule.declarations.get("animation")?.endsWith(" var(--ra-focus-a,)"), rule.selector.slice(0, 80));
    assert.ok(rule.declarations.get("animation-timeline")?.endsWith(" var(--ra-focus-t,)") && rule.declarations.get("animation-range")?.endsWith(" var(--ra-focus-r,)"));
  }
  const plain = loadRules(false);
  assert.deepEqual(
    plain.map((rule) => rule.declarations.get("animation")),
    [ENTER_LOAD, `${ENTER_LOAD},${FOLLOW_ITEM}`],
    "off: the lists as they were",
  );
});
