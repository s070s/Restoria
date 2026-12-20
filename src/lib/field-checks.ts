/**
 * The line under an editor field whose value will not work (audit 37 B-3 and B-8), keyed by the field's
 * `editor-labels.el.ts` path, so the field-kit's text widgets show it by themselves:
 *
 * - a value the schema refuses (an e-mail, a phone, a social or platform link, the domain, the YouTube id, a
 *   form's or a service's identifier). The owner must see which field
 *   it is; the save leaves that field out and saves the rest (`leaveOutRefusedFields`, `save-policy.ts`). The checks are the schema's own rules (`value-formats.ts`, `SERVICE_SLUG_PATTERN`), never a second
 *   copy, and never stricter than what a save accepts.
 * - a link the site would drop: the renderer prints a button's or a link's address only through `safeHref`
 *   (`safe-urls.ts`), so `www.site.gr` or `javascript:…` silently removes the button. Saving still works.
 * - a map or video address the site would not frame (`safeEmbedSrc`) or play (`isMediaFilePath`), and a ΑΦΜ or
 *   ΓΕΜΗ in the wrong format. These only warn too; the value is saved as typed.
 *
 * Pure, zod-free and React-free: the editor's bundle reads it, and `npm test` pins it.
 */
import { TIME_PATTERN } from "@/lib/hours";
import { isMediaFilePath, isVideoEmbedUrl, safeEmbedSrc, safeHref } from "@/lib/safe-urls";
import { parseMobile } from "@/lib/messengers";
import { isServiceSlug } from "@/lib/service-pages";
import { ui } from "@/lib/ui-text";
import {
  FORM_ID_PATTERN,
  isCalendarDate,
  isDomainName,
  isEmailAddress,
  isGemiNumber,
  isGreekPostalCode,
  isHttpUrl,
  isPhoneNumber,
  vatNumberFault,
} from "@/lib/value-formats";
import { videoEmbedSrc } from "@/lib/video-embed";

/** What is wrong with a field's value, in Greek; `blocksSave` when the schema refuses it (else only the site ignores it). */
export interface FieldProblem {
  text: string;
  blocksSave: boolean;
}

/** A schema rule, as the schema applies it to the stored text (some trim first, as `schema.ts` does). */
interface SchemaCheck {
  accepts: (value: string) => boolean;
  text: string;
}

/** Said after every value the schema refuses: only this field waits, every other change is saved (UXF-16). */
const SAVE_BLOCKED = "Μέχρι να διορθωθεί, το πεδίο δεν αποθηκεύεται.";

const URL_CHECK: SchemaCheck = {
  accepts: isHttpUrl,
  text: "Ο σύνδεσμος πρέπει να είναι πλήρης διεύθυνση που αρχίζει με https:// (π.χ. https://www.facebook.com/iatreio).",
};

const CLOCK_TIME_TEXT = "Γράψτε ώρα στη μορφή ΩΩ:ΛΛ, π.χ. 09:00.";

const CALENDAR_DATE_TEXT = "Διαλέξτε ημερομηνία.";

/** The fields checked against a schema rule, by label path, with what is said under one that fails it. */
const SCHEMA_CHECKS: Readonly<Record<string, SchemaCheck>> = {
  "contact.email": { accepts: (v) => isEmailAddress(v.trim()), text: "Δεν μοιάζει με διεύθυνση email (π.χ. info@iatreio.gr)." },
  "integrations.formDelivery.recipient": { accepts: (v) => isEmailAddress(v.trim()), text: "Δεν μοιάζει με διεύθυνση email (π.χ. info@iatreio.gr)." },
  "contact.phone": {
    accepts: (v) => isPhoneNumber(v.trim()),
    text: "Δεν μοιάζει με αριθμό τηλεφώνου (π.χ. 210 1234567 ή +30 210 1234567).",
  },
  "identity.domain": {
    accepts: (v) => isDomainName(v.trim()),
    text: "Γράψτε μόνο το όνομα του ιστότοπου, π.χ. www.iatreio.gr, χωρίς https://, κάθετους ή κενά.",
  },
  // The two clock times of an opening-hours range (audit 38 SITE-02): an emptied time input stores "".
  "contact.hours.ranges.open": { accepts: (v) => TIME_PATTERN.test(v), text: CLOCK_TIME_TEXT },
  "contact.hours.ranges.close": { accepts: (v) => TIME_PATTERN.test(v), text: CLOCK_TIME_TEXT },
  // The two days of a closure (UXF2-B6-B review R1): an emptied date box stores "".
  "contact.closures.from": { accepts: isCalendarDate, text: CALENDAR_DATE_TEXT },
  "contact.closures.to": { accepts: isCalendarDate, text: CALENDAR_DATE_TEXT },
  "forms.id": {
    accepts: (v) => FORM_ID_PATTERN.test(v),
    text: "Το αναγνωριστικό της φόρμας θέλει λατινικά γράμματα, ψηφία, «-» ή «_», χωρίς κενά, π.χ. contact.",
  },
  "practice.services.slug": {
    accepts: isServiceSlug,
    text: "Το αναγνωριστικό θέλει λατινικά πεζά γράμματα και ψηφία, με μία παύλα ανάμεσά τους (π.χ. prostate-exam), και όχι όνομα που δεν επιτρέπεται στα Windows, όπως aux ή con.",
  },
};

