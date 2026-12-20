/**
 * The site's three quick actions — call, book, directions — derived from content the
 * owner already keeps (plan 34 DESIGN §5.3): `contact.phone`, `site.header.cta`,
 * `presence.doctoranytime` / `presence.googleMaps` and the shown whole address line. Nothing is
 * stored twice: the `cta-band` section and the mobile action bar (`site.mobileBar`) both
 * read `readers.getSiteActions(locale)`, so a changed phone number or booking link reaches
 * every button at once.
 *
 * Pure and zod-free (type imports only): the editor imports it for its defaults, and the
 * schema imports `MOBILE_BAR_ITEMS` from here.
 */
import { headerCta } from "@/lib/nav";
import { safeHref } from "@/lib/safe-urls";
import { phoneHref } from "@/lib/shop-pure";
import type { Locale } from "@/lib/types";

/** The buttons the mobile action bar can show, in their default order. */
export const MOBILE_BAR_ITEMS = ["call", "book", "directions"] as const;
export type MobileBarItemKind = (typeof MOBILE_BAR_ITEMS)[number];

/** `site.mobileBar` with its defaults applied. */
interface MobileBarSettings {
  enabled: boolean;
  items: MobileBarItemKind[];
}

/**
 * What a document without `site.mobileBar` reads: the bar off, and all three buttons
 * ticked for the moment the owner turns it on. The schema field is optional, so this
 * default lives here, in the reader, and is never written into a saved document.
 */
export const MOBILE_BAR_DEFAULT: Readonly<MobileBarSettings> = Object.freeze({
  enabled: false,
  items: [...MOBILE_BAR_ITEMS],
});

/** `site.mobileBar` as stored (or absent) → the settings the site uses: unknown items dropped, each item once. */
export function mobileBarSettings(stored: { enabled: boolean; items: readonly string[] } | null | undefined): MobileBarSettings {
  if (!stored) return { enabled: MOBILE_BAR_DEFAULT.enabled, items: [...MOBILE_BAR_DEFAULT.items] };
  const known: readonly string[] = MOBILE_BAR_ITEMS;
  const items = [...new Set(stored.items)].filter((kind): kind is MobileBarItemKind => known.includes(kind));
  return { enabled: stored.enabled === true, items };
}

/** One resolved action: where it leads, and whether that is another site (a new tab). */
export interface SiteAction {
  href: string;
  /** An absolute `http(s)` link. `tel:` and site paths are not. */
  external: boolean;
}

/** The book action also carries a label when the owner wrote one (see `siteActions`). */
interface BookAction extends SiteAction {
  label: string | null;
}

export interface SiteActions {
  call: SiteAction | null;
  book: BookAction | null;
  directions: SiteAction | null;
}

/** What `siteActions` reads, as the document stores it. */
export interface SiteActionsInput {
  phone: string | null | undefined;
  address: string | null | undefined;
  headerCta: { label: { el: string; en: string }; href: string } | null | undefined;
  doctoranytime: string | null | undefined;
  googleMaps: string | null | undefined;
}

const isHttp = (href: string): boolean => /^https?:\/\//i.test(href);

/** An absolute http(s) link that `safeHref` accepts, else null. */
function httpLink(raw: unknown): string | null {
  const href = safeHref(raw);
  return href && isHttp(href) ? href : null;
}

/**
 * The three actions for `locale`; an action whose data is missing is null.
 *
 * - **call** — `tel:` + `contact.phone` without spaces (`phoneHref`, the link the header's
 *   phone icon uses), when the phone has at least one digit.
 * - **book** — the header's call-to-action when it resolves (`headerCta`: a label AND a safe
 *   link), with `label` = that button's own text: a clinic's «Ραντεβού». Else the practice's
 *   DoctorAnytime profile with `label: null`, so
 *   the caller shows its neutral wording (`mobileBar.book`, `ctaBand.book`). Else null.
 * - **directions** — `presence.googleMaps` (the place's own Maps link), else a Google Maps
 *   directions link to the shown whole line (`shownFullAddress`: the stored `contact.address.full`, or the
 *   parts' line while it is empty), else null.
 */
export function siteActions(input: SiteActionsInput, locale: Locale): SiteActions {
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const call: SiteAction | null = /\d/.test(phone) ? { href: phoneHref({ phone }), external: false } : null;

  const cta = headerCta(input.headerCta ?? null, locale, input.doctoranytime);
  const profile = httpLink(input.doctoranytime);
  const book: BookAction | null = cta
    ? { href: cta.href, external: cta.external, label: cta.label }
    : profile
      ? { href: profile, external: true, label: null }
      : null;

  const maps = httpLink(input.googleMaps);
  const address = typeof input.address === "string" ? input.address.trim() : "";
  const directions: SiteAction | null = maps
    ? { href: maps, external: true }
    : address
      ? { href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`, external: true }
      : null;

  return { call, book, directions };
}

/** One button of the mobile action bar. `label` is null where the bar shows its own message. */
export interface MobileBarItem extends SiteAction {
  kind: MobileBarItemKind;
  label: string | null;
}

/**
 * The bar's buttons, in the owner's order: `[]` while the bar is off; an item whose action
 * has no data is left out (a site with no phone gets no «Κλήση»). Only the book button can
 * carry a text of its own: `bookLabel` (UXF-39: the stored `site.mobileBar.bookLabel` for the page's language, `""` when
 * none; a blank one is no text; a new doctor site stores «Ραντεβού»). Without it the bar's own word shows (`mobileBar.book`, «Ραντεβού»), never the
 * header button's longer text: every button keeps one short line (Owner 2026-12-01).
 */
export function mobileBarItems(settings: MobileBarSettings, actions: SiteActions, bookLabel: string | null | undefined = null): MobileBarItem[] {
  if (!settings.enabled) return [];
  const ownBookLabel = bookLabel?.trim() || null;
  return settings.items.flatMap((kind): MobileBarItem[] => {
    const action = actions[kind];
    if (!action) return [];
    const label = kind === "book" ? ownBookLabel : null;
    return [{ kind, href: action.href, external: action.external, label }];
  });
}
