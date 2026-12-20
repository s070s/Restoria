import { visibleSectionEntries } from "@/lib/content-resolve";
import { LEGAL_SLUGS } from "@/lib/legal-slugs";
import { isEmptyMediaPage, type MediaSocials } from "@/lib/media-items";
import type { Content } from "@/lib/schema";
import { isRouteSlug, ROUTE_PATH, routePath } from "@/lib/seo";

/**
 * The page rules (engine-doctor-parity spec §1.1, §1.3, §1.6, §4.6): which
 * pages of a document a site serves, and the frame each one sits in. One
 * tested module — the site's routes, `/admin/preview`, the sitemap,
 * `seo-checklist`, the prune step and `audit-routes` all call these
 * functions and none carries a rule of its own, so the preview cannot show a
 * page the site does not serve (or the reverse), and a slug with no HTML file
 * is never advertised.
 *
 * Pure and React-free on purpose. The registry's section types come in as an
 * argument (`SECTION_TYPE_SET`, `src/lib/section-types.ts`) rather than an
 * import of the render registry, and a page's sections arrive already
 * RESOLVED — `readers.getPage(slug, locale)?.sections ?? []`, after `$ref`
 * following — so a build script and a route feed the same data through the
 * same functions.
 */

/** Every slug that has a fixed route: `ROUTE_PATH`'s keys, `home` included. */
export const FIXED_ROUTE_SLUGS: readonly string[] = Object.keys(ROUTE_PATH);

/**
 * The legal pages (`legal-slugs.ts`). Built from their sections like every other page, they get
 * the narrow reading frame of `pageFrameClass`.
 */
export { LEGAL_SLUGS };

/**
 * The one throwaway `[slug]` segment `src/app/[locale]/[slug]/page.tsx`
 * returns from `generateStaticParams` when a document has no section-built
 * page without a fixed route: `output: "export"` hard-errors on an empty list.
 * The page calls `notFound()` for it and `prune-disabled-pages` deletes its
 * output — the same trick as the blog's `__no-posts__`.
 */
export const PLACEHOLDER_SLUG = "__no-section-pages__";

/** Whether `slug` has a fixed route (`ROUTE_PATH`) — `about` does, `services` does not. */
export function hasFixedRoute(slug: string): boolean {
  return isRouteSlug(slug);
}

/**
 * Whether a page's body is built from registry sections — rendered through
 * `SectionRenderer` in the page frame. True when the page has at least one
 * section (an empty page is NOT section-built: `[].every()` is true, and a
 * page with no section has no `<h1>`) and every section's `type` is in
 * `registryTypes` (one unknown type and the page is not served). Every page
 * is built this way, whichever route serves it; `slug` names the page asked
 * about.
 *
 * `sections` are RESOLVED sections (`getPage(...).sections`), not the raw
 * `$ref` entries.
 */
export function isSectionBuiltPage(
  slug: string,
  sections: readonly { type: string }[],
  registryTypes: ReadonlySet<string>,
): boolean {
  if (sections.length === 0) return false;
  return sections.every((section) => registryTypes.has(section.type));
}

/** The section type of the home page's photo header, the one section drawn under the see-through header. */
export const HERO_SECTION_TYPE = "doctor-hero";
/** The clearance under the fixed navbar (`h-16 md:h-20`) the doctor fork uses. */
const SECTION_PAGE_FRAME = "pt-20 pb-4 md:pt-24";

/**
 * Whether the home page opens with the hero (its first resolved section, hidden ones already left out). Only then is
 * the header see-through on «/» and the `<main>` bare; any other first section (a «Σύνθεση», text…) would sit under
 * the header, so the header is solid and the page gets the usual clearance (plan 45, C4).
 */
export function homeOpensWithHero(sections: readonly { type: string }[]): boolean {
  return sections[0]?.type === HERO_SECTION_TYPE;
}

