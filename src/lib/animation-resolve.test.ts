import assert from "node:assert/strict";
import { test } from "node:test";
import { animationProblems, hoverLayer, layerRefusal } from "@/lib/animation/checks";
import { componentDefaults, sectionMotion, siteMotion, type SiteMotion } from "@/lib/animation/components";
import { elementMotion, hostAttributes, needsAnimationPlays, needsAnimationRuntime, sectionInherits, sectionWrapperMotion, usedAnimationEffects, usedFeatures, usesHoverNone, usesSidewaysEntrance, withComponentDefaults, writeAnimation } from "@/lib/animation/resolve";
import { Animation, ENTER_EFFECTS, FOLLOW_EFFECTS, HOVER_EFFECTS, PLAY_EFFECTS, type ComponentAnimations } from "@/lib/animation/schema";
import { AUTOMATIC_PLAY_LIMIT, EASING_CSS, PLAY_DURATIONS, feature } from "@/lib/animation/vocabulary";

/*
 * RS-ANIM-02, FR-002 and FR-009: the server resolution of the animation setting (design 4.2, 4.3, 6.1): inheritance, the merge of an
 * element's own groups with its site kind and its section, the drops with their warnings, and the attributes and custom properties
 * written, only when set. The effect words come from `src/lib/animation/` (a test file is scanned by Tailwind like any source).
 */

const [, ENTER_FADE, ENTER_SLIDE, ENTER_ZOOM_IN] = ENTER_EFFECTS;
const [, HOVER_LIFT, HOVER_SCALE_UP, , , , HOVER_GLOW, HOVER_FILL] = HOVER_EFFECTS;
const [, PLAY_PULSE, , PLAY_BOUNCE, , , , , , , , PLAY_BOB, PLAY_FLASH] = PLAY_EFFECTS;
const [, FOLLOW_FADE, FOLLOW_PARALLAX] = FOLLOW_EFFECTS;

const NOTHING: SiteMotion = {};

/** Class words no site source uses, joined here so Tailwind finds no new utility name in this file (it scans tests like any source). */
const WORD_OVERFLOW_CLIP = ["overflow", "clip"].join("-");
const WORD_BEFORE_VARIANT = ["before", "absolute"].join(":");

function written(animation: unknown, options?: Parameters<typeof writeAnimation>[1]) {
  return writeAnimation(Animation.parse(animation), options);
}

test("unset is nothing: no components, no section, no own animation write no attribute and no property (FR-009 unset)", () => {
  assert.equal(elementMotion({ site: NOTHING }), null);
  assert.equal(elementMotion({ kind: "button", site: NOTHING }), null);
  assert.equal(elementMotion({ own: undefined, kind: "card", site: { section: { stillOn: { phone: true } } } }), null, "a section's stillOn alone moves nothing");
  assert.deepEqual(hostAttributes(NOTHING), {});
  assert.equal(componentDefaults({}), undefined);
  assert.equal(componentDefaults({ motion: {} }), undefined);
  assert.equal(componentDefaults({ motion: { level: "calm" } } as Parameters<typeof componentDefaults>[0]), undefined);
  assert.equal(componentDefaults({ motion: { components: {} } }), undefined, "no kind set: nothing");
  assert.equal(componentDefaults({ motion: { components: { button: { stillOn: { phone: true } } } } }), undefined, "stillOn alone draws nothing");
  assert.equal(componentDefaults({ motion: { components: { button: { hover: { effect: "wiggle" } } } } }), undefined, "a value the schema refuses draws no default");
  assert.deepEqual(siteMotion({}, undefined), {}, "neither key is present, not even as undefined");
  assert.equal(sectionMotion({}), undefined);
  assert.equal(sectionMotion({ animation: { } }), undefined);
  assert.equal(sectionMotion({ animation: { enter: { effect: ENTER_FADE } } } as Parameters<typeof sectionMotion>[0]), undefined, "an entrance alone hands nothing down");
});

test("componentDefaults keeps the kinds that set a group and the section context carries off, stillOn and reducedMotion, each only when set", () => {
  const components: ComponentAnimations = { button: { hover: { effect: HOVER_LIFT } }, card: { stillOn: { phone: true } }, image: { follow: { effect: FOLLOW_FADE } } };
  assert.deepEqual(componentDefaults({ motion: { components } }), { button: { hover: { effect: HOVER_LIFT } }, image: { follow: { effect: FOLLOW_FADE } } });
  assert.deepEqual(sectionMotion({ motion: "off" }), { off: true });
  assert.deepEqual(sectionMotion({ motion: "off", animation: { stillOn: { phone: true } } }), { off: true }, "off wins");
  assert.deepEqual(sectionMotion({ animation: { stillOn: { phone: true }, reducedMotion: "fade" } }), { stillOn: { phone: true }, reducedMotion: "fade" });
  assert.deepEqual(sectionMotion({ animation: { reducedMotion: "fade" } }), { reducedMotion: "fade" });
  assert.deepEqual(siteMotion({ motion: { components } }, { off: true }), { components: { button: { hover: { effect: HOVER_LIFT } }, image: { follow: { effect: FOLLOW_FADE } } }, section: { off: true } });
});

