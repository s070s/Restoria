import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { ReviewsStrip } from "@/components/home/reviews-strip";
import { renderSection } from "@/components/sections";
import { AboutDoctor } from "@/components/sections/about-doctor";
import { PhotoGallery } from "@/components/sections/photo-gallery";
import { countProp, rhythmProp, sizeProp, stringListProp, textProp } from "@/components/sections/registry/props";
import { REVIEWS_LAYOUTS, resolveReviewLinkStyle, resolveReviewsLayout } from "@/lib/media-layouts";
import { ABOUT_DOCTOR_LAYOUTS, resolveAboutLayout } from "@/lib/people-layouts";
import {
  GALLERY_ASPECTS,
  GALLERY_LAYOUTS,
  mapPhotoGalleryItems,
  resolveGalleryAspect,
  resolveGalleryAutoplay,
  resolveGalleryLayout,
  resolveGalleryLightbox,
  type PhotoGalleryItem,
} from "@/lib/photo-gallery";
import type { RatingInfo, Testimonial } from "@/lib/readers";
import type { FeaturedReview, Presence } from "@/lib/schema";
import type { SectionSizing } from "@/lib/section-size";
import { goldenSections, LOCALES, type GoldenSection } from "@/lib/test-fixtures/golden-sections";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import { AboutDoctorOracle } from "@/lib/test-fixtures/preset-oracles/about-doctor";
import { PhotoGalleryOracle } from "@/lib/test-fixtures/preset-oracles/photo-gallery";
import { ReviewsStripOracle } from "@/lib/test-fixtures/preset-oracles/reviews-strip";
import { resolveTone, SECTION_TONES } from "@/lib/tone";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

await loadLazyComponents();

/*
 * The phase-3 gate for wave D, part 2 (plan 42, DESIGN-PHASES-2-5 §3.3): each family below (`// --- <type>`) drawn
 * from its preset tree by the part renderer must be byte for byte what its old markup drew (the frozen oracles of
 * `test-fixtures/preset-oracles/`) — on every golden page that has one (and that markup must be the committed
 * golden's), and over a sweep of the combinations the goldens never draw. Each pair is compared twice: as the goldens
 * render (static markup) and as a page is served (`renderToString`: text separators, and the ids `useId` gives).
 */

const CATALOGUES = { el, en } as const;
const HEADING_LEVELS = ["h1", "h2"] as const;
/** Unsized, and two «Μέγεθος» choices. */
const SIZES: (SectionSizing | null)[] = [null, { size: "large", phone: "large" }, { size: "small", phone: "normal" }];

/** The two ways a section is drawn: as the goldens render it, and as a page is served. */
const RENDERERS = [renderToStaticMarkup, renderToString] as const;

function render(node: ReactNode, locale: Locale, renderer: (node: ReactNode) => string = renderToStaticMarkup): string {
  const intl = { locale, messages: CATALOGUES[locale], timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderer(createElement(NextIntlClientProvider, intl, node));
}

/** The preset drawing and the oracle are the same bytes in both render modes. */
function assertSame(drawn: ReactNode, oracle: ReactNode, locale: Locale, where: unknown): void {
  for (const renderer of RENDERERS) {
    assert.equal(render(drawn, locale, renderer), render(oracle, locale, renderer), `${JSON.stringify(where)} (${renderer.name})`);
  }
}

/**
 * Every golden section of `type`, drawn by the registry (its preset), equals its old markup (`oracle`) and is the
 * committed golden's markup. Returns how many the ORACLE compared: an oracle returns `null` for a section using an option
 * newer than the old markup, which is then held to its golden only and is not counted (a test that needs the old-markup
 * proof asserts on this count).
 */
function compareGoldenSections(type: string, oracle: (golden: GoldenSection) => ReactNode | null): number {
  const sections = goldenSections(type);
  let compared = 0;
  for (const golden of sections) {
    const position = golden.as === "h1" ? 0 : 1;
    const drawn = renderSection(golden.section, position, golden.locale, golden.readers);
    assert.ok(render(drawn, golden.locale).length > 0, `${golden.where}: the section draws`);
    const old = oracle(golden);
    if (old !== null) {
      assertSame(drawn, old, golden.locale, golden.where);
      compared += 1;
    }
    assert.ok(golden.golden.includes(render(drawn, golden.locale)), `${golden.where}: the section is the golden's markup`);
  }
  return compared;
}

// --- about-doctor ---------------------------------------------------------------------------------------------------

test("about-doctor: every About block of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("about-doctor", ({ section, as, readers }) => {
    const portrait = (section.props.portrait as string | null | undefined) ?? null;
    const dims = readers.mediaDimensions(portrait);
    return createElement(AboutDoctorOracle, {
      layout: resolveAboutLayout(section.props.layout),
      tone: resolveTone(section.props.tone, "surface"),
      kicker: section.props.kicker as string | undefined,
      title: section.props.title as string | undefined,
      body: section.props.body as string | undefined,
      portraitSrc: portrait,
      portraitUrl: readers.mediaUrl(portrait),
      portraitWidth: dims?.width ?? null,
      portraitHeight: dims?.height ?? null,
      portraitAlt: section.props.portraitAlt as string | undefined,
      as,
    });
  });
  assert.ok(compared >= 2, `the goldens draw About blocks (${compared} compared)`);
});

