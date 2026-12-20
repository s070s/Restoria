import { visibleSectionEntries } from "@/lib/content-resolve";
import { carryListRowKey, defaultPropsFor } from "@/lib/field-spec-helpers";
import { specFor } from "@/lib/field-specs";
import { LIMITS } from "@/lib/limits";
import { DEFAULT_PAGE_KIND, PAGE_KINDS, type PageKind } from "@/lib/page-kinds";
import { isSectionBuiltPage, LEGAL_SLUGS, PLACEHOLDER_SLUG, resolvedPages, routablePages } from "@/lib/page-rules";
import type { Content } from "@/lib/schema";
import { replacePage, type Page } from "@/lib/section-ops";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { slugFormatProblem } from "@/lib/slug";
import { ui } from "@/lib/ui-text";

/**
 * Page-level writes of the editor's «Σελίδες» tab (plan 34, DESIGN §3.9): add, duplicate, rename, enable and
 * delete a page. Pure; each returns a new document, or the SAME document when the request cannot apply (an
 * unknown slug, the home page, an address that is taken), so a stray call records no undo step. The dialogs
 * validate first with `validateNewPageSlug`/`pageTitleProblem` and show the Greek sentence inline.
 *
 * A page's address (`slug`) is fixed once created; its NAME is its menu label (`nav.label`, what
 * `pageLabel()` shows in the page list and the site's menu shows to visitors). So a new page — added or
 * copied (`canDuplicatePage`: a page the site would serve) — joins the menu at the end under its name, as in
 * mainstream site builders; «Ρυθμίσεις σελίδας»
 * takes it out of the menu again. English copy starts empty (`""`, the schema's «not translated yet», which
 * the site renders as the Greek text) rather than a Greek word in the English field.
 *
 * Types only from the schema: nothing here pulls zod or the readers into the editor bundle.
 */

type NavEntry = NonNullable<Page["nav"]>;
type NavArea = NavEntry["area"];

/** Slugs with a route of their own that is not built from sections. */
const RESERVED_SLUGS: ReadonlySet<string> = new Set(["blog"]);

/**
 * Whether `slug` is an address «Νέα σελίδα» can never take: a route of the site that is not built from a
 * page's sections (the blog). So a page that is deleted from such an address cannot be made again in the
 * editor once «Αναίρεση» is out of reach — the delete confirmation says so (`deletePageMessage`).
 */
export function isSystemSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug);
}

/**
 * Why `slug` cannot be the address of a new page, as a full Greek sentence, or `null` when it can: the site
 * already has the most pages allowed, the shape is wrong (`slugFormatProblem`), a page already has it, or a
 * route of the site owns it (`isSystemSlug`).
 */
export function validateNewPageSlug(content: Content, slug: string): string | null {
  if (content.pages.length >= LIMITS.maxPages) {
    return ui("Ο ιστότοπος έχει ήδη {count} σελίδες, όσες επιτρέπονται το πολύ.", { count: LIMITS.maxPages });
  }
  const format = slugFormatProblem(slug);
  if (format) return format;
  if (content.pages.some((page) => page.slug === slug)) return ui("Υπάρχει ήδη σελίδα με αυτή τη διεύθυνση.");
  if (isSystemSlug(slug)) {
    return ui("Η διεύθυνση /el/{slug} ανήκει σε σελίδα του συστήματος· διαλέξτε άλλη.", { slug });
  }
  return null;
}

/** Why `title` cannot name a page, or `null`. */
export function pageTitleProblem(title: string): string | null {
  return title.trim() ? null : ui("Γράψτε τον τίτλο της σελίδας.");
}

/**
 * What to say under a page's menu title while the page is in the menu: an empty Greek title draws no link
 * (`buildHeaderNav` drops it), so the page would silently leave the menu (audit 38 PAGES-02). A warning only.
 */
export function menuTitleProblem(title: string): string | null {
  return title.trim() ? null : ui("Χωρίς τίτλο, η σελίδα δεν εμφανίζεται στο μενού. Γράψτε έναν τίτλο ή απενεργοποιήστε το «Εμφάνιση στο μενού».");
}

