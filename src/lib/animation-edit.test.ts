import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { drawTree, NO_WORDS } from "@/components/parts/draw-part";
import { drawPreset } from "@/components/parts/parts-section";
import { ALL_PARTS } from "@/components/parts/render-part";
import { animationProblems } from "@/lib/animation/checks";
import {
  CURVE_BIG_STEP,
  CURVE_STEP,
  GROUP_ORDER,
  applyChange,
  clampLoadTiming,
  controlsFor,
  curveOf,
  effectsInPickerOrder,
  freeformKind,
  groupsFor,
  groupsOf,
  nudgeCurve,
  partHost,
  pasteInto,
  presetCurve,
  shownPortraitAnimation,
  shownFreeformAnimation,
  shownPartAnimation,
  siteGroupsFor,
  withFreeformAnimation,
  withKindAnimation,
  withPartAnimation,
  type Curve,
  type PanelContext,
  type SiteGroupElement,
} from "@/lib/animation/edit";
import { fromLegacy } from "@/lib/animation/legacy";
import { DROP_KEYS, PICTURE_LAYER } from "@/lib/animation/merge";
import { elementMotion } from "@/lib/animation/resolve";
import type { Animation, ComponentAnimation } from "@/lib/animation/schema";
import { ENTER_EFFECTS, EASING_PRESETS, FOLLOW_EFFECTS, HOVER_EFFECTS, LOAD_ENTRANCE_LIMIT, PLAY_EFFECTS } from "@/lib/animation/vocabulary";
import { NO_SITE_DATA, withSiteMotion, type PartsData } from "@/lib/parts/parts-data";
import { freeformPreset } from "@/lib/parts/presets/freeform";
import type { Part } from "@/lib/parts/schema";
import { STYLE_SETS, applyStyleSet, styleSetMatches } from "@/lib/parts/style-sets";
import { setSectionAnimation, type Page } from "@/lib/section-ops";
import messages from "@/messages/el.json";

/*
 * The panel's rules (RS-ANIM-05, design 10), without a browser: what a change writes, the 1500 ms rule of a load entrance, what a paste
 * keeps, the old presets as the values the panel opens, and the curve editor's keys. Effect ids are taken from the engine's own lists
 * (`src/lib/animation/vocabulary.ts`), never spelled here (DEVELOPER-GUIDE, the Tailwind rule).
 */

const [, FADE, SLIDE] = ENTER_EFFECTS;
const [, LIFT, SCALE_UP, , , , GLOW] = HOVER_EFFECTS;
const [, PULSE, , BOUNCE] = PLAY_EFFECTS;
const [, FOLLOW_FADE, PARALLAX] = FOLLOW_EFFECTS;

const FREEFORM: PanelContext = { owner: "freeform", level: null };
const SECTION: PanelContext = { owner: "section", level: null };
const BUTTON_KIND: PanelContext = { owner: "component", kind: "button", level: null };
const BUTTON_ELEMENT: SiteGroupElement = { kind: "button" };

test("FR-006: changing the entrance trigger to load clamps delay plus duration to 1500 ms and says so", () => {
  const stored: Animation = { enter: { effect: SLIDE, duration: 1200, delay: 800 } };
  const applied = applyChange(stored, { type: "set", group: "enter", field: "trigger", value: "load" }, FREEFORM);
  const enter = applied.animation?.enter;
  assert.equal(enter?.trigger, "load");
  assert.ok((enter?.delay ?? 0) + (enter?.duration ?? 0) <= LOAD_ENTRANCE_LIMIT, "delay + duration within 1500");
  assert.deepEqual({ duration: enter?.duration, delay: enter?.delay }, { duration: 1200, delay: 300 }, "the duration is kept, the delay is cut");
  assert.deepEqual(applied.notices.map((notice) => notice.id), ["load-clamped"]);

  const slow = applyChange({ enter: { effect: SLIDE, duration: 2500, delay: 500 } }, { type: "set", group: "enter", field: "trigger", value: "load" }, FREEFORM);
  assert.deepEqual({ duration: slow.animation?.enter?.duration, delay: slow.animation?.enter?.delay }, { duration: 1500, delay: 0 });

  // A duration left to the site's level counts at the level's own length (calm: 750 ms), and is not written.
  const level = applyChange({ enter: { effect: SLIDE, delay: 1200 } }, { type: "set", group: "enter", field: "trigger", value: "load" }, { ...FREEFORM, level: "calm" });
  assert.equal(level.animation?.enter?.delay, 750);
  assert.equal(level.animation?.enter?.duration, undefined);

  // Nothing to cut, nothing said.
  const fits = applyChange({ enter: { effect: SLIDE, duration: 600, delay: 100 } }, { type: "set", group: "enter", field: "trigger", value: "load" }, FREEFORM);
  assert.deepEqual(fits.animation?.enter, { effect: SLIDE, trigger: "load", duration: 600, delay: 100 });
  assert.deepEqual(fits.notices, []);
  // A scroll entrance keeps whatever timing it has.
  const scroll = applyChange({ enter: { effect: SLIDE, trigger: "load", duration: 1200, delay: 300 } }, { type: "set", group: "enter", field: "trigger", value: "scroll" }, FREEFORM);
  assert.deepEqual(scroll.notices, []);
  assert.equal(scroll.animation?.enter?.delay, 300);
  assert.equal(clampLoadTiming({ effect: SLIDE, duration: 900, delay: 600 }, null), null, "exactly 1500 fits");
});

