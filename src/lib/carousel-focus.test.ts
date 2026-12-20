import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps, type ComponentType, type ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Carousel,
  GRID_PAGER_CLASS,
  GRID_THUMB_ACTIVE_CLASS,
  GRID_THUMB_CLASS,
  type CarouselLabels,
  type CarouselProps,
} from "@/components/shared/carousel";
import {
  CAROUSEL_SLIDE_CLASS,
  CAROUSEL_TRACK_CLASS,
  FOCUS_ACTIVE_SLIDE_CLASS,
  FOCUS_IDLE_SLIDE_CLASS,
  carouselGeometry,
  carouselSlideClass,
  counterLive,
  counterText,
  focusGeometry,
  nearestPage,
  pageTargets,
  revealScroll,
  thumbScrollLeft,
  usesThumbs,
} from "@/lib/carousel";
import messages from "@/messages/el.json";

/**
 * The shared carousel's focus mode (plan 34, DESIGN §5.1): one slide per page, the active one centred
 * between two pseudo-element spacers, `aria-current` + a light ring on it and ONLY the media of the others
 * dimmed (a caption keeps its contrast); 44 px arrows, a «3 / 12» counter and dots or thumbnails. The
 * scroll, keyboard and autoplay rules it shares with the reviews layout are pinned in `carousel.test.ts`;
 * the reviews layout's server HTML in `reviews-carousel.test.ts`, `mobile-overflow.test.ts` and the goldens.
 */

