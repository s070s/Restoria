import type { MedicalSpecialty } from "@/lib/medical-specialty";
import { PRESENCE_PLATFORMS, type PresencePlatform } from "@/lib/presence-platforms";
import type { Content, Presence } from "@/lib/schema";
import type { ContactFacts } from "@/lib/readers";
import type { Locale } from "@/lib/types";

/**
 * The schema.org type each vertical publishes as.
 *
 * Keyed by `Content["vertical"]` so adding a branch to the content union
 * fails to compile until its type is declared here.
 */
export const SCHEMA_TYPE_BY_VERTICAL: Record<Content["vertical"], string> = {
  doctor: "Physician",
};

/**
 * The `@id` fragment each vertical publishes under (plan 20 task 13):
 * `${facts.url}#practice`. A stable `@id` is what lets Google
 * (and anything else consuming this JSON-LD) recognize the same entity
 * across pages instead of treating each page's block as a separate node —
 * every page publishes the same `facts.url`, so every page's `@id` is
 * identical too, by design.
 */
export const ID_SUFFIX_BY_VERTICAL: Record<Content["vertical"], string> = {
  doctor: "practice",
};

/** The `@id` fragment of the doctor's `Person` node: `<url>#doctor`. */
const DOCTOR_ID_SUFFIX = "doctor";

/**
 * Every `presence` platform, and what its URL *is* in schema.org terms.
 *
 * schema.org defines `sameAs` as a page that unambiguously indicates the
 * *identity* of the item, so the test is not "is this a social network?" but
 * "does this URL resolve to a page about this one business and no other?".
 * Each platform below publishes exactly one page per business — a Google
 * Business Profile, a doctoranytime profile, a Χρυσός Οδηγός or Vrisko
 * directory entry — so each one passes, individually.
 *
 * Typed as a total `Record` over the platform list (`PRESENCE_PLATFORMS`) —
 * the same device as `SCHEMA_TYPE_BY_VERTICAL` above. Adding a platform is a
 * compile error until this map classifies it, which is the bug being fixed:
 * `json-ld.tsx` hand-wrote two of the keys into `sameAs` and nothing made that
 * wrong.
 *
 * A flag rather than "every set key is a sameAs", which would be shorter and
 * would reintroduce the hazard: the next presence key might be an affiliate
 * deeplink or a price list, and auto-including it would publish an identity
 * claim the client never made.
 *
 * The published order of `sameAs` is `PRESENCE_PLATFORMS`' order, so the
 * output never depends on the key order a client happens to use in their
 * content.json.
 */
export const PRESENCE_ROLES: Record<PresencePlatform, { readonly sameAs: boolean }> = {
  // Identity references. (doctoranytime takes *bookings* — a
  // ReserveAction, which this builder does not emit; plan 17.)
  google: { sameAs: true },
  googleMaps: { sameAs: true },
  doctoranytime: { sameAs: true },
  xrysosOdigos: { sameAs: true },
  vrisko: { sameAs: true },
};

/** The set `presence` URLs whose platform identifies the business, in `PRESENCE_PLATFORMS` order. */
const sameAsUrls = (presence: Presence) =>
  PRESENCE_PLATFORMS.filter((key) => PRESENCE_ROLES[key].sameAs)
    .map((key) => presence[key])
    .filter((url): url is string => Boolean(url));

/**
 * `sameAs` for a site: the social profiles, then every set `presence` URL
 * whose platform identifies the business.
 *
 * `socials` is taken as the whole object rather than a positional array so
 * that a fourth social key cannot be silently dropped the way five presence
 * keys were — the doctor fork already carries a `linkedin` this repo's
 * three-element array would have missed. Every key under `contact.socials` is
 * by construction a profile of this business, so `Object.values` is safe here
 * in a way it is not for `presence`.
 *
 * Deduplicated: `google` and `googleMaps` are often two links to one place
 * page, and a repeated `sameAs` entry is noise in published data. The short
 * `maps.app.goo.gl` link of the place is dropped when the long `google` URL is
 * set too (SEO-20): both name the one place, and the long one is the page.
 */
