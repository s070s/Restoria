/**
 * The site's navigation, resolved from `pages[].nav` and `site.header.groups` (engine-doctor-parity
 * spec §1.5, extended by the nested-menu model): the header items — links and menu groups — for the
 * desktop bar and the mobile sheet, the sheet's Home row and the footer's legal row.
 *
 * It used to be two hard-coded lists (`NAV_LINKS` / `LEGAL_LINKS`) whose labels were message
 * keys (`nav.menu`, `footer.privacy`), so a doctor's `/services` could not be linked and a client could
 * not reword a link. Now a page says where it appears — `nav: { label, order, area, group }` — and these
 * pure functions turn that into `{ label, href, slug }` links (and groups of them), sorted by `order`,
 * for the pages the site actually serves.
 *
 * A group is a parent defined once in `site.header.groups`, with no page of its own unless its optional `page`
 * names one (then its label links there and a chevron button opens the list); a header page joins it through
 * `nav.group`. Groups and ungrouped header pages share one `order` line.
 *
 * `navbar.tsx` is a `"use client"` module and therefore cannot read `content.json` to filter itself
 * (importing it would ship the whole document to the browser), so the server resolves the items —
 * `readers.getNav()` — and hands the plain result down as props. Nothing here reads content: it takes
 * the pages, the groups and the routable slugs as arguments, which keeps it testable and usable by the
 * live preview's draft as well as the built site. Only `import type` below, plus `safeHref` from
 * `safe-urls.ts` (a pure module that imports nothing), and no `routePath` / `L()` call, so a script or a
 * client component can import this file without pulling `zod` or the content readers;
 * `nav-groups.test.ts` enforces it.
 *
 * `headerCta` is the same kind of resolver for the header's call-to-action (`site.header.cta`, spec
 * §3.4), which `SiteShell` hands to the navbar.
 */
import { safeHref } from "@/lib/safe-urls";
import type { Localized, NavGroupDef } from "@/lib/schema";
import type { Locale } from "@/lib/types";

/** One resolved link; the label is already picked for the locale. */
export interface NavLink {
  /** The link text: the page's `nav.label` resolved for the locale. */
  label: string;
  /** Locale-relative href — `@/i18n/navigation`'s Link adds the prefix. */
  href: string;
  /** The `pages[].slug` this link points at (a generated child — see `NavGroupInput.source` — carries its own stable id, e.g. `services/consultation`). */
  slug: string;
}

/**
 * A parent: a disclosure button whose children are links. `page` is set when the group's label is itself a link
 * (`site.header.groups[].page`): the label opens that page and a separate chevron button opens the list. Absent
 * otherwise, and then the group renders exactly as before.
 */
export interface NavGroup {
  key: string;
  label: string;
  children: NavLink[];
  page?: Pick<NavLink, "href" | "slug">;
}

export type NavItem = ({ type: "link" } & NavLink) | ({ type: "group" } & NavGroup);

/** The part of a `pages[]` entry navigation reads. */
export interface NavPageInput {
  slug: string;
  nav: {
    label: Localized;
    order: number;
    area: "header" | "legal";
    /** Absent on documents older than the menu groups; treated as null. */
    group?: string | null;
    /** Absent on documents older than the footer link row; treated as false. */
    inFooter?: boolean;
  } | null;
}

/** A `site.header.groups[]` entry. */
export interface NavGroupInput {
  key: string;
  label: Localized;
  order: number;
  /** Where the group's generated children come from (schema.ts `NavGroupDef.source`); absent/null = pages only. */
  source?: NavGroupDef["source"];
  /** The page the group's label links to (schema.ts `NavGroupDef.page`); absent = the label only opens the list. */
  page?: string;
}

/** Generated children by `source` name, already resolved for the locale — e.g. `{ services: [{ label, href: "/services/consultation", slug: "services/consultation" }] }`. */
type NavDynamicChildren = Readonly<Record<string, readonly NavLink[]>>;

/** A bilingual value for the locale: `en` falls back to `el` string by string, trimmed (`L()` in content-resolve, without the import). */
const pick = (value: Localized, locale: Locale): string =>
  ((locale === "en" ? value.en : value.el) || value.el || "").trim();

/**
 * The locale-relative path of a page: the locale root for `home`, `/<slug>` for every other page —
 * `routePath(slug) || "/"` (`src/lib/seo.ts`) inlined so this module has no runtime import;
 * `nav-groups.test.ts` pins the two together.
 */