/** The portraits one sweep step has: none, a library photo with its size (variants), one without, a staged file. */
const PORTRAITS: { portraitSrc?: string | null; portraitUrl?: string | null; portraitWidth?: number | null; portraitHeight?: number | null; portraitAlt?: string }[] = [
  {},
  { portraitSrc: null, portraitUrl: null },
  { portraitSrc: "content/media/doctor.jpg", portraitUrl: "/media/doctor.jpg", portraitWidth: 1200, portraitHeight: 1500, portraitAlt: "Ο γιατρός" },
  { portraitSrc: "content/media/doctor.jpg", portraitUrl: "/media/doctor.jpg", portraitWidth: null, portraitHeight: null, portraitAlt: "" },
  { portraitSrc: "content/media/doctor.webp", portraitUrl: "blob:preview/1", portraitWidth: 800, portraitHeight: 600 },
];
/** The kicker and title, taken in turn: unset, blank, both, one alone. */
const ABOUT_WORDS: { kicker?: string; title?: string }[] = [{}, { kicker: "", title: "" }, { kicker: "Ο ιατρός", title: "Δρ. Παπαδόπουλος" }, { title: "Μόνο τίτλος" }, { kicker: "Μόνο ετικέτα" }];
const ABOUT_BODIES: (string | undefined)[] = [
  undefined,
  "",
  "  \n\n   ",
  "Μία παράγραφος.",
  "Πρώτη γραμμή\nδεύτερη γραμμή\n\nΔεύτερη παράγραφος.",
  "### Υπότιτλος\n\n• ένα\n• δύο\n\n3. τρία\n4. τέσσερα\n\nΜε **έντονα**, *πλάγια* και [σύνδεσμο](https://example.com) ή [σελίδα](/contact).",
];

/**
 * The layouts the old block drew: «Μόνο κείμενο» (plan 71) and «Προσωπική ιστορία» (RS-UI-V03) came after it and have their
 * own tests (`people-variants.test.ts`, `look-about-story.test.ts`).
 */
const OLD_ABOUT_LAYOUTS = ABOUT_DOCTOR_LAYOUTS.filter((layout) => layout !== "text-only" && layout !== "story");

test("about-doctor: the preset matches the old block over every layout, tone, portrait, word, bio, heading level and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const layout of OLD_ABOUT_LAYOUTS) {
      for (const tone of SECTION_TONES) {
        for (const portrait of PORTRAITS) {
          for (const body of ABOUT_BODIES) {
            for (const as of [...HEADING_LEVELS, undefined]) {
              const words = ABOUT_WORDS[compared % ABOUT_WORDS.length];
              const props = { ...portrait, ...words, layout, tone, body, as };
              assertSame(createElement(AboutDoctor, props), createElement(AboutDoctorOracle, props), locale, { locale, ...props });
              compared += 1;
            }
          }
        }
      }
    }
  }
  assert.equal(compared, LOCALES.length * OLD_ABOUT_LAYOUTS.length * SECTION_TONES.length * PORTRAITS.length * ABOUT_BODIES.length * 3);
});

