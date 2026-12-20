/**
 * «Νέος πελάτης…» (plan 39 task 2a): the form's values become a client file of the same shape the import already
 * reads (`client-preset.ts`), and the form's problems are that reader's problems, put under the form's own fields.
 * Only the doctor's name and specialty are required. ΑΦΜ and ΓΕΜΗ only warn (Owner decision, audit 38 §2): the
 * file keeps them as typed. Pure: the dialog and its tests use it.
 */
import { accountsForFile, EMPTY_ACCOUNTS, type ClientAccounts } from "./client-accounts";
import { greekNameForms } from "./greek-name-forms";
import { cleanClient, MAX_CLIENT_NAME, MAX_CLIENT_NOTES, type ClientFields } from "./client-rules";
import { clientPhotoName, parseClientPreset, PRESET_VERSION, WEEKDAYS, type ClientPreset, type Weekday } from "./client-preset";
import { isRecord } from "./is-record";
import { greeklishKebab, greeklishSlug } from "@/lib/slug";
import { formatRange } from "@/lib/hours";
import { hoursProblem, rangeOfText, type HoursDay } from "@/lib/hours-edit";
import { isGemiNumber, isGreekPostalCode, vatNumberFault } from "@/lib/value-formats";
import { OTHER_SPECIALTY, SPECIALTY_CHOICES, specialtyById, specialtyTitle } from "./specialties";
import { ui } from "@/lib/ui-text";

/** Every field of the form, as typed (a file picker gives its file's name). */
export interface ClientFormValues {
  nameEl: string;
  nameEn: string;
  specialtyId: string;
  specialtyOtherEl: string;
  specialtyOtherEn: string;
  bioEl: string;
  bioEn: string;
  /** «Υπηρεσίες» (RS-UX-FIX-04, UX-029): one service name per line, optional; none leaves «Υπηρεσίες» in «Τι λείπει». */
  servicesText: string;
  registrationNo: string;
  /** «Ιατρικός σύλλογος» (RS-UX-FIX-05, UX-012): the association the registry number belongs to, beside it in the sheet. */
  associationEl: string;
  associationEn: string;
  practiceNameEl: string;
  practiceNameEn: string;
  street: string;
  zip: string;
  area: string;
  city: string;
  areaEn: string;
  cityEn: string;
  phone: string;
  mobile: string;
  email: string;
  /** The week as the dialog shows it (seven days, Monday first), or `null` for «Αργότερα»: the example's hours stay. */
  hours: HoursDay[] | null;
  legalName: string;
  vatNumber: string;
  doy: string;
  gemi: string;
  registeredAddress: string;
  accountId: string;
  domain: string;
  /** «Λογαριασμοί» (plan 62 Phase 3): logins and where 2FA/recovery codes are kept, for «Πακέτο παράδοσης». */
  accounts: ClientAccounts;
  /** The site names of the portrait and the logo (`photoUploadNames`), `""` when none was picked. */
  portrait: string;
  logo: string;
}

export type ClientFormField = keyof ClientFormValues;
/** The fields that hold a text (all but the week of hours and the accounts). */
export type ClientTextField = Exclude<ClientFormField, "hours" | "accounts">;

export const EMPTY_CLIENT_FORM: ClientFormValues = {
  nameEl: "",
  nameEn: "",
  specialtyId: "",
  specialtyOtherEl: "",
  specialtyOtherEn: "",
  bioEl: "",
  bioEn: "",
  servicesText: "",
  registrationNo: "",
  associationEl: "",
  associationEn: "",
  practiceNameEl: "",
  practiceNameEn: "",
  street: "",
  zip: "",
  area: "",
  city: "",
  areaEn: "",
  cityEn: "",
  phone: "",
  mobile: "",
  email: "",
  hours: null,
  legalName: "",
  vatNumber: "",
  doy: "",
  gemi: "",
  registeredAddress: "",
  accountId: "",
  domain: "",
  accounts: EMPTY_ACCOUNTS,
  portrait: "",
  logo: "",
};