test("enter: direction and distance become the start offset, the other fields their own names (6.1)", () => {
  const slide = (extra: object) => written({ enter: { effect: ENTER_SLIDE, ...extra } });
  assert.deepEqual(slide({}), { attributes: { "data-ra-enter": ENTER_SLIDE }, style: {} }, "a plain slide leaves the level's distance to the CSS fallbacks");
  assert.deepEqual(slide({ direction: "up" }).style, {}, "up is the default and the level supplies the distance");
  assert.equal(slide({ distance: 40 }).style["--ra-enter-y"], "40px", "up rises from below: +y");
  assert.equal(slide({ direction: "down", distance: 40 }).style["--ra-enter-y"], "-40px");
  assert.equal(slide({ direction: "left", distance: 40 }).style["--ra-enter-x"], "40px", "left travels towards the left: it starts at the right");
  assert.equal(slide({ direction: "right", distance: 24 }).style["--ra-enter-x"], "-24px");
  assert.deepEqual(slide({ direction: "upRight", distance: 10 }).style, { "--ra-enter-x": "-10px", "--ra-enter-y": "10px" });
  assert.equal(slide({ direction: "down" }).style["--ra-enter-y"], "calc(var(--motion-reveal-distance, 32px) * -1)", "no distance: the level's variable, negated");
  assert.equal(slide({ direction: "left" }).style["--ra-enter-x"], "var(--motion-reveal-distance, 32px)");
  assert.equal(slide({ distance: 0, direction: "down" }).style["--ra-enter-y"], "0px", "no negative zero");
  const full = slide({ trigger: "load", duration: 600, delay: 100, easing: "spring", intensity: 70, fade: false, replay: "mirror", anchor: "center", visible: 30, items: true, stagger: 120 });
  assert.deepEqual(full.attributes, { "data-ra-enter": ENTER_SLIDE, "data-ra-enter-on": "load", "data-ra-replay": "mirror", "data-ra-anchor": "center", "data-ra-items": "" });
  assert.deepEqual(full.style, { "--ra-enter-dur": "600ms", "--ra-enter-delay": "100ms", "--ra-enter-ease": EASING_CSS.spring, "--ra-enter-o": "1", "--ra-enter-i": "0.7", "--ra-visible": "0.3", "--ra-stagger": "120ms" });
  assert.equal(slide({ replay: "once" }).attributes["data-ra-replay"], undefined, "once is the default: not written");
  assert.equal(slide({ fade: true }).style["--ra-enter-o"], "0");
  assert.equal(slide({ easing: { x1: 0.25, y1: -0.5, x2: 0.5, y2: 1.5 } }).style["--ra-enter-ease"], "cubic-bezier(0.25,-0.5,0.5,1.5)");
  assert.equal(written({ enter: { effect: ENTER_FADE } }).style["--ra-enter-x"], undefined, "a fade travels nowhere");
  assert.equal(written({ enter: { effect: ENTER_ZOOM_IN, distance: 30 } }).style["--ra-enter-y"], undefined, "a zoom travels only with a direction");
  assert.equal(written({ enter: { effect: ENTER_ZOOM_IN, direction: "up", distance: 30 } }).style["--ra-enter-y"], "30px");
  assert.deepEqual(written({ enter: { effect: "none" } }), { attributes: {}, style: {} }, "an entrance of none writes nothing");
  assert.equal(written({ enter: { effect: "flip", direction: "left" } }).attributes["data-ra-enter-dir"], "left", "a flip's axis comes from its direction");
});

test("hover: effect, target, variant, shadow, tone, timing and the lift's direction and distance", () => {
  const hover = (extra: object, options?: Parameters<typeof writeAnimation>[1]) => written({ hover: { effect: HOVER_LIFT, ...extra } }, options);
  assert.deepEqual(hover({}), { attributes: { "data-ra-hover": HOVER_LIFT }, style: {} });
  assert.deepEqual(hover({ distance: 8 }).style, { "--ra-hover-y": "-8px" }, "up lifts: -y");
  assert.deepEqual(hover({ direction: "right", distance: 6 }).style, { "--ra-hover-x": "6px", "--ra-hover-y": "0px" }, "a sideways lift says it does not rise: the stylesheet's default for y is the rise");
  assert.equal(hover({ direction: "down" }).style["--ra-hover-y"], "var(--motion-lift-distance, 4px)");
  assert.equal(hover({ direction: "left" }).style["--ra-hover-x"], "calc(var(--motion-lift-distance, 4px) * -1)");
  const rich = hover({ duration: 250, easing: "easeOutBack", intensity: 40, target: "icon", shadow: false });
  assert.deepEqual(rich.attributes, { "data-ra-hover": HOVER_LIFT, "data-ra-hover-target": "icon", "data-ra-hover-shadow": "off" });
  assert.deepEqual(rich.style, { "--ra-hover-dur": "250ms", "--ra-hover-ease": EASING_CSS.easeOutBack, "--ra-hover-i": "0.4" });
  assert.equal(hover({ target: "self" }).attributes["data-ra-hover-target"], undefined);
  assert.equal(written({ hover: { effect: HOVER_GLOW, tone: "primary" } }).attributes["data-ra-tone"], "primary");
  assert.equal(written({ hover: { effect: HOVER_GLOW, tone: "accent" } }).attributes["data-ra-tone"], undefined, "accent is the default");
  assert.equal(written({ hover: { effect: HOVER_FILL, variant: "sweepLeft" } }).attributes["data-ra-hover-variant"], "sweepLeft");
  assert.equal(hover({}, { hoverHost: true }).attributes["data-ra-trigger"], "host");
  assert.deepEqual(written({ hover: { effect: "none" } }), { attributes: {}, style: {} }, "none is written only when it leaves something");
  assert.deepEqual(written({ hover: { effect: "none" } }, { keepNone: true }).attributes, { "data-ra-hover": "none" });
});

test("play: trigger, target, variant and the iteration count, cut so an automatic play stays within 5 s (WCAG 2.2.2, rule 5)", () => {
  const play = (extra: object) => written({ play: { effect: PLAY_PULSE, trigger: "load", ...extra } });
  assert.deepEqual(play({}), { attributes: { "data-ra-play": PLAY_PULSE, "data-ra-play-on": "load" }, style: {} });
  assert.equal(play({ trigger: "hover", target: "icon", variant: "shrink" }).attributes["data-ra-play-target"], "icon");
  assert.equal(play({ trigger: "hover", variant: "shrink" }).attributes["data-ra-play-variant"], "shrink");
  assert.equal(play({ repeat: 10, duration: 3000 }).style["--ra-play-n"], "1", "10 x 3 s becomes one cycle");
  assert.equal(play({ repeat: 10, duration: 1000 }).style["--ra-play-n"], "5");
  assert.equal(play({ repeat: 3, duration: 1000 }).style["--ra-play-n"], "3");
  assert.equal(play({ repeat: 10 }).style["--ra-play-n"], "5", "the effect's own length counts: a pulse is 1000 ms");
  assert.equal(play({ trigger: "hover", repeat: "infinite" }).style["--ra-play-n"], "infinite");
  assert.equal(play({ trigger: "click", repeat: 4 }).style["--ra-play-n"], "4", "a click play is not automatic: no cut");
  assert.equal(play({ trigger: "scroll", repeat: 2, duration: 3000 }).style["--ra-play-n"], "1");
  assert.deepEqual(play({ duration: 900, delay: 200, easing: "linear", intensity: 20 }).style, { "--ra-play-dur": "900ms", "--ra-play-delay": "200ms", "--ra-play-ease": "linear", "--ra-play-i": "0.2" });
  assert.equal(written({ play: { effect: PLAY_BOB, trigger: "hover", direction: "down" } }).style["--ra-play-i"], "-0.5", "a downward bob is a negative factor");
  assert.equal(written({ play: { effect: PLAY_BOB, trigger: "hover", direction: "up", intensity: 30 } }).style["--ra-play-i"], "0.3");
  assert.equal(written({ play: { effect: "none", trigger: "load" } }).attributes["data-ra-play"], undefined);
  // every effect, at its own length and 10 repeats, stays within the limit when it starts by itself
  for (const effect of PLAY_EFFECTS.filter((name) => name !== "none")) {
    for (const trigger of ["load", "scroll"] as const) {
      const out = written({ play: { effect, trigger, repeat: 10 } });
      const count = Number(out.style["--ra-play-n"]);
      assert.ok(count >= 1 && count * PLAY_DURATIONS[effect] <= AUTOMATIC_PLAY_LIMIT, `${effect} ${trigger}: ${count} x ${PLAY_DURATIONS[effect]}`);
    }
  }
});