const tokens = (classes: string) => classes.split(/\s+/).filter(Boolean);
/** A class list as react-dom writes it into an attribute (`&` and `'` escaped). */
const attr = (classes: string) => classes.replace(/&/g, "&amp;").replace(/'/g, "&#x27;");

/* ---- geometry: a track of `viewport` px, slides `share` of it, spacers (1 - share) / 2 minus the gap ---- */
function focusLayout(slides: number, viewport: number, share: number, gap: number) {
  const width = share * viewport;
  const spacer = ((1 - share) / 2) * viewport - gap;
  const step = width + gap;
  const lefts = Array.from({ length: slides }, (_, i) => spacer + gap + i * step);
  const scrollWidth = 2 * spacer + 2 * gap + slides * width + (slides - 1) * gap;
  return { metrics: { slides, viewport, scrollWidth, slideWidth: width, slideStep: slides > 1 ? step : 0 }, lefts, width };
}
/** 0.75rem at the sites' 17 px root, the track's `gap-3`. */
const GAP = 12.75;
const BREAKPOINTS = [
  ["phone", 288, 0.85],
  ["sm", 576, 0.7],
  ["lg", 1104, 0.6],
] as const;

test("focusGeometry: one page per slide at every breakpoint, and page i is the scroll that centres slide i", () => {
  for (const [name, viewport, share] of BREAKPOINTS) {
    const { metrics, lefts, width } = focusLayout(12, viewport, share, GAP);
    const g = focusGeometry(metrics);
    assert.equal(g.perView, 1, `${name}: one slide per page`);
    assert.equal(g.pages, 12, `${name}: as many pages as slides`);
    assert.equal(g.scrollable, true, name);
    const targets = pageTargets(g);
    targets.forEach((target, i) => {
      const centre = lefts[i] + width / 2 - target;
      assert.ok(Math.abs(centre - viewport / 2) <= 1, `${name}: slide ${i} is centred at its page's scroll (off by ${centre - viewport / 2} px)`);
      assert.equal(nearestPage(target, targets), i, `${name}: the scroll of page ${i} reads back as page ${i}`);
    });
    assert.equal(targets[0], 0, `${name}: the first slide is centred with the track at rest`);
    assert.ok(Math.abs(targets[11] - g.maxScroll) <= 1, `${name}: the last slide is centred at the end of the track`);
  }
  // Why perView is forced: the reviews rule reads two slides at lg, (100 % + gap) / (60 % + gap) ≈ 1.6.
  assert.equal(carouselGeometry(focusLayout(12, 1104, 0.6, GAP).metrics).perView, 2);
});

test("focusGeometry: a lone slide fills the track (no controls), no slides are no pages", () => {
  const one = focusGeometry(focusLayout(1, 288, 0.85, GAP).metrics);
  assert.deepEqual([one.perView, one.pages, one.scrollable], [1, 1, false]);
  const none = focusGeometry({ slides: 0, viewport: 288, scrollWidth: 288, slideWidth: 0, slideStep: 0 });
  assert.deepEqual([none.perView, none.pages, none.scrollable], [1, 0, false]);
});

test("counterLive: the counter announces a page change, except while autoplay turns the pages", () => {
  assert.equal(counterLive(false), "polite");
  assert.equal(counterLive(true), "off");
});

test("counterText: «3 / 12», clamped, empty without pages", () => {
  assert.equal(counterText(2, 12), "3 / 12");
  assert.equal(counterText(0, 1), "1 / 1");
  assert.equal(counterText(40, 12), "12 / 12");
  assert.equal(counterText(-3, 12), "1 / 12");
  assert.equal(counterText(Number.NaN, 12), "1 / 12");
  assert.equal(counterText(0, 0), "");
});

test("thumbs pager: only when asked for and there is a thumbnail for every page; the row centres the current one", () => {
  assert.equal(usesThumbs("thumbs", 12, 12), true);
  assert.equal(usesThumbs("thumbs", 13, 12), true);
  assert.equal(usesThumbs("thumbs", 11, 12), false, "a page without a thumbnail keeps the dots");
  assert.equal(usesThumbs("dots", 12, 12), false);
  assert.equal(usesThumbs(undefined, 12, 12), false, "dots are the default");
  assert.equal(usesThumbs("thumbs", 0, 0), false);

  // a 300 px row of 12 thumbnails 56 px wide, 8 px apart, 4 px padding: scrollWidth 4 + 12·56 + 11·8 + 4 = 768
  const at = (i: number) => thumbScrollLeft({ offset: 4 + i * 64, width: 56, viewport: 300, scrollWidth: 768 });
  assert.equal(at(0), 0, "the first thumbnails stay at the start");
  assert.equal(at(5), Math.round(4 + 5 * 64 + 28 - 150), "a middle one is centred");
  assert.equal(at(11), 468, "the last ones stop at the end of the row");
  assert.equal(thumbScrollLeft({ offset: 100, width: 56, viewport: 300, scrollWidth: 200 }), 0, "a row that fits never scrolls");
});

/* ---- the class strings ---- */
test("the focus track: a flex row that scrolls on its own, no horizontal padding, spacers that centre the first and last slide", () => {
  const track = tokens(CAROUSEL_TRACK_CLASS.focus);
  for (const c of ["flex", "min-w-0", "overflow-x-auto", "snap-x", "snap-mandatory", "overscroll-x-contain"]) assert.ok(track.includes(c), `the track needs ${c}`);
  assert.deepEqual(
    track.filter((c) => /^(?:[a-z]+:)*(?:p|px|pl|pr|ps|pe)-/.test(c)),
    [],
    "no horizontal padding: the slides' percentages must resolve against the full track width",
  );
  const gapRem = Number(/^gap-(\d+)$/.exec(track.find((c) => /^gap-\d+$/.test(c)) ?? "")?.[1]) / 4;
  assert.ok(gapRem > 0, "the track has a gap-N");
  const slide = tokens(CAROUSEL_SLIDE_CLASS.focus);
  for (const c of ["min-w-0", "shrink-0", "snap-center"]) assert.ok(slide.includes(c), `a slide needs ${c}`);
  for (const pseudo of ["before", "after"]) {
    for (const c of [`${pseudo}:shrink-0`, `${pseudo}:content-['']`]) assert.ok(track.includes(c), c);
  }
  for (const prefix of ["", "sm:", "lg:"]) {
    const share = Number(slide.find((c) => c.startsWith(`${prefix}basis-[`))?.match(/^(?:[a-z]+:)?basis-\[(\d+(?:\.\d+)?)%\]$/)?.[1]);
    assert.ok(share > 0, `${prefix || "base "}slide basis`);
    for (const pseudo of ["before", "after"]) {
      const spacer = track.find((c) => c.startsWith(`${prefix}${pseudo}:basis-[`));
      const m = /basis-\[calc\((\d+(?:\.\d+)?)%-(\d+(?:\.\d+)?)rem\)\]$/.exec(spacer ?? "");
      assert.ok(m, `${prefix}${pseudo}: a calc(% - gap) basis`);
      assert.equal(Number(m[1]) * 2 + share, 100, `${prefix || "base "}${pseudo}: spacer + slide + spacer = 100 %`);
      assert.equal(Number(m[2]), gapRem, `${prefix}${pseudo}: the spacer gives back the gap that follows it`);
    }
  }
});

test("focus slides: the ring marks the active one; only the media of the others is dimmed, and scaling waits for motion-safe", () => {
  const active = tokens(FOCUS_ACTIVE_SLIDE_CLASS);
  const idle = tokens(FOCUS_IDLE_SLIDE_CLASS);
  for (const c of ["ring-2", "ring-gold/60"]) assert.ok(active.includes(c), c);
  assert.ok(!idle.some((c) => c.startsWith("ring-")), "no ring on the others");
  for (const c of [...active, ...idle]) {
    if (/opacity-/.test(c)) assert.ok(c.startsWith("[&_img]:"), `${c}: only the media is dimmed`);
    if (/scale-/.test(c)) assert.ok(c.startsWith("motion-safe:"), `${c}: a transform only under motion-safe`);
  }
  assert.ok(idle.includes("[&_img]:opacity-60") && idle.includes("motion-safe:[&_img]:scale-[0.92]"));
  for (const list of [active, idle]) {
    assert.ok(list.includes("[&_img]:transition-[opacity,scale]") && list.includes("motion-reduce:[&_img]:transition-none"), "the change animates, except under reduced motion");
  }
  assert.equal(carouselSlideClass("focus", true, 5), FOCUS_ACTIVE_SLIDE_CLASS);
  assert.equal(carouselSlideClass("focus", false, 5), FOCUS_IDLE_SLIDE_CLASS);
  assert.equal(carouselSlideClass("focus", true, 1), CAROUSEL_SLIDE_CLASS.focus, "a lone slide is neither ringed nor dimmed");
  assert.equal(carouselSlideClass("reviews", true, 5), CAROUSEL_SLIDE_CLASS.reviews);
  // `single` (plan 46): every slide fills the track, so none is ringed or dimmed; the track has no peeking spacers.
  assert.equal(carouselSlideClass("single", true, 5), CAROUSEL_SLIDE_CLASS.single);
  assert.equal(carouselSlideClass("single", false, 5), CAROUSEL_SLIDE_CLASS.single);
  assert.ok(CAROUSEL_SLIDE_CLASS.single.split(" ").includes("basis-full"));
  assert.ok(!CAROUSEL_TRACK_CLASS.single.includes("before:"), "no spacers: slide i starts at i × step");
  assert.equal(carouselSlideClass("reviews", false, 5), CAROUSEL_SLIDE_CLASS.reviews, "the reviews layout has no active slide");
});

/* ---- the server HTML ---- */
const t = messages.carousel;
const LABELS: CarouselLabels = {
  region: t.region,
  previous: t.previous,
  next: t.next,
  pause: t.pause,
  play: t.play,
  dots: Array.from({ length: 4 }, (_, i) => t.goTo.replace("{n}", String(i + 1))),
};
const photo = (i: number) =>
  createElement(
    "figure",
    { key: `p${i}` },
    createElement("img", { src: `/media/p${i}.jpg`, alt: `Ιατρείο ${i + 1}`, loading: "lazy" }),
    createElement("figcaption", null, `Λεζάντα ${i + 1}`),
  );
// Lazy images, so react-dom hoists no preload link above the markup. `Carousel` requires `children`; react/no-children-prop forbids them in a props literal, so they go in as createElement's third argument.
// Inside the Greek messages: the carousel reads its role descriptions from them (SITE-007).
const greek = { locale: "el", messages, timeZone: "Europe/Athens" } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const render = (props: Omit<CarouselProps, "children">, slides: ReactNode[]) =>
  renderToStaticMarkup(
    createElement(NextIntlClientProvider, greek, createElement(Carousel as unknown as ComponentType<Omit<CarouselProps, "children">>, props, slides)),
  );

/* a tiny tokenizer (the one of mobile-overflow.test.ts): renderToStaticMarkup output is well-formed */
interface El {
  tag: string;
  attrs: string;
  classes: string[];
  parent: El | null;
}
const VOID = new Set(["img", "br", "hr", "input", "source", "meta", "link"]);
function parse(html: string): El[] {
  const all: El[] = [];
  const stack: El[] = [];
  for (const m of html.matchAll(/<(\/)?([a-zA-Z][a-zA-Z0-9-]*)([^>]*?)(\/)?>/g)) {
    const [, closing, rawTag, attrs, selfClosed] = m;
    const tag = rawTag.toLowerCase();
    if (closing) {
      while (stack.length && stack[stack.length - 1].tag !== tag) stack.pop();
      stack.pop();
      continue;
    }
    const cls = (/\sclass="([^"]*)"/.exec(attrs)?.[1] ?? "").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
    const el: El = { tag, attrs, classes: tokens(cls), parent: stack[stack.length - 1] ?? null };
    all.push(el);
    if (!VOID.has(tag) && !selfClosed) stack.push(el);
  }
  return all;
}
const ancestry = (el: El) => {
  const chain: El[] = [];
  for (let p: El | null = el; p; p = p.parent) chain.push(p);
  return chain;
};
/** A class that sets the element's OWN opacity (any variant chain, but no `[&_…]` descendant selector). */
const SELF_OPACITY = /^(?:[a-z0-9-]+(?:-\[[^\]]*\])?:)*opacity-/;

