/**
 * The document model of the quickstart file (RS-QUICKSTART-FILE, plan §4.2): `assembleDocument` turns what a codec
 * read (raw entries, no catalogue knowledge) into a `QuickstartDocument` of canonical values, and says in one list of
 * problems what is wrong and where. Canonical values (plan D4): trimmed text with `\n` line ends, a choice's value,
 * `true`/`false`, numbers with a dot, ISO dates, `09:00-14:00, 17:00-20:00` or `closed`, one item per line of a list.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { isPlaceholderMobile } from "@/lib/messengers";
import { SERVICE_SLUG_PATTERN } from "@/lib/service-pages";
import { translate, uiLanguage, type UiLanguage, type UiValues } from "@/lib/ui-text";
import { EN } from "@/lib/ui-text/en/quickstart-formats";
import { isDomainName, isEmailAddress, isGemiNumber, isGreekPostalCode, isHttpUrl, isPhoneNumber, vatNumberFault } from "@/lib/value-formats";
import { ACCOUNT_ID } from "./deploy-settings";
import { QUICKSTART_DEFAULT_WHEN_UNKNOWN_KEYS } from "./client-preset";
import { FIELD_FORMER_ENGLISH, fieldOf, fillPattern, itemNumbers, KEY_PATTERN, patternOf } from "./quickstart-catalogue";
import {
  HEADER_KEYS,
  QUICKSTART_KIND,
  QUICKSTART_LIMITS,
  TEMPLATE_VERSION,
  type CatalogueField,
  type CatalogueRepeat,
  type ChoiceOption,
  type DesignChoices,
  type FieldValue,
  type QuickstartCatalogue,
  type QuickstartDocument,
  type QuickstartHeader,
  type QuickstartLocation,
  type QuickstartProblem,
  type QuickstartProblemCode,
  type RawEntry,
  type RawRead,
  type ReadPurpose,
  type SiteLocale,
} from "./quickstart-types";

// ---- words and problems ----

const languageStore = new AsyncLocalStorage<UiLanguage>();

/** Runs `run` with `language` as the language of every problem the codecs and readers inside it make. */
export function withLanguage<T>(language: UiLanguage, run: () => T): T {
  return languageStore.run(language, run);
}

/** The language problems are written in now: the one `withLanguage` set, else the editor's. */
export function currentLanguage(): UiLanguage {
  return languageStore.getStore() ?? uiLanguage();
}

/** The text of a problem in `language`: the Greek sentence is the key of the English dictionary. */
export function say(language: UiLanguage, greek: string, values?: UiValues): string {
  return translate(greek, language, EN, values);
}

const MAX_QUOTED = 80;

/** A value quoted in a problem: at most 80 characters, on one line (plan §4.3: nothing more of a file reaches a message). */
export function quote(value: string): string {
  const oneLine = value.replace(/\s+/g, " ").trim();
  return oneLine.length > MAX_QUOTED ? `${oneLine.slice(0, MAX_QUOTED - 1)}…` : oneLine;
}

/**
 * A location as a sentence («Φύλλο «Υπηρεσίες», γραμμή 4»). With the catalogue `key` of the entry, a place in a file is
 * named by the field's label, not by the file's raw key (UXF-41: «Πεδίο «Όνομα ιατρού»», not «θέση «values.doctor.name»»).
 */
export function describeLocation(location: QuickstartLocation | undefined, language: UiLanguage, key?: string): string {
  if (!location) return "";
  const parts: string[] = [];
  if (location.sheet) parts.push(say(language, "Φύλλο «{sheet}»", { sheet: quote(location.sheet) }));
  if (location.page) parts.push(say(language, "Σελίδα {page}", { page: location.page }));
  if (location.heading) parts.push(say(language, "Ενότητα «{heading}»", { heading: quote(location.heading) }));
  if (location.row) parts.push(say(language, "γραμμή {row}", { row: location.row }));
  if (location.line) parts.push(say(language, "γραμμή {line}", { line: location.line }));
  if (location.column) parts.push(say(language, "στήλη {column}", { column: location.column }));
  const catalogueField = key ? fieldOf(key) : undefined;
  if (location.path && catalogueField) parts.push(say(language, "Πεδίο «{label}»", { label: quote(catalogueField.label[language === "en" ? "en" : "el"]) }));
  else if (location.path) parts.push(say(language, "θέση {path}", { path: quote(location.path) }));
  const sentence = parts.join(", ");
  return sentence ? sentence.charAt(0).toUpperCase() + sentence.slice(1) : "";
}

/** One problem with its location sentence; `message` is already in `language`. */
export function makeProblem(
  language: UiLanguage,
  code: QuickstartProblemCode,
  severity: QuickstartProblem["severity"],
  message: string,
  extra: { key?: string; label?: string; location?: QuickstartLocation } = {},
): QuickstartProblem {
  const where = describeLocation(extra.location, language, extra.key);
  return { code, severity, message, ...extra, ...(where ? { where } : {}) };
}

/** A refusal (the file cannot be used). */
export function refusal(language: UiLanguage, code: QuickstartProblemCode, message: string, extra: Parameters<typeof makeProblem>[4] = {}): QuickstartProblem {
  return makeProblem(language, code, "refusal", message, extra);
}

