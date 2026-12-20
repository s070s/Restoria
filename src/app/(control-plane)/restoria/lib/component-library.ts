/**
 * The Owner's component library («Βιβλιοθήκη», plan 42 phase 4, DESIGN-PHASES-2-5 §4.3, D10 a / D11 a): saved
 * components shared between sites, on this computer only, backed up to a private repository
 * (`publish/library-backup.ts`).
 *
 * On disk, under the control plane's data folder (`RESTORIA_DATA_DIR`, else `<cwd>/data`):
 *   library/components/<id>/v<n>.json       one version: its tree, name, category and a one-line note
 *   library/components/<id>/v<n>-media/…    the pictures it draws, by their path under `content/media/`
 *
 * - «Στη βιβλιοθήκη» (`publishComponent`) writes the next version of a site component, then links the site's
 *   block to it (`from`). A version file is never changed or removed afterwards.
 * - Inserting (`insertFromLibrary`) COPIES a version into a site's `blocks`, pictures included: a static site
 *   carries everything it draws. A picture whose path the site already uses for another file goes to
 *   `content/media/library/<id>/v<n>/` instead.
 * - Nothing in a site changes by itself (D11 a): «Ενημέρωση» (`siteComponentUpdates`, then
 *   `applySiteComponentUpdate`) or the batch `updateSitesFromLibrary`, which can simply be run again after a stop
 *   (a site already updated has nothing left to do).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { normalizeBlockId } from "@/lib/block-id";
import { readStoredTheme } from "@/lib/editor-style";
import { isRecord } from "@/lib/is-record";
import {
  applyComponentUpdate,
  componentInfoOf,
  droppedOverrides,
  insertLibraryComponent,
  libraryProblem,
  linkToLibrary,
  mediaFilesIn,
  previewComponentUpdate,
  savedComponents,
  uniqueId,
  withMediaRenamed,
  type ComponentUpdatePreview,
  type DroppedOverride,
  type LibraryProblem,
  type LibraryTree,
} from "@/lib/parts/components";
import { PARTS_LIMITS } from "@/lib/parts/limits";
import { LibraryComponentId, PartsProps, type ComponentInfo, type Part } from "@/lib/parts/schema";
import { COMPONENT_CATEGORIES, PARTS_VERSION } from "@/lib/parts/tokens";
import { migratePartsProps } from "@/lib/migrations/parts";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { isWindowsSafeName } from "@/lib/windows-names";
import { isValidMediaPath, MEDIA_PATH_PREFIX, MIME_BY_EXT } from "@/worker/staged-media";
import { controlPlaneDataDir } from "./db";
import { SiteError } from "./site-error";
import { assertWritableSite, listSites, readSite, resolveSiteFile, saveSiteContent, writeFileAtomic, writeSiteMedia } from "./sites";

/** Where the library lives: `<data>/library` (the folder `publish/library-backup.ts` backs up). */
export function libraryRoot(): string {
  return join(controlPlaneDataDir(), "library");
}

function componentsRoot(): string {
  return join(libraryRoot(), "components");
}

const VERSION_FILE = /^v([1-9]\d*)\.json$/;

// ---------------------------------------------------------------------------------------------------------
// Greek sentences