export function buildSameAs(
  socials: Record<string, string | null | undefined>,
  presence: Presence,
): string[] {
  const listings = sameAsUrls(presence).filter((url) => !(presence.google && isShortMapsLink(url) && url !== presence.google));
  return [
    ...new Set(
      [...Object.values(socials), ...listings].filter(
        (url): url is string => Boolean(url),
      ),
    ),
  ];
}

/** Google's short link to a place (`https://maps.app.goo.gl/<code>`, the older `goo.gl/maps/<code>`). */
const isShortMapsLink = (url: string): boolean => /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(url);

const DAY_TO_SCHEMA: Record<string, string> = {
  sunday: "Sunday",
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
};

export interface BusinessFacts {
  vertical: Content["vertical"];
  url: string;
  /** The home of the page's language (`<origin>/<locale>`): the WebSite's `url` and `@id`, so each language's WebSite
   *  is a node of its own with its own name and language (SITE-011). Unset: `url`. */
  homeUrl?: string;
  /** The site's root (`<origin>/`), the WebSite's `url` (SEO-21): Google reads its site name from the WebSite of the
   *  domain's root. Both languages' WebSites give it, each with its own `@id`, name and language. Unset: `homeUrl`. */
  rootUrl?: string;
  /** The page's locale: the WebSite's `inLanguage`. */
  locale: Locale;
  name: string;
  /** The site's long name (`identity.seoSiteName`), published as the WebSite's `alternateName` when it differs from `name`. */
  alternateName?: string | null;
  /** The business's name in the site's other language (`identity.name` there), published as `alternateName` when it
   *  differs from `name`: one `@id` carries the Greek name on /el and the English one on /en, so each names the other. */
  otherLanguageName?: string | null;
  telephone: string;
  address: ContactFacts["address"];
  /** The region of the address as the site states it (`contact.address.region`, e.g. «Αττική»). Unset or blank: no
   *  `addressRegion` is declared. */
  addressRegion?: string | null;
  /** The `@id`s of the service pages' `MedicalProcedure` nodes (`serviceProcedureId`), published as `availableService`;
   *  none: no key. */
  procedures?: readonly string[];
  /** The Google Maps page of the place (`presence.google`, else `googleMaps`), published as `hasMap`. */
  hasMap?: string | null;
  /** Absolute URL of a real RASTER photo of the practice (the first gallery photo), listed before the share card in
   *  `image`. `null`/unset: `image` is the share card alone, as before. */
  photo?: string | null;
  /** `null` when the client never supplied coordinates — see `geo` below. */
  coords: { lat: number; lng: number } | null;
  hours: ContactFacts["hours"];
  /** Absolute URL. Already resolved through the same fallback chain as
   * `resolveOgImage` (schema.ts) — this file knows nothing about media
   * paths, so the caller (json-ld.tsx) picks the home card or `identity.logo`
   * before this ever sees it. `null` when the site has none: no `image` key. */
  image: string | null;
  /** Absolute URL of a RASTER logo (`resolveLogoImage()`, share-image.ts), with its size when known.
   *  Omitted when the document has none: an SVG is never published here. */
  logo?: { url: string; width?: number | null; height?: number | null } | null;
  /** Platform profiles the business actually has. */
  sameAs: string[];
  /** Doctor-only: a schema.org `MedicalSpecialty` member, published as its schema.org URL; omitted when unset. */
  medicalSpecialty?: MedicalSpecialty;
  /** Doctor-only: the doctor, published as a `Person` who works for the practice; `jobTitle` is the
   *  visitor-facing specialty text. Omitted when unset. */
  doctor?: DoctorFacts | null;
}

/**
 * Who the doctor is, as the `Person` node publishes it. Everything after `jobTitle` comes from content the site
 * already holds (the portrait, the profiles, the CV's education and memberships, the languages) and is optional:
 * an absent or empty one is left out, never guessed.
 */
export interface DoctorFacts {
  name: string;
  /** The doctor's name in the site's other language, published as `alternateName` when it differs from `name`. */
  alternateName?: string;
  jobTitle?: string;
  /** Absolute URL of a RASTER portrait. */
  image?: string;
  /** The doctor's profiles elsewhere (the site's socials). */
  sameAs?: string[];
  /** Names of the universities of the CV's education. */
  alumniOf?: string[];
  /** Language codes (`practice.languages`), e.g. `el`, `en`. */
  knowsLanguage?: string[];
  /** Names of the associations of the CV's memberships. */
  memberOf?: string[];
}

