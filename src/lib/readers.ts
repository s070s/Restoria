import type { AnnouncementTone } from "@/lib/announcement";
import { mediaUrlWith, resolveSectionEntry, type MediaBases } from "@/lib/content-resolve";
import { withDerivedIdentity } from "@/lib/derived-identity";
import { generatedMediaDimensions } from "@/lib/media-dimensions";
import {
  mergeMediaDimensions,
  type AuthoredMediaDimensions,
  type MediaDimensions,
  type MediaDimensionsMap,
} from "@/lib/media-optimize";
import { identityReaders } from "@/lib/readers-identity";
import { pageReaders } from "@/lib/readers-pages";
import { practiceReaders } from "@/lib/readers-practice";
import { serviceReaders } from "@/lib/readers-services";
import { siteReaders } from "@/lib/readers-site";
import {
  type Content,
  type FeaturedReview,
  type RatingSources,
} from "@/lib/schema";
import type { Locale } from "@/lib/types";


/**
 * Every content getter the site uses, bound to the `Content` it is given
 * (live-preview design §A2, Unit 1). The built site binds it once to the
 * committed `content.json` (`src/lib/content.ts`'s `builtReaders`); the
 * `/admin` live preview binds it to the draft on every edit. Nothing here
 * imports `content.json`, and nothing here is vertical-narrowed at module
 * scope — the `practice.*` getters narrow only when called.
 */
export interface ReaderOptions {
  /** true for the built site (throws on `sample: true` items when indexable),
   *  false for the preview (renders them). */
  assertSample: boolean;
  /** Preview only: media path → object URL for files staged in the editor but
   *  not yet published. Consulted before the `/media/<path>` default. */
  mediaOverrides?: ReadonlyMap<string, string>;
  /** Authored per-file metadata — `content/media/_index.json` (`schema.ts`'s
   *  `MediaIndex`). Only `width`/`height` are read, as the human-owned override
   *  of the decoder's numbers. The built site passes the committed index
   *  (`content.ts`); omitted, only the decoder is consulted. */
  mediaIndex?: AuthoredMediaDimensions;
  /** Build output (`src/generated/media-dimensions.json`), injectable so a test
   *  never depends on whether `prebuild` has run on this machine. Defaults to
   *  the generated file. */
  generatedMediaDimensions?: MediaDimensionsMap;
  /** `Date.now()` for announcement expiry; injectable for tests. */
  now?: () => number;
  /** Local editor preview only (plan 34 DESIGN §3.6): where this site's
   *  `content/media/…` files are served, e.g. `/restoria/sites/<slug>/media/`.
   *  Omitted or null = the `/media/<path>` mirror of the built site. */
  mediaBase?: string | null;
  /** Local editor preview only: where this site's `public/` files are served,
   *  for site-root paths such as the intro video's `/images/video/…`, e.g.
   *  `/restoria/sites/<slug>/public/`. Omitted or null = the path as written. */
  publicBase?: string | null;
  /** Editor preview only (plan 42 phase 4): a «Σύνθεση» marks every drawn part with the stored part it comes
   *  from (`data-part`), so the builder in the preview can select, outline and move it. The site never sets it. */
  partMarks?: boolean;
  /** Sections of content the document does not hold: the published blog posts' bodies (`content/blog/<slug>.json`), read from
   *  disk when the site is built (`content.ts`). A function, called only when the theme stylesheet is made, so a module that
   *  merely imports the built readers reads no file. Only the generated animation stylesheet uses them, so an animation stored
   *  in a post body gets its rules (design 6.2). The preview never sets it. */
  extraSections?: () => readonly unknown[];
}

/* ---- Result shapes. */

/** Aggregate rating (plan 04), or null when the site has none to show. */
export interface RatingInfo {
  average: number;
  count: number;
  /** ISO date the figure was *captured* — a snapshot from a platform, not a
   *  live feed. Rendered as a localized month+year beside the average. */
  asOf: string;
  /** Owner-curated Google reviews with attribution (plan 04 §2/`p04-02`) —
   *  empty until the owner features one in `/admin` (`p04-05`). Callers fall
   *  back to `getTestimonials()`'s quotes while this is empty. */
  featuredReviews: FeaturedReview[];
  /** Each platform's own count and average (plan 36), present only when the document has them. */
  sources?: RatingSources;
}

