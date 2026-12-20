"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  CarouselDots,
  CarouselFocusControls,
  CarouselSlides,
  CarouselThumbGrid,
  CarouselThumbRow,
} from "@/components/shared/carousel-parts";
import { useEditorSurface } from "@/components/shared/editor-surface";
import { Button } from "@/components/ui/button";
import {
  CAROUSEL_AUTOPLAY_MS,
  CAROUSEL_TRACK_CLASS,
  autoplayStartsPlaying,
  carouselGeometry,
  carouselSlideClass,
  counterLive,
  counterText,
  focusGeometry,
  nearestPage,
  pageForKey,
  pageTargets,
  pagesOneSlide,
  revealScroll,
  shouldAutoplay,
  stepPage,
  thumbScrollLeft,
  usesThumbs,
  type CarouselGeometry,
  type CarouselPager,
  type CarouselPerView,
} from "@/lib/carousel";

export type { CarouselPager, CarouselPerView };

/**
 * Until the track is measured the controls keep their height, so they appear without shifting the
 * page: the reviews row (`min-h-9`); in focus mode the arrow row (`min-h-11`) + `gap-3` + the dots
 * (`size-6`) = 5rem, or + the thumbnail row (`size-14` + `p-1`) = 7.5rem.
 */
const CONTROLS_PLACEHOLDER_CLASS = { reviews: "min-h-9", dots: "min-h-20", thumbs: "min-h-30", grid: "min-h-11" } as const;

/**
 * A `single` carousel (plan 46) keeps its controls in one row — arrows, counter and the pause button — closer to the
 * frame (`mt-3`). On a touch screen the 44 px arrows are hidden, so the row is only as tall as the pause button
 * (`size-9`); the placeholders keep exactly those heights until the track is measured (no layout shift).
 */
const SINGLE_CONTROLS_ROW_CLASS = "flex min-h-11 items-center justify-center gap-3 pointer-coarse:min-h-9";
const SINGLE_CONTROLS_PLACEHOLDER_CLASS = {
  dots: "min-h-20 pointer-coarse:min-h-18",
  thumbs: "min-h-30 pointer-coarse:min-h-28",
  grid: "min-h-11 pointer-coarse:min-h-9",
} as const;

const THUMB_CLASS =
  "relative size-14 shrink-0 overflow-hidden rounded-md ring-1 ring-border [&_img]:size-full [&_img]:object-cover";
const THUMB_ACTIVE_CLASS =
  "relative size-14 shrink-0 overflow-hidden rounded-md ring-2 ring-gold [&_img]:size-full [&_img]:object-cover";

/**
 * The slideshow's thumbnail grid: 3 columns on a phone, 4 from sm, 6 from md. On a phone it sits in the page's own
 * flow (no box that scrolls inside the page); from md it is a box of limited height that scrolls vertically, and
 * the wheel chains on to the page at its ends (no `overscroll-behavior`). `relative` makes it the thumbnails'
 * offset parent (`revealScroll` reads their `offsetTop`); the padding leaves room for the ring and the lift.
 */
/**
 * A pagination dot's button: a 24 px box (the look and the spacing are unchanged) with an invisible overlay that
 * makes it 44 px tall (UXF-36, R-157). Only taller: the dots sit 24 px apart, so a wider overlay would cover the
 * neighbouring dot.
 */
export const CAROUSEL_DOT_CLASS =
  "group/dot relative inline-flex size-6 items-center justify-center rounded-full after:absolute after:-inset-y-2.5 after:inset-x-0 after:content-['']";
/** The plain 24 px box, for dots that may wrap onto several rows (rows sit 24 px apart: an overlay would overlap the next row). */
const CAROUSEL_DOT_BOX_CLASS = "group/dot inline-flex size-6 items-center justify-center rounded-full";
/** How many 24 px dots always fit one row of a 360 px phone beside the page padding (UXF-36 review L4). */
export const DOTS_IN_ONE_ROW = 10;
/**
 * Whether the track is a keyboard stop and a «carousel» for a screen reader (UXF2-B6-C, B6-12). A track that fits on
 * screen has nothing to scroll, so it is neither; before it is measured it counts as scrollable, so the static HTML
 * does not change.
 */
