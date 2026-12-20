/**
 * `site.header.mobileLayout` — how the header and the menu sheet look below the desktop breakpoint.
 *
 * - `"start"` (default): today's header — wordmark (and logo, when there is one) on the left,
 *   hamburger on the right, the sheet slides in from the right.
 * - `"centered"`: hamburger on the LEFT, the logo mark centred, the name only for screen readers
 *   (drawn from `xl` up); the sheet slides in from the left with its own top bar (× where the
 *   hamburger was, the mark, an empty spacer). A centred header needs a mark to centre, so it
 *   only takes effect when `identity.logo` is set — otherwise the classic header renders.
 *
 * Kept pure and React-free: `schema.ts` derives its enum from `MOBILE_LAYOUTS` and `navbar.tsx`
 * (a client component) asks `centeredLogoUrl` instead of re-deriving «effective» inline.
 */
export const MOBILE_LAYOUTS = ["start", "centered"] as const;
export type MobileLayout = (typeof MOBILE_LAYOUTS)[number];

/**
 * The mark to centre, or `null` when the classic header applies (layout `"start"`, or `"centered"`
 * on a site without a logo). `navbar.tsx` hands `MobileNav` this value as its `logoUrl`, so
 * «logoUrl set» keeps meaning «centred sheet» there.
 */
export function centeredLogoUrl(layout: MobileLayout | undefined, logoUrl: string | null): string | null {
  return layout === "centered" && logoUrl ? logoUrl : null;
}

/**
 * `site.header.mobileMenu` (plan 42) — how the phone menu looks below the desktop breakpoint (`lg`).
 *
 * - `"drawer"` (default, also when the key is absent): today's hamburger and side panel, byte for byte.
 * - `"bar"`: a row of the menu's pages under the header that scrolls sideways; a group opens a second row with
 *   its pages. The header has no hamburger then.
 * - `"tabs"`: a tab bar at the bottom of the screen with at most `TAB_BAR_SLOTS` buttons; «Περισσότερα» opens the
 *   rest in a sheet from the bottom.
 * - `"top"`: everything stays in the header, nothing scrolls or hides: the name and the header's tools on the first
 *   row, every page on the next one, centred and wrapping onto another row only when it must.
 */
export const MOBILE_MENUS = ["drawer", "bar", "tabs", "top"] as const;

/**
 * The height of one row of the bar (3.25 rem = a 44 px button and 4 px above and below it). `navbar.tsx` puts a
 * spacer of the same height under the fixed header, so a page starts below the bar, not under it. Here, not in
 * `mobile-menu-bar.tsx`, so the navbar needs no code of the bar itself.
 */
export const BAR_ROW_HEIGHT = "h-13";
export type MobileMenuStyle = (typeof MOBILE_MENUS)[number];
export const DEFAULT_MOBILE_MENU: MobileMenuStyle = "drawer";

/** How many buttons the bottom tab bar holds, «Περισσότερα» included: five still leave each one ~64 px at 320 px. */
export const TAB_BAR_SLOTS = 5;

/**
 * Where a toast sits while the tab bar is on screen: just above it (`SiteShell` hands it to the toast area). Here,
 * not in the tab bar's client file: the server-rendered shell reads it as a plain value.
 */
export const TAB_BAR_TOAST_OFFSET = "calc(4.5rem + env(safe-area-inset-bottom))";

/** The tab bar's buttons, and what «Περισσότερα» holds (`more` is null when there is no «Περισσότερα» button). */
interface TabBarSplit<Item> {
  tabs: Item[];
  more: Item[] | null;
}

/**
 * Which menu items get a button of their own on the tab bar. All of them while they fit in `TAB_BAR_SLOTS`, unless
 * the sheet has something else to hold (`hasExtras`: the header button or the language switch, which the phone
 * header has no room for); otherwise the first ones, and the last slot is «Περισσότερα».
 */
export function splitTabItems<Item>(items: readonly Item[], hasExtras: boolean): TabBarSplit<Item> {
  if (items.length <= TAB_BAR_SLOTS && !hasExtras) return { tabs: [...items], more: null };
  const ownSlots = TAB_BAR_SLOTS - 1;
  return { tabs: items.slice(0, ownSlots), more: items.slice(ownSlots) };
}

/**
 * Where the arrow keys move the focus along the menu bar's row of `count` links and buttons, from `index`: one
 * step left or right (stopping at the ends), Home and End to the first and the last. null = a key the row ignores.
 */
export function rowFocusIndex(key: string, index: number, count: number): number | null {
  const last = count - 1;
  if (key === "ArrowRight") return Math.min(last, index + 1);
  if (key === "ArrowLeft") return Math.max(0, index - 1);
  if (key === "Home") return 0;
  if (key === "End") return last;
  return null;
}

/** The pictures a tab can show; `TAB_GLYPHS` in `mobile-tab-bar.tsx` draws each one. */
const TAB_ICONS = ["home", "person", "contact", "list", "articles", "gallery", "calendar", "help", "price", "place", "page"] as const;
export type TabIcon = (typeof TAB_ICONS)[number];

/** Words in a page's slug that pick its picture, checked in this order (slugs are Latin, e.g. `services/consultation`). */
const TAB_ICON_WORDS: ReadonlyArray<readonly [word: string, icon: TabIcon]> = [
  ["contact", "contact"],
  ["epikoinonia", "contact"],
  ["about", "person"],
  ["doctor", "person"],
  ["team", "person"],
  ["iatros", "person"],
  ["service", "list"],
  ["ypiresies", "list"],
  ["blog", "articles"],
  ["article", "articles"],
  ["news", "articles"],
  ["arthra", "articles"],
  ["gallery", "gallery"],
  ["photo", "gallery"],
  ["book", "calendar"],
  ["appointment", "calendar"],
  ["rantevou", "calendar"],
  ["faq", "help"],
  ["question", "help"],
  ["price", "price"],
  ["timokatalogos", "price"],
  ["location", "place"],
  ["map", "place"],
];

/** The picture a known word in the slug picks, or null. */
function iconFromSlug(slug: string): TabIcon | null {
  if (slug === "home") return "home";
  const lower = slug.toLowerCase();
  const match = TAB_ICON_WORDS.find(([word]) => lower.includes(word));
  return match ? match[1] : null;
}

/**
 * A tab's picture from its page: the home page or a known word in the slug, else a page. A menu group takes its own
 * page's picture when it has one that says something, else a list.
 */
export function tabIcon(item: { type: "link"; slug: string } | { type: "group"; page?: { slug: string } }): TabIcon {
  if (item.type === "link") return iconFromSlug(item.slug) ?? "page";
  const fromPage = item.page ? iconFromSlug(item.page.slug) : null;
  return fromPage ?? "list";
}