/**
 * The next free `order` at the end of a menu line: the top level of the header (ungrouped header pages and
 * the header's menu groups share one line), one header group, or the footer's legal row.
 */
export function nextNavOrder(content: Content, area: NavArea, group: string | null = null): number {
  const orders: number[] = [];
  for (const page of content.pages) {
    if (page.nav && page.nav.area === area && (page.nav.group ?? null) === (area === "header" ? group : null)) {
      orders.push(page.nav.order);
    }
  }
  if (area === "header" && group === null) for (const def of content.site.header.groups) orders.push(def.order);
  return orders.length === 0 ? 1 : Math.max(...orders) + 1;
}

type NavGroupRow = Content["site"]["header"]["groups"][number];

/** One entry of the header's top-level menu line, in the order `buildHeaderNav` draws it (`nav.ts`). */
interface MenuLineEntry {
  order: number;
  rank: number;
  /** The group's key; `null` for a page. */
  groupKey: string | null;
  slug: string;
}

/**
 * The header's top-level menu line as `buildHeaderNav` sorts it: ungrouped header pages and the groups in
 * `groups`, by `order`; a tie keeps `pages[]` order and a group loses it. `home` is in it only when the menu lists
 * it (`includeHome`, `site.header.homeLink`); otherwise the wordmark is that link and its number draws nothing.
 */
function topLevelMenuLine(pages: readonly Page[], groups: readonly NavGroupRow[], includeHome: boolean): MenuLineEntry[] {
  const line: MenuLineEntry[] = [];
  pages.forEach((page, rank) => {
    const nav = page.nav;
    if (!nav || nav.area !== "header" || nav.group) return;
    if (page.slug === "home" && !includeHome) return;
    line.push({ order: nav.order, rank, groupKey: null, slug: page.slug });
  });
  groups.forEach((group, index) => line.push({ order: group.order, rank: pages.length + index, groupKey: group.key, slug: "" }));
  return line.sort((a, b) => a.order - b.order || a.rank - b.rank);
}

/**
 * The menu line after the list of groups changed from `before` to `after` (`site.header.groups`; a new row has
 * key "", the editor keys it afterwards). The order of the list is the order in the menu:
 * - groups that were there and still are, in another list order → they take each other's slots in the menu line
 *   and the whole line is renumbered 1, 2, 3… (pages and groups; `home` takes part only when the menu lists it,
 *   `includeHome`, so nothing but the moved groups changes place; at the very start it keeps its 0);
 * - nothing moved (a title edited, a group removed or put back) → the same pages and rows come back, no number
 *   is written, so a site whose Owner never reorders keeps its stored numbers;
 * - a new row goes to the end of the line, so it never jumps in front of what is there.
 */
export function menuLineAfterGroupChange(
  pages: Page[],
  before: readonly NavGroupRow[],
  after: readonly NavGroupRow[],
  includeHome: boolean,
): { pages: Page[]; groups: NavGroupRow[] } {
  const reordered = reorderMenuLine(pages, before, after, includeHome);
  return { pages: reordered.pages, groups: withNewRowsAtEnd(reordered.pages, reordered.groups) };
}

/** The first number of a renumbered menu line. */
const FIRST_MENU_NUMBER = 1;