export function trackIsScrollable(geometry: CarouselGeometry | null): boolean {
  return geometry?.scrollable !== false;
}
/** `canWrap`: the dots sit in a wrapping row (focus mode); the reviews pager keeps them on one row, so they keep the 44 px overlay. */
export function carouselDotClass(dotCount: number, canWrap: boolean): string {
  if (!canWrap) return CAROUSEL_DOT_CLASS;
  return dotCount <= DOTS_IN_ONE_ROW ? CAROUSEL_DOT_CLASS : CAROUSEL_DOT_BOX_CLASS;
}
export const GRID_PAGER_CLASS =
  "relative grid w-full grid-cols-3 gap-2 p-1.5 sm:grid-cols-4 md:max-h-72 md:grid-cols-6 md:overflow-y-auto [scrollbar-width:thin]";
const GRID_THUMB_BASE =
  "relative aspect-square w-full overflow-hidden rounded-md transition-[translate,scale] duration-200 motion-reduce:transition-none [&_img]:size-full [&_img]:object-cover";
/** A thumbnail; the current one gets a light ring and, where motion is welcome, lifts a little (reduced motion: the ring only). */
export const GRID_THUMB_CLASS = `${GRID_THUMB_BASE} ring-1 ring-border`;
export const GRID_THUMB_ACTIVE_CLASS = `${GRID_THUMB_BASE} ring-2 ring-gold motion-safe:-translate-y-0.5 motion-safe:scale-[1.03]`;

/**
 * The thumbnails of a `single` carousel (plan 46, «Αυτόματη εναλλαγή»): the others are a little faded, and the ring,
 * the fade and the lift glide to the next thumbnail in 300 ms (instant under reduced motion). Separate classes, so
 * the pagers of every carousel without the option keep their markup byte for byte.
 */
const THUMB_GLIDE = "transition-[opacity,box-shadow,translate,scale] duration-300 ease-out motion-reduce:transition-none";
const THUMB_GLIDE_IDLE = `${THUMB_GLIDE} opacity-80 hover:opacity-100`;
const THUMB_SINGLE_CLASS = `${THUMB_CLASS} ${THUMB_GLIDE_IDLE}`;
const THUMB_SINGLE_ACTIVE_CLASS = `${THUMB_ACTIVE_CLASS} ${THUMB_GLIDE}`;
const GRID_THUMB_GLIDE_BASE =
  "relative aspect-square w-full overflow-hidden rounded-md [&_img]:size-full [&_img]:object-cover";
export const GRID_THUMB_SINGLE_CLASS = `${GRID_THUMB_GLIDE_BASE} ${THUMB_GLIDE_IDLE} ring-1 ring-border`;
export const GRID_THUMB_SINGLE_ACTIVE_CLASS = `${GRID_THUMB_GLIDE_BASE} ${THUMB_GLIDE} ring-2 ring-gold motion-safe:-translate-y-0.5 motion-safe:scale-[1.03]`;

/** A row thumbnail's class: ringed when current; gliding between thumbnails in a `single` carousel. */
function rowThumbClass(active: boolean, single: boolean): string {
  if (single) return active ? THUMB_SINGLE_ACTIVE_CLASS : THUMB_SINGLE_CLASS;
  return active ? THUMB_ACTIVE_CLASS : THUMB_CLASS;
}

/** A grid thumbnail's class: ringed and lifted when current; gliding between thumbnails in a `single` carousel. */
function gridThumbClass(active: boolean, single: boolean): string {
  if (single) return active ? GRID_THUMB_SINGLE_ACTIVE_CLASS : GRID_THUMB_SINGLE_CLASS;
  return active ? GRID_THUMB_ACTIVE_CLASS : GRID_THUMB_CLASS;
}

