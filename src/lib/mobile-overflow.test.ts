import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { Children, createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import doctorExample from "../../content/examples/doctor.content.json";
import { ReviewsStrip } from "@/components/home/reviews-strip";
import { Footer } from "@/components/layout/footer";
import { MobileNavPanel } from "@/components/layout/mobile-nav";
import { Navbar } from "@/components/layout/navbar";
import { SiteShell } from "@/components/layout/site-shell";
import { SectionRenderer } from "@/components/sections";
import { DoctorHero } from "@/components/sections/doctor-hero";
import { Sheet } from "@/components/ui/sheet";
import { CAROUSEL_SLIDE_CLASS, CAROUSEL_TRACK_CLASS } from "@/lib/carousel";
import { heroPortraitRecipe } from "@/lib/parts/presets/doctor-hero";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { phoneDisplay } from "@/lib/shop-pure";
import messages from "@/messages/el.json";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";

await loadLazyComponents();

/**
 * Phone-width overflow guard (plan 33, p33-28). Pure: it renders the doctor example's pages and the doctor hero with
 * react-dom/server and reads the class attributes, so it needs no browser. It pins the three mechanisms that made the
 * live doctor site scroll sideways or clip text at 320-393 px (measured on the fork, Manrope 700, 17 px root):
 *  - a heading that is 5xl or larger from the first pixel: «Επικοινωνήστε» is 373.9 px wide at 51 px (text-5xl) and
 *    280.5 px at 38.25 px (text-4xl), inside a 286-359 px box;
 *  - a grid whose columns come only from a breakpoint variant has ONE IMPLICIT `auto` column below it, and an auto
 *    track is at least as wide as its widest item's min-content (a review card: 358.27 px in a 326 px grid);
 *  - a `flex` row of text items (review author + date + source) that cannot wrap: a flex row's min-content is the SUM
 *    of its items' min-contents (79 + 8.5 + 200.8 px), which is what made that card 358 px wide.
 * The featured reviews are a scroll-snap carousel now (a flex track, no grid): the track scrolls inside its own box and
 * each slide is pinned to its basis with `min-w-0 shrink-0` (a flex item is otherwise at least as wide as its content's
 * min-content: the same defect in another layout); the plain testimonial fallback is still a grid with a base column.
 * The browser sweep (snippet M, docs/developer/DEVELOPER-GUIDE/ §10) stays the proof of record; this file stops the classes
 * from coming back. It reads the doctor EXAMPLE, not content/content.json, so it holds on either document.
 */

// NextIntlClientProvider types `children` as required, but react/no-children-prop forbids it in a props literal, so the
// children go in as createElement's third argument and the props are cast.
const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const render = (node: ReactNode) => renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));

/* ---- a tiny tokenizer: renderToStaticMarkup output is well-formed, and React escapes `>` inside attribute values ---- */
interface El {
  tag: string;
  classes: string[];
  parent: El | null;
}
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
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
    const cls = /\sclass="([^"]*)"/.exec(attrs)?.[1] ?? "";
    const el: El = { tag, classes: cls.split(/\s+/).filter(Boolean), parent: stack[stack.length - 1] ?? null };
    all.push(el);
    if (!VOID.has(tag) && !selfClosed) stack.push(el);
  }
  return all;
}
const has = (el: El, ...tokens: string[]) => tokens.every((t) => el.classes.includes(t));
const label = (el: El) => `<${el.tag} class="${el.classes.join(" ")}">`;
const nearest = (el: El, pred: (e: El) => boolean): El | null => {
  for (let p = el.parent; p; p = p.parent) if (pred(p)) return p;
  return null;
};

/** h1/h2 that is text-5xl or larger with no smaller step for phones (a prefixed `sm:text-5xl` is fine). */
const BIG_FROM_ZERO = /^text-(5xl|6xl|7xl|8xl|9xl)$/;
const bigHeadings = (els: El[]) => els.filter((e) => (e.tag === "h1" || e.tag === "h2") && e.classes.some((c) => BIG_FROM_ZERO.test(c))).map(label);
/**
 * A word that is wider than the box breaks instead of overflowing it. The arbitrary-property classes are spelled out from
 * parts on purpose: Tailwind scans test files too, and a whole class of that kind that no component uses would add its
 * rule to every site's stylesheet.
 */
