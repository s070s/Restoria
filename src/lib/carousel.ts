/**
 * The pure rules behind the shared carousel (`src/components/shared/carousel.tsx`, which
 * the reviews carousel and the gallery's carousel / stage / slideshow layouts render): page
 * arithmetic, next / previous with wrap, keyboard mapping, when autoplay may run, how the
 * measured layout turns into pages, the focus mode's one-page-per-slide geometry, the
 * visible counter, the thumbnail pager and the literal class strings of the tracks and
 * slides (a plain module, so a server component can read them). React-free and DOM-free on purpose, so
 * `src/lib/carousel.test.ts` and `src/lib/carousel-focus.test.ts` pin every rule without
 * a browser.
 *
 * The carousel is a CSS scroll-snap track: how many slides fit (1 on phones, 2 from md,
 * 3 from lg) is decided by the stylesheet, never by JavaScript. The component measures
 * the result (`carouselGeometry`) and everything else follows from that.
 */

/** While the carousel plays, one page advances every this many milliseconds. */
export const CAROUSEL_AUTOPLAY_MS = 5600;

/** Slides per page → number of pages. No slides, no pages. */
export function pageCount(slides: number, perView: number): number {
  if (!(slides > 0)) return 0;
  const size = Number.isFinite(perView) && perView >= 1 ? Math.floor(perView) : 1;
  return Math.ceil(slides / size);
}

/**
 * The page one step away. With `loop` the ends wrap (autoplay goes from the last
 * page back to the first); without it the step stops at the ends (the arrow buttons
 * are then disabled there). An out-of-range `page` is clamped first.
 */
export function stepPage(page: number, pages: number, direction: 1 | -1, loop: boolean): number {
  if (!(pages > 0)) return 0;
  const last = pages - 1;
  const from = Math.min(Math.max(Math.trunc(page) || 0, 0), last);
  const to = from + direction;
  if (to > last) return loop ? 0 : last;
  if (to < 0) return loop ? last : 0;
  return to;
}

/**
 * The page a key on the focused track asks for, or `null` for every other key (and for
 * any key held with a modifier: Alt+ArrowLeft is the browser's Back, not «previous page»).
 * ArrowLeft / ArrowRight move one page and stop at the ends; Home / End go to the ends.
 */
export function pageForKey(
  key: string,
  page: number,
  pages: number,
  modifiers: { altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean } = {},
): number | null {
  if (modifiers.altKey || modifiers.ctrlKey || modifiers.metaKey || modifiers.shiftKey) return null;
  switch (key) {
    case "ArrowRight":
      return stepPage(page, pages, 1, false);
    case "ArrowLeft":
      return stepPage(page, pages, -1, false);
    case "Home":
      return 0;
    case "End":
      return Math.max(0, pages - 1);
    default:
      return null;
  }
}

/** What autoplay depends on. `held` = hover, keyboard focus inside, or a pointer / touch is down. */
export interface AutoplayState {
  /** The visitor's own play / pause choice (starts as `true`). */
  playing: boolean;
  held: boolean;
  /** The tab is in the background (`document.visibilityState === "hidden"`). */
  hidden: boolean;
  /** The carousel is scrolled out of view (an IntersectionObserver says so): no scrolling nobody sees. */
  offscreen: boolean;
  /** `prefers-reduced-motion: reduce`: no autoplay at all. */
  reducedMotion: boolean;
  /** The track really overflows (there is somewhere to go). */
  scrollable: boolean;
  pages: number;
}

/** Autoplay runs only while the visitor has not paused it and nothing holds it. */
export function shouldAutoplay(state: AutoplayState): boolean {
  if (!state.playing || state.held || state.hidden || state.offscreen || state.reducedMotion) return false;
  return state.scrollable && state.pages > 1;
}

/**
 * Whether autoplay starts playing. In the editor's preview it starts paused, so the review the operator just
 * selected does not slide away while they edit it; the play button still starts it. On a public page it plays.
 */
export function autoplayStartsPlaying(editorSurface: boolean): boolean {
  return !editorSurface;
}

