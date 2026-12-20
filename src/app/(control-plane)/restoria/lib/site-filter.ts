import type { PublishBadge } from "../publish/types";
import type { SiteSummary } from "./sites";
import { ui } from "@/lib/ui-text";

/**
 * «Οι ιστότοποί μου» as a list (plan 62 Phase 5, option B): four filter chips over the rows — «Όλοι · Δημοσιευμένοι · Σε
 * εκκρεμότητα · Δεν φαίνονται στο κοινό», each with its count (UXF-27) — read from each site's publish badge (the live one
 * a status check brought, else the local guess), and a sort. The chosen filter and sort live in the address.
 * Finding one site by name is the command field's job («Βρείτε ιστότοπο ή ενέργεια…»). Pure: the dashboard draws it.
 */

export const SITE_FILTERS = ["all", "live", "work", "local"] as const;
export type SiteFilter = (typeof SITE_FILTERS)[number];

/** The chips' names; `{n}` is the count of the chip (`siteFilterCounts`). */
export const SITE_FILTER_LABELS: Readonly<Record<SiteFilter, string>> = {
  all: "Όλοι ({n})",
  live: "Δημοσιευμένοι ({n})",
  work: "Σε εκκρεμότητα ({n})",
  local: "Δεν φαίνονται στο κοινό ({n})",
};

/** What a chip holds, as its tooltip: the badges' own words (`publish/types.ts`), so the short names are never a guess. */
export const SITE_FILTER_TITLES: Readonly<Partial<Record<SiteFilter, string>>> = {
  work: "Μη δημοσιευμένες αλλαγές, κατασκευή σε εξέλιξη, αποτυχία δημοσίευσης ή δημοσιευμένη παλαιότερη έκδοση.",
  local: "Ιστότοποι μόνο σε αυτόν τον υπολογιστή ή κρυφοί από το κοινό.",
};

/**
 * From how many sites the filter and sort row is drawn (UXF2-B12-E, B1-12): with a handful of sites the chips and the
 * sort only add a row of controls above a list that fits on the screen.
 */
export const SITE_FILTER_MIN_SITES = 6;

/**
 * Whether the filter and sort row is drawn: from `SITE_FILTER_MIN_SITES` sites up, and always while the view is narrowed
 * (a chosen chip or sort, a «Δείτε τα» list), so the way back to «Όλοι» is never hidden.
 */
export function filterRowShown(siteCount: number, narrowed = false): boolean {
  return narrowed || siteCount >= SITE_FILTER_MIN_SITES;
}

/** The group a site's badge puts it in; every site is in exactly one besides «Όλοι». */
type SiteListGroup = Exclude<SiteFilter, "all">;

/** Badges of a site with something under way: a build, a failure, changes not yet published, an older version. */
const WORK_BADGES: ReadonlySet<PublishBadge> = new Set(["building", "failed", "unpublished_changes", "older_version_online"]);

/**
 * Where a site's badge puts it: «Δημοσιευμένος» when the live site shows the last publish, «Σε εκκρεμότητα» while
 * something waits, «Δεν φαίνονται στο κοινό» when nothing of it is online (never published, hidden from the public, or a linked or broken folder, which has no badge).
 */
export function siteListGroup(badge: PublishBadge | null): SiteListGroup {
  if (badge === "online") return "live";
  if (badge !== null && WORK_BADGES.has(badge)) return "work";
  return "local";
}

type Filterable = Pick<SiteSummary, "slug">;

/** The sites `filter` leaves, in their own order; `badgeOf` answers each site's badge (`null`: none). */
export function filterSites<T extends Filterable>(sites: readonly T[], filter: SiteFilter, badgeOf: (site: T) => PublishBadge | null): T[] {
  if (filter === "all") return [...sites];
  return sites.filter((site) => siteListGroup(badgeOf(site)) === filter);
}

/**
 * How many rows the dashboard draws at first, and adds per «Περισσότεροι ιστότοποι» (audit 37, L-3): drawing
 * hundreds of rows made the page slow. The chips still read every site.
 */
export const SITE_PAGE_SIZE = 48;

export const MORE_SITES_LABEL = "Περισσότεροι ιστότοποι";

/** How many rows to draw so that the row at `index` (0-based) is drawn: whole pages, never fewer than `current`. */
export function pageLimitFor(index: number, current: number): number {
  const pages = Math.floor(index / SITE_PAGE_SIZE) + 1;
  return Math.max(current, pages * SITE_PAGE_SIZE);
}

/**
 * Where to look so that the restored site `slug` is drawn and can take the focus (CP2-05): under the chosen `filter`
 * when it matches there, else under «Όλοι» (a restored site is never hidden behind a chip it does not match), with
 * enough pages. `null` when `slug` is not in `fresh` at all: there is no row to focus.
 */