/** The `@id` of the business node — `<url>#practice` for a doctor. Pages that name the business (a blog post's
 *  author and publisher) build the id here, so the rule has one source. */
export const businessNodeId = (url: string, vertical: Content["vertical"]): string =>
  `${url}#${ID_SUFFIX_BY_VERTICAL[vertical]}`;

const businessId = (facts: BusinessFacts): string => businessNodeId(facts.url, facts.vertical);

/** The `@id` of the doctor's `Person` node — `<url>#doctor`. */
const doctorId = (facts: BusinessFacts): string => `${facts.url}#${DOCTOR_ID_SUFFIX}`;

/** The schema.org URL of an enumeration member, e.g. `https://schema.org/Urologic`: unambiguous for any parser,
 *  where the bare word could be read as free text. */
const schemaOrgMember = (member: string): string => `https://schema.org/${member}`;

/**
 * The business node of the graph: schema.org `Physician` for a doctor.
 *
 * Every optional fact is *omitted* rather than defaulted. Structured data is
 * published to search engines, not merely displayed, so a guessed value is
 * worse than a missing one: an absent `medicalSpecialty` costs a rich-result
 * enhancement, whereas a wrong one is a claim the client never made.
 */
function buildBusinessNode(facts: BusinessFacts): Record<string, unknown> {
  // The real photo first, the generated share card second; a repeated picture once.
  const images = [...new Set([facts.photo, facts.image].filter((url): url is string => Boolean(url)))];
  return {
    // The vertical's own type (Physician) is a LocalBusiness and so an Organization in
    // schema.org; naming the generic types too is redundant for a strict parser, but it says outright
    // what the node is to any tool that only looks for LocalBusiness or Organization.
    "@type": [SCHEMA_TYPE_BY_VERTICAL[facts.vertical], "LocalBusiness", "Organization"],
    "@id": businessId(facts),
    url: facts.url,
    name: facts.name,
    ...(otherName(facts.otherLanguageName, facts.name) ? { alternateName: facts.otherLanguageName } : {}),
    ...(images.length === 1 ? { image: images[0] } : {}),
    ...(images.length > 1 ? { image: images } : {}),
    ...(facts.logo
      ? {
          logo: {
            "@type": "ImageObject",
            url: facts.logo.url,
            ...(facts.logo.width && facts.logo.height ? { width: facts.logo.width, height: facts.logo.height } : {}),
          },
        }
      : {}),
    telephone: facts.telephone,
    address: {
      "@type": "PostalAddress",
      streetAddress: facts.address.street,
      addressLocality: facts.address.area,
      ...(facts.addressRegion?.trim() ? { addressRegion: facts.addressRegion.trim() } : {}),
      postalCode: facts.address.zip,
      addressCountry: "GR",
    },
    // Omitted when unknown. `getContactFacts()` flattens missing coordinates to 0/0,
    // and publishing that would place the business in the Gulf of Guinea.
    ...(facts.coords ? {
      geo: {
        "@type": "GeoCoordinates",
        latitude: facts.coords.lat,
        longitude: facts.coords.lng,
      },
    } : {}),
    // One specification per range, which is how schema.org expresses a split
    // shift: a clinic open 09:00-13:00 and 17:00-20:00 emits two Monday
    // entries rather than one bogus 09:00-20:00 that claims it is open
    // through lunch.
    openingHoursSpecification: facts.hours.flatMap((day) =>
      day.open
        ? day.ranges.map((range) => ({
            "@type": "OpeningHoursSpecification",
            dayOfWeek: DAY_TO_SCHEMA[day.day],
            opens: range.open,
            // schema.org has no 24:00; the last minute of the day says the
            // same thing without tipping over into the next one.
            closes: range.close === "24:00" ? "23:59" : range.close,
          }))
        : [],
    ),
    ...(facts.hasMap ? { hasMap: facts.hasMap } : {}),
    ...(facts.procedures && facts.procedures.length > 0 ? { availableService: facts.procedures.map((id) => ({ "@id": id })) } : {}),
    ...(facts.medicalSpecialty ? { medicalSpecialty: schemaOrgMember(facts.medicalSpecialty) } : {}),
    ...(facts.doctor ? { employee: { "@id": doctorId(facts) } } : {}),
    ...(facts.sameAs.length > 0 ? { sameAs: facts.sameAs } : {}),
  };
}