const arbitrary = (property: string, value: string) => `[${property}:${value}]`;
const WRAPPING_CLASSES = ["break-words", arbitrary("overflow-wrap", "break-word"), arbitrary("overflow-wrap", "anywhere")];
const breaksLongWords = (el: El) => WRAPPING_CLASSES.some((c) => el.classes.includes(c));
/** A grid needs a base column track (`grid-cols-1` = minmax(0, 1fr)); with only `md:grid-cols-3` there is one implicit auto column. */
const hasBaseColumns = (el: El) => el.classes.some((c) => /^grid-cols-/.test(c));
/**
 * `flex` ROWS that hold review text (a figcaption, and a flex child of one) must be able to wrap.
 * `flex-col` is exempt: a column stacks its lines, so a child's min-content can never sum across
 * a row and widen the card — the defect this guards against does not exist in that direction.
 */
const nowrapCaptionRows = (els: El[]) =>
  els
    .filter((e) => has(e, "flex") && !has(e, "flex-wrap") && !has(e, "flex-col") && (e.tag === "figcaption" || e.parent?.tag === "figcaption"))
    .map(label);
/**
 * What a review card sits in. Either a grid (the plain testimonial fallback), which needs its base column, or a
 * carousel slide (the featured reviews): a flex item that must be `min-w-0 shrink-0` (otherwise its content's
 * min-content widens it past the viewport, the same defect in another layout) inside a track that is `flex`,
 * `min-w-0` and scrolls on its own (`overflow-x-auto`), so nothing in it can widen the page.
 */
const reviewLayoutDefects = (els: El[]) => {
  const defects = new Set<string>();
  for (const figure of els.filter((e) => e.tag === "figure")) {
    const slide = nearest(figure, (p) => p.classes.includes("snap-start"));
    if (slide) {
      if (!has(slide, "min-w-0", "shrink-0")) defects.add(`${label(slide)}: a slide needs min-w-0 shrink-0`);
      const track = slide.parent;
      if (!track || !has(track, "flex", "min-w-0", "overflow-x-auto")) defects.add(`${track ? label(track) : "no track"}: the track must be a flex, min-w-0, overflow-x-auto row`);
      continue;
    }
    const grid = nearest(figure, (p) => p.classes.includes("grid"));
    if (grid && !hasBaseColumns(grid)) defects.add(`${label(grid)}: the grid needs grid-cols-1`);
  }
  return [...defects];
};

test("the rules themselves: they flag exactly the measured defects and accept the fixes", () => {
  assert.deepEqual(bigHeadings(parse('<h1 class="mt-4 text-5xl md:text-6xl">x</h1>')), ['<h1 class="mt-4 text-5xl md:text-6xl">']);
  assert.equal(bigHeadings(parse('<h2 class="mt-4 text-6xl">x</h2>')).length, 1);
  assert.deepEqual(bigHeadings(parse('<h1 class="mt-4 text-4xl break-words sm:text-5xl md:text-6xl">x</h1><h3 class="text-5xl">y</h3>')), [], "prefixed steps, and h3, are fine");
  const rows = parse('<div class="grid md:grid-cols-3"><div><figure><figcaption class="flex justify-between"><span>a</span><span class="flex gap-1">b</span></figcaption></figure></div></div>');
  assert.equal(nowrapCaptionRows(rows).length, 2, "the figcaption and its flex child");
  assert.equal(reviewLayoutDefects(rows).length, 1);
  const fixed = parse('<div class="grid grid-cols-1 md:grid-cols-3"><div><figure><figcaption class="flex flex-wrap justify-between"><span>a</span><span class="flex flex-wrap gap-1">b</span></figcaption></figure></div></div>');
  assert.equal(nowrapCaptionRows(fixed).length, 0);
  assert.equal(reviewLayoutDefects(fixed).length, 0);
  // the carousel: a slide must be min-w-0 shrink-0 inside a flex, min-w-0, overflow-x-auto track
  const slide = (slideClasses: string, trackClasses: string) => parse(`<div class="${trackClasses}"><div class="${slideClasses}"><figure></figure></div></div>`);
  assert.deepEqual(reviewLayoutDefects(slide("min-w-0 shrink-0 basis-full snap-start", "flex min-w-0 snap-x overflow-x-auto")), []);
  assert.equal(reviewLayoutDefects(slide("shrink-0 basis-full snap-start", "flex min-w-0 overflow-x-auto")).length, 1, "a slide without min-w-0 is as wide as its content's min-content");
  assert.equal(reviewLayoutDefects(slide("min-w-0 basis-full snap-start", "flex min-w-0 overflow-x-auto")).length, 1, "a slide that can shrink is squeezed");
  assert.equal(reviewLayoutDefects(slide("min-w-0 shrink-0 snap-start", "flex overflow-x-auto")).length, 1, "a track without min-w-0");
  assert.equal(reviewLayoutDefects(slide("min-w-0 shrink-0 snap-start", "flex min-w-0")).length, 1, "a track that does not scroll on its own widens the page");
  // void elements and self-closed tags do not swallow the ancestry
  const nested = parse('<div class="grid"><img class="a"/><br><figure class="f"></figure></div>');
  assert.equal(nested.find((e) => e.tag === "figure")?.parent?.tag, "div");
});