/** A warning (the file is used, the Owner should know). */
export function warning(language: UiLanguage, code: QuickstartProblemCode, message: string, extra: Parameters<typeof makeProblem>[4] = {}): QuickstartProblem {
  return makeProblem(language, code, "warning", message, extra);
}

/** The raw read of a file that was refused: nothing read, the problems say why. */
export function failedRead(problems: readonly QuickstartProblem[]): RawRead {
  return { entries: [], photos: [], problems: [...problems] };
}

// ---- text and word normalisation ----

const ZERO_WIDTH = /[​‌‍⁠﻿­]/g;

/** Vertical tab and form feed read as a line break; every other control character but tab and newline is dropped. */
const LINE_BREAK_CONTROLS = /[\v\f]/g;
const OTHER_CONTROLS = /(?![\t\n])\p{Cc}/gu;

/** Trimmed text with `\n` line ends, no non-breaking spaces, no zero-width and no control characters (tab and newline stay). */
export function normalizeText(text: string): string {
  return text
    .replace(ZERO_WIDTH, "")
    .replace(/ /g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(LINE_BREAK_CONTROLS, "\n")
    .replace(OTHER_CONTROLS, "")
    .trim();
}

/** Lower case, no accents, final sigma as sigma, spaces collapsed: «Ναι», «ΝΑΙ» and «ναί» compare equal. */
export function foldWord(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ς/g, "σ").replace(/\s+/g, " ").trim(); // ui-text-keep: a match key, never shown
}

const YES_WORDS = new Set(["ναι", "yes", "true", "1", "y", "ν", "x"].map(foldWord)); // ui-text-keep: words a file may hold
const NO_WORDS = new Set(["οχι", "no", "false", "0", "n", "ο"].map(foldWord)); // ui-text-keep: words a file may hold
const CLOSED_WORDS = new Set(["κλειστο", "closed", "close", "-", "–", "—"].map(foldWord)); // ui-text-keep: words a file may hold

/** The choice a text names (its value, either language's word or an alias), or `undefined`. */
export function matchChoice(choices: readonly ChoiceOption[], text: string): ChoiceOption | undefined {
  const wanted = foldWord(text);
  return choices.find((choice) => [choice.value, choice.label.el, choice.label.en, ...(choice.aliases ?? [])].some((word) => foldWord(word) === wanted));
}

const DATE_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_DAY_FIRST = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;

function validDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** An ISO date from `2026-03-15` or `15/3/2026` (also `.` and `-`), or `null`. */
export function parseDate(text: string): string | null {
  const iso = DATE_ISO.exec(text);
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const dayFirst = DATE_DAY_FIRST.exec(text);
  return dayFirst ? validDate(Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1])) : null;
}

const MINUTES_PER_DAY = 24 * 60;
const TIME_RANGE = /^(\d{1,2})(?:[:.](\d{2}))?\s*(?:-|–|—|έως|εως|to|until)\s*(\d{1,2})(?:[:.](\d{2}))?$/i;

function minutesOf(hours: string, minutes: string | undefined): number | null {
  const total = Number(hours) * 60 + Number(minutes ?? "0");
  return Number(minutes ?? "0") < 60 && total <= MINUTES_PER_DAY ? total : null;
}

function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Opening hours of a day: `closed`, or ranges `09:00-14:00, 17:00-20:00` in order and not overlapping; `null` when unreadable. */
export function parseTimeRanges(text: string): string | null {
  if (CLOSED_WORDS.has(foldWord(text))) return "closed";
  const pieces = text.split(/[,;\n]|\s+και\s+|\s+and\s+/i).map((piece) => piece.trim()).filter(Boolean);
  if (pieces.length === 0) return null;
  const ranges: string[] = [];
  let previousClose = -1;
  for (const piece of pieces) {
    const match = TIME_RANGE.exec(piece);
    if (!match) return null;
    const open = minutesOf(match[1], match[2]);
    const close = minutesOf(match[3], match[4]);
    if (open === null || close === null || open >= close || open < previousClose || open >= MINUTES_PER_DAY) return null;
    previousClose = close;
    ranges.push(`${clock(open)}-${clock(close)}`);
  }
  return ranges.join(", ");
}

/** A number with a dot from `4,8` or `4.8` (no thousands separators), or `null`. */
export function parseNumber(text: string): string | null {
  const dotted = text.includes(".") ? text : text.replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(dotted)) return null;
  return String(Number(dotted));
}

/** Whether a text looks like a password, a key or a token (plan §4.3: `secret_like`). */
export function looksLikeSecret(text: string): boolean {
  if (/(password|passwd|pwd|passcode|κωδικ[οό]ς?\s*(πρόσβασης|προσβασης)?)\s*[:=]\s*\S+/i.test(text)) return true; // ui-text-keep: a pattern, never shown
  if (/\b(?:[sr]k_(?:live|test)_[A-Za-z0-9]{8,}|(?:ghp|gho|ghs|xox[bp])[-_][A-Za-z0-9-]{12,}|AKIA[0-9A-Z]{12,})/.test(text)) return true;
  return text.split(/\s+/).some((word) => word.length >= 24 && /[A-Za-z]/.test(word) && /\d/.test(word) && !/[@.]/.test(word) && !/^[A-Za-z0-9]+(-[a-z0-9]+)+$/.test(word));
}