const SENTENCES = {
  notFound: "Το στοιχείο δεν βρέθηκε στη βιβλιοθήκη.",
  versionNotFound: "Αυτή η έκδοση του στοιχείου δεν βρέθηκε στη βιβλιοθήκη.",
  broken: "Ένα αρχείο της βιβλιοθήκης δεν διαβάζεται, οπότε το στοιχείο δεν χρησιμοποιήθηκε. Ελέγξτε τον φάκελο data/library.",
  blockNotFound: "Το στοιχείο δεν βρέθηκε σε αυτόν τον ιστότοπο. Αποθηκεύστε τις αλλαγές και δοκιμάστε ξανά.",
  note: "Γράψτε μία σύντομη γραμμή για το τι άλλαξε (έως {max} χαρακτήρες).",
  stale: "Ο ιστότοπος άλλαξε στο μεταξύ. Αποθηκεύστε ή ανανεώστε τη σελίδα και δοκιμάστε ξανά.",
  usesComponent: "Αυτό το στοιχείο περιέχει άλλο στοιχείο, οπότε δεν μπαίνει στη βιβλιοθήκη. Βάλτε πρώτα το εσωτερικό στοιχείο στη βιβλιοθήκη ή αποσυνδέστε το.",
  popup: "Αυτό το στοιχείο ανοίγει αναδυόμενη κοινή ενότητα του ιστότοπου, οπότε δεν μπαίνει στη βιβλιοθήκη. Αλλάξτε τον σύνδεσμο και δοκιμάστε ξανά.",
  siteFile: "Αυτό το στοιχείο δείχνει αρχείο που δεν είναι στα «Πολυμέσα», οπότε δεν μπαίνει στη βιβλιοθήκη. Επιλέξτε την εικόνα από τα «Πολυμέσα».",
  mediaKind: "Η βιβλιοθήκη κρατά μόνο εικόνες (png, jpg, webp, gif). Αφαιρέστε το αρχείο {file} από το στοιχείο και δοκιμάστε ξανά.",
  mediaMissing: "Η εικόνα {file} του στοιχείου λείπει από τον ιστότοπο. Επιλέξτε την ξανά και δοκιμάστε πάλι.",
  limit: "Ένας ιστότοπος κρατά έως {max} αποθηκευμένα στοιχεία. Διαγράψτε ένα που δεν χρειάζεται και δοκιμάστε ξανά.",
  notLibrary: "Αυτό το στοιχείο δεν προέρχεται από τη βιβλιοθήκη, οπότε δεν έχει ενημέρωση.",
  libraryChanged: "Η βιβλιοθήκη άλλαξε στο μεταξύ. Δείτε ξανά ποιοι ιστότοποι θα αλλάξουν.",
  upToDate: "Το στοιχείο έχει ήδη την τελευταία έκδοση της βιβλιοθήκης.",
  confirmDrop: "{count} αλλαγές σε τοποθετήσεις αυτού του στοιχείου αφορούν μέρη που η νέα έκδοση δεν έχει πια. Επιβεβαιώστε για να αφαιρεθούν.",
  confirmDropOne: "1 αλλαγή σε τοποθέτηση αυτού του στοιχείου αφορά μέρος που η νέα έκδοση δεν έχει πια. Επιβεβαιώστε για να αφαιρεθεί.",
} as const;

const LIBRARY_PROBLEM_SENTENCES: Readonly<Record<LibraryProblem, string>> = {
  "uses-component": SENTENCES.usesComponent,
  popup: SENTENCES.popup,
  "site-file": SENTENCES.siteFile,
};

function invalid(message: string, details: Record<string, unknown> = {}): SiteError {
  return new SiteError("invalid_request", 400, message, details);
}

// ---------------------------------------------------------------------------------------------------------
// Reading

/** One stored version, as `v<n>.json` holds it. */
const VersionFile = z
  .object({
    id: LibraryComponentId,
    version: z.number().int().min(1),
    note: z.string(),
    savedAt: z.string(),
    name: z.string(),
    category: z.enum(COMPONENT_CATEGORIES),
    /** The site it was published from (its folder name), for the record. */
    source: z.string().optional(),
    props: z.record(z.string(), z.unknown()),
    /** The `content/media/…` files the tree draws, kept under `v<n>-media/`. */
    media: z.array(z.string()),
  })
  .strict();

interface LibraryVersion extends LibraryTree {
  note: string;
  savedAt: string;
  source?: string;
  media: string[];
}

/** A summary line of one version (`listLibrary`, «Ενημέρωση»). */
interface LibraryVersionSummary {
  version: number;
  note: string;
  savedAt: string;
}

interface LibraryComponent {
  id: string;
  /** The newest version's name and category. */
  name: string;
  category: ComponentInfo["category"];
  latest: number;
  versions: LibraryVersionSummary[];
}

