/*
 * RS-UI-C01 «Εύκολη χρήση»: the one site switch (`site.easyUse`) that turns on larger, clearer controls for visitors.
 * Pure and React-free, so the components, the presets and the server code all ask it the same way.
 */

import { mapOpenUrl } from "@/lib/content-resolve";

/** The «Εμφάνιση»/«Απόκρυψη» words beside a row's arrow: their box, and which word each state of a `group` row shows. */
export const EASY_WORDS_CLASS = "flex shrink-0 items-center gap-2 text-sm font-normal text-muted-foreground";
export const EASY_SHOW_WORD_CLASS = "group-open:hidden";
export const EASY_HIDE_WORD_CLASS = "hidden group-open:inline";

/** From this many questions a list gets «Άνοιγμα όλων»: with fewer, opening each is quick enough. */
export const OPEN_ALL_MIN_ITEMS = 5;

/** What the one open-or-close-all button does next: true (open them all) while any item is closed. */
export function nextOpenAllState(openFlags: readonly boolean[]): boolean {
  return openFlags.some((open) => !open);
}

/** The page the easy map card links to: the embed's own map page, else a Google Maps search of the address, else none. */
export function easyMapOpenHref(src: string, address: string | undefined): string | null {
  const mapPage = mapOpenUrl(src);
  if (mapPage) return mapPage;
  return address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : null;
}

/** Whether the site has «Εύκολη χρήση» on; takes the site part of the document (`readers.getSite()`). */
export function easyUseOn(site: { easyUse?: boolean }): boolean {
  return site.easyUse === true;
}