const SECRET_KEY = /(^|\.)(password|passwd|pwd|secret|token|apikey|apiKey|privateKey)([A-Z0-9.]|$)/;

/** Whether a key names a secret (`handover.password`, `brevoApiKey`). */
function secretKey(key: string): boolean {
  return SECRET_KEY.test(key) || /(password|secret|token|apikey)$/i.test(key.split(".").pop() ?? "");
}

// ---- a foreign JSON ----

/** The refusal for a JSON that is a client file or an intake payload (plan D20), or `null` for any other JSON. */
export function foreignJsonProblem(parsed: unknown, language: UiLanguage, location: QuickstartLocation): QuickstartProblem | null {
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  if ("presetVersion" in record) {
    return refusal(language, "client_file_json", say(language, "Αυτό είναι αρχείο πελάτη (JSON)· ανοίξτε το με «Από αρχείο…»."), { location });
  }
  if ("submittedAt" in record && typeof record.seed === "object" && "vertical" in record) {
    return refusal(language, "intake_json", say(language, "Αυτό είναι αίτημα από φόρμα· ανοίξτε το με «Από αρχείο…»."), { location });
  }
  return null;
}

// ---- values ----

type Checked = { value: string; problem?: QuickstartProblem };

const PATTERN_RULES: Readonly<Record<string, RegExp>> = {
  "services.*.slug": SERVICE_SLUG_PATTERN,
  "site.folder": SERVICE_SLUG_PATTERN,
  "booking.calcomUser": /^[a-z0-9-]+$/,
  "booking.calcomEvent": /^[a-z0-9-]+$/,
};

/** A single-line text from a multi-line one. */
const oneLine = (text: string): string => text.replace(/\s*\n\s*/g, " ");

/** The text as its canonical value, or the text itself with the problem that stops it (`value` is never empty there). */
function canonical(entry: CatalogueField, text: string, language: UiLanguage, key: string, location: QuickstartLocation): Checked {
  const label = entry.label[language];
  const fail = (code: QuickstartProblemCode, message: string, severity: QuickstartProblem["severity"] = "refusal"): Checked => ({
    value: text,
    problem: makeProblem(language, code, severity, message, { key, label, location }),
  });
  const invalid = (): Checked => fail("invalid_value", say(language, "Η τιμή δεν είναι σωστή για «{label}»: {value}.", { label, value: quote(text) }));
  switch (entry.type) {
    case "text": return { value: oneLine(text) };
    case "longtext": return { value: text };
    case "email": return isEmailAddress(text) ? { value: text } : invalid();
    case "phone": {
      if (!isPhoneNumber(text)) return invalid();
      return entry.key === "contact.mobile" && isPlaceholderMobile(text) ? invalid() : { value: text };
    }
    case "url": return isHttpUrl(text) ? { value: text } : invalid();
    case "choice": {
      const choice = matchChoice(entry.choices ?? [], text);
      if (choice) return { value: choice.value };
      // The photo frame and the section looks keep their default when a value is unknown (the other design choices are picked at random).
      if (QUICKSTART_DEFAULT_WHEN_UNKNOWN_KEYS.has(key.replace(/^design\./, ""))) {
        return fail("invalid_choice", say(language, "Η επιλογή «{value}» δεν υπάρχει· θα μείνει η προεπιλογή.", { value: quote(text) }));
      }
      return fail("invalid_choice", say(language, "Η τιμή δεν είναι μία από τις επιλογές: {value}.", { value: quote(text) }));
    }
    case "yesno": {
      const word = foldWord(text);
      if (YES_WORDS.has(word)) return { value: "true" };
      return NO_WORDS.has(word) ? { value: "false" } : invalid();
    }
    case "number":
    case "integer": {
      const number = parseNumber(text);
      if (number === null || (entry.type === "integer" && !/^\d+$/.test(number))) return invalid();
      const numeric = Number(number);
      const outside = (entry.min !== undefined && numeric < entry.min) || (entry.max !== undefined && numeric > entry.max);
      return outside ? invalid() : { value: number };
    }
    case "date": {
      const date = parseDate(text);
      return date === null ? invalid() : { value: date };
    }
    case "time-ranges": {
      const ranges = parseTimeRanges(text);
      return ranges === null ? invalid() : { value: ranges };
    }
    case "photo": return { value: (text.split(/[\\/]/).pop() ?? text).trim() };
    case "list": return { value: text.split("\n").map((line) => line.trim()).filter(Boolean).join("\n") };
  }
}

