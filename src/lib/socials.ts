import type { MessengerLink } from "@/lib/messengers";

/**
 * The social platforms the footer can link to, in DISPLAY order — the ONE list (plan 33). A platform
 * without a URL renders nothing. `schema.ts` (`contact.socials`) spells the same keys out by hand, which
 * is greppable and matches the file; `schema.test.ts` fails when the two drift apart, and the
 * readers, the icons and the footer all derive from this list.
 *
 * Chat apps (WhatsApp, Viber, Telegram) are NOT social platforms and must never be added here:
 * `buildSameAs` (structured-data.ts) publishes `Object.values(socials)` as JSON-LD `sameAs`, so a
 * `whatsapp` key would announce `https://wa.me/<mobile digits>` to search engines as an identity page.
 * They are derived from `contact.mobile` in `src/lib/messengers.ts`.
 *
 * PURE: it must not import content, readers or the schema (the readers-factory greps stay at baseline);
 * the one import above is a TYPE from `messengers.ts`, erased at runtime.
 */
export const SOCIAL_PLATFORMS = [
  { key: "linkedin", label: "LinkedIn" },
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "tiktok", label: "TikTok" },
  { key: "youtube", label: "YouTube" },
  { key: "x", label: "X" },
  { key: "threads", label: "Threads" },
  { key: "pinterest", label: "Pinterest" },
] as const;

export type SocialKey = (typeof SOCIAL_PLATFORMS)[number]["key"];
export type SocialUrls = Record<SocialKey, string | null>;

/** The platforms that have a usable URL, in list order (never input order). */
export function visibleSocials(
  urls: Partial<Record<SocialKey, string | null | undefined>>,
): { key: SocialKey; label: string; url: string }[] {
  return SOCIAL_PLATFORMS.flatMap(({ key, label }) => {
    const url = urls[key]?.trim();
    return url ? [{ key, label, url }] : [];
  });
}

/** The practice's booking profile (`presence.doctoranytime`): the one non-social link the row can lead with. */
export type BookingKey = "doctoranytime";

/** `raw` trimmed when it is a real https URL, else null (null, "", http:, a bare host, junk). Never throws. */
export function httpsUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const url = raw.trim();
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** One circle in the row: the booking profile, a chat app derived from `contact.mobile`, or a social profile. */
type SocialLinkItem =
  | { kind: "booking"; key: BookingKey; label: string; href: string; external: true }
  | ({ kind: "messenger" } & MessengerLink)
  | { kind: "social"; key: SocialKey; label: string; href: string; external: true };

/**
 * The row to draw, in this order: the DoctorAnytime profile (`doctorAnytimeUrl`, only when it is an https
 * URL), the chat circles (WhatsApp, Viber: the order `messengerLinks` returns), then the social profiles in
 * SOCIAL_PLATFORMS order. Chat links are never social URLs: they come from `getContactFacts().messengers`,
 * not from `contact.socials` (see src/lib/messengers.ts).
 */
export function socialLinkItems(
  urls: Partial<Record<SocialKey, string | null | undefined>>,
  messengers: readonly MessengerLink[] = [],
  doctorAnytimeUrl: string | null | undefined = null,
): SocialLinkItem[] {
  const booking = httpsUrl(doctorAnytimeUrl);
  const lead: SocialLinkItem[] = booking
    ? [{ kind: "booking", key: "doctoranytime", label: "DoctorAnytime", href: booking, external: true }]
    : [];
  return [
    ...lead,
    ...messengers.map((m): SocialLinkItem => ({ kind: "messenger", ...m })),
    ...visibleSocials(urls).map(
      ({ key, label, url }): SocialLinkItem => ({ kind: "social", key, label, href: url, external: true }),
    ),
  ];
}
