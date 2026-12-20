import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { CAROUSEL_DOT_CLASS, carouselDotClass, DOTS_IN_ONE_ROW, trackIsScrollable } from "@/components/shared/carousel";
import {
  CAROUSEL_AUTOPLAY_MS,
  autoplayStartsPlaying,
  carouselGeometry,
  nearestPage,
  pageCount,
  pageForKey,
  pageTargets,
  shouldAutoplay,
  stepPage,
  type AutoplayState,
} from "@/lib/carousel";

test("pageCount: ceil(slides / perView), and no slides means no pages", () => {
  assert.equal(pageCount(8, 1), 8);
  assert.equal(pageCount(8, 2), 4);
  assert.equal(pageCount(8, 3), 3);
  assert.equal(pageCount(3, 3), 1);
  assert.equal(pageCount(2, 3), 1);
  assert.equal(pageCount(0, 3), 0);
  assert.equal(pageCount(-1, 3), 0);
  assert.equal(pageCount(8, 0), 8, "a nonsense perView is one slide per page");
  assert.equal(pageCount(8, Number.NaN), 8);
});

test("stepPage: one page forward or back, wrapping only when asked to", () => {
  assert.equal(stepPage(0, 3, 1, false), 1);
  assert.equal(stepPage(1, 3, -1, false), 0);
  // the ends: stop without loop, wrap with loop (autoplay goes from the last page back to the first)
  assert.equal(stepPage(2, 3, 1, false), 2);
  assert.equal(stepPage(0, 3, -1, false), 0);
  assert.equal(stepPage(2, 3, 1, true), 0);
  assert.equal(stepPage(0, 3, -1, true), 2);
  // a single page: nowhere to go either way
  for (const loop of [true, false]) {
    assert.equal(stepPage(0, 1, 1, loop), 0);
    assert.equal(stepPage(0, 1, -1, loop), 0);
  }
  // degenerate input never produces a negative or out-of-range page
  assert.equal(stepPage(0, 0, 1, true), 0);
  assert.equal(stepPage(7, 3, 1, false), 2, "an out-of-range page is clamped first");
  assert.equal(stepPage(-4, 3, -1, true), 2);
  assert.equal(stepPage(Number.NaN, 3, 1, false), 1);
});

test("pageForKey: arrows move one page and stop, Home / End jump, everything else (and modified keys) is left alone", () => {
  assert.equal(pageForKey("ArrowRight", 0, 3), 1);
  assert.equal(pageForKey("ArrowLeft", 2, 3), 1);
  assert.equal(pageForKey("ArrowRight", 2, 3), 2, "no wrap from the keyboard");
  assert.equal(pageForKey("ArrowLeft", 0, 3), 0);
  assert.equal(pageForKey("Home", 2, 3), 0);
  assert.equal(pageForKey("End", 0, 3), 2);
  assert.equal(pageForKey("End", 0, 0), 0);
  for (const key of ["ArrowUp", "ArrowDown", "PageDown", "Tab", "Enter", " ", "a"]) assert.equal(pageForKey(key, 1, 3), null, key);
  for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey"] as const) {
    assert.equal(pageForKey("ArrowLeft", 1, 3, { [modifier]: true }), null, `${modifier}+ArrowLeft is the browser's, not ours`);
  }
});

const RUNNING: AutoplayState = { playing: true, held: false, hidden: false, offscreen: false, reducedMotion: false, scrollable: true, pages: 3 };

test("shouldAutoplay: only while playing, unheld, visible, motion allowed and there is somewhere to go", () => {
  assert.equal(shouldAutoplay(RUNNING), true);
  assert.equal(shouldAutoplay({ ...RUNNING, playing: false }), false, "the visitor paused it");
  assert.equal(shouldAutoplay({ ...RUNNING, held: true }), false, "hover, focus-within or a pointer / touch down");
  assert.equal(shouldAutoplay({ ...RUNNING, hidden: true }), false, "the tab is in the background");
  assert.equal(shouldAutoplay({ ...RUNNING, offscreen: true }), false, "the carousel is scrolled out of view (audit E-9)");
  assert.equal(shouldAutoplay({ ...RUNNING, reducedMotion: true }), false, "prefers-reduced-motion: reduce");
  assert.equal(shouldAutoplay({ ...RUNNING, scrollable: false }), false, "nothing to scroll");
  assert.equal(shouldAutoplay({ ...RUNNING, pages: 1 }), false, "one page");
  assert.ok(CAROUSEL_AUTOPLAY_MS >= 5000 && CAROUSEL_AUTOPLAY_MS <= 10000, "slow: about 7 s a page");
});

test("autoplayStartsPlaying: paused in the editor's preview, playing on a public page (audit E-9)", () => {
  assert.equal(autoplayStartsPlaying(true), false, "the selected review stays put while the operator edits it");
  assert.equal(autoplayStartsPlaying(false), true, "the public site is unchanged");
});

/* ---- geometry: the measurements of the three real layouts (max-w-6xl track, gap-8 = 32 px) ---- */
/** A track of `viewport` px showing `perView` slides with a 32 px gap, `slides` slides in all. */
function layout(slides: number, viewport: number, perView: number, gap = 32) {
  const slideWidth = (viewport - (perView - 1) * gap) / perView;
  const step = slideWidth + gap;
  return { slides, viewport, slideWidth, slideStep: slides > 1 ? step : 0, scrollWidth: slides * slideWidth + (slides - 1) * gap };
}