export interface LegalIdentity {
  legalName: string | null;
  vatNumber: string | null;
  doy: string | null;
  gemi: string | null;
  registeredAddress: string | null;
}

export interface Testimonial {
  quote: string;
  author: string;
  /** Set only when the quote is not in the page's language: an English page whose quote has no English text shows
   * the Greek one, and a screen reader must read it as Greek (`lang="el"`). */
  lang?: Locale;
}

export interface Announcement {
  message: string;
  link: string | null;
  /** Passed through to the client, which owns the expiry decision — see
   *  `getAnnouncement` and `src/lib/announcement.ts`. */
  showUntil: string | null;
  /** The bar's look; `"info"` when the document stores none (plan 34). */
  tone: AnnouncementTone;
  /** Passed through to the client, which hides the bar until that day
   *  (`hasStarted`); null when the document stores none. */
  showFrom: string | null;
}

export interface CvEntryResolved {
  title: string;
  subtitle: string | null;
  period: string | null;
  /** Plan 36: the entry's link (a publication's DOI or PubMed page), a full http(s) URL; unset or null = no link. */
  url?: string | null;
}

/**
 * One `practice.services[]` entry resolved for its own page
 * (`/services/<slug>`), locale-resolved — what `getServicePages()` returns and
 * the service route and its component render. `Practice.services` below stays
 * the card feed.
 */
export interface ServicePage {
  slug: string;
  /** Locale-relative, `/services/<slug>` — the i18n `Link` adds the locale prefix. */
  path: string;
  name: string;
  /** The card text, the page's lead paragraph and the meta-description fallback. */
  description: string;
  /** `body` split on blank lines; `[]` when the service has none. */
  paragraphs: string[];
  duration: number | null;
  /** The hero photo: its `content/media/...` path, the URL to render and its intrinsic size (all null without a photo). */
  image: string | null;
  imageUrl: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  /** "" = decorative. */
  imageAlt: string;
  /** `"free"` (the hero photo is drawn whole, with no frame) or `"plain"` (the framed box without its background fill): `imageFrame`. Absent = framed; set only then, so a site without it gets today's object. */
  imageFrame?: "free" | "plain";
  /** The pictogram for the tinted placeholder panel when there is no photo: the service's `icon`, else the `services` sections' `defaultIcon`. */
  placeholderUrl: string | null;
  /** The owner's overrides; undefined when blank (the route then falls back to name / `serviceMetaDescription`). */
  seo: { title: string | undefined; description: string | undefined };
}

export interface Practice {
  doctorName: string;
  specialty: string;
  credentials: { title: string; year: number | null; institution: string }[];
  services: {
    slug: string;
    name: string;
    description: string;
    duration: number | null;
    icon: string | null;
    /** The service's photo, a `content/media/...` path (plan 34: the `services` section's photo cards). */
    image: string | null;
    /** Alt text of `image`; "" = decorative. */
    imageAlt: string;
    /** `"free"` or `"plain"` only (`imageFrame`, `iconFrame`): that picture is drawn without its frame, or without its frame's background. Set only then. */
    imageFrame?: "free" | "plain";
    iconFrame?: "free" | "plain";
    /** The heading the `services` section lists it under; null = not grouped. */
    group: string | null;
  }[];
  insurance: string[];
  languages: string[];
  registrationNo: string | null;
  expertise: string[];
  cv: {
    education: CvEntryResolved[];
    experience: CvEntryResolved[];
    collaborations: CvEntryResolved[];
    memberships: CvEntryResolved[];
    publications: CvEntryResolved[];
  };
}

/** What every reader group shares: the document, the options, the clock, the media lookups and the page finders. */
export interface ReaderBase {
  content: Content;
  options: ReaderOptions;
  now: () => number;
  mediaUrl: (path: unknown) => string | null;
  mediaDimensions: (path: unknown) => MediaDimensions | null;
  findPage: (slug: string) => Content["pages"][number] | undefined;
  findSection: (pageSlug: string, type: string) => Record<string, unknown> | undefined;
}