/** The extra checks a key has beyond its type (patterns, Greek numbers). */
function extraProblem(entry: CatalogueField, value: string, language: UiLanguage, key: string, location: QuickstartLocation): QuickstartProblem | null {
  const label = entry.label[language];
  const pattern = PATTERN_RULES[entry.key];
  if (pattern && !pattern.test(value)) {
    return refusal(language, "invalid_value", say(language, "Η τιμή δεν είναι σωστή για «{label}»: {value}.", { label, value: quote(value) }), { key, label, location });
  }
  if (entry.key === "contact.zip" && !isGreekPostalCode(value)) {
    return warning(language, "invalid_value", say(language, "Ο ταχυδρομικός κώδικας δεν μοιάζει με ελληνικό: {value}.", { value: quote(value) }), { key, label, location });
  }
  if (entry.key === "legal.vatNumber") {
    const fault = vatNumberFault(value);
    if (fault === "format") return refusal(language, "invalid_value", say(language, "Το ΑΦΜ έχει 9 ψηφία: {value}.", { value: quote(value) }), { key, label, location });
    if (fault) return warning(language, "invalid_value", say(language, "Το τελευταίο ψηφίο του ΑΦΜ δεν ταιριάζει.", {}), { key, label, location });
  }
  if (entry.key === "legal.gemi" && !isGemiNumber(value)) {
    return warning(language, "invalid_value", say(language, "Ο αριθμός ΓΕΜΗ έχει 9 έως 12 ψηφία: {value}.", { value: quote(value) }), { key, label, location });
  }
  const invalidValue = () => refusal(language, "invalid_value", say(language, "Η τιμή δεν είναι σωστή για «{label}»: {value}.", { label, value: quote(value) }), { key, label, location });
  if (entry.key === "handover.domain" && !isDomainName(value)) return invalidValue();
  if (entry.key === "handover.cloudflareAccountId" && !ACCOUNT_ID.test(value.toLowerCase())) return invalidValue();
  if (entry.key.startsWith("handover.accounts.") && looksLikeSecret(value)) {
    return refusal(language, "secret_like", say(language, "Η τιμή μοιάζει με κωδικό πρόσβασης ή κλειδί και δεν γίνεται δεκτή στο «{label}».", { label }), { key, label, location });
  }
  return null;
}

// ---- rows without a key ----

/** A field's labels in both languages and its earlier English ones. */
const labelsOf = (entry: CatalogueField): string[] => [entry.label.el, entry.label.en, ...(FIELD_FORMER_ENGLISH[entry.key] ?? [])];

/** The plain (not repeated) fields by their label in either language, folded; a label two fields share maps to `null`. */
function labelIndex(catalogue: QuickstartCatalogue): Map<string, string | null> {
  const index = new Map<string, string | null>();
  for (const entry of catalogue.fields.values()) {
    if (entry.key.includes("*")) continue;
    for (const label of labelsOf(entry)) {
      const folded = foldWord(label);
      index.set(folded, index.has(folded) && index.get(folded) !== entry.key ? null : entry.key);
    }
  }
  return index;
}

const wordsOf = (pair: { el: string; en: string }): string[] => [foldWord(pair.el), foldWord(pair.en)];

/** `«Υπηρεσία 2»` as its word and number, the word folded; `undefined` when the text does not end in a number. */
function wordAndNumber(text: string): { word: string; number: number } | undefined {
  const found = /^(.+?)\s*(\d{1,3})$/.exec(text.trim());
  return found ? { word: foldWord(found[1]), number: Number(found[2]) } : undefined;
}

/**
 * The item an item heading names («Υπηρεσία 2 · Ερώτηση 1»): its repeat and the item numbers on the way. Every part is the
 * item word of a repeat in either language and a number; a nested repeat follows its parent. `undefined` when a part
 * names no repeat or more than one.
 */
function itemOfHeading(heading: string, catalogue: QuickstartCatalogue): { repeat: CatalogueRepeat; numbers: number[] } | undefined {
  const repeats = catalogue.groups.flatMap((group) => group.repeats);
  let repeat: CatalogueRepeat | undefined;
  const numbers: number[] = [];
  for (const part of heading.split("·")) {
    const parsed = wordAndNumber(part);
    if (!parsed) return undefined;
    const parent = repeat;
    const candidates = repeats.filter((candidate) => {
      const fitsPlace = parent
        ? candidate.key.startsWith(`${parent.key}.*.`) && candidate.key.split("*").length === parent.key.split("*").length + 1
        : !candidate.key.includes("*");
      return fitsPlace && wordsOf(candidate.itemLabel).includes(parsed.word);
    });
    if (candidates.length !== 1) return undefined;
    repeat = candidates[0];
    numbers.push(parsed.number);
  }
  return repeat ? { repeat, numbers } : undefined;
}

/**
 * The key of a repeated field read by its place in a file that lost its keys (Google Docs): the item heading and the
 * field's label («Υπηρεσία 2 · Ερώτηση 1» + «Απάντηση»), or for a repeat of one field the repeat's heading («Ειδικεύσεις»)
 * and the item's label («Ειδίκευση 3»). `undefined` when nothing, or more than one thing, fits.
 */
function repeatedKeyByPlace(heading: string, label: string, catalogue: QuickstartCatalogue): string | undefined {
  const folded = foldWord(label);
  const item = itemOfHeading(heading, catalogue);
  if (item) {
    const fits = item.repeat.fields.filter((pattern) => {
      const entry = catalogue.fields.get(pattern);
      return (entry ? labelsOf(entry) : []).map(foldWord).includes(folded);
    });
    return fits.length === 1 ? fillPattern(fits[0], item.numbers) : undefined;
  }
  const numbered = wordAndNumber(label);
  if (!numbered) return undefined;
  const repeats = catalogue.groups.flatMap((group) => group.repeats).filter((candidate) => !candidate.key.includes("*") && candidate.fields.length === 1 && wordsOf(candidate.label).includes(foldWord(heading)) && wordsOf(candidate.itemLabel).includes(numbered.word));
  return repeats.length === 1 ? fillPattern(repeats[0].fields[0], [numbered.number]) : undefined;
}