/**
 * The classes of the `<main>` a section-built page is wrapped in (spec §1.3):
 * sections never emit `<main>` themselves, the route — and the admin preview,
 * through this same helper — does. `sections` are the page's resolved sections; only `home` reads them.
 *
 * - `home` opening with the hero: none. Its `<main>` stays bare (callers render `className` only
 *   when this is non-empty). A home opening with anything else gets the frame of every other page.
 * - privacy / terms / cookies: a narrow reading column.
 * - every other page: the clearance under the fixed navbar.
 */
export function pageFrameClass(slug: string, sections: readonly { type: string }[] = []): string {
  if (slug === "home") return homeOpensWithHero(sections) ? "" : SECTION_PAGE_FRAME;
  if (LEGAL_SLUGS.has(slug)) return "mx-auto max-w-3xl px-4 pt-24 pb-12 md:px-6 md:pt-28";
  return SECTION_PAGE_FRAME;
}

/** The frame a band holds inside it: the column every band has, the clearance under the header only the first, the space under the last only the last. */
export interface BandFrame {
  column: string;
  top: string;
  bottom: string;
}

/** One shared object, so the editor's preview (which compares what it draws by identity) sees the same frame message after message. */
const LEGAL_BAND_FRAME: BandFrame = { column: "mx-auto max-w-3xl px-4 md:px-6", top: "pt-24 md:pt-28", bottom: "pb-12" };

/**
 * The frame a legal page's bands hold, or `undefined`. The narrow reading column of a legal page (`pageFrameClass`) sits on its
 * `<main>`; with a section background the bands must run the full width, so the column moves inside each band (`SectionRenderer`'s
 * `bandFrame`, `bandFrameClass`) and the `<main>` takes no frame. The page's padding is the same as the `<main>` had: the top once
 * above the first band, the bottom once under the last. `undefined` for any other page, and for a site without a background.
 */
export function legalBandFrame(slug: string, hasBackground: boolean): BandFrame | undefined {
  return hasBackground && LEGAL_SLUGS.has(slug) ? LEGAL_BAND_FRAME : undefined;
}

/** The classes of one band's frame: the column, plus the top padding on the page's first band and the bottom on its last (one band can be both). */
export function bandFrameClass(frame: BandFrame, first: boolean, last: boolean): string {
  return [frame.column, first ? frame.top : "", last ? frame.bottom : ""].filter(Boolean).join(" ");
}

export interface RoutablePage {
  slug: string;
  /** Locale-relative path (`routePath(slug)`): "" for `home`, "/about", "/services". */
  path: string;
  /** True for a `pages[]` entry built from sections (every one `routablePages` returns); false for a generated
   *  page such as a service page (`readers.getServiceRoutes`). */
  sectionBuilt: boolean;
}

/**
 * The pages a site serves, in document order (spec §1.6): enabled and
 * section-built (`isSectionBuiltPage`). A page whose sections are all hidden
 * or deleted is not served: its route answers `notFound()`, and it is left out
 * of navigation and the sitemap while `prunableSlugs` deletes its file. So is a
 * page whose only sections are media sections with no items (`isEmptyMediaPage`,
 * DRK1112): a «Πολυμέσα» page waiting for its links.
 * Navigation, the sitemap, `seo-checklist`, the prune step and `audit-routes`
 * all take their page list from here.
 *
 * `pages` carry RESOLVED sections — `resolvedPages(content)` (below) builds
 * them from a document; `readers.getPage(slug, locale)?.sections ?? []` gives
 * the same types — and `registryTypes` is `SECTION_TYPE_SET`.
 */
export function routablePages(pages: readonly RulePage[], registryTypes: ReadonlySet<string>): RoutablePage[] {
  const routable: RoutablePage[] = [];
  for (const page of pages) {
    if (!page.enabled) continue;
    if (!isSectionBuiltPage(page.slug, page.sections, registryTypes)) continue;
    if (isEmptyMediaPage(page.sections, page.socials)) continue;
    routable.push({ slug: page.slug, path: routePath(page.slug), sectionBuilt: true });
  }
  return routable;
}