test("FR-006: animationProblems still reports a stored value above the limit, and the clamp clears it", () => {
  const stored: Animation = { enter: { effect: SLIDE, trigger: "load", duration: 2000 } };
  assert.ok(animationProblems(stored, "freeform").some((problem) => problem.id === "load_too_slow"));
  const clamped = applyChange({ enter: { effect: SLIDE, duration: 2000 } }, { type: "set", group: "enter", field: "trigger", value: "load" }, FREEFORM);
  assert.deepEqual(animationProblems(clamped.animation ?? {}, "freeform"), []);
});

test("a section's first place only offers the scroll trigger, a later one offers both", () => {
  const triggers = (firstSection: boolean) => controlsFor("enter", { effect: SLIDE }, { ...SECTION, firstSection }).flatMap((control) => (control.type === "choice" && control.field === "trigger" ? [control.options] : []));
  assert.deepEqual(triggers(true), [], "a single choice is not offered");
  assert.deepEqual(triggers(false), [["scroll", "load"]]);
});

test("RS-ANIM-08: the doctor hero's portrait panel offers the entrance group only (a part owner narrowed by `only`), a load entrance is allowed, and a paste drops the other groups", () => {
  const portrait: PanelContext = { owner: "part", level: null, only: ["enter"] };
  assert.deepEqual(groupsOf(portrait), ["enter"]);
  assert.deepEqual(groupsOf({ owner: "part", level: null }), GROUP_ORDER, "without `only` a part takes all four");
  assert.deepEqual(groupsOf(SECTION), groupsFor("section"), "a section is unchanged");
  const triggers = controlsFor("enter", { effect: SLIDE }, portrait).flatMap((control) => (control.type === "choice" && control.field === "trigger" ? [control.options] : []));
  assert.deepEqual(triggers, [["scroll", "load"]], "the portrait is not a section: a load entrance is offered even at the top of the page");
  const pasted = pasteInto({ enter: { effect: SLIDE, items: true }, hover: { effect: LIFT }, play: { effect: PULSE, trigger: "scroll" }, stillOn: { phone: true } }, portrait);
  assert.deepEqual(Object.keys(pasted.animation ?? {}).sort(), ["enter", "stillOn"]);
  assert.deepEqual(pasted.dropped.sort(), ["enter.items", "hover", "play"]);
  assert.deepEqual(shownPortraitAnimation({ enter: { effect: SLIDE }, stillOn: { phone: true }, reducedMotion: "fade" }), { enter: { effect: SLIDE }, stillOn: { phone: true }, reducedMotion: "fade" });
  for (const stored of [undefined, null, "slide", [], {}, { hover: { effect: LIFT } }, { enter: { effect: SLIDE }, play: { effect: PULSE, trigger: "load" } }]) {
    assert.equal(shownPortraitAnimation(stored), undefined, `a stored value the site would not draw is not shown: ${JSON.stringify(stored)}`);
  }
  // Choosing an effect writes the key; choosing «Καμία» again leaves nothing to store.
  const chosen = applyChange(undefined, { type: "effect", group: "enter", effect: SLIDE }, portrait);
  assert.deepEqual(chosen.animation, { enter: { effect: SLIDE } });
  assert.equal(applyChange(chosen.animation ?? undefined, { type: "clear", group: "enter" }, portrait).animation, null);
});