/**
 * An office row with no usable key comes with its label (`key: ""`; the codec already warned `label_match`): the key is
 * the one field that has this label in either language. A repeated field is found by the item heading it sat under
 * (`location.heading`) and its label. An unknown or shared label drops the row with a warning.
 */
function resolveLabels(entries: readonly RawEntry[], catalogue: QuickstartCatalogue, language: UiLanguage, problems: QuickstartProblem[]): RawEntry[] {
  if (!entries.some((entry) => entry.key === "")) return [...entries];
  const index = labelIndex(catalogue);
  const warned = new Set<string>();
  const unmatched = new Counter(MAX_LISTED_WARNINGS);
  const resolved: RawEntry[] = [];
  for (const entry of entries) {
    if (entry.key !== "") {
      resolved.push(entry);
      continue;
    }
    const heading = entry.location.heading;
    const key = (heading ? repeatedKeyByPlace(heading, entry.label ?? "", catalogue) : undefined) ?? index.get(foldWord(entry.label ?? ""));
    if (key) {
      resolved.push({ ...entry, key });
      continue;
    }
    const mark = `${entry.label}@${entry.location.row ?? ""}`;
    if (warned.has(mark) || normalizeText(entry.text) === "") continue;
    warned.add(mark);
    const message = key === null
      ? say(language, "Η ετικέτα «{label}» ταιριάζει σε περισσότερα από ένα πεδία· η γραμμή αγνοήθηκε.", { label: quote(entry.label ?? "") })
      : say(language, "Η ετικέτα «{label}» δεν αντιστοιχεί σε κανένα πεδίο· η γραμμή αγνοήθηκε.", { label: quote(entry.label ?? "") });
    if (unmatched.take()) problems.push(warning(language, "label_match", message, { location: entry.location }));
  }
  if (unmatched.extra > 0) problems.push(warning(language, "label_match", say(language, "Άλλες {count} γραμμές χωρίς αντιστοίχιση αγνοήθηκαν.", { count: unmatched.extra })));
  return resolved;
}

// ---- the assembly ----

/** The keys whose template example is a placeholder (a name, a phone): left unchanged it is not a real value. Other examples are plausible real values (a city, a postcode). */
const EXAMPLE_KEYS: ReadonlySet<string> = new Set(["doctor.name", "doctor.title", "practice.name", "contact.phone", "contact.mobile", "contact.email", "contact.street"]);

/** How many warnings of one kind are listed one by one; a hostile file with thousands gets a summary line for the rest. */
const MAX_LISTED_WARNINGS = 20;

/** Counts what a file repeats: the first `limit` are to be listed, `extra` is how many came after them. */
class Counter {
  private count = 0;
  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
  }

  /** Counts one more; `true` while it is still to be listed. */
  take(): boolean {
    this.count += 1;
    return this.count <= this.limit;
  }

  get extra(): number {
    return Math.max(0, this.count - this.limit);
  }
}

/** The most items each star of a pattern may count, outermost first (`services.*.faq.*.question` → services' 60, the questions' 20). */
function itemLimits(pattern: string, catalogue: QuickstartCatalogue): number[] {
  const repeats = catalogue.groups.flatMap((group) => group.repeats);
  const own = repeats.find((repeat) => repeat.fields.includes(pattern));
  if (!own) return [];
  const parts = own.key.split(".");
  const limits = parts.flatMap((part, index) => (part === "*" ? [repeats.find((repeat) => repeat.key === parts.slice(0, index).join("."))?.max ?? Number.POSITIVE_INFINITY] : []));
  return [...limits, own.max];
}

/** Whether a key counts an item beyond what its repeat allows (`services.61.name`). */
function itemBeyondLimit(key: string, catalogue: QuickstartCatalogue): boolean {
  const pattern = patternOf(key);
  if (!pattern) return false;
  const limits = itemLimits(pattern, catalogue);
  return itemNumbers(key).some((number, index) => number > (limits[index] ?? Number.POSITIVE_INFINITY));
}

type Slot = { el?: { text: string; location: QuickstartLocation }; en?: { text: string; location: QuickstartLocation } };

function parseLocales(text: string): SiteLocale[] {
  const found = text.split(/[\s,;+]+/).map((word) => word.toLowerCase()).filter((word): word is SiteLocale => word === "el" || word === "en");
  return found.length > 0 ? [...new Set(found)] : ["el"];
}

