/**
 * Reading an upload (RS-QUICKSTART-FILE, plan §2, §4.2, §4.4): the data file (or a zip holding it), an optional zip of
 * photos and picked photo files become one `QuickstartBundle` and the list of problems. Size caps are checked on the
 * base64 text before anything is decoded; the format comes from the extension and the first bytes; a codec reads the
 * raw entries and `assembleDocument` makes the document. Photos merge in the order embedded → zip → picked files, the
 * first one with a name winning.
 */
import type { UiLanguage } from "@/lib/ui-text";
import { clientPhotoName } from "./client-preset";
import { fieldOf, QUICKSTART_CATALOGUE } from "./quickstart-catalogue";
import { codecFor, detectFormat, extensionOf } from "./quickstart-formats";
import { checkPhoto } from "./quickstart-images";
import { assembleDocument, currentLanguage, itemRequirementProblems, quote, refusal, say, warning, withLanguage } from "./quickstart-model";
import { sizeWords } from "./quickstart-text-decode";
import { openZip } from "./quickstart-zip";
import {
  FORMAT_EXTENSIONS,
  QUICKSTART_FORMATS,
  QUICKSTART_KIND,
  QUICKSTART_LIMITS,
  QuickstartRefusal,
  TEMPLATE_VERSION,
  type QuickstartBundle,
  type QuickstartDocument,
  type QuickstartFormat,
  type QuickstartPhoto,
  type QuickstartProblem,
  type QuickstartProblemCode,
  type QuickstartUpload,
  type RawPhoto,
  type ReadOutcome,
  type ReadPurpose,
  type SafeZip,
  type UploadedFile,
} from "./quickstart-types";

/** A conversion shows what would stop an import but only stops itself for the rest (the file cannot be read at all). */
const CONTENT_CODES: ReadonlySet<QuickstartProblemCode> = new Set([
  "required_missing", "invalid_choice", "invalid_value", "too_long", "secret_like", "duplicate_key", "too_many_photos", "design_conflict",
]);

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"] as const;
const MAX_FILE_NAME = 200;
const FIRST_PRINTABLE = 32;
const BASE64_BODY = /^[A-Za-z0-9+/]*={0,2}$/;

/** A file's name without any folder, or `null` when it is empty, too long or holds a control character. */
function plainName(name: string): string | null {
  const base = (name.split(/[\\/]/).pop() ?? "").trim();
  const hasControl = [...base].some((character) => character.charCodeAt(0) < FIRST_PRINTABLE);
  return base === "" || base.length > MAX_FILE_NAME || hasControl ? null : base;
}

type Decoded = { bytes: Uint8Array } | { problem: QuickstartProblem };

/** The bytes of an uploaded file; the size is checked on the base64 text first (the decoded size is a fraction below it). */
function decodeUpload(file: UploadedFile, maxBytes: number, language: UiLanguage): Decoded {
  const text = file.data.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  const padding = text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0;
  const size = Math.floor((text.length * 3) / 4) - padding;
  if (size > maxBytes) {
    return { problem: refusal(language, "too_large", say(language, "Το αρχείο είναι μεγαλύτερο από {size}.", { size: sizeWords(maxBytes) })) };
  }
  if (!BASE64_BODY.test(text) || text.length % 4 === 1) {
    return { problem: refusal(language, "bad_syntax", say(language, "Το αρχείο δεν στάλθηκε σωστά. Δοκιμάστε ξανά.")) };
  }
  return { bytes: new Uint8Array(Buffer.from(text, "base64")) };
}

type PoolPhoto = { name: string; load: () => Uint8Array };

const lowerName = (name: string): string => name.toLowerCase();

function isImageName(name: string): boolean {
  return (IMAGE_EXTENSIONS as readonly string[]).includes(extensionOf(name));
}

const sameBytes = (first: Uint8Array, second: Uint8Array): boolean => first.length === second.length && Buffer.compare(first, second) === 0;