/** The folder of library component `id`; an id that is not one is `invalid_request`. */
function componentDir(id: string): string {
  if (!LibraryComponentId.safeParse(id).success) throw invalid(ui(SENTENCES.notFound));
  return join(componentsRoot(), id);
}

function versionFile(id: string, version: number): string {
  return join(componentDir(id), `v${version}.json`);
}

function versionMediaDir(id: string, version: number): string {
  return join(componentDir(id), `v${version}-media`);
}

/** The version numbers component `id` holds, oldest first (none when it does not exist). */
function libraryVersionNumbers(id: string): number[] {
  const dir = componentDir(id);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((name) => VERSION_FILE.exec(name))
    .filter((match) => match !== null)
    .map((match) => Number(match[1]))
    .sort((left, right) => left - right);
}

/**
 * One version of component `id` (its newest without `version`), its tree brought to this engine's format
 * (`migratePartsProps`) and checked like a site's tree. `not_found` 404 when it is not there.
 */
export function readLibraryVersion(id: string, version?: number): LibraryVersion {
  const wanted = version ?? libraryVersionNumbers(id).at(-1);
  const file = wanted === undefined ? null : versionFile(id, wanted);
  if (!file || !existsSync(file)) throw new SiteError("not_found", 404, ui(version === undefined ? SENTENCES.notFound : SENTENCES.versionNotFound));
  let parsed: z.infer<typeof VersionFile>;
  try {
    parsed = VersionFile.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    throw new SiteError("invalid_content", 400, ui(SENTENCES.broken), { id, version: wanted });
  }
  const props = PartsProps.safeParse(migratePartsProps(parsed.props));
  const root = props.success ? props.data.root : undefined;
  if (!root || parsed.id !== id || parsed.version !== wanted) throw new SiteError("invalid_content", 400, ui(SENTENCES.broken), { id, version: wanted });
  return { id, version: parsed.version, name: parsed.name, category: parsed.category, note: parsed.note, savedAt: parsed.savedAt, source: parsed.source, media: parsed.media, root };
}

/** Every component of the library with its versions, by name; a version this engine cannot read is left out. */
export function listLibrary(): LibraryComponent[] {
  if (!existsSync(componentsRoot())) return [];
  const components: LibraryComponent[] = [];
  for (const id of readdirSync(componentsRoot())) {
    if (!LibraryComponentId.safeParse(id).success) continue;
    const versions: LibraryVersionSummary[] = [];
    let newest: LibraryVersion | null = null;
    for (const number of libraryVersionNumbers(id)) {
      try {
        newest = readLibraryVersion(id, number);
        versions.push({ version: newest.version, note: newest.note, savedAt: newest.savedAt });
      } catch {
        // Left out of the list; the other versions stay usable.
      }
    }
    if (newest) components.push({ id, name: newest.name, category: newest.category, latest: newest.version, versions });
  }
  return components.sort((left, right) => left.name.localeCompare(right.name, "el"));
}

/** One library component with its versions; `not_found` 404 when the library has none by that id. */
export function readLibraryComponent(id: string): LibraryComponent {
  const component = libraryVersionNumbers(id).length > 0 ? listLibrary().find((entry) => entry.id === id) : undefined;
  if (!component) throw new SiteError("not_found", 404, ui(SENTENCES.notFound));
  return component;
}

// ---------------------------------------------------------------------------------------------------------
// Saved looks («Έτοιμες εμφανίσεις», UXF-06)

/**
 * The looks the Owner saved from the Στυλ tab, one file next to the components (`library/looks.json`): the library's
 * backup copies the whole folder, and every site's editor on this computer sees them. A look is a whole `theme`, read
 * back through the same check a browser-stored one had (`readStoredTheme`).
 */
interface StyleLook {
  name: string;
  theme: Content["theme"];
  savedAt: string;
}