test("follow: the effect, and a signed factor for a parallax's direction", () => {
  assert.deepEqual(written({ follow: { effect: FOLLOW_FADE } }), { attributes: { "data-ra-follow": FOLLOW_FADE }, style: {} });
  assert.deepEqual(written({ follow: { effect: FOLLOW_PARALLAX, intensity: 60 } }).style, { "--ra-follow-i": "0.6" });
  assert.deepEqual(written({ follow: { effect: FOLLOW_PARALLAX, direction: "down", intensity: 60 } }).style, { "--ra-follow-i": "-0.6" });
  assert.deepEqual(written({ follow: { effect: FOLLOW_PARALLAX, direction: "down" } }).style, { "--ra-follow-i": "-0.5" });
});

test("stillOn and reducedMotion are written as the devices in their order and `fade`, only beside a group (4.2 rule 5)", () => {
  const out = written({ enter: { effect: ENTER_FADE }, stillOn: { desktop: true, phone: true }, reducedMotion: "fade" });
  assert.equal(out.attributes["data-ra-still"], "phone desktop");
  assert.equal(out.attributes["data-ra-rm"], "fade");
  assert.equal(written({ enter: { effect: ENTER_FADE }, reducedMotion: "none" }).attributes["data-ra-rm"], undefined);
  assert.deepEqual(written({ stillOn: { phone: true } }), { attributes: {}, style: {} }, "no group, nothing to write");
});

test("the merge: the element's own group replaces the kind's, none included; groups the element does not set come from the kind (4.3 step 1)", () => {
  const site: SiteMotion = { components: { button: { hover: { effect: HOVER_LIFT, distance: 8 }, play: { effect: PLAY_PULSE, trigger: "click" } } } };
  const kindOnly = withComponentDefaults({ kind: "button", site });
  assert.deepEqual(kindOnly?.animation, { hover: { effect: HOVER_LIFT, distance: 8 }, play: { effect: PLAY_PULSE, trigger: "click" } });
  assert.deepEqual([...(kindOnly?.fromSite ?? [])].sort(), ["hover", "play"]);
  const own = withComponentDefaults({ kind: "button", site, own: { hover: { effect: HOVER_SCALE_UP } } });
  assert.deepEqual(own?.animation.hover, { effect: HOVER_SCALE_UP }, "the whole group is replaced: the kind's distance does not leak in");
  assert.deepEqual(own?.animation.play, { effect: PLAY_PULSE, trigger: "click" }, "the play still comes from the kind");
  assert.deepEqual([...(own?.fromSite ?? [])], ["play"]);
  const none = elementMotion({ kind: "button", site, own: { hover: { effect: "none" } } });
  assert.equal(none?.attributes["data-ra-hover"], "none", "an own none opts that element out of the site's hover");
  assert.equal(none?.attributes["data-ra-play"], PLAY_PULSE);
  const other = withComponentDefaults({ kind: "card", site });
  assert.equal(other, null, "another kind gets nothing");
  assert.equal(withComponentDefaults({ site })?.animation, undefined, "an element of no kind gets nothing");
  const ownEnter = withComponentDefaults({ kind: "button", site, own: { enter: { effect: ENTER_FADE } } });
  assert.equal(ownEnter?.animation.enter?.effect, ENTER_FADE);
  assert.equal(ownEnter?.animation.hover?.effect, HOVER_LIFT, "an entrance of its own beside the kind's hover");
});

test("a level hook (a button or a card) with an own hover of none writes it; a kind's own none leaves the level's lift", () => {
  const hookOnly = { components: { button: { hover: { effect: "none" } } } } as SiteMotion;
  assert.equal(elementMotion({ kind: "button", site: hookOnly })?.attributes["data-ra-hover"], "none", "the site says no hover on buttons: the level's lift is left");
  const own = elementMotion({ kind: "button", site: NOTHING, own: { hover: { effect: "none" } } });
  assert.equal(own?.attributes["data-ra-hover"], "none", "a button with an own none leaves the level's lift");
  assert.equal(elementMotion({ kind: "image", site: NOTHING, own: { hover: { effect: "none" } } }), null, "an image has no level lift to leave");
});

test("stillOn and reducedMotion: the element's own, else the kind's when every group came from the kind, else the section's (4.3 step 4)", () => {
  const section = { stillOn: { phone: true } as const, reducedMotion: "fade" as const };
  const site: SiteMotion = { section, components: { button: { hover: { effect: HOVER_LIFT }, stillOn: { tablet: true } } } };
  const fromKind = elementMotion({ kind: "button", site });
  assert.equal(fromKind?.attributes["data-ra-still"], "tablet", "every group is the kind's: its stillOn");
  assert.equal(fromKind?.attributes["data-ra-rm"], "fade", "the kind sets no reducedMotion: the section's");
  const mixed = elementMotion({ kind: "button", site, own: { enter: { effect: ENTER_FADE } } });
  assert.equal(mixed?.attributes["data-ra-still"], "phone", "an own group is on the element: the section's, not the kind's");
  const own = elementMotion({ kind: "button", site, own: { enter: { effect: ENTER_FADE }, stillOn: { desktop: true }, reducedMotion: "none" } });
  assert.equal(own?.attributes["data-ra-still"], "desktop");
  assert.equal(own?.attributes["data-ra-rm"], undefined, "the element's own none beats the section's fade");
  const plain = elementMotion({ own: { hover: { effect: HOVER_LIFT } }, site: { section } });
  assert.equal(plain?.attributes["data-ra-still"], "phone", "an element of no kind inherits the section's");
  assert.equal(sectionInherits(section), true);
  assert.equal(sectionInherits({ off: true, stillOn: { phone: true } }), false);
  assert.equal(sectionInherits(undefined), false);
});

test("an off section writes nothing at all, own groups and site kinds included (4.2 rule 1)", () => {
  const site: SiteMotion = { section: { off: true }, components: { button: { hover: { effect: HOVER_LIFT } } } };
  assert.equal(elementMotion({ kind: "button", site }), null);
  assert.equal(elementMotion({ site, own: { enter: { effect: ENTER_FADE } } }), null);
  assert.deepEqual(hostAttributes(site), {});
  assert.equal(sectionWrapperMotion({ motion: "off", animation: { enter: { effect: ENTER_FADE } } }), null);
  const problems = animationProblems({ enter: { effect: ENTER_FADE } }, "section", { insideOffSection: true });
  assert.ok(problems.some((problem) => problem.id === "inside_off_section"), "the editor and publish warn that the animations stored inside do not play");
});