// --- photo-gallery --------------------------------------------------------------------------------------------------

test("photo-gallery: every gallery of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  // «Αυτόματη εναλλαγή» (plan 46) came after the old gallery: those galleries are pinned by their own golden.
  const compared = compareGoldenSections("photo-gallery", ({ section, as, readers }) =>
    // The mosaic (RS-UI-S19) is newer than the oracle too: held to its golden only.
    resolveGalleryAutoplay(section.props.autoplay) || resolveGalleryLayout(section.props.layout) === "mosaic" ? null : createElement(PhotoGalleryOracle, {
      kicker: section.props.kicker as string | undefined,
      title: section.props.title as string | undefined,
      intro: section.props.intro as string | undefined,
      aspect: resolveGalleryAspect(section.props.aspect),
      layout: resolveGalleryLayout(section.props.layout),
      lightbox: resolveGalleryLightbox(section.props.lightbox),
      photos: mapPhotoGalleryItems(section.props.photos, readers),
      as,
      size: sizeProp(section.props),
    }),
  );
  assert.ok(compared >= 2, `the goldens draw galleries (${compared} compared)`);
});

/** One photo of the sweep: a library photo with its size (variants), or one without (a plain image). */
function galleryPhoto(n: number, extra: Partial<PhotoGalleryItem> = {}): PhotoGalleryItem {
  const sized = n % 2 === 1;
  return { path: `content/media/gallery/${n}.jpg`, url: `/media/gallery/${n}.jpg`, width: sized ? 1600 : null, height: sized ? 1200 : null, alt: `Φωτογραφία ${n}`, caption: null, ...extra };
}

/** The photo lists one sweep step has: none, one, and four (a decorative one, captions, a staged file). */
const GALLERY_PHOTO_LISTS: PhotoGalleryItem[][] = [
  [],
  [galleryPhoto(1, { caption: "Η αίθουσα αναμονής" })],
  [
    galleryPhoto(1),
    galleryPhoto(2, { alt: "", caption: "Μόνο λεζάντα" }),
    galleryPhoto(3, { alt: "" }),
    galleryPhoto(4, { url: "blob:preview/4", caption: "ΜιαΠολύΜακριάΛέξηΧωρίςΚενάΠουΔενΣπάει" }),
  ],
];
/** The heading words, taken in turn: unset (the title falls back), blank, all three, a title alone. */
const GALLERY_WORDS: { kicker?: string; title?: string; intro?: string }[] = [
  {},
  { kicker: "", title: "", intro: "" },
  { kicker: "Το ιατρείο", title: "Ο χώρος μας", intro: "Μια ματιά στους χώρους." },
  { title: "Μόνο τίτλος" },
];

/** The layouts the old markup drew: 'mosaic' (RS-UI-S19) is newer than the oracle. */
const PRESENT_GALLERY_LAYOUTS = GALLERY_LAYOUTS.filter((layout) => layout !== "mosaic");

test("photo-gallery: the preset matches the old gallery over every layout, aspect, lightbox, size, photo list, heading level and language", () => {
  let compared = 0;
  // Combinations that draw open buttons, the page's priority photo and the variants' <picture>: the sweep is not vacuous.
  let checks = 0;
  for (const locale of LOCALES) {
    for (const layout of PRESENT_GALLERY_LAYOUTS) {
      for (const aspect of GALLERY_ASPECTS) {
        for (const lightbox of [false, true]) {
          for (const size of SIZES) {
            for (const photos of GALLERY_PHOTO_LISTS) {
              for (const as of [...HEADING_LEVELS, undefined]) {
                const words = GALLERY_WORDS[compared % GALLERY_WORDS.length];
                const props = { ...words, layout, aspect, lightbox, size, photos, as };
                const old = createElement(PhotoGalleryOracle, props);
                assertSame(createElement(PhotoGallery, props), old, locale, { locale, ...props });
                const drawn = render(old, locale);
                if (drawn.includes("data-gallery-index") && drawn.includes('fetchPriority="high"') && drawn.includes("<picture")) checks += 1;
                compared += 1;
              }
            }
          }
        }
      }
    }
  }
  assert.ok(checks > 0, "the sweep draws open buttons, a priority photo and variants");
  assert.equal(compared, LOCALES.length * PRESENT_GALLERY_LAYOUTS.length * GALLERY_ASPECTS.length * 2 * SIZES.length * GALLERY_PHOTO_LISTS.length * 3);
});