/** The reorder step: see `menuLineAfterGroupChange`. Rows and pages come back as they were unless a number changes. */
function reorderMenuLine(
  pages: Page[],
  before: readonly NavGroupRow[],
  after: readonly NavGroupRow[],
  includeHome: boolean,
): { pages: Page[]; groups: NavGroupRow[] } {
  const oldKeys = new Set(before.map((group) => group.key));
  const kept = after.filter((group) => oldKeys.has(group.key));
  const keptKeys = new Set(kept.map((group) => group.key));
  const oldSequence = before.filter((group) => keptKeys.has(group.key)).map((group) => group.key);
  const moved = oldSequence.some((key, index) => key !== kept[index].key);
  if (!moved) return { pages, groups: [...after] };

  // The kept groups fill the group slots of the old line in the new list order; pages stay in their slots.
  const newOrder = [...kept];
  const orderOf = new Map<string, number>();
  let next = FIRST_MENU_NUMBER;
  topLevelMenuLine(pages, before.filter((group) => keptKeys.has(group.key)), includeHome).forEach((entry, index) => {
    // A home link already first, below 1 (0 on every site the editor made), stays as it is: no number to write.
    if (index === 0 && entry.slug === "home" && entry.order < FIRST_MENU_NUMBER) return;
    const key = entry.groupKey === null ? `page:${entry.slug}` : newOrder.shift()!.key;
    orderOf.set(key, next);
    next += 1;
  });

  const nextPages = pages.map((page) => {
    const order = orderOf.get(`page:${page.slug}`);
    return order === undefined || !page.nav || page.nav.order === order ? page : { ...page, nav: { ...page.nav, order } };
  });
  const nextGroups = after.map((group) => {
    const order = orderOf.get(group.key);
    if (order === undefined || group.order === order) return group;
    const numbered = { ...group, order };
    carryListRowKey(group, numbered);
    return numbered;
  });
  return { pages: nextPages, groups: nextGroups };
}

/** Each row with key "" (just added) gets the next free number after the top-level line, as `nextNavOrder` gives a page. */
function withNewRowsAtEnd(pages: readonly Page[], groups: NavGroupRow[]): NavGroupRow[] {
  if (groups.every((group) => group.key !== "")) return groups;
  const orders = [0];
  for (const page of pages) if (page.nav?.area === "header" && !page.nav.group) orders.push(page.nav.order);
  for (const group of groups) if (group.key !== "") orders.push(group.order);
  let next = Math.max(...orders) + 1;
  return groups.map((group) => {
    if (group.key !== "") return group;
    const placed = { ...group, order: next };
    next += 1;
    carryListRowKey(group, placed);
    return placed;
  });
}

/** Which way a page moves in its menu line: toward the start (left in the bar, up in a group) or the end. */
export type MenuMove = "earlier" | "later";

/**
 * What the ⋯ menu may offer a page that is in the header menu: `top` (left/right in the bar, groups share the
 * line) or `group` (up/down), and whether each way has a link the menu shows. «Αρχική» has none (`null`: it is
 * always first); a page outside the header menu, in the footer's legal row, or one the menu does not draw
 * (switched off, not served, no Greek menu title, in a group the menu drops) is `"outside"`.
 */
type MenuMoves = { area: "top" | "group"; canEarlier: boolean; canLater: boolean } | "outside" | null;

/** The pages of one header group by `order`; a tie keeps `pages[]` order. */
function groupMenuLine(pages: readonly Page[], groupKey: string): MenuLineEntry[] {
  const line: MenuLineEntry[] = [];
  pages.forEach((page, rank) => {
    if (page.nav?.area === "header" && page.nav.group === groupKey) line.push({ order: page.nav.order, rank, groupKey: null, slug: page.slug });
  });
  return line.sort((a, b) => a.order - b.order || a.rank - b.rank);
}

/** Which pages and groups the header menu draws (`buildHeaderNav`, Greek): see `drawnInMenu`. */
interface DrawnInMenu {
  page: (slug: string) => boolean;
  group: (key: string) => boolean;
}

/**
 * What the header menu draws, decided as `buildHeaderNav` does: a page the site serves with a Greek menu title; a
 * group with a Greek title and something in it (a drawn page, its own served page, or generated children). A group
 * with a `source` counts as drawn: only the readers know its generated children (fail open). A move that counted
 * a link the menu drops would change numbers and nothing on the screen.
 */
function drawnInMenu(content: Content): DrawnInMenu {
  const routable = new Set(routablePages(resolvedPages(content), SECTION_TYPE_SET).map((page) => page.slug));
  const pageBySlug = new Map(content.pages.map((page) => [page.slug, page]));
  const pageDrawn = (slug: string) => routable.has(slug) && Boolean(pageBySlug.get(slug)?.nav?.label.el.trim());
  const groupDrawn = (key: string) => {
    const group = content.site.header.groups.find((candidate) => candidate.key === key);
    if (!group || !group.label.el.trim()) return false;
    if (group.source || (group.page && routable.has(group.page))) return true;
    return content.pages.some((page) => page.nav?.area === "header" && page.nav.group === key && pageDrawn(page.slug));
  };
  return { page: pageDrawn, group: groupDrawn };
}