/**
 * The slugs the dynamic `src/app/[locale]/[slug]/page.tsx` serves: routable
 * pages with no fixed route of their own — a doctor's `services`, a page a
 * client added. Every other routable page has a route file. Same inputs as
 * `routablePages`; empty for a document with no such page, which is what
 * `PLACEHOLDER_SLUG` is for.
 */
export function dynamicRouteSlugs(pages: readonly RulePage[], registryTypes: ReadonlySet<string>): string[] {
  return routablePages(pages, registryTypes)
    .filter((page) => !hasFixedRoute(page.slug))
    .map((page) => page.slug);
}

/**
 * A page as the rules above take it: `{slug, enabled, sections}`, the sections RESOLVED. A section may carry its
 * `props` (stored or language-resolved): only the media sections' links are read, by `isEmptyMediaPage`. `socials` is
 * `contact.socials`, which a `social-links` section adds to its own links; without it that section counts as having
 * items.
 */
export interface RulePage {
  slug: string;
  enabled: boolean;
  sections: readonly { type: string; props?: Record<string, unknown> }[];
  socials?: MediaSocials;
}

/**
 * A whole document's pages in the shape `routablePages`, `dynamicRouteSlugs`
 * and `prunableSlugs` take them — the one place every caller that holds a
 * document builds that input: the sitemap, `readers.getNav()`, and the build
 * scripts (`seo-checklist`, `prune-disabled-pages`, `audit-routes`).
 *
 * Each page's sections are resolved the way `readers.getPage(slug, locale)`
 * resolves them (`visibleSectionEntries`) — a `$ref` is followed against
 * `content.blocks` (`mode: "copy"` included), an entry whose block is missing
 * is dropped and so is a hidden one (`hidden: true`, plan 34) — and reduced to
 * their `type` and `props`, the only things a rule reads (the props are the
 * stored ones, not language-resolved: only the links of the media sections are read).
 */
export function resolvedPages(content: Content): RulePage[] {
  return content.pages.map((page) => ({
    slug: page.slug,
    enabled: page.enabled,
    sections: visibleSectionEntries(content, page.sections).map(({ section }) => ({ type: section.type, props: section.props })),
    socials: content.contact.socials,
  }));
}

/**
 * The slugs whose built output `scripts/prune-disabled-pages.mjs` deletes from
 * `out/<locale>/` (spec §1.6). A static export writes a file for every route
 * whether or not the document serves it, and Cloudflare answers such a file
 * with HTTP 200 — a soft 404 that search engines index. Pruned:
 *
 * - every page with `enabled: false`;
 * - every fixed route (`ROUTE_PATH`'s keys) that is not routable — a route the
 *   document has no page for at all (a document with no `cookies` page still
 *   gets `cookies.html` from its route file), or a page with no visible
 *   registry section (its route calls `notFound()`);
 * - the `[slug]` placeholder (`PLACEHOLDER_SLUG`), a 404 by construction.
 *
 * `home` never is: it is the locale root, and a site with no home page is a
 * content mistake, not a prune target. `blog` is not here either — it is not a
 * `pages[]` entry, and the script gives it its own `blog.enabled` branch.
 * Disabled pages first (document order), then the unroutable fixed routes
 * (`ROUTE_PATH` order), then the placeholder; each slug once.
 */
export function prunableSlugs(pages: readonly RulePage[], registryTypes: ReadonlySet<string>): string[] {
  const routable = new Set(routablePages(pages, registryTypes).map((page) => page.slug));
  const slugs = new Set<string>();
  for (const page of pages) if (!page.enabled) slugs.add(page.slug);
  for (const slug of FIXED_ROUTE_SLUGS) if (!routable.has(slug)) slugs.add(slug);
  slugs.delete("home");
  slugs.add(PLACEHOLDER_SLUG);
  return [...slugs];
}