const LOOKS_SENTENCES = {
  name: "Γράψτε ένα όνομα για την εμφάνιση (έως {max} χαρακτήρες, σε μία γραμμή).",
  theme: "Αυτή η εμφάνιση δεν διαβάζεται, οπότε δεν αποθηκεύτηκε.",
  limit: "Η βιβλιοθήκη κρατά έως {max} εμφανίσεις. Αντικαταστήστε μία με το ίδιο όνομα.",
} as const;

const MAX_LOOK_NAME_LENGTH = 80;
const MAX_STYLE_LOOKS = 200;

function looksFile(): string {
  return join(libraryRoot(), "looks.json");
}

/** The saved looks, oldest first; a file that does not read is `invalid_content` (it is left as it is, never overwritten). */
export function listStyleLooks(): StyleLook[] {
  if (!existsSync(looksFile())) return [];
  let stored: unknown;
  try {
    stored = JSON.parse(readFileSync(looksFile(), "utf8"));
  } catch {
    throw new SiteError("invalid_content", 400, ui(SENTENCES.broken));
  }
  const entries = isRecord(stored) && Array.isArray(stored.looks) ? stored.looks : null;
  if (!entries) throw new SiteError("invalid_content", 400, ui(SENTENCES.broken));
  const looks: StyleLook[] = [];
  for (const entry of entries) {
    const theme = isRecord(entry) ? readStoredTheme(entry.theme) : null;
    // A look this engine cannot read is left out of the list; the others stay usable.
    if (!isRecord(entry) || typeof entry.name !== "string" || !theme) continue;
    looks.push({ name: entry.name, theme, savedAt: typeof entry.savedAt === "string" ? entry.savedAt : "" });
  }
  return looks;
}

/** A look's name: trimmed, 1–`MAX_LOOK_NAME_LENGTH` characters, no line break. */
function normalizeLookName(raw: unknown): string {
  const name = typeof raw === "string" ? raw.trim() : "";
  if (name === "" || name.length > MAX_LOOK_NAME_LENGTH || /[\u0000-\u001f]/.test(name)) {
    throw invalid(ui(LOOKS_SENTENCES.name, { max: MAX_LOOK_NAME_LENGTH }));
  }
  return name;
}

/** Keeps look `name` with `theme`; a look of the same name is replaced (it keeps its place in the list). */
export function saveStyleLook(input: { name: unknown; theme: unknown }): StyleLook {
  const name = normalizeLookName(input.name);
  const theme = readStoredTheme(input.theme);
  if (!theme) throw invalid(ui(LOOKS_SENTENCES.theme));
  const existing = listStyleLooks();
  const look: StyleLook = { name, theme, savedAt: new Date().toISOString() };
  const replacing = existing.some((entry) => entry.name === name);
  if (!replacing && existing.length >= MAX_STYLE_LOOKS) throw invalid(ui(LOOKS_SENTENCES.limit, { max: MAX_STYLE_LOOKS }));
  const looks = replacing ? existing.map((entry) => (entry.name === name ? look : entry)) : [...existing, look];
  mkdirSync(libraryRoot(), { recursive: true });
  writeFileAtomic(looksFile(), JSON.stringify({ looks }, null, 2));
  return look;
}

// ---------------------------------------------------------------------------------------------------------
// Publishing a site component

/** The one-line note of a version: trimmed, 1–`maxVersionNoteLength` characters, no line break. */
function normalizeNote(raw: unknown): string {
  const note = typeof raw === "string" ? raw.trim() : "";
  if (note === "" || note.length > PARTS_LIMITS.maxVersionNoteLength || /[\r\n\u0000-\u001f]/.test(note)) {
    throw invalid(ui(SENTENCES.note, { max: PARTS_LIMITS.maxVersionNoteLength }));
  }
  return note;
}

/** The revision the caller saw is still the site's (else `stale` 409, nothing written). */
function assertSameRevision(meta: { siteId: string; revision: number }, ifMatch: { siteId: string; revision: number }): void {
  if (meta.siteId !== ifMatch.siteId || meta.revision !== ifMatch.revision) {
    throw new SiteError("stale", 409, ui(SENTENCES.stale), { revision: meta.revision });
  }
}