// ---------------------------------------------------------------------------------------------------------
// Opening hours: a week of seven days, chosen from the «Συνηθισμένο ωράριο» picker (or set day by day), or «later»
// (the example's hours stay and are listed)

/** The week of a file (`ClientPreset.hours`) or of a quick-fill preset as seven days: a day with no stretch is closed. */
export function hoursFromWeek(week: Readonly<Partial<Record<Weekday, readonly (string | { open: string; close: string })[]>>>): HoursDay[] {
  return WEEKDAYS.map((day) => {
    const ranges = (week[day] ?? []).map((range) => (typeof range === "string" ? rangeOfText(range) : { open: range.open, close: range.close }));
    return { day, open: ranges.length > 0, ranges };
  });
}

// ---------------------------------------------------------------------------------------------------------
// ΑΦΜ and ΓΕΜΗ: warnings only

const VAT_DIGITS = 9;
const KEPT_AS_TYPED = "Αποθηκεύεται όπως το γράψατε.";

/** A warning when the ΑΦΜ does not look like one (9 digits whose last is their check digit; the shared rule), else `null`. */
export function vatNumberWarning(text: string): string | null {
  const fault = vatNumberFault(text);
  if (fault === "format") return ui("Το ΑΦΜ έχει {vatDigits} ψηφία. {keptAsTyped}", { vatDigits: VAT_DIGITS, keptAsTyped: ui(KEPT_AS_TYPED) });
  if (fault === "check-digit") return ui("Το ΑΦΜ δεν φαίνεται σωστό (το τελευταίο ψηφίο δεν ταιριάζει). {keptAsTyped}", { keptAsTyped: ui(KEPT_AS_TYPED) });
  return null;
}

/** A warning when the ΓΕΜΗ number is not 9 to 12 digits (the shared rule), else `null`. */
export function gemiWarning(text: string): string | null {
  if (isGemiNumber(text)) return null;
  return ui("Ο αριθμός ΓΕΜΗ έχει συνήθως 12 ψηφία (μόνο αριθμοί). {keptAsTyped}", { keptAsTyped: ui(KEPT_AS_TYPED) });
}

/** A warning when the postal code is not 5 digits (the shared rule), else `null`; kept as typed, like ΑΦΜ and ΓΕΜΗ. */
export function zipWarning(text: string): string | null {
  if (isGreekPostalCode(text)) return null;
  return ui("Ο ταχυδρομικός κώδικας γράφεται με 5 ψηφία, 3 και 2, π.χ. 546 21. {keptAsTyped}", { keptAsTyped: ui(KEPT_AS_TYPED) });
}

export function clientFormWarnings(values: ClientFormValues): Partial<Record<ClientFormField, string>> {
  const warnings: Partial<Record<ClientFormField, string>> = {};
  const vat = vatNumberWarning(values.vatNumber);
  const gemi = gemiWarning(values.gemi);
  const zip = zipWarning(values.zip);
  if (vat) warnings.vatNumber = vat;
  if (gemi) warnings.gemi = gemi;
  if (zip) warnings.zip = zip;
  return warnings;
}

// ---------------------------------------------------------------------------------------------------------
// Photos: the names the files get in the site's media library

/** The site names of the picked files, unique among themselves (`clientPhotoName`, the photos folder's rule). */
export function photoUploadNames(files: { portrait: string | null; logo: string | null; photos: readonly string[] }): {
  portrait: string | null;
  logo: string | null;
  photos: string[];
} {
  const used = new Set<string>();
  let index = 0;
  const nameOf = (file: string) => clientPhotoName(file, index++, used);
  const portrait = files.portrait ? nameOf(files.portrait) : null;
  const logo = files.logo ? nameOf(files.logo) : null;
  return { portrait, logo, photos: files.photos.map(nameOf) };
}

/** How many first bytes tell a JPEG, a PNG and a WebP apart. */
export const PHOTO_SIGNATURE_BYTES = 12;
const JPEG_START = [0xff, 0xd8, 0xff];
const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