/**
 * Schema rules the save leaves a field out for, but the field itself does not mark or warn about: the mobile has its own
 * status line (`MobileStatusLine`) and is optional, so no «*». Never stricter than the schema (`MobileNumber`).
 */
const SAVE_ONLY_CHECKS: Readonly<Record<string, SchemaCheck>> = {
  "contact.mobile": {
    accepts: (v) => parseMobile(v) !== null,
    text: "Δεν μοιάζει με αριθμό κινητού (π.χ. 6912345678 ή +30 691 234 5678).",
  },
};

/**
 * Values the site takes as typed but that look like a slip (audit 38 SITE-12), by label path: said under the
 * field in amber, never blocking a save. An empty value says nothing.
 */
const LOOKS_WRONG: Readonly<Record<string, SchemaCheck>> = {
  "contact.address.zip": {
    accepts: isGreekPostalCode,
    text: "Ένας ελληνικός ταχυδρομικός κώδικας γράφεται με 5 ψηφία, 3 και 2, π.χ. 115 28.",
  },
};

/** Link fields whose schema type is `Url` (a full http(s) address): the footer's social links and the platform links. */
const URL_PATH_PREFIXES = ["contact.socials.", "presence."];

/** Fields the site prints only through `safeHref`, by the field's own name (the last part of its path)… */
const LINK_FIELD_NAMES: ReadonlySet<string> = new Set(["href", "linkHref", "ctaHref"]);
/** …and by whole path, where the name alone says too little. */
const LINK_PATHS: ReadonlySet<string> = new Set(["announcement.link", "sections.logo-strip.items.url", "sections.video-list.channelHref"]);

const LINK_PROBLEM =
  "Αυτός ο σύνδεσμος δεν θα χρησιμοποιηθεί στον ιστότοπο. Γράψτε μια σελίδα του ιστότοπου που αρχίζει με / (π.χ. /contact) ή μια πλήρη διεύθυνση με https://, mailto: ή tel:.";

/** The map address fields: the section's own, and the freeform map element's. */
const MAP_ADDRESS_PATHS: ReadonlySet<string> = new Set(["sections.map-embed.embedUrl", "elements.props.embedUrl"]);
const VIDEO_ADDRESS_PATH = "elements.props.url";

const MAP_PROBLEM =
  "Αυτή η διεύθυνση δεν θα χρησιμοποιηθεί για τον χάρτη. Γράψτε μόνο το src από το Google Maps (Κοινοποίηση → Ενσωμάτωση χάρτη), που αρχίζει με https://www.google.com/maps/embed.";
const MAP_SNIPPET_PROBLEM =
  "Γράψτε μόνο το src (τη διεύθυνση μέσα στα εισαγωγικά), όχι ολόκληρο τον κώδικα <iframe>.";
const VIDEO_PROBLEM =
  "Αυτή η διεύθυνση δεν θα χρησιμοποιηθεί για το βίντεο. Γράψτε σύνδεσμο YouTube ή Vimeo με https:// ή αρχείο από τα «Πολυμέσα» (content/media/…).";