/** Sorts the raw entries into value slots and header text; duplicates, secret-like and unknown keys become problems. */
function collectSlots(raw: RawRead, catalogue: QuickstartCatalogue, language: UiLanguage, problems: QuickstartProblem[]): { slots: Map<string, Slot>; headerText: Map<string, RawEntry> } {
  const slots = new Map<string, Slot>();
  const headerText = new Map<string, RawEntry>();
  const seen = new Map<string, QuickstartLocation>();
  const unknownKeys = new Counter(MAX_LISTED_WARNINGS);
  const reportedUnknown = new Set<string>();

  for (const entry of resolveLabels(raw.entries, catalogue, language, problems)) {
    // A single-value field read without a language is Greek: the same place as an `el` entry.
    const duplicateId = `${entry.key}@${entry.locale ?? "el"}`;
    const first = seen.get(duplicateId);
    if (first) {
      problems.push(refusal(language, "duplicate_key", say(language, "«{key}» υπάρχει δύο φορές: {first} και {second}.", {
        key: quote(entry.key), first: describeLocation(first, language, entry.key), second: describeLocation(entry.location, language, entry.key),
      }), { key: entry.key, location: entry.location }));
      continue;
    }
    seen.set(duplicateId, entry.location);
    if ((HEADER_KEYS as readonly string[]).includes(entry.key)) {
      // A header is one value: a second (English) column of a header row stays empty.
      if (entry.locale !== "en") headerText.set(entry.key, entry);
      continue;
    }
    if (secretKey(entry.key) && normalizeText(entry.text) !== "") {
      problems.push(refusal(language, "secret_like", say(language, "Το «{key}» μοιάζει με κωδικό ή κλειδί και δεν γίνεται δεκτό.", { key: quote(entry.key) }), { key: entry.key, location: entry.location }));
      continue;
    }
    // A key the catalogue does not know, and an item number beyond what its repeat allows, are dropped alike.
    if (!KEY_PATTERN.test(entry.key) || !fieldOf(entry.key) || itemBeyondLimit(entry.key, catalogue)) {
      // Once per key (a two-language file reads it twice). The column given is the value's, not the key's: left out.
      if (!reportedUnknown.has(entry.key) && unknownKeys.take()) {
        const place: QuickstartLocation = { ...entry.location };
        delete place.column;
        problems.push(warning(language, "unknown_key", say(language, "Άγνωστο πεδίο «{key}»: αγνοήθηκε.", { key: quote(entry.key) }), { key: entry.key, location: place }));
      }
      reportedUnknown.add(entry.key);
      continue;
    }
    const slot = slots.get(entry.key) ?? {};
    const side = entry.locale === "en" ? "en" : "el";
    slot[side] = { text: entry.text, location: entry.location };
    slots.set(entry.key, slot);
  }

  if (unknownKeys.extra > 0) {
    problems.push(warning(language, "unknown_key", say(language, "Άλλα {count} άγνωστα πεδία αγνοήθηκαν.", { count: unknownKeys.extra })));
  }
  return { slots, headerText };
}

/** One key's value: every language checked, the skipped-side rule applied; `null` when the key stays out. */
function checkSlot(key: string, slot: Slot, purpose: ReadPurpose, language: UiLanguage, problems: QuickstartProblem[]): FieldValue | null {
  const pattern = patternOf(key);
  const entry = pattern ? fieldOf(key) : undefined;
  if (!entry) return null;
    const label = entry.label[language];
    // A problem on an optional field is a warning and the key stays out (a conversion keeps the value as written).
    // A repeat item's part (a service's name) counts as optional too: the item itself is optional, and a part left out
    // makes the item checks drop the whole item with a warning.
    const optional = entry.required !== true || entry.key.includes("*");
    // The languages whose value was skipped: a problem in one language costs only that language (a new site), or the
    // whole key (an update, where a blank language would read as emptied, and a field with one language).
    const skippedSides = new Set<SiteLocale>();
    const report = (problem: QuickstartProblem, locale: SiteLocale) => {
      if (problem.severity === "refusal" && optional && problem.code !== "secret_like") {
        problems.push({ ...problem, severity: "warning" });
        if (purpose !== "convert") skippedSides.add(locale);
        return;
      }
      problems.push(problem);
    };
    const checkedLocales = (["el", "en"] as const).map((locale): [SiteLocale, Checked] => {
      const side = slot[locale];
      if (!side) return [locale, { value: "" }];
      const location = side.location;
      const text = normalizeText(side.text);
      if (locale === "en" && !entry.translatable) {
        if (text !== "") problems.push(warning(language, "invalid_value", say(language, "«{label}» δεν έχει αγγλική τιμή· αγνοήθηκε.", { label }), { key, label, location }));
        return [locale, { value: "" }];
      }
      if (text === "") return [locale, { value: "" }];
      if (text.length > QUICKSTART_LIMITS.maxValueLength) {
        problems.push(refusal(language, "too_long", say(language, "Το κείμενο «{label}» είναι πολύ μεγάλο.", { label }), { key, label, location }));
        return [locale, { value: text.slice(0, QUICKSTART_LIMITS.maxValueLength) }];
      }
      // Only a new site's file starts from the template's examples: an update's file is the site's own export, where a
      // value equal to an example is the site's real value (dropping it would empty the field).
      if (purpose === "create" && entry.example && EXAMPLE_KEYS.has(entry.key) && normalizeText(entry.example[locale]) === text) {
        problems.push(warning(language, "example_left", say(language, "Το «{label}» έχει ακόμα το παράδειγμα του προτύπου: αγνοήθηκε.", { label }), { key, label, location }));
        return [locale, { value: "" }];
      }
      const checked = canonical(entry, text, language, key, location);
      if (checked.problem) report(checked.problem, locale);
      else {
        const extra = extraProblem(entry, checked.value, language, key, location);
        if (extra) report(extra, locale);
        if (entry.maxLength !== undefined && checked.value.length > entry.maxLength) {
          report(refusal(language, "too_long", say(language, "Το κείμενο «{label}» έχει πάνω από {maximum} χαρακτήρες.", { label, maximum: entry.maxLength }), { key, label, location }), locale);
        }
      }
      return [locale, checked];
    });
  if (skippedSides.size > 0 && (!entry.translatable || purpose === "update" || skippedSides.size === 2)) return null;
    const sideValue = (index: 0 | 1): string => (skippedSides.has(checkedLocales[index][0]) ? "" : checkedLocales[index][1].value);
    const [elValue, enValue] = [sideValue(0), sideValue(1)];
    // Nothing left once the bad side is out: the key stays out (an item missing its name is then dropped whole).
    if (skippedSides.size > 0 && elValue === "" && enValue === "") return null;
  return entry.translatable ? { el: elValue, en: enValue } : elValue;
}