function startsWith(bytes: Uint8Array, expected: readonly number[], offset = 0): boolean {
  return expected.every((byte, index) => bytes[offset + index] === byte);
}

/**
 * Whether a file's first bytes are a JPEG's, a PNG's or a WebP's: a file renamed to `.jpg` is refused before the site
 * is made, so no site ever names a portrait or logo that cannot be shown.
 */
export function isPhotoBytes(bytes: Uint8Array): boolean {
  if (startsWith(bytes, JPEG_START) || startsWith(bytes, PNG_START)) return true;
  // WebP: «RIFF», four bytes of size, then «WEBP».
  return startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8);
}

// ---------------------------------------------------------------------------------------------------------
// English twins that follow the Greek field (RS-UX-FORMS-b): shown in their field, editable

const GREEK_LETTER = /\p{Script=Greek}/u;

/** Places whose English name is not their transliteration, by `placeKey` of the Greek name. */
const ENGLISH_PLACES: Readonly<Record<string, string>> = { // ui-text-keep: lookup keys of Greek place names, never shown
  αθηνα: "Athens",
  πειραιας: "Piraeus",
  πατρα: "Patras",
  ηρακλειο: "Heraklion",
  κερκυρα: "Corfu",
  ροδος: "Rhodes",
};

function capitalised(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/** One word in Latin letters: «Ιωαννίδου» → «Ioannidou», «Δρ.» → «Dr.»; a word with no Greek letter stays as typed. */
function englishWord(word: string): string {
  if (!GREEK_LETTER.test(word)) return word;
  const trailing = /[.,;]*$/.exec(word)?.[0] ?? "";
  const core = word.slice(0, word.length - trailing.length);
  if (core.toLocaleLowerCase("el") === "δρ") return "Dr."; // ui-text-keep: the Greek title word that is read, never shown
  const parts = core.split("-").map((part) => capitalised(greeklishKebab(part))).filter(Boolean);
  return parts.join("-") + trailing;
}

/** A name in Latin letters by the site's transliteration (`greeklishKebab`): «Δρ. Ελένη Ιωαννίδου» → «Dr. Eleni Ioannidou». */
export function englishNameOf(greek: string): string {
  return greek.trim().split(/\s+/).filter(Boolean).map(englishWord).join(" ");
}

/** A place's English name: the usual one for the few that have one (Αθήνα → Athens), else its transliteration. */
export function englishPlaceOf(greek: string): string {
  return ENGLISH_PLACES[placeKey(greek)] ?? englishNameOf(greek);
}

/** The Greek fields and the English fields that follow them. */
const ENGLISH_TWINS: readonly { greek: ClientTextField; english: ClientTextField; derive: (greek: string) => string }[] = [
  { greek: "nameEl", english: "nameEn", derive: englishNameOf },
  { greek: "city", english: "cityEn", derive: englishPlaceOf },
  { greek: "area", english: "areaEn", derive: englishPlaceOf },
];

/**
 * `values` with `field` set to `text`; an English twin that still holds what the old Greek text gave (empty included)
 * follows the new text. One that was typed, or cleared, or came from a file is the Owner's and stays.
 */
export function withTypedText(values: ClientFormValues, field: ClientTextField, text: string): ClientFormValues {
  const next: ClientFormValues = { ...values, [field]: text };
  for (const twin of ENGLISH_TWINS) {
    if (twin.greek === field && values[twin.english] === twin.derive(values[field])) next[twin.english] = twin.derive(text);
  }
  return next;
}

/** `values` with every empty English twin filled from its Greek field (a form that starts from a «Πελάτες» record, which holds no English). */
function withDerivedEnglish(values: ClientFormValues): ClientFormValues {
  const next = { ...values };
  for (const twin of ENGLISH_TWINS) if (next[twin.english].trim() === "") next[twin.english] = twin.derive(next[twin.greek]);
  return next;
}

// ---------------------------------------------------------------------------------------------------------
// The client file

/** `"…"` when only Greek is given, `{el, en}` when both, `undefined` (left out) when neither. */
function textOf(el: string, en: string): string | { el: string; en: string } | undefined {
  const greek = el.trim();
  const english = en.trim();
  if (!greek && !english) return undefined;
  return english ? { el: greek, en: english } : greek;
}

function trimmed(value: string): string | undefined {
  return value.trim() || undefined;
}

/** The slug of a service whose name has no latin letters at all. */
const FALLBACK_SERVICE_SLUG = "ypiresia";
/** The services a file may hold (the reader's own limit, `client-preset.ts`). */
const MAX_FORM_SERVICES = 60;

/**
 * The service names typed one per line, as a file's `services`: each with a latin slug, unique among themselves (the
 * intake's rule, `demo-preset.ts`); blank lines are left out; `undefined` when none was typed.
 */
function servicesFromText(text: string): { slug: string; name: string }[] | undefined {
  const used = new Set<string>();
  const services: { slug: string; name: string }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const name = line.trim();
    if (!name || services.length >= MAX_FORM_SERVICES) continue;
    const base = greeklishSlug(name) || FALLBACK_SERVICE_SLUG;
    let slug = base;
    for (let number = 2; used.has(slug); number++) slug = `${base}-${number}`;
    used.add(slug);
    services.push({ slug, name });
  }
  return services.length > 0 ? services : undefined;
}