/* ---- the doctor example, page by page (SectionRenderer is the registry the routes use) ---- */
const content = parseContent(doctorExample);
const readers = createReaders(content, { assertSample: false });
const pageHtml = (slug: string) => {
  const page = readers.getPage(slug, "el");
  assert.ok(page, `page ${slug}`);
  return render(createElement(SectionRenderer, { sections: page.sections, locale: "el", readers }));
};

test("doctor example: no page has an h1/h2 that is text-5xl or larger from the first pixel", () => {
  const enabled = content.pages.filter((p) => p.enabled);
  assert.ok(enabled.some((p) => p.slug === "home"), "the example has a home page");
  let rendered = 0;
  for (const p of enabled) {
    const html = pageHtml(p.slug);
    if (html === "") continue; // a page the registry does not build (fixed-route fallback)
    rendered++;
    assert.deepEqual(bigHeadings(parse(html)), [], `/${p.slug}: use text-4xl sm:text-5xl md:text-6xl so a 13-letter Greek word fits at 320 px`);
  }
  assert.ok(rendered >= 5, `the sweep must actually render the example's pages (rendered ${rendered})`);
});

test("doctor example: review cards sit in a carousel track that scrolls on its own and their caption rows can wrap", () => {
  const els = parse(pageHtml("home"));
  assert.ok(els.some((e) => e.tag === "figure"), "the home page must render review cards or this test proves nothing (the example has rating.featuredReviews)");
  assert.ok(els.some((e) => e.tag === "figure" && nearest(e, (p) => p.classes.includes("snap-start"))), "the example's featured reviews are carousel slides, or the slide rule is vacuous");
  assert.ok(els.some((e) => e.tag === "figcaption" && e.classes.includes("flex")), "a card must carry the date/source row or the row rule is vacuous");
  assert.deepEqual(reviewLayoutDefects(els), [], "a slide needs min-w-0 shrink-0 and its track flex min-w-0 overflow-x-auto (a card's min-content otherwise widens the page: 358.27 px measured in a 326 px grid)");
  assert.deepEqual(nowrapCaptionRows(els), [], "add flex-wrap (and gap-2 / gap-1) to the caption row and to its date/source group");
});

test("the carousel's track and slide classes: a flex row that scrolls inside itself, slides sized from the gap", () => {
  const track = new Set(CAROUSEL_TRACK_CLASS.reviews.split(/\s+/));
  for (const c of ["flex", "overflow-x-auto", "min-w-0", "snap-x", "snap-mandatory", "overscroll-x-contain"]) assert.ok(track.has(c), `the track needs ${c}`);
  assert.ok(!track.has("grid"), "a grid track has implicit auto columns: the carousel is a flex row that scrolls");
  const slide = new Set(CAROUSEL_SLIDE_CLASS.reviews.split(/\s+/));
  for (const c of ["min-w-0", "shrink-0", "basis-full", "snap-start"]) assert.ok(slide.has(c), `a slide needs ${c}`);
  // 1 slide on a phone, 2 from md, 3 from lg: n slides and n - 1 gaps fill the track exactly
  const gapClass = [...track].find((c) => /^gap-\d+$/.test(c));
  const gapRem = Number(gapClass?.slice(4)) / 4; // Tailwind: gap-8 = 2rem
  assert.ok(gapRem > 0, "the track has a gap-N the slide basis is worked out from");
  for (const [prefix, perView] of [["md", 2], ["lg", 3]] as const) {
    const basis = `${prefix}:basis-[calc((100%-${(perView - 1) * gapRem}rem)/${perView})]`;
    assert.ok(slide.has(basis), `${basis} (${perView} slides + ${perView - 1} gaps of ${gapRem}rem = 100%)`);
  }
});

test("doctor example: the contact page title steps down for phones and breaks a long word instead of overflowing", () => {
  const h1 = parse(pageHtml("contact")).find((e) => e.tag === "h1");
  assert.ok(h1, "the contact page renders an h1");
  assert.ok(has(h1, "text-4xl", "md:text-5xl"), "text-4xl md:text-5xl");
  assert.ok(!has(h1, "md:text-6xl"), "the contact title is not bigger than the other page titles");
  assert.ok(breaksLongWords(h1), "break-words is the last line of defence");
});