// --- reviews-strip --------------------------------------------------------------------------------------------------

/** The layouts newer than the oracle: 'single' (RS-UI-S08), 'headline' (RS-UI-S10) and 'list' (RS-UI-C04). */
const NEWER_REVIEWS_LAYOUTS: readonly string[] = ["single", "headline", "list"];
const PRESENT_REVIEWS_LAYOUTS = REVIEWS_LAYOUTS.filter((layout) => !NEWER_REVIEWS_LAYOUTS.includes(layout));

/** The old markup of a golden page's reviews strip: `null` for the card and group links (`linkStyle`, DRK1112, DRK1113) and the newer layouts (RS-UI-S08, RS-UI-S10), newer than the oracle (held to its golden only). */
function reviewsStripOracleOf({ section, as, locale, readers }: GoldenSection): ReactNode | null {
  return resolveReviewLinkStyle(section.props.linkStyle) !== "plain" || NEWER_REVIEWS_LAYOUTS.includes(resolveReviewsLayout(section.props.layout))
    ? null
    : createElement(ReviewsStripOracle, {
        locale,
        rating: readers.getRating(),
        testimonials: readers.getTestimonials(locale),
        presence: readers.getPresence(),
        reviewsRoutable: readers.getNav(locale).routableSlugs.has("reviews"),
        kicker: section.props.kicker as string | undefined,
        title: section.props.title as string | undefined,
        limit: countProp(section.props.limit),
        note: textProp(section.props.note),
        basedOn: textProp(section.props.basedOn),
        cta: textProp(section.props.cta),
        reviewSources: stringListProp(section.props.reviewSources),
        allOn: textProp(section.props.allOn),
        rhythm: rhythmProp(section.props.rhythm),
        layout: resolveReviewsLayout(section.props.layout),
        tone: resolveTone(section.props.tone, "surface"),
        as,
        size: sizeProp(section.props),
      });
}

test("reviews-strip: every strip of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  // Only the strips the oracle compared count: the golden strips with card links are held to their goldens alone.
  let compared = compareGoldenSections("reviews-strip", reviewsStripOracleOf);
  // No golden page has a strip with plain links, so each golden strip is also drawn without its `linkStyle`
  // (the markup every site had before DRK1112) and held to the old markup; the goldens are not changed for that.
  for (const golden of goldenSections("reviews-strip").filter((strip) => !NEWER_REVIEWS_LAYOUTS.includes(resolveReviewsLayout(strip.section.props.layout)))) {
    const { linkStyle: _linkStyle, ...plainProps } = golden.section.props;
    const plain: GoldenSection = { ...golden, section: { ...golden.section, props: plainProps } };
    const old = reviewsStripOracleOf(plain);
    assert.notEqual(old, null, `${golden.where}: a strip without linkStyle has an oracle`);
    assertSame(renderSection(plain.section, plain.as === "h1" ? 0 : 1, plain.locale, plain.readers), old, plain.locale, `${golden.where} (no linkStyle)`);
    compared += 1;
  }
  assert.ok(compared >= 1, `the oracle compared at least one strip (${compared} compared)`);
});

/** `count` featured reviews like dr-deigmatias's: two platforms, long and short quotes, a few gaps (no date, no link). */
function featuredReviews(count: number): FeaturedReview[] {
  return Array.from({ length: count }, (_, index) => ({
    author: index === 3 ? "" : `Α. Β${index}.`,
    stars: 5 - (index % 2),
    text: index % 3 === 0 ? `Εξαιρετικός γιατρός. ${"Πολύ καλή εξυπηρέτηση και σαφείς εξηγήσεις. ".repeat(12)}` : `Άψογος, $& ${index}`,
    originalDate: index % 4 === 2 ? "" : `0${(index % 9) + 1}/2026`,
    source: index % 5 === 4 ? null : index % 2 === 0 ? "Google" : "DoctorAnytime",
    sourceUrl: index % 3 === 1 ? "javascript:alert(1)" : index % 2 === 0 ? "https://g.page/r/x" : "https://www.doctoranytime.gr/d/x",
  }));
}