function specialtyPart(values: ClientFormValues): Record<string, unknown> {
  if (values.specialtyId === OTHER_SPECIALTY) return { specialty: textOf(values.specialtyOtherEl, values.specialtyOtherEn) };
  const specialty = specialtyById(values.specialtyId);
  if (!specialty) return {};
  const female = greekNameForms(values.nameEl).female;
  return {
    specialty: { el: specialtyTitle(specialty, female), en: specialty.en },
    ...(specialty.medicalSpecialty ? { medicalSpecialty: specialty.medicalSpecialty } : {}),
  };
}

/** The line under the practice's name: the chosen specialty's («Ουρολογικό Ιατρείο»), none for «Άλλη». */
function brandLineOf(values: ClientFormValues): { el: string; en: string } | undefined {
  const specialty = specialtyById(values.specialtyId);
  return specialty ? { el: specialty.brandEl, en: specialty.brandEn } : undefined;
}

function addressOf(values: ClientFormValues): Record<string, string | undefined> | undefined {
  const parts = { street: values.street, zip: values.zip, area: values.area, city: values.city, areaEn: values.areaEn, cityEn: values.cityEn };
  const given = Object.values(parts).some((part) => part.trim() !== "");
  if (!given) return undefined;
  return Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, trimmed(part)]));
}

function legalOf(values: ClientFormValues): Record<string, unknown> | undefined {
  const legal = {
    legalName: trimmed(values.legalName),
    vatNumber: trimmed(values.vatNumber),
    doy: trimmed(values.doy),
    gemi: trimmed(values.gemi),
    registeredAddress: trimmed(values.registeredAddress),
  };
  return Object.values(legal).some((part) => part !== undefined) ? legal : undefined;
}

/** The week as a client file holds it: every day, `[]` for a closed one; left out when the hours are «Αργότερα». */
function hoursOf(values: ClientFormValues): Record<string, string[]> | undefined {
  if (!values.hours) return undefined;
  return Object.fromEntries(values.hours.map((day) => [day.day, day.open ? day.ranges.map(formatRange) : []]));
}

/**
 * The client file the form describes, as JSON would hold it (empty fields left out, so the import lists them as
 * still the example's). `site` is the dialog's own name and folder name.
 */