export const navHref = (slug: string): string => (slug === "home" ? "/" : `/${slug}`);

interface Ranked<T> {
  order: number;
  rank: number;
  value: T;
}
const byOrder = <T>(a: Ranked<T>, b: Ranked<T>): number => a.order - b.order || a.rank - b.rank;

/**
 * The header's top-level items, in `order`. Ungrouped pages and groups share ONE order line (ties keep
 * `pages[]` order, and a group loses a tie against a page); a group's children sort by their own
 * `nav.order`.
 *
 * - only enabled + routable pages (`routable` = the slugs of `routablePages(...)`,
 *   `src/lib/page-rules.ts`, which already excludes a disabled page, a page the document does not serve
 *   and a legal page with no section: a link to any of those would lead to the site's own 404);
 * - `home` is listed only when `includeHome` (`site.header.homeLink`) — the desktop header otherwise
 *   never lists it (the wordmark is that link) and the mobile sheet prepends it separately
 *   (`mobileNavItems`); `home` is never a group child;
 * - a page whose `nav.group` names no known group degrades to a top-level link (fail open; the schema
 *   already refuses such a document, this only protects a caller that skipped validation);
 * - a group with a `source` lists its own pages FIRST (`nav.group === key`, by `nav.order`), then
 *   `options.dynamicChildren[source]` in the order given; a group without a `source` ignores
 *   `dynamicChildren`;
 * - a group with no child at all — no routable page and no generated child — is dropped, like a disabled page;
 *   one whose `page` is routable becomes a plain link to that page instead;
 * - a group's `page` link is kept only for a routable page (fail open: an unknown or disabled page leaves the
 *   label a plain disclosure button);
 * - an empty label omits its element, not an invisible control: a link or a group whose label has no
 *   text in this locale is left out (a group takes its children with it).
 */
export function buildHeaderNav(
  pages: readonly NavPageInput[],
  groups: readonly NavGroupInput[],
  routable: ReadonlySet<string>,
  locale: Locale,
  options: { includeHome: boolean; dynamicChildren?: NavDynamicChildren },
): NavItem[] {
  const known = new Set(groups.map((g) => g.key));
  const top: Ranked<NavItem>[] = [];
  const kids = new Map<string, Ranked<NavLink>[]>();

  pages.forEach((page, rank) => {
    const nav = page.nav;
    if (!nav || nav.area !== "header" || !routable.has(page.slug)) return;
    if (page.slug === "home" && !options.includeHome) return;
    const label = pick(nav.label, locale);
    if (!label) return;
    const link: NavLink = { label, href: navHref(page.slug), slug: page.slug };
    const group = nav.group ?? null;
    if (group !== null && page.slug !== "home" && known.has(group)) {
      const list = kids.get(group) ?? [];
      list.push({ order: nav.order, rank, value: link });
      kids.set(group, list);
    } else {
      top.push({ order: nav.order, rank, value: { type: "link", ...link } });
    }
  });

  groups.forEach((group, index) => {
    const label = pick(group.label, locale);
    if (!label) return;
    const own = (kids.get(group.key) ?? []).sort(byOrder).map((k) => k.value);
    const generated = group.source ? (options.dynamicChildren?.[group.source] ?? []) : [];
    const children = [...own, ...generated];
    const page = group.page && routable.has(group.page) ? { href: navHref(group.page), slug: group.page } : null;
    const rank = pages.length + index;
    if (children.length === 0) {
      if (page) top.push({ order: group.order, rank, value: { type: "link", label, ...page } });
      return;
    }
    // `page` only when there is one, so a group without it carries exactly the props it always did.
    const value: NavItem = page
      ? { type: "group", key: group.key, label, children, page }
      : { type: "group", key: group.key, label, children };
    top.push({ order: group.order, rank, value });
  });

  return top.sort(byOrder).map((t) => t.value);
}

/** A row of links in `order` (pages with the same order keep the document's order): the routable pages that have a `nav` entry, pass `isInRow` and have label text in this locale. */
function buildNavRow(
  pages: readonly NavPageInput[],
  routable: ReadonlySet<string>,
  locale: Locale,
  isInRow: (page: NavPageInput, nav: NonNullable<NavPageInput["nav"]>) => boolean,
): NavLink[] {
  return pages
    .flatMap((page, rank) => {
      const nav = page.nav;
      if (!nav || !isInRow(page, nav) || !routable.has(page.slug)) return [];
      const label = pick(nav.label, locale);
      if (!label) return [];
      return [{ order: nav.order, rank, value: { label, href: navHref(page.slug), slug: page.slug } }];
    })
    .sort(byOrder)
    .map((r) => r.value);
}