/** The shared base of one `createReaders` call: built once, handed to every reader group. */
function readerBase(authored: Content, options: ReaderOptions): ReaderBase {
  // The names an empty `identity.name` / `seoSiteName` derive from the practice (RS-UX-FIX-02); the document stays as written.
  const content = withDerivedIdentity(authored);
  const now = options.now ?? (() => Date.now());

  /** Map a "content/media/..." (or site-root) path to the URL to render — a
   * staged override first (preview), then the local editor's bases when given,
   * else the `/media/<path>` mirror (p16-01) / the path as written. */
  const bases: MediaBases = { mediaBase: options.mediaBase ?? null, publicBase: options.publicBase ?? null };
  const mediaUrl = (path: unknown): string | null => mediaUrlWith(options.mediaOverrides, path, bases);

  const authoredDimensions = options.mediaIndex ?? {};
  const decodedDimensions = options.generatedMediaDimensions ?? generatedMediaDimensions;

  /** The intrinsic pixel size of a "content/media/..." file — what
   * `<ResponsiveImage>` needs to pick variants and to reserve layout space.
   * `src/generated/media-dimensions.json` (written by `prebuild` while it was
   * already decoding every raster) with `_index.json`'s authored corrections
   * layered on top, per field. `null` means "nobody knows this file's size" and
   * every call site must render it as a plain `<img>`, never as an error — an
   * `.svg` (never decoded) and a file staged in the editor since the last build
   * both land there. */
  const mediaDimensions = (path: unknown): MediaDimensions | null =>
    typeof path === "string" && path.length > 0
      ? mergeMediaDimensions(decodedDimensions, authoredDimensions, path)
      : null;

  const findPage = (slug: string) => content.pages.find((p) => p.slug === slug);

  /** The props of the first section of `type` on a page. A hidden one (`hidden: true`, plan 34) is skipped, as
   * `getPage` skips it. */
  function findSection(pageSlug: string, type: string) {
    for (const entry of findPage(pageSlug)?.sections ?? []) {
      if (entry.hidden === true) continue;
      const resolved = resolveSectionEntry(content, entry);
      if (resolved?.type === type) return resolved.props;
    }
    return undefined;
  }

  return { content, options, now, mediaUrl, mediaDimensions, findPage, findSection };
}

export function createReaders(authored: Content, options: ReaderOptions) {
  const base = readerBase(authored, options);
  const { content, mediaUrl, mediaDimensions } = base;
  const { getServicePages, getServiceRoutes, getServicesContext, getCalBookingHref } =
    serviceReaders(base, () => routableSlugSet());
  const { guardSamples, resolveSections, getPage, isPageEnabled, routableSlugSet, getNav, getContent } = pageReaders(
    base,
    getServicePages,
  );
  const {
    getThemeStyleSheet,
    getRating,
    getVertical,
    getPresence,
    getDoctorAnytimeBooking,
    getSite,
    getContact,
    getHoursClosures,
    getAnalyticsConfig,
    getIntegrations,
    getTurnstileSiteKey,
    getFormDefinition,
  } = siteReaders(base);
  const {
    getBlogSettings,
    getBrand,
    getIdentity,
    getLocales,
    getLegalIdentity,
    getSeoSiteName,
    getTestimonials,
    getAnnouncement,
    getSiteActions,
    getMobileBar,
  } = identityReaders(base, guardSamples);
  const { getContactFacts, getPracticeSeo, getPractice } = practiceReaders(base);

  return {
    content,
    mediaUrl,
    mediaDimensions,
    resolveSections,
    getPage,
    isPageEnabled,
    getNav,
    getContent,
    getThemeStyleSheet,
    getRating,
    getVertical,
    getPresence,
    getDoctorAnytimeBooking,
    getSite,
    getContact,
    getHoursClosures,
    getAnalyticsConfig,
    getIntegrations,
    getTurnstileSiteKey,
    getFormDefinition,
    getBlogSettings,
    getBrand,
    getIdentity,
    getLocales,
    getLegalIdentity,
    getSeoSiteName,
    getTestimonials,
    getAnnouncement,
    getSiteActions,
    getMobileBar,
    getContactFacts,
    getPracticeSeo,
    getPractice,
    getServicePages,
    getServiceRoutes,
    getServicesContext,
    getCalBookingHref,
    /** `ReaderOptions.partMarks`: the editor preview draws the builder's part marks. */
    partMarks: options.partMarks === true,
  };
}

export type Readers = ReturnType<typeof createReaders>;

/** The shape `getContactFacts()` returns — named so callers (`json-ld.tsx`,
 * the preview's components) import it instead of spelling out `ReturnType`. */
export type ContactFacts = ReturnType<Readers["getContactFacts"]>;