/** Room kept around the current thumbnail when the grid scrolls it into view (its ring and its lift). */
const GRID_REVEAL_MARGIN_PX = 8;

/** The reviews row's arrows with «Εύκολη χρήση»: 48 px, and shown on a touch screen too. */
const EASY_ARROW_CLASS = "size-12 rounded-full aria-disabled:pointer-events-none aria-disabled:opacity-50";

/** Devices with a mouse or a trackpad: only they load the drag / wheel chunk. */
const FINE_POINTER = "(any-pointer: fine)";

export interface CarouselLabels {
  /** The carousel region's accessible name («Patient reviews»). */
  region: string;
  previous: string;
  next: string;
  /** The toggle's name while the carousel is playing («Pause automatic rotation»). */
  pause: string;
  /** … and while it is paused. */
  play: string;
  /** `dots[i]` names the pagination dot (or thumbnail) of page `i` («Go to page 3»); at least one per slide. */
  dots: readonly string[];
}

export interface CarouselProps {
  labels: CarouselLabels;
  perView: CarouselPerView;
  /**
   * Focus mode only: dots (default), one thumbnail button per slide in a row (`thumbs`, the gallery's stage layout)
   * or in a grid (`grid`, the gallery's slideshow layout: the grid is in the server HTML, and a vertical wheel over
   * the track moves the slides).
   */
  pager?: CarouselPager;
  /** The thumbnails, one per slide, in slide order (server-rendered images). Without one per slide the dots stay. */
  thumbs?: readonly ReactNode[];
  /** Advance one page every ~5.6 s, with a pause button. Off unless asked for (the reviews strip asks). */
  autoplay?: boolean;
  /** RS-UI-C01 «Εύκολη χρήση», the reviews row only: 48 px arrows on every screen, a «3 / 12» count in place of the
   * dots and the pause button with this word. Absent = today's controls. */
  easy?: { pause: string; play: string };
  /** The gap above the carousel (the reviews strip passes its rhythm's `mt-14` / `mt-10`). */
  className?: string;
  /** The slides, server-rendered: every one is in the HTML before hydration. */
  children: readonly ReactNode[];
}

/* ---- browser state as external stores, so the server render and the first client render agree ---- */
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const subscribeReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const reducedMotionNow = () => window.matchMedia(REDUCED_MOTION).matches;
const subscribeVisibility = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};
const hiddenNow = () => document.visibilityState === "hidden";
const serverFalse = () => false;

/** What holds autoplay still: the pointer over it or down on it, a mouse drag, a finger on it, keyboard focus inside it. */
interface Holds {
  hover: boolean;
  pointer: boolean;
  drag: boolean;
  touch: boolean;
  focus: boolean;
}
const NO_HOLDS: Holds = { hover: false, pointer: false, drag: false, touch: false, focus: false };

const sameGeometry = (a: CarouselGeometry, b: CarouselGeometry) =>
  a.scrollable === b.scrollable && a.perView === b.perView && a.pages === b.pages && a.step === b.step && a.maxScroll === b.maxScroll;

/** Whether a focus event came from the keyboard: a mouse click on a button must not hold autoplay for good. */
function isKeyboardFocus(target: EventTarget): boolean {
  try {
    return (target as Element).matches(":focus-visible");
  } catch {
    return true; // no :focus-visible support: treat every focus as keyboard focus (the safe side)
  }
}