test("a site group that would clash with another group is dropped and warned, never the element's own (4.3 step 3)", () => {
  const kind = (animation: object): SiteMotion => ({ components: { image: animation as never } });
  // enter + follow.fade: the entrance already fades
  let merged = withComponentDefaults({ kind: "image", site: kind({ follow: { effect: FOLLOW_FADE } }), own: { enter: { effect: ENTER_FADE } } });
  assert.equal(merged?.animation.follow, undefined);
  assert.deepEqual(merged?.problems.map((problem) => [problem.id, problem.group]), [["site_group_dropped", "follow"]]);
  assert.equal(merged?.animation.enter?.effect, ENTER_FADE, "the own entrance stays");
  // lift + parallax: the site's group is dropped, whichever it is
  merged = withComponentDefaults({ kind: "image", site: kind({ follow: { effect: FOLLOW_PARALLAX } }), own: { hover: { effect: HOVER_LIFT } }, hosted: true });
  assert.equal(merged?.animation.follow, undefined);
  assert.equal(merged?.animation.hover?.effect, HOVER_LIFT);
  merged = withComponentDefaults({ kind: "card", site: { components: { card: { hover: { effect: HOVER_LIFT } } } }, own: { follow: { effect: FOLLOW_PARALLAX } } });
  assert.equal(merged?.animation.hover, undefined, "the site's lift gives way to the element's own parallax");
  assert.equal(merged?.animation.follow?.effect, FOLLOW_PARALLAX);
  // flash + follow.fade
  merged = withComponentDefaults({ kind: "image", site: kind({ follow: { effect: FOLLOW_FADE } }), own: { play: { effect: PLAY_FLASH, trigger: "click" } } });
  assert.equal(merged?.animation.follow, undefined);
  assert.equal(merged?.problems.length, 1);
  // two groups of the site never clash: the schema refused that pair already
  assert.equal(withComponentDefaults({ kind: "image", site: kind({ hover: { effect: HOVER_SCALE_UP }, follow: { effect: FOLLOW_FADE } }), hosted: true })?.problems.length, 0);
});

test("a layer effect the element cannot carry is dropped from the site default (6.2)", () => {
  const site: SiteMotion = { components: { card: { hover: { effect: HOVER_GLOW } } } };
  const refused = withComponentDefaults({ kind: "card", site, className: "m-card relative overflow-hidden rounded-lg" });
  assert.equal(refused, null, "a glow's shadow would be clipped, so the group is dropped");
  assert.equal(withComponentDefaults({ kind: "card", site, className: "m-card relative rounded-lg" })?.animation.hover?.effect, HOVER_GLOW);
  assert.ok(layerRefusal("m-card absolute", { effect: HOVER_GLOW }));
  assert.ok(layerRefusal(WORD_BEFORE_VARIANT, { effect: HOVER_FILL }));
  assert.equal(layerRefusal("overflow-hidden", { effect: HOVER_FILL }), null, "an inside layer may sit in a clipping host");
  assert.equal(layerRefusal("overflow-hidden", { effect: HOVER_SCALE_UP }), null, "a scale without a shadow draws no layer");
  assert.ok(layerRefusal(WORD_OVERFLOW_CLIP, { effect: HOVER_SCALE_UP, shadow: true }));
  assert.deepEqual(hoverLayer({ effect: HOVER_LIFT }), { layer: true, outside: true }, "the lift's shadow is on by default");
  assert.deepEqual(hoverLayer({ effect: HOVER_LIFT, shadow: false }), { layer: false, outside: false });
});

test("images and icons of a kind: hover and play only inside a host that does not already move them; follow only for a lazy image (4.3 step 2)", () => {
  const site: SiteMotion = { components: { image: { hover: { effect: HOVER_SCALE_UP }, follow: { effect: FOLLOW_FADE } }, icon: { play: { effect: PLAY_PULSE, trigger: "hover" } } } };
  const unhosted = elementMotion({ kind: "image", site });
  assert.deepEqual(unhosted?.attributes, { "data-ra-follow": FOLLOW_FADE }, "no host: no hover, an unhosted lazy image still follows");
  const hosted = elementMotion({ kind: "image", site, hosted: true });
  assert.equal(hosted?.attributes["data-ra-hover"], HOVER_SCALE_UP);
  assert.equal(hosted?.attributes["data-ra-trigger"], "host", "the host's hover triggers it");
  assert.equal(elementMotion({ kind: "image", site, hosted: true, lazy: false })?.attributes["data-ra-follow"], undefined, "an image loaded at once never fades");
  assert.deepEqual(elementMotion({ kind: "image", site, hosted: true, hostMoves: true })?.attributes, { "data-ra-follow": FOLLOW_FADE }, "the host already moves the picture");
  assert.equal(elementMotion({ kind: "icon", site }), null, "an icon with no host gets nothing");
  const icon = elementMotion({ kind: "icon", site, hosted: true });
  assert.deepEqual(icon?.attributes, { "data-ra-play": PLAY_PULSE, "data-ra-play-on": "hover", "data-ra-trigger": "host" });
  assert.equal(elementMotion({ kind: "icon", site, hosted: true, hostMoves: true }), null);
  // an own group on an image is the image's own: it is not host-triggered, hosted or not
  const own = elementMotion({ kind: "image", site, own: { hover: { effect: HOVER_SCALE_UP } } });
  assert.equal(own?.attributes["data-ra-trigger"], undefined);
  const ownHosted = elementMotion({ kind: "image", site, own: { hover: { effect: HOVER_SCALE_UP } }, hosted: true });
  assert.equal(ownHosted?.attributes["data-ra-trigger"], undefined, "a hosted image's own hover is not host-triggered");
  // the site's hover play and the element's own hover (or the reverse) would need two triggers: the site's group is dropped and warned
  const mixed = withComponentDefaults({ kind: "icon", site, own: { hover: { effect: HOVER_SCALE_UP } }, hosted: true });
  assert.equal(mixed?.animation.play, undefined);
  assert.deepEqual(mixed?.problems.map((problem) => [problem.id, problem.group]), [["site_group_dropped", "play"]]);
  assert.equal(mixed?.animation.hover?.effect, HOVER_SCALE_UP);
  const reverse = withComponentDefaults({ kind: "image", site: { components: { image: { hover: { effect: HOVER_SCALE_UP } } } }, own: { play: { effect: PLAY_PULSE, trigger: "hover" } }, hosted: true });
  assert.equal(reverse?.animation.hover, undefined);
  assert.equal(reverse?.animation.play?.effect, PLAY_PULSE);
  assert.equal(elementMotion({ kind: "image", site: { components: { image: { hover: { effect: HOVER_SCALE_UP } } } }, own: { play: { effect: PLAY_PULSE, trigger: "click" } }, hosted: true })?.attributes["data-ra-trigger"], "host", "a click play does not clash with a host-triggered hover");
  // the host is marked only when a site image or icon kind moves under hover
  assert.deepEqual(hostAttributes(site), { "data-ra-host": "" });
  assert.deepEqual(hostAttributes({ components: { image: { follow: { effect: FOLLOW_FADE } } } }), {}, "follow needs no host");
  assert.deepEqual(hostAttributes({ components: { button: { hover: { effect: HOVER_LIFT } } } }), {});
  assert.deepEqual(hostAttributes({ components: { icon: { play: { effect: PLAY_PULSE, trigger: "click" } } } }), {}, "a click play is not host-triggered");
});

