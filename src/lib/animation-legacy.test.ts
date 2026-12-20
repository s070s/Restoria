import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { fromLegacy, toLegacy, type FreeformLegacy, type PartLegacy } from "@/lib/animation/legacy";
import { Animation, ENTER_EFFECTS, HOVER_EFFECTS } from "@/lib/animation/schema";
import { HOVER } from "@/lib/parts/style-classes";

/*
 * RS-ANIM-02, FR-001 and design 5.3: every old preset is the new model, and the model that equals an old preset is drawn
 * as that preset, so the old class or `Reveal` keeps its bytes. The rendered-HTML half of the proof is in
 * `animation-render.test.ts`; here the mapping itself, field for field, against the old rules it is read from.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const GLOBALS = readFileSync(join(HERE, "..", "app", "globals.css"), "utf8");

/** A class word joined from its parts: Tailwind scans this test like any source, and a word spelled here that no site source uses would add a rule to every site's CSS. */
const classWord = (...parts: string[]) => parts.join("-");

const FREEFORM_HOVERS = ["none", "lift", "glow"] as const;
const FREEFORM_ENTRANCES = ["none", "fade", "slide-up"] as const;
const FREEFORM_SCROLLS = ["none", "fade-in"] as const;
const [, ENTER_FADE, ENTER_SLIDE] = ENTER_EFFECTS;
const [, HOVER_LIFT] = HOVER_EFFECTS;

test("freeform: every one of the 18 old choices maps to a valid animation, and back to itself (entrance and scroll together keep the scroll one)", () => {
  for (const hover of FREEFORM_HOVERS) {
    for (const entrance of FREEFORM_ENTRANCES) {
      for (const scroll of FREEFORM_SCROLLS) {
        const old: FreeformLegacy = { hover, entrance, scroll };
        const mapped = fromLegacy("freeform", old);
        const label = JSON.stringify(old);
        if (hover === "none" && entrance === "none" && scroll === "none") {
          assert.equal(mapped, undefined, `${label}: nothing is stored`);
          assert.equal(toLegacy("freeform", mapped), null);
          continue;
        }
        assert.ok(mapped && Animation.safeParse(mapped).success, `${label}: the mapped value is valid`);
        const expected: FreeformLegacy = { hover, entrance: scroll === "fade-in" ? "none" : entrance, scroll };
        assert.deepEqual(toLegacy("freeform", mapped), expected, label);
      }
    }
  }
});