/** The ratings one sweep step has: none, an average alone (with each platform's own count), 4 and 8 featured reviews. */
const RATINGS: (RatingInfo | null)[] = [
  null,
  { average: 4.86, count: 87, asOf: "2026-07-14", featuredReviews: [], sources: { doctorAnytime: { count: 80, average: 4.9 }, google: { count: 7, average: 4.6 } } },
  { average: 5, count: 12, asOf: "not a date", featuredReviews: featuredReviews(4) },
  { average: 4.9, count: 120, asOf: "2026-09-01", featuredReviews: featuredReviews(8) },
];
const TESTIMONIAL_LISTS: Testimonial[][] = [
  [],
  [
    { quote: "Εξαιρετική εξυπηρέτηση.", author: "Μαρία" },
    { quote: "Greek kept", author: "", lang: "el" },
    { quote: "Τρίτη", author: "Γ." },
    { quote: "Τέταρτη", author: "Δ." },
  ],
];
const LIMITS: (number | undefined)[] = [undefined, 0, 2, 6.7];
const FULL_PRESENCE: Presence = {
  google: "https://g.page/r/x",
  googleMaps: null,
  doctoranytime: "https://www.doctoranytime.gr/d/x",
  xrysosOdigos: null,
  vrisko: "https://www.vrisko.gr/x",
};
/** The words and links, taken in turn: none; a caption, a note and the /reviews link; platform links with and without {platform}. */
const REVIEWS_WORDS: Partial<ComponentProps<typeof ReviewsStripOracle>>[] = [
  {},
  { kicker: "Γνώμες", title: "Τι λένε", basedOn: "με βάση {count} κριτικές ({date})", note: "{doctorAnytime} στο DoctorAnytime · {google} στο Google", cta: "Όλες οι κριτικές" },
  { title: "", basedOn: "  ", note: "", cta: "Όλες", reviewSources: ["google", "doctoranytime", "google", "googleMaps", "nope"], allOn: "Όλες στο {platform}" },
  { kicker: " ", basedOn: "{count} κριτικές", reviewSources: ["doctoranytime", "vrisko"], allOn: "Όλες οι κριτικές" },
  { reviewSources: ["vrisko"], cta: "Όλες" },
];

test("reviews-strip: the preset matches the old strip over every layout, rhythm, rating, quote list, limit, heading level and language, with every tone, size and link", () => {
  let compared = 0;
  let carousels = 0;
  for (const locale of LOCALES) {
    for (const layout of PRESENT_REVIEWS_LAYOUTS) {
      for (const rhythm of ["classic", "compact"] as const) {
        for (const rating of RATINGS) {
          for (const testimonials of TESTIMONIAL_LISTS) {
            for (const limit of LIMITS) {
              for (const as of [...HEADING_LEVELS, undefined]) {
                // Taken in turn: the words and links, the tone, the size, and whether /reviews is a page.
                const words = REVIEWS_WORDS[compared % REVIEWS_WORDS.length];
                const tone = SECTION_TONES[compared % SECTION_TONES.length];
                const size = SIZES[compared % SIZES.length];
                const reviewsRoutable = compared % 4 < 2;
                const props = { ...words, locale, rating, testimonials, presence: FULL_PRESENCE, reviewsRoutable, layout, rhythm, tone, limit, as, size };
                const old = createElement(ReviewsStripOracle, props);
                assertSame(createElement(ReviewsStrip, props), old, locale, { ...props, rating: rating && { ...rating, featuredReviews: rating.featuredReviews.length } });
                if (/role="region" aria-roledescription=/.test(render(old, locale))) carousels += 1;
                compared += 1;
              }
            }
          }
        }
      }
    }
  }
  assert.ok(carousels > 0, "the sweep draws the carousel");
  assert.equal(compared, LOCALES.length * PRESENT_REVIEWS_LAYOUTS.length * 2 * RATINGS.length * TESTIMONIAL_LISTS.length * LIMITS.length * 3);
});