export function clientFileFromForm(values: ClientFormValues, site: { displayName: string; slug: string }): Record<string, unknown> {
  const file: Record<string, unknown> = {
    presetVersion: PRESET_VERSION,
    vertical: "doctor",
    displayName: trimmed(site.displayName),
    slug: trimmed(site.slug),
    doctor: {
      name: textOf(values.nameEl, values.nameEn),
      ...specialtyPart(values),
      registrationNo: trimmed(values.registrationNo),
      association: textOf(values.associationEl, values.associationEn),
      bio: textOf(values.bioEl, values.bioEn),
    },
    practice: { name: textOf(values.practiceNameEl, values.practiceNameEn), brandLine: brandLineOf(values) },
    services: servicesFromText(values.servicesText),
    contact: { phone: trimmed(values.phone), mobile: trimmed(values.mobile), email: trimmed(values.email), address: addressOf(values) },
    hours: hoursOf(values),
    legal: legalOf(values),
    photos: { portrait: trimmed(values.portrait), logo: trimmed(values.logo) },
    cloudflare: values.accountId ? { accountId: values.accountId } : undefined,
    domain: trimmed(values.domain)?.toLowerCase(),
    accounts: accountsForFile(values.accounts),
  };
  // Through JSON once: the `undefined` parts disappear, exactly as in a saved file.
  return JSON.parse(JSON.stringify(file)) as Record<string, unknown>;
}

// ---------------------------------------------------------------------------------------------------------
// Filling the form: from a «Πελάτες» record, or from a client file («Επιλογή αρχείου…»)

/** The parts of a «Πελάτες» record the form has a field for. */
export interface ClientRecordStart {
  readonly name: string;
  readonly specialtyId: string;
  readonly city: string;
  readonly email: string;
  readonly phone: string;
  readonly accounts?: ClientAccounts;
  /** The intake record's stored street, postal code and area (RS-ONBOARD-08): used as they are when the street is not empty. */
  readonly street?: string;
  readonly zip?: string;
  readonly area?: string;
  /** Its one-line address, for a record with no stored street (split by `splitAddressLine`). */
  readonly addressLine?: string;
  /** The line under the practice's name in that intake record («Ουρολογικό Ιατρείο»), when there is one. */
  readonly specialtyLine?: string;
}

const POSTAL_CODE_IN_TEXT = /\b(\d{3}\s?\d{2})\b/;

/** Lower case without accents, so «Θεσσαλονίκη» and «θεσσαλονικη» are the same place. */
function placeKey(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("el").trim();
}

/**
 * A one-line address as street, zip and area, only where that is reliable (FR-001): comma-separated, the street first,
 * then (in any order) one postal code, the record's city and at most one area, which is accepted only when it is the
 * record's own stored `area`. Anything else (no commas, a second postal code, a place with a digit, any other place,
 * no street) stays whole as the street, as typed: never guessed. The city is the record's own, so it is not returned.
 */
function splitAddressLine(line: string, city: string, storedArea = ""): { street: string; zip: string; area: string } {
  const whole = { street: line.trim(), zip: "", area: "" };
  const [street, ...rest] = line.split(",").map((segment) => segment.trim());
  if (!street || rest.length === 0 || rest.some((segment) => segment === "")) return whole;
  let zip = "";
  let area = "";
  for (const segment of rest) {
    const postal = POSTAL_CODE_IN_TEXT.exec(segment);
    if (postal && zip) return whole;
    if (postal) zip = postal[1];
    const place = postal ? segment.replace(postal[1], "").trim() : segment;
    if (place === "") continue;
    if (/\d/.test(place)) return whole;
    if (city !== "" && placeKey(place) === placeKey(city)) continue;
    if (storedArea === "" || placeKey(place) !== placeKey(storedArea)) return whole;
    area = storedArea;
  }
  return { street, zip, area };
}

/** The dropdown's choice a record's specialty line names (the doctor's title or the practice's line), `""` when none. */
function specialtyIdOfLine(line: string | undefined): string {
  if (!line) return "";
  const key = placeKey(line);
  const choice = SPECIALTY_CHOICES.find((candidate) => [candidate.el, candidate.elFemale, candidate.brandEl].some((title) => title !== undefined && placeKey(title) === key));
  return choice?.id ?? "";
}

/**
 * The form as «Δημιουργία ιστότοπου» of «Πελάτες» opens it: the record's name, specialty, city, email, phone, accounts,
 * and from its intake record the address line (split by `splitAddressLine`) and the specialty line (offered only where
 * the record chose no specialty).
 */