test("copy and paste: a paste drops the groups the target does not take, and says which", () => {
  const copied: Animation = {
    enter: { effect: SLIDE, duration: 500, items: true, stagger: 80 },
    hover: { effect: LIFT, distance: 6 },
    play: { effect: PULSE, trigger: "scroll" },
    follow: { effect: PARALLAX },
    stillOn: { phone: true },
    reducedMotion: "fade",
  };
  const intoSection = pasteInto(copied, SECTION);
  assert.deepEqual(Object.keys(intoSection.animation ?? {}).sort(), ["enter", "reducedMotion", "stillOn"]);
  assert.deepEqual(intoSection.dropped, ["hover", "play", "follow"]);

  // A site kind takes no entrance and no scroll-linked effect (the button kind), and plays only on hover or click.
  const intoButton = pasteInto(copied, BUTTON_KIND);
  assert.deepEqual(Object.keys(intoButton.animation ?? {}).sort(), ["hover", "reducedMotion", "stillOn"]);
  assert.deepEqual(intoButton.dropped.sort(), ["enter", "follow", "play"]);
  const clickPlay = pasteInto({ play: { effect: BOUNCE, trigger: "click" }, follow: { effect: FOLLOW_EFFECTS[1] } }, { owner: "component", kind: "image", level: null });
  assert.deepEqual(Object.keys(clickPlay.animation ?? {}).sort(), ["follow", "play"], "an image kind takes a scroll-linked effect and a click play");

  // A freeform element takes everything, and `items` only where there are children to enter one by one.
  const intoFreeform = pasteInto(copied, FREEFORM);
  assert.deepEqual(Object.keys(intoFreeform.animation ?? {}).sort(), ["enter", "follow", "hover", "play", "reducedMotion", "stillOn"]);
  assert.deepEqual(intoFreeform.dropped.sort(), ["enter.items", "enter.stagger"]);
  assert.equal(intoFreeform.animation?.enter?.duration, 500);

  const applied = applyChange({ hover: { effect: GLOW } }, { type: "paste", animation: copied }, SECTION);
  assert.deepEqual(applied.animation?.enter?.effect, SLIDE);
  assert.equal(applied.animation?.hover, undefined, "a paste replaces what the target had");
  assert.deepEqual(applied.notices.map((notice) => notice.id), ["pasted-dropped"]);
  assert.equal(pasteInto({}, SECTION).animation, null, "an empty animation stores no key");
});

test("reset deletes the key: a section, a freeform layout, a part and a site kind keep nothing", () => {
  // A section: setSectionAnimation(page, index, null) removes `animation`, and returns the same page when there is none.
  const page = { slug: "home", sections: [{ type: "prose", props: {}, animation: { enter: { effect: SLIDE } } }, { $ref: "shared", mode: "synced", props: null }] } as unknown as Page;
  const reset = setSectionAnimation(page, 0, null);
  assert.ok(!("animation" in reset.sections[0]), "the key is gone");
  assert.equal(setSectionAnimation(reset, 0, null), reset, "nothing to delete: the same page");
  assert.equal(setSectionAnimation(page, 1, { enter: { effect: FADE } }), page, "a block placement has no animation of its own");
  assert.equal(setSectionAnimation(page, 9, null), page, "an index out of range");
  const set = setSectionAnimation(reset, 0, { enter: { effect: FADE } });
  assert.deepEqual((set.sections[0] as { animation?: unknown }).animation, { enter: { effect: FADE } });
  assert.equal(setSectionAnimation(set, 0, { enter: { effect: FADE } }), set, "the same value is no change");

  // A freeform layout: both the animation and the old presets go.
  const layout = { desktop: {}, animation: { hover: { effect: LIFT } }, animations: { hover: "lift", entrance: "none", scroll: "none" } };
  const cleared = withFreeformAnimation(layout, null);
  assert.deepEqual(Object.keys(cleared), ["desktop"]);
  assert.deepEqual(Object.keys(withFreeformAnimation(layout, { enter: { effect: FADE } })).sort(), ["animation", "desktop"], "a new value replaces the old presets");

  // A part: `animation`, `hover` and `reveal` go, and an emptied style with them.
  const part = { id: "b", kind: "box", style: { hover: "lift", reveal: "fade-in", animation: { enter: { effect: FADE } } } } as unknown as Part;
  assert.equal("style" in withPartAnimation(part, null), false);
  const kept = withPartAnimation({ ...part, style: { ...(part.style as object), padding: "m" } } as unknown as Part, null);
  assert.deepEqual((kept as { style?: unknown }).style, { padding: "m" });

  // A site kind: the empty kind, `components` and `motion` go, and a level stays.
  const theme = { motion: { level: "calm" as const, components: { button: { hover: { effect: LIFT } } } } };
  assert.deepEqual(withKindAnimation(theme, "button", null), { motion: { level: "calm" } });
  assert.deepEqual(withKindAnimation({ motion: { components: { button: { hover: { effect: LIFT } } } } }, "button", null), {});
  assert.deepEqual(withKindAnimation({}, "card", { hover: { effect: GLOW } }), { motion: { components: { card: { hover: { effect: GLOW } } } } });
});