test("freeform values: the numbers are the old rules' own (globals.css ff-hover-*, ff-enter-*)", () => {
  const lift = fromLegacy("freeform", { hover: "lift", entrance: "none", scroll: "none" })?.hover;
  assert.deepEqual(lift, { effect: HOVER_LIFT, direction: "up", distance: 4, duration: 200, easing: "ease", shadow: true });
  assert.match(GLOBALS, /\.ff-hover-lift > \* \{\s*transition:\s*transform 0\.2s ease,\s*box-shadow 0\.2s ease;/);
  assert.match(GLOBALS, /transform: translateY\(-4px\);/);
  const glow = fromLegacy("freeform", { hover: "glow", entrance: "none", scroll: "none" })?.hover;
  assert.deepEqual(glow, { effect: HOVER_EFFECTS[6], duration: 200, easing: "ease", tone: "accent" });
  assert.match(GLOBALS, /\.ff-hover-glow > \* \{\s*transition: box-shadow 0\.2s ease;/);
  const fade = fromLegacy("freeform", { hover: "none", entrance: "fade", scroll: "none" })?.enter;
  assert.deepEqual(fade, { effect: ENTER_FADE, trigger: "load", duration: 600, easing: "easeOut" });
  assert.match(GLOBALS, /\.ff-enter-fade \{\s*animation: ff-fade 0\.6s ease-out backwards;/);
  const slide = fromLegacy("freeform", { hover: "none", entrance: "slide-up", scroll: "none" })?.enter;
  assert.deepEqual(slide, { effect: ENTER_SLIDE, trigger: "load", direction: "up", distance: 24, duration: 600, easing: "easeOut" });
  assert.match(GLOBALS, /@keyframes ff-slide-up \{\s*from \{\s*opacity: 0;\s*transform: translateY\(24px\);/);
  // the scroll fade-in is `Reveal`: every field but the effect and direction is absent, so the level's timing applies
  assert.deepEqual(fromLegacy("freeform", { hover: "none", entrance: "none", scroll: "fade-in" })?.enter, { effect: ENTER_SLIDE, direction: "up" });
});

test("parts: hover lift and glow, and the box's fade-in, map and come back; an image's hover too, and its reveal is stored and mapped the same", () => {
  for (const owner of ["box", "image"] as const) {
    for (const hover of ["none", "lift", "glow"] as const) {
      for (const reveal of ["none", "fade-in"] as const) {
        const old: PartLegacy = { hover, reveal };
        const mapped = fromLegacy(owner, old);
        const label = `${owner} ${JSON.stringify(old)}`;
        if (hover === "none" && reveal === "none") {
          assert.equal(mapped, undefined, label);
          continue;
        }
        assert.ok(mapped && Animation.safeParse(mapped).success, label);
        const back = toLegacy(owner, mapped);
        assert.deepEqual(back, { ...(hover === "none" ? {} : { hover }), ...(reveal === "none" ? {} : { reveal }) }, label);
      }
    }
  }
  const lift = fromLegacy("box", { hover: "lift" })?.hover;
  assert.deepEqual(lift, { effect: HOVER_LIFT, direction: "up", distance: 4, duration: 300, easing: { x1: 0, y1: 0, x2: 0.2, y2: 1 }, shadow: true });
  // the old class says the same: 300 ms, Tailwind's default ease-out curve, a lift of one step (4 px), a shadow
  for (const word of [classWord("duration", "300"), classWord("ease", "out"), classWord("", "translate", "y", "1"), ["hover", classWord("shadow", "lg")].join(":")]) assert.ok(HOVER.lift.includes(word), word);
  const glow = fromLegacy("box", { hover: "glow" })?.hover;
  assert.deepEqual(glow, { effect: HOVER_EFFECTS[6], duration: 300, easing: { x1: 0.4, y1: 0, x2: 0.2, y2: 1 }, tone: "accent" });
  for (const word of [classWord("duration", "300"), ["hover", classWord("ring", "2")].join(":"), classWord("ring", "gold/45")]) assert.ok(HOVER.glow.includes(word), word);
});

test("a changed field, another group, stillOn or reducedMotion is no longer an old preset (toLegacy gives null)", () => {
  const lift = fromLegacy("freeform", { hover: "lift", entrance: "none", scroll: "none" });
  assert.ok(lift?.hover);
  assert.equal(toLegacy("freeform", { hover: { ...lift.hover, duration: 201 } }), null);
  assert.equal(toLegacy("freeform", { hover: { ...lift.hover, distance: 5 } }), null);
  assert.equal(toLegacy("freeform", { hover: { ...lift.hover, shadow: false } }), null);
  assert.equal(toLegacy("freeform", { hover: { ...lift.hover, easing: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 } } }), null, "the same curve written as numbers is not the preset's keyword");
  assert.equal(toLegacy("freeform", { ...lift, stillOn: { phone: true } }), null);
  assert.equal(toLegacy("freeform", { ...lift, reducedMotion: "fade" }), null);
  assert.equal(toLegacy("freeform", { ...lift, play: { effect: "pulse", trigger: "click" } }), null);
  assert.equal(toLegacy("freeform", { enter: { effect: ENTER_SLIDE, direction: "up", distance: 24 } }), null, "a scroll slide with a distance is not the plain Reveal");
  assert.equal(toLegacy("box", { enter: { effect: ENTER_SLIDE, direction: "up", delay: 100 } }), null);
  assert.equal(toLegacy("box", undefined), null);
  assert.deepEqual(toLegacy("freeform", { ...lift }), { hover: "lift", entrance: "none", scroll: "none" }, "key order and exact fields are the only condition");
  const reordered = { hover: { shadow: true, easing: "ease", duration: 200, distance: 4, direction: "up", effect: HOVER_LIFT } } as const;
  assert.deepEqual(toLegacy("freeform", reordered), { hover: "lift", entrance: "none", scroll: "none" });
  // nested values too: the same curve with its keys in another order is still the old preset
  const curve = { hover: { effect: HOVER_LIFT, direction: "up", distance: 4, duration: 300, easing: { y2: 1, x2: 0.2, y1: 0, x1: 0 }, shadow: true } } as const;
  assert.deepEqual(toLegacy("box", curve), { hover: "lift" });
});
