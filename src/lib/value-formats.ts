/**
 * The one rule for each format of a typed value: e-mail, phone, domain, Greek postal code (ΤΚ), ΑΦΜ, ΓΕΜΗ and
 * web address (plan 62 H4). The schema (`src/lib/schema.ts`), the editor's warnings (`src/lib/field-checks.ts`),
 * the newsletter form and the control plane's forms (client, publish settings, mail, colleagues, client file) all
 * read these, so a value is never right in one place and wrong in another.
 * Zod-free on purpose: the editor's browser bundle reads them without loading the whole schema.
 *
 * The `is…` checks let an empty value pass (a blank starter has no phone yet, and "" is never a link); the callers
 * trim. ΑΦΜ, ΓΕΜΗ and ΤΚ only ever warn: their callers keep the value as typed (Owner decision, audit 38 §2).
 *
 * The visitor-facing forms (`src/worker/forms.ts`, `src/lib/form-submission-schema.ts`) keep their own, more
 * permissive e-mail pattern: a visitor's message must never be refused for being stricter than before.
 */

/**
 * An e-mail address: zod 4's own `z.email()` pattern (`zod/v4/core/regexes.js`, `email`), copied so the browser
 * reads exactly what the Worker's newsletter schema accepts without shipping zod. `newsletter.test.ts` checks the two
 * agree. It refuses spaces, quotes, brackets, commas and colons, which matters where an address ends up in a
 * Cloudflare rule or a configuration file.
 */
export const EMAIL_PATTERN = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-\.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
const PHONE_PATTERN = /^\+?[\d\s().\/-]+$/;
const MIN_PHONE_DIGITS = 5;
/** A host name: dot-separated labels, ending in letters or in an `xn--…` label (a Greek top-level domain, `.ελ`). */
export const DOMAIN_PATTERN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/i;
const POSTAL_CODE_PATTERN = /^\d{3}\s?\d{2}$/;
const VAT_DIGITS = 9;
const GEMI_MIN_DIGITS = 9;
const GEMI_MAX_DIGITS = 12;

/** A form's identifier (never empty): latin letters, digits, `-` and `_`. */
export const FORM_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

function emptyOr(pattern: RegExp, value: string): boolean {
  return value === "" || pattern.test(value);
}

export function isEmailAddress(value: string): boolean {
  return emptyOr(EMAIL_PATTERN, value);
}

export function isPhoneNumber(value: string): boolean {
  const digits = value.replace(/\D/g, "").length;
  return value === "" || (PHONE_PATTERN.test(value) && digits >= MIN_PHONE_DIGITS);
}

export function isDomainName(value: string): boolean {
  return emptyOr(DOMAIN_PATTERN, value);
}

const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A calendar day written `YYYY-MM-DD` that exists (no 30 February, 29 February only in a leap year): what the schema's
 * `z.iso.date()` accepts (`field-checks.test.ts` checks the two agree). Unlike the checks above, empty does not pass:
 * the schema has no blank date.
 */
export function isCalendarDate(value: string): boolean {
  const match = CALENDAR_DATE_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  // Built in a leap year, then moved to `year`: a day that does not exist there rolls over into the next month.
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** A Greek postal code: five digits, with one optional space after the third («115 28»). Empty passes. */
export function isGreekPostalCode(value: string): boolean {
  return emptyOr(POSTAL_CODE_PATTERN, value.trim());
}

/** The last digit of a Greek ΑΦΜ checks the first eight (weights 2^8 … 2^1, sum mod 11, mod 10). */
function hasValidVatCheckDigit(vat: string): boolean {
  let sum = 0;
  for (let position = 0; position < VAT_DIGITS - 1; position += 1) {
    sum += Number(vat[position]) * 2 ** (VAT_DIGITS - 1 - position);
  }
  return (sum % 11) % 10 === Number(vat[VAT_DIGITS - 1]);
}

/**
 * What is wrong with a ΑΦΜ: `"format"` (not 9 digits), `"check-digit"` (9 digits whose last does not match the
 * others) or `null` (fine, or empty). The callers only warn.
 */
export function vatNumberFault(value: string): "format" | "check-digit" | null {
  const vat = value.trim();
  if (vat === "") return null;
  if (!/^\d{9}$/.test(vat)) return "format";
  return hasValidVatCheckDigit(vat) ? null : "check-digit";
}

/** Whether a ΓΕΜΗ number (empty passes) is 9 to 12 digits, with no spaces or letters; callers only warn. */
export function isGemiNumber(value: string): boolean {
  const gemi = value.trim();
  if (gemi === "") return true;
  return /^\d+$/.test(gemi) && gemi.length >= GEMI_MIN_DIGITS && gemi.length <= GEMI_MAX_DIGITS;
}

/**
 * What the schema's `Url` (`z.url({ protocol: /^https?$/ })`) accepts, for the editor, which does not load zod:
 * after trimming, it starts with `http://` or `https://` and the browser's URL parser reads it. A test runs both
 * over the same values (`field-checks.test.ts`), so the two cannot drift apart.
 */
export function isHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