/** The media files of a tree, each a `content/media/` picture (else `invalid_request`). */
function libraryMedia(root: Part): string[] {
  const files = mediaFilesIn(root);
  const notPicture = files.find((path) => !isValidMediaPath(path));
  if (notPicture) throw invalid(ui(SENTENCES.mediaKind, { file: notPicture }));
  return files;
}

/** A media path's segments under `content/media/`. */
function mediaSegments(path: string): string[] {
  return path.slice(MEDIA_PATH_PREFIX.length).split("/");
}

/** Copy the site's pictures of a new version into `v<n>-media/`. */
function storeVersionMedia(slug: string, id: string, version: number, files: readonly string[]): void {
  for (const path of files) {
    const source = resolveSiteFile(slug, "media", mediaSegments(path));
    if (!source || !existsSync(source)) throw invalid(ui(SENTENCES.mediaMissing, { file: path }));
    const target = join(versionMediaDir(id, version), ...mediaSegments(path));
    mkdirSync(dirname(target), { recursive: true });
    writeFileAtomic(target, readFileSync(source));
  }
}

interface PublishInput {
  slug: string;
  blockId: string;
  note: unknown;
  /** The library component this is a new version of; else the one the site component came from, else a new one. */
  id?: string;
  /** Always a new library component, even for a site component copied from the library. */
  newComponent?: boolean;
  ifMatch: { siteId: string; revision: number };
}

/**
 * «Στη βιβλιοθήκη»: site component `blockId` of `slug` becomes the next version of library component `id` (or a
 * new component), with its pictures and a one-line note; then the site's block is linked to that version
 * (`from`) and saved. Refused when the component cannot stand alone in another site (`libraryProblem`).
 */
export function publishComponent(input: PublishInput): { id: string; version: number; revision: number } {
  assertWritableSite(input.slug);
  const note = normalizeNote(input.note);
  const site = readSite(input.slug);
  assertSameRevision(site.meta, input.ifMatch);
  const component = savedComponents(site.content).find((entry) => entry.blockId === input.blockId);
  if (!component) throw new SiteError("not_found", 404, ui(SENTENCES.blockNotFound));
  const problem = libraryProblem(component.root);
  if (problem) throw invalid(ui(LIBRARY_PROBLEM_SENTENCES[problem]), { reason: problem });
  const media = libraryMedia(component.root);

  const name = component.info?.name ?? input.blockId;
  const category = component.info?.category ?? "other";
  // A component copied from the library goes back as its next version, unless a new component is asked for.
  const existingId = input.newComponent ? undefined : (input.id ?? component.info?.from?.id);
  const id = existingId ?? uniqueId(normalizeBlockId(name), (candidate) => !isWindowsSafeName(candidate) || existsSync(componentDir(candidate)));
  if (existingId !== undefined && libraryVersionNumbers(existingId).length === 0) throw new SiteError("not_found", 404, ui(SENTENCES.notFound));
  const version = (libraryVersionNumbers(id).at(-1) ?? 0) + 1;

  storeVersionMedia(input.slug, id, version, media);
  const stored: z.infer<typeof VersionFile> = {
    id,
    version,
    note,
    savedAt: new Date().toISOString(),
    name,
    category,
    source: input.slug,
    props: { partsVersion: PARTS_VERSION, root: component.root },
    media,
  };
  mkdirSync(componentDir(id), { recursive: true });
  writeFileAtomic(versionFile(id, version), `${JSON.stringify(stored, null, 2)}\n`);

  const linked = linkToLibrary(site.content, input.blockId, { id, version, name, category });
  const saved = saveSiteContent(input.slug, linked, { ifMatch: input.ifMatch, reason: "manual" });
  return { id, version, revision: saved.revision };
}

// ---------------------------------------------------------------------------------------------------------
// Copying into a site

/** Whether two files hold the same bytes. */
function sameBytes(left: string, right: string): boolean {
  return readFileSync(left).equals(readFileSync(right));
}