test("«Από τον ιστότοπο»: the site's group reaches an element that sets none; its own group, or «Καμία», replaces it", () => {
  const site = { hover: { effect: LIFT }, play: { effect: PULSE, trigger: "click" as const } };
  const groups = groupsFor("part");
  assert.deepEqual(siteGroupsFor(undefined, site, groups, BUTTON_ELEMENT).map((entry) => [entry.group, entry.effect, entry.inherited, entry.droppedBecause]), [["hover", LIFT, true, null], ["play", PULSE, true, null]]);
  // An own group, an explicit none included, replaces the site's group of the same name, for this element only: the site's stays offered, no longer reaching it.
  const reaching = (own: Animation | undefined) => siteGroupsFor(own, site, groups, BUTTON_ELEMENT).filter((entry) => entry.inherited).map((entry) => entry.group);
  assert.deepEqual(reaching({ hover: { effect: GLOW } }), ["play"]);
  assert.deepEqual(siteGroupsFor({ hover: { effect: GLOW } }, site, groups, BUTTON_ELEMENT).map((entry) => entry.group), ["hover", "play"]);
  const none = applyChange(undefined, { type: "effect", group: "hover", effect: "none" }, { owner: "part", kind: undefined, level: null });
  assert.deepEqual(none.animation, { hover: { effect: "none" } });
  assert.deepEqual(reaching(none.animation ?? undefined), ["play"]);
  const own = applyChange(undefined, { type: "effect", group: "hover", effect: GLOW }, { owner: "part", level: null });
  assert.deepEqual(own.animation, { hover: { effect: GLOW } });
  // Choosing «Από τον ιστότοπο» again lets the group inherit: the group goes, and with it the whole key when it was the only one.
  assert.equal(applyChange(own.animation ?? undefined, { type: "clear", group: "hover" }, { owner: "part", level: null }).animation, null);
  // A kind that sets nothing gives nothing.
  assert.deepEqual(siteGroupsFor(undefined, undefined, groups, BUTTON_ELEMENT), []);
  // A group of the site that fights an own group is shown dropped, with the pair that fights (4.3 step 3).
  const struck = siteGroupsFor({ follow: { effect: PARALLAX } }, site, groups, BUTTON_ELEMENT);
  assert.deepEqual(struck.find((entry) => entry.group === "hover")?.droppedBecause, "hover-follow");
  assert.equal(struck.find((entry) => entry.group === "play")?.droppedBecause, null);
});

test("old presets open as their mapped values, and showing them writes nothing", () => {
  const freeform = shownFreeformAnimation({ animations: { hover: "lift", entrance: "slide-up", scroll: "none" } });
  assert.deepEqual(freeform, fromLegacy("freeform", { hover: "lift", entrance: "slide-up", scroll: "none" }));
  assert.equal(shownFreeformAnimation({ animations: { hover: "none", entrance: "none", scroll: "none" } }), undefined, "the three «none» are no animation");
  assert.equal(shownFreeformAnimation({}), undefined);
  assert.deepEqual(shownFreeformAnimation({ animation: { hover: { effect: GLOW } }, animations: { hover: "lift" } }), { hover: { effect: GLOW } }, "an animation wins over the old presets");

  const box = { id: "b", kind: "box", style: { hover: "glow", reveal: "fade-in" } } as unknown as Part;
  assert.deepEqual(shownPartAnimation(box), fromLegacy("box", { hover: "glow", reveal: "fade-in" }));
  const image = { id: "i", kind: "image", props: {}, style: { hover: "lift" } } as unknown as Part;
  assert.deepEqual(shownPartAnimation(image), fromLegacy("image", { hover: "lift" }));
  assert.equal(shownPartAnimation({ id: "t", kind: "text", props: {}, style: { hover: "lift" } } as unknown as Part), undefined, "only a box and an image have old presets");
  // The shown value is a copy of the mapping: the part itself is untouched (nothing is written until a value changes).
  assert.deepEqual(box.style, { hover: "glow", reveal: "fade-in" });

  // The first change writes a full animation, and deletes the old keys with it.
  const shown = shownPartAnimation(box);
  const changed = applyChange(shown, { type: "set", group: "hover", field: "duration", value: 250 }, { owner: "box", level: null });
  assert.equal(changed.animation?.hover?.duration, 250);
  assert.equal(changed.animation?.enter?.effect, SLIDE, "the mapped entrance comes along");
  const written = withPartAnimation(box, changed.animation) as { style?: Record<string, unknown> };
  assert.deepEqual(Object.keys(written.style ?? {}), ["animation"]);
});

test("every number is clamped to its design range, and «Επαναφορά» (undefined) deletes the field", () => {
  const stored: Animation = { hover: { effect: LIFT, distance: 6, duration: 300 } };
  const over = applyChange(stored, { type: "set", group: "hover", field: "distance", value: 99 }, FREEFORM);
  assert.equal(over.animation?.hover?.distance, 40, "a hover moves at most 40 px");
  const slow = applyChange(stored, { type: "set", group: "hover", field: "duration", value: 5000 }, FREEFORM);
  assert.equal(slow.animation?.hover?.duration, 1000);
  assert.equal(applyChange(stored, { type: "set", group: "hover", field: "duration", value: Number.NaN }, FREEFORM).animation?.hover?.duration, 300, "not a number: unchanged");
  const reset = applyChange(stored, { type: "set", group: "hover", field: "distance", value: undefined }, FREEFORM);
  assert.equal("distance" in (reset.animation?.hover ?? {}), false);
  assert.equal(applyChange({ enter: { effect: SLIDE } }, { type: "set", group: "enter", field: "distance", value: 500 }, FREEFORM).animation?.enter?.distance, 200);
});