export function clientFormFromRecord(record: ClientRecordStart): ClientFormValues {
  const specialtyId = specialtyById(record.specialtyId) ? record.specialtyId : specialtyIdOfLine(record.specialtyLine);
  const accounts = record.accounts ?? EMPTY_ACCOUNTS;
  return withDerivedEnglish({ ...EMPTY_CLIENT_FORM, nameEl: record.name, specialtyId, ...addressFromRecord(record), city: record.city, email: record.email, phone: record.phone, accounts });
}

/** The street, zip and area a record starts the form with: its stored parts when it has a street, else its line split. */
function addressFromRecord(record: ClientRecordStart): Pick<ClientFormValues, "street" | "zip" | "area"> {
  const storedArea = record.area?.trim() ?? "";
  if (record.street?.trim()) return { street: record.street.trim(), zip: record.zip?.trim() ?? "", area: storedArea };
  if (!record.addressLine?.trim()) return { street: "", zip: "", area: "" };
  const split = splitAddressLine(record.addressLine, record.city.trim(), storedArea);
  // A line that did not split stays whole as typed; a split one takes the stored area it did not name.
  const isSplit = split.street !== record.addressLine.trim();
  return { ...split, area: split.area || (isSplit ? storedArea : "") };
}

/**
 * The «Πελάτες» record «Νέος πελάτης…» makes once its site exists (RS-UX-FIX-01), from what was typed in the form, so
 * nothing is typed twice: the doctor's name, specialty, city, phone and e-mail, the «Λογαριασμοί», the site's folder.
 * A specialty that is «Άλλη…» has no id in the list, so the record leaves it empty (the site holds the text).
 * `notes`: the legacy intake file's own note, kept in «Σημειώσεις» as the old import page kept it (UXF-11).
 */
export function clientRecordFromForm(values: ClientFormValues, siteSlug: string, notes = ""): ClientFields {
  return cleanClient({
    name: values.nameEl.trim().slice(0, MAX_CLIENT_NAME),
    status: "client",
    specialtyId: specialtyById(values.specialtyId) ? values.specialtyId : "",
    city: values.city,
    email: values.email,
    phone: values.phone,
    siteSlug,
    accounts: values.accounts,
    notes: notes.slice(0, MAX_CLIENT_NOTES),
  });
}

/** The dropdown's choice for a file's specialty: the list's entry with that Greek title, else «Άλλη» with the texts. */
function specialtyFields(specialty: { el: string; en: string } | null): Pick<ClientFormValues, "specialtyId" | "specialtyOtherEl" | "specialtyOtherEn"> {
  if (!specialty) return { specialtyId: "", specialtyOtherEl: "", specialtyOtherEn: "" };
  const choice = SPECIALTY_CHOICES.find((candidate) => candidate.el === specialty.el || candidate.elFemale === specialty.el);
  if (choice) return { specialtyId: choice.id, specialtyOtherEl: "", specialtyOtherEn: "" };
  return { specialtyId: OTHER_SPECIALTY, specialtyOtherEl: specialty.el, specialtyOtherEn: specialty.en };
}

/** The form filled from a checked client file; the parts it has no field for are kept by `keptFromFile`. */
export function clientFormFromPreset(preset: ClientPreset): ClientFormValues {
  const address = preset.contact.address;
  const legal = preset.legal;
  return {
    ...EMPTY_CLIENT_FORM,
    nameEl: preset.doctor.name?.el ?? "",
    nameEn: preset.doctor.name?.en ?? "",
    ...specialtyFields(preset.doctor.specialty),
    bioEl: preset.doctor.bio?.el ?? "",
    bioEn: preset.doctor.bio?.en ?? "",
    registrationNo: preset.doctor.registrationNo ?? "",
    associationEl: preset.doctor.association?.el ?? "",
    associationEn: preset.doctor.association?.en ?? "",
    practiceNameEl: preset.practice.name?.el ?? "",
    practiceNameEn: preset.practice.name?.en ?? "",
    street: address?.street ?? "",
    zip: address?.zip ?? "",
    area: address?.area ?? "",
    city: address?.city ?? "",
    areaEn: address?.areaEn ?? "",
    cityEn: address?.cityEn ?? "",
    phone: preset.contact.phone ?? "",
    mobile: preset.contact.mobile ?? "",
    email: preset.contact.email ?? "",
    hours: preset.hours ? hoursFromWeek(preset.hours) : null,
    legalName: legal?.legalName?.el ?? "",
    vatNumber: legal?.vatNumber ?? "",
    doy: legal?.doy ?? "",
    gemi: legal?.gemi ?? "",
    registeredAddress: legal?.registeredAddress ?? "",
    accountId: preset.accountId ?? "",
    domain: preset.domain ?? "",
    accounts: preset.accounts ?? EMPTY_ACCOUNTS,
  };
}