/**
 * `content/media/library/<id>/v<n>/<file name>`: where a picture goes when its own path is taken in the site.
 * Two pictures of one version with the same file name get `-2`, `-3`, … before the extension (`taken` holds the
 * paths already put aside in this copy), so none shows another's image. A candidate the site already holds with
 * other bytes than `stored` is skipped too, so a second copy finds the same place for the same picture.
 */
function asideMediaPath(slug: string, entry: LibraryVersion, path: string, stored: string, taken: ReadonlySet<string>): string {
  const fileName = mediaSegments(path).at(-1) ?? "";
  const dot = fileName.lastIndexOf(".");
  const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  const extension = dot > 0 ? fileName.slice(dot) : "";
  const folder = `${MEDIA_PATH_PREFIX}library/${entry.id}/v${entry.version}/`;
  let candidate = `${folder}${fileName}`;
  for (let counter = 2; taken.has(candidate) || holdsOtherBytes(slug, candidate, stored); counter += 1) candidate = `${folder}${stem}-${counter}${extension}`;
  return candidate;
}

/** Whether the site holds a file at media `path` whose bytes differ from the file `stored`. */
function holdsOtherBytes(slug: string, path: string, stored: string): boolean {
  const present = resolveSiteFile(slug, "media", mediaSegments(path));
  return Boolean(present && existsSync(present) && !sameBytes(present, stored));
}

/**
 * Copy a version's pictures into the site's media library: each at its own path, unless the site holds another
 * file there (then aside, `asideMediaPath`). Returns the paths that moved, for `withMediaRenamed`.
 */
function copyVersionMedia(slug: string, entry: LibraryVersion): Map<string, string> {
  const renames = new Map<string, string>();
  const uploads: { path: string; dataUrl: string }[] = [];
  for (const path of entry.media) {
    if (!isValidMediaPath(path)) throw new SiteError("invalid_content", 400, ui(SENTENCES.broken));
    const stored = join(versionMediaDir(entry.id, entry.version), ...mediaSegments(path));
    if (!existsSync(stored)) throw new SiteError("invalid_content", 400, ui(SENTENCES.broken));
    let target = path;
    if (holdsOtherBytes(slug, target, stored)) {
      target = asideMediaPath(slug, entry, path, stored, new Set(renames.values()));
      renames.set(path, target);
    }
    // The target is free or already holds these bytes (the loop above skipped every other file).
    const existing = resolveSiteFile(slug, "media", mediaSegments(target));
    if (existing && existsSync(existing)) continue;
    const extension = target.slice(target.lastIndexOf(".") + 1).toLowerCase();
    uploads.push({ path: target, dataUrl: `data:${MIME_BY_EXT[extension]};base64,${readFileSync(stored).toString("base64")}` });
  }
  // The media upload's own checks (an image path, matching type and bytes) apply to every copy.
  if (uploads.length > 0) writeSiteMedia(slug, uploads);
  return renames;
}

/** The tree of a version as a site draws it once its pictures are copied. */
function treeForSite(slug: string, entry: LibraryVersion): LibraryVersion {
  return { ...entry, root: withMediaRenamed(entry.root, copyVersionMedia(slug, entry)) };
}

/** The `ifMatch` the caller sent, or the site's current one (a batch update has no editor open). */
function currentIfMatch(meta: { siteId: string; revision: number }, ifMatch?: { siteId: string; revision: number }) {
  if (ifMatch) assertSameRevision(meta, ifMatch);
  return { siteId: meta.siteId, revision: meta.revision };
}

/** Insert a library version into a site's `blocks` (a copy, pictures included); the editor then places it. */
export function insertFromLibrary(input: { slug: string; id: string; version?: number; ifMatch?: { siteId: string; revision: number } }): { blockId: string; revision: number } {
  assertWritableSite(input.slug);
  const entry = readLibraryVersion(input.id, input.version);
  const site = readSite(input.slug);
  const ifMatch = currentIfMatch(site.meta, input.ifMatch);
  // Checked before the pictures are copied, so a full site gets no stray files.
  if (!insertLibraryComponent(site.content, entry).ok) throw invalid(ui(SENTENCES.limit, { max: PARTS_LIMITS.maxSavedComponents }));
  const inserted = insertLibraryComponent(site.content, treeForSite(input.slug, entry));
  if (!inserted.ok) throw invalid(ui(SENTENCES.limit, { max: PARTS_LIMITS.maxSavedComponents }));
  const saved = saveSiteContent(input.slug, inserted.content, { ifMatch, reason: "manual" });
  return { blockId: inserted.blockId, revision: saved.revision };
}