const PLATFORM_TEXT_PATH = "sections.reviews-strip.allOn";
const PLATFORM_TEXT_PROBLEM =
  "Χωρίς {platform} όλοι οι σύνδεσμοι γράφουν το ίδιο κείμενο. Γράψτε π.χ. «Όλες οι κριτικές στο {platform}».";

const VAT_PROBLEM = "Το ΑΦΜ έχει 9 ψηφία, χωρίς κενά ή γράμματα (π.χ. 123456789).";
const VAT_CHECK_DIGIT_PROBLEM = "Αυτό το ΑΦΜ δεν φαίνεται σωστό. Ελέγξτε τα ψηφία.";
const GEMI_PROBLEM = "Ο αριθμός ΓΕΜΗ έχει συνήθως 12 ψηφία, χωρίς κενά ή γράμματα.";

/** A warning that never blocks a save, in the interface language (the texts above are Greek keys). */
function warning(text: string): FieldProblem {
  return { text: ui(text), blocksSave: false };
}

function vatProblem(value: string): FieldProblem | null {
  const fault = vatNumberFault(value);
  if (fault === null) return null;
  return warning(fault === "format" ? VAT_PROBLEM : VAT_CHECK_DIGIT_PROBLEM);
}

function gemiProblem(value: string): FieldProblem | null {
  return isGemiNumber(value) ? null : warning(GEMI_PROBLEM);
}

/** A map address the site would not frame. A pasted `<iframe>` snippet is told apart: the field cuts it down to its src. */
function mapProblem(value: string): FieldProblem | null {
  if (value.trim() === "" || safeEmbedSrc(value) !== undefined) return null;
  return warning(value.includes("<") ? MAP_SNIPPET_PROBLEM : MAP_PROBLEM);
}

/** A video address that is neither an embeddable YouTube/Vimeo address nor a file of the media library. */
function videoProblem(value: string): FieldProblem | null {
  if (value.trim() === "") return null;
  const usable = isVideoEmbedUrl(value) ? videoEmbedSrc(value) !== undefined : isMediaFilePath(value);
  return usable ? null : warning(VIDEO_PROBLEM);
}

/** The reviews strip's link text, one for every platform: without {platform} the links read alike. */
function platformTextProblem(value: string): FieldProblem | null {
  if (value.trim() === "" || value.includes("{platform}")) return null;
  return warning(PLATFORM_TEXT_PROBLEM);
}

/** The warn-only checks that are not a schema rule and not a link. */
function siteIgnoresProblem(path: string, value: string): FieldProblem | null {
  if (MAP_ADDRESS_PATHS.has(path)) return mapProblem(value);
  if (path === VIDEO_ADDRESS_PATH) return videoProblem(value);
  if (path === PLATFORM_TEXT_PATH) return platformTextProblem(value);
  if (path === "identity.legal.vatNumber") return vatProblem(value);
  if (path === "identity.legal.gemi") return gemiProblem(value);
  return null;
}