test("a section's own entrance is written on its wrapper with its scope, devices and reduced-motion choice (6.1)", () => {
  assert.equal(sectionWrapperMotion({}), null);
  assert.equal(sectionWrapperMotion({ animation: { stillOn: { phone: true } } }), null, "without an entrance there is nothing for the wrapper to do");
  assert.equal(sectionWrapperMotion({ animation: { enter: { effect: "none" } } }), null);
  const wrapper = sectionWrapperMotion({ animation: { enter: { effect: ENTER_SLIDE, items: true, stagger: 90 }, stillOn: { phone: true }, reducedMotion: "fade" } });
  assert.deepEqual(wrapper?.attributes, { "data-ra-enter": ENTER_SLIDE, "data-ra-items": "", "data-ra-still": "phone", "data-ra-rm": "fade", "data-ra-scope": "section" });
  assert.deepEqual(wrapper?.style, { "--ra-stagger": "90ms" });
});

test("usedAnimationEffects lists the effects of pages, freeform elements, part trees, blocks and the site's kinds; nothing for a document that sets none", () => {
  const empty = usedAnimationEffects({ pages: [{ sections: [{ type: "prose", props: {} }] }], blocks: {}, theme: {} });
  assert.deepEqual([empty.enter.size, empty.hover.size, empty.play.size, empty.follow.size], [0, 0, 0, 0]);
  const used = usedAnimationEffects({
    pages: [
      {
        sections: [
          { type: "prose", props: {}, animation: { enter: { effect: ENTER_SLIDE } } },
          { type: "freeform", props: { elements: [{ id: "a", layout: { animation: { hover: { effect: HOVER_LIFT } } } }, { id: "b", layout: {} }] } },
          { type: "parts", props: { partsVersion: 1, root: { id: "r", kind: "box", children: [{ id: "t", kind: "text", props: { text: "x" }, style: { animation: { play: { effect: PLAY_PULSE, trigger: "click" } } } }] } } },
          { $ref: "x", mode: "synced", props: null },
        ],
      },
    ],
    blocks: { x: { type: "prose", props: {}, animation: { enter: { effect: ENTER_FADE } } } },
    theme: { motion: { components: { image: { follow: { effect: FOLLOW_PARALLAX }, hover: { effect: "none" } } } } },
  });
  assert.deepEqual([...used.enter].sort(), [ENTER_FADE, ENTER_SLIDE].sort());
  assert.deepEqual([...used.hover], [HOVER_LIFT], "none is not an effect");
  assert.deepEqual([...used.play], [PLAY_PULSE]);
  assert.deepEqual([...used.follow], [FOLLOW_PARALLAX]);
});

test("animationProblems: the warnings that need the owner (items, stagger, the load entrance, a flash, a long play)", () => {
  const ids = (animation: Parameters<typeof animationProblems>[0], owner: Parameters<typeof animationProblems>[1]) => animationProblems(animation, owner).map((problem) => problem.id);
  assert.deepEqual(ids({ enter: { effect: ENTER_FADE, items: true, stagger: 80 } }, "box"), []);
  assert.deepEqual(ids({ enter: { effect: ENTER_FADE, items: true } }, "freeform"), ["items_owner"]);
  assert.deepEqual(ids({ enter: { effect: ENTER_FADE, stagger: 80 } }, "section"), ["stagger_without_items"]);
  assert.deepEqual(ids({ enter: { effect: ENTER_FADE, items: true, trigger: "load" } }, "box"), ["items_load_no_stagger"], "L8: a load entrance has no stagger");
  assert.deepEqual(ids({ enter: { effect: ENTER_FADE, items: true, trigger: "load", stagger: 80 } }, "section"), ["items_load_no_stagger"]);
  assert.deepEqual(ids({ enter: { effect: ENTER_FADE, items: true, trigger: "scroll" } }, "list"), [], "a scroll entrance staggers");
  assert.deepEqual(ids({ enter: { effect: ENTER_FADE, items: true, trigger: "load" } }, "freeform"), ["items_owner"], "no second warning for an owner with no children");
  assert.deepEqual(ids({ enter: { effect: ENTER_FADE, trigger: "load", delay: 900, duration: 700 } }, "part"), ["load_too_slow"]);
  assert.deepEqual(ids({ enter: { effect: ENTER_FADE, trigger: "load", delay: 500, duration: 700 } }, "part"), []);
  assert.deepEqual(ids({ enter: { effect: ENTER_FADE, trigger: "scroll", delay: 3000, duration: 3000 } }, "part"), [], "only a load entrance holds the first screen");
  assert.deepEqual(ids({ play: { effect: PLAY_FLASH, trigger: "click", duration: 400 } }, "part"), ["flash_too_fast"]);
  assert.deepEqual(ids({ play: { effect: PLAY_FLASH, trigger: "click" } }, "part"), []);
  assert.deepEqual(ids({ play: { effect: PLAY_BOUNCE, trigger: "load", repeat: 10 } }, "part"), ["play_too_long"], "as stored: the site cuts it, the editor says so");
  assert.deepEqual(ids({ play: { effect: PLAY_BOUNCE, trigger: "click", repeat: 10 } }, "part"), []);
  assert.deepEqual(ids({ enter: { effect: ENTER_FADE }, follow: { effect: FOLLOW_FADE } }, "part"), ["groups_conflict"]);
  for (const owner of ["video-embed", "map", "list-display"] as const) {
    assert.deepEqual(ids({ hover: { effect: HOVER_LIFT } }, owner), ["not_drawn"], owner);
    assert.deepEqual(ids({ hover: { effect: "none" } }, owner), [], `${owner}: nothing stored`);
    assert.deepEqual(animationProblems({ hover: { effect: HOVER_LIFT } }, owner).map((problem) => problem.group), ["hover"], `${owner}: on the stored group`);
  }
  assert.deepEqual(ids({ hover: { effect: HOVER_LIFT } }, "part"), []);
  const fromSite = animationProblems({ enter: { effect: ENTER_FADE }, follow: { effect: FOLLOW_FADE } }, "part", { fromSite: new Set(["follow"]) });
  assert.deepEqual(fromSite.map((problem) => problem.id), ["site_group_dropped"]);
});

