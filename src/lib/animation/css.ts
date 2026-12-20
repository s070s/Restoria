/**
 * The generated stylesheet of the animation setting (design 6.2), appended to the theme `<style>` by
 * `readers.getThemeStyleSheet()` after the look. Keyframes and rules are written only for the effects a site uses
 * (`usedAnimationEffects`), the same pattern as `toneStyleSheet(..., usedPresetTones(content))`; a site that uses none gets `""`.
 *
 * RS-ANIM-03 writes the entrance (`enter`) and the scroll-linked (`follow`) groups, with everything that guards them: the
 * level `off` block, reduced motion, the devices of `stillOn`, print, the images' level photo fade and the level lift of a
 * `.m-button` / `.m-card` that scrolls with a parallax. RS-ANIM-04 adds hover (`css-hover.ts`) and play (`css-play.ts`), and the
 * same level-lift reset for a hover, into the same sheet; the guards cover them too.
 *
 * The HTML contract is design 6.1: the server writes `data-ra-enter`, `data-ra-scope`, `data-ra-items`, `data-ra-follow`,
 * `data-ra-still`, `data-ra-rm` and the `--ra-*` values; only the page's script writes `data-ra-state`
 * (`animation-runtime.tsx`). Every selector starts with `:root:root` so it outranks `globals.css` whatever the order; the
 * off and print blocks are the exception (they rely on `!important`).
 *
 * This folder is excluded from Tailwind's scan (`@source not` in `globals.css`): the effect ids and CSS words here never
 * become utility rules of a site, and tests outside it import these lists instead of spelling them.
 */
import { DEVICE_QUERIES, HOOK_ROOT, IMAGE_ROOT, ROOT, stillOf, stillTargets } from "./css-selectors";
import { DURATION, EASING, DELAY, ENTER_FROM, ENTER_LOAD, FADE_FRAMES, FOLLOW_ITEM, FOLLOW_KEYFRAMES, LOAD_DELAY, LOAD_TARGETS, enterEffectRules, enterPlayRules, enterTargets, followRules, state } from "./css-enter";
import { hoverRules, isHoverEffect, levelLiftReset } from "./css-hover";
import { isPlayEffect, playRules } from "./css-play";
import { usedAnimationEffects, usedFeatures, usesHoverNone, usesSidewaysEntrance, type UsedContent } from "./resolve";
import { DEVICES, feature } from "./vocabulary";

export { ENTER_FROM } from "./css-enter";

/**
 * An image with an entrance or a play that does not follow the scroll never gets the level's photo fade (`globals.css`
 * `img[loading="lazy"]`, a view timeline): at rest `animation: none`, and in its states the rules above outrank it (a test pins the numbers).
 */
// The exclusions sit in `:where()`, which counts for nothing: the rule stays at (0,4,1), below every state and load rule an image can carry, and above the level's fade (0,3,1).
const IMAGE_FADE_CANCEL = `${IMAGE_ROOT} img:is([data-ra-enter],[data-ra-play]):not(:where([data-ra-follow],[data-ra-enter-on]:not([data-ra-enter] *))){animation:none;animation-timeline:auto}`;

/** Everything an entrance, a follow or a play might leave moving, switched off. A pending block also loses its hidden position. */
const STOP = "opacity:1!important;animation:none!important;transition:none!important;translate:none!important;scale:none!important;rotate:none!important";
/** The same for an element that only hovers or plays: its opacity is its entrance's business (a block waiting for its fade stays hidden). */
const STOP_MOVING = "animation:none!important;transition:none!important;translate:none!important;scale:none!important;rotate:none!important";

/**
 * What a hover or a play leaves moving that the element's own `STOP` does not reach (design 6.2, Devices, Off, Reduced motion): the
 * icon and the picture inside it (`target`), a skew (`transform`), and the `::before` layers, which change instantly instead of
 * fading or growing (light, not motion). `scope` narrows the element (a device's `stillOn`), `prefix` is what the rule starts with,
 * `notOff` leaves what sits in an off scope to its own block.
 */