/**
 * The document a codec's raw read stands for, and every problem on the way. A key the catalogue does not know is a
 * warning, never a refusal. Values that fail their check stay as written (so a conversion can still carry them); the
 * refusal says what and where.
 */
export function assembleDocument(
  raw: RawRead,
  catalogue: QuickstartCatalogue,
  purpose: ReadPurpose,
  language: UiLanguage = currentLanguage(),
  options: { deferItemChecks?: boolean } = {},
): { document: QuickstartDocument; problems: QuickstartProblem[] } {
  const problems: QuickstartProblem[] = [...raw.problems];
  const { slots, headerText } = collectSlots(raw, catalogue, language, problems);

  const header = readHeader(headerText, slots.size > 0, language, problems);
  const values = new Map<string, FieldValue>();
  const photoNames = new Set<string>();

  for (const [key, slot] of slots) {
    const value = checkSlot(key, slot, purpose, language, problems);
    if (value === null) continue;
    values.set(key, value);
    const photoName = typeof value === "string" ? value : value.el;
    if (fieldOf(key)?.type === "photo" && photoName !== "") photoNames.add(photoName);
  }

  // A file the codec could not read has no details to check: its own refusal says why.
  const unreadable = raw.entries.length === 0 && raw.problems.some((problem) => problem.severity === "refusal");
  if (!unreadable) {
    for (const problem of crossChecks(values, purpose, language, raw.entries)) problems.push(problem);
    // The reader asks for these itself once the photos are in (a picture embedded in an empty photo field counts).
    if (!options.deferItemChecks) for (const problem of itemRequirementProblems(values, catalogue, purpose, language, raw.entries)) problems.push(problem);
  }
  if (photoNames.size > QUICKSTART_LIMITS.maxPhotos) {
    problems.push(refusal(language, "too_many_photos", say(language, "Πάνω από {maximum} φωτογραφίες στο αρχείο.", { maximum: QUICKSTART_LIMITS.maxPhotos })));
  }
  header.design = designOf(values);
  return { document: { header, values }, problems };
}

function readHeader(headerText: Map<string, RawEntry>, hasFields: boolean, language: UiLanguage, problems: QuickstartProblem[]): QuickstartHeader {
  const kind = headerText.get("_kind");
  if (kind && normalizeText(kind.text) !== QUICKSTART_KIND) {
    problems.push(refusal(language, "wrong_kind", say(language, "Το αρχείο δεν είναι αρχείο γρήγορης έναρξης της Restoria."), { key: "_kind", location: kind.location }));
  } else if (!kind && hasFields) {
    problems.push(warning(language, "no_header", say(language, "Το αρχείο δεν έχει επικεφαλίδα του προτύπου· διαβάστηκε όπως είναι.")));
  }
  const versionEntry = headerText.get("_templateVersion");
  let templateVersion = TEMPLATE_VERSION;
  if (versionEntry) {
    const parsed = Number(normalizeText(versionEntry.text));
    if (Number.isInteger(parsed) && parsed > TEMPLATE_VERSION) {
      problems.push(refusal(language, "newer_template", say(language, "Το αρχείο είναι από νεότερη έκδοση του προτύπου. Ενημερώστε τη Restoria."), { key: "_templateVersion", location: versionEntry.location }));
    }
    if (Number.isInteger(parsed) && parsed > 0) templateVersion = parsed;
  }
  const localesEntry = headerText.get("_locales");
  const labelsEntry = headerText.get("_labels");
  const labelsText = labelsEntry ? foldWord(labelsEntry.text) : "";
  return {
    kind: QUICKSTART_KIND,
    templateVersion,
    locales: localesEntry ? parseLocales(localesEntry.text) : ["el", "en"],
    labels: labelsText === "en" ? "en" : labelsText === "el" ? "el" : language,
    design: {},
  };
}

/** The design choices the document's `design.*` values hold. */
export function designOf(values: ReadonlyMap<string, FieldValue>): DesignChoices {
  const design: Record<string, string | number> = {};
  for (const name of ["style", "palette", "fonts", "home", "about", "services", "contact", "phoneMenu", "corners", "buttons", "menuBar", "motion", "photoFrame", "sectionBackground", "sectionFocus", "enterExtra"] as const) {
    const value = values.get(`design.${name}`);
    if (typeof value === "string" && value !== "") design[name] = value;
  }
  const seed = values.get("design.seed");
  if (typeof seed === "string" && seed !== "") design.seed = Number(seed);
  return design as DesignChoices;
}

const textOfValue = (value: FieldValue | undefined, locale: SiteLocale = "el"): string => (value === undefined ? "" : typeof value === "string" ? value : value[locale]);

/** Where a key was read from (the first entry that names it). */
function locationIn(rawEntries: readonly RawEntry[], key: string): QuickstartLocation | undefined {
  return rawEntries.find((entry) => entry.key === key)?.location;
}