test("animationProblems: a zoom of the image on a free image warns free_image_zoom, and only then", () => {
  const zoom = { hover: { effect: HOVER_SCALE_UP, target: "image" } };
  const ids = (animation: Parameters<typeof animationProblems>[0], freeImage?: boolean) => animationProblems(animation, "part", { freeImage }).map((problem) => problem.id);
  assert.deepEqual(ids(zoom, true), ["free_image_zoom"]);
  assert.deepEqual(animationProblems(zoom, "part", { freeImage: true }).map((problem) => problem.group), ["hover"], "on the hover group");
  assert.match(animationProblems(zoom, "part", { freeImage: true })[0].message, /^the image has no frame: /);
  assert.deepEqual(ids(zoom), [], "a framed image clips its own zoom");
  assert.deepEqual(ids(zoom, false), []);
  assert.deepEqual(ids({ hover: { effect: HOVER_SCALE_UP } }, true), ["free_image_zoom"], "an image part is the picture itself and takes no target");
  assert.deepEqual(ids({ hover: { effect: HOVER_SCALE_UP, target: "icon" } }, true), [], "the icon is not the picture");
  assert.deepEqual(ids({ hover: { effect: HOVER_LIFT, target: "image" } }, true), [], "only a scale up spills");
});

test("a light speed writes its direction (the stylesheet flips its lean), as a flip does; other effects write none (L7)", () => {
  const [, , , , , ENTER_FLIP, , ENTER_LIGHT_SPEED] = ENTER_EFFECTS;
  assert.equal(written({ enter: { effect: ENTER_LIGHT_SPEED, direction: "right" } }).attributes["data-ra-enter-dir"], "right");
  assert.equal(written({ enter: { effect: ENTER_FLIP, direction: "left" } }).attributes["data-ra-enter-dir"], "left");
  assert.equal(written({ enter: { effect: ENTER_LIGHT_SPEED } }).attributes["data-ra-enter-dir"], undefined, "the default side needs no attribute");
  assert.equal(written({ enter: { effect: ENTER_SLIDE, direction: "left" } }).attributes["data-ra-enter-dir"], undefined);
});

test("a purely sideways slide says it does not rise: the slide's start falls back to a rise by the level's distance (RS-ANIM-03)", () => {
  for (const direction of ["left", "right"] as const) {
    const style = written({ enter: { effect: ENTER_SLIDE, direction, distance: 40 } }).style;
    assert.equal(style["--ra-enter-y"], "0px", direction);
    assert.ok("--ra-enter-x" in style, direction);
  }
  assert.equal(written({ enter: { effect: ENTER_SLIDE, direction: "left" } }).style["--ra-enter-y"], "0px", "also at the level's own distance");
  assert.deepEqual(written({ enter: { effect: ENTER_SLIDE, direction: "upLeft", distance: 10 } }).style, { "--ra-enter-x": "10px", "--ra-enter-y": "10px" }, "a diagonal names both");
  assert.deepEqual(written({ enter: { effect: ENTER_SLIDE } }).style, {}, "the default rise writes nothing");
  assert.equal(written({ enter: { effect: ENTER_ZOOM_IN, direction: "left", distance: 10 } }).style["--ra-enter-y"], undefined, "only a slide has a default rise to cancel");
});

test("usedAnimationEffects and usesSidewaysEntrance also read the extra sections (a blog post's body, design 6.2)", () => {
  const empty = { pages: [{ sections: [{ type: "prose", props: {} }] }], blocks: {}, theme: {} };
  const post = [{ type: "prose", props: {}, animation: { enter: { effect: ENTER_ZOOM_IN, direction: "left" } } }];
  assert.deepEqual([...usedAnimationEffects(empty, post).enter], [ENTER_ZOOM_IN]);
  assert.equal(usesSidewaysEntrance(empty), false);
  assert.equal(usesSidewaysEntrance(empty, post), true);
  assert.equal(usesSidewaysEntrance({ ...empty, blocks: { x: { type: "prose", props: {}, animation: { enter: { effect: ENTER_SLIDE } } } } }), false, "a rise stays in its column");
});

test("needsAnimationRuntime: a scroll entrance in the page's sections or the shared blocks; never for a load entrance, a hover or nothing", () => {
  const plain = { type: "prose", props: {} };
  assert.equal(needsAnimationRuntime([plain]), false);
  assert.equal(needsAnimationRuntime([]), false);
  assert.equal(needsAnimationRuntime([{ ...plain, animation: { enter: { effect: ENTER_SLIDE } } }]), true, "a section's entrance");
  assert.equal(needsAnimationRuntime([{ ...plain, animation: { enter: { effect: ENTER_SLIDE, trigger: "load" } } }]), false, "a load entrance is plain CSS");
  assert.equal(needsAnimationRuntime([{ ...plain, animation: { enter: { effect: "none" } } }]), false);
  assert.equal(needsAnimationRuntime([{ ...plain, animation: { hover: { effect: HOVER_LIFT } } }]), false, "a hover needs no script");
  const part = { id: "t", kind: "text", props: { text: "x" }, style: { animation: { enter: { effect: ENTER_FADE } } } };
  assert.equal(needsAnimationRuntime([{ type: "parts", props: { partsVersion: 1, root: { id: "r", kind: "box", children: [part] } } }]), true, "a part's");
  assert.equal(needsAnimationRuntime([{ type: "freeform", props: { elements: [{ id: "a", layout: { animation: { enter: { effect: ENTER_FADE } } } }] } }]), true, "a freeform element's");
  // L3: only the saved components the page's own sections place count, through a `use` part and through the components those place.
  const animated = { type: "parts", props: { partsVersion: 1, root: { id: "r", kind: "box", children: [{ id: "t", kind: "text", props: { text: "x" }, style: { animation: { enter: { effect: ENTER_FADE } } } }] } } };
  const placing = (component: string) => ({ type: "parts", props: { partsVersion: 1, root: { id: "r", kind: "box", children: [{ id: "u", kind: "use", props: { component } }] } } });
  const blocks = { card: animated, wrapper: placing("card"), loop: placing("loop"), other: animated };
  assert.equal(needsAnimationRuntime([plain], blocks), false, "an animated block no section of the page places is not this page's");
  assert.equal(needsAnimationRuntime([placing("card")], blocks), true, "a component the page places");
  assert.equal(needsAnimationRuntime([placing("wrapper")], blocks), true, "and one that component places in turn");
  assert.equal(needsAnimationRuntime([placing("loop")], blocks), false, "a component that places itself ends there");
  assert.equal(needsAnimationRuntime([placing("gone")], blocks), false, "a component the site lacks");
});

/* ---- RS-ANIM-04 ------------------------------------------------------------------------------------------------------------------ */