// ---------------------------------------------------------------------------------------------------------
// «Ενημέρωση»

/** One site component with a newer library version: the preview, and the notes of the versions in between. */
interface SiteComponentUpdate extends ComponentUpdatePreview {
  libraryId: string;
  name: string;
  notes: LibraryVersionSummary[];
}

/** A version of `id`, or null when it is gone or unreadable. */
function tryReadVersion(id: string, version: number): LibraryVersion | null {
  try {
    return readLibraryVersion(id, version);
  } catch {
    return null;
  }
}

/** The site's components whose library component has a newer version, each with its preview. */
export function siteComponentUpdates(slug: string): SiteComponentUpdate[] {
  const { content } = readSite(slug);
  const updates: SiteComponentUpdate[] = [];
  for (const component of savedComponents(content)) {
    const from = component.info?.from;
    if (!from) continue;
    const numbers = libraryVersionNumbers(from.id);
    const latest = numbers.at(-1);
    if (latest === undefined || latest <= from.version) continue;
    const next = tryReadVersion(from.id, latest);
    if (!next) continue;
    const preview = previewComponentUpdate(content, component.blockId, next, tryReadVersion(from.id, from.version)?.root ?? null);
    if (!preview) continue;
    const notes = numbers
      .filter((number) => number > from.version)
      .map((number) => tryReadVersion(from.id, number))
      .filter((version) => version !== null)
      .map((version) => ({ version: version.version, note: version.note, savedAt: version.savedAt }));
    updates.push({ ...preview, libraryId: from.id, name: component.info?.name ?? component.blockId, notes });
  }
  return updates;
}

/** The library component and its newest version for site block `blockId`, or why there is no update. */
function newestFor(content: Content, blockId: string): LibraryVersion {
  const block = content.blocks[blockId];
  if (!block) throw new SiteError("not_found", 404, ui(SENTENCES.blockNotFound));
  const from = componentInfoOf(block.props)?.from;
  if (!from) throw invalid(ui(SENTENCES.notLibrary));
  const next = readLibraryVersion(from.id);
  if (next.version <= from.version) throw invalid(ui(SENTENCES.upToDate), { reason: "up_to_date" });
  return next;
}

/** The refusal of an update whose dropped overrides were not confirmed: 409 with the list. */
function confirmDropError(dropped: readonly DroppedOverride[]): SiteError {
  return new SiteError("invalid_request", 409, dropped.length === 1 ? ui(SENTENCES.confirmDropOne) : ui(SENTENCES.confirmDrop, { count: dropped.length }), { reason: "confirm_drop", dropped });
}

/**
 * Apply the newest library version to site component `blockId` (DESIGN §4.3): overrides kept (same ids); an
 * override whose part is gone is dropped only with `confirmDrop`, else 409 `confirm_drop` lists them and nothing
 * changes. Pictures are copied first, then the document is saved.
 */
export function applySiteComponentUpdate(input: { slug: string; blockId: string; confirmDrop: boolean; ifMatch?: { siteId: string; revision: number } }): { revision: number; version: number; dropped: DroppedOverride[] } {
  assertWritableSite(input.slug);
  const site = readSite(input.slug);
  const ifMatch = currentIfMatch(site.meta, input.ifMatch);
  const next = newestFor(site.content, input.blockId);
  const dropped = droppedOverrides(site.content, input.blockId, next.root);
  if (dropped.length > 0 && !input.confirmDrop) throw confirmDropError(dropped);
  const applied = applyComponentUpdate(site.content, input.blockId, treeForSite(input.slug, next), input.confirmDrop);
  if (!applied.ok) throw applied.dropped.length > 0 ? confirmDropError(applied.dropped) : invalid(ui(SENTENCES.notLibrary));
  const saved = saveSiteContent(input.slug, applied.content, { ifMatch, reason: "manual" });
  return { revision: saved.revision, version: next.version, dropped: applied.dropped };
}

