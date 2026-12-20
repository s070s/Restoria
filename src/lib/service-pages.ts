/**
 * The pure rules behind per-service pages (`/services/<slug>`, plan 33).
 *
 * Content-free and React-free on purpose: the schema, the readers, the route,
 * the build scripts and the editor all import it, so it may import nothing
 * but types, the pure `seo-lengths` constants and the pure rich text rules.
 */
import type { FaqEntry } from "@/lib/faq";
import { parseRichParagraph, richPlainText, splitParagraphs } from "@/lib/rich-text";
import { META_DESCRIPTION_MAX } from "@/lib/seo-lengths";
import { isWindowsSafeName } from "@/lib/windows-names";

/**
 * The URL prefix of every service page — and the path of the OPTIONAL hub page (`pages[services]`, an ordinary
 * section-built page): the doctor site has none, the engine example keeps one to show both.
 */
export const SERVICES_BASE = "/services";

/**
 * The single static param the route emits when there is no service to render
 * (a doctor document without services): the export
 * refuses an empty `generateStaticParams`, so the page exists and calls
 * `notFound()`, and the build's prune step deletes its output. Cannot collide
 * with a real slug: `SERVICE_SLUG_PATTERN` allows no underscore.
 */
export const SERVICE_PLACEHOLDER_SLUG = "__no-services__";

/**
 * A service's URL segment: lowercase latin letters and digits separated by
 * single hyphens. `practice.services[].slug` (schema.ts), the editor's slug
 * warning and every script share this ONE pattern so they cannot disagree.
 * No `g`/`y` flag on purpose: `.test()` on a shared regex that has one is
 * stateful.
 */
export const SERVICE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Whether `slug` is a service address the schema accepts: the shape above, and no Windows device name (`aux`, `com1` …). */
export const isServiceSlug = (slug: string): boolean => SERVICE_SLUG_PATTERN.test(slug) && isWindowsSafeName(slug);

/** Locale-relative path of a service's page — the i18n `Link` adds the locale prefix. */
export const servicePath = (slug: string): string => `${SERVICES_BASE}/${slug}`;

/** A blank line is a paragraph break (the rule lives with the rich text, plan 42); kept here for its importers. */
export { splitParagraphs };

/**
 * The page's `<meta name="description">`: `seo.description` when the owner
 * wrote one; else the card text plus the body, whitespace-collapsed and cut
 * at a word boundary to at most 160 characters with an ellipsis; else
 * `undefined` (no tag, and `seo-checklist` fails the page — an empty
 * description must not ship silently).
 */
export function serviceMetaDescription(
  seo: string | undefined,
  description: string,
  paragraphs: readonly string[],
): string | undefined {
  if (seo && seo.trim()) return seo.trim();
  // The body's words without their rich text marks («**», «[…](…)»): a search snippet shows plain text.
  const text = [description, ...paragraphs.map(richPlainText)].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  if (!text) return undefined;
  const chars = [...text]; // code points: never cut a surrogate pair in half
  if (chars.length <= META_DESCRIPTION_MAX) return text;
  const cut = chars.slice(0, META_DESCRIPTION_MAX - 1).join("");
  const at = cut.lastIndexOf(" ");
  // Cut at the last space, unless that would throw away most of the text (one very long word).
  return (at > 80 ? cut.slice(0, at) : cut).replace(/[\s,;:.–-]+$/u, "") + "…";
}

/**
 * `generateStaticParams` for `services/[service]` (locale-free: the locale
 * layout expands it once per locale, exactly like `blog/[slug]`). Never
 * empty — see `SERVICE_PLACEHOLDER_SLUG`.
 */
export const serviceStaticParams = (slugs: readonly string[]): { service: string }[] =>
  slugs.length === 0 ? [{ service: SERVICE_PLACEHOLDER_SLUG }] : slugs.map((service) => ({ service }));

/**
 * Service pages exist iff the document is a doctor's and lists at least one
 * service — nothing else. The `services` page (the "hub") plays no part: the
 * doctor site has none (its menu's Services entry is a non-link parent whose
 * children are the service pages), the engine example keeps one, and either
 * way every service page is built. Only the breadcrumb differs
 * (`readers.getServicesContext().indexHref`).
 */
export const servicePagesEnabled = (vertical: string, serviceCount: number): boolean =>
  vertical === "doctor" && serviceCount > 0;

/**
 * What the build's prune step deletes for the service pages, as slugs in the sense of the generic disabled-page prune
 * (`<locale>/<slug>.html`, `<locale>/<slug>.txt` and the `<locale>/<slug>/` directory, recursively).
 * `remove`: slugs to delete. `keepDirs`: slugs (listed in `remove`, or in the generic disabled-page list) whose
 * DIRECTORY must survive: only their .html/.txt go.
 * Service pages exist iff servicePagesEnabled(vertical, serviceCount); the hub page (`services`) is optional.
 *   pages exist, hub routable      -> { remove: [], keepDirs: [] }
 *   pages exist, hub NOT routable  -> { remove: ["services"], keepDirs: ["services"] }   // services.html + services.txt only; services/<slug> pages stay
 *   no pages, hub routable         -> { remove: ["services/__no-services__"], keepDirs: [] }
 *   no pages, hub NOT routable     -> { remove: ["services"], keepDirs: [] }             // the whole subtree
 */