test("choosing an effect keeps the settings it also takes, and a conflicting group goes with a notice", () => {
  const stored: Animation = { hover: { effect: LIFT, direction: "left", distance: 8, duration: 400 } };
  const next = applyChange(stored, { type: "effect", group: "hover", effect: SCALE_UP }, FREEFORM);
  assert.deepEqual(next.animation?.hover, { effect: SCALE_UP, duration: 400 }, "the duration stays, the lift's direction and distance do not");
  const play = applyChange(undefined, { type: "effect", group: "play", effect: BOUNCE }, FREEFORM);
  assert.equal(play.animation?.play?.trigger, "scroll", "a play always has a trigger");
  assert.equal(applyChange(undefined, { type: "effect", group: "play", effect: BOUNCE }, BUTTON_KIND).animation?.play?.trigger, "click", "a site kind plays on hover or click only");
  // A lift and a parallax drive the same property: the one chosen last stays.
  const fight = applyChange({ follow: { effect: PARALLAX } }, { type: "effect", group: "hover", effect: LIFT }, FREEFORM);
  assert.equal(fight.animation?.follow, undefined);
  assert.deepEqual(fight.notices.map((notice) => notice.id), ["group-dropped"]);
  // «Endlessly» belongs to the hover trigger only.
  const endless = applyChange({ play: { effect: PULSE, trigger: "hover", repeat: "infinite" } }, { type: "set", group: "play", field: "trigger", value: "click" }, FREEFORM);
  assert.equal(endless.animation?.play?.repeat, undefined);
  assert.deepEqual(endless.notices.map((notice) => notice.id), ["infinite-removed"]);
  // «stillOn» may name two of the three devices, never all of them.
  const two = applyChange({ enter: { effect: FADE }, stillOn: { phone: true, tablet: true } }, { type: "still", device: "desktop", on: true }, FREEFORM);
  assert.deepEqual(two.notices.map((notice) => notice.id), ["still-limit"]);
  assert.deepEqual(two.animation?.stillOn, { phone: true, tablet: true });
});

test("the picker lists «Καμία» first, then the calm effects, then the labelled ones; every group's effect is offered once", () => {
  for (const group of GROUP_ORDER) {
    const order = effectsInPickerOrder(group);
    assert.equal(order[0], "none");
    assert.equal(new Set(order).size, order.length);
  }
  const play = effectsInPickerOrder("play");
  assert.equal(play[1], PULSE, "a pulse is calm and comes first");
  assert.equal(play.at(-1), PLAY_EFFECTS.at(-1), "a flash is the last, and flashing");
});

test("the curve editor's keys: 0.01 a step, 0.1 with Shift, inside the stored ranges and on two decimals", () => {
  const start: Curve = { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 };
  assert.equal(CURVE_STEP, 0.01);
  assert.equal(CURVE_BIG_STEP, 0.1);
  assert.deepEqual(nudgeCurve(start, 1, "ArrowRight", false), { ...start, x1: 0.26 });
  assert.deepEqual(nudgeCurve(start, 1, "ArrowLeft", false), { ...start, x1: 0.24 });
  assert.deepEqual(nudgeCurve(start, 1, "ArrowUp", false), { ...start, y1: 0.11 }, "up raises y");
  assert.deepEqual(nudgeCurve(start, 1, "ArrowDown", false), { ...start, y1: 0.09 });
  assert.deepEqual(nudgeCurve(start, 2, "ArrowRight", true), { ...start, x2: 0.35 }, "Shift moves a tenth, on the second handle");
  assert.deepEqual(nudgeCurve(start, 2, "ArrowDown", true), { ...start, y2: 0.9 });
  // No float drift: seven hundredths and one more is eight.
  assert.equal(nudgeCurve({ ...start, x1: 0.07 }, 1, "ArrowRight", false).x1, 0.08);
  assert.equal(nudgeCurve({ ...start, y1: 0.3 }, 1, "ArrowRight", false).y1, 0.3);
  // x stays in 0..1 and y in -1..2: the ranges the schema stores.
  assert.equal(nudgeCurve({ ...start, x1: 1 }, 1, "ArrowRight", true).x1, 1);
  assert.equal(nudgeCurve({ ...start, x2: 0 }, 2, "ArrowLeft", false).x2, 0);
  assert.equal(nudgeCurve({ ...start, y1: 2 }, 1, "ArrowUp", true).y1, 2);
  assert.equal(nudgeCurve({ ...start, y2: -1 }, 2, "ArrowDown", false).y2, -1);
  assert.equal(nudgeCurve({ ...start, y2: -0.95 }, 2, "ArrowDown", true).y2, -1);
  // Another key moves nothing.
  assert.equal(nudgeCurve(start, 1, "Enter", false), start);
});