/** Puts a photo in the pool; the first source of a name wins, and a later one with other bytes is said to be dropped (plan R14). */
function addToPool(pool: Map<string, PoolPhoto>, name: string, load: () => Uint8Array, language: UiLanguage, problems: QuickstartProblem[]): void {
  const existing = pool.get(lowerName(name));
  if (!existing) {
    pool.set(lowerName(name), { name, load });
    return;
  }
  if (!sameBytes(existing.load(), load())) {
    problems.push(warning(language, "photo_unused", say(language, "Η φωτογραφία {name} υπάρχει δύο φορές με διαφορετικό περιεχόμενο· χρησιμοποιήθηκε η πρώτη.", { name: quote(name) })));
  }
}

/** The photos a zip holds: every image file, by its plain name (the folder inside the zip does not matter). */
function zipPhotos(zip: SafeZip, pool: Map<string, PoolPhoto>, language: UiLanguage, problems: QuickstartProblem[]): void {
  for (const entry of zip.entries) {
    if (entry.name.endsWith("/") || entry.name.startsWith("__MACOSX/") || !isImageName(entry.name)) continue;
    const name = plainName(entry.name);
    if (name) addToPool(pool, name, () => zip.read(entry.name), language, problems);
  }
}

// ---- the output budget of the zips the reader opens itself (a picked zip, and a zip inside it, share one total) ----
// An office file inside a picked zip is opened by its codec, with that codec's own `maxInflatedBytes`: one read
// inflates at most twice `maxInflatedBytes` in all, the zip's reads here and the office file's there.

type OutputBudget = { used: number };

/** `zip` whose reads count against `budget`: past `maxInflatedBytes` in all, the next read is refused `too_large`. */
export function budgetedZip(zip: SafeZip, budget: OutputBudget, language: UiLanguage): SafeZip {
  const over = (): QuickstartRefusal => new QuickstartRefusal([refusal(language, "too_large", say(language, "Τα αρχεία μέσα στα zip είναι μαζί μεγαλύτερα από {size}.", { size: sizeWords(QUICKSTART_LIMITS.maxInflatedBytes) }))]);
  return {
    entries: zip.entries,
    has: (name) => zip.has(name),
    read(name) {
      const declared = zip.entries.find((entry) => entry.name === name)?.size ?? 0;
      if (budget.used + declared > QUICKSTART_LIMITS.maxInflatedBytes) throw over();
      const bytes = zip.read(name);
      budget.used += bytes.length;
      if (budget.used > QUICKSTART_LIMITS.maxInflatedBytes) throw over();
      return bytes;
    },
  };
}

// ---- photo names ----