/** The top-level parts of a client file the form has no field for. */
const KEPT_TOP_LEVEL = ["services", "links", "photosFolder", "quickstart"] as const;
/** Inside a group: the parts the form has no field for (the photo names come from a photos folder or an upload). */
const KEPT_INSIDE: Readonly<Record<string, readonly string[]>> = {
  doctor: ["languages", "medicalSpecialty"],
  practice: ["brandLine"],
  contact: ["coords"],
  photos: ["portrait", "logo"],
};

/**
 * What a loaded client file holds that the form cannot show, so «Δημιουργία» does not lose it: services, links,
 * the photos folder and the like. `{}` when there is none. (The hours are all shown, day by day.)
 */
export function keptFromFile(raw: unknown): Record<string, unknown> {
  if (!isRecord(raw)) return {};
  const kept: Record<string, unknown> = {};
  for (const key of KEPT_TOP_LEVEL) if (raw[key] !== undefined) kept[key] = raw[key];
  for (const [group, keys] of Object.entries(KEPT_INSIDE)) {
    const part = raw[group];
    if (!isRecord(part)) continue;
    const inside = Object.fromEntries(keys.filter((key) => part[key] !== undefined).map((key) => [key, part[key]]));
    if (Object.keys(inside).length > 0) kept[group] = inside;
  }
  return kept;
}

/** The form's client file with the kept parts added where the form wrote nothing: the form's own fields always win. */
export function withKeptParts(file: Record<string, unknown>, kept: Record<string, unknown>): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...file };
  for (const [key, value] of Object.entries(kept)) {
    const current = merged[key];
    if (current === undefined) merged[key] = value;
    else if (isRecord(current) && isRecord(value)) merged[key] = { ...value, ...current };
  }
  return merged;
}

// ---------------------------------------------------------------------------------------------------------
// Problems, by the form's own fields

/** The client file's fields (`PresetProblem.field`, without positions) and the form field that writes each. */
const FORM_FIELD_OF: Readonly<Record<string, ClientFormField>> = {
  "doctor.name": "nameEl",
  "doctor.name.el": "nameEl",
  "doctor.name.en": "nameEn",
  "doctor.specialty": "specialtyOtherEl",
  "doctor.specialty.el": "specialtyOtherEl",
  "doctor.specialty.en": "specialtyOtherEn",
  "doctor.bio": "bioEl",
  "doctor.bio.el": "bioEl",
  "doctor.bio.en": "bioEn",
  "doctor.registrationNo": "registrationNo",
  "doctor.association": "associationEl",
  "doctor.association.el": "associationEl",
  "doctor.association.en": "associationEn",
  services: "servicesText",
  "services.slug": "servicesText",
  "services.name": "servicesText",
  "practice.name": "practiceNameEl",
  "practice.name.el": "practiceNameEl",
  "practice.name.en": "practiceNameEn",
  "contact.phone": "phone",
  "contact.mobile": "mobile",
  "contact.email": "email",
  hours: "hours",
  "contact.address.street": "street",
  "contact.address.zip": "zip",
  "contact.address.area": "area",
  "contact.address.city": "city",
  "contact.address.areaEn": "areaEn",
  "contact.address.cityEn": "cityEn",
  "legal.legalName": "legalName",
  "legal.vatNumber": "vatNumber",
  "legal.doy": "doy",
  "legal.gemi": "gemi",
  "legal.registeredAddress": "registeredAddress",
  "cloudflare.accountId": "accountId",
  domain: "domain",
  accounts: "accounts",
  "photos.portrait": "portrait",
  "photos.logo": "logo",
};