function insideStops(scope: string, prefix: string, notOff: string): string[] {
  const inside = (kind: "icon" | "image", child: string) => `${prefix} :is(${scope}[data-ra-hover-target="${kind}"],${scope}[data-ra-play-target="${kind}"]) ${child}${notOff}{${STOP};transform:none!important}`;
  return [
    inside("icon", "svg"),
    inside("image", "img"),
    `${prefix} ${scope}[data-ra-hover="skewTo"]${notOff}{transform:none!important}`,
    `${prefix} ${scope}[data-ra-hover]${notOff}::before{transition:none!important}`,
  ];
}

/** The block of one device (`stillOn`): the element itself, a section wrapper's children and the items below an `items` carrier. */
function deviceRules(device: (typeof DEVICES)[number], hoverOrPlay: boolean): string[] {
  const still = stillOf(device);
  const targets = stillTargets(device);
  const rules = [`${ROOT} ${targets}{${STOP}}`, `${ROOT} ${targets}${state("pending")}{transform:none!important}`];
  if (hoverOrPlay) rules.push(...insideStops(still, ROOT, ""));
  return rules;
}

/**
 * Reduced motion (screen only, so on paper the print block always wins): nothing is hidden and nothing runs, except an
 * element whose `reducedMotion` is `fade`, which keeps an opacity-only entrance. A scope that is off wins over both.
 */
function reducedMotionRules(hoverOrPlay: boolean, fadeUsed: boolean): string[] {
  const fadeList = '[data-ra-rm="fade"],[data-ra-scope="section"][data-ra-rm="fade"] > *,[data-ra-items][data-ra-rm="fade"] [data-ra-state]';
  const loadFadeList = '[data-ra-enter][data-ra-enter-on="load"][data-ra-rm="fade"]:not([data-ra-scope]):not([data-ra-enter] *),[data-ra-scope="section"][data-ra-enter-on="load"][data-ra-rm="fade"] > *';
  const stopped = ':is([data-ra-state],[data-ra-enter]:not([data-ra-scope]),[data-ra-scope="section"][data-ra-enter] > *)';
  const notOff = ':not([data-motion="off"] *)';
  const fade = `ra-enter-fade ${DURATION} ${EASING}`;
  const unlessFade = fadeUsed ? `:not(${fadeList})` : "";
  return [
    "@media screen and (prefers-reduced-motion:reduce){",
    `${ROOT} ${stopped}${unlessFade}${notOff}{${STOP}}`,
    `${ROOT} ${stopped}${unlessFade}${state("pending")}${notOff}{transform:none!important}`,
    // A scroll-linked effect is motion too: off whatever else the element does (an entrance that fades has its own rule below, which outranks this).
    `${ROOT} [data-ra-follow]${notOff}{animation:none!important;animation-timeline:auto!important}`,
    ...(fadeUsed
      ? [
          `${ROOT} :is(${fadeList})${state("pending")}${notOff}{opacity:0!important;transform:none!important}`,
          `${ROOT} :is(${fadeList})${state("in")}${notOff}{animation:${fade} ${DELAY} backwards!important;transform:none!important}`,
          `${ROOT} :is(${fadeList})${state("out")}${notOff}{animation:${fade} 0ms reverse forwards!important;transform:none!important}`,
          // A load entrance that chose the fade: the same fade, at its own delay, instead of its movement.
          `${ROOT} :is(${loadFadeList})${notOff}{animation:${fade} ${LOAD_DELAY} backwards!important;transform:none!important}`,
        ]
      : []),
    // Every hover and every play is motion, whatever the element's `reducedMotion` (a `flash` never plays); the `fade` choice keeps its entrance only (its rules above outrank these).
    ...(hoverOrPlay ? [`${ROOT} :is([data-ra-hover],[data-ra-play])${notOff}{${STOP_MOVING}}`, ...insideStops("", ROOT, notOff)] : []),
    "}",
  ];
}

