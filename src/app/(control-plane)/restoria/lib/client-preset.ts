/**
 * The client preset file (plan 36 task 6, `templates/clients/*.json`): one JSON file per new client with what the
 * operator already knows — the doctor, the practice, contact details, hours, services, links, a photos folder, the
 * client's Cloudflare account and domain. (An older file's `owner` — the `/admin` addresses, retired in plan 62 — is
 * still accepted and ignored.) «Επιλογή αρχείου…» of «Νέος πελάτης…» reads it,
 * and the new site starts from the doctor example with these values filled in, also inside the example's texts
 * (`replaceExampleIdentity`: the doctor in every case, practice, address, e-mail, links); every field the file leaves out keeps
 * the example's placeholder and is listed (`unfilled`), so nothing invented ever ships unnoticed (the pre-publish
 * checks block the example's details too).
 *
 * Pure (no disk, no network), so the dashboard checks a file before sending it and the server checks it again with
 * the same rules. `templates/clients/client-preset.schema.json` describes the same shape for editors that read JSON
 * Schema; its test keeps both lists of fields equal. Every text may be Greek only (`"…"`) or both languages
 * (`{"el": "…", "en": "…"}`).
 *
 * Plan 39 task 2a added, all optional so every older file stays valid: the doctor's schema.org specialty and short
 * biography, the English area and city names, the legal details (`legal`) and which photos are the portrait and the
 * logo (`photos`). «Νέος πελάτης…» (`client-form.ts`) writes files of this same shape.
 */
import { TIME_PATTERN } from "@/lib/hours";
import { MEDICAL_SPECIALTIES, type MedicalSpecialty } from "@/lib/medical-specialty";
import { parseMobile } from "@/lib/messengers";
import { isServiceSlug } from "@/lib/service-pages";
import { fieldLabelForPath } from "@/lib/field-labels";
import { greeklishSlug, slugFormatProblem } from "@/lib/slug";
import { ACCOUNT_KINDS, ACCOUNT_PARTS, cleanAccounts, hasAnyAccount, MAX_ACCOUNT_LOGIN, MAX_ACCOUNT_RECOVERY, type ClientAccounts } from "./client-accounts";
import { fillClientTexts } from "./client-texts";
import { ACCOUNT_ID, OWNER_EMAIL } from "./deploy-settings";
import { replaceExampleIdentity } from "./example-identity";
import { isRecord } from "./is-record";
import { fillLegalPlaceholders, ownershipSentence, type LegalFacts } from "./legal-pages";
import { newSiteMobileBar } from "./new-site-defaults";
import { neutralDoctorAnytimeTexts } from "./sample-content";
import { quoted, ui } from "@/lib/ui-text";
import { isDomainName, isHttpUrl, isPhoneNumber } from "@/lib/value-formats";

export const PRESET_VERSION = 1;
/** A preset file is small: anything bigger is not one (the create route's body limit is 64 KiB too). */
const MAX_PRESET_BYTES = 48 * 1024;
const MAX_TEXT_LENGTH = 2000;
const MAX_SERVICES = 60;
const MAX_LANGUAGES = 20;

export interface PresetText {
  readonly el: string;
  readonly en: string;
}

export const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** The outbound links a preset may name: the profile sites (`presence`) and the social networks (`socials`). */
export const PRESENCE_LINKS = ["doctoranytime", "google", "googleMaps", "xrysosOdigos", "vrisko"] as const;
export const SOCIAL_LINKS = ["facebook", "instagram", "linkedin", "youtube", "tiktok", "x", "threads", "pinterest"] as const;
type LinkKey = (typeof PRESENCE_LINKS)[number] | (typeof SOCIAL_LINKS)[number];

interface PresetService {
  readonly slug: string;
  readonly name: PresetText;
  readonly description: PresetText;
  readonly duration: number | null;
}

/** The street address; `areaEn`/`cityEn` are only for the English texts (`""` when not given). */
interface PresetAddress {
  readonly street: string;
  readonly zip: string;
  readonly area: string;
  readonly city: string;
  readonly areaEn: string;
  readonly cityEn: string;
}

/** The footer's business details (`identity.legal`); every part optional. */
interface PresetLegal {
  readonly legalName: PresetText | null;
  readonly vatNumber: string | null;
  readonly doy: string | null;
  readonly gemi: string | null;
  readonly registeredAddress: string | null;
}

export interface ClientPreset {
  readonly presetVersion: typeof PRESET_VERSION;
  readonly vertical: "doctor";
  readonly displayName: string | null;
  readonly slug: string | null;
  readonly doctor: {
    readonly name: PresetText | null;
    readonly specialty: PresetText | null;
    /** schema.org's member (`practice.medicalSpecialty`); `null`: not given. */
    readonly medicalSpecialty: MedicalSpecialty | null;
    readonly registrationNo: string | null;
    readonly association: PresetText | null;
    readonly languages: readonly string[] | null;
    /** The About page's text. */
    readonly bio: PresetText | null;
  };
  readonly practice: { readonly name: PresetText | null; readonly brandLine: PresetText | null };
  readonly contact: {
    readonly phone: string | null;
    readonly mobile: string | null;
    readonly email: string | null;
    readonly address: PresetAddress | null;
    readonly coords: { readonly lat: number; readonly lng: number } | null;
  };
  readonly legal: PresetLegal | null;
  /** File names (in `photosFolder`, or uploaded by «Νέος πελάτης…») of the portrait and the logo. */
  readonly photos: { readonly portrait: string | null; readonly logo: string | null };
  /** Per weekday its opening ranges (`"09:00-13:00"`); a day the file leaves out is closed. `null`: not given. */
  readonly hours: Readonly<Record<Weekday, readonly { open: string; close: string }[]>> | null;
  readonly services: readonly PresetService[] | null;
  /** Every example link the file does not name is removed; `null` (no `links` at all) is the same as `{}`: a new site shows none. */
  readonly links: Readonly<Partial<Record<LinkKey, string>>> | null;
  readonly photosFolder: string | null;
  readonly accountId: string | null;
  readonly domain: string | null;
  /** «Λογαριασμοί» (plan 62 Phase 3): logins and where 2FA/recovery codes are kept; `null`: none written. */
  readonly accounts: ClientAccounts | null;
  /** «Αρχείο γρήγορης έναρξης»: the look the file chose and the forms e-mail kept with the client; absent in every other file. */
  readonly quickstart?: PresetQuickstart;
}

/** The design choices a quick-start file may name (`DesignChoices` of `quickstart-types.ts`); the values are checked where they are applied. */
export const QUICKSTART_DESIGN_KEYS = ["style", "palette", "fonts", "home", "about", "services", "contact", "phoneMenu", "corners", "buttons", "menuBar", "motion", "photoFrame", "sectionBackground", "sectionFocus", "enterExtra"] as const;

/** The choice that switches a section look off (the editor's «Χωρίς»); an empty cell is the new-site default instead. */
export const NO_LOOK = "none";