test("blog list, category and tag titles take the page-title size, not text-5xl md:text-6xl (AUD-11-b-003)", () => {
  for (const file of ["src/app/[locale]/blog/page.tsx", "src/app/[locale]/blog/taxonomy-archive.tsx"]) {
    const source = readFileSync(resolve(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");
    assert.match(source, /<h1 className=\{SECTION_HEADING_TITLE_CLASS\}>/, `${file}: the h1 uses SECTION_HEADING_TITLE_CLASS`);
    assert.ok(!source.includes("text-5xl md:text-6xl"), `${file}: no text-5xl md:text-6xl`);
  }
});

/* ---- the reviews strip on its own:the compact rhythm is the doctor's, whatever the strip shows ---- */
const strip = (props: Partial<ComponentProps<typeof ReviewsStrip>>) => {
  const rating = readers.getRating();
  assert.ok(rating, "the example has a rating");
  return parse(
    render(
      createElement(ReviewsStrip, {
        locale: "el",
        rating,
        testimonials: [{ quote: "Εξαιρετική εξυπηρέτηση και σαφής ενημέρωση.", author: "Αλέξανδρος Παπάς" }],
        presence: readers.getPresence(),
        reviewsRoutable: false,
        ...props,
      }),
    ),
  );
};

test("reviews strip: featured reviews are a carousel that cannot widen the page, and the compact rhythm's plain testimonials keep the grid's base column", () => {
  // Featured reviews are carousel slides whatever the rhythm; the testimonial fallback is a grid, and the doctor's compact
  // rhythm must pin its column (`grid-cols-1`) without depending on featured reviews, or a doctor with no featured
  // review yet would get an implicit auto column.
  const noFeatured = { rating: { ...readers.getRating()!, featuredReviews: [] } };
  const cases = [
    ["compact, featured reviews", { rhythm: "compact" }, "snap-start"],
    ["compact, testimonials only", { rhythm: "compact", ...noFeatured }, "grid"],
    ["classic, featured reviews", { rhythm: "classic" }, "snap-start"],
  ] as const;
  for (const [name, props, container] of cases) {
    const els = strip(props);
    assert.ok(els.some((e) => e.tag === "figure"), `${name}: the strip must render cards or this test proves nothing`);
    assert.ok(els.some((e) => e.tag === "figure" && nearest(e, (p) => p.classes.includes(container))), `${name}: the cards sit in a ${container} container`);
    assert.deepEqual(reviewLayoutDefects(els), [], name);
    assert.deepEqual(nowrapCaptionRows(els), [], name);
  }
});

/* ---- the doctor hero (the example uses the centred layout after p33-06, but every doctor site can pick either) ---- */
const heroProps = { doctorName: "Ιωάννης Παπαδόπουλος", specialty: "Ουρολόγος", doctorAnytimeUrl: null, hasCalcom: false };

test("split doctor-hero: a phone-size h1 step, a base grid column and a breakable name", () => {
  const els = parse(render(createElement(DoctorHero, { ...heroProps, layout: "split" })));
  const h1 = els.find((e) => e.tag === "h1");
  assert.ok(h1);
  assert.deepEqual(bigHeadings(els), []);
  assert.ok(has(h1, "text-4xl", "sm:text-5xl") && breaksLongWords(h1));
  const grid = nearest(h1, (p) => p.classes.includes("grid"));
  assert.ok(grid && hasBaseColumns(grid), "«Παπαδόπουλος» is 382 px at text-5xl: an implicit auto column would widen to it and the section's overflow-hidden would clip it");
});

test("free split doctor-hero (320, 390 and 768 px): the portrait is a width-capped box of the column, so nothing scrolls sideways", () => {
  // No browser: the box has no fixed width (only `w-full` under a cap), the grid keeps its base column, and the picture
  // is at most the box's width (`max-w-full`), at its own shape. The browser sweep at 320/390/768/1280 px stays the proof of record.
  const portrait = { portraitSrc: "content/media/portrait.png", portraitUrl: "/media/portrait.png", portraitFree: true as const };
  for (const size of [{ portraitWidth: 800, portraitHeight: 1000 }, { portraitWidth: null, portraitHeight: null }]) {
    for (const portraitSize of [undefined, "large"] as const) {
      const els = parse(render(createElement(DoctorHero, { ...heroProps, layout: "split", portraitSize, ...portrait, ...size })));
      const img = els.find((e) => e.tag === "img");
      assert.ok(img, "the portrait is drawn");
      const box = img.parent?.tag === "picture" ? img.parent.parent : img.parent;
      assert.ok(box && has(box, "w-full"), "the box takes the column's width");
      assert.deepEqual(box.classes, heroPortraitRecipe(portraitSize, true, size.portraitWidth !== null).box.split(" "), "the free box is the one drawn");
      for (const el of [box, img]) {
        const fixed = el.classes.filter((c) => /^(?:min-|max-)?w-\[\d+px\]$/.test(c) || /^w-\d+$/.test(c));
        assert.deepEqual(fixed, [], `${label(el)} has no fixed width`);
      }
      const grid = nearest(box, (p) => p.classes.includes("grid"));
      assert.ok(grid && hasBaseColumns(grid), "the grid's base column keeps the portrait from widening the page");
      assert.deepEqual(bigHeadings(els), []);
    }
  }
});

test("centred doctor-hero: the text column can shrink, and the name steps down for phones and wraps", () => {
  const els = parse(render(createElement(DoctorHero, { ...heroProps, layout: "centered" })));
  const h1 = els.find((e) => e.tag === "h1");
  assert.ok(h1);
  assert.deepEqual(bigHeadings(els), []);
  assert.ok(has(h1, "text-4xl", "sm:text-5xl") && breaksLongWords(h1));
  assert.ok(h1.parent && has(h1.parent, "min-w-0"), "a flex column with no min-w-0 refuses to be narrower than its widest word");
});

const LONG_SURNAME = "Δρ. Χατζηκωνσταντινόπουλος";

test("every doctor-hero layout lets a long surname wrap inside the phone column (SECTA-01)", () => {
  // Measured in audit 38: «Δρ. Χατζηκωνσταντινόπουλος» was 489 px wide in the centred and text-only layouts (a flex-col
  // item sizes to its longest word) and clipped or scrolled the page sideways; the split and full-bleed ones fit.
  for (const layout of ["split", "centered", "full-bleed", "text-only"] as const) {
    const els = parse(render(createElement(DoctorHero, { ...heroProps, doctorName: LONG_SURNAME, layout })));
    const h1 = els.find((e) => e.tag === "h1");
    assert.ok(h1, layout);
    assert.deepEqual(bigHeadings(els), [], layout);
    assert.ok(has(h1, "text-4xl", "sm:text-5xl") || has(h1, "text-4xl", "sm:text-5xl", "lg:text-6xl"), `${layout}: a phone-size step`);
    assert.ok(breaksLongWords(h1), `${layout}: a word wider than the column breaks`);
    if (layout === "centered" || layout === "text-only") {
      // The heading is an item of a flex-col, centred column: only a full-width, shrinkable item wraps inside it.
      assert.ok(has(h1, "w-full", "min-w-0"), `${layout}: w-full min-w-0, or the item is as wide as the word`);
      assert.ok(h1.parent && has(h1.parent, "min-w-0", "flex-col"), `${layout}: the column itself can shrink`);
    }
    if (layout === "full-bleed") assert.ok(h1.parent && has(h1.parent, "min-w-0"), "the dark panel can shrink");
  }
});

test("a hero lower on the page keeps the same wrapping classes (SECTA-03 does not undo SECTA-01)", () => {
  for (const layout of ["split", "centered", "full-bleed", "text-only"] as const) {
    const h2 = parse(render(createElement(DoctorHero, { ...heroProps, doctorName: LONG_SURNAME, layout, as: "h2" }))).find((e) => e.tag === "h2");
    assert.ok(h2 && breaksLongWords(h2), layout);
  }
});

/* ---- the site chrome at phone widths (plan 36 WP2): the call icon joined the header row, the call row the sheet ---- */
const PHONE_WIDTHS = [320, 360, 375, 393] as const;
/** The doctor example's root size: `theme.baseFontSize` 106.25% of 16 px, so every rem below is 17 px. */
const DOCTOR_ROOT_PX = (16 * (content.theme.baseFontSize ?? 100)) / 100;
/** Room the classic header must leave for the name: about four capitals at text-2xl. The name may shrink and break
 *  (it never wraps now; a row too full leaves it out, `header-fit.ts`), so this is a floor for legibility. */
const MIN_NAME_ROOM_REM = 6;
/** A generous average glyph width for digits, spaces and lower-case Greek in the site's sans fonts (0.5-0.57em measured). */
const AVERAGE_GLYPH_EM = 0.6;

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
const renderPage = (node: ReactNode) =>
  render(createElement(AppRouterContext.Provider, { value: router as never }, createElement(PathnameContext.Provider, { value: "/el/about" }, node)));

/** The doctor example's own header props, exactly as SiteShell hands them over (SiteShell is a sync, hook-free function). */
const shellNavbarProps = (): ComponentProps<typeof Navbar> => {
  const tree = SiteShell({ readers, locale: "el", analytics: false, children: null }) as ReactElement<{ children?: ReactNode }>;
  const navbar = Children.toArray(tree.props.children).find((child) => (child as ReactElement).type === Navbar) as ReactElement | undefined;
  assert.ok(navbar, "SiteShell renders the Navbar");
  return navbar.props as ComponentProps<typeof Navbar>;
};

/** px of the LAST unprefixed `<prefix>-<n>` class (tailwind-merge keeps the winning one last); 0 when there is none. */
const spacingPx = (el: El, prefix: "size" | "px" | "gap", rootPx: number) => {
  const token = [...el.classes].reverse().find((c) => new RegExp(`^${prefix}-\\d+(\\.\\d+)?$`).test(c));
  return token ? Number(token.slice(prefix.length + 1)) * 0.25 * rootPx : 0;
};
const isShownOnPhones = (el: El) => !el.classes.includes("hidden");
/** The width of a row of controls below 640 px: each visible child is a fixed `size-N` box, plus the row's gaps. */
const controlsWidth = (els: El[], container: El, rootPx: number) => {
  const shown = els.filter((e) => e.parent === container && isShownOnPhones(e));
  for (const child of shown) assert.ok(spacingPx(child, "size", rootPx) > 0, `${label(child)}: a control drawn on phones needs a fixed size-N`);
  const widths = shown.map((child) => spacingPx(child, "size", rootPx));
  return widths.reduce((sum, width) => sum + width, 0) + Math.max(shown.length - 1, 0) * spacingPx(container, "gap", rootPx);
};
const headerRow = (els: El[]) => {
  const row = els.find((e) => e.tag === "div" && e.classes.includes("h-16"));
  assert.ok(row, "the header row");
  return row;
};

test("centred header at 320-393 px: two equal side tracks (hamburger | call icon) and the mark fit, with 44 px targets", () => {
  const props = shellNavbarProps();
  assert.equal(props.mobileLayout, "centered", "the example uses the centred header");
  const els = parse(renderPage(createElement(Navbar, props)));
  const row = headerRow(els);
  const tracks = els.filter((e) => e.parent === row);
  const left = tracks[0];
  const right = tracks[tracks.length - 1];
  const leftWidth = controlsWidth(els, left, DOCTOR_ROOT_PX);
  const rightWidth = controlsWidth(els, right, DOCTOR_ROOT_PX);
  assert.ok(leftWidth >= 44 && rightWidth >= 44, "the hamburger and the call icon are 44 px on phones");
  const mark = els.find((e) => e.tag === "img");
  assert.ok(mark && mark.classes.includes("h-9"), "the mark is h-9 (the example's logo is square)");
  const markWidth = 9 * 0.25 * DOCTOR_ROOT_PX;
  const needed = 2 * spacingPx(row, "px", DOCTOR_ROOT_PX) + 2 * spacingPx(row, "gap", DOCTOR_ROOT_PX) + 2 * Math.max(leftWidth, rightWidth) + markWidth;
  for (const width of PHONE_WIDTHS) assert.ok(needed <= width, `${width} px: the row needs ${needed.toFixed(1)} px`);
});

test("classic header at 320-393 px: name (and logo), call icon and hamburger leave the name room, and the name can shrink", () => {
  const base = shellNavbarProps();
  const cases = [
    ["doctor name beside a logo", { ...base, mobileLayout: "start" as const }, DOCTOR_ROOT_PX],
    ["wordmark only", { ...base, mobileLayout: "start" as const, logoUrl: null }, 16],
  ] as const;
  for (const [name, props, rootPx] of cases) {
    const els = parse(renderPage(createElement(Navbar, props)));
    const row = headerRow(els);
    const children = els.filter((e) => e.parent === row);
    const brand = children[0];
    const right = children[children.length - 1];
    // RS-HEADER-POLISH: the name never breaks and the brand never shrinks; a row too full leaves the name out (logo
    // stays) or, with no logo, draws it at a size that follows the phone's width.
    assert.ok(has(brand, "shrink-0") && !WRAPPING_CLASSES.some((token) => brand.classes.includes(token)), `${name}: the brand link never shrinks or breaks a word`);
    const logo = els.find((e) => e.tag === "img" && e.parent === brand);
    const logoWidth = logo ? 9 * 0.25 * rootPx + spacingPx(brand, "gap", rootPx) : 0;
    const rightWidth = controlsWidth(els, right, rootPx);
    assert.ok(rightWidth >= 44, `${name}: the call icon is drawn on phones`);
    for (const width of PHONE_WIDTHS) {
      const room = width - 2 * spacingPx(row, "px", rootPx) - spacingPx(row, "gap", rootPx) - rightWidth - logoWidth;
      assert.ok(room >= MIN_NAME_ROOM_REM * rootPx, `${name} at ${width} px: ${room.toFixed(1)} px left for the name`);
    }
  }
});

test("RS-HEADER-POLISH: the name never breaks over two lines where the desktop row is (centred from xl, classic from lg)", () => {
  const base = shellNavbarProps();
  const nameClasses = (props: ComponentProps<typeof Navbar>) => {
    const spans = [...renderPage(createElement(Navbar, props)).matchAll(/<span class="([^"]*)"(?: data-header-name="")?>([^<]*)<\/span>/g)];
    const name = spans.filter((span) => span[2] === props.brand.wordmark);
    assert.equal(name.length, 1, "the name is drawn once");
    return name[0][1].split(/\s+/);
  };
  const centered = nameClasses({ ...base, mobileLayout: "centered" });
  assert.ok(centered.includes("xl:not-sr-only") && centered.includes("xl:whitespace-nowrap"), "centred: drawn from xl, and not wrapped there (not-sr-only resets sr-only's nowrap)");
  const classic = nameClasses({ ...base, mobileLayout: "start" });
  assert.ok(classic.includes("whitespace-nowrap") && classic.includes("text-2xl"), "classic with a logo: never wrapped, at any width, at its usual size");
  const wordmarkOnly = nameClasses({ ...base, mobileLayout: "start", logoUrl: null });
  assert.ok(wordmarkOnly.includes("whitespace-nowrap"), "classic, wordmark only: never wrapped, at any width");
  assert.ok(
    wordmarkOnly.includes("text-[clamp(1.1rem,9.14vw_-_0.73rem,1.5rem)]") && !wordmarkOnly.includes("text-2xl"),
    "classic with no logo to fall back to: the size follows a small phone's width, 1.5rem from about 390 px",
  );
  for (const classes of [centered, classic, wordmarkOnly]) assert.ok(!classes.includes("lg:whitespace-nowrap"), "no width-limited nowrap is left");
});

test("RS-HEADER-POLISH: the top bar's name, pages and chips never break over two lines either, and the name steps aside before the row overflows", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/layout/mobile-top-nav.tsx"), "utf8").replace(/\r\n/g, "\n");
  assert.match(source, /NAME_SIZE, nameHidden \|\| nameNever \? "sr-only" : "whitespace-nowrap"\)/);
  assert.match(source, /text-center whitespace-nowrap \$\{LINK_SIZE\}/, "the pages' links and the chips share TOP_LINK");
  assert.match(source, /setNameHidden\(true\)/);
  assert.match(source, /flex h-11 w-11 items-center justify-center/, "the call icon is a 44 px target at every phone width");
});