/** The menu line a page stands in, its place in it, and which entries of the line the menu draws. */
interface MenuPlace {
  line: MenuLineEntry[];
  index: number;
  area: "top" | "group";
  drawn: boolean[];
}

/** Where page `slug` stands in the header menu; `null` when it is not there or the menu does not draw it. */
function menuPlaceOf(content: Content, slug: string): MenuPlace | null {
  const nav = content.pages.find((page) => page.slug === slug)?.nav;
  if (!nav || nav.area !== "header" || slug === "home") return null;
  const header = content.site.header;
  const area = nav.group ? "group" : "top";
  const line = nav.group ? groupMenuLine(content.pages, nav.group) : topLevelMenuLine(content.pages, header.groups, header.homeLink);
  const index = line.findIndex((entry) => entry.groupKey === null && entry.slug === slug);
  const shows = drawnInMenu(content);
  if (index < 0 || !shows.page(slug) || (nav.group && !shows.group(nav.group))) return null;
  const drawn = line.map((entry) => (entry.groupKey === null ? shows.page(entry.slug) : shows.group(entry.groupKey)));
  return { line, index, area, drawn };
}

/** A home link first and below 1 (0 on every site the editor made) is not part of what moves: it keeps its number. */
function holdsHomeFirst(line: readonly MenuLineEntry[]): boolean {
  return line[0]?.groupKey === null && line[0].slug === "home" && line[0].order < FIRST_MENU_NUMBER;
}

/** The nearest entry the menu draws before (`earlier`) or after the page; -1 when there is none. A home link held first never counts. */
function drawnNeighbour(place: MenuPlace, move: MenuMove): number {
  const step = move === "earlier" ? -1 : 1;
  const first = holdsHomeFirst(place.line) ? 1 : 0;
  for (let index = place.index + step; index >= first && index < place.line.length; index += step) {
    if (place.drawn[index]) return index;
  }
  return -1;
}

/** See `MenuMoves`. */
export function pageMenuMoves(content: Content, slug: string): MenuMoves {
  if (slug === "home") return null;
  const place = menuPlaceOf(content, slug);
  if (!place) return "outside";
  return { area: place.area, canEarlier: drawnNeighbour(place, "earlier") >= 0, canLater: drawnNeighbour(place, "later") >= 0 };
}

/**
 * The page one place earlier or later in its menu line (UXF2-B4-B): the line is put in the order the menu draws
 * it, the page goes past its nearest shown neighbour (a group is a neighbour in the bar; a link the menu drops is
 * not), and the line is renumbered 1, 2, 3… so a tie (two pages numbered 3) cannot hide the move. Only numbers
 * that change are written; the same document comes back when the page cannot move, so a stray call records no
 * undo step. One document = one undo step.
 */
export function movePageInMenu(content: Content, slug: string, move: MenuMove): Content {
  if (slug === "home") return content;
  const place = menuPlaceOf(content, slug);
  if (!place) return content;
  const neighbour = drawnNeighbour(place, move);
  if (neighbour < 0) return content;
  // Out of its slot and into the neighbour's: the neighbour (and any dropped link between) shifts one place.
  const line = [...place.line];
  const [moved] = line.splice(place.index, 1);
  line.splice(neighbour, 0, moved);

  const orderOf = new Map<string, number>();
  let next = FIRST_MENU_NUMBER;
  line.forEach((entry, index) => {
    if (index === 0 && holdsHomeFirst(line)) return;
    orderOf.set(entry.groupKey === null ? `page:${entry.slug}` : entry.groupKey, next);
    next += 1;
  });

  const pages = content.pages.map((page) => {
    const order = orderOf.get(`page:${page.slug}`);
    return order === undefined || !page.nav || page.nav.order === order ? page : { ...page, nav: { ...page.nav, order } };
  });
  const groups = content.site.header.groups.map((group) => {
    const order = orderOf.get(group.key);
    if (order === undefined || group.order === order) return group;
    const numbered = { ...group, order };
    carryListRowKey(group, numbered);
    return numbered;
  });
  return { ...content, pages, site: { ...content.site, header: { ...content.site.header, groups } } };
}