/**
 * The `WebSite` node: the site in the page's language, published by the business node (by `@id`, so nothing is
 * described twice). `<language home>#website`, the same on every page of one language: one `@id` per language, never
 * one id carrying a different name and language from page to page, or an English node pointing at the Greek home.
 */
function buildWebSiteNode(facts: BusinessFacts): Record<string, unknown> {
  const home = facts.homeUrl ?? facts.url;
  return {
    "@type": "WebSite",
    "@id": `${home}#website`,
    url: facts.rootUrl ?? home,
    name: facts.name,
    // The long form is the alternate name (Google's site-name markup asks for both).
    ...(facts.alternateName && facts.alternateName !== facts.name ? { alternateName: facts.alternateName } : {}),
    inLanguage: facts.locale,
    publisher: { "@id": businessId(facts) },
  };
}

/**
 * The doctor's `Person` node (plan 36 WP1, audit I25): who the practice is, linked both ways — the person
 * `worksFor` the practice and the practice names them as its `employee`, each by `@id`. `<url>#doctor`, the
 * same on every page.
 */
function buildDoctorNode(facts: BusinessFacts, doctor: DoctorFacts): Record<string, unknown> {
  const sameAs = uniqueTexts(doctor.sameAs);
  const alumniOf = uniqueTexts(doctor.alumniOf);
  const knowsLanguage = uniqueTexts(doctor.knowsLanguage);
  const memberOf = uniqueTexts(doctor.memberOf);
  return {
    "@type": "Person",
    "@id": doctorId(facts),
    name: doctor.name,
    ...(otherName(doctor.alternateName, doctor.name) ? { alternateName: doctor.alternateName } : {}),
    ...(doctor.jobTitle ? { jobTitle: doctor.jobTitle } : {}),
    url: facts.url,
    worksFor: { "@id": businessId(facts) },
    ...(doctor.image ? { image: doctor.image } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(alumniOf.length > 0 ? { alumniOf: alumniOf.map((name) => ({ "@type": "CollegeOrUniversity", name })) } : {}),
    ...(knowsLanguage.length > 0 ? { knowsLanguage } : {}),
    ...(memberOf.length > 0 ? { memberOf: memberOf.map((name) => ({ "@type": "Organization", name })) } : {}),
  };
}

/** True when `other` is a name of its own: not empty and not the same as `name`. */
const otherName = (other: string | null | undefined, name: string): boolean => Boolean(other?.trim()) && other?.trim() !== name.trim();

/** The non-empty texts of a list, each once, in order. */
function uniqueTexts(values: readonly string[] | undefined): string[] {
  return [...new Set((values ?? []).map((value) => value.trim()).filter((value) => value !== ""))];
}

/**
 * The JSON-LD of every page: one `@graph` of the business (`Physician`, a `LocalBusiness` and
 * so an `Organization`: one node is both the business and the organization behind it), the
 * `WebSite` it publishes and, for a doctor, the doctor as a `Person`. `@id`s are stable across
 * pages and locales (`<url>#practice`, `<url>#doctor`); the WebSite's is per language (`<language home>#website`).
 * `image` and `logo` are rasters, never an SVG. No rating at all (plan 36 WP1, audit I25): no
 * `AggregateRating` and no `Review` node. A doctor's figures are the site's own claim about itself (Google
 * ignores self-served review markup on a LocalBusiness or Organization), they mix two review platforms into one
 * number, and Greek medical-ethics rules restrict a doctor's own advertising with patient reviews; the rating
 * is still shown on the page.
 */
export function buildBusinessJsonLd(facts: BusinessFacts): {
  "@context": "https://schema.org";
  "@graph": Record<string, unknown>[];
} {
  const graph = [buildBusinessNode(facts), buildWebSiteNode(facts)];
  if (facts.doctor) graph.push(buildDoctorNode(facts, facts.doctor));
  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}