/**
 * The footer's legal row (`area: "legal"`), in `order` (pages with the same order keep the document's
 * order). Only routable pages with a label that has text in this locale; groups do not apply.
 */
export function buildLegalNav(
  pages: readonly NavPageInput[],
  routable: ReadonlySet<string>,
  locale: Locale,
): NavLink[] {
  return buildNavRow(pages, routable, locale, (_page, nav) => nav.area === "legal");
}

/**
 * The footer's link row (plan 71): the routable pages whose `nav.inFooter` is true, in `nav.order` (ties keep the
 * document's order), with the label for this locale (empty English falls back to Greek, as the header does).
 * `home` is left out: the wordmark is that link. A page outside the menu (`nav: null`) has no flag to read.
 */
export function buildFooterNav(
  pages: readonly NavPageInput[],
  routable: ReadonlySet<string>,
  locale: Locale,
): NavLink[] {
  return buildNavRow(pages, routable, locale, (page, nav) => nav.inFooter === true && page.slug !== "home");
}

/**
 * The mobile sheet's Home link text: `home`'s `nav.label` in this locale, or `""` when the document sets
 * none (`home` carries a `nav` entry for this label alone — its `area` is not consulted). The navbar
 * shows its neutral "Home" / "Αρχική" message in that case, so the sheet always has a way back.
 */
export function homeLabel(pages: readonly NavPageInput[], locale: Locale): string {
  const home = pages.find((p) => p.slug === "home");
  return home?.nav ? pick(home.nav.label, locale) : "";
}

/** The sheet's list: Home first (unless the header already lists it), then the header items. */
export function mobileNavItems(header: readonly NavItem[], home: string, includeHome: boolean): NavItem[] {
  if (includeHome || home === "") return [...header];
  return [{ type: "link", label: home, href: "/", slug: "home" }, ...header];
}

/** The header's call-to-action, resolved for a locale. */
export interface HeaderCta {
  label: string;
  /** A site path (`/order`), a `tel:`/`mailto:` link, or an absolute URL. */
  href: string;
  /** An absolute http(s) link: it opens in a new tab (`rel="noopener noreferrer"`). Anything else stays in the tab. */
  external: boolean;
}

/**
 * `site.header.cta` resolved for `locale` (spec §3.4), or `null` for no button:
 * there is no `cta`, or it lacks its label or its link — a CTA needs both, and
 * an empty field omits its element. An absolute `http(s)://` href (a doctor's
 * DoctorAnytime page) is `external`; a site path is not, and neither is a
 * `tel:` / `mailto:` link, which the locale-aware router leaves alone. The
 * schema types `href` as any string, so it goes through `safeHref`
 * (`src/lib/safe-urls.ts`): a `javascript:` or `data:` link is no link, and
 * so no button.
 *
 * `followHref` (UXF-33, audit UX-009): the link an EMPTY `href` follows — the site's DoctorAnytime page — so a new
 * booking link is written once. A link of its own always wins; callers that pass none keep the old rule.
 */
export function headerCta(
  cta: { label: { el: string; en: string }; href: string } | null,
  locale: Locale,
  followHref?: string | null,
): HeaderCta | null {
  if (!cta) return null;
  const label = pick(cta.label, locale);
  const ownHref = cta.href.trim() === "" ? (followHref ?? "") : cta.href;
  const href = safeHref(ownHref);
  if (!label || !href) return null;
  return { label, href, external: /^https?:\/\//i.test(href) };
}

/**
 * The menu's top level as plain links (plan 42): each link, each group that has a page of its own, and the pages of a
 * group that only opens a list (it has no address itself). The footer prints them inside `<noscript>`, so a phone without JavaScript, whose
 * menu button cannot open, still reaches every main page.
 */
export function topLevelLinks(items: readonly NavItem[]): NavLink[] {
  const links: NavLink[] = [];
  for (const item of items) {
    if (item.type === "link") links.push({ label: item.label, href: item.href, slug: item.slug });
    else if (item.page) links.push({ label: item.label, href: item.page.href, slug: item.page.slug });
    else links.push(...item.children);
  }
  return links;
}
