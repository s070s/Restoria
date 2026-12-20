/**
 * The practice's address as one page shows it (plan 42). `contact.address` keeps the Greek parts; the optional
 * `streetEn` / `areaEn` / `cityEn` are their English spelling for the /en pages. A part without English shows
 * its Greek text there, as every untranslated field does, and an address with no English part at all is
 * returned exactly as stored — so a document that never set one renders byte for byte as before.
 *
 * Pure and zod-free (type imports only): the readers, the control plane and the tests all use it.
 */
import type { Locale } from "@/lib/types";

/** The parts every address has. */
interface AddressParts {
  street: string;
  zip: string;
  area: string;
  city: string;
}

/** `contact.address` as stored: the Greek parts, the whole line, and the optional English parts. */
export interface StoredAddress extends AddressParts {
  full: string;
  streetEn?: string;
  areaEn?: string;
  cityEn?: string;
  /** The region for the structured data only (`contact.address.region`); never shown on a page. */
  region?: string;
}

/** «Οδός 1, Κέντρο, 54600 Θεσσαλονίκη»: the whole address line made from its parts (empty parts left out). */
export function fullAddressFrom(parts: AddressParts): string {
  const place = [parts.zip, parts.city].filter(Boolean).join(" ");
  return [parts.street, parts.area, place].filter(Boolean).join(", ");
}

/**
 * The whole line a page shows: the stored one, or — only while it is stored empty (a new site, or the Owner cleared
 * it) — the one the parts make (RS-UX-FIX-05, audit UX-006). A stored line is never replaced, so a site that has one
 * shows it exactly as before.
 */
export function shownFullAddress(address: StoredAddress): string {
  return address.full.trim() === "" ? fullAddressFrom(address) : address.full;
}

/**
 * Whether a whole line is stored that is not what the Greek parts make (RS-UX-FIX-05, audit UX-006): the editor says
 * so and offers «Χρήση των μερών». An empty line follows the parts, and a line with no parts to compare with has nothing to differ from, so neither differs; spaces around are no difference.
 */
export function fullAddressDiffersFromParts(address: StoredAddress): boolean {
  const stored = address.full.trim();
  const fromParts = fullAddressFrom(address);
  // No parts to use: «Χρήση των μερών» would only empty the one address there is.
  return stored !== "" && fromParts !== "" && stored !== fromParts;
}

/** The English text of one part, or the Greek one when it has none. */
function englishOr(english: string | undefined, greek: string): string {
  const trimmed = english?.trim() ?? "";
  return trimmed ? trimmed : greek;
}

/** The parts that have an English spelling, each with the key that stores it. */
const ENGLISH_ADDRESS_KEYS = { street: "streetEn", area: "areaEn", city: "cityEn" } as const;
type TranslatedAddressPart = keyof typeof ENGLISH_ADDRESS_KEYS;

/** One part as the editor's ΕΛ/EN field holds it: the Greek text and the English one (`""` when none). */
export function addressPartValue(address: StoredAddress, part: TranslatedAddressPart): { el: string; en: string } {
  return { el: address[part], en: address[ENGLISH_ADDRESS_KEYS[part]] ?? "" };
}

/**
 * The address with one part changed from the editor's ΕΛ/EN field. An emptied English text removes its key, so an
 * address that never had English saves exactly as before.
 */
export function withAddressPart<T extends StoredAddress>(address: T, part: TranslatedAddressPart, next: { el: string; en: string }): T {
  const englishKey = ENGLISH_ADDRESS_KEYS[part];
  const changed: T = { ...address, [part]: next.el };
  if (next.en.trim()) {
    changed[englishKey] = next.en;
  } else {
    delete changed[englishKey];
  }
  return changed;
}

/** The address with its region changed from the editor's field. An emptied region removes its key, so an address that never had one saves exactly as before. */
export function withRegion<T extends StoredAddress>(address: T, region: string): T {
  const changed: T = { ...address, region };
  if (!region.trim()) delete changed.region;
  return changed;
}

/** True when at least one English part is filled in. */
function hasEnglishAddress(address: StoredAddress): boolean {
  return [address.streetEn, address.areaEn, address.cityEn].some((part) => Boolean(part?.trim()));
}

/**
 * The address for `locale`: the stored one on Greek pages (and on English pages when no English part is set);
 * otherwise the English parts, each falling back to its Greek text, with `full` rebuilt from them. A `full` stored
 * empty is made from the parts (`shownFullAddress`).
 */
export function localizedAddress(address: StoredAddress, locale: Locale): AddressParts & { full: string } {
  const greek = { street: address.street, zip: address.zip, area: address.area, city: address.city, full: shownFullAddress(address) };
  if (locale !== "en" || !hasEnglishAddress(address)) return greek;

  const english = {
    street: englishOr(address.streetEn, address.street),
    zip: address.zip,
    area: englishOr(address.areaEn, address.area),
    city: englishOr(address.cityEn, address.city),
  };
  return { ...english, full: fullAddressFrom(english) };
}