test("RS-HEADER-POLISH: every text of the header row stays on one line (whitespace-nowrap), at every width", () => {
  const classesOf = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1].split(/\s+/));
  for (const mobileLayout of ["centered", "start"] as const) {
    const html = renderPage(createElement(Navbar, { ...shellNavbarProps(), mobileLayout, showBrandLine: true }));
    const nowrap = (classes: string[]) => classes.includes("whitespace-nowrap");
    const language = classesOf(html, /<div class="([^"]*)" role="group"/g);
    assert.ok(language.length > 0 && language.every(nowrap), `${mobileLayout}: the language switch`);
    const cta = classesOf(html, /<a [^>]*target="_blank"[^>]*class="([^"]*)"/g).concat(classesOf(html, /<a [^>]*class="([^"]*)"[^>]*target="_blank"/g));
    assert.ok(cta.length > 0 && cta.every(nowrap), `${mobileLayout}: the call-to-action button`);
    const menuLabels = classesOf(html, /<(?:a|button) [^>]*class="([^"]*case-menu[^"]*)"/g);
    assert.ok(menuLabels.length >= 4 && menuLabels.every(nowrap), `${mobileLayout}: every top-level menu label, link or group button`);
    const panelLinks = classesOf(html, /<a [^>]*class="(block rounded-md px-3 py-2[^"]*)"/g);
    assert.ok(panelLinks.length > 0 && panelLinks.every(nowrap), `${mobileLayout}: the labels in the drop-down panels`);
    assert.ok(html.includes("max-w-[calc(100vw-3rem)] min-w-56"), `${mobileLayout}: the panel widens to its labels, capped to the viewport`);
  }
  const tagline = classesOf(renderPage(createElement(Navbar, { ...shellNavbarProps(), mobileLayout: "start", showBrandLine: true })), /<span class="([^"]*case-labels[^"]*)"/g);
  assert.ok(tagline.length > 0 && tagline.every((classes) => classes.includes("whitespace-nowrap")), "the tagline under the classic name");
});

