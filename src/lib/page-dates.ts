/**
 * Accurate sitemap `<lastmod>` dates (SEO-15): a small ledger in the site's repository, `content/page-dates.json`,
 * of a hash of each page's own content and the day that hash last changed.
 *
 * Why a ledger: nothing in `content.json` says when a page changed, and the build clock is wrong for it (a
 * `<lastmod>` that moves on every build is worse than none: crawlers use it to decide what to fetch again, and
 * Google ignores a field that is not consistently accurate). So the editor, at every publish, hashes each page's own
 * inputs and gives a page whose hash changed the publish day (`updatePageDates`); the build prints a date only for a
 * page whose current hash is the ledger's (`pageLastModified`), so a ledger the build's content has outrun says nothing
 * rather than something wrong. No ledger, no `<lastmod>`: exactly today's sitemap.
 *
 * What a page's own inputs are: its sections (a shared block resolved), its SEO texts, and the slices of the document
 * those sections draw (`SECTION_DATA`; a section type not listed there draws everything, so an unknown one can only
 * make a date too new, never too old). The header, the footer and the menu are left out: they change every page's
 * picture but not its content. A service page's inputs are its own entry, the cards of the other services it lists and
 * the facts of its booking panel; the cards (name, description, photo…) are also an input of the pages that draw the
 * `services` section, so editing a service's name moves the home page's date, editing its `body` moves only its own.
 *
 * Pure and React-free (the editor's publish and the sitemap route both use it).
 */
import { createHash } from "node:crypto";
import { resolveSectionEntry } from "@/lib/content-resolve";
import type { Content, DoctorContent } from "@/lib/schema";
import { servicePagesEnabled } from "@/lib/service-pages";

/** The ledger's place in the site's repository (and in the working copy of a publish). */
export const PAGE_DATES_PATH = "content/page-dates.json";

/** The ledger's format; a ledger of another version is read as none. */
const PAGE_DATES_VERSION = 1;

/** One page: the hash of its own content and the day it last changed (`null` = not known: the page was there when the ledger began). */
interface PageDate {
  readonly hash: string;
  readonly date: string | null;
}

/** The ledger, by page key — `RoutablePage.slug` as the sitemap lists it: `home`, `contact`, `services/rezum`. */
export interface PageDates {
  readonly version: typeof PAGE_DATES_VERSION;
  readonly pages: Readonly<Record<string, PageDate>>;
}

/** The parts of the document a section can draw besides its own props. */
type Slice = "practice" | "serviceCards" | "contact" | "presence" | "identity" | "reviews" | "forms";

const ALL_SLICES: readonly Slice[] = ["practice", "serviceCards", "contact", "presence", "identity", "reviews", "forms"];

/**
 * The slices each section type draws (`src/components/sections/registry/`). Listed: the types whose data is known.
 * Any other type — a «Σύνθεση» tree, a freeform section, a hero, a type added later — counts as drawing all of them.
 */
const SECTION_DATA: Readonly<Record<string, readonly Slice[]>> = {
  services: ["serviceCards"],
  cv: ["practice"],
  credentials: ["practice"],
  expertise: ["practice"],
  insurance: ["practice"],
  "contact-details": ["contact", "presence"],
  "map-embed": ["contact", "presence"],
  "presence-links": ["presence"],
  prose: [],
  legal: [],
  faq: [],
  steps: [],
  "photo-gallery": [],
};

/** The date format of a ledger (a `<lastmod>` accepts it as it is). */
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** `value` as JSON with every object's keys sorted: the same hash whatever order a document lists its keys in. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

const hashOf = (value: unknown): string => createHash("sha256").update(stableJson(value)).digest("hex").slice(0, 16);

/** What a service's card shows (the home page's and the hub's `services` section, a service page's «other services»). */
function serviceCard(service: DoctorContent["practice"]["services"][number]): unknown {
  const { slug, name, description, duration, icon, image, imageAlt, group } = service;
  return { slug, name, description, duration, icon, image, imageAlt, group };
}

/** The document's part named by `slice`. */
function sliceOf(content: Content, slice: Slice): unknown {
  switch (slice) {
    case "practice": {
      const { services: _services, ...rest } = content.practice;
      return rest;
    }
    case "serviceCards":
      return content.practice.services.map(serviceCard);
    case "contact":
      return content.contact;
    case "presence":
      return content.presence;
    case "identity":
      return { name: content.identity.name, seoSiteName: content.identity.seoSiteName, logo: content.identity.logo };
    case "reviews":
      return { rating: content.rating, reviewsPage: content.pages.find((page) => page.slug === "reviews")?.sections ?? null };
    case "forms":
      return content.forms;
  }
}