export function restoredSiteReveal<T extends Sortable>(
  fresh: readonly T[],
  slug: string,
  filter: SiteFilter,
  badgeOf: (site: T) => PublishBadge | null,
  currentLimit: number,
  sort: SiteSort = "recent",
): { filter: SiteFilter; pageLimit: number } | null {
  for (const candidate of filter === "all" ? [filter] : [filter, "all" as const]) {
    const index = sortSites(filterSites(fresh, candidate, badgeOf), sort, badgeOf).findIndex((site) => site.slug === slug);
    if (index >= 0) return { filter: candidate, pageLimit: pageLimitFor(index, currentLimit) };
  }
  return null;
}

/** The line beside «Περισσότεροι ιστότοποι» (`""` when every matching site is drawn). */
export function sitePageSentence(drawn: number, matching: number): string {
  if (drawn >= matching) return "";
  return ui("Εμφανίζονται οι πρώτοι {drawn} από {matching} ιστότοπους.", { drawn, matching });
}

/** How many sites each chip holds (UXF-27): «Όλοι» every site, the others by their group. */
export function siteFilterCounts<T extends Filterable>(sites: readonly T[], badgeOf: (site: T) => PublishBadge | null): Record<SiteFilter, number> {
  const counts: Record<SiteFilter, number> = { all: sites.length, live: 0, work: 0, local: 0 };
  for (const site of sites) counts[siteListGroup(badgeOf(site))] += 1;
  return counts;
}

/** The order of the rows (UXF-27): the most recently saved first, by name, or by state (what waits comes first). */
export const SITE_SORTS = ["recent", "name", "state"] as const;
export type SiteSort = (typeof SITE_SORTS)[number];

export const SITE_SORT_LABELS: Readonly<Record<SiteSort, string>> = {
  recent: "Πρόσφατα",
  name: "Όνομα",
  state: "Κατάσταση",
};

/** The state sort's order: something under way, then nothing online yet, then online. */
const STATE_ORDER: readonly SiteListGroup[] = ["work", "local", "live"];

type Sortable = Filterable & Pick<SiteSummary, "displayName" | "updatedAt">;

/**
 * `sites` in the order `sort` names, as a new array. Ties keep their order (a stable sort), so the same list always
 * gives the same rows: «Πρόσφατα» is the server's order (newest first, then by folder name) made explicit.
 */
export function sortSites<T extends Sortable>(sites: readonly T[], sort: SiteSort, badgeOf: (site: T) => PublishBadge | null): T[] {
  const ordered = [...sites];
  if (sort === "name") return ordered.sort((a, b) => a.displayName.localeCompare(b.displayName, "el", { sensitivity: "base" }));
  if (sort === "state") {
    const rank = (site: T) => STATE_ORDER.indexOf(siteListGroup(badgeOf(site)));
    return ordered.sort((a, b) => rank(a) - rank(b));
  }
  return ordered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.slug.localeCompare(b.slug));
}

/** The query parameters that keep the chosen filter and sort over a reload (`?filter=work&sort=name`). */
export const FILTER_PARAM = "filter";
export const SORT_PARAM = "sort";

/** The chip a `?filter=` value names; anything else (missing, unknown, repeated) is «Όλοι». */
export function parseSiteFilter(value: unknown): SiteFilter {
  return SITE_FILTERS.find((filter) => filter === value) ?? "all";
}

/** The sort a `?sort=` value names; anything else is «Πρόσφατα». */
export function parseSiteSort(value: unknown): SiteSort {
  return SITE_SORTS.find((sort) => sort === value) ?? "recent";
}

/**
 * The query string (`"?…"`, or `""` when there is none) for `current` with the chosen filter and sort in it; the
 * defaults («Όλοι», «Πρόσφατα») are left out so the plain dashboard keeps its plain address, other parameters stay.
 */
export function siteListSearch(current: string, filter: SiteFilter, sort: SiteSort): string {
  const params = new URLSearchParams(current);
  params.delete(FILTER_PARAM);
  params.delete(SORT_PARAM);
  if (filter !== "all") params.set(FILTER_PARAM, filter);
  if (sort !== "recent") params.set(SORT_PARAM, sort);
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** The empty list's sentence, before its «Εμφάνιση όλων». */
export const NO_SITE_IN_FILTER = "Κανένας ιστότοπος σε αυτό το φίλτρο.";

/** The polite line under the chips: how many sites show (`""` while «Όλοι» is chosen). */
export function siteFilterSentence(shown: number, total: number, narrowed: boolean): string {
  if (!narrowed) return "";
  if (shown === 0) return ui(NO_SITE_IN_FILTER);
  return shown === 1 ? ui("Εμφανίζεται 1 από {total} ιστότοπους.", { total }) : ui("Εμφανίζονται {shown} από {total} ιστότοπους.", { shown, total });
}
