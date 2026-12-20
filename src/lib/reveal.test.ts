import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ENTRANCE_ON_ATTRIBUTE,
  ENTRANCE_SELECTOR,
  entryDelay,
  ITEM_ATTRIBUTE,
  ITEMS_ATTRIBUTE,
  MOTION_OFF_SELECTOR,
  Reveal,
  REVEAL_IN_CLASS,
  REVEAL_PENDING_CLASS,
  revealsOnScroll,
  startsBelowFold,
  unwatchInView,
  watchInView,
} from "@/components/shared/reveal";
import { writeAnimation } from "@/lib/animation/resolve";
import {
  ANIMATION_EVENT,
  DEFAULT_STAGGER_MS,
  departure,
  entranceLine,
  hasReachedLine,
  isFullyOutside,
  isPageEnd,
  isStillNow,
  LINE_MARGIN_PX,
  reachedLine,
  STAGGER_CAP_MS,
  staggerWait,
  STILL_QUERIES,
} from "@/lib/animation/runtime-rules";
import { ENGINE_DEFAULTS, ENTER_EFFECTS } from "@/lib/animation/vocabulary";
import { MOTION_ATTRIBUTE, MOTION_VALUES } from "@/lib/motion";

/**
 * Plan 36 WP4 (audit I9): `Reveal` used to server-render `opacity:0`, so a page whose first blocks were wrapped in it
 * (the About page) stayed blank until the scripts ran. The server HTML is now the plain, visible block; only a block that
 * starts below the fold is hidden, after hydration, and faded in on scroll.
 */

// `children` goes in as createElement's third argument (react/no-children-prop), through a type that allows it.
const RevealWithChild = Reveal as unknown as (props: Omit<ComponentProps<typeof Reveal>, "children"> & { children?: ReactNode }) => ReactElement;

test("Reveal: the server HTML is the plain block, visible, with no inline style", () => {
  const out = renderToStaticMarkup(createElement(RevealWithChild, { className: "mt-12", delay: 0.3 }, createElement("p", null, "Κείμενο")));
  assert.equal(out, '<div class="mt-12"><p>Κείμενο</p></div>');
  assert.equal(renderToStaticMarkup(createElement(RevealWithChild, null, "x")), "<div>x</div>");
});

test("startsBelowFold: only a block whose top edge is at or past the bottom of the screen", () => {
  assert.equal(startsBelowFold(0, 800), false);
  assert.equal(startsBelowFold(799, 800), false, "a block peeking in at the bottom is on screen: it never moves");
  assert.equal(startsBelowFold(800, 800), true);
  assert.equal(startsBelowFold(2400, 800), true);
  assert.equal(startsBelowFold(-300, 800), false, "a block above the screen (a restored scroll position) stays as it is");
});