/** The sections a page draws, each as its type and props (a shared block resolved; a hidden one, or one naming no block, left out). */
function drawnSections(content: Content, page: Content["pages"][number]): { type: string; props: unknown }[] {
  const drawn: { type: string; props: unknown }[] = [];
  for (const entry of page.sections) {
    if ("type" in entry && entry.hidden === true) continue;
    if ("$ref" in entry && content.blocks[entry.$ref]?.hidden === true) continue;
    const resolved = resolveSectionEntry(content, entry);
    if (resolved) drawn.push({ type: resolved.type, props: resolved.props });
  }
  return drawn;
}

/** The hash of an ordinary page: its SEO texts and sections, and the slices of the document those sections draw. */
function pageHash(content: Content, page: Content["pages"][number]): string {
  const sections = drawnSections(content, page);
  const slices = new Set<Slice>();
  for (const section of sections) for (const slice of SECTION_DATA[section.type] ?? ALL_SLICES) slices.add(slice);
  const data = Object.fromEntries([...slices].map((slice) => [slice, sliceOf(content, slice)]));
  return hashOf({ seo: page.seo, sections, data });
}

/** The hash of a service's page: its whole entry, the other services' cards, and what its booking panel and note show. */
function servicePageHash(content: Content, index: number): string {
  const { header, serviceNote } = content.site;
  return hashOf({
    service: content.practice.services[index],
    cards: sliceOf(content, "serviceCards"),
    phone: content.contact.phone,
    cta: header.cta,
    serviceNote,
  });
}

/**
 * The hash of every page the site serves, by page key: each enabled page (`home`, `contact`…) and, on a site that has
 * service pages, `services/<slug>`. A page that is not served has none.
 */
export function pageHashes(content: Content): Record<string, string> {
  const hashes: Record<string, string> = {};
  for (const page of content.pages) {
    if (page.enabled !== false) hashes[page.slug] = pageHash(content, page);
  }
  if (servicePagesEnabled(content.vertical, content.practice.services.length)) {
    content.practice.services.forEach((service, index) => {
      hashes[`services/${service.slug}`] = servicePageHash(content, index);
    });
  }
  return hashes;
}

/** `raw` as a ledger, or `null` when it is none: not an object of this version, or a page that is no `{hash, date}`. */
export function parsePageDates(raw: unknown): PageDates | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { version, pages } = raw as { version?: unknown; pages?: unknown };
  if (version !== PAGE_DATES_VERSION || typeof pages !== "object" || pages === null) return null;
  const read: Record<string, PageDate> = {};
  for (const [key, value] of Object.entries(pages)) {
    const { hash, date } = (value ?? {}) as { hash?: unknown; date?: unknown };
    if (typeof hash !== "string" || hash === "") return null;
    if (date !== null && !(typeof date === "string" && DATE_PATTERN.test(date))) return null;
    read[key] = { hash, date };
  }
  return { version: PAGE_DATES_VERSION, pages: read };
}

/**
 * The ledger after a publish of `content` on the day `today` (`YYYY-MM-DD`): a page whose hash changed has `today`, a
 * page whose hash did not keeps its date, a page new to an existing ledger has `today`, and a page the site no longer
 * serves is dropped. With no ledger yet (`previous` null) every page is recorded with no date: nothing is known about
 * when they last changed, so the sitemap says nothing about them until they do.
 */
export function updatePageDates(previous: PageDates | null, content: Content, today: string): PageDates {
  const pages: Record<string, PageDate> = {};
  for (const [key, hash] of Object.entries(pageHashes(content))) {
    const before = previous?.pages[key];
    if (!previous) pages[key] = { hash, date: null };
    else if (!before) pages[key] = { hash, date: today };
    else pages[key] = before.hash === hash ? before : { hash, date: today };
  }
  return { version: PAGE_DATES_VERSION, pages };
}

/**
 * The `<lastmod>` of each page of `content` the ledger can vouch for: its date, for a page whose current hash is the
 * ledger's and whose date is known. A page that changed since the last publish, one the ledger has not seen and one
 * with no known date are left out. `{}` for no ledger.
 */
export function pageLastModified(ledger: PageDates | null, content: Content): Record<string, string> {
  const dates: Record<string, string> = {};
  if (!ledger) return dates;
  for (const [key, hash] of Object.entries(pageHashes(content))) {
    const entry = ledger.pages[key];
    if (entry && entry.hash === hash && entry.date) dates[key] = entry.date;
  }
  return dates;
}

/** The ledger as the file holds it: sorted keys, two-space indent and a final newline, so an unchanged ledger is the same bytes. */
export function serializePageDates(ledger: PageDates): string {
  const pages = Object.fromEntries(Object.keys(ledger.pages).sort().map((key) => [key, ledger.pages[key]]));
  return `${JSON.stringify({ version: ledger.version, pages }, null, 2)}\n`;
}
