import type { Content, Presence } from "./schema";

/**
 * The platforms of `presence` (`schema.ts`) — the one list of them, and of which ones each vertical's sites
 * use. The presence-links section, the editor's forms (`field-specs/site.ts`, `field-specs/media.ts`) and the
 * intake check (`restoria/intake/validate.ts`) all read these two, so a platform added to the schema is added
 * here once. Types only from the schema: safe in the public bundle and in the editor's.
 */

/** Every platform, the shared ones first, then the clinic's: the order forms list them in. */
export const PRESENCE_PLATFORMS = [
  "google",
  "googleMaps",
  "doctoranytime",
  "xrysosOdigos",
  "vrisko",
] as const satisfies readonly (keyof Presence)[];

export type PresencePlatform = (typeof PRESENCE_PLATFORMS)[number];

/**
 * Which platforms each vertical's sites have a reason to show, in the order the presence-links section draws
 * them. Not a rule of the schema (`Presence` allows every platform on any document): a link set for another
 * vertical's platform is simply not drawn by that section, and the editor still shows its field.
 */
export const PRESENCE_KEYS_BY_VERTICAL: Readonly<Record<Content["vertical"], readonly PresencePlatform[]>> = {
  doctor: ["doctoranytime", "google", "googleMaps", "xrysosOdigos", "vrisko"],
};

/**
 * The profiles a page lists (UXF2-B6-D, B6-16): a page that already draws a map leaves out the «Google Maps» link, which
 * would be a second way to the same map next to the map's own «Άνοιγμα στους Χάρτες Google». Only the page's own list:
 * the site's presence, the footer and the structured data keep it.
 */
export function presenceForPage(presence: Presence, pageHasMap: boolean): Presence {
  return pageHasMap ? { ...presence, googleMaps: null } : presence;
}

/**
 * The verticals whose sites use a platform, as a field spec's `verticals` (`field-spec.ts`): nothing for a
 * platform every vertical uses. Every form that lists the platforms marks its fields and options with it — the
 * Ιστότοπος tab's «Διαδίκτυο», the presence-links section's names, the reviews strip's sources —
 * and `fieldsForVertical` then leaves out another vertical's platforms unless something is stored for them.
 * One rule, stated once.
 */
export function platformVerticals(key: PresencePlatform): { verticals?: readonly Content["vertical"][] } {
  const all = Object.keys(PRESENCE_KEYS_BY_VERTICAL) as Content["vertical"][];
  const using = all.filter((vertical) => PRESENCE_KEYS_BY_VERTICAL[vertical].includes(key));
  return using.length === all.length ? {} : { verticals: using };
}