test("focus mode, server HTML: a labelled region, one labelled slide per child, the first one current", () => {
  const out = render({ perView: "focus", labels: LABELS }, [0, 1, 2, 3].map(photo));
  assert.ok(out.startsWith('<div><div role="region"'), "no className: a bare wrapper");
  const region = /<div [^>]*role="region"[^>]*>/.exec(out)?.[0] ?? "";
  for (const expected of ['aria-roledescription="καρουζέλ"', `aria-label="${LABELS.region}"`, 'tabindex="0"', `class="${attr(CAROUSEL_TRACK_CLASS.focus)}"`]) {
    assert.ok(region.includes(expected), expected);
  }
  const slides = out.match(/<div [^>]*role="group"[^>]*>/g) ?? [];
  assert.equal(slides.length, 4);
  slides.forEach((slide, i) => {
    assert.ok(slide.includes('aria-roledescription="διαφάνεια"') && slide.includes(`aria-label="${i + 1} / 4"`), slide);
    assert.equal(slide.includes('aria-current="true"'), i === 0, `only the first slide is current before any scroll (${i})`);
    assert.ok(slide.includes(`class="${attr(i === 0 ? FOCUS_ACTIVE_SLIDE_CLASS : FOCUS_IDLE_SLIDE_CLASS)}"`), `slide ${i}`);
  });
  for (let i = 0; i < 4; i++) assert.ok(out.includes(`Λεζάντα ${i + 1}`) && out.includes(`/media/p${i}.jpg`), `slide ${i} is in the HTML`);
});