test("Reveal: hides only after hydration, never under reduced motion, and never leaves a block hidden", () => {
  const source = readFileSync("src/components/shared/reveal.tsx", "utf8");
  assert.ok(/useEffect\(/.test(source), "the hiding runs in an effect, i.e. only in the browser after hydration");
  assert.ok(/window\.matchMedia\(REDUCED_MOTION_QUERY\)\.matches;\n\s+if \(!revealsOnScroll\(reduced, /.test(source.replace(/\r\n/g, "\n")), "reduced motion: no animation at all");
  assert.ok(/element\.closest\(MOTION_OFF_SELECTOR\) !== null/.test(source), "a block inside «no motion» is left alone");
  assert.ok(/element\.classList\.remove\(REVEAL_PENDING_CLASS\)/.test(source), "the cleanup shows a block it hid");
  assert.ok(!/initial=/.test(source), "no `initial` prop: nothing for the server to render invisible");
});

test("Reveal (plan 36 PERF §5.2): no animation library, one shared observer, the animation is CSS that reduced motion switches off", () => {
  const source = readFileSync("src/components/shared/reveal.tsx", "utf8");
  assert.ok(!/from "motion/.test(source), "no `motion` import: it cost every public page ~38 KB compressed");
  assert.equal(source.match(/new IntersectionObserver\(/g)?.length, 1, "one observer for every Reveal on the page");
  const css = readFileSync("src/app/globals.css", "utf8").replace(/\r\n/g, "\n");
  assert.ok(css.includes(`.${REVEAL_PENDING_CLASS} {\n  opacity: 0;`), "the pending class hides the block");
  assert.ok(css.includes(`.${REVEAL_IN_CLASS} {\n  animation: reveal-rise `), "the in class plays the rise");
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.ok(reduced.includes(`.${REVEAL_PENDING_CLASS} {\n    opacity: 1;`) && reduced.includes("animation: none;"), "reduced motion: visible, no animation");
});

test("no public component imports `motion`", () => {
  const files = readdirSync("src/components", { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".tsx"));
  const users = files
    .filter((file) => readFileSync(`src/components/${file}`, "utf8").includes('from "motion/'))
    .map((file) => file.replaceAll("\\", "/"));
  assert.deepEqual(users, []);
});

test("print (ENGINE2-04): a block hidden for the scroll animation is shown and still when the page is printed", () => {
  const css = readFileSync("src/app/globals.css", "utf8").replace(/\r\n/g, "\n");
  const start = css.indexOf("@media print");
  assert.ok(start >= 0, "globals.css has a print rule");
  const printRule = css.slice(start, css.indexOf("\n}\n", css.indexOf(".reveal-in", start)) + 3);
  assert.match(printRule, /\.reveal-pending \{\s*opacity: 1;\s*transform: none;/, "a block not yet scrolled to prints visible");
  assert.match(printRule, /\.reveal-in \{\s*animation: none;/, "a block mid-animation prints in its final place");
});

test("revealsOnScroll: nothing for reduced motion, nothing inside «no motion» (the level off or one section), only blocks below the fold otherwise", () => {
  assert.equal(revealsOnScroll(false, false, 900, 800), true);
  assert.equal(revealsOnScroll(true, false, 900, 800), false, "the visitor asked for less motion");
  assert.equal(revealsOnScroll(false, true, 900, 800), false, "the level is off, or this section opted out");
  assert.equal(revealsOnScroll(true, true, 900, 800), false);
  assert.equal(revealsOnScroll(false, false, 100, 800), false, "a block on screen never moves");
});

test("the «no motion» selector is the attribute and value motion.ts writes: on <html> for the level, on a section's wrapper for one section", () => {
  assert.equal(MOTION_OFF_SELECTOR, `[${MOTION_ATTRIBUTE}="off"]`);
  for (const [name, value] of Object.entries(MOTION_VALUES.off)) assert.equal(parseFloat(value), 0, `the level off writes ${name} as zero too`);
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.ok(css.includes(`${MOTION_OFF_SELECTOR} .reveal-pending`), "the stylesheet shows a block the script hid, when the level or the section turns off while it waits");
});

test("entryDelay: with a level's stagger the neighbours enter one step apart, at most four; with none the caller's own delay stays", () => {
  assert.equal(entryDelay(0, 60, 0.3), 0);
  assert.equal(entryDelay(1, 60, 0.3), 0.06);
  assert.equal(entryDelay(3, 60, 0.3), 0.18);
  assert.equal(entryDelay(4, 60, 0.3), 0.18, "the fifth enters with the fourth");
  assert.equal(entryDelay(9, 100, 0), 0.3, "lively: 100 ms apart, capped at the fourth");
  assert.equal(entryDelay(2, Number.NaN, 0.16), 0.16, "a site that sets no level: today's delay");
  assert.equal(entryDelay(2, 0, 0.16), 0.16, "a zero step is no stagger");
});

test("Reveal reads the level's stagger once per batch of blocks that scroll in together, from the --motion-stagger variable", () => {
  const source = readFileSync("src/components/shared/reveal.tsx", "utf8");
  assert.equal(source.match(/getComputedStyle\(/g)?.length, 1, "one style read, in the observer's callback");
  assert.ok(source.includes('"--motion-stagger"'));
  assert.ok(/reveal\?\.\(rank\+\+, step\)/.test(source));
});

/*
 * RS-ANIM-03 (design 6.3): the one observer is shared with the entrance script, which owns anchor, visible, replay and the stagger;
 * its decisions are pure functions (`runtime-rules.ts`) and its listeners are pinned from its source.
 */
const RUNTIME = readFileSync("src/components/shared/animation-runtime-core.ts", "utf8").replace(/\r\n/g, "\n");
const REVEAL_SOURCE = readFileSync("src/components/shared/reveal.tsx", "utf8").replace(/\r\n/g, "\n");
const [, , ENTER_SLIDE_EFFECT] = ENTER_EFFECTS;

test("watchInView is the one observer's public door: Reveal and the entrance script both use it, and neither makes an observer of its own (rule 24)", () => {
  assert.equal(typeof watchInView, "function");
  assert.equal(typeof unwatchInView, "function");
  const observers = (REVEAL_SOURCE.match(/new IntersectionObserver\(/g) ?? []).length + (RUNTIME.match(/new IntersectionObserver\(/g) ?? []).length;
  assert.equal(observers, 1, "one observer in all");
  assert.ok(/import \{[^}]*watchInView[^}]*\} from "@\/components\/shared\/reveal"/.test(RUNTIME), "the script registers through watchInView");
  assert.ok(REVEAL_SOURCE.includes("export function watchInView(element: Element, reveal:"), "with the old two-argument form still working: leave is optional");
});

test("rule 24: at most one animation scroll listener, passive, throttled to a frame, present only while a block waits", () => {
  assert.equal((RUNTIME.match(/addEventListener\("scroll"/g) ?? []).length, 1);
  assert.equal((RUNTIME.match(/removeEventListener\("scroll"/g) ?? []).length, 1);
  assert.ok(RUNTIME.includes("{ passive: true }"), "passive");
  assert.ok(RUNTIME.includes("requestAnimationFrame(onScroll)") && RUNTIME.includes("cancelAnimationFrame(scrollFrame)"), "one callback per frame");
  assert.ok(/if \(scrollListening\) return;/.test(RUNTIME), "never a second listener");
  assert.ok(/if \(near\.size === 0\) stopScrolling\(\)/.test(RUNTIME), "gone as soon as nothing waits");
  const shell = readFileSync("src/components/shared/animation-runtime.tsx", "utf8");
  assert.equal((shell.match(/addEventListener\("animationend"/g) ?? []).length + (RUNTIME.match(/addEventListener\("animationend"/g) ?? []).length, 1, "one delegated animationend, not one per block");
});

test("the script never hides what is on screen, what a visitor asked to keep still, a device a block is still on, or anything inside «no motion» (rule 20)", () => {
  assert.ok(RUNTIME.includes("startsBelowFold(target.getBoundingClientRect().top, window.innerHeight)"), "the below-the-fold rule of Reveal");
  assert.ok(RUNTIME.includes("target.closest(MOTION_OFF_SELECTOR) !== null"), "the off rule of Reveal");
  assert.ok(RUNTIME.includes('matches(REDUCED_MOTION_QUERY) && carrier.getAttribute("data-ra-rm") !== "fade"'), "reduced motion: none, unless the block chose the fade");
  assert.ok(RUNTIME.includes('isStillNow(carrier.getAttribute("data-ra-still"), matches)'), "the still rule: a still block is never set pending");
  assert.ok(/staysPlain\(target, carrier\)\) return;\s+const below = startsBelowFold/.test(RUNTIME), "decided before anything is written (the behaviour is driven in animation-runtime.test.ts)");
  assert.ok(RUNTIME.includes("getClientRects().length === 0"), "an element with no box is not armed");
  assert.equal(startsBelowFold(799, 800), false);
});

test("anchor and visible: the line is 80 px above the bottom or the middle; a block plays when its visible share has passed it", () => {
  assert.equal(LINE_MARGIN_PX, 80, "the observer's own margin (reveal.tsx), so today's blocks enter at the same moment");
  assert.ok(REVEAL_SOURCE.includes('const IN_VIEW_MARGIN = "0px 0px -80px 0px"'));
  assert.equal(entranceLine(800, "bottom"), 720);
  assert.equal(entranceLine(800, "center"), 400);
  assert.equal(reachedLine(700, 300, 720, 0), true, "visible 0: the top edge reached the line");
  assert.equal(reachedLine(721, 300, 720, 0), false);
  assert.equal(reachedLine(560, 300, 720, 0.5), true, "half of a 300 px block (150 px) is past the line at 570");
  assert.equal(reachedLine(580, 300, 720, 0.5), false);
  assert.equal(reachedLine(300, 2000, 720, 0.5), true, "a block taller than the way to the line needs only half of that way");
  assert.equal(reachedLine(361, 2000, 720, 0.5), false);
  assert.equal(reachedLine(600, 300, 400, 0), false, "the centre line is higher up");
  assert.equal(reachedLine(400, 300, 400, 1), false, "visible 100: the whole block");
});

test("a block near the end of the page never waits hidden for ever: wholly above its line, or the page cannot scroll further, counts as reached (H1)", () => {
  assert.equal(isPageEnd(1200, 800, 2000), true, "the bottom of the screen is the bottom of the page");
  assert.equal(isPageEnd(1199.4, 800, 2000), true, "within a pixel, fractional scroll positions included");
  assert.equal(isPageEnd(1100, 800, 2000), false);
  // The last block sits 300 px from the page's end: its top never rises above 500 px, so the centre line (400) and a 100 % share are out of reach.
  assert.equal(hasReachedLine(500, 300, 800, entranceLine(800, "center"), 0, false), false, "mid-page it still waits");
  assert.equal(hasReachedLine(500, 300, 800, entranceLine(800, "center"), 0, true), true, "at the end of the page it plays");
  assert.equal(hasReachedLine(500, 300, 800, entranceLine(800, "bottom"), 1, true), true, "also for a high visible share");
  assert.equal(hasReachedLine(-200, 300, 100, 400, 1, false), true, "wholly above the line: nothing is left to wait for");
  assert.equal(hasReachedLine(500, 300, 800, 400, 0, false), false);
});

test("replay: everyTime waits hidden again only once the block is wholly off the screen; mirror plays out when it falls back below the line", () => {
  assert.equal(isFullyOutside(800, 1100, 800), true, "below the screen");
  assert.equal(isFullyOutside(-300, 0, 800), true, "above it");
  assert.equal(isFullyOutside(790, 1090, 800), false, "a sliver of it still shows");
  assert.equal(departure("everyTime", 900, 1200, 800, 720), "pending");
  assert.equal(departure("everyTime", 760, 1060, 800, 720), "wait", "partly visible: it is not hidden while a visitor can see it");
  assert.equal(departure("mirror", 760, 1060, 800, 720), "out", "fell back below the line while on screen: the entrance backwards");
  assert.equal(departure("mirror", 900, 1200, 800, 720), "pending", "already gone: no exit to play");
  assert.equal(departure("mirror", -500, -10, 800, 720), "pending", "left through the top");
  assert.equal(departure("mirror", 700, 1000, 800, 720), "wait", "still above the line: not an exit yet");
  assert.ok(/state === "out"\) \{\s+setState\(target, "pending"\)/.test(RUNTIME), "an exit ends hidden and then turns pending on animationend (rule 35)");
  assert.ok(RUNTIME.includes('if (replayOf(carrier) === "once") unwatchInView(target);'), "once is watched once; the others stay watched to hear when they leave");
});

test("stagger: the n-th item of a batch waits min(n x stagger, 1500 ms), from the section's own gap, else the level's, else 80 ms", () => {
  assert.equal(staggerWait(0, 90), 0);
  assert.equal(staggerWait(3, 90), 270);
  assert.equal(staggerWait(30, 100), 1500, "capped: the 30th item does not wait 3 s");
  assert.equal(STAGGER_CAP_MS, 1500, "the longest a staggered item waits");
  assert.equal(DEFAULT_STAGGER_MS, ENGINE_DEFAULTS.stagger);
  assert.ok(RUNTIME.includes("Number.isNaN(own) ? (step > 0 ? step : DEFAULT_STAGGER_MS) : own"), "own gap (0 included), else the level's, else the engine's");
  assert.ok(RUNTIME.includes("carrier.hasAttribute(ITEMS_ATTRIBUTE)"), "only an items entrance staggers");
});

test("the marks the script, Reveal and the stylesheet share are the ones the server writes (6.1)", () => {
  const written = writeAnimation({ enter: { effect: ENTER_SLIDE_EFFECT, items: true, trigger: "load", replay: "mirror", anchor: "center" } }).attributes;
  assert.ok(ENTRANCE_SELECTOR.slice(1, -1) in written, "data-ra-enter");
  for (const name of [ITEMS_ATTRIBUTE, ENTRANCE_ON_ATTRIBUTE, "data-ra-replay", "data-ra-anchor"]) assert.ok(name in written, name);
  assert.equal(ITEM_ATTRIBUTE, "data-ra-item");
  assert.equal(ANIMATION_EVENT, "restoria:animations");
  assert.ok(RUNTIME.includes('const SCROLL_CARRIERS = "[data-ra-enter]:not([data-ra-enter-on])"'), "a load entrance is plain CSS: the script leaves it alone");
  for (const device of Object.keys(STILL_QUERIES)) assert.ok(isStillNow(device, (query) => query === STILL_QUERIES[device]), device);
  assert.equal(isStillNow(undefined, () => true), false);
  assert.equal(isStillNow("phone tablet", (query) => query === STILL_QUERIES.tablet), true);
  assert.equal(isStillNow("phone", () => false), false);
});

test("a Reveal inside an element or section with its own entrance never hides itself; inside an items one it only marks itself an item (design 4.2 rules 4, 6)", () => {
  const body = REVEAL_SOURCE.slice(REVEAL_SOURCE.indexOf("export function Reveal("));
  const nested = body.indexOf("revealRole(element)");
  assert.ok(nested >= 0, "the nested rule is in the effect (its behaviour is driven in animation-runtime.test.ts)");
  assert.ok(nested < body.indexOf("classList.add(REVEAL_PENDING_CLASS)"), "decided before anything is hidden");
  assert.ok(body.includes('if (role === "item") element.setAttribute(ITEM_ATTRIBUTE, "");') && body.includes('if (role !== "own") return;'), "an item marks itself, anything but its own returns");
  assert.ok(RUNTIME.includes('querySelectorAll<HTMLElement>("[data-ra-item]")'), "and the script plays the blocks that said so");
});