function localized(text: string): { el: string; en: string } {
  return { el: text.trim(), en: "" };
}

/** The one `legal` section a new legal page starts with: the spec's defaults, as the insert picker adds it. */
function legalSections(): Page["sections"] {
  const legal = specFor("legal");
  return [{ type: "legal", props: legal ? defaultPropsFor(legal) : {} }];
}

/**
 * A new, enabled page at `slug`, appended to the page list and to the end of the header menu under `title`,
 * holding the sections of its `kind` (`page-kinds.ts`): by default one «Ελεύθερο κείμενο» section as the insert
 * picker would add it (the prose spec's defaults, whose placeholder body says what to do) headed by `title` — the
 * page's first heading, so its `<h1>`; «Πολυμέσα» seeds the video, podcast and (hidden) audiobook sections. A legal
 * address (`LEGAL_SLUGS`) instead makes a legal page: the footer's legal row and one «legal» section, whatever the kind.
 */
export function addPage(content: Content, input: { slug: string; title: string; kind?: PageKind }): Content {
  if (validateNewPageSlug(content, input.slug) || pageTitleProblem(input.title)) return content;
  // A legal address (privacy, terms, cookies) makes a legal page: in the footer's legal row, with the legal section (AUD-24-d-001).
  if (LEGAL_SLUGS.has(input.slug)) {
    const legalPage: Page = {
      slug: input.slug,
      enabled: true,
      seo: null,
      nav: { label: localized(input.title), order: nextNavOrder(content, "legal"), area: "legal", group: null },
      sections: legalSections(),
    };
    return { ...content, pages: [...content.pages, legalPage] };
  }
  const page: Page = {
    slug: input.slug,
    enabled: true,
    seo: null,
    nav: { label: localized(input.title), order: nextNavOrder(content, "header"), area: "header", group: null },
    sections: PAGE_KINDS[input.kind ?? DEFAULT_PAGE_KIND].seed(input.title),
  };
  return { ...content, pages: [...content.pages, page] };
}

/**
 * Whether page `slug` can be copied: only when the site would serve the copy, that is when its visible
 * sections build it — at least one, every one a registry type (`isSectionBuiltPage`). A copy of a page with
 * every section hidden, or with a section type no renderer draws, would never be served. The Pages tab offers
 * «Διπλότυπο σελίδας» only where this is true.
 */
export function canDuplicatePage(content: Content, slug: string): boolean {
  const page = content.pages.find((candidate) => candidate.slug === slug);
  if (!page) return false;
  const sections = visibleSectionEntries(content, page.sections).map(({ section }) => section);
  // `PLACEHOLDER_SLUG` stands for any address a copy may take.
  return isSectionBuiltPage(PLACEHOLDER_SLUG, sections, SECTION_TYPE_SET);
}

/**
 * A copy of page `slug` at `newSlug`, inserted right after it: the same sections (deep copies, new keys),
 * switch and behaviours (not `navLeft`: the copy has its own entry), named `title` in the menu where the original sits (its area and group; the header
 * when the original is not in the menu), and without the original's search-engine title and description — a
 * copy that kept them would compete with the original in search results. The same document when the site would
 * not serve the copy (`canDuplicatePage`).
 */