test("carouselGeometry: perView is read off the layout — 1 on a phone, 2 from md, 3 from lg", () => {
  for (const [viewport, perView, pages] of [
    [326, 1, 8],
    [688, 2, 4],
    [1104, 3, 3],
  ] as const) {
    const g = carouselGeometry(layout(8, viewport, perView));
    assert.equal(g.perView, perView, `${viewport}px`);
    assert.equal(g.pages, pages, `${viewport}px`);
    assert.equal(g.scrollable, true);
    assert.ok(Math.abs(g.maxScroll - (8 - perView) * g.step) < 0.001, "the track scrolls (slides - perView) steps");
  }
});

test("carouselGeometry: no overflow (or one pixel of rounding) means no controls; a single slide is one page", () => {
  assert.equal(carouselGeometry(layout(3, 1104, 3)).scrollable, false, "three slides fit at lg");
  assert.equal(carouselGeometry({ ...layout(3, 1104, 3), scrollWidth: 1105 }).scrollable, false, "1 px is rounding");
  assert.equal(carouselGeometry({ ...layout(3, 1104, 3), scrollWidth: 1106 }).scrollable, true);
  const one = carouselGeometry(layout(1, 326, 1));
  assert.deepEqual([one.perView, one.pages, one.scrollable], [1, 1, false]);
  const none = carouselGeometry({ slides: 0, viewport: 326, scrollWidth: 326, slideWidth: 0, slideStep: 0 });
  assert.deepEqual([none.perView, none.pages, none.scrollable], [1, 0, false]);
  // fewer slides than fit: perView never exceeds the slide count
  assert.equal(carouselGeometry(layout(2, 1104, 3)).perView, 2);
});

test("pageTargets / nearestPage: the last page stops at the end of the track (8 slides, 3 per view → slides 0, 3, 5)", () => {
  const g = carouselGeometry(layout(8, 1104, 3));
  const targets = pageTargets(g);
  assert.equal(targets.length, 3);
  assert.equal(targets[0], 0);
  assert.equal(targets[1], Math.round(3 * g.step));
  assert.equal(targets[2], g.maxScroll, "not slide 6: there is no room to scroll that far");

  assert.equal(nearestPage(0, targets), 0);
  assert.equal(nearestPage(targets[1], targets), 1);
  assert.equal(nearestPage(g.maxScroll, targets), 2);
  assert.equal(nearestPage(targets[1] + 3, targets), 1, "a few pixels off a page is still that page");
  assert.equal(nearestPage((targets[1] + targets[2]) / 2, targets), 2, "a tie goes to the later page");
  assert.equal(nearestPage(1e9, targets), 2);
  assert.equal(nearestPage(-50, targets), 0);
  assert.equal(nearestPage(10, []), 0);

  // phone: one slide per page, every page a whole step
  const phone = pageTargets(carouselGeometry(layout(8, 326, 1)));
  assert.equal(phone.length, 8);
  assert.ok(phone.every((t, i) => i === 0 || t > phone[i - 1]), "strictly increasing");
});

test("a full loop of autoplay: page 0 → … → last → 0", () => {
  const pages = pageCount(8, 3);
  let page = 0;
  const seen = [page];
  for (let i = 0; i < pages; i++) seen.push((page = stepPage(page, pages, 1, true)));
  assert.deepEqual(seen, [0, 1, 2, 0]);
});

// UXF-36 (R-157): the dots keep their 24 px look and grow their hit area to 44 px with an invisible overlay.
test("carousel dots: the hit area reaches 44 px while the box stays 24 px", () => {
  const classes = CAROUSEL_DOT_CLASS.split(" ");
  assert.ok(classes.includes("size-6"), "the layout box (and so the look) is unchanged");
  assert.ok(classes.includes("relative"));
  assert.ok(classes.includes("after:absolute") && classes.includes("after:-inset-y-2.5"), "24 + 2 x 10 = 44 px tall");
});

// UXF-36 review L4: wrapped rows of dots sit 24 px apart, so a 10 px overlay would overlap the row below.
test("carousel dots: the overlay is only used where one row holds every dot (no overlapping hit areas)", () => {
  assert.equal(carouselDotClass(DOTS_IN_ONE_ROW, true), CAROUSEL_DOT_CLASS);
  assert.ok(!carouselDotClass(DOTS_IN_ONE_ROW + 1, true).includes("after:"), "many dots may wrap: no overlay, the plain 24 px box");
  assert.ok(carouselDotClass(DOTS_IN_ONE_ROW + 1, true).split(" ").includes("size-6"), "the look is the same");
  // The reviews pager keeps its dots on one row (no wrap), so many dots keep the 44 px overlay (UXF-36 re-review L1).
  assert.equal(carouselDotClass(DOTS_IN_ONE_ROW + 5, false), CAROUSEL_DOT_CLASS);
  assert.ok(DOTS_IN_ONE_ROW * 24 <= 360 - 2 * 24, "that many 24 px dots fit a 360 px phone beside the page padding");
});

test("UXF2-B6-C (B6-12): a track with nothing to scroll is no tab stop and no «carousel»; before measuring and while it scrolls it stays one", () => {
  const geometry = (slides: number, scrollWidth: number) => carouselGeometry({ viewport: 900, scrollWidth, slides, slideWidth: 290, slideStep: 300 });
  assert.equal(trackIsScrollable(geometry(2, 900)), false, "two slides at three per row fit");
  assert.equal(trackIsScrollable(geometry(8, 2400)), true, "eight slides scroll");
  assert.equal(trackIsScrollable(null), true, "not measured yet: the static HTML is unchanged");
  // The track itself needs a browser to measure, so its wiring is read from the source: both attributes follow the rule.
  const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "components", "shared", "carousel.tsx"), "utf8");
  assert.ok(source.includes('aria-roledescription={trackIsScrollable(geometry) ? tCarousel("roleCarousel") : undefined}'), "the «carousel» name");
  assert.ok(source.includes("tabIndex={trackIsScrollable(geometry) ? 0 : undefined}"), "the tab stop");
});