/** The extra entrance times a file may name, in ms: a small set of the editor's 0 to 1000 in steps of 50 (0 = none). */
export const ENTER_EXTRA_CHOICES: readonly number[] = [0, 150, 350, 500, 750];

/** The focus effects a file may name besides «none»: the editor offers only the fade now (the blur was dropped). */
export const QUICKSTART_FOCUS_CHOICES: readonly string[] = ["fade"];

/** Older values a file may still carry, read as the value they draw as (`fadeBlur` draws exactly like `fade`). */
export const QUICKSTART_CHOICE_ALIASES: Readonly<Partial<Record<QuickstartDesignKey, Readonly<Record<string, string>>>>> = { sectionFocus: { fadeBlur: "fade" } };

/** The value a design choice is read as: its alias when the key has one for it (own properties only), else the value itself. */
export function aliasedChoice(key: QuickstartDesignKey, value: string): string {
  if (!Object.hasOwn(QUICKSTART_CHOICE_ALIASES, key)) return value;
  const aliases = QUICKSTART_CHOICE_ALIASES[key] ?? {};
  return Object.hasOwn(aliases, value) ? aliases[value] : value;
}

/** The design choices whose empty or unknown value is the default (never a random pick): the photo frame and the section looks. */
export const QUICKSTART_DEFAULT_WHEN_UNKNOWN_KEYS: ReadonlySet<string> = new Set(["photoFrame", "sectionBackground", "sectionFocus", "enterExtra"]);

export type QuickstartDesignKey = (typeof QUICKSTART_DESIGN_KEYS)[number];

interface PresetQuickstart {
  /** The variation seed, 1–9999 (`variation.ts` `SEED_MIN`/`SEED_MAX`). */
  readonly seed?: number;
  readonly design?: Readonly<Partial<Record<QuickstartDesignKey, string>>>;
  /** Where the contact form's messages are meant to go; kept and exported, never written to a deploy setting here. */
  readonly formsEmail?: string;
}

/** One problem of a preset file: the dotted field it is about and a Greek sentence naming it. */
export interface PresetProblem {
  readonly field: string;
  readonly message: string;
}

/**
 * A preset problem as the Owner reads it: «Τηλέφωνο»: …, not «contact.phone»: … (R-099). The record is not a file the
 * Owner edits, so the preset's field names mean nothing to them; `field` keeps the stored name.
 */
export function labelledProblem(problem: PresetProblem): PresetProblem {
  // The preset names the office's texts `practice.*`; the editor's field is `identity.*`.
  const schemaField = problem.field.replace(/^practice\.(name|brandLine)/, "identity.$1");
  const label = fieldLabelForPath(schemaField.split("."));
  if (!label) return problem;
  return { field: problem.field, message: problem.message.replace(quoted(problem.field), quoted(label)) };
}

type PresetResult = { readonly ok: true; readonly preset: ClientPreset } | { readonly ok: false; readonly problems: readonly PresetProblem[] };

/** The top-level fields of a preset (the JSON Schema's `properties` must list the same, see its test). */
export const PRESET_FIELDS = [
  "$schema",
  "$comment",
  "presetVersion",
  "vertical",
  "displayName",
  "slug",
  "doctor",
  "practice",
  "contact",
  "hours",
  "services",
  "links",
  "photosFolder",
  "photos",
  "legal",
  "owner",
  "cloudflare",
  "domain",
  "accounts",
  "quickstart",
] as const;

const FIELDS_OF: Readonly<Record<string, readonly string[]>> = {
  quickstart: ["seed", "design", "formsEmail"],
  "quickstart.design": QUICKSTART_DESIGN_KEYS,
  doctor: ["name", "specialty", "medicalSpecialty", "registrationNo", "association", "languages", "bio"],
  practice: ["name", "brandLine"],
  contact: ["phone", "mobile", "email", "address", "coords"],
  "contact.address": ["street", "zip", "area", "city", "areaEn", "cityEn"],
  legal: ["legalName", "vatNumber", "doy", "gemi", "registeredAddress"],
  photos: ["portrait", "logo"],
  "contact.coords": ["lat", "lng"],
  service: ["slug", "name", "description", "duration"],
  cloudflare: ["accountId"],
  accounts: ACCOUNT_KINDS,
  account: ACCOUNT_PARTS,
  links: [...PRESENCE_LINKS, ...SOCIAL_LINKS],
  hours: [...WEEKDAYS],
};

const TIME_RANGE = /^\s*([^-\s]+)\s*[-–]\s*([^-\s]+)\s*$/;

/** Collects the problems of one file while it is read, so the operator sees all of them at once. */
class PresetReader {
  readonly problems: PresetProblem[] = [];

  problem(field: string, message: string): null {
    this.problems.push({ field, message: `${quoted(field)}: ${message}` });
    return null;
  }

  record(value: unknown, field: string, allowed: readonly string[]): Record<string, unknown> | null {
    if (value === undefined || value === null) return null;
    if (!isRecord(value)) return this.problem(field, ui("πρέπει να είναι ομάδα πεδίων σε άγκιστρα { }."));
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) this.problem(field ? `${field}.${key}` : key, ui("άγνωστο πεδίο· ελέγξτε την ορθογραφία του."));
    }
    return value;
  }

  text(value: unknown, field: string, maxLength = MAX_TEXT_LENGTH): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") return this.problem(field, ui("πρέπει να είναι κείμενο σε εισαγωγικά."));
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (trimmed.length > maxLength) return this.problem(field, ui("είναι πολύ μεγάλο (έως {maxLength} χαρακτήρες).", { maxLength }));
    return trimmed;
  }

  /** A text in Greek only, or `{el, en}`. */
  localized(value: unknown, field: string): PresetText | null {
    if (typeof value === "string" || value === undefined || value === null) {
      const el = this.text(value, field);
      return el ? { el, en: "" } : null;
    }
    const pair = this.record(value, field, ["el", "en"]);
    if (!pair) return null;
    const el = this.text(pair.el, `${field}.el`);
    const en = this.text(pair.en, `${field}.en`) ?? "";
    if (!el) return this.problem(`${field}.el`, ui("λείπει το ελληνικό κείμενο."));
    return { el, en };
  }

  url(value: unknown, field: string): string | null {
    const text = this.text(value, field);
    if (!text) return null;
    if (isHttpUrl(text)) return text;
    return this.problem(field, ui("πρέπει να είναι πλήρης διεύθυνση, π.χ. https://www.doctoranytime.gr/… ."));
  }
}