const SITE_FIELDS = new Set(["displayName", "slug"]);

/** A reader's field as the form groups it: every stretch of the week is «hours», every account part «accounts». */
function groupedField(field: string): string {
  if (field.startsWith("hours")) return "hours";
  if (field.startsWith("accounts")) return "accounts";
  return field.replace(/\[\d+\]/g, "");
}

export const NAME_REQUIRED = "Γράψτε το όνομα του ιατρού, π.χ. Δρ. Ελένη Ιωαννίδου.";
export const SPECIALTY_REQUIRED = "Διαλέξτε την ειδικότητα.";
export const OTHER_SPECIALTY_REQUIRED = "Γράψτε την ειδικότητα στα ελληνικά.";

/** The reader's message without its «field»: prefix (it names the JSON field, not the form's), as a sentence. */
function plainMessage(message: string): string {
  const sentence = message.replace(/^(?:«[^»]*»|“[^”]*”):\s*/, "");
  return sentence.charAt(0).toLocaleUpperCase("el") + sentence.slice(1);
}

/** The required fields a form with these `values` is refused for: empty (`nameEl`, `specialtyId`), or the «other» specialty's title. */
function missingRequiredFields(values: ClientFormValues): Partial<Record<ClientFormField, string>> {
  const problems: Partial<Record<ClientFormField, string>> = {};
  if (!values.nameEl.trim()) problems.nameEl = NAME_REQUIRED;
  if (!values.specialtyId) problems.specialtyId = SPECIALTY_REQUIRED;
  if (values.specialtyId === OTHER_SPECIALTY && !values.specialtyOtherEl.trim()) problems.specialtyOtherEl = OTHER_SPECIALTY_REQUIRED;
  return problems;
}

/**
 * The fields the form cannot be created without, marked «*» (RS-EDITOR-REQUIRED): the ones `clientFormProblems`
 * refuses when empty, for the chosen specialty (the title of the «other» specialty is required only then). Taken from
 * the same check, so a field is never required without its mark, nor marked without being required.
 */
export function requiredClientFields(specialtyId: string): ReadonlySet<ClientFormField> {
  const emptyForm = { ...EMPTY_CLIENT_FORM, specialtyId: "" };
  const fields = [...Object.keys(missingRequiredFields(emptyForm)), ...Object.keys(missingRequiredFields({ ...emptyForm, specialtyId }))];
  return new Set(fields as ClientFormField[]);
}

/**
 * The form's problems by field: the two required fields, then everything the client-file reader refuses (the same
 * rules the import and the server apply). A problem of a field the form does not have goes under `nameEl`, the
 * form's first field, so none is ever hidden.
 */
export function clientFormProblems(values: ClientFormValues, site: { displayName: string; slug: string }): Partial<Record<ClientFormField, string>> {
  const problems = missingRequiredFields(values);
  // The week's own sentence (it names the day) comes first; the reader's about the same stretch is then dropped.
  const hours = values.hours ? hoursProblem(values.hours) : null;
  if (hours) problems.hours = hours;
  const result = parseClientPreset(clientFileFromForm(values, site));
  if (result.ok) return problems;
  for (const problem of result.problems) {
    // The site's name and folder name have the dialog's own checks (`nameProblem`, `folderProblem`).
    if (SITE_FIELDS.has(problem.field)) continue;
    // Every problem of a day's stretch (`hours.monday[0]`) belongs to the one week of hours.
    const key = groupedField(problem.field);
    const field = FORM_FIELD_OF[key] ?? "nameEl";
    problems[field] ??= plainMessage(problem.message);
  }
  return problems;
}