/** «Χωρίς κίνηση» (the level `off` on `<html>`): nothing inside moves, wherever the carrier or its section sits. Without the prefix: `<html>` itself carries the mark. */
const OFF_BLOCK =
  `[data-motion="off"] :is([data-ra-enter],[data-ra-hover],[data-ra-play],[data-ra-follow],[data-ra-scope] > *,[data-ra-state]){${STOP}}` +
  `[data-motion="off"] ${state("pending")}{transform:none!important}`;

/** On paper nothing waits for a scroll and nothing is mid-animation. */
const PRINT_BLOCK =
  `@media print{[data-ra-state]{opacity:1!important;transform:none!important;animation:none!important}` +
  `:is([data-ra-enter]:not([data-ra-scope]),[data-ra-scope] > *,[data-ra-follow]){animation:none!important}}`;

/** A block waiting to the side must not widen a phone page; `clip` (not `hidden`) keeps `position: sticky` working. */
const SIDEWAYS_CLIP = `${ROOT} main{overflow-x:clip}`;

/** The off scope's share for a hover or a play: what sits inside a target, a skew and the layers (the element itself is in `OFF_BLOCK`). */
const OFF_INSIDE = insideStops("", '[data-motion="off"]', "").join("");

/** Paper shows no play mid-way, on the element or the icon or picture inside it. */
const PRINT_PLAYS = "@media print{[data-ra-play],[data-ra-play] :is(svg,img){animation:none!important}}";

/** The theme stylesheet's animation part: `""` while the site uses no entrance, hover, play or follow effect (an own hover `none` counts: it leaves the level lift). */
export function animationStyleSheet(content: UsedContent, extraSections: readonly unknown[] = [], focus = false): string {
  const used = usedAnimationEffects(content, extraSections);
  const enter = [...used.enter].filter((effect) => Object.hasOwn(ENTER_FROM, effect));
  const follow = [...used.follow].filter((effect) => Object.hasOwn(FOLLOW_KEYFRAMES, effect));
  const hover = [...used.hover].filter(isHoverEffect);
  const play = [...used.play].filter(isPlayEffect);
  const hoverNone = usesHoverNone(content, extraSections);
  if (enter.length === 0 && follow.length === 0 && hover.length === 0 && play.length === 0 && !hoverNone) return "";
  const rules: string[] = [];
  const features = usedFeatures(content, extraSections);
  if (enter.length > 0) {
    // `reducedMotion: "fade"` runs this one for any entrance; the `fade` effect has it among its own.
    if (!enter.includes("fade") && features.has(feature.reducedFade)) rules.push(`@keyframes ra-enter-fade{${FADE_FRAMES}}`);
    for (const effect of enter) rules.push(...enterEffectRules(effect));
    rules.push(...enterPlayRules(focus));
    if (usesSidewaysEntrance(content, extraSections)) rules.push(SIDEWAYS_CLIP);
  }
  if (follow.length > 0) rules.push(...followRules(follow, enter.length > 0, focus));
  const parallax = follow.includes("parallax");
  if (hover.length > 0 || hoverNone || parallax) rules.push(...levelLiftReset(hover.length > 0 || hoverNone, parallax));
  rules.push(...hoverRules(hover, features));
  rules.push(...playRules(play, { enter: enter.length > 0 ? { load: ENTER_LOAD, duration: DURATION, targets: LOAD_TARGETS } : null, follow: follow.length > 0 ? FOLLOW_ITEM : null, focus }, features));
  if (enter.length > 0 || follow.length > 0 || play.length > 0) rules.push(IMAGE_FADE_CANCEL);
  const hoverOrPlay = hover.length > 0 || play.length > 0;
  // A device's block only where some `stillOn` names the device, the fade rules of reduced motion only where some element chose `fade` (design rule 26).
  for (const device of DEVICES) if (features.has(feature.still(device))) rules.push(`@media ${DEVICE_QUERIES[device]}{${deviceRules(device, hoverOrPlay).join("")}}`);
  rules.push(...reducedMotionRules(hoverOrPlay, features.has(feature.reducedFade)), OFF_BLOCK, PRINT_BLOCK);
  if (hoverOrPlay) rules.push(OFF_INSIDE);
  if (play.length > 0) rules.push(PRINT_PLAYS);
  return rules.join("");
}