/** What the batch update did on one site component. */
export interface BatchUpdateOutcome {
  slug: string;
  /** The site's name as the dashboard shows it. */
  displayName: string;
  blockId: string;
  outcome: "updated" | "needs_confirm" | "failed";
  /** The Greek sentence of a refusal. */
  message?: string;
}

/** One site component the batch update would bring to the newest version (`planSitesFromLibrary`). */
export interface BatchUpdatePlanEntry {
  slug: string;
  displayName: string;
  blockId: string;
  fromVersion: number;
  toVersion: number;
  /** How many place changes the update would remove: more than 0 → left for the site's own «Ενημέρωση». */
  droppedCount: number;
}

/** The site components of library component `id` with a newer version, per writable site (or the `slugs` given). */
function pendingBatchUpdates(id: string, slugs?: readonly string[]): { slug: string; displayName: string; update: SiteComponentUpdate }[] {
  readLibraryVersion(id);
  const pending: { slug: string; displayName: string; update: SiteComponentUpdate }[] = [];
  for (const site of listSites()) {
    if (site.readOnly || site.broken || (slugs && !slugs.includes(site.slug))) continue;
    let updates: SiteComponentUpdate[];
    try {
      updates = siteComponentUpdates(site.slug).filter((update) => update.libraryId === id);
    } catch {
      continue;
    }
    for (const update of updates) pending.push({ slug: site.slug, displayName: site.displayName, update });
  }
  return pending;
}

/** The dry run of `updateSitesFromLibrary`: which site components it would update; nothing is written. */
export function planSitesFromLibrary(id: string, slugs?: readonly string[]): BatchUpdatePlanEntry[] {
  return pendingBatchUpdates(id, slugs).map(({ slug, displayName, update }) => ({
    slug,
    displayName,
    blockId: update.blockId,
    fromVersion: update.fromVersion,
    toVersion: update.toVersion,
    droppedCount: update.dropped.length,
  }));
}

/**
 * «Ενημέρωση όλων» for one library component, after the Owner saw `planSitesFromLibrary`: every writable site (or
 * the `slugs` given) whose copy of `id` is older is updated, one site at a time. A site whose overrides would be
 * dropped is left for its own «Ενημέρωση» (`needs_confirm`); a failure stops only that site. Run again after a
 * stop, it goes on where it was. With `version` (the plan's `toVersion`), a library whose newest version is another
 * one answers 409 `stale` and writes nothing.
 */
export function updateSitesFromLibrary(id: string, slugs?: readonly string[], version?: number): BatchUpdateOutcome[] {
  // `version` is the one the Owner saw in the plan: a newer one saved since then is refused before anything is written.
  if (version !== undefined && readLibraryVersion(id).version !== version) throw new SiteError("stale", 409, ui(SENTENCES.libraryChanged), { reason: "library_changed" });
  return pendingBatchUpdates(id, slugs)
    .filter(({ update }) => version === undefined || update.toVersion === version)
    .map(({ slug, displayName, update }) => updateOne(slug, displayName, update.blockId));
}

function updateOne(slug: string, displayName: string, blockId: string): BatchUpdateOutcome {
  try {
    applySiteComponentUpdate({ slug, blockId, confirmDrop: false });
    return { slug, displayName, blockId, outcome: "updated" };
  } catch (err) {
    const message = err instanceof SiteError ? err.message : undefined;
    const needsConfirm = err instanceof SiteError && err.details.reason === "confirm_drop";
    return { slug, displayName, blockId, outcome: needsConfirm ? "needs_confirm" : "failed", ...(message ? { message } : {}) };
  }
}