test("needsAnimationPlays: a scroll or click play (an element's own, or a site kind's), or a load play that waits for its element's scroll entrance, needs the play script, and no play needs the entrance script (design 6.3, 4.3 step 6)", () => {
  const plain = { type: "prose", props: {} };
  const playing = (play: object, extra: object = {}) => [{ ...plain, animation: { play, ...extra } }];
  assert.equal(needsAnimationPlays(playing({ effect: PLAY_PULSE, trigger: "scroll" })), true, "a scroll play starts when scrolled to");
  assert.equal(needsAnimationPlays(playing({ effect: PLAY_PULSE, trigger: "click" })), true, "a click play needs the click listener");
  assert.equal(needsAnimationPlays(playing({ effect: PLAY_PULSE, trigger: "load" })), false, "a load play is plain CSS");
  assert.equal(needsAnimationPlays(playing({ effect: PLAY_PULSE, trigger: "hover", repeat: "infinite" })), false, "a hover play is plain CSS");
  assert.equal(needsAnimationPlays(playing({ effect: "none", trigger: "click" })), false, "an explicit none plays nothing");
  assert.equal(needsAnimationPlays(playing({ effect: PLAY_PULSE, trigger: "load" }, { enter: { effect: ENTER_FADE } })), true, "a load play after a scroll entrance starts when it ends");
  assert.equal(needsAnimationPlays(playing({ effect: PLAY_PULSE, trigger: "load" }, { enter: { effect: ENTER_FADE, trigger: "load" } })), false, "after a load entrance it is plain CSS too");
  const part = { id: "t", kind: "text", props: { text: "x" }, style: { animation: { play: { effect: PLAY_BOUNCE, trigger: "click" } } } };
  assert.equal(needsAnimationPlays([{ type: "parts", props: { partsVersion: 1, root: { id: "r", kind: "box", children: [part] } } }]), true, "a part's own click play");
  const kinds = (play: object) => ({ motion: { components: { button: { play } } } });
  assert.equal(needsAnimationPlays([plain], {}, kinds({ effect: PLAY_PULSE, trigger: "click" })), true, "a site kind's click play: the page may hold an element of it");
  assert.equal(needsAnimationPlays([plain], {}, kinds({ effect: PLAY_PULSE, trigger: "hover" })), false, "a kind's hover play needs no script");
  assert.equal(needsAnimationPlays([plain], {}, {}), false);
  assert.equal(needsAnimationPlays([plain], {}, { motion: { components: { button: { hover: { effect: HOVER_LIFT } } } } }), false, "a kind's hover needs none");
  assert.equal(needsAnimationPlays([plain]), false);
  for (const trigger of ["scroll", "click", "load", "hover"]) assert.equal(needsAnimationRuntime(playing({ effect: PLAY_PULSE, trigger })), false, `a ${trigger} play alone does not need the entrance script`);
  const blocks = { card: { type: "prose", props: {}, animation: { play: { effect: PLAY_PULSE, trigger: "click" } } } };
  const placing = { type: "parts", props: { partsVersion: 1, root: { id: "r", kind: "box", children: [{ id: "u", kind: "use", props: { component: "card" } }] } } };
  assert.equal(needsAnimationPlays([placing], blocks), true, "a saved component the page places");
  assert.equal(needsAnimationPlays([plain], blocks), false, "and not one it does not");
});

test("needsAnimationPlays: a load play inside a section's scroll entrance, or a site kind's load play on a page with one, needs the play script (RS-ANIM-04 review 1, finding 6)", () => {
  const loadPlay = { play: { effect: PLAY_PULSE, trigger: "load" } };
  const element = { layout: { animation: loadPlay } };
  const section = (animation: object | undefined) => ({ type: "freeform", props: { elements: [element] }, ...(animation ? { animation } : {}) });
  assert.equal(needsAnimationPlays([section({ enter: { effect: ENTER_FADE } })]), true, "the element takes its state from the section's scroll entrance: its play starts when that ends");
  assert.equal(needsAnimationPlays([section({ enter: { effect: ENTER_FADE, trigger: "load" } })]), false, "a load entrance is plain CSS");
  assert.equal(needsAnimationPlays([section(undefined)]), false, "no entrance above it");
  const kinds = { motion: { components: { button: loadPlay } } };
  const entering = { type: "prose", props: {}, animation: { enter: { effect: ENTER_FADE } } };
  assert.equal(needsAnimationPlays([entering], {}, kinds), true, "a kind's load play on a button inside a section with a scroll entrance");
  assert.equal(needsAnimationPlays([{ type: "prose", props: {} }], {}, kinds), false, "and with no scroll entrance on the page, it is plain CSS");
});

test("usedFeatures: the devices of a stillOn and a reduced-motion fade, from any element, section or site kind (RS-ANIM-04 review 1, finding 4)", () => {
  const document = (animation: object, theme: object = {}) => ({ pages: [{ sections: [{ type: "prose", props: {}, animation }] }], blocks: {}, theme });
  assert.equal(usedFeatures(document({ enter: { effect: ENTER_FADE } })).size, 0);
  const used = usedFeatures(document({ enter: { effect: ENTER_FADE }, stillOn: { phone: true, tablet: false }, reducedMotion: "fade" }));
  assert.deepEqual([...used].sort(), [feature.reducedFade, feature.still("phone")].sort());
  const kind = usedFeatures(document({}, { motion: { components: { button: { hover: { effect: HOVER_LIFT }, stillOn: { desktop: true } } } } }));
  assert.ok(kind.has(feature.still("desktop")) && !kind.has(feature.reducedFade));
});

test("usedFeatures: the variants, targets and play triggers a document uses, and whether a site's image or icon kind has a hover or hover play; usesHoverNone: an own or a kind's hover none", () => {
  const document = (animations: object[], theme: object = {}) => ({ pages: [{ sections: [{ type: "freeform", props: { elements: animations.map((animation) => ({ layout: { animation } })) } }] }], blocks: {}, theme });
  assert.equal(usedFeatures(document([])).size, 0, "nothing set: nothing used");
  const used = usedFeatures(
    document([
      { hover: { effect: HOVER_FILL, variant: "sweepRight" } },
      { hover: { effect: HOVER_SCALE_UP, target: "icon" } },
      { play: { effect: PLAY_BOUNCE, trigger: "click", variant: "x", target: "image" } },
      { play: { effect: "none", trigger: "scroll", target: "icon" } },
    ]),
  );
  assert.deepEqual([...used].sort(), [feature.variant(HOVER_FILL, "sweepRight"), feature.target("hover", "icon"), feature.variant(PLAY_BOUNCE, "x"), feature.target("play", "image"), feature.trigger("click")].sort(), "a none uses nothing");
  const hosted = (kind: object) => usedFeatures(document([], { motion: { components: kind } }));
  assert.ok(hosted({ image: { hover: { effect: HOVER_SCALE_UP } } }).has(feature.host), "an image kind with a hover has a host");
  assert.ok(hosted({ icon: { play: { effect: PLAY_PULSE, trigger: "hover" } } }).has(feature.host), "an icon kind with a hover play too");
  assert.ok(!hosted({ icon: { play: { effect: PLAY_PULSE, trigger: "click" } } }).has(feature.host), "a click play needs no host");
  assert.ok(!hosted({ button: { hover: { effect: HOVER_LIFT } }, image: { hover: { effect: "none" } } }).has(feature.host), "a button is its own host; an image kind with none moves nothing");
  assert.equal(usesHoverNone(document([{ hover: { effect: "none" } }])), true, "an own none leaves the level lift");
  assert.equal(usesHoverNone(document([], { motion: { components: { button: { hover: { effect: "none" } } } } })), true, "and so does a kind's");
  assert.equal(usesHoverNone(document([{ hover: { effect: HOVER_LIFT } }])), false);
  assert.equal(usesHoverNone(document([])), false);
});