function readDoctor(reader: PresetReader, value: unknown): ClientPreset["doctor"] {
  const doctor = reader.record(value, "doctor", FIELDS_OF.doctor) ?? {};
  const languages = doctor.languages;
  let list: string[] | null = null;
  if (Array.isArray(languages)) {
    list = languages.map((item, index) => reader.text(item, `doctor.languages[${index}]`, 60)).filter((item): item is string => item !== null);
    if (list.length > MAX_LANGUAGES) reader.problem("doctor.languages", ui("έως {maxLanguages} γλώσσες.", { maxLanguages: MAX_LANGUAGES }));
  } else if (languages !== undefined && languages !== null) {
    reader.problem("doctor.languages", ui('πρέπει να είναι λίστα, π.χ. ["Ελληνικά", "English"].'));
  }
  return {
    name: reader.localized(doctor.name, "doctor.name"),
    specialty: reader.localized(doctor.specialty, "doctor.specialty"),
    medicalSpecialty: readMedicalSpecialty(reader, doctor.medicalSpecialty),
    registrationNo: reader.text(doctor.registrationNo, "doctor.registrationNo", 60),
    association: reader.localized(doctor.association, "doctor.association"),
    languages: list && list.length > 0 ? list : null,
    bio: reader.localized(doctor.bio, "doctor.bio"),
  };
}

/** One of schema.org's `MedicalSpecialty` members, spelled as schema.org spells it (e.g. "Urologic"). */
function readMedicalSpecialty(reader: PresetReader, value: unknown): MedicalSpecialty | null {
  const text = reader.text(value, "doctor.medicalSpecialty", 40);
  if (!text) return null;
  if ((MEDICAL_SPECIALTIES as readonly string[]).includes(text)) return text as MedicalSpecialty;
  return reader.problem("doctor.medicalSpecialty", ui("πρέπει να είναι μία από τις τιμές του schema.org, π.χ. \"Urologic\" ({count} τιμές).", { count: MEDICAL_SPECIALTIES.length }));
}

function readPractice(reader: PresetReader, value: unknown): ClientPreset["practice"] {
  const practice = reader.record(value, "practice", FIELDS_OF.practice) ?? {};
  return { name: reader.localized(practice.name, "practice.name"), brandLine: reader.localized(practice.brandLine, "practice.brandLine") };
}

function readAddress(reader: PresetReader, value: unknown): ClientPreset["contact"]["address"] {
  const address = reader.record(value, "contact.address", FIELDS_OF["contact.address"]);
  if (!address) return null;
  const street = reader.text(address.street, "contact.address.street", 200);
  const city = reader.text(address.city, "contact.address.city", 100);
  if (!street) reader.problem("contact.address.street", ui("λείπει η οδός και ο αριθμός."));
  if (!city) reader.problem("contact.address.city", ui("λείπει η πόλη."));
  const zip = reader.text(address.zip, "contact.address.zip", 20) ?? "";
  const area = reader.text(address.area, "contact.address.area", 100) ?? "";
  const areaEn = reader.text(address.areaEn, "contact.address.areaEn", 100) ?? "";
  const cityEn = reader.text(address.cityEn, "contact.address.cityEn", 100) ?? "";
  return street && city ? { street, zip, area, city, areaEn, cityEn } : null;
}

function readCoords(reader: PresetReader, value: unknown): ClientPreset["contact"]["coords"] {
  const coords = reader.record(value, "contact.coords", FIELDS_OF["contact.coords"]);
  if (!coords) return null;
  const { lat, lng } = coords;
  const valid = typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  if (!valid) return reader.problem("contact.coords", ui('πρέπει να είναι {"lat": 37.97, "lng": 23.72} (αριθμοί από τους χάρτες Google).'));
  return { lat: lat as number, lng: lng as number };
}

function readContact(reader: PresetReader, value: unknown): ClientPreset["contact"] {
  const contact = reader.record(value, "contact", FIELDS_OF.contact) ?? {};
  const phone = reader.text(contact.phone, "contact.phone", 40);
  if (phone && !isPhoneNumber(phone)) reader.problem("contact.phone", ui("δεν είναι τηλέφωνο: μόνο αριθμοί, κενά και + ( ) -, π.χ. 2310 000000."));
  const mobile = reader.text(contact.mobile, "contact.mobile", 40);
  if (mobile && parseMobile(mobile) === null) reader.problem("contact.mobile", ui("δεν είναι κινητό τηλέφωνο, π.χ. 69XXXXXXXX ή +30 69X XXX XXXX."));
  const email = reader.text(contact.email, "contact.email", 200);
  if (email && !OWNER_EMAIL.test(email)) reader.problem("contact.email", ui("η διεύθυνση email δεν είναι σωστή, π.χ. info@iatreio.gr."));
  return {
    phone: phone && isPhoneNumber(phone) ? phone : null,
    mobile: mobile && parseMobile(mobile) ? mobile : null,
    email: email && OWNER_EMAIL.test(email) ? email : null,
    address: readAddress(reader, contact.address),
    coords: readCoords(reader, contact.coords),
  };
}

/** `"09:00-13:00"` as a range, or a problem. */
function readRange(reader: PresetReader, value: unknown, field: string): { open: string; close: string } | null {
  const match = typeof value === "string" ? TIME_RANGE.exec(value) : null;
  if (!match || !TIME_PATTERN.test(match[1]) || !TIME_PATTERN.test(match[2])) {
    return reader.problem(field, ui('πρέπει να είναι ώρες όπως "09:00-13:00".'));
  }
  return { open: match[1], close: match[2] };
}

function readHours(reader: PresetReader, value: unknown): ClientPreset["hours"] {
  const hours = reader.record(value, "hours", FIELDS_OF.hours);
  if (!hours) return null;
  const result = {} as Record<Weekday, { open: string; close: string }[]>;
  for (const day of WEEKDAYS) {
    const ranges = hours[day] ?? [];
    if (!Array.isArray(ranges)) {
      reader.problem(`hours.${day}`, ui('πρέπει να είναι λίστα, π.χ. ["09:00-13:00", "17:00-20:00"], ή [] για κλειστά.'));
      result[day] = [];
      continue;
    }
    result[day] = ranges.map((range, index) => readRange(reader, range, `hours.${day}[${index}]`)).filter((range) => range !== null);
  }
  return result;
}

function readService(reader: PresetReader, value: unknown, field: string, seen: Set<string>): PresetService | null {
  const service = reader.record(value, field, FIELDS_OF.service);
  if (!service) return reader.problem(field, ui("λείπουν τα στοιχεία της υπηρεσίας."));
  const slug = reader.text(service.slug, `${field}.slug`, 80);
  if (!slug || !isServiceSlug(slug)) return reader.problem(`${field}.slug`, ui('πρέπει να είναι λατινικά πεζά με παύλες, π.χ. "kystoskopisi".'));
  if (seen.has(slug)) return reader.problem(`${field}.slug`, ui("η διεύθυνση «{slug}» υπάρχει δύο φορές.", { slug }));
  seen.add(slug);
  const name = reader.localized(service.name, `${field}.name`);
  if (!name) return reader.problem(`${field}.name`, ui("λείπει το όνομα της υπηρεσίας."));
  const duration = service.duration;
  const validDuration = duration === undefined || duration === null || (Number.isInteger(duration) && (duration as number) > 0);
  if (!validDuration) reader.problem(`${field}.duration`, ui("πρέπει να είναι λεπτά, ακέραιος αριθμός (π.χ. 30)."));
  return {
    slug,
    name,
    description: reader.localized(service.description, `${field}.description`) ?? { el: "", en: "" },
    duration: validDuration && typeof duration === "number" ? duration : null,
  };
}