test("RS-HEADER-POLISH: the call icon is a 44 px target at every width and holds 32 px of the row from the desktop row on", () => {
  const base = shellNavbarProps();
  const phoneClasses = (props: ComponentProps<typeof Navbar>) => {
    const classes = /<a href="tel:[^"]*" class="([^"]*)"/.exec(renderPage(createElement(Navbar, props)))?.[1];
    assert.ok(classes, "the call icon is drawn");
    return classes.split(/\s+/);
  };
  const centered = phoneClasses({ ...base, mobileLayout: "centered" });
  const classic = phoneClasses({ ...base, mobileLayout: "start" });
  for (const [name, classes, step] of [["centred", centered, "lg"], ["classic", classic, "md"]] as const) {
    assert.ok(classes.includes("size-11"), `${name}: 44 px`);
    assert.ok(!classes.some((token) => /size-\d/.test(token) && token !== "size-11"), `${name}: no smaller size at any width`);
    assert.ok(classes.includes(`${step}:-mx-1.5`), `${name}: the 6 px each side are handed back, so the row's width does not change`);
  }
});

test("menu sheet at 320-393 px: the call row (icon, label, number) fits the classic 75% and the centred 88% sheet", () => {
  const props = shellNavbarProps();
  const phone = props.phone;
  assert.ok(phone.trim(), "the example has a phone");
  const panel = createElement(MobileNavPanel, { items: props.mobileItems, pathname: "/about", brand: props.brand, logoUrl: null, cta: props.cta, phone });
  const els = parse(renderPage(createElement(Sheet, { open: true }, panel)));
  const row = els.find((e) => e.tag === "a" && e.classes.includes("min-h-11") && e.classes.includes("border"));
  assert.ok(row, "the call row");
  const icon = els.find((e) => e.parent === row && e.tag === "svg");
  assert.ok(icon && has(icon, "shrink-0"));
  const numberWidth = phoneDisplay({ phone }).length * AVERAGE_GLYPH_EM * (13 / 16) * DOCTOR_ROOT_PX;
  const fixed = spacingPx(icon, "size", DOCTOR_ROOT_PX) + spacingPx(row, "gap", DOCTOR_ROOT_PX) + 2 * spacingPx(row, "px", DOCTOR_ROOT_PX) + 2;
  for (const [sheet, share, paddingUnits] of [["classic", 0.75, 6], ["centred", 0.88, 4]] as const) {
    for (const width of PHONE_WIDTHS) {
      const inner = width * share - 2 * paddingUnits * 0.25 * DOCTOR_ROOT_PX;
      assert.ok(fixed + numberWidth <= inner, `${sheet} sheet at ${width} px: ${(fixed + numberWidth).toFixed(1)} px in ${inner.toFixed(1)} px`);
    }
  }
});

test("footer at 320 px: a long email address breaks instead of widening the page", () => {
  const html = render(
    createElement(Footer, {
      brand: readers.getBrand("el"),
      blurb: "",
      newsletter: null,
      showLocation: false,
      legalIdentity: null,
      contact: readers.getContactFacts(),
      email: "grammateia.iatreiou.papadopoulou@example-clinic.gr",
      legalLinks: [],
      locale: "el",
    }),
  );
  const email = parse(html).find((e) => e.tag === "span" && e.parent?.tag === "a" && has(e, "break-all"));
  assert.ok(email && has(email, "min-w-0"), "the address is a break-all, min-w-0 span inside its link");
});

test("services accordion at 320-375 px: every grid has a base column, long names and texts break, the text column can shrink", () => {
  const html = render(
    createElement(SectionRenderer, { sections: [{ type: "services", props: { layout: "accordion" } }], locale: "el", readers }),
  );
  const els = parse(html);
  const grids = els.filter((e) => has(e, "grid"));
  assert.ok(grids.length >= 3, "the list, each summary and each panel are grids");
  assert.deepEqual(grids.filter((e) => !hasBaseColumns(e)).map(label), [], "an implicit auto column grows to its widest word");
  const summaries = els.filter((e) => e.tag === "summary");
  assert.ok(summaries.length > 0);
  for (const summary of summaries) {
    // The name's column is minmax(0, 1fr): it gives way to the chevron instead of pushing it off the screen.
    assert.ok(summary.classes.includes("grid-cols-[minmax(0,1fr)_auto]"), label(summary));
  }
  const headings = els.filter((e) => /^h[2-4]$/.test(e.tag) && e.parent?.tag === "summary");
  assert.equal(headings.length, summaries.length, "one heading per row");
  for (const heading of headings) assert.ok(breaksLongWords(heading), label(heading));
  const textColumns = els.filter((e) => has(e, "md:col-span-3"));
  assert.equal(textColumns.length, summaries.length);
  for (const column of textColumns) assert.ok(has(column, "min-w-0"), label(column));
  assert.deepEqual(bigHeadings(els), []);
});