/** The measurements the component reads off the DOM (all in CSS pixels). */
interface CarouselMetrics {
  slides: number;
  /** `track.clientWidth` */
  viewport: number;
  /** `track.scrollWidth` */
  scrollWidth: number;
  /** The first slide's `offsetWidth`. */
  slideWidth: number;
  /** Distance between the left edges of the first two slides (gap included); 0 with a single slide. */
  slideStep: number;
}

export interface CarouselGeometry {
  /** The track overflows: only then do the controls exist. */
  scrollable: boolean;
  /** Slides visible at once, derived from the layout (never from a hard-coded breakpoint). */
  perView: number;
  pages: number;
  /** Scroll distance between two neighbouring slides. */
  step: number;
  /** `scrollWidth - clientWidth`. */
  maxScroll: number;
}

/**
 * Layout → geometry. `perView` is how many slide steps fit the viewport once the gap is
 * added back: (viewport + gap) / step, which is exactly n for n slides sized
 * `(100% - (n - 1) * gap) / n`. One pixel of `maxScroll` is rounding, not overflow.
 */
export function carouselGeometry(metrics: CarouselMetrics): CarouselGeometry {
  const slides = Math.max(0, Math.floor(metrics.slides));
  const viewport = Math.max(0, metrics.viewport);
  const maxScroll = Math.max(0, metrics.scrollWidth - viewport);
  const hasStep = metrics.slideStep > 0;
  const step = hasStep ? metrics.slideStep : Math.max(1, viewport);
  const gap = hasStep ? Math.max(0, step - metrics.slideWidth) : 0;
  const fit = Math.round((viewport + gap) / step);
  const perView = Math.min(Math.max(fit || 1, 1), Math.max(slides, 1));
  return { scrollable: maxScroll > 1, perView, pages: pageCount(slides, perView), step, maxScroll };
}

/**
 * The `scrollLeft` of every page. A page starts at its first slide, except that the last
 * page cannot start past the end of the track: it shows the last `perView` slides (8
 * slides, 3 per view → pages start at slide 0, 3 and 5, not 6).
 */
export function pageTargets(geometry: Pick<CarouselGeometry, "pages" | "perView" | "step" | "maxScroll">): number[] {
  return Array.from({ length: geometry.pages }, (_, page) =>
    Math.min(Math.round(page * geometry.perView * geometry.step), geometry.maxScroll),
  );
}

/** The page whose target is closest to the scroll position (a tie goes to the later page). */
export function nearestPage(scrollLeft: number, targets: readonly number[]): number {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  targets.forEach((target, page) => {
    const distance = Math.abs(scrollLeft - target);
    if (distance <= bestDistance) {
      best = page;
      bestDistance = distance;
    }
  });
  return best;
}

/* ---- focus mode: one slide per page, the active one centred (plan 34, DESIGN §5.1) ---- */

/**
 * Layout → geometry for the focus mode. Its slides are narrower than the track (85 % on a
 * phone, 70 % from sm, 60 % from lg) and the track's `before:` / `after:` spacers (half the
 * rest, minus the gap) let the first and the last slide reach the centre. So slide `i` is
 * centred at `scrollLeft = i × step`, which is exactly what `pageTargets` gives with one
 * slide per page, and the reviews layout's scroll tracking (`nearestPage`) works unchanged.
 * `perView` is forced to 1: the reviews rule would read two slides at lg ((100 % + gap) /
 * (60 % + gap) rounds to 2), and a page is one slide here, whatever else peeks in.
 */
export function focusGeometry(metrics: CarouselMetrics): CarouselGeometry {
  const geometry = carouselGeometry(metrics);
  return { ...geometry, perView: 1, pages: pageCount(Math.max(0, Math.floor(metrics.slides)), 1) };
}

/** The visible counter under a focus carousel: «3 / 12» (page 2 of 12). Empty with no pages. */
export function counterText(page: number, pages: number): string {
  if (!(pages > 0)) return "";
  const current = Math.min(Math.max(Math.trunc(page) || 0, 0), pages - 1);
  return `${current + 1} / ${pages}`;
}

/**
 * How the focus carousel's counter speaks (WAI-ARIA APG carousel): a polite live region, so a page change —
 * an arrow, a dot, a swipe — is announced; `off` while it turns pages by itself, which would talk over the
 * visitor every few seconds.
 */
export function counterLive(autoplaying: boolean): "off" | "polite" {
  return autoplaying ? "off" : "polite";
}