function readServices(reader: PresetReader, value: unknown): ClientPreset["services"] {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) return reader.problem("services", ui("πρέπει να είναι λίστα υπηρεσιών σε αγκύλες [ ]."));
  if (value.length > MAX_SERVICES) return reader.problem("services", ui("έως {maxServices} υπηρεσίες.", { maxServices: MAX_SERVICES }));
  const seen = new Set<string>();
  const services = value.map((item, index) => readService(reader, item, `services[${index}]`, seen));
  const kept = services.filter((service): service is PresetService => service !== null);
  return kept.length > 0 ? kept : null;
}

function readLinks(reader: PresetReader, value: unknown): ClientPreset["links"] {
  const links = reader.record(value, "links", FIELDS_OF.links);
  if (!links) return null;
  const result: Partial<Record<LinkKey, string>> = {};
  for (const key of FIELDS_OF.links as readonly LinkKey[]) {
    const url = reader.url(links[key], `links.${key}`);
    if (url) result[key] = url;
  }
  return result;
}

function readAccountId(reader: PresetReader, value: unknown): string | null {
  const cloudflare = reader.record(value, "cloudflare", FIELDS_OF.cloudflare);
  const accountId = reader.text(cloudflare?.accountId, "cloudflare.accountId", 64)?.toLowerCase() ?? null;
  if (accountId && !ACCOUNT_ID.test(accountId)) {
    return reader.problem("cloudflare.accountId", ui("το Account ID έχει 32 χαρακτήρες, ψηφία και γράμματα a έως f."));
  }
  return accountId;
}

/** «Λογαριασμοί»: per account its login and where 2FA/recovery codes are kept (never a password); `null` when empty. */
function readAccounts(reader: PresetReader, value: unknown): ClientAccounts | null {
  const accounts = reader.record(value, "accounts", FIELDS_OF.accounts);
  if (!accounts) return null;
  const read: Record<string, { login: string; recovery: string }> = {};
  for (const kind of ACCOUNT_KINDS) {
    const field = `accounts.${kind}`;
    const account = reader.record(accounts[kind], field, FIELDS_OF.account);
    const login = reader.text(account?.login, `${field}.login`, MAX_ACCOUNT_LOGIN) ?? "";
    const recovery = reader.text(account?.recovery, `${field}.recovery`, MAX_ACCOUNT_RECOVERY) ?? "";
    read[kind] = { login, recovery };
  }
  const cleaned = cleanAccounts(read);
  return hasAnyAccount(cleaned) ? cleaned : null;
}

function readDomain(reader: PresetReader, value: unknown): string | null {
  const domain = reader.text(value, "domain", 253)?.toLowerCase() ?? null;
  if (domain && !isDomainName(domain)) return reader.problem("domain", ui("πρέπει να είναι τομέας όπως iatreio-papadopoulou.gr, χωρίς https:// και χωρίς / ."));
  return domain;
}

function readSlug(reader: PresetReader, value: unknown): string | null {
  const slug = reader.text(value, "slug", 80);
  const problem = slug ? slugFormatProblem(slug) : null;
  return problem ? reader.problem("slug", problem) : slug;
}

/**
 * The legal details as written: any format is accepted (ΑΦΜ and ΓΕΜΗ only warn in the form, `client-form.ts`, Owner
 * decision of audit 38 §2); an empty block reads as none.
 */
function readLegal(reader: PresetReader, value: unknown): PresetLegal | null {
  const legal = reader.record(value, "legal", FIELDS_OF.legal);
  if (!legal) return null;
  const read: PresetLegal = {
    legalName: reader.localized(legal.legalName, "legal.legalName"),
    vatNumber: reader.text(legal.vatNumber, "legal.vatNumber", 40),
    doy: reader.text(legal.doy, "legal.doy", 100),
    gemi: reader.text(legal.gemi, "legal.gemi", 40),
    registeredAddress: reader.text(legal.registeredAddress, "legal.registeredAddress", 300),
  };
  return Object.values(read).some((part) => part !== null) ? read : null;
}

/** A photo's file name: no folder part, one of the photo types the media library takes. */
function readPhotoName(reader: PresetReader, value: unknown, field: string): string | null {
  const name = reader.text(value, field, 200);
  if (!name) return null;
  if (/[\\/]/.test(name) || !PHOTO_EXTENSION.test(name)) return reader.problem(field, ui('πρέπει να είναι όνομα αρχείου φωτογραφίας (.jpg, .png, .webp), π.χ. "portrait.jpg".'));
  return name;
}

function readPhotos(reader: PresetReader, value: unknown): ClientPreset["photos"] {
  const photos = reader.record(value, "photos", FIELDS_OF.photos) ?? {};
  return { portrait: readPhotoName(reader, photos.portrait, "photos.portrait"), logo: readPhotoName(reader, photos.logo, "photos.logo") };
}

/** A path that starts with two slashes (`\\server\share`, `//server`, `\\?\…`): Windows opens it over the network. */
export function isNetworkPath(path: string): boolean {
  return /^[\\/]{2}/.test(path);
}

function readPhotosFolder(reader: PresetReader, value: unknown): string | null {
  const folder = reader.text(value, "photosFolder", 1024);
  if (!folder) return folder;
  // Never a network folder: opening one would make Windows connect to that computer and send it the login.
  if (isNetworkPath(folder)) {
    return reader.problem("photosFolder", ui("δεν μπορεί να είναι φάκελος δικτύου (\\\\υπολογιστής\\…)· αντιγράψτε τις φωτογραφίες σε φάκελο αυτού του υπολογιστή, π.χ. C:\\Πελάτες\\dr-papadopoulou\\photos."));
  }
  // Absolute only (C:\… or /…): the server copies from it, and a relative path would depend on where it runs.
  if (!/^(?:[A-Za-z]:[\\/]|[\\/])/.test(folder)) return reader.problem("photosFolder", ui("πρέπει να είναι πλήρης διαδρομή φακέλου, π.χ. C:\\Πελάτες\\dr-papadopoulou\\photos."));
  return folder;
}

/** A design choice is a short keyword (a kit id, a layout name); the document it is applied to decides whether it exists. */
const DESIGN_CHOICE = /^[a-z0-9-]{1,40}$/;
const SEED_RANGE = { min: 1, max: 9999 } as const;