test("focus mode: captions carry no opacity-* class — neither they nor anything around them is dimmed", () => {
  const els = parse(render({ perView: "focus", labels: LABELS }, [0, 1, 2, 3].map(photo)));
  const captions = els.filter((e) => e.tag === "figcaption");
  assert.equal(captions.length, 4, "the test must see the captions or it proves nothing");
  for (const caption of captions) {
    for (const el of ancestry(caption)) {
      assert.deepEqual(el.classes.filter((c) => SELF_OPACITY.test(c)), [], `<${el.tag}> around a caption dims it`);
    }
  }
  // the dimming exists, and it targets the images of the idle slides only
  const images = els.filter((e) => e.tag === "img");
  const dimmed = images.filter((img) => ancestry(img).some((el) => el.classes.includes("[&_img]:opacity-60")));
  assert.equal(dimmed.length, 3, "the three idle slides' images");
  assert.ok(els.every((e) => e.classes.every((c) => !/opacity-/.test(c) || c.startsWith("[&_img]:"))), "no other opacity class at all");
});

test("focus mode, server HTML: no control before hydration, but their height is kept (dots, or thumbnails)", () => {
  const dots = render({ perView: "focus", labels: LABELS }, [0, 1, 2, 3].map(photo));
  assert.ok(!dots.includes("<button"), "arrows, counter and pager appear after hydration, when the track scrolls");
  assert.ok(!dots.includes(" / 4</span>"), "no counter yet");
  assert.ok(dots.endsWith('<div class="mt-6 flex flex-col items-center gap-3"><div class="min-h-20"></div></div></div>'), "44 px arrows + dots");

  const thumbs = [0, 1, 2, 3].map((i) => createElement("img", { key: `t${i}`, src: `/media/p${i}-thumb.jpg`, alt: "", loading: "lazy" }));
  const stage = render({ perView: "focus", pager: "thumbs", thumbs, labels: LABELS }, [0, 1, 2, 3].map(photo));
  assert.ok(stage.endsWith('<div class="min-h-30"></div></div></div>'), "44 px arrows + the thumbnail row");
  assert.ok(!stage.includes("-thumb.jpg"), "the thumbnails are controls: they arrive with the other controls");
  const short = render({ perView: "focus", pager: "thumbs", thumbs: thumbs.slice(0, 2), labels: LABELS }, [0, 1, 2, 3].map(photo));
  assert.ok(short.endsWith('<div class="min-h-20"></div></div></div>'), "too few thumbnails: the dots stay");
});

