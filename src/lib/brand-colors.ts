import type { MessengerKey } from "@/lib/messengers";
import type { BookingKey, SocialKey } from "@/lib/socials";

/**
 * `site.footer.brandIcons` (plan 36): whether the footer's round link icons (DoctorAnytime, WhatsApp, Viber and the
 * social profiles) wear their app's own colour.
 * - "off" (default): today's neutral circles, byte for byte;
 * - "hover": neutral circles with the apps' real marks, filled with the app's colour while pointed at or focused;
 * - "always": the app's colour all the time.
 *
 * PURE and React-free: `schema.ts` derives its enum from this list.
 */
export const BRAND_ICON_MODES = ["off", "hover", "always"] as const;
export type BrandIconMode = (typeof BRAND_ICON_MODES)[number];

/** Every round link icon the footer can draw. */
export type BrandKey = SocialKey | MessengerKey | BookingKey;

/**
 * Each app's official colour, chosen so a WHITE mark on it keeps at least 3:1 contrast (WCAG 1.4.11, non-text
 * contrast; `brand-icons.test.ts` checks every entry). Where an app's bright colour fails with white, its darker
 * official shade is used. Sources (2026-10-04):
 * - Viber: Viber Brand Center, «Main Purple» #7360F2;
 * - WhatsApp: the darker official «teal green» #128C7E (the light #25D366 gives only 1.98:1 with white);
 * - DoctorAnytime: the blue circle of doctoranytime.gr's own icon (`/favicon-rbd/favicon.svg`);
 * - the others: Simple Icons' brand data (it cites each brand's guidelines); LinkedIn's #0A66C2 is its brand blue.
 * TikTok, X and Threads are black brands.
 */
export const BRAND_COLORS: Readonly<Record<BrandKey, string>> = {
  doctoranytime: "#0039D8",
  whatsapp: "#128C7E",
  viber: "#7360F2",
  linkedin: "#0A66C2",
  instagram: "#FF0069",
  facebook: "#0866FF",
  tiktok: "#000000",
  youtube: "#FF0000",
  x: "#000000",
  threads: "#000000",
  pinterest: "#BD081C",
};