/** «Αρχείο γρήγορης έναρξης»'s block: the seed, the design choices and the forms e-mail; `undefined` when the file has none. */
function readQuickstart(reader: PresetReader, value: unknown): PresetQuickstart | undefined {
  const block = reader.record(value, "quickstart", FIELDS_OF.quickstart);
  if (!block) return undefined;
  const result: { seed?: number; design?: Partial<Record<QuickstartDesignKey, string>>; formsEmail?: string } = {};
  const { seed } = block;
  if (seed !== undefined && seed !== null) {
    const valid = typeof seed === "number" && Number.isInteger(seed) && seed >= SEED_RANGE.min && seed <= SEED_RANGE.max;
    if (valid) result.seed = seed;
    else reader.problem("quickstart.seed", ui("πρέπει να είναι ακέραιος από {min} έως {max}.", SEED_RANGE));
  }
  const design = reader.record(block.design, "quickstart.design", FIELDS_OF["quickstart.design"]);
  if (design) {
    const choices: Partial<Record<QuickstartDesignKey, string>> = {};
    for (const key of QUICKSTART_DESIGN_KEYS) {
      const choice = reader.text(design[key], `quickstart.design.${key}`, 40);
      if (choice && DESIGN_CHOICE.test(choice)) choices[key] = choice;
      else if (choice) reader.problem(`quickstart.design.${key}`, ui("δεν είναι έγκυρη επιλογή."));
    }
    if (Object.keys(choices).length > 0) result.design = choices;
  }
  const formsEmail = reader.text(block.formsEmail, "quickstart.formsEmail", 200);
  if (formsEmail && OWNER_EMAIL.test(formsEmail)) result.formsEmail = formsEmail;
  else if (formsEmail) reader.problem("quickstart.formsEmail", ui("η διεύθυνση email δεν είναι σωστή, π.χ. info@iatreio.gr."));
  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Read a preset (the parsed JSON): the checked preset, or every problem with its field. A file names its version
 * and vertical, so a future format is refused instead of half-read.
 */
export function parseClientPreset(raw: unknown): PresetResult {
  const reader = new PresetReader();
  const top = isRecord(raw) ? reader.record(raw, "", PRESET_FIELDS) : reader.problem(ui("(αρχείο)"), ui("δεν είναι αρχείο πελάτη (πρέπει να ξεκινά με { )."));
  if (!top) return { ok: false, problems: reader.problems };
  if (top.presetVersion !== PRESET_VERSION) reader.problem("presetVersion", ui("πρέπει να είναι {presetVersion}.", { presetVersion: PRESET_VERSION }));
  if (top.vertical !== "doctor") reader.problem("vertical", ui('πρέπει να είναι "doctor" (ο επεξεργαστής φτιάχνει ιστότοπους ιατρείων).'));
  const preset: ClientPreset = {
    presetVersion: PRESET_VERSION,
    vertical: "doctor",
    displayName: reader.text(top.displayName, "displayName", 80),
    slug: readSlug(reader, top.slug),
    doctor: readDoctor(reader, top.doctor),
    practice: readPractice(reader, top.practice),
    contact: readContact(reader, top.contact),
    hours: readHours(reader, top.hours),
    services: readServices(reader, top.services),
    links: readLinks(reader, top.links),
    legal: readLegal(reader, top.legal),
    photos: readPhotos(reader, top.photos),
    photosFolder: readPhotosFolder(reader, top.photosFolder),
    accountId: readAccountId(reader, top.cloudflare),
    domain: readDomain(reader, top.domain),
    accounts: readAccounts(reader, top.accounts),
  };
  const quickstart = readQuickstart(reader, top.quickstart);
  const checked: ClientPreset = quickstart ? { ...preset, quickstart } : preset;
  return reader.problems.length > 0 ? { ok: false, problems: reader.problems } : { ok: true, preset: checked };
}

/** A preset as the operator pasted or picked it: JSON first, then `parseClientPreset`. */
export function parseClientPresetText(text: string): PresetResult {
  if (text.length > MAX_PRESET_BYTES) {
    return { ok: false, problems: [{ field: ui("(αρχείο)"), message: ui("Το αρχείο είναι πολύ μεγάλο για αρχείο πελάτη (έως {maximum} KB).", { maximum: MAX_PRESET_BYTES / 1024 }) }] };
  }
  if (text.trim() === "") return { ok: false, problems: [{ field: ui("(αρχείο)"), message: ui("Το αρχείο είναι κενό.") }] };
  try {
    return parseClientPreset(JSON.parse(text));
  } catch {
    return { ok: false, problems: [{ field: ui("(αρχείο)"), message: ui("Το αρχείο δεν είναι έγκυρο JSON· ελέγξτε κόμματα, εισαγωγικά και άγκιστρα (π.χ. με το example-doctor.json).") }] };
  }
}

/** The name the new site starts with: the file's own, else the practice's, else the doctor's. */
export function presetSiteName(preset: ClientPreset): string {
  return preset.displayName ?? preset.practice.name?.el ?? preset.doctor.name?.el ?? "";
}

/** Where a preset's photos land inside a site: the media library shows them, ready to be placed. */
export const CLIENT_MEDIA_PREFIX = "content/media/client/";
/** The photo types a client file may bring (the editor's upload types, without GIF). */
export const PHOTO_EXTENSION = /\.(jpe?g|png|webp)$/i;

/**
 * A photo's name in the site: latin, lowercase, unique against `used` (`foto-1.jpg` when nothing latin is left).
 * The same rule for a photos folder (`presetPhotos`) and for the files «Νέος πελάτης…» uploads; a name it made
 * comes out unchanged, so a client file may name its photos by their site names.
 */
export function clientPhotoName(file: string, index: number, used: Set<string>): string {
  const extension = (PHOTO_EXTENSION.exec(file)?.[1] ?? "jpg").toLowerCase().replace("jpeg", "jpg");
  const stem = greeklishSlug(file.replace(PHOTO_EXTENSION, "")) || `foto-${index + 1}`;
  let name = `${stem}.${extension}`;
  for (let n = 2; used.has(name); n++) name = `${stem}-${n}.${extension}`;
  used.add(name);
  return name;
}

// ---------------------------------------------------------------------------------------------------------
// The preset applied to the doctor example

/** The example's parts a preset may leave as they are, each with what the operator reads in the list. */
export const UNFILLED_LABELS = {
  "identity.name": "Όνομα ιατρείου",
  "identity.brandLine": "Σλόγκαν",
  "identity.seoSiteName": "Όνομα για τις μηχανές αναζήτησης",
  "identity.logo": "Λογότυπο και εικονίδια",
  "identity.legal": "Νομικά στοιχεία (ΑΦΜ, ΓΕΜΗ)",
  "practice.doctorName": "Όνομα ιατρού",
  "practice.specialty": "Ειδικότητα",
  "practice.registrationNo": "Αριθμός μητρώου",
  "practice.languages": "Γλώσσες",
  "practice.services": "Υπηρεσίες",
  "practice.bio": "Σύντομο βιογραφικό",
  "practice.portrait": "Πορτρέτο ιατρού",
  "practice.credentials": "Σπουδές και τίτλοι",
  "practice.expertise": "Τομείς εξειδίκευσης",
  // Not the form's «Σύντομο βιογραφικό» (`practice.bio`): the page «Βιογραφικό» with studies and experience.
  "practice.cv": "Αναλυτικό βιογραφικό",
  "practice.insurance": "Ασφαλιστικά ταμεία",
  "contact.phone": "Τηλέφωνο",
  "contact.mobile": "Κινητό (WhatsApp/Viber)",
  "contact.email": "Email ιατρείου",
  "contact.address": "Διεύθυνση",
  "contact.coords": "Σημείο στον χάρτη",
  "contact.hours": "Ωράριο",
  links: "Σύνδεσμοι (DoctorAnytime, Google, κοινωνικά δίκτυα)",
  rating: "Κριτικές",
  pages: "Κείμενα σελίδων, περιγραφές για το Google και νομικές σελίδες",
  media: "Φωτογραφίες του παραδείγματος",
} as const;
export type UnfilledField = keyof typeof UNFILLED_LABELS;

/** Parts of the example no preset field fills: always listed. */
const ALWAYS_UNFILLED: readonly UnfilledField[] = ["practice.credentials", "practice.expertise", "practice.cv", "practice.insurance", "pages", "media"];

/**
 * Where each listed part is in the document, for its «Μετάβαση» link (`editor-field-url.ts`); `null` for a part that
 * is everywhere (page texts, photos).
 */
export const UNFILLED_PATHS: Readonly<Record<UnfilledField, readonly string[] | null>> = {
  "identity.name": ["identity", "name"],
  "identity.brandLine": ["identity", "brandLine"],
  "identity.seoSiteName": ["identity", "seoSiteName"],
  "identity.logo": ["identity", "logo"],
  "identity.legal": ["identity", "legal"],
  "practice.doctorName": ["practice", "doctorName"],
  "practice.specialty": ["practice", "specialty"],
  "practice.registrationNo": ["practice", "registrationNo"],
  "practice.languages": ["practice", "languages"],
  "practice.services": ["practice", "services"],
  "practice.bio": null,
  "practice.portrait": null,
  "practice.credentials": ["practice", "credentials"],
  "practice.expertise": ["practice", "expertise"],
  "practice.cv": ["practice", "cv"],
  "practice.insurance": ["practice", "insurance"],
  "contact.phone": ["contact", "phone"],
  "contact.mobile": ["contact", "mobile"],
  "contact.email": ["contact", "email"],
  "contact.address": ["contact", "address"],
  "contact.coords": ["contact", "coords"],
  "contact.hours": ["contact", "hours"],
  links: ["presence"],
  rating: ["rating"],
  pages: null,
  media: null,
};

/** The document parts the mapper writes; the example is a doctor document, so they all exist. */
interface EditableDocument {
  identity: Record<string, unknown>;
  contact: Record<string, unknown>;
  presence: Record<string, unknown>;
  practice: Record<string, unknown>;
  [key: string]: unknown;
}

/** Set `target[key]` when the preset has a value, else note the field as unfilled. */
function fill(target: Record<string, unknown>, key: string, value: unknown, field: UnfilledField, unfilled: UnfilledField[]): void {
  if (value === null || value === undefined) unfilled.push(field);
  else target[key] = value;
}

/** Where the portrait and the logo are inside the site (`content/media/client/…`), or `null` when not given. */
interface PresetPhotoPaths {
  readonly portrait: string | null;
  readonly logo: string | null;
}

/** The site path of a photo the client file names, when no copied file says otherwise (`presetSeed` resolves those). */
function defaultPhotoPath(name: string | null): string | null {
  return name ? `${CLIENT_MEDIA_PREFIX}${clientPhotoName(name, 0, new Set())}` : null;
}

function legalOf(legal: PresetLegal | null): Record<string, unknown> | null {
  if (!legal) return null;
  return { legalName: legal.legalName, vatNumber: legal.vatNumber, doy: legal.doy, gemi: legal.gemi, registeredAddress: legal.registeredAddress };
}

/** An empty name: the site derives it from the practice's facts until the operator writes its own (`derived-identity.ts`). */
const DERIVED_NAME: PresetText = { el: "", en: "" };

/**
 * The business name and the search-engine name are written only when the client file gives a practice name (its own
 * name); otherwise they stay empty and follow «Όνομα ιατρού» and «Ειδικότητα», so changing those later reaches the
 * header and the page titles. The example's own values are never left: they belong to another doctor.
 */
function fillDerivedNames(doc: EditableDocument, preset: ClientPreset, unfilled: UnfilledField[]): void {
  const { name, specialty } = preset.doctor;
  if (preset.practice.name) doc.identity.name = preset.practice.name;
  else if (name) doc.identity.name = { ...DERIVED_NAME };
  else unfilled.push("identity.name");
  if (name && specialty) doc.identity.seoSiteName = { ...DERIVED_NAME };
  else unfilled.push("identity.seoSiteName");
}

function fillIdentity(doc: EditableDocument, preset: ClientPreset, photos: PresetPhotoPaths, unfilled: UnfilledField[]): void {
  fillDerivedNames(doc, preset, unfilled);
  fill(doc.identity, "brandLine", preset.practice.brandLine, "identity.brandLine", unfilled);
  // Only the logo changes: the example's browser icons stay until the operator makes the client's own.
  fill(doc.identity, "logo", photos.logo, "identity.logo", unfilled);
  fill(doc.identity, "legal", legalOf(preset.legal), "identity.legal", unfilled);
  // The example's domain is fictional: a site without one has none until it is bought.
  doc.identity.domain = preset.domain;
  doc.identity.noindex = true;
}

/**
 * schema.org's specialty: the client's when given; when only the specialty's text is given, none — the example's
 * («Urologic») would describe another doctor in the structured data.
 */
function fillMedicalSpecialty(doc: EditableDocument, preset: ClientPreset): void {
  if (preset.doctor.medicalSpecialty) doc.practice.medicalSpecialty = preset.doctor.medicalSpecialty;
  else if (preset.doctor.specialty) doc.practice.medicalSpecialty = null;
}

function fillPractice(doc: EditableDocument, preset: ClientPreset, unfilled: UnfilledField[], keepExampleContent: boolean): void {
  fill(doc.practice, "doctorName", preset.doctor.name, "practice.doctorName", unfilled);
  fill(doc.practice, "specialty", preset.doctor.specialty, "practice.specialty", unfilled);
  fillMedicalSpecialty(doc, preset);
  // The example's «ΠΙΣ-12345» looks real: a new site shows no registry number until the client's own is given.
  if (keepExampleContent) fill(doc.practice, "registrationNo", preset.doctor.registrationNo, "practice.registrationNo", unfilled);
  else doc.practice.registrationNo = preset.doctor.registrationNo;
  fill(doc.practice, "languages", preset.doctor.languages, "practice.languages", unfilled);
  if (preset.doctor.association) doc.practice.association = preset.doctor.association;
  // The example's services (a urologist's «Κυστεοσκόπηση») fit no other doctor: none until the client's are given.
  const services = preset.services?.map((service) => ({ ...service }));
  if (keepExampleContent) fill(doc.practice, "services", services, "practice.services", unfilled);
  else doc.practice.services = services ?? [];
  // None given: the services section is empty, and «Τι λείπει πριν τη δημοσίευση» lists it (RS-UX-FIX-04, UX-029).
  if (!keepExampleContent && !services?.length) unfilled.push("practice.services");
  if (!preset.doctor.bio) unfilled.push("practice.bio");
}

/** The section type whose own name and specialty copies a new site never holds (the hero falls back to the practice's). */
const HERO_TYPE = "doctor-hero";
const HERO_COPIED_PROPS = ["doctorName", "specialty"];
/** The example's tagline under the specialty («Άνω των 15 ετών εμπειρίας…»): a claim about another doctor. */
const HERO_EXAMPLE_TAGLINE = "trustLine";

/**
 * The example's hero holds its own copy of the doctor's name and specialty. A new site's hero holds none, so the
 * hero's existing fallback shows «Όνομα ιατρού» and «Ειδικότητα» of the practice and an edit of those reaches it
 * (RS-UX-FIX-02). Its tagline is the example doctor's claim, so a new site's hero holds none either (RS-UX-FIX-03;
 * a prospect's sample keeps the example's content, tagline included). Only a document made here is changed: a stored
 * site keeps what it holds.
 */
function dropHeroNameCopies(doc: EditableDocument, keepExampleContent: boolean): void {
  const dropped = keepExampleContent ? HERO_COPIED_PROPS : [...HERO_COPIED_PROPS, HERO_EXAMPLE_TAGLINE];
  const pages = Array.isArray(doc.pages) ? doc.pages : [];
  for (const page of pages) {
    const sections = isRecord(page) && Array.isArray(page.sections) ? page.sections : [];
    for (const section of sections) {
      if (!isRecord(section) || section.type !== HERO_TYPE || !isRecord(section.props)) continue;
      for (const prop of dropped) delete section.props[prop];
    }
  }
}

/** A new site starts with the phone quick-action bar on (UXF-39); the example, being a template, stores none, and a stored one is kept. */
function addMobileBar(doc: EditableDocument): void {
  if (!isRecord(doc.site) || doc.site.mobileBar !== undefined) return;
  doc.site.mobileBar = newSiteMobileBar();
}

/** The home page hero's layout that shows the portrait («Με πορτρέτο»); the example's «Κεντραρισμένο» never draws it. */
const PORTRAIT_HERO_TYPE = "doctor-hero";
const PORTRAIT_HERO_LAYOUT = "split";

/**
 * The portrait: every section's `portrait` (the home page's hero, the About page) shows the client's photo, and the
 * hero takes the layout that draws it (D6), so the first demo shows the doctor, not the example's logo.
 */
function fillPortrait(doc: EditableDocument, portrait: string | null, unfilled: UnfilledField[]): void {
  if (!portrait) {
    unfilled.push("practice.portrait");
    return;
  }
  const pages = Array.isArray(doc.pages) ? doc.pages : [];
  for (const page of pages) {
    const sections = isRecord(page) && Array.isArray(page.sections) ? page.sections : [];
    for (const section of sections) {
      if (!isRecord(section) || !isRecord(section.props) || typeof section.props.portrait !== "string") continue;
      section.props.portrait = portrait;
      if (section.type === PORTRAIT_HERO_TYPE) section.props.layout = PORTRAIT_HERO_LAYOUT;
    }
  }
}

function fillContact(doc: EditableDocument, preset: ClientPreset, unfilled: UnfilledField[]): void {
  const { contact } = preset;
  fill(doc.contact, "phone", contact.phone, "contact.phone", unfilled);
  fill(doc.contact, "mobile", contact.mobile, "contact.mobile", unfilled);
  fill(doc.contact, "email", contact.email, "contact.email", unfilled);
  // The English names fill the texts and, when given, the address's English parts (plan 42); an empty one is left out.
  // `full` is stored empty, so the whole line follows the parts (`shownFullAddress`, RS-UX-FIX-05, audit UX-006).
  const parts = contact.address;
  const englishParts = parts ? { ...(parts.areaEn ? { areaEn: parts.areaEn } : {}), ...(parts.cityEn ? { cityEn: parts.cityEn } : {}) } : {};
  const address = parts
    ? { street: parts.street, zip: parts.zip, area: parts.area, city: parts.city, full: "", ...englishParts }
    : null;
  fill(doc.contact, "address", address, "contact.address", unfilled);
  if (contact.coords) {
    doc.contact.coords = contact.coords;
  } else {
    unfilled.push("contact.coords");
    // A new address with the example's map point would show the wrong place: no point until one is given.
    if (address) doc.contact.coords = null;
  }
  const week = preset.hours;
  const hours = week ? WEEKDAYS.map((day) => ({ day, open: week[day].length > 0, ranges: week[day] })) : null;
  fill(doc.contact, "hours", hours, "contact.hours", unfilled);
}

/**
 * The example's rating (4,9 from 87 reviews) and its quoted reviews are invented: a new site shows no rating and no
 * review until real ones are entered, and no text sends visitors to the example's DoctorAnytime page when the client has
 * none (plan 62).
 */
function clearExampleReviews(doc: EditableDocument, preset: ClientPreset): void {
  doc.rating = null;
  if (!preset.links?.doctoranytime) neutralDoctorAnytimeTexts(doc);
}

/** The links replace every example link: the ones the file does not name are removed, never left fictional. */
function fillLinks(doc: EditableDocument, preset: ClientPreset, unfilled: UnfilledField[], keepExampleContent: boolean): void {
  if (!preset.links && keepExampleContent) {
    unfilled.push("links");
    return;
  }
  const links = preset.links ?? {};
  const socials: Record<string, string | null> = {};
  for (const key of SOCIAL_LINKS) socials[key] = links[key] ?? null;
  doc.contact.socials = socials;
  const presence: Record<string, unknown> = { ...doc.presence };
  for (const key of PRESENCE_LINKS) presence[key] = links[key] ?? null;
  doc.presence = presence;
}

/**
 * `keepExampleContent`: a prospect's sample site (`prospect-sample.ts`) keeps the example's links, rating, reviews,
 * registry number and services, because a demo looks finished with them (it is hidden from search engines and
 * `sampleContent` strips its contact). A real client's site never does (plan 62).
 */
export interface ApplyPresetOptions {
  readonly keepExampleContent?: boolean;
  /** Colour tokens that replace the example's of the same name (the intake record's `themeTokens`); the others stay. */
  readonly themeTokens?: Readonly<Record<string, { light: string; dark: string }>>;
}

/** Named colour tokens written over the example's theme, as `buildSeededContent` overlays an intake's. */
function fillThemeTokens(doc: EditableDocument, tokens: ApplyPresetOptions["themeTokens"]): void {
  if (!tokens || !isRecord(doc.theme) || !isRecord(doc.theme.tokens)) return;
  doc.theme.tokens = { ...doc.theme.tokens, ...tokens };
}

/**
 * The example's parking line is a fact about another office: a new site starts with an empty parking card (an empty
 * body hides it), and the optional «Κείμενο στάθμευσης» field is the Doctor's to fill. A stored site keeps what it holds.
 */
export function clearExampleParking(content: Record<string, unknown>): void {
  const pages = Array.isArray(content.pages) ? content.pages : [];
  for (const page of pages) {
    const sections = isRecord(page) && Array.isArray(page.sections) ? page.sections : [];
    for (const section of sections) {
      if (!isRecord(section) || section.type !== "contact-details" || !isRecord(section.props)) continue;
      section.props.parkingTitle = { el: "", en: "" };
      section.props.parkingBody = { el: "", en: "" };
    }
  }
}

/** The legal pages' placeholders say whose site it is, once the client file names an owner (else they stay, listed as leftovers). */
function fillLegalPages(doc: EditableDocument, preset: ClientPreset): void {
  const facts = legalFactsOfPreset(preset);
  const named = [facts.legalName, facts.practiceName, facts.doctorName].some((name) => name.el || name.en);
  if (named) fillLegalPlaceholders(doc, ownershipSentence(facts));
}

/** What the legal pages' ownership sentence says about the client: his legal, office and doctor names, tax id and address. */
function legalFactsOfPreset(preset: ClientPreset): LegalFacts {
  const nobody: PresetText = { el: "", en: "" };
  return {
    legalName: preset.legal?.legalName ?? nobody,
    practiceName: preset.practice.name ?? nobody,
    doctorName: preset.doctor.name ?? nobody,
    vatNumber: preset.legal?.vatNumber ?? "",
    registeredAddress: preset.legal?.registeredAddress ?? "",
    street: preset.contact.address?.street ?? "",
    city: preset.contact.address?.city ?? "",
    email: preset.contact.email ?? "",
  };
}

/**
 * The doctor example (`base`, as parsed) with the preset's values in place, and the parts left as the example
 * has them (`unfilled`, in `UNFILLED_LABELS` order). The caller re-parses the result (`checkedContent`).
 * `photoPaths`: where the portrait and the logo landed (a copied folder may have renamed them); by default the
 * names the client file gives, as «Νέος πελάτης…» uploads them.
 */
export function applyClientPreset(
  base: unknown,
  preset: ClientPreset,
  photoPaths: PresetPhotoPaths = { portrait: defaultPhotoPath(preset.photos.portrait), logo: defaultPhotoPath(preset.photos.logo) },
  options: ApplyPresetOptions = {},
): { content: Record<string, unknown>; unfilled: UnfilledField[] } {
  const keepExampleContent = options.keepExampleContent === true;
  const doc = structuredClone(base) as EditableDocument;
  // First the example's identity inside every text, then the client's own fields over it.
  replaceExampleIdentity(doc, preset, { keepExampleLinks: keepExampleContent });
  // Then the texts written from the client's facts (SEO texts, the footer's line, the biography).
  fillClientTexts(doc, preset);
  const unfilled: UnfilledField[] = [];
  fillIdentity(doc, preset, photoPaths, unfilled);
  fillPractice(doc, preset, unfilled, keepExampleContent);
  dropHeroNameCopies(doc, keepExampleContent);
  addMobileBar(doc);
  fillThemeTokens(doc, options.themeTokens);
  fillPortrait(doc, photoPaths.portrait, unfilled);
  fillContact(doc, preset, unfilled);
  if (!keepExampleContent) {
    fillLegalPages(doc, preset);
    clearExampleParking(doc);
  }
  fillLinks(doc, preset, unfilled, keepExampleContent);
  if (keepExampleContent) unfilled.push("rating");
  else clearExampleReviews(doc, preset);
  const all = new Set<UnfilledField>([...unfilled, ...ALWAYS_UNFILLED]);
  const ordered = (Object.keys(UNFILLED_LABELS) as UnfilledField[]).filter((field) => all.has(field));
  return { content: doc, unfilled: ordered };
}

/** What happened to the preset's photos, in one sentence (`""` when it named no folder). */
export function presetPhotosSentence(report: { photosCopied: number; photosSkipped: number; photosFolderFound: boolean | null }): string {
  if (report.photosFolderFound === null) return "";
  if (!report.photosFolderFound) return ui("Ο φάκελος φωτογραφιών του αρχείου δεν βρέθηκε, οπότε δεν αντιγράφηκε καμία φωτογραφία.");
  const skipped = report.photosSkipped > 0 ? ui(" {photosSkipped} αρχεία παραλείφθηκαν (μόνο .jpg, .png, .webp έως 25 MB, έως 50 φωτογραφίες).", { photosSkipped: report.photosSkipped }) : "";
  // UXF2-B12-B (B2-20): the singular for one, and the place the Owner knows («Πολυμέσα»), not a folder name.
  if (report.photosCopied === 1) return ui("Αντιγράφηκε 1 φωτογραφία στα «Πολυμέσα» του ιστότοπου· τοποθετήστε τη στις ενότητες.{skipped}", { skipped });
  return ui("Αντιγράφηκαν {photosCopied} φωτογραφίες στα «Πολυμέσα» του ιστότοπου· τοποθετήστε τις στις ενότητες.{skipped}", { photosCopied: report.photosCopied, skipped });
}

// ---------------------------------------------------------------------------------------------------------
// The handover facts a preset leaves in site.json

/**
 * `site.json`'s `handoff` block: what the preset said about the handover (his account, his domain) and which parts
 * still hold the example's placeholders. Ids only — never a key. An older block's `ownerEmails` (the retired `/admin`
 * addresses, plan 62) is ignored.
 */
export interface SiteHandoff {
  readonly accountId: string | null;
  readonly domain: string | null;
  readonly unfilled: readonly string[];
  readonly fromPreset: boolean;
  /**
   * Older sites only (plan 62 Phase 3 wrote the client file's «Λογαριασμοί» here): they are read once, to move them
   * into the client's «Πελάτες» record (`handoff-accounts.ts`), and no longer written. The record is the one place.
   */
  readonly accounts?: ClientAccounts;
}

export const NO_HANDOFF: SiteHandoff = { accountId: null, domain: null, unfilled: [], fromPreset: false };

/** The block a new site gets: never the preset's «Λογαριασμοί», which go to the client's record (`site.json` is shipped). */
export function handoffOfPreset(preset: ClientPreset, unfilled: readonly string[]): SiteHandoff {
  return { accountId: preset.accountId, domain: preset.domain, unfilled, fromPreset: true };
}

/** A stored `handoff` block, checked; anything malformed reads as no block (it is a convenience, never the truth). */
export function parseHandoff(raw: unknown): SiteHandoff {
  if (!isRecord(raw)) return NO_HANDOFF;
  const accountId = typeof raw.accountId === "string" && ACCOUNT_ID.test(raw.accountId) ? raw.accountId : null;
  const domain = typeof raw.domain === "string" && raw.domain !== "" && isDomainName(raw.domain) ? raw.domain : null;
  const unfilled = Array.isArray(raw.unfilled) ? raw.unfilled.filter((field): field is string => typeof field === "string") : [];
  const accounts = cleanAccounts(raw.accounts);
  const withAccounts = hasAnyAccount(accounts) ? { accounts } : {};
  return { accountId, domain, unfilled, fromPreset: raw.fromPreset === true, ...withAccounts };
}

/** The text of a picked file, or `null` when the browser cannot read it (moved, locked, no longer there): not a problem of its contents. */
export async function readPickedFileText(file: { text(): Promise<string> }): Promise<string | null> {
  try {
    return await file.text();
  } catch {
    return null;
  }
}