const UNSAFE_NAME_CHARACTERS = /[:*?"<>|\\/\u0000-\u001f]/;
const RESERVED_WINDOWS_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** Whether a photo name can be a file name anywhere (a zip, Windows): no `:*?"<>|`, separators, `..`, reserved names, trailing dot or space. */
export function isSafePhotoName(name: string): boolean {
  if (name === "" || name.length > MAX_FILE_NAME) return false;
  if (UNSAFE_NAME_CHARACTERS.test(name) || name.includes("..")) return false;
  if (name.startsWith(" ") || name.endsWith(" ") || name.endsWith(".")) return false;
  return !RESERVED_WINDOWS_NAME.test(name.split(".")[0].trim());
}

/** A generated ASCII name for an unsafe one (the site's own rules, `clientPhotoName`), not used by `taken`; it is added to `taken`. */
export function generatedPhotoName(name: string, taken: Set<string>): string {
  const candidate = clientPhotoName(name, taken.size, new Set(taken));
  const generated = isSafePhotoName(candidate) ? candidate : clientPhotoName(`foto ${name}`, taken.size, new Set(taken));
  taken.add(generated);
  return generated;
}

/** The data files inside a zip: every file (not a photo) whose extension is a quickstart format; a zip must hold exactly one. */
function dataEntriesOf(zip: SafeZip): string[] {
  const known = (name: string) => QUICKSTART_FORMATS.some((format) => FORMAT_EXTENSIONS[format].includes(extensionOf(name)));
  return zip.entries.map((entry) => entry.name).filter((name) => !name.endsWith("/") && !name.startsWith("__MACOSX/") && !name.startsWith("photos/") && known(name));
}

const refusedBundle = (): QuickstartBundle => ({
  document: { header: { kind: QUICKSTART_KIND, templateVersion: TEMPLATE_VERSION, locales: ["el", "en"], labels: "el", design: {} }, values: new Map() },
  photos: new Map(),
});

function outcome(format: QuickstartFormat, bundle: QuickstartBundle, problems: QuickstartProblem[], purpose: ReadPurpose): ReadOutcome {
  const blocking = (problem: QuickstartProblem) => problem.severity === "refusal" && !(purpose === "convert" && CONTENT_CODES.has(problem.code));
  return { format, bundle, problems, refused: problems.some(blocking) };
}

const asWarning = (problem: QuickstartProblem): QuickstartProblem => ({ ...problem, severity: "warning" });

export type PhotoCheck = (name: string, bytes: Uint8Array) => Promise<QuickstartPhoto>;
/** `purpose`: a conversion keeps the name of a missing or rejected photo in its field. `deadline` is checked between photos. */
type MergeOptions = { purpose?: ReadPurpose; deadline?: number; check?: PhotoCheck };

/** What `takeEmbeddedPhotos` shares with `mergePhotos`: the document, the pool, the problem list, the used names and the helpers. */
type EmbeddedPhotoContext = {
  document: QuickstartDocument;
  pool: Map<string, PoolPhoto>;
  language: UiLanguage;
  problems: QuickstartProblem[];
  used: Set<string>;
  checkTime: () => void;
  finalName: (wanted: string, key: string) => string;
  accept: (name: string, bytes: Uint8Array, key?: string) => Promise<boolean>;
};

/** Puts the pictures embedded in an office file into the fields they belong to (the rest go to the pool), marking their names as used. */
async function takeEmbeddedPhotos(embedded: readonly RawPhoto[], context: EmbeddedPhotoContext): Promise<void> {
  const { document, pool, language, problems, used, checkTime, finalName, accept } = context;
  for (const photo of embedded) {
    checkTime();
    const field = photo.forKey ? fieldOf(photo.forKey) : undefined;
    // The name of an embedded picture is text from the file: it is never a path, only a name to look up or to keep.
    const ownName = plainName(photo.name);
    if (!photo.forKey || field?.type !== "photo") {
      if (ownName) addToPool(pool, ownName, () => photo.bytes, language, problems);
      continue;
    }
    const current = document.values.get(photo.forKey);
    const named = typeof current === "string" ? current : "";
    const wanted = named !== "" ? named : (ownName ?? `${photo.forKey}.jpg`);
    const name = finalName(wanted, photo.forKey);
    const accepted = await accept(name, photo.bytes, photo.forKey);
    if (accepted) document.values.set(photo.forKey, name);
    const sameName = pool.get(lowerName(name));
    if (accepted && sameName && !sameBytes(sameName.load(), photo.bytes)) {
      problems.push(warning(language, "photo_unused", say(language, "Η φωτογραφία {name} υπάρχει δύο φορές με διαφορετικό περιεχόμενο· χρησιμοποιήθηκε η πρώτη.", { name: quote(name) })));
    }
    used.add(lowerName(name));
    used.add(lowerName(wanted));
  }
}

/**
 * Puts the photos the document names into the bundle: embedded ones first, then the pool; says what is missing or
 * unused. Every photo that is used goes through the photo check, wherever it came from (an embedded picture of an
 * office file included), and every name that is not a safe file name is replaced by a generated one (the field too).
 */
export async function mergePhotos(
  document: QuickstartDocument,
  embedded: readonly RawPhoto[],
  pool: Map<string, PoolPhoto>,
  language: UiLanguage,
  problems: QuickstartProblem[],
  options: MergeOptions = {},
): Promise<Map<string, QuickstartPhoto>> {
  const check = options.check ?? checkPhoto;
  const converting = options.purpose === "convert";
  const deadline = options.deadline ?? Number.POSITIVE_INFINITY;
  const photos = new Map<string, QuickstartPhoto>();
  const used = new Set<string>();
  // The names a generated one must not take: those the fields hold already (the unsafe ones are about to be replaced).
  const taken = new Set<string>([...document.values].flatMap(([key, value]) => (fieldOf(key)?.type === "photo" && typeof value === "string" && isSafePhotoName(value) ? [value] : [])));
  const renamedTo = new Map<string, string>();
  const checkTime = () => {
    if (Date.now() > deadline) throw new QuickstartRefusal([refusal(language, "too_slow", say(language, "Το αρχείο άργησε πολύ να διαβαστεί."))]);
  };
  /** `wanted` when it is a safe name, else its generated replacement (said once, whichever field names it). */
  const finalName = (wanted: string, key: string): string => {
    if (isSafePhotoName(wanted)) return wanted;
    const known = renamedTo.get(lowerName(wanted));
    if (known) return known;
    const renamed = generatedPhotoName(wanted, taken);
    renamedTo.set(lowerName(wanted), renamed);
    problems.push(warning(language, "unsafe_name", say(language, "Το όνομα της φωτογραφίας {name} δεν είναι αποδεκτό· μετονομάστηκε σε {renamed}.", { name: quote(wanted), renamed }), { key, label: fieldOf(key)?.label[language] }));
    return renamed;
  };
  const accept = async (name: string, bytes: Uint8Array, key?: string): Promise<boolean> => {
    try {
      photos.set(name, await check(name, bytes));
      return true;
    } catch (error) {
      if (!(error instanceof QuickstartRefusal)) throw error;
      const own = error.problems.map((problem) => asWarning({ ...problem, ...(key ? { key } : {}) }));
      problems.push(...(own.length > 0 ? own : [warning(language, "photo_unreadable", say(language, "Η φωτογραφία {name} δεν διαβάστηκε.", { name: quote(name) }))]));
      return false;
    }
  };
  await takeEmbeddedPhotos(embedded, { document, pool, language, problems, used, checkTime, finalName, accept });
  for (const [key, value] of [...document.values]) {
    checkTime();
    const entry = fieldOf(key);
    if (entry?.type !== "photo" || typeof value !== "string" || value === "" || photos.has(value)) continue;
    const found = pool.get(lowerName(value));
    if (!found) {
      problems.push(warning(language, "photo_missing", say(language, "Η φωτογραφία {name} δεν βρέθηκε· προσθέστε την με «Προσθήκη φωτογραφιών…».", { name: quote(value) }), { key, label: entry.label[language] }));
      if (!converting) document.values.set(key, "");
      continue;
    }
    used.add(lowerName(found.name));
    const name = finalName(value, key);
    if (await accept(name, found.load(), key)) document.values.set(key, name);
    else if (!converting) document.values.set(key, "");
  }
  for (const [lower, photo] of pool) {
    if (!used.has(lower)) problems.push(warning(language, "photo_unused", say(language, "Η φωτογραφία {name} δεν χρησιμοποιείται σε κανένα πεδίο.", { name: quote(photo.name) })));
  }
  return photos;
}

/**
 * Reads an upload into a bundle. Never throws for a bad file: `refused` is true and `problems` says why (a conversion
 * refuses only what it cannot read). The problems are written in `options.uiLanguage`.
 */
export async function readQuickstartUpload(
  upload: QuickstartUpload,
  options: { purpose: ReadPurpose; uiLanguage: UiLanguage },
): Promise<ReadOutcome> {
  return withLanguage(options.uiLanguage, () => readWithLanguage(upload, options.purpose));
}

async function readWithLanguage(upload: QuickstartUpload, purpose: ReadPurpose): Promise<ReadOutcome> {
  const language = currentLanguage();
  const deadline = Date.now() + QUICKSTART_LIMITS.readDeadlineMs;
  const problems: QuickstartProblem[] = [];
  const fail = (more: QuickstartProblem[], format: QuickstartFormat = "txt"): ReadOutcome => outcome(format, refusedBundle(), [...problems, ...more], purpose);

  const fileName = plainName(upload.file.name);
  if (!fileName) return fail([refusal(language, "unsafe_name", say(language, "Το όνομα του αρχείου δεν είναι αποδεκτό."))]);
  const isZip = extensionOf(fileName) === ".zip";
  const decoded = decodeUpload(upload.file, isZip ? QUICKSTART_LIMITS.maxZipBytes : QUICKSTART_LIMITS.maxFileBytes, language);
  if ("problem" in decoded) return fail([decoded.problem]);

  const pool = new Map<string, PoolPhoto>();
  const budget: OutputBudget = { used: 0 };
  let dataName = fileName;
  let dataBytes = decoded.bytes;
  try {
    const containers: SafeZip[] = [];
    if (isZip) {
      const zip = budgetedZip(openZip(decoded.bytes, deadline), budget, language);
      const dataEntries = dataEntriesOf(zip);
      if (dataEntries.length === 0) return fail([refusal(language, "unknown_format", say(language, "Το zip δεν περιέχει αρχείο γρήγορης έναρξης."))]);
      if (dataEntries.length > 1) return fail([refusal(language, "wrong_format", say(language, "Το zip περιέχει περισσότερα από ένα αρχεία γρήγορης έναρξης: {names}.", { names: quote(dataEntries.join(", ")) }))]);
      const entryName = dataEntries[0];
      dataName = plainName(entryName) ?? entryName;
      // The data file inside a zip is held to the cap of an uploaded file, by its declared size first and by what comes out.
      const declared = zip.entries.find((entry) => entry.name === entryName)?.size ?? 0;
      const tooLarge = () => fail([refusal(language, "too_large", say(language, "Το αρχείο γρήγορης έναρξης μέσα στο zip είναι μεγαλύτερο από {size}.", { size: sizeWords(QUICKSTART_LIMITS.maxFileBytes) }))]);
      if (declared > QUICKSTART_LIMITS.maxFileBytes) return tooLarge();
      dataBytes = zip.read(entryName);
      if (dataBytes.length > QUICKSTART_LIMITS.maxFileBytes) return tooLarge();
      containers.push(zip);
    }
    if (upload.zip) {
      const zipFile = decodeUpload(upload.zip, QUICKSTART_LIMITS.maxZipBytes, language);
      if ("problem" in zipFile) return fail([zipFile.problem]);
      containers.push(budgetedZip(openZip(zipFile.bytes, deadline), budget, language));
    }
    for (const zip of containers) zipPhotos(zip, pool, language, problems);

    for (const file of upload.photos ?? []) {
      const name = plainName(file.name);
      if (!name || !isImageName(name)) {
        problems.push(warning(language, "photo_unreadable", say(language, "Η φωτογραφία {name} δεν διαβάστηκε.", { name: quote(file.name) })));
        continue;
      }
      const photo = decodeUpload(file, QUICKSTART_LIMITS.maxPhotoBytes, language);
      if ("problem" in photo) {
        problems.push(warning(language, "photo_too_large", say(language, "Η φωτογραφία {name} είναι μεγαλύτερη από {size}.", { name: quote(name), size: sizeWords(QUICKSTART_LIMITS.maxPhotoBytes) })));
        continue;
      }
      addToPool(pool, name, () => photo.bytes, language, problems);
    }

    const format = detectFormat(dataName, dataBytes, language);
    const codec = codecFor(format);
    if (!codec) return fail([refusal(language, "unknown_format", say(language, "Η μορφή {format} δεν είναι διαθέσιμη ακόμα.", { format }), { location: { format } })], format);

    const raw = await codec.read(dataBytes, { fileName: dataName, deadline });
    if (Date.now() > deadline) return fail([refusal(language, "too_slow", say(language, "Το αρχείο άργησε πολύ να διαβαστεί."))], format);
    // A loop, not a spread: a hostile file may carry more problems than a call can take as arguments.
    const { document, problems: assembled } = assembleDocument(raw, QUICKSTART_CATALOGUE, purpose, language, { deferItemChecks: true });
    for (const problem of assembled) problems.push(problem);
    const photos = await mergePhotos(document, raw.photos, pool, language, problems, { purpose, deadline });
    // After the photos: a picture embedded in an empty photo field counts for its item.
    if (raw.entries.length > 0) for (const problem of itemRequirementProblems(document.values, QUICKSTART_CATALOGUE, purpose, language, raw.entries)) problems.push(problem);
    // An item dropped for its missing part leaves no photo behind that no field names.
    const named = new Set([...document.values].flatMap(([key, value]) => (fieldOf(key)?.type === "photo" && typeof value === "string" ? [value] : [])));
    for (const name of [...photos.keys()]) if (!named.has(name)) photos.delete(name);
    return outcome(format, { document, photos }, problems, purpose);
  } catch (error) {
    if (error instanceof QuickstartRefusal) return fail([...error.problems]);
    throw error;
  }
}