export function duplicatePage(content: Content, slug: string, newSlug: string, title: string): Content {
  const index = content.pages.findIndex((page) => page.slug === slug);
  if (index < 0 || !canDuplicatePage(content, slug) || validateNewPageSlug(content, newSlug) || pageTitleProblem(title)) {
    return content;
  }
  const source = content.pages[index];
  const area: NavArea = source.nav?.area ?? "header";
  const group = area === "header" && source.slug !== "home" ? (source.nav?.group ?? null) : null;
  const copy: Page = {
    ...structuredClone(source),
    slug: newSlug,
    seo: null,
    nav: { label: localized(title), order: nextNavOrder(content, area, group), area, group },
  };
  delete copy.navLeft;
  const pages = content.pages.slice();
  pages.splice(index + 1, 0, copy);
  return { ...content, pages };
}

/**
 * Whether a page has a name to change: its name IS its menu label, so a page outside the menu has none (it is
 * listed by its address). Putting it in the menu is a visible choice of «Ρυθμίσεις σελίδας», never a side
 * effect of a rename.
 */
export function canRenamePage(page: Pick<Page, "nav">): boolean {
  return page.nav !== null && page.nav !== undefined;
}

/**
 * Page `slug` renamed: its Greek menu label becomes `title` (the English one is kept). A page outside the menu
 * (`canRenamePage` false) is left as it is — renaming must never publish a new link in the site's menu.
 */
export function renamePage(content: Content, slug: string, title: string): Content {
  const page = content.pages.find((candidate) => candidate.slug === slug);
  if (!page?.nav || pageTitleProblem(title)) return content;
  if (page.nav.label.el === title.trim()) return content;
  return replacePage(content, { ...page, nav: { ...page.nav, label: { ...page.nav.label, el: title.trim() } } });
}

/**
 * Whether a page may be deleted or switched off: every page but the home page (the locale root) and the legal
 * pages (privacy, terms, cookies), which the site's footer and forms link to.
 */
export function canDeletePage(slug: string): boolean {
  return slug !== "home" && !LEGAL_SLUGS.has(slug);
}

/** Why page `slug` cannot be deleted or switched off, or `null` when it can (shown as the greyed item's reason). */
export function pageLockReason(slug: string): string | null {
  if (canDeletePage(slug)) return null;
  return slug === "home"
    ? ui("Η αρχική σελίδα δεν μπορεί να διαγραφεί.")
    : ui("Οι νομικές σελίδες δεν διαγράφονται· ο ιστότοπος τις συνδέει στο υποσέλιδο.");
}

/** Page `slug` switched on or off (off: kept in the document, not published). The home page stays on. */
export function setPageEnabled(content: Content, slug: string, enabled: boolean): Content {
  const page = content.pages.find((candidate) => candidate.slug === slug);
  if (!page || page.enabled === enabled || (!enabled && !canDeletePage(slug))) return content;
  return replacePage(content, { ...page, enabled });
}

/** The document without page `slug`. The home page and the legal pages are never deleted. */
export function deletePage(content: Content, slug: string): Content {
  if (!canDeletePage(slug) || !content.pages.some((page) => page.slug === slug)) return content;
  return { ...content, pages: content.pages.filter((page) => page.slug !== slug) };
}

/** How many chosen pages the editor remembers (`chosenPages`). */
const PAGE_TRAIL_MAX = 8;

/**
 * The pages the operator chose to edit, newest first, after choosing `slug`: each page once, the last few only.
 * The editor keeps this trail instead of one slug, because pages come and go under it — see `activePageOf`.
 */
export function chosenPages(trail: readonly string[], slug: string): string[] {
  return [slug, ...trail.filter((earlier) => earlier !== slug)].slice(0, PAGE_TRAIL_MAX);
}

/**
 * The page the editor shows: the most recently chosen page the document still has, else its first page, else
 * `null` (a document without pages). A chosen page can leave the document without being deleted by hand — «Νέα
 * σελίδα» or a copy that is undone, a delete that is redone, a version from the history that lacks it — and the
 * editor must then stand on a page that exists (the one chosen before it), never on none. A page that comes
 * back (a redo) is the active one again.
 */
export function activePageOf<P extends { slug: string }>(pages: readonly P[], trail: readonly string[]): P | null {
  for (const slug of trail) {
    const page = pages.find((candidate) => candidate.slug === slug);
    if (page) return page;
  }
  return pages[0] ?? null;
}
