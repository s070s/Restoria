/**
 * WhatsApp / Viber chat links derived from ONE mobile number (`contact.mobile`).
 *
 * PURE: imports nothing (not content, readers or schema), so schema.ts, the
 * readers, the audit scripts and the admin can all use it.
 *
 * The links are built here from a validated number; they are never stored as
 * URLs in `contact.socials` (a `viber://` link is not an http(s) `Url`, and
 * `buildSameAs` would publish a `wa.me/<number>` link as an identity claim).
 * The mobile never appears in JSON-LD and is never printed as text.
 */

export type MessengerKey = "whatsapp" | "viber";

export interface Mobile {
  /** "+306912345678" */
  e164: string;
  /** "306912345678": exactly what https://wa.me/<digits> wants */
  digits: string;
  /** Greek numbers: "6912345678"; foreign numbers: the digits again */
  national: string;
  /** true for the reserved, never-assigned ranges used as placeholders */
  placeholder: boolean;
}

export interface MessengerLink {
  key: MessengerKey;
  /** Brand name; the accessible name is built from it by the caller. */
  label: string;
  href: string;
  /** true = an https link that may open in a new tab. A custom-scheme link
   *  (viber://) must NOT get target="_blank": desktop browsers leave a blank
   *  tab behind when the scheme handler takes over. */
  external: boolean;
}

// Everything people type or paste between the digits: whitespace (incl. NBSP),
// ( ) . - en/em dash /, and the invisible marks WhatsApp/Contacts add when a
// number is copied (zero-width space, LRM/RLM, LRE..RLO/PDF, word joiner,
// bidi isolates, BOM).
const SEPARATORS =
  /[\s\u00a0\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff().\-\u2013\u2014/]/g;
const GREEK_MOBILE = /^30(69\d{8})$/; // 30 + 69 + 8 digits
const GREEK_NATIONAL = /^69\d{8}$/;
const E164_DIGITS = /^[1-9]\d{7,14}$/; // ITU-T E.164: at most 15 digits
// Ofcom's permanently reserved drama range 07700 900000-900999 and the all-zero
// Greek mobile: neither can reach a real subscriber. `placeholder` is the ONE
// detector the editor warning, audit-content and seo-checklist share.
const PLACEHOLDER = /^(?:447700900\d{3}|306900000000)$/;

/** null when `raw` is not a usable chat number. Never throws. */
export function parseMobile(raw: unknown): Mobile | null {
  if (typeof raw !== "string") return null;
  let s = raw.trim().replace(SEPARATORS, "");
  if (s === "") return null;

  if (s.startsWith("+")) s = s.slice(1);
  else if (s.startsWith("00")) s = s.slice(2);
  else if (GREEK_NATIONAL.test(s)) s = `30${s}`;
  else if (!GREEK_MOBILE.test(s)) return null; // ambiguous national number

  if (!/^\d+$/.test(s)) return null;
  const greek = GREEK_MOBILE.exec(s);
  if (s.startsWith("30") && !greek) return null; // Greek landline, pager, typo
  if (!greek && !E164_DIGITS.test(s)) return null;
  return {
    e164: `+${s}`,
    digits: s,
    national: greek ? greek[1] : s,
    placeholder: PLACEHOLDER.test(s),
  };
}

/** true when `raw` is a usable number that is one of the reserved demo numbers (never a real subscriber). */
export const isPlaceholderMobile = (raw: unknown): boolean => parseMobile(raw)?.placeholder === true;

export const whatsappHref = (m: Mobile, text?: string): string =>
  `https://wa.me/${m.digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

/** Personal-account chat link. Community-known, NOT in Viber's own docs (its
 *  developer hub documents bots only and `viber.me/<number>` works only for
 *  registered Viber Business accounts): verify on real phones (h33-01). */
export const viberHref = (m: Mobile): string => `viber://chat?number=%2B${m.digits}`;

/**
 * The «(χρειάζεται την εφαρμογή Viber)» note a chat link carries (UXF2-B6-D, B6-27), or null: only the `viber://`
 * link opens nothing on a device without its app; WhatsApp's https link falls back to its web page.
 */
export function appNoticeFor(key: MessengerKey, notice: string | undefined): string | null {
  return key === "viber" && notice ? notice : null;
}

/** A chat circle's name (`aria-label` and `title` alike) with that note added, when the link has one. */
export function nameWithAppNotice(name: string, key: MessengerKey, notice: string | undefined): string {
  const appNotice = appNoticeFor(key, notice);
  return appNotice ? `${name} ${appNotice}` : name;
}

/** The links to draw, WhatsApp first; [] when there is no usable number.
 *  `enabled` is `contact.mobileApps`; a missing/null value means both on. */
export function messengerLinks(
  raw: unknown,
  enabled: Partial<Record<MessengerKey, boolean>> | null = {},
): MessengerLink[] {
  const m = parseMobile(raw);
  if (!m) return [];
  const out: MessengerLink[] = [];
  if (enabled?.whatsapp !== false)
    out.push({ key: "whatsapp", label: "WhatsApp", href: whatsappHref(m), external: true });
  if (enabled?.viber !== false)
    out.push({ key: "viber", label: "Viber", href: viberHref(m), external: false });
  return out;
}