test("FR-006: a layer effect from the site's image or icon kind is dropped (they draw no ::before); a lift whose icon moves has no shadow layer; a fill grown from the middle is refused where the element must not clip", () => {
  const image: SiteMotion = { components: { image: { hover: { effect: HOVER_GLOW } } } };
  assert.equal(withComponentDefaults({ kind: "image", site: image, hosted: true }), null, "a glow on a picture draws nothing, so the group is dropped");
  assert.equal(withComponentDefaults({ kind: "image", site: { components: { image: { hover: { effect: HOVER_SCALE_UP } } } }, hosted: true })?.animation.hover?.effect, HOVER_SCALE_UP, "a move is kept");
  assert.equal(withComponentDefaults({ kind: "icon", site: { components: { icon: { hover: { effect: HOVER_LIFT } } } }, hosted: true })?.animation.hover?.effect, HOVER_LIFT, "a lift is kept too: it moves the icon, only its shadow has no layer to draw on");
  assert.deepEqual(hoverLayer({ effect: HOVER_LIFT, target: "icon" }), { layer: false, outside: false }, "the icon moves: the element has no shadow");
  assert.deepEqual(hoverLayer({ effect: HOVER_SCALE_UP, shadow: true, target: "image" }), { layer: false, outside: false });
  assert.equal(layerRefusal(WORD_OVERFLOW_CLIP, { effect: HOVER_LIFT, target: "icon" }), null, "so a clipping frame does not refuse it");
  assert.ok(layerRefusal(WORD_OVERFLOW_CLIP, { effect: HOVER_LIFT }), "but a shadow on a clipping element is refused");
  // RS-ANIM-04 review 1, finding 5: only `round` ends larger than its element and must clip; the fills from the middle stay inside (scale up to 1, with the element's radius).
  const mustNotClip = ["overflow", "visible"].join("-");
  for (const variant of ["center", "centerX", "centerY", "sweepRight"]) assert.equal(layerRefusal(mustNotClip, { effect: HOVER_FILL, variant }, true), null, `${variant} never leaves the box: no clip, so nothing to refuse beside a button`);
  assert.ok(layerRefusal(undefined, { effect: HOVER_FILL, variant: "round" }, true), "a round fill clips, which would cut off the focus ring of a button or link inside");
  assert.equal(layerRefusal(undefined, { effect: HOVER_FILL, variant: "round" }, false), null, "with nothing pressable inside it is fine");
  assert.equal(layerRefusal(mustNotClip, { effect: HOVER_FILL, variant: "round" }), null, "the class name is no longer a reason (no class-name heuristic)");
  assert.equal(layerRefusal("m-button relative", { effect: HOVER_FILL, variant: "centerX" }), null);
});

test("a round fill is refused on an element with a button or link inside, whether the site's kind or the element's own set it; other hovers stay (RS-ANIM-04 review 1, finding 5)", () => {
  const round = { effect: HOVER_FILL, variant: "round" } as const;
  const site: SiteMotion = { components: { card: { hover: round } } };
  const fromKind = withComponentDefaults({ kind: "card", site, className: "m-card", pressableChild: true });
  assert.equal(fromKind, null, "the site's round fill is dropped from a card that holds a button");
  assert.equal(withComponentDefaults({ kind: "card", site, className: "m-card", pressableChild: false })?.animation.hover?.variant, "round", "and kept from one that holds none");
  const own = withComponentDefaults({ own: { hover: round }, site: NOTHING, pressableChild: true });
  assert.equal(own, null, "the element's own round fill is refused too");
  const ownWithOther = withComponentDefaults({ own: { hover: round, play: { effect: PLAY_PULSE, trigger: "click" } }, site: NOTHING, pressableChild: true });
  assert.equal(ownWithOther?.animation.hover, undefined);
  assert.deepEqual(ownWithOther?.problems.map((problem) => [problem.id, problem.group]), [["layer_refused", "hover"]], "and the editor can say why");
  assert.equal(withComponentDefaults({ own: { hover: { effect: HOVER_FILL, variant: "sweepRight" } }, site: NOTHING, pressableChild: true })?.animation.hover?.variant, "sweepRight", "a sweep stays inside");
  assert.equal(withComponentDefaults({ own: { hover: { effect: HOVER_LIFT } }, site: NOTHING, pressableChild: true })?.animation.hover?.effect, HOVER_LIFT);
});

test("FR-003 and FR-007: a flash under 500 ms a cycle warns (the site clamps it); a flash shares no element with a scroll fade; a sideways lift writes its zero rise", () => {
  assert.deepEqual(animationProblems({ play: { effect: PLAY_FLASH, trigger: "click", duration: 300 } }, "part").map((problem) => problem.id), ["flash_too_fast"]);
  assert.deepEqual(animationProblems({ play: { effect: PLAY_FLASH, trigger: "load" } }, "part"), [], "the default cycle is 1000 ms");
  assert.deepEqual(animationProblems({ play: { effect: PLAY_FLASH, trigger: "load" }, follow: { effect: FOLLOW_FADE } }, "part").map((problem) => problem.id), ["groups_conflict"]);
  const site: SiteMotion = { components: { image: { follow: { effect: FOLLOW_FADE } } } };
  const own = withComponentDefaults({ own: { play: { effect: PLAY_FLASH, trigger: "click" } }, kind: "image", site, hosted: true });
  assert.equal(own?.animation.follow, undefined, "the site's follow gives way to the element's own flash");
  assert.deepEqual(own?.problems.map((problem) => problem.id), ["site_group_dropped"]);
  assert.deepEqual(written({ hover: { effect: HOVER_LIFT, direction: "left", distance: 6 } }).style, { "--ra-hover-x": "-6px", "--ra-hover-y": "0px" });
});