test("focus mode, a lone slide: neither current nor ringed nor dimmed", () => {
  const out = render({ perView: "focus", labels: LABELS }, [photo(0)]);
  const slide = /<div [^>]*role="group"[^>]*>/.exec(out)?.[0] ?? "";
  assert.ok(slide.includes('aria-label="1 / 1"') && !slide.includes("aria-current"), slide);
  assert.ok(slide.includes(`class="${attr(CAROUSEL_SLIDE_CLASS.focus)}"`), slide);
});

test("reviews mode through the generic Carousel: the reviews track and slides, no current slide, the old placeholder", () => {
  const out = render({ perView: "reviews", labels: LABELS, className: "mt-10" }, [0, 1, 2].map(photo));
  assert.ok(out.startsWith(`<div class="mt-10"><div role="region" aria-roledescription="καρουζέλ" aria-label="${LABELS.region}" tabindex="0" class="${attr(CAROUSEL_TRACK_CLASS.reviews)}">`));
  assert.equal(out.split(`class="${attr(CAROUSEL_SLIDE_CLASS.reviews)}"`).length - 1, 3, "three reviews slides");
  assert.ok(!out.includes("aria-current"));
  assert.ok(out.endsWith('<div class="mt-6 flex flex-col items-center gap-3"><div class="min-h-9"></div></div></div>'));
});

test("messages: the generic carousel labels exist in both catalogues and the item label takes its number", async () => {
  const en = (await import("@/messages/en.json")).default;
  for (const [locale, catalogue] of [["el", messages], ["en", en]] as const) {
    const labels = catalogue.carousel;
    for (const key of ["region", "previous", "next", "pause", "play", "goTo"] as const) assert.ok(labels[key]?.trim(), `${locale}: carousel.${key}`);
    assert.ok(labels.goTo.includes("{n}"), `${locale}: goTo carries {n}`);
    const names = [labels.previous, labels.next, labels.pause, labels.play];
    assert.equal(new Set(names).size, names.length, `${locale}: distinct control names`);
  }
});

/* ---- the slideshow's thumbnail grid (the `grid` pager) ---- */
test("revealScroll: the grid box moves as little as possible to show the current thumbnail, never past its ends", () => {
  // a 288 px box of 100 px rows (92 px thumbnails + 8 px gap), 6 px padding, scrollHeight 6 + 4 x 100 - 8 + 6 = 404
  const at = (row: number, current: number) => revealScroll({ start: 6 + row * 100, size: 92, viewport: 288, scrollSize: 404, current }, 8);
  assert.equal(at(0, 0), 0, "in view: the box stays");
  assert.equal(at(1, 0), 0, "the second row is in view too");
  assert.equal(at(2, 0), 6 + 200 + 92 + 8 - 288, "a row below is brought to the bottom edge, plus the margin");
  assert.equal(at(3, 0), 116, "the last row stops at the end of the box");
  assert.equal(at(0, 116), 0, "a row above is brought to the top edge (clamped at 0)");
  assert.equal(at(1, 116), 6 + 100 - 8, "… with the margin above it");
  assert.equal(at(2, 116), 116, "in view after scrolling: the box stays");
  assert.equal(revealScroll({ start: 10, size: 400, viewport: 288, scrollSize: 900, current: 300 }, 8), 2, "an item taller than the box shows its top");
  // a phone: the grid is in the page's flow, scrollHeight = clientHeight, so it never scrolls (and the page never does)
  for (const row of [0, 3, 9]) assert.equal(revealScroll({ start: 6 + row * 100, size: 92, viewport: 1000, scrollSize: 1000, current: 0 }, 8), 0);
});