/**
 * A scroll-snap carousel of server-rendered slides (extracted from the reviews carousel, plan 34
 * DESIGN §5.1): once the page is hydrated AND the track really scrolls, previous / next arrows and one
 * pagination dot (or thumbnail) per page appear, plus a play / pause toggle when `autoplay` is on. Swipe
 * is the browser's own touch scroll with snap; on a device with a mouse or trackpad a chunk loaded after
 * hydration (`carousel-pointer.ts`) adds mouse drag-to-scroll (and, for the `grid` pager, the wheel). The
 * arrows are the drag's single-pointer alternative where a mouse is the main pointer (WCAG 2.5.7) and are
 * hidden on a touch screen, where the dots or thumbnails remain; the focused track answers ArrowLeft /
 * ArrowRight (one page), Home and End. With `autoplay` it advances one page every ~5.6 s and wraps to the
 * first; that autoplay stops for a visitor who pauses it, while the pointer is over or down on it, a drag
 * lasts, a finger is on it, keyboard focus is inside it, it is scrolled out of view or the tab is in the
 * background, and it does not exist under `prefers-reduced-motion: reduce` (scrolls are instant then). In the
 * editor's preview it starts paused (`autoplayStartsPlaying`); the arrows, dots and play button still work.
 *
 * `perView="focus"` keeps the same scroll tracking with one slide per page (`focusGeometry`): the
 * active slide is `index === page` — `aria-current`, the ring and the dimming of the others all derive
 * from that one fact — and the controls add 44 px arrows and a visible «3 / 12» counter, a polite live
 * region so a page change is announced (`off` while autoplay turns the pages, `counterLive`). `perView="single"`
 * (plan 46) pages the same way with every slide as wide as the track, so the frame shows exactly one photo; its
 * thumbnails glide (`rowThumbClass`, `gridThumbClass`).
 *
 * Every slide is in the server HTML; nothing here reads the window before an effect runs, so hydration
 * matches. A client component that server sections render with server-rendered children.
 */