/**
 * Whether the thumbnail pager replaces the dots: only when it was asked for AND there is a
 * thumbnail for every page (a missing one would leave a page without a control, so the dots
 * stay then).
 */
export function usesThumbs(pager: CarouselPager | undefined, thumbs: number, pages: number): boolean {
  return pager === "thumbs" && pages > 0 && thumbs >= pages;
}

/** Where the thumbnail row scrolls so the current thumbnail sits in its middle. */
interface ThumbMetrics {
  /** The thumbnail's `offsetLeft` inside the row (the row is its offset parent). */
  offset: number;
  /** The thumbnail's `offsetWidth`. */
  width: number;
  /** The row's `clientWidth`. */
  viewport: number;
  /** The row's `scrollWidth`. */
  scrollWidth: number;
}

/**
 * The row's `scrollLeft` that centres the current thumbnail, clamped to the row (a thumbnail
 * near either end stops at that end). The row scrolls on its own, so the page never does.
 */
export function thumbScrollLeft(metrics: ThumbMetrics): number {
  const maxScroll = Math.max(0, metrics.scrollWidth - metrics.viewport);
  const centred = metrics.offset + metrics.width / 2 - metrics.viewport / 2;
  return Math.round(Math.min(Math.max(centred, 0), maxScroll));
}

/** One item inside a scrolling box, measured along the box's scroll axis (the slideshow's thumbnail grid: vertical). */
interface RevealMetrics {
  /** The item's offset inside the box (`offsetTop`; the box is its offset parent). */
  start: number;
  /** The item's size (`offsetHeight`). */
  size: number;
  /** The box's visible size (`clientHeight`). */
  viewport: number;
  /** The box's whole size (`scrollHeight`). */
  scrollSize: number;
  /** The box's scroll position now (`scrollTop`). */
  current: number;
}

/**
 * The box's scroll position that shows the whole item plus `margin` around it (room for a ring and a lift), moving
 * as little as possible: an item already in view leaves the box where it is, one below it is brought to the bottom
 * edge, one above it (or one taller than the box) to the top edge. Clamped to the box, so a box that does not scroll
 * (the phone layout, in normal page flow) stays at 0. Only the box scrolls — never the page, never the focus.
 */
export function revealScroll(metrics: RevealMetrics, margin: number): number {
  const maxScroll = Math.max(0, metrics.scrollSize - metrics.viewport);
  let target = metrics.current;
  const end = metrics.start + metrics.size + margin;
  if (end > target + metrics.viewport) target = end - metrics.viewport;
  if (metrics.start - margin < target) target = metrics.start - margin;
  return Math.round(Math.min(Math.max(target, 0), maxScroll));
}

/* ---- the tracks' and slides' classes (literal strings, so Tailwind finds them) ---- */

/**
 * How many slides a page shows. `reviews`: 1 on a phone, 2 from md, 3 from lg, pages start at a slide
 * (the reviews strip). `focus`: one slide per page, centred, its neighbours peeking in dimmed (the
 * gallery's carousel and stage layouts). `single`: one slide per page filling the whole track, nothing peeking
 * (the gallery's stage and slideshow layouts with «Αυτόματη εναλλαγή», plan 46); it pages exactly like `focus`.
 */
export type CarouselPerView = "reviews" | "focus" | "single";

/** Whether a carousel pages one slide at a time (focus and single): the counter, the 44 px arrows, the thumbnail pagers. */
export function pagesOneSlide(perView: CarouselPerView): boolean {
  return perView !== "reviews";
}

/**
 * What sits under the track in focus mode: pagination dots, one thumbnail button per slide in a row (`thumbs`, the
 * gallery's stage layout) or in a grid that is in the server HTML (`grid`, the gallery's slideshow layout).
 */
export type CarouselPager = "dots" | "thumbs" | "grid";