test("every easing preset opens in the curve editor as its four numbers (the spring has none), and a custom curve opens as itself", () => {
  for (const preset of EASING_PRESETS) {
    const curve = presetCurve(preset);
    if (preset === "spring") assert.equal(curve, null);
    else assert.ok(curve && curve.x1 >= 0 && curve.x1 <= 1 && curve.x2 >= 0 && curve.x2 <= 1, preset);
  }
  assert.deepEqual(curveOf({ x1: 0.1, y1: 0.2, x2: 0.3, y2: 0.4 }, EASING_PRESETS[0]), { x1: 0.1, y1: 0.2, x2: 0.3, y2: 0.4 });
  assert.deepEqual(curveOf(undefined, EASING_PRESETS[0]), { x1: 0, y1: 0, x2: 1, y2: 1 });
  assert.deepEqual(curveOf("spring", EASING_PRESETS[0]), presetCurve("easeOutBack"), "the spring has no single curve: its fallback is the overshoot");
});

test("the box style set «Ήσυχο» takes the hover effect away: the old key and the animation's hover group, and nothing else", () => {
  const quiet = STYLE_SETS.find((entry) => entry.id === "quiet")!;
  const old = { id: "b", kind: "box", style: { hover: "lift", reveal: "fade-in", padding: "m" } } as unknown as Part;
  assert.equal(styleSetMatches(old, quiet, "desktop"), false);
  const applied = applyStyleSet(old, quiet, "desktop") as { style?: Record<string, unknown> };
  assert.equal("hover" in (applied.style ?? {}), false, "the old hover is gone");
  assert.equal(applied.style?.reveal, "fade-in", "the reveal is not a hover");
  assert.equal(styleSetMatches(applied as unknown as Part, quiet, "desktop"), true);

  const animated = { id: "b", kind: "box", style: { animation: { enter: { effect: FADE }, hover: { effect: LIFT } } } } as unknown as Part;
  const calmed = applyStyleSet(animated, quiet, "desktop") as { style?: { animation?: Animation } };
  assert.deepEqual(calmed.style?.animation, { enter: { effect: FADE } }, "the entrance stays");
  const hoverOnly = applyStyleSet({ id: "b", kind: "box", style: { animation: { hover: { effect: LIFT } } } } as unknown as Part, quiet, "desktop") as { style?: Record<string, unknown> };
  assert.equal("animation" in (hoverOnly.style ?? {}), false, "an animation left with nothing is no key");
});

/** The attribute the server writes for a group, which is how the test reads whether it drew it. */
const SERVER_ATTRIBUTE = { hover: "data-ra-hover", play: "data-ra-play", follow: "data-ra-follow" } as const;

test("«Από τον ιστότοπο» says what the server draws: an image or icon needs a host that does not move it already, and an own hover leaves its hover play out", () => {
  const kindDefault: ComponentAnimation = { hover: { effect: SCALE_UP }, play: { effect: PULSE, trigger: "hover" }, follow: { effect: FOLLOW_FADE } };
  const ownHover: Animation = { hover: { effect: LIFT } };
  const cases: { kind: "image" | "icon"; hosted: boolean; hostMoves: boolean; own?: Animation; why: string }[] = [
    { kind: "image", hosted: true, hostMoves: false, why: "a hosted image" },
    { kind: "image", hosted: false, hostMoves: false, why: "an unhosted image (every freeform image)" },
    { kind: "image", hosted: true, hostMoves: true, why: "an image whose host already moves it" },
    { kind: "image", hosted: true, hostMoves: false, own: ownHover, why: "a hosted image with a hover of its own" },
    { kind: "image", hosted: false, hostMoves: false, own: ownHover, why: "an unhosted image with a hover of its own" },
    { kind: "icon", hosted: true, hostMoves: false, why: "a hosted icon" },
    { kind: "icon", hosted: false, hostMoves: false, why: "an unhosted icon" },
  ];
  for (const { kind, hosted, hostMoves, own, why } of cases) {
    const panel = siteGroupsFor(own, kindDefault, groupsFor("part", kind), { kind, hosted, hostMoves });
    const server = elementMotion({ kind, own, site: { components: { [kind]: kindDefault } }, hosted, hostMoves });
    for (const entry of panel.filter((candidate) => candidate.inherited)) {
      const drawn = server?.attributes[SERVER_ATTRIBUTE[entry.group as keyof typeof SERVER_ATTRIBUTE]] !== undefined;
      assert.equal(entry.droppedBecause === null, drawn, `${why}: ${entry.group} (${entry.droppedBecause})`);
    }
  }
  const reasons = (hosted: boolean, hostMoves: boolean, own?: Animation) =>
    Object.fromEntries(siteGroupsFor(own, kindDefault, groupsFor("part", "image"), { kind: "image", hosted, hostMoves }).map((entry) => [entry.group, entry.droppedBecause]));
  assert.deepEqual(reasons(true, false), { hover: null, play: null, follow: null });
  assert.deepEqual(reasons(false, false), { hover: DROP_KEYS.noHost, play: DROP_KEYS.noHost, follow: null }, "an unhosted image still follows");
  assert.deepEqual(reasons(true, true), { hover: DROP_KEYS.hostMoves, play: DROP_KEYS.hostMoves, follow: null });
  assert.deepEqual(reasons(true, false, ownHover), { hover: null, play: DROP_KEYS.hostTrigger, follow: null }, "the own hover is not host-triggered, so the site's hover play is dropped");
  // A button needs no host, and a picture cannot draw a layer (4.3 step 3).
  const button = siteGroupsFor(undefined, { hover: { effect: SCALE_UP } }, groupsFor("part"), { kind: "button" });
  assert.equal(button[0].droppedBecause, null);
  const layered = siteGroupsFor(undefined, { hover: { effect: GLOW } }, groupsFor("part", "image"), { kind: "image", hosted: true });
  assert.equal(layered[0].droppedBecause, PICTURE_LAYER);
  assert.equal(elementMotion({ kind: "image", site: { components: { image: { hover: { effect: GLOW } } } }, hosted: true }), null, "the server draws no layer on a picture either");
});