export function Carousel({ labels, perView, pager = "dots", thumbs, autoplay = false, easy, className, children }: CarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const geometryRef = useRef<CarouselGeometry | null>(null);
  /** The page a programmatic scroll is heading for: scroll events on the way do not move the dots. */
  const pendingRef = useRef<{ page: number; until: number } | null>(null);
  const editorSurface = useEditorSurface();
  // What a screen reader calls the region and each slide, in the page's language (SITE-007).
  const tCarousel = useTranslations("carousel");
  const [geometry, setGeometry] = useState<CarouselGeometry | null>(null);
  const [page, setPage] = useState(0);
  const [playing, setPlaying] = useState(() => autoplayStartsPlaying(editorSurface));
  const [holds, setHolds] = useState<Holds>(NO_HOLDS);
  const [offscreen, setOffscreen] = useState(false);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, reducedMotionNow, serverFalse);
  const hidden = useSyncExternalStore(subscribeVisibility, hiddenNow, serverFalse);
  // `single` pages exactly like `focus` (one slide per page); only its slides and thumbnails look different.
  const focus = pagesOneSlide(perView);
  const single = perView === "single";
  const total = children.length;
  // The slideshow's thumbnail grid: focus mode, at least two slides, one thumbnail for each.
  const grid = focus && pager === "grid" && total > 1 && (thumbs?.length ?? 0) >= total;

  const hold = useCallback((key: keyof Holds, on: boolean) => {
    setHolds((current) => (current[key] === on ? current : { ...current, [key]: on }));
  }, []);

  // Measure the layout (ResizeObserver, no hard-coded breakpoints) and follow the scroll position.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let frame = 0;

    const syncPage = () => {
      const current = geometryRef.current;
      if (!current) return;
      const nearest = nearestPage(track.scrollLeft, pageTargets(current));
      const pending = pendingRef.current;
      if (pending) {
        if (nearest !== pending.page && performance.now() < pending.until) return;
        pendingRef.current = null;
      }
      setPage(nearest);
    };
    const measure = () => {
      const [first, second] = Array.from(track.children) as HTMLElement[];
      const metrics = {
        slides: track.children.length,
        viewport: track.clientWidth,
        scrollWidth: track.scrollWidth,
        slideWidth: first?.offsetWidth ?? 0,
        slideStep: first && second ? second.offsetLeft - first.offsetLeft : 0,
      };
      const next = focus ? focusGeometry(metrics) : carouselGeometry(metrics);
      geometryRef.current = next;
      setGeometry((current) => (current && sameGeometry(current, next) ? current : next));
      syncPage();
    };
    const onScroll = () => {
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          syncPage();
        });
      }
    };
    // A visitor's own scroll (finger, wheel, drag) ends any programmatic one; a wheel turn the slideshow took as a
    // page step (`defaultPrevented`) does not, so the next turn steps on from the page it is heading for.
    const onUserScroll = (event: Event) => {
      if (!event.defaultPrevented) pendingRef.current = null;
    };

    track.addEventListener("scroll", onScroll, { passive: true });
    for (const type of ["pointerdown", "touchstart", "wheel"]) track.addEventListener(type, onUserScroll, { passive: true });
    let observer: ResizeObserver | null = null;
    let fallback = 0;
    if (typeof ResizeObserver === "undefined") {
      fallback = requestAnimationFrame(measure);
      window.addEventListener("resize", measure);
    } else {
      observer = new ResizeObserver(measure); // its first callback is the initial measurement
      observer.observe(track);
    }
    return () => {
      track.removeEventListener("scroll", onScroll);
      for (const type of ["pointerdown", "touchstart", "wheel"]) track.removeEventListener(type, onUserScroll);
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(fallback);
    };
  }, [total, focus]);

  const goToPage = useCallback((target: number) => {
    const track = trackRef.current;
    const current = geometryRef.current;
    if (!track || !current || current.pages < 1) return;
    const next = Math.min(Math.max(target, 0), current.pages - 1);
    pendingRef.current = { page: next, until: performance.now() + 1200 };
    setPage(next);
    track.scrollTo({ left: pageTargets(current)[next], behavior: window.matchMedia(REDUCED_MOTION).matches ? "auto" : "smooth" });
  }, []);

  // Mouse drag (and the slideshow's wheel) from a chunk fetched after hydration, only where there is a fine pointer:
  // a phone never downloads it, and no page's first load carries it.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || !window.matchMedia(FINE_POINTER).matches) return;
    let detach: (() => void) | undefined;
    let live = true;
    import("./carousel-pointer")
      .then(({ attachCarouselPointer }) => {
        if (!live) return;
        detach = attachCarouselPointer(track, {
          enabled: () => geometryRef.current?.scrollable === true,
          settle: (direction) => {
            const current = geometryRef.current;
            if (!current) return;
            const from = pendingRef.current?.page ?? nearestPage(track.scrollLeft, pageTargets(current));
            goToPage(from + direction);
          },
          hold: (on) => hold("drag", on),
          wheel: grid,
        });
      })
      .catch(() => undefined); // offline or a failed download: swipe, the arrows, the dots and the keys remain
    return () => {
      live = false;
      detach?.();
    };
  }, [goToPage, hold, grid]);

  // Autoplay (only when asked for): one page per interval, restarted by every page change, none of it under reduced motion.
  const pages = geometry?.pages ?? 0;
  const held = holds.hover || holds.pointer || holds.drag || holds.touch || holds.focus;
  const autoplaying = shouldAutoplay({ playing: autoplay && playing, held, hidden, offscreen, reducedMotion, scrollable: geometry?.scrollable ?? false, pages });

  // While the carousel is scrolled out of view autoplay holds still (audit E-9). The observer only watches; it
  // never blocks scrolling. A browser without IntersectionObserver keeps the old behaviour.
  useEffect(() => {
    const root = rootRef.current;
    if (!autoplay || !root || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting));
    observer.observe(root);
    return () => observer.disconnect();
  }, [autoplay]);

  useEffect(() => {
    if (!autoplaying) return;
    const timer = window.setTimeout(() => goToPage(stepPage(page, pages, 1, true)), CAROUSEL_AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [autoplaying, page, pages, goToPage]);

  // Until measured the controls' row keeps its height (no layout shift); a track that does not scroll drops it.
  const showControls = geometry?.scrollable === true;
  const showThumbs = focus && usesThumbs(pager, thumbs?.length ?? 0, total); // focus: one page per slide

  // The thumbnail row (or grid) scrolls on its own so the current thumbnail stays in view: never the page, never the focus.
  useEffect(() => {
    const row = thumbsRef.current;
    const thumb = row?.children[page] as HTMLElement | undefined;
    if (!row || !thumb) return;
    const behavior = reducedMotion ? "auto" : "smooth";
    if (grid) {
      const metrics = { start: thumb.offsetTop, size: thumb.offsetHeight, viewport: row.clientHeight, scrollSize: row.scrollHeight, current: row.scrollTop };
      const top = revealScroll(metrics, GRID_REVEAL_MARGIN_PX);
      if (Math.abs(row.scrollTop - top) > 1) row.scrollTo({ top, behavior });
      return;
    }
    const left = thumbScrollLeft({ offset: thumb.offsetLeft, width: thumb.offsetWidth, viewport: row.clientWidth, scrollWidth: row.scrollWidth });
    if (Math.abs(row.scrollLeft - left) > 1) row.scrollTo({ left, behavior });
  }, [page, showControls, showThumbs, grid, reducedMotion]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!geometry?.scrollable) return; // not measured yet, or nothing to page through: the browser's own scrolling stays
    const target = pageForKey(event.key, page, geometry.pages, event);
    if (target === null) return;
    event.preventDefault();
    goToPage(target);
  };
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (isKeyboardFocus(event.target)) hold("focus", true);
  };
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hold("focus", false);
  };
  const onPointerEnter = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch") hold("hover", true);
  };
  // Leaving the box also ends a press that was released outside it (no pointerup reaches us then).
  const onPointerLeave = () => setHolds((current) => (current.hover || current.pointer ? { ...current, hover: false, pointer: false } : current));

  const goPrevious = () => page > 0 && goToPage(stepPage(page, pages, -1, false));
  const goNext = () => page < pages - 1 && goToPage(stepPage(page, pages, 1, false));
  // The arrows are the mouse's alternative to dragging (WCAG 2.5.7); a touch screen (coarse main pointer) swipes
  // natively and keeps the dots or thumbnails, so they are hidden there. Outlined in both modes, in the theme's own
  // colours (the reviews row's arrows were outlined before the drag came, and a site's rendered colours must not
  // change on an engine upgrade): 36 px in the reviews row, 44 px in focus mode (WCAG 2.5.5 target size).
  // «Εύκολη χρήση» changes the reviews row only: a gallery in focus mode ignores it.
  const easyRow = focus ? undefined : easy;
  const arrowClass = focus
    ? "size-11 rounded-full aria-disabled:pointer-events-none aria-disabled:opacity-50 pointer-coarse:hidden"
    : "size-9 rounded-full aria-disabled:pointer-events-none aria-disabled:opacity-50 pointer-coarse:hidden";
  const easyArrow = easyRow ? { className: EASY_ARROW_CLASS } : {};
  const previousButton = (
    <Button type="button" variant="outline" size="icon" className={arrowClass} {...easyArrow} aria-label={labels.previous} aria-disabled={page <= 0} onClick={goPrevious}>
      <ChevronLeft aria-hidden="true" />
    </Button>
  );
  const nextButton = (
    <Button type="button" variant="outline" size="icon" className={arrowClass} {...easyArrow} aria-label={labels.next} aria-disabled={page >= pages - 1} onClick={goNext}>
      <ChevronRight aria-hidden="true" />
    </Button>
  );
  const dots = (
    <CarouselDots
      pages={pages}
      page={page}
      dotLabels={labels.dots}
      dotClass={carouselDotClass(pages, Boolean(focus))}
      onSelect={goToPage}
    />
  );

  const toggleButton =
    autoplay && showControls && !reducedMotion ? (
      <Button
        type="button"
        variant="ghost"
        size={easyRow ? "default" : "icon"}
        className={easyRow ? "h-12 gap-2 rounded-full px-4" : "size-9 rounded-full"}
        // With «Εύκολη χρήση» the button's visible word is its name, so voice control finds it by that word (WCAG 2.5.3).
        aria-label={easyRow ? undefined : playing ? labels.pause : labels.play}
        onClick={() => setPlaying((current) => !current)}
      >
        {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        {easyRow ? <span>{playing ? easyRow.pause : easyRow.play}</span> : null}
      </Button>
    ) : null;

  let controls: ReactNode;
  if (!showControls) {
    const placeholder = grid ? "grid" : showThumbs ? "thumbs" : "dots";
    const placeholderClass = single ? SINGLE_CONTROLS_PLACEHOLDER_CLASS[placeholder] : CONTROLS_PLACEHOLDER_CLASS[placeholder];
    const reviewsPlaceholderClass = easyRow ? "min-h-12" : CONTROLS_PLACEHOLDER_CLASS.reviews;
    controls = <div className={focus ? placeholderClass : reviewsPlaceholderClass} />;
  } else if (easyRow) {
    controls = (
      <div className="flex min-h-12 flex-wrap items-center justify-center gap-3">
        {previousButton}
        <span aria-live={counterLive(autoplaying)} className="min-w-16 text-center text-sm text-muted-foreground tabular-nums">
          {counterText(page, pages)}
        </span>
        {nextButton}
      </div>
    );
  } else if (!focus) {
    controls = (
      <div className="flex min-h-9 flex-wrap items-center justify-center gap-2">
        {previousButton}
        <div className="flex items-center">{dots}</div>
        {nextButton}
      </div>
    );
  } else {
    const lower = showThumbs ? (
      <CarouselThumbRow
        thumbs={thumbs}
        pages={pages}
        page={page}
        dotLabels={labels.dots}
        rowRef={thumbsRef}
        thumbClass={(active) => rowThumbClass(active, single)}
        onSelect={goToPage}
      />
    ) : grid ? null : (
      <div className="flex max-w-full flex-wrap items-center justify-center">{dots}</div>
    );
    controls = (
      <CarouselFocusControls
        rowClass={single ? SINGLE_CONTROLS_ROW_CLASS : "flex min-h-11 items-center justify-center gap-3"}
        previousButton={previousButton}
        nextButton={nextButton}
        trailing={single ? toggleButton : null}
        counter={counterText(page, pages)}
        counterLiveMode={counterLive(autoplaying)}
        lower={lower}
      />
    );
  }

  // The slideshow's grid is in the server HTML (no layout shift); its buttons work once hydrated.
  const thumbGrid = grid ? (
    <CarouselThumbGrid
      thumbs={thumbs}
      total={total}
      page={page}
      dotLabels={labels.dots}
      gridRef={thumbsRef}
      gridClass={GRID_PAGER_CLASS}
      thumbClass={(active) => gridThumbClass(active, single)}
      onSelect={goToPage}
    />
  ) : null;

  return (
    <div
      ref={rootRef}
      className={className}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onPointerDown={() => hold("pointer", true)}
      onPointerUp={() => hold("pointer", false)}
      onPointerCancel={() => hold("pointer", false)}
      onTouchStart={() => hold("touch", true)}
      onTouchEnd={() => hold("touch", false)}
      onTouchCancel={() => hold("touch", false)}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      <div
        ref={trackRef}
        role="region"
        aria-roledescription={trackIsScrollable(geometry) ? tCarousel("roleCarousel") : undefined}
        aria-label={labels.region}
        tabIndex={trackIsScrollable(geometry) ? 0 : undefined}
        onKeyDown={onKeyDown}
        className={CAROUSEL_TRACK_CLASS[perView]}
      >
        <CarouselSlides
          slides={children}
          page={page}
          perView={perView}
          focus={focus}
          roleDescription={tCarousel("roleSlide")}
        />
      </div>

      {geometry && !geometry.scrollable ? null : (
        <div className={single ? "mt-3 flex flex-col items-center gap-3" : "mt-6 flex flex-col items-center gap-3"}>
          {controls}
          {single ? null : toggleButton}
          {thumbGrid}
        </div>
      )}
    </div>
  );
}