export const servicePruneSlugs = (o: {
  vertical: string;
  serviceCount: number;
  hubRoutable: boolean;
}): { remove: string[]; keepDirs: string[] } => {
  if (servicePagesEnabled(o.vertical, o.serviceCount)) {
    return o.hubRoutable ? { remove: [], keepDirs: [] } : { remove: ["services"], keepDirs: ["services"] };
  }
  return o.hubRoutable
    ? { remove: [`services/${SERVICE_PLACEHOLDER_SLUG}`], keepDirs: [] }
    : { remove: ["services"], keepDirs: [] };
};

/**
 * The `n` services that follow `slug` in list order, wrapping around, never
 * `slug` itself. `[]` for an unknown slug, a list of fewer than two, or
 * `n < 1`.
 */
export function relatedServices<T extends { slug: string }>(all: readonly T[], slug: string, n: number): T[] {
  const at = all.findIndex((s) => s.slug === slug);
  if (at < 0 || all.length < 2 || n < 1) return [];
  const count = Math.min(n, all.length - 1);
  return Array.from({ length: count }, (_, i) => all[(at + 1 + i) % all.length]);
}

/**
 * The services a page lists under «Άλλες υπηρεσίες» (plan 36 WP3): the owner's curated `related` slugs in their
 * order — unknown slugs, the service itself and repeats skipped, and not capped — or, when that leaves none,
 * today's `relatedServices(all, slug, n)`.
 */
export function curatedRelatedServices<T extends { slug: string }>(
  all: readonly T[],
  slug: string,
  curated: readonly string[],
  n: number,
): T[] {
  const bySlug = new Map(all.map((service) => [service.slug, service]));
  const picked: T[] = [];
  for (const wanted of curated) {
    const match = bySlug.get(wanted);
    if (!match || wanted === slug || picked.includes(match)) continue;
    picked.push(match);
  }
  if (picked.length > 0) return picked;
  return relatedServices(all, slug, n);
}

/** A table of contents is drawn only from this many titled parts: for one or two it is noise. */
export const SERVICE_TOC_MIN_SECTIONS = 3;

/** The anchor of a service page's titled part, for its table of contents ("service-part-1", 1-based). */
export const serviceSectionId = (index: number): string => `service-part-${index + 1}`;

/** RS-UI-C15 «Σε αυτή τη σελίδα» (`site.easyUse`): at most this many links, and from `SERVICE_TOC_MIN_SECTIONS` headings. */
const SERVICE_CONTENTS_MAX = 6;

/** The anchor of a sub-heading of a service page's long text ("service-text-1", 1-based, in page order). */
export const serviceTextHeadingId = (ordinal: number): string => `service-text-${ordinal}`;

export interface ServiceContentsEntry {
  id: string;
  text: string;
}

/**
 * The page's own headings in page order, for «Σε αυτή τη σελίδα»: the long text's sub-headings, the titled parts, then
 * the questions (`faqTitle`, null with none). Under three headings the list is empty; over six it keeps the first six.
 */
export function serviceContents(paragraphs: readonly string[], parts: readonly { heading?: string | null }[], faqTitle: string | null): ServiceContentsEntry[] {
  const entries: ServiceContentsEntry[] = paragraphs
    .filter((paragraph) => parseRichParagraph(paragraph).kind === "subheading")
    .map((paragraph, index) => ({ id: serviceTextHeadingId(index + 1), text: richPlainText(paragraph) }));
  parts.forEach((part, index) => {
    if (part.heading) entries.push({ id: serviceSectionId(index), text: part.heading });
  });
  if (faqTitle) entries.push({ id: "service-faq", text: faqTitle });
  return entries.length < SERVICE_TOC_MIN_SECTIONS ? [] : entries.slice(0, SERVICE_CONTENTS_MAX);
}

/** One titled part of a service page, locale-resolved; `heading` "" = paragraphs with no title (not in the contents). */
export interface ServicePart {
  heading: string;
  paragraphs: string[];
}

/**
 * The procedure-page fields of one service (plan 36 WP0/WP3), locale-resolved for `ServiceDetail`. Every list may be
 * empty and every text null: a service that uses none of them renders exactly as before them.
 */
export interface ServiceExtras {
  parts: ServicePart[];
  faq: FaqEntry[];
  /** `site.serviceNote`, the one-line note under every service page; null = none. */
  note: string | null;
  /** The day the text was last reviewed: the ISO date for `<time dateTime>` and its locale's long form. */
  reviewed: { iso: string; date: string } | null;
  /** Message-catalogue strings for the parts above. */
  labels: { contents: string; faq: string; reviewed: string };
}

/** Below this many words a service page is thin: a publish warning, never a block (plan 36 WP3). */
export const SERVICE_PAGE_MIN_WORDS = 150;

/** Words in `texts`: runs of non-space characters holding at least one letter or digit («—» and «·» are not words). */
export function countWords(texts: readonly (string | null | undefined)[]): number {
  let count = 0;
  for (const text of texts) {
    for (const token of (text ?? "").split(/\s+/)) {
      if (/[\p{L}\p{N}]/u.test(token)) count += 1;
    }
  }
  return count;
}

/**
 * The service pages as navigation children (the header group whose
 * `source` is `"services"`, nav.ts). `label` is already locale-resolved by
 * the caller; `slug` is the route key the active-link check compares.
 */
export const serviceNavChildren = (
  pages: readonly { slug: string; name: string }[],
): { label: string; href: string; slug: string }[] =>
  pages.map((s) => ({ label: s.name, href: servicePath(s.slug), slug: `services/${s.slug}` }));