const EMAIL_PATHS: ReadonlySet<string> = new Set(["contact.email", "integrations.formDelivery.recipient"]);
const SCHEME_START = /^[a-z][a-z0-9+.-]*:/i;
/** `www.site.gr/page`, `site.gr`: a name with a dot and a letters-only ending, no scheme, no spaces, no «@». */
const BARE_ADDRESS = /^[^\s/:@]+\.[a-z]{2,}(?:[/?#]\S*)?$/i;
/** A Greek landline of Athens (21x), ten digits, said 3 + 7; a mobile (69x), said 3 + 3 + 4. */
const GREEK_LANDLINE_DIGITS = /^(21\d)(\d{7})$/;
const GREEK_MOBILE_DIGITS = /^(69\d)(\d{3})(\d{4})$/;

/**
 * The value a field shows once the keyboard leaves it (UXF-16): the usual slips made good, so the rule is said by the
 * message and not asked of the Owner. Only fields with a check are touched, and only by what is certain — an address
 * without a scheme gets `https://`, an e-mail loses `mailto:`, a phone loses stray spaces, a domain loses its
 * `https://` and trailing «/». What it makes of a value is never worse than the value: a text it cannot read stays as typed.
 * A value the Owner did not change (`valueOnFocus`, what the box held when the keyboard entered it) is left alone, so
 * tabbing through a saved number is no edit, no undo step and no save.
 */
export function normaliseOnBlur(path: string, value: string, valueOnFocus?: string): string {
  if (valueOnFocus !== undefined && value === valueOnFocus) return value;
  if (EMAIL_PATHS.has(path)) return value.trim().replace(/^mailto:/i, "").trim();
  if (path === "contact.phone") return normalisePhone(value);
  if (path === "identity.domain") return value.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (schemaCheckFor(path) === URL_CHECK) return normaliseAddress(value);
  return value;
}

function normaliseAddress(value: string): string {
  const trimmed = value.trim();
  if (SCHEME_START.test(trimmed) || !BARE_ADDRESS.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function normalisePhone(value: string): string {
  const spaced = value.trim().replace(/\s+/g, " ");
  const landline = GREEK_LANDLINE_DIGITS.exec(spaced);
  if (landline) return `${landline[1]} ${landline[2]}`;
  const mobile = GREEK_MOBILE_DIGITS.exec(spaced);
  return mobile ? `${mobile[1]} ${mobile[2]} ${mobile[3]}` : spaced;
}

/** A CV entry's link (`practice.cv.<group>.url`) is a `Url` too (audit 38 SITE-03 / SECTA-04). */
const CV_URL_PATH = /^practice\.cv\.[^.]+\.url$/;

function schemaCheckFor(path: string): SchemaCheck | undefined {
  if (Object.hasOwn(SCHEMA_CHECKS, path)) return SCHEMA_CHECKS[path];
  if (URL_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))) return URL_CHECK;
  if (CV_URL_PATH.test(path)) return URL_CHECK;
  return undefined;
}

function isLinkPath(path: string): boolean {
  const name = path.slice(path.lastIndexOf(".") + 1);
  return LINK_FIELD_NAMES.has(name) || LINK_PATHS.has(path);
}

/**
 * Whether the field at `path` must be filled (RS-EDITOR-REQUIRED): its schema rule refuses an empty value, so an
 * emptied one makes every save and the publish check `content_invalid` (a blocking one) fail. Taken from the same
 * rules `fieldProblem` applies (`SCHEMA_CHECKS`), never listed a second time; the warn-only checks never make a field required. The
 * editor marks such a field with «*».
 */
export function isRequiredPath(path: string): boolean {
  // Only the fields listed in `SCHEMA_CHECKS`: a link field (`URL_PATH_PREFIXES`, the CV links) is emptied to `null`,
  // which the schema takes, so its empty text is never what a save sees.
  if (!Object.hasOwn(SCHEMA_CHECKS, path)) return false;
  return !SCHEMA_CHECKS[path].accepts("");
}

/**
 * What is wrong with `value` in the field at `path`, or `null`. `null` is what an emptied optional field stores,
 * and the schema takes it; an empty text is judged by the schema like any other (an empty e-mail passes, an empty
 * service or form identifier does not). An empty link is no link, so it never warns.
 */
export function fieldProblem(path: string, value: string | null | undefined): FieldProblem | null {
  if (value === null || value === undefined) return null;
  const check = schemaCheckFor(path);
  if (check) return check.accepts(value) ? null : { text: `${ui(check.text)} ${ui(SAVE_BLOCKED)}`, blocksSave: true };
  return warnOnlyProblem(path, value);
}

/**
 * Why the schema refuses `value` in the field at `path` — the check's own sentence, without the line about waiting —
 * or `null` when the schema takes it (or only the site ignores it). The save that leaves a field out uses it (its checks
 * are `SCHEMA_CHECKS` and `SAVE_ONLY_CHECKS`), and so does its notice.
 */
export function refusalReason(path: string, value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const check = schemaCheckFor(path) ?? (Object.hasOwn(SAVE_ONLY_CHECKS, path) ? SAVE_ONLY_CHECKS[path] : undefined);
  if (!check || check.accepts(value)) return null;
  return ui(check.text);
}

/** The warn-only checks of a field that has no schema rule. */
function warnOnlyProblem(path: string, value: string): FieldProblem | null {
  const slip = Object.hasOwn(LOOKS_WRONG, path) ? LOOKS_WRONG[path] : undefined;
  if (slip && value.trim() !== "" && !slip.accepts(value)) return warning(slip.text);
  if (isLinkPath(path) && value.trim() !== "" && safeHref(value) === undefined) {
    return warning(LINK_PROBLEM);
  }
  return siteIgnoresProblem(path, value);
}