/**
 * The scroll-snap tracks (plan: landing reviews carousel; plan 34 focus mode). A horizontal flex row
 * that scrolls inside its own box: it can never make the page wider, whatever a slide holds (the
 * phone-width overflow rule of plan 33 / p33-28, pinned by `src/lib/mobile-overflow.test.ts`).
 * `snap-x snap-mandatory` makes a swipe land on a slide, `overscroll-x-contain` keeps a swipe at the
 * end from turning into browser back-navigation, the scrollbar is hidden (the arrows and the pager
 * replace it). Native scrolling stays the base: with no JavaScript the row still swipes and, being
 * focusable, still scrolls with the arrow keys.
 *
 * The focus track has NO horizontal padding (a padded track resolves the slides' percentages against
 * its content box: ≈ 36 % at lg instead of 60 %). Its `before:` / `after:` pseudo-elements are flex
 * items that act as spacers, half of what the slide leaves free minus one gap, so the first and the
 * last slide can scroll to the centre: 7.5 % + 85 % + 7.5 % on a phone, 15 + 70 + 15 from sm,
 * 20 + 60 + 20 from lg (`carousel-focus.test.ts` adds them up). `py-1` leaves room for the active
 * slide's ring, which the scrolling box would otherwise clip.
 */
export const CAROUSEL_TRACK_CLASS: Record<CarouselPerView, string> = {
  reviews:
    "flex min-w-0 snap-x snap-mandatory gap-8 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
  focus:
    "flex min-w-0 snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden before:shrink-0 before:basis-[calc(7.5%-0.75rem)] before:content-[''] after:shrink-0 after:basis-[calc(7.5%-0.75rem)] after:content-[''] sm:before:basis-[calc(15%-0.75rem)] sm:after:basis-[calc(15%-0.75rem)] lg:before:basis-[calc(20%-0.75rem)] lg:after:basis-[calc(20%-0.75rem)]",
  // No spacers and no padding: slide i starts at i × step, which is what `pageTargets` gives with one slide per page.
  single:
    "flex min-w-0 snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
};

/**
 * One slide. `reviews`: the full track on a phone, half of it from md, a third from lg — the basis is
 * worked out from the track's `gap-8` (2rem): n slides and n - 1 gaps fill the track exactly. `focus`:
 * a share of the full track width, snapped to the centre. `min-w-0` + `shrink-0` pin a slide to its
 * basis — without `min-w-0` a flex item is at least as wide as its content's min-content and a card
 * would push the slide (and its neighbours) wider than the viewport.
 *
 * In focus mode the active slide carries `aria-current` and a light ring; on the others ONLY the media
 * (`[&_img]:`) is dimmed and, where motion is welcome, slightly smaller. A caption is never dimmed: its
 * text keeps its 4.5:1 contrast (`carousel-focus.test.ts` holds every caption and its ancestors free of
 * an `opacity-*` class).
 */
export const CAROUSEL_SLIDE_CLASS: Record<CarouselPerView, string> = {
  // `first:ms-auto last:me-auto`: fewer reviews than fit are centred under the centred heading; a full row scrolls as
  // before, because auto margins count as 0 once the track overflows.
  reviews: "min-w-0 shrink-0 basis-full snap-start first:ms-auto last:me-auto md:basis-[calc((100%-2rem)/2)] lg:basis-[calc((100%-4rem)/3)]",
  focus:
    "min-w-0 shrink-0 basis-[85%] snap-center rounded-lg sm:basis-[70%] lg:basis-[60%] [&_img]:transition-[opacity,scale] [&_img]:duration-200 motion-reduce:[&_img]:transition-none",
  // The whole frame, one photo at a time: no ring and no dimming (nothing else is in view).
  single: "min-w-0 shrink-0 basis-full snap-start",
};

/** The focus mode's active slide: its base class plus the ring. */
export const FOCUS_ACTIVE_SLIDE_CLASS = `${CAROUSEL_SLIDE_CLASS.focus} ring-2 ring-gold/60`;

/** The focus mode's other slides: their media dimmed (never their captions), scaled only under `motion-safe:`. */
export const FOCUS_IDLE_SLIDE_CLASS = `${CAROUSEL_SLIDE_CLASS.focus} [&_img]:opacity-60 motion-safe:[&_img]:scale-[0.92]`;

/** A slide's class: the reviews or single slide; in focus mode the active or an idle one (a lone slide is neither). */
export function carouselSlideClass(perView: CarouselPerView, active: boolean, total: number): string {
  if (perView !== "focus" || total < 2) return CAROUSEL_SLIDE_CLASS[perView];
  return active ? FOCUS_ACTIVE_SLIDE_CLASS : FOCUS_IDLE_SLIDE_CLASS;
}