/** The element tags of one kind in drawn HTML. */
const tagsOf = (html: string, tag: string): string[] => html.match(new RegExp(`<${tag}\\b[^>]*>`, "g")) ?? [];

const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };

/** What the server draws for a node: inside the providers a page gives its links. */
function inPage(node: ReactNode): string {
  const inRouter = createElement(AppRouterContext.Provider, { value: router as never }, createElement(PathnameContext.Provider, { value: "/el" }, node));
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, inRouter));
}

/** A site whose image and icon kinds have a hover, with a booking link but no phone. */
const SITE_ACTIONS = { call: null, book: { href: "/book", external: false, label: null } };
const HOVER_SITE: PartsData = {
  ...NO_SITE_DATA,
  mediaUrl: (path) => (typeof path === "string" && path ? `/media/${path}` : null),
  actions: SITE_ACTIONS,
  components: { image: { hover: { effect: SCALE_UP } }, icon: { hover: { effect: SCALE_UP } } },
};

function drawParts(tree: Part): string {
  return inPage(drawTree(tree, "h2", { data: HOVER_SITE, recipes: {}, words: NO_WORDS, scope: "test", drawers: ALL_PARTS }));
}

test("partHost: the outermost button or clickable box above a part is its host, and its own motion decides whether the part is moved already; the server's drawn tree agrees", () => {
  const link = { type: "link", href: "/contact" };
  const image = (id: string) => ({ id, kind: "image", props: { src: `content/media/${id}.jpg`, alt: { el: id, en: id } } });
  const tree = {
    id: "root",
    kind: "box",
    children: [
      image("loose"),
      { id: "card", kind: "box", props: { link }, children: [image("inCard"), { id: "inner", kind: "box", props: { link }, children: [image("deep")] }] },
      { id: "mover", kind: "box", props: { link }, style: { animation: { hover: { effect: LIFT, target: "image" } } }, children: [image("moved")] },
      { id: "unfinished", kind: "box", props: { link: { type: "link", href: "" } }, children: [image("noLink")] },
      { id: "plain", kind: "box", children: [image("plainChild")] },
      { id: "unsafe", kind: "box", props: { link: { type: "link", href: "javascript:alert(1)" } }, children: [image("unsafeLink")] },
      { id: "noPhone", kind: "box", props: { link: { type: "action", action: "call" } }, children: [image("noCall")] },
      { id: "booking", kind: "box", props: { link: { type: "action", action: "book" } }, children: [image("bookLink")] },
      { id: "popup", kind: "box", props: { link: { type: "popup", block: "offer" } }, children: [image("popupLink")] },
    ],
  } as unknown as Part;
  const expected: Record<string, { hosted: boolean; hostMoves: boolean }> = {
    loose: { hosted: false, hostMoves: false },
    inCard: { hosted: true, hostMoves: false },
    deep: { hosted: true, hostMoves: false },
    moved: { hosted: true, hostMoves: true },
    noLink: { hosted: false, hostMoves: false },
    plainChild: { hosted: false, hostMoves: false },
    unsafeLink: { hosted: false, hostMoves: false },
    noCall: { hosted: false, hostMoves: false },
    bookLink: { hosted: true, hostMoves: false },
    popupLink: { hosted: true, hostMoves: false },
  };
  for (const [id, host] of Object.entries(expected)) assert.deepEqual(partHost(tree, id, SITE_ACTIONS), host, id);
  assert.deepEqual(partHost(tree, "root", SITE_ACTIONS), { hosted: false, hostMoves: false });
  assert.deepEqual(partHost(tree, "bookLink"), { hosted: false, hostMoves: false }, "with no site actions known, an action box is no host");
  // The server's drawn tree: the site's image hover is on an image exactly when the panel says it is hosted and not moved already.
  const images = tagsOf(drawParts(tree), "img");
  assert.equal(images.length, Object.keys(expected).length, "every image is drawn");
  for (const [id, host] of Object.entries(expected)) {
    const drawn = images.find((tag) => tag.includes(`/${id}.jpg`));
    assert.ok(drawn, id);
    assert.equal(drawn.includes("data-ra-hover"), host.hosted && !host.hostMoves, `${id}: the site's hover on the image`);
  }
});