/** The rules that look at several fields: required details, and coordinates in pairs (a lone one is warned and left out). */
function crossChecks(values: Map<string, FieldValue>, purpose: ReadPurpose, language: UiLanguage, rawEntries: readonly RawEntry[]): QuickstartProblem[] {
  const problems: QuickstartProblem[] = [];
  const locationOf = (key: string) => locationIn(rawEntries, key);
  const require = (key: string, message: string) => {
    const entry = fieldOf(key);
    problems.push(refusal(language, "required_missing", message, { key, label: entry?.label[language], location: locationOf(key) }));
  };
  if (purpose === "update") {
    // An update keeps what the site has for a key the file leaves out, but a name or specialty written as nothing would erase it.
    for (const key of ["doctor.name", "doctor.specialty"]) {
      if (values.has(key) && textOfValue(values.get(key)) === "") {
        problems.push(refusal(language, "required_missing", say(language, "Το «{label}» δεν μπορεί να μείνει κενό σε ενημέρωση.", { label: fieldOf(key)?.label[language] ?? key }), { key, label: fieldOf(key)?.label[language], location: locationOf(key) }));
      }
    }
  }
  // A conversion lists what would stop an import (it does not stop itself); an update keeps what the site has.
  if (purpose !== "update") {
    const name = fieldOf("doctor.name");
    if (textOfValue(values.get("doctor.name")) === "") require("doctor.name", say(language, "Λείπει υποχρεωτικό στοιχείο: {label}.", { label: name?.label[language] ?? "" }));
    const specialty = textOfValue(values.get("doctor.specialty"));
    if (specialty === "") require("doctor.specialty", say(language, "Λείπει υποχρεωτικό στοιχείο: {label}.", { label: fieldOf("doctor.specialty")?.label[language] ?? "" }));
    if (specialty === "other" && textOfValue(values.get("doctor.specialtyOther")) === "") {
      require("doctor.specialtyOther", say(language, "Λείπει υποχρεωτικό στοιχείο: {label}.", { label: fieldOf("doctor.specialtyOther")?.label[language] ?? "" }));
    }
  }
  const lat = textOfValue(values.get("contact.lat"));
  const lng = textOfValue(values.get("contact.lng"));
  if ((lat === "") !== (lng === "")) {
    // The problem is put on the coordinate that was given: it has a place in the file, the missing one has none.
    const key = lat === "" ? "contact.lng" : "contact.lat";
    problems.push(warning(language, "invalid_value", say(language, "Δώστε και τα δύο, γεωγραφικό πλάτος και μήκος, ή κανένα."), { key, label: fieldOf(key)?.label[language], location: locationOf(key) }));
    // The pair is not used (a conversion keeps it as written): half a pair would move the map pin to nowhere.
    if (purpose !== "convert") {
      values.delete("contact.lat");
      values.delete("contact.lng");
    }
  }
  return problems;
}

/**
 * An item that names some of its details must name its required one too (a service its name, a photo its file). The
 * item is warned and, outside a conversion, dropped whole (its keys leave `values`). Run it once the photos are merged.
 */
export function itemRequirementProblems(
  values: Map<string, FieldValue>,
  catalogue: QuickstartCatalogue,
  purpose: ReadPurpose,
  language: UiLanguage,
  rawEntries: readonly RawEntry[],
): QuickstartProblem[] {
  const locationOf = (key: string) => locationIn(rawEntries, key);
  const problems: QuickstartProblem[] = [];
  const dropped = new Set<string>();
  for (const entry of catalogue.fields.values()) {
    if (entry.required !== true || !entry.key.includes("*")) continue;
    const parts = entry.key.split(".");
    const itemSegments = parts.length - 1;
    const itemPattern = parts.slice(0, itemSegments).join(".");
    const usedItems = new Set<string>();
    for (const [key, value] of values) {
      if (textOfValue(value) === "" && textOfValue(value, "en") === "") continue;
      const keyParts = key.split(".");
      const generic = keyParts.map((part) => (/^[1-9][0-9]{0,2}$/.test(part) ? "*" : part)).join(".");
      if (generic.startsWith(`${itemPattern}.`)) usedItems.add(keyParts.slice(0, itemSegments).join("."));
    }
    for (const item of usedItems) {
      const key = `${item}.${parts[parts.length - 1]}`;
      if (textOfValue(values.get(key)) !== "") continue;
      const message = purpose === "convert"
        ? say(language, "Λείπει υποχρεωτικό στοιχείο: {label}.", { label: entry.label[language] })
        : say(language, "Λείπει υποχρεωτικό στοιχείο: {label}· το στοιχείο αγνοήθηκε.", { label: entry.label[language] });
      problems.push(warning(language, "required_missing", message, {
        key, label: entry.label[language], location: locationOf(key) ?? locationOf(`${[...values.keys()].find((candidate) => candidate.startsWith(`${item}.`)) ?? item}`),
      }));
      dropped.add(item);
    }
  }
  // Whole items go (a nested item's keys start with its parent's number path, so a dropped parent takes them too).
  if (purpose !== "convert") {
    for (const key of [...values.keys()]) {
      if ([...dropped].some((item) => key.startsWith(`${item}.`))) values.delete(key);
    }
  }
  return problems;
}