test("grid pager classes: a vertical box of its own from md only, no scroll trap, room for the ring and lift; lift only where motion is welcome", () => {
  const box = tokens(GRID_PAGER_CLASS);
  for (const c of ["grid", "w-full", "grid-cols-3", "relative", "md:max-h-72", "md:overflow-y-auto"]) assert.ok(box.includes(c), c);
  assert.ok(!box.some((c) => /^(?:[a-z]+:)*(?:max-h|h|overflow|overflow-y|overflow-auto)-/.test(c) && !c.startsWith("md:")), "a phone keeps the thumbnails in the page's flow");
  assert.ok(!box.some((c) => c.includes("overscroll")), "the wheel chains on to the page at the grid's ends");
  assert.ok(box.some((c) => /^p-/.test(c)), "padding, or the box would clip the ring and the lift");
  const active = tokens(GRID_THUMB_ACTIVE_CLASS);
  const idle = tokens(GRID_THUMB_CLASS);
  for (const c of ["ring-2", "ring-gold", "motion-safe:-translate-y-0.5", "motion-safe:scale-[1.03]"]) assert.ok(active.includes(c), c);
  assert.ok(idle.includes("ring-1") && !idle.some((c) => /translate|scale-/.test(c) && !c.startsWith("transition")), "the others neither lift nor grow");
  for (const c of active) if (/translate-|scale-/.test(c) && !c.startsWith("transition")) assert.ok(c.startsWith("motion-safe:"), `${c}: reduced motion keeps the border only`);
  assert.ok(active.includes("motion-reduce:transition-none"));
});

const gridThumbs = [0, 1, 2, 3].map((i) => createElement("img", { key: `t${i}`, src: `/media/p${i}-thumb.jpg`, alt: "", loading: "lazy" }));
const NAMED: CarouselLabels = { ...LABELS, dots: ["Η είσοδος", "Η αναμονή", "Το γραφείο", "Το εξεταστήριο"] };

test("grid pager, server HTML: every thumbnail is a named button in the HTML before hydration, the first one current", () => {
  const out = render({ perView: "focus", pager: "grid", thumbs: gridThumbs, labels: NAMED }, [0, 1, 2, 3].map(photo));
  assert.equal((out.match(/aria-roledescription="καρουζέλ"/g) ?? []).length, 1);
  assert.ok(out.includes(`<div class="${attr(GRID_PAGER_CLASS)}">`), "the grid box");
  const buttons = out.match(/<button [^>]*>/g) ?? [];
  assert.equal(buttons.length, 4, "one button per photo, and no arrow before hydration");
  buttons.forEach((button, i) => {
    assert.ok(button.includes('type="button"') && button.includes(`aria-label="${NAMED.dots[i]}"`), button);
    assert.equal(button.includes('aria-current="true"'), i === 0, `only the first is current (${i})`);
    assert.ok(button.includes(`class="${attr(i === 0 ? GRID_THUMB_ACTIVE_CLASS : GRID_THUMB_CLASS)}"`), `thumbnail ${i}`);
    assert.ok(!button.includes("aria-pressed"), "aria-current, not a toggle");
  });
  for (let i = 0; i < 4; i++) assert.ok(out.includes(`/media/p${i}-thumb.jpg`), `thumbnail ${i} is in the HTML`);
  assert.ok(out.includes('<div class="min-h-11"></div>'), "the arrow row's height is kept until the carousel is measured");
  assert.ok(!out.includes("min-h-20") && !out.includes("min-h-30"), "no dots, no thumbnail row");
});

test("grid pager: one slide, or a thumbnail missing, draws no grid (one slide needs no pager; the dots stay)", () => {
  const lone = render({ perView: "focus", pager: "grid", thumbs: gridThumbs.slice(0, 1), labels: NAMED }, [photo(0)]);
  assert.ok(!lone.includes("<button") && !lone.includes("-thumb.jpg"), "a lone slide");
  const short = render({ perView: "focus", pager: "grid", thumbs: gridThumbs.slice(0, 3), labels: NAMED }, [0, 1, 2, 3].map(photo));
  assert.ok(!short.includes("-thumb.jpg") && short.includes('<div class="min-h-20"></div>'), "three thumbnails for four slides: the dots");
  const reviews = render({ perView: "reviews", pager: "grid", thumbs: gridThumbs, labels: NAMED }, [0, 1, 2, 3].map(photo));
  assert.ok(!reviews.includes("-thumb.jpg"), "the grid is a focus-mode pager only");
});