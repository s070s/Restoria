import type { SiteMotion } from "@/lib/animation/components";
import type { FormDefinition } from "@/lib/schema";
import type { SiteActions } from "@/lib/site-actions";
import type { Locale } from "@/lib/types";

/*
 * What the part components draw from besides a tree's own props (plan 42 phase 2): built by the registry entry from
 * the readers (`partsData` in `section-data.ts`) and handed down, because a site component never reads content.
 */

/** `readers.mediaUrl`: a `content/media/…` path → the URL to draw (the preview's staged files included). */
export type MediaUrlFn = (path: unknown) => string | null;

/** `readers.mediaDimensions`: a picture's pixel size when known. */
export type MediaDimensionsFn = (path: unknown) => { width: number; height: number } | null;

/** `integrations.calcom`: the account and the event type its inline widget books. */
export interface CalcomAccount {
  username: string | null;
  eventType: string | null;
}

export interface PartsData extends SiteMotion {
  locale: Locale;
  mediaUrl: MediaUrlFn;
  mediaDimensions: MediaDimensionsFn;
  /** `readers.getSiteActions(locale)`: the site's booking link and phone. */
  actions: Pick<SiteActions, "call" | "book">;
  /** A `forms[]` entry by id, or null. */
  formDefinition: (id: string) => FormDefinition | null;
  turnstileSiteKey: string | null;
  deliveryEnabled: boolean;
  /** RS-UI-C01 «Εύκολη χρήση» (`site.easyUse`): the form's large consent row. Set only while on. */
  easyUse?: true;
  /** `contact.email` and `contact.phone`: what a form that cannot send offers instead (UXF-09). Unset where the data has none. */
  contactEmail?: string | null;
  contactPhone?: string | null;
  /** The site's own map (`map-embed`'s address), for a map part with no embed address of its own. */
  siteMapUrl: string | null;
  /** The site's Cal.com account (`integrations.calcom`), for the booking slot; both halves or no widget. */
  calcom: CalcomAccount;
  /** A booking slot that is not the page's own first one (a later section, a pop-up's): it carries no link-target id. */
  laterBookingSlot?: boolean;
  /**
   * The editor preview only (plan 42 phase 4): drawn part id → the stored part it comes from (`partOrigins`). When
   * set, every drawn part but the root is wrapped in a `display: contents` mark (`data-part`) the builder reads;
   * the site never sets it, so its markup is unchanged.
   */
  origins?: ReadonlyMap<string, string>;
}

/**
 * `data` with the site's component defaults and the section's context (`components`, `section`: RS-ANIM-02, design 4.3), each
 * key only when set; `data` itself, untouched, when neither is, so a site that sets no animation draws exactly as before.
 */
export function withSiteMotion(data: PartsData, motion: SiteMotion): PartsData {
  if (motion.components === undefined && motion.section === undefined) return data;
  return { ...data, ...(motion.components === undefined ? {} : { components: motion.components }), ...(motion.section === undefined ? {} : { section: motion.section }) };
}

/**
 * The data of a tree that draws only its own words (a preset with no picture, action, form or map): nothing to
 * draw from. Its locale is never read (only a form reads it).
 */
export const NO_SITE_DATA: PartsData = {
  locale: "el",
  mediaUrl: () => null,
  mediaDimensions: () => null,
  actions: { call: null, book: null },
  formDefinition: () => null,
  turnstileSiteKey: null,
  deliveryEnabled: false,
  siteMapUrl: null,
  calcom: { username: null, eventType: null },
};