test("an icon with an animation of its own gets none of the site's icon groups: the panel marks them dropped, as the server's drawn icon shows", () => {
  const box = (icon: object): Part =>
    ({ id: "host", kind: "box", props: { link: { type: "link", href: "/contact" } }, children: [{ id: "glyph", kind: "icon", props: { icon: "lucide:phone" }, ...icon }] }) as unknown as Part;
  const hoverOn = (tree: Part) => tagsOf(drawParts(tree), "svg").some((tag) => tag.includes("data-ra-hover"));
  const own: Animation = { enter: { effect: FADE } };
  assert.equal(hoverOn(box({})), true, "an icon with no animation of its own is drawn with the site's hover");
  assert.equal(hoverOn(box({ style: { animation: own } })), false, "an icon with an animation of its own is not");
  const kindDefault: ComponentAnimation = { hover: { effect: SCALE_UP } };
  const groups = groupsFor("part", "icon");
  const element: SiteGroupElement = { kind: "icon", hosted: true, ownReplacesKind: true };
  assert.equal(siteGroupsFor(undefined, kindDefault, groups, element)[0].droppedBecause, null, "no animation of its own: drawn");
  assert.equal(siteGroupsFor(own, kindDefault, groups, element)[0].droppedBecause, DROP_KEYS.ownIcon);
  assert.equal(siteGroupsFor({ play: { effect: PULSE, trigger: "click" } }, kindDefault, groups, element)[0].droppedBecause, DROP_KEYS.ownIcon, "a play of its own too");
  assert.equal(siteGroupsFor(own, kindDefault, groups, { kind: "icon", hosted: true })[0].droppedBecause, null, "only an icon part replaces its kind");
  // Each own value: the panel draws the site's hover on the icon exactly when the server's drawn glyph carries it.
  const owns: (Animation | undefined)[] = [undefined, own, { play: { effect: PULSE, trigger: "click" } }, { hover: { effect: "none" } }, { enter: { effect: "none" }, hover: { effect: "none" } }, { reducedMotion: "fade" }];
  for (const value of owns) {
    const panelDraws = siteGroupsFor(value, kindDefault, groups, element)[0].droppedBecause === null;
    assert.equal(panelDraws, hoverOn(box(value === undefined ? {} : { style: { animation: value } })), `own ${JSON.stringify(value)}`);
  }
});

test("the freeform section as the server draws it: a button and a link get no site kind, an image does, and the panel shows the same", () => {
  const site = { components: { button: { hover: { effect: SCALE_UP } }, image: { follow: { effect: FOLLOW_FADE } } } } satisfies Parameters<typeof withSiteMotion>[1];
  const motion = withSiteMotion(NO_SITE_DATA, site);
  const elements: Record<string, object> = {
    button: { id: "a", type: "button", props: { label: "Go", href: "/contact" }, layout: {} },
    link: { id: "a", type: "link", props: { label: "Go", href: "/contact" }, layout: {} },
    image: { id: "a", type: "image", props: { src: "content/media/a.jpg", alt: "a" }, layout: {} },
  };
  const media = { mediaUrl: (path: unknown) => (typeof path === "string" && path ? `/media/${path}` : null) };
  for (const [type, element] of Object.entries(elements)) {
    const html = inPage(drawPreset(freeformPreset([element], media, "s", motion), "h2", motion));
    const kind = freeformKind(type);
    const kindDefault = kind === undefined ? undefined : (site.components as Partial<Record<string, ComponentAnimation>>)[kind];
    const panel = kind === undefined ? [] : siteGroupsFor(undefined, kindDefault, groupsFor("freeform", kind), { kind }).filter((entry) => entry.droppedBecause === null);
    for (const [group, attribute] of Object.entries(SERVER_ATTRIBUTE)) {
      assert.equal(
        panel.some((entry) => entry.group === group),
        html.includes(`${attribute}=`),
        `${type}: ${group}`,
      );
    }
  }
  assert.equal(freeformKind("button"), undefined);
  assert.equal(freeformKind("link"), undefined);
  assert.equal(freeformKind("image"), "image");
});
