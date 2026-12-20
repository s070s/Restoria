/**
 * The local sites workspace (plan 34, DESIGN §3.2): the **only** module that touches a site on disk. A site is a
 * folder `data/sites/<slug>/` (gitignored by `/data/`, overridable with `RESTORIA_SITES_DIR`):
 *
 *   site.json                         SiteMeta (pretty JSON + "\n")
 *   content/content.json              absent for a linked site
 *   content/media/**                  incl. _index.json ("{}\n" when missing, as scripts/use-example.mjs)
 *   public/images/**                  only when copied from a source that has it
 *   .history/<id>.json                id = <ISO stamp with ":" and "." → "-">--<reason>
 *   .history/media/<stamp>/<path>     local media files «Λήψη αλλαγών» replaced (`replacedMediaDir`), and photos the
 *                                     editor deleted (`deleteSiteMedia`, with their `_index.json` entries in
 *                                     `.index-entries.json`; `restoreSiteMedia` takes the newest back); never thinned
 *
 * and a deleted one is moved, never removed, to `data/sites/.trash/<slug>--<YYYYMMDDTHHmmssSSSZ>/`; only the
 * trash's «Οριστική διαγραφή» / «Άδειασμα κάδου» removes an entry from disk (`deleteTrashEntry`). A **linked**
 * site is a folder holding only `site.json`, whose `link.path` names an existing repository that is read and
 * served but never written (dr-deigmatias is opened this way). «Επεξεργασία εδώ…» copies a
 * linked site into an ordinary one (`convertLinkedSite`); the linked folder is still only read.
 *
 * Path safety, since every slug, trash entry, history id and media path comes from a browser:
 * - every export starts at `siteDir(slug)`: a validated slug, a folder whose parent is the sites root, and —
 *   when it exists — a real folder (not a link) whose real path is inside the root's real path;
 * - every content/media write goes through `assertWritableSite` (refuses linked sites) and every write target
 *   is checked lexically **and** by the real path of its nearest existing parent, so a junction or symlink
 *   inside a site cannot redirect a write out of it; both ends of every rename are checked;
 * - files are served only through `resolveSiteFile` (decoded segments, extension allowlist, real-path
 *   containment in the area folder);
 * - a duplicate refuses a source tree that holds any link.
 *
 * Synchronous `node:fs` on purpose: a Route Handler runs a whole save — revision check, parse, write,
 * snapshot — without interleaving with another request of the same process. Nothing here may be imported by
 * a client component (`control-plane-gate.test.ts`), and nothing outside `(control-plane)` imports it, so
 * `scripts/build-client.mjs` strips it from every client build.
 */
import { randomBytes, randomUUID } from "node:crypto";
import {
  type Dirent,
  closeSync,
  constants,
  copyFileSync,
  cpSync,
  existsSync,
  fsyncSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { effectiveSiteName } from "@/lib/derived-identity";
import { findDroppedKeys } from "@/lib/dropped-keys";
import { summarizeChange, type ChangeSummary, type HistoryEntry } from "@/lib/history";
import { listMediaLibrary, type MediaLibraryEntry } from "@/lib/media-library";
import { LOCAL_SENTENCES } from "@/lib/publish-status";
import { contentIssuePath, isSupportedVertical, parseContent, type Content } from "@/lib/schema";
import { specFor } from "@/lib/field-specs";
import { SLUG_PATTERN, slugFormatProblem } from "@/lib/slug";
import { startHidden } from "@/lib/start-hidden";
import { SEEDED_THEME_KITS } from "@/lib/theme-kits";
import { DEFAULT_SITE_CHOICES, randomSeed, randomizeSite } from "@/lib/variation";
import { base64FromDataUrl, isValidMediaPath, MEDIA_PATH_PREFIX, parseStagedMedia } from "@/worker/staged-media";
import { serializeSeededContent } from "../provisioning/content-seed";
import { validateClientSlug } from "../provisioning/slug";
import { remainingUnfilled, siteLeftovers, type Leftover } from "./client-leftovers";
import { isNetworkPath, parseHandoff, type ClientPreset, type SiteHandoff } from "./client-preset";
import { guardMediaDelete } from "./media-delete";
import { mergeDeploy, stampDeployChange, parseDeploy, type DeployPatch, type SiteDeploy } from "./deploy-settings";
import { snapshotsToRemove } from "./history-thinning";
import { FOLDER_TOO_SHORT, FOLDER_WINDOWS_NAME, MIN_FOLDER_LENGTH, type SiteOrigin, WINDOWS_DEVICE_NAMES } from "./dashboard-copy";
import { isRecord } from "./is-record";
import { applyQuickstartDesign } from "./quickstart-design";
import { SiteError } from "./site-error";
import { dropInheritedSplitBackgrounds, exampleHeroBackgrounds } from "./split-hero-background";
import { withNewSiteMobileBar } from "./new-site-defaults";
import { DROPPED_KEYS_IGNORE, exampleSeed, presetSeed, seedSite, SITE_VERTICALS, type SeedMediaFile, type SiteVertical } from "./site-seeds";
import { ui } from "@/lib/ui-text";

export { SiteError } from "./site-error";

/** `attached`: a linked site made editable by «Επεξεργασία εδώ…» (`ref`: the folder it came from). */
type SiteSourceKind = "example" | "starter" | "blank" | "duplicate" | "link" | "preset" | "attached";
const SITE_SOURCE_KINDS: readonly SiteSourceKind[] = ["example", "starter", "blank", "duplicate", "link", "preset", "attached"];

export interface SiteMeta {
  /** The folder name (`validateSiteSlug`). */
  slug: string;
  /** Random per incarnation (`crypto.randomUUID`): a re-created slug never matches an old tab's `If-Match`. */
  siteId: string;
  /** The workspace label; a rename changes only this. */
  displayName: string;
  vertical: SiteVertical;
  /** Example name | source slug | link path | `null` (starter, blank). */
  source: { kind: SiteSourceKind; ref: string | null };
  createdAt: string;
  updatedAt: string;
  /** +1 per successful save; a linked site stays 0. */
  revision: number;
  /** The absolute path of a linked repository root (read-only), or `null`. */
  link: { path: string } | null;
  /** The seed the site was created varied with («Τυχαία παραλλαγή», `variation.ts`); absent otherwise. */
  variationSeed?: number;
}

export interface SiteSummary extends SiteMeta {
  readOnly: boolean;
  /** Why the site cannot open (a full Greek sentence), or `null`. */
  broken: string | null;
}

export interface TrashEntry {
  entry: string;
  slug: string;
  displayName: string;
  trashedAt: string;
  /**
   * Its `site.json` has a `deploy` block (a GitHub repository, maybe a live site): restored under another folder
   * name it loses that block (`restoreSite`), so the dashboard warns first. Set by `listTrash` only.
   */
  published?: boolean;
  /** A linked site's stub (only its `site.json`): deleting it never touches the repository it names. Set by `listTrash` only. */
  linked?: boolean;
}

type ThemeTokens = Content["theme"]["tokens"];

export type CreateSource =
  | { kind: "example"; name: "doctor" }
  | { kind: "starter"; vertical: SiteVertical }
  | { kind: "blank"; vertical: SiteVertical }
  | { kind: "duplicate"; from: string }
  | { kind: "link"; path: string }
  | { kind: "preset"; preset: ClientPreset; keepExampleContent?: boolean; themeTokens?: ThemeTokens; origin?: SiteOrigin };

/** What `createSiteWithReport`'s `prepare` hook is told about the preset site being made. */
interface PrepareContext {
  /** The site path (`content/media/client/…`) a copied photo of the preset's folder got, `null` when none of that name was copied. */
  readonly photoPath: (name: string) => string | null;
}

/**
 * «Αρχείο γρήγορης έναρξης» (RS-QUICKSTART-FILE): writes what a client preset cannot carry into the document the preset
 * made, before the look is varied. Returns the document to go on with.
 */
export type PrepareContent = (content: Content, context: PrepareContext) => Content;

/** What a site made from a client preset reports back: the example's parts it kept, and its photos. */
export interface PresetReport {
  readonly unfilled: readonly string[];
  /**
   * Everything of the example still in the site, by editor place, each with its field's path (`client-leftovers.ts`
   * `siteLeftovers`): the parts the file left out, then the example's prose.
   */
  readonly leftovers: readonly Leftover[];
  readonly photosCopied: number;
  readonly photosSkipped: number;
  /** `null` when the preset names no photos folder. */
  readonly photosFolderFound: boolean | null;
}

/** The reasons a client may send with a save (`?reason=`). */
export const SAVE_REASONS = ["auto", "manual", "restore"] as const;
export type SaveReason = (typeof SAVE_REASONS)[number];
/** Snapshot reasons: the client's plus the two only the server writes. */
type SnapshotReason = SaveReason | "create" | "pre-restore";

/** `HistoryEntry.message` per snapshot reason (DESIGN §3.3). */
const SNAPSHOT_MESSAGES: Readonly<Record<SnapshotReason, string>> = {
  auto: "Αυτόματη αποθήκευση",
  manual: "Αποθήκευση",
  restore: "Επαναφορά παλαιότερης έκδοσης",
  "pre-restore": "Πριν από την επαναφορά",
  create: "Δημιουργία ιστότοπου",
};

/** A snapshot id: `<stamp>--<reason>` (the file name without `.json`). */
const HISTORY_ID_RE = /^(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)--(auto|manual|restore|pre-restore|create)$/;
/** A trash entry: `<slug>--<YYYYMMDDTHHmmssSSSZ>`, the slug part in the one slug shape (`SLUG_PATTERN`). */
export const TRASH_ENTRY_RE = new RegExp(`^${SLUG_PATTERN.source.slice(1, -1)}--\\d{8}T\\d{9}Z$`);
export const MAX_DISPLAY_NAME_LENGTH = 80;
/** An autosave snapshots only when the newest snapshot is at least this old. */
export const AUTO_SNAPSHOT_MIN_AGE_MS = 10 * 60 * 1000;

const TRASH_DIR = ".trash";
const HISTORY_DIR = ".history";
// `ico`: the example's favicon is listed in the media library, so its thumbnail must be served (audit 38 MEDIA-09).
// `webm`, `mp4`, `mov`: the first screen's cut-out video, which the preview plays (RS-UI-HERO-VIDEO).
const MEDIA_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif", "svg", "avif", "ico", "webm", "mp4", "mov"]);
const PUBLIC_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif", "avif", "mp4", "webm"]);

const MESSAGES = {
  notFound: "Ο ιστότοπος δεν βρέθηκε.",
  // The editor's own sentences for these codes (`LOCAL_SENTENCES`): one wording wherever the owner meets them.
  outsideRoot: LOCAL_SENTENCES.outside_root,
  readOnly: LOCAL_SENTENCES.read_only,
  exists: LOCAL_SENTENCES.exists,
  stale: LOCAL_SENTENCES.stale,
  unsafeLink: LOCAL_SENTENCES.unsafe_link,
  invalidMedia: LOCAL_SENTENCES.invalid_media,
  unsupportedSite: LOCAL_SENTENCES.unsupported_site,
  busy:
    "Ο φάκελος του ιστότοπου χρησιμοποιείται από άλλο πρόγραμμα (π.χ. την Εξερεύνηση αρχείων). Κλείστε το και δοκιμάστε ξανά.",
  unreadableDeploy:
    "Τα στοιχεία δημοσίευσης στο αρχείο site.json του ιστότοπου είναι κατεστραμμένα. Ανοίξτε ξανά τις ρυθμίσεις δημοσίευσης του ιστότοπου ή επαναφέρετε παλαιότερη έκδοση.",
  unreadableMeta:
    "Το αρχείο στοιχείων του ιστότοπου (site.json) είναι κατεστραμμένο, οπότε ο ιστότοπος δεν ανοίγει. Μπορείτε να τον μεταφέρετε στον κάδο.",
  missingMeta:
    "Ο φάκελος δεν έχει αρχείο στοιχείων ιστότοπου (site.json), οπότε δεν ανοίγει ως ιστότοπος. Μπορείτε να τον μεταφέρετε στον κάδο.",
  invalidSha: "Η έκδοση που ζητήθηκε δεν υπάρχει.",
  invalidTrashEntry: "Το στοιχείο του κάδου δεν είναι έγκυρο. Φορτώστε ξανά τη σελίδα και δοκιμάστε ξανά.",
  invalidDeploy: "Τα στοιχεία δημοσίευσης του ιστότοπου δεν είναι έγκυρα, οπότε δεν αποθηκεύτηκαν.",
  otherSite:
    "Ο φάκελος του ιστότοπου ανήκει πλέον σε άλλον ιστότοπο (διαγράφηκε και δημιουργήθηκε ξανά με το ίδιο όνομα), οπότε τα στοιχεία δημοσίευσης δεν γράφτηκαν σε αυτόν.",
};

// ---------------------------------------------------------------------------------------------------------
// Roots, slugs and containment

/** `RESTORIA_SITES_DIR`, else `<cwd>/data/sites` — read per call, so a test can point it at a temp folder. */
export function sitesRoot(): string {
  return resolve(process.env.RESTORIA_SITES_DIR || join(process.cwd(), "data", "sites"));
}

/** `RESTORIA_ENGINE_ROOT`, else the working directory: where `content/examples/` and `templates/` are read. */
export function engineRoot(): string {
  return resolve(process.env.RESTORIA_ENGINE_ROOT || process.cwd());
}

/**
 * A folder name for a site: the shape the New-site dialog already checks (`slugFormatProblem` of
 * `src/lib/slug.ts`: lower-case ASCII words joined by single hyphens, starting with a letter, at most 63
 * characters), never `demo-`/`template-` (`validateClientSlug`), and not a Windows device name (`dashboard-copy.ts`,
 * shared with the dialogs' `folderProblem`). The pattern
 * has no dot, so `.trash`, `.history` and file extensions cannot occur. Throws `invalid_slug` 400 in Greek,
 * with the dialog's own sentences (DESIGN §4.7).
 */
export function validateSiteSlug(slug: string): void {
  // A device name is asked first: `slugFormatProblem` also refuses it, but a folder keeps its own sentence.
  if (WINDOWS_DEVICE_NAMES.has(slug)) throw new SiteError("invalid_slug", 400, FOLDER_WINDOWS_NAME);
  const shape = slugFormatProblem(typeof slug === "string" ? slug : "");
  if (shape) throw new SiteError("invalid_slug", 400, shape);
  if (!validateClientSlug(slug).ok) {
    throw new SiteError("invalid_slug", 400, ui("Το όνομα φακέλου δεν μπορεί να ξεκινά με demo- ή template-."));
  }
}

/**
 * Why `slug` cannot be the folder of a NEW site (the one rule of the dialogs, the intake import and the demo), or
 * `null`: `validateSiteSlug`'s sentences, then the two-character minimum a new name must meet. A folder that is taken
 * is the caller's to check (the import re-imports onto its own record).
 */
export function newSiteFolderProblem(slug: string): string | null {
  try {
    validateSiteSlug(slug);
  } catch (err) {
    if (err instanceof SiteError) return err.message;
    throw err;
  }
  return slug.length < MIN_FOLDER_LENGTH ? FOLDER_TOO_SHORT : null;
}

/** A display name: a string, trimmed, 1–80 characters, no control characters. Throws `invalid_request` 400. */
export function normalizeDisplayName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > MAX_DISPLAY_NAME_LENGTH || /[\u0000-\u001f\u007f]/.test(name)) {
    throw new SiteError(
      "invalid_request",
      400,
      ui("Δώστε ένα όνομα ιστότοπου από 1 έως {maxDisplayNameLength} χαρακτήρες, σε μία γραμμή.", { maxDisplayNameLength: MAX_DISPLAY_NAME_LENGTH }),
    );
  }
  return name;
}

/** Whether `child` lies strictly inside `parent` (both already absolute). Case-insensitive on Windows. */
function isInside(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function outside(): SiteError {
  return new SiteError("outside_root", 403, MESSAGES.outsideRoot);
}

/** Lexical containment: `target` must lie inside `parent`. */
function assertInside(parent: string, target: string): void {
  if (!isInside(resolve(parent), resolve(target))) throw outside();
}

/** Whether a path exists as an entry of its own (a dangling link counts; `existsSync` would follow it). */
function lexists(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/** Whether `target`, lexically inside `parent`, reaches it through no link: every part of the path below `parent` is there and is no link. */
function hasNoLinkBelow(parent: string, target: string): boolean {
  let path = parent;
  for (const part of relative(parent, target).split(sep)) {
    path = join(path, part);
    const stats = lstatSync(path, { throwIfNoEntry: false });
    if (!stats || stats.isSymbolicLink()) return false;
  }
  return true;
}

/**
 * Real-path containment: `target` (which exists) resolves, links followed, to `parent`'s real path or inside it. A
 * target that reaches `parent` through plain folders and files only is inside it without resolving any real path:
 * a real path is a walk over every part of the path, the slowest call of a listing with thousands of sites on Windows.
 */
function realInside(parent: string, target: string): boolean {
  try {
    if (isInside(parent, target) && hasNoLinkBelow(parent, target)) return true;
    const realParent = realpathSync(parent);
    const realTarget = realpathSync(target);
    return realTarget === realParent || isInside(realParent, realTarget);
  } catch {
    return false;
  }
}

/**
 * A write into `dir` may land on `target`: lexically inside, and the real path of `target`'s nearest existing
 * ancestor (the target itself when it exists) is inside `dir`'s real path — so a junction, a symlink or a
 * linked `content.json` anywhere below `dir` cannot carry the write elsewhere.
 */
function assertWriteTarget(dir: string, target: string): void {
  assertInside(dir, target);
  let probe = target;
  while (!lexists(probe) && isInside(dir, probe)) probe = dirname(probe);
  if (!realInside(dir, probe)) throw outside();
}

/**
 * The folder of site `slug` — the first call of every export: the slug validated, the folder's parent exactly
 * the sites root and, when the folder exists, a real directory (not a link) whose real path is inside the
 * root's. Nothing reaches `fs` with a raw client string.
 */
export function siteDir(slug: string): string {
  validateSiteSlug(slug);
  const root = sitesRoot();
  const dir = resolve(root, slug);
  if (dirname(dir) !== root) throw outside();
  if (lexists(dir)) {
    if (lstatSync(dir).isSymbolicLink() || !statSync(dir).isDirectory() || !realInside(root, dir)) throw outside();
  }
  return dir;
}

// ---------------------------------------------------------------------------------------------------------
// Writes

function sleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * The waits between rename attempts, growing (about 1.5 s in all): a virus scanner or a backup tool can hold a
 * just-written file for a second or more, and a save must not fail for it.
 */
export const RENAME_RETRY_DELAYS_MS: readonly number[] = [50, 100, 200, 400, 800];

/** `renameSync`, retried on the transient Windows errors a virus scanner or an Explorer window causes. */
export function renameWithRetry(from: string, to: string): void {
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(from, to);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      const transient = code === "EPERM" || code === "EBUSY" || code === "EACCES";
      if (!transient || attempt >= RENAME_RETRY_DELAYS_MS.length) throw err;
      sleep(RENAME_RETRY_DELAYS_MS[attempt]);
    }
  }
}

/** A new file's permissions when the caller names none: what `writeFileSync` uses. */
const DEFAULT_FILE_MODE = 0o666;

/** Write `data` through the open file `handle`, flush it to the disk, and close it. */
function writeFlushed(handle: number, data: string | Uint8Array): void {
  try {
    writeFileSync(handle, data);
    fsyncSync(handle);
  } finally {
    closeSync(handle);
  }
}

/**
 * Write a sibling temp file, flush it to the disk, then rename it over `path` (never a half-written file); the temp
 * is removed on failure. The flush comes first because after a power cut Windows can keep a rename whose data never
 * reached the disk, leaving an empty or zero-filled file. `mode` sets the new file's permissions where the system
 * honours them (e.g. `0o600` for owner-only).
 */
export function writeFileAtomic(path: string, data: string | Uint8Array, mode?: number): void {
  const temp = join(dirname(path), `${basename(path)}.tmp-${process.pid}-${randomBytes(4).toString("hex")}`);
  const handle = openSync(temp, "wx", mode ?? DEFAULT_FILE_MODE);
  try {
    writeFlushed(handle, data);
    renameWithRetry(temp, path);
  } catch (err) {
    try {
      unlinkSync(temp);
    } catch {
      // the temp is gone already
    }
    throw err;
  }
}

/** `writeFileAtomic` into site folder `dir`, after the containment check of `assertWriteTarget`. */
function writeInside(dir: string, target: string, data: string | Uint8Array): void {
  assertWriteTarget(dir, target);
  mkdirSync(dirname(target), { recursive: true });
  assertWriteTarget(dir, target);
  writeFileAtomic(target, data);
}

// ---------------------------------------------------------------------------------------------------------
// The save lock: one `site.json` read-check-write at a time per site, across editor processes

/** Where the save locks live: `<sites root>/.save-locks/<slug>.lock` (a dot folder, so never listed as a site). */
const SAVE_LOCK_DIR = ".save-locks";
/** A save takes milliseconds: a lock this old was left by a process that stopped in the middle of one. */
export const STALE_SAVE_LOCK_MS = 10_000;
/** How long a save waits for another editor process's save of the same site to finish. */
const SAVE_LOCK_WAIT_MS = 2_000;
const SAVE_LOCK_POLL_MS = 25;

const SAVE_LOCK_BUSY =
  "Ο ιστότοπος αποθηκεύεται αυτή τη στιγμή από άλλο παράθυρο του επεξεργαστή (άλλη θύρα). Δοκιμάστε ξανά σε λίγο.";

/**
 * Create `file` holding this process's id, only when it does not exist yet; `false` when it does. The id is written
 * to a private file first and hard-linked into place, so the lock never exists empty: a process stopped between
 * creating and writing a plain file left a lock without an owner, refused for 10 s (AUD-17-a-002, re-audit).
 */
function createLockFile(file: string): boolean {
  const pending = `${file}.${process.pid}-${randomBytes(4).toString("hex")}`;
  writeFileSync(pending, `${process.pid}\n`);
  try {
    linkSync(pending, file);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "EEXIST") return false;
    // A drive without hard links (FAT32, exFAT, some network shares): the plain exclusive create of before.
    if (code === "EPERM" || code === "ENOTSUP" || code === "ENOSYS") return createPlainLockFile(file);
    throw err;
  } finally {
    removeLockFile(pending);
  }
}

/** Create `file` with `wx` (exclusive), then write the id; `false` when it exists. */
function createPlainLockFile(file: string): boolean {
  try {
    writeFileSync(file, `${process.pid}\n`, { flag: "wx" });
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw err;
  }
}

/** How long ago `file` was written (milliseconds), or `null` when it is gone. */
function lockFileAge(file: string): number | null {
  try {
    return Date.now() - statSync(file).mtimeMs;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

/** Remove `file` when it is there. */
function removeLockFile(file: string): void {
  try {
    unlinkSync(file);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}

/** True when the lock file names a process that does not exist; a live or reused pid, or no number, is `false`. */
function lockOwnerGone(file: string): boolean {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return false;
  }
  const pid = Number.parseInt(text.trim(), 10);
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (err) {
    // `EPERM`: the process exists but belongs to someone else, which still counts as alive.
    return (err as NodeJS.ErrnoException).code === "ESRCH";
  }
}

/**
 * Remove a lock file older than `STALE_SAVE_LOCK_MS`; `true` when it was stale (or is gone already). One process
 * at a time does it, holding `<slug>.lock.takeover` (the rule of `publish/lock.ts`): two processes that both saw
 * the old lock can never both remove it, the second removing the lock the first has just taken.
 */
function clearStaleSaveLock(file: string): boolean {
  const takeover = `${file}.takeover`;
  // A takeover file this old, or one whose process is gone, was left by a process stopped in the middle of a takeover.
  if ((lockFileAge(takeover) ?? 0) > STALE_SAVE_LOCK_MS || lockOwnerGone(takeover)) removeLockFile(takeover);
  if (!createLockFile(takeover)) return false;
  try {
    // Checked again inside the takeover: another process may have taken the lock over since this one looked.
    const age = lockFileAge(file);
    if (age === null) return true;
    // A killed save's lock would otherwise refuse every save for 10 s with the "other window" sentence (AUD-17-a-002).
    if (age <= STALE_SAVE_LOCK_MS && !lockOwnerGone(file)) return false;
    removeLockFile(file);
    return true;
  } finally {
    removeLockFile(takeover);
  }
}

/**
 * Run `work` holding the site's save lock. Within one process a save never interleaves with another (all of it is
 * synchronous), but a second editor process on the same sites folder (e.g. ports 3000 and 3200) could pass the same
 * revision check and overwrite the other's save. The lock is a file another process sees; a busy one is waited for
 * briefly, a stale one taken over, else the save is refused (`io_error`, in Greek) and nothing is written.
 */
function withSaveLock<T>(slug: string, work: () => T): T {
  validateSiteSlug(slug);
  const dir = join(sitesRoot(), SAVE_LOCK_DIR);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${slug}.lock`);
  const deadline = Date.now() + SAVE_LOCK_WAIT_MS;
  while (!createLockFile(file)) {
    if (clearStaleSaveLock(file)) continue;
    if (Date.now() >= deadline) throw new SiteError("io_error", 500, SAVE_LOCK_BUSY);
    sleep(SAVE_LOCK_POLL_MS);
  }
  try {
    return work();
  } finally {
    try {
      unlinkSync(file);
    } catch {
      // Left behind, it goes stale and is taken over.
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// Metadata

/** A `site.json` value as `SiteMeta`, or `null` when it is not one. The folder name is the slug. */
function parseMeta(raw: unknown, slug: string): SiteMeta | null {
  if (!isRecord(raw) || !isRecord(raw.source)) return null;
  const { siteId, displayName, vertical, createdAt, updatedAt, revision, link } = raw;
  const { kind, ref } = raw.source;
  if (typeof siteId !== "string" || !siteId || typeof displayName !== "string") return null;
  if (!SITE_VERTICALS.includes(vertical as SiteVertical)) return null;
  if (!SITE_SOURCE_KINDS.includes(kind as SiteSourceKind) || (ref !== null && typeof ref !== "string")) return null;
  if (typeof createdAt !== "string" || typeof updatedAt !== "string") return null;
  if (typeof revision !== "number" || !Number.isInteger(revision) || revision < 0) return null;
  // A stored network path is treated as no site, so the listing never opens it.
  if (link !== null && !(isRecord(link) && typeof link.path === "string" && isAbsolute(link.path) && !isNetworkPath(link.path))) return null;
  return {
    slug,
    siteId,
    displayName,
    vertical: vertical as SiteVertical,
    source: { kind: kind as SiteSourceKind, ref },
    createdAt,
    updatedAt,
    revision,
    link: link === null ? null : { path: (link as { path: string }).path },
    ...(typeof raw.variationSeed === "number" ? { variationSeed: raw.variationSeed } : {}),
  };
}

/**
 * Whether `raw` (a parsed `site.json` or `content.json`) names a kind of site this engine does not support: a
 * `vertical` string outside `SUPPORTED_VERTICALS` (a kind removed, or one a newer engine added). Such a site is
 * listed with the reason (`unreadableMetaReason`) and can go to the trash and back, but nothing opens, saves or
 * publishes it: every read answers `unsupported_site`, in Greek, never a crash.
 */
function namesUnsupportedVertical(raw: unknown): boolean {
  return isRecord(raw) && typeof raw.vertical === "string" && !isSupportedVertical(raw.vertical);
}

/** The refusal for a site of an unsupported vertical. */
function unsupportedSite(): SiteError {
  return new SiteError("unsupported_site", 400, MESSAGES.unsupportedSite);
}

/** Whether the JSON file `file` names an unsupported vertical; `false` when it cannot be read. */
function fileNamesUnsupportedVertical(file: string): boolean {
  try {
    return namesUnsupportedVertical(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return false;
  }
}

/** A `site.json` as read: its metadata, and the whole record — with any key this engine does not know. */
interface MetaRecord {
  meta: SiteMeta;
  raw: Record<string, unknown>;
}

/** The copy of the previous `site.json` that `writeMeta` keeps, read when `site.json` itself cannot be. */
export const META_BACKUP_FILE = "site.json.bak";

/** The metadata file `file` as a `MetaRecord`, or `null` when it is not JSON or not a `SiteMeta`. */
function parseMetaFile(file: string, slug: string): MetaRecord | null {
  let raw: unknown;
  try {
    raw = JSON.parse(readText(file));
  } catch {
    return null;
  }
  const meta = parseMeta(raw, slug);
  return meta ? { meta, raw: raw as Record<string, unknown> } : null;
}

/** The sites whose `site.json.bak` fallback this process has reported already (once each, not on every read). */
const reportedMetaFallbacks = new Set<string>();

/** `site.json.bak` of the site in `dir`, when it is there (not a link out of the folder) and readable; else `null`. */
function recoveredMeta(dir: string, slug: string): MetaRecord | null {
  const backup = join(dir, META_BACKUP_FILE);
  if (!lexists(backup) || !realInside(dir, backup)) return null;
  const recovered = parseMetaFile(backup, slug);
  if (recovered && !reportedMetaFallbacks.has(dir)) {
    reportedMetaFallbacks.add(dir);
    console.error(`[restoria/sites] ${slug}: site.json cannot be read; its previous version (${META_BACKUP_FILE}) is used until the next save`);
  }
  return recovered;
}

/**
 * `site.json` of the site in `dir`: `not_found` 404 when absent (or a link out of the folder). When it cannot be read
 * (e.g. emptied by a power cut right after a save) the previous version in `site.json.bak` is used, and the next
 * write puts a whole `site.json` back; with neither readable it is `invalid_content` 400 — or `unsupported_site`
 * 400 when it names a vertical this engine does not support (`namesUnsupportedVertical`).
 */
function readMetaRecord(dir: string, slug: string): MetaRecord {
  const file = join(dir, "site.json");
  if (!lexists(file) || !realInside(dir, file)) throw new SiteError("not_found", 404, MESSAGES.notFound);
  const record = parseMetaFile(file, slug) ?? recoveredMeta(dir, slug);
  if (record) return record;
  if (fileNamesUnsupportedVertical(file)) throw unsupportedSite();
  throw new SiteError("invalid_content", 400, MESSAGES.unreadableMeta);
}

function readMeta(dir: string, slug: string): SiteMeta {
  return readMetaRecord(dir, slug).meta;
}

/**
 * Why the existing folder `dir` holds no readable site, when `err` (from `readMeta`) says its `site.json` cannot be
 * read, names an unsupported vertical or is not there at all — the Greek sentence the list shows — or `null` for any
 * other refusal (no folder, a `site.json` that is a link out of it). Such a folder still holds its name, so it is
 * listed and can be trashed.
 */
function unreadableMetaReason(dir: string, err: unknown): string | null {
  if (!(err instanceof SiteError)) return null;
  if (err.code === "invalid_content") return MESSAGES.unreadableMeta;
  if (err.code === "unsupported_site") return MESSAGES.unsupportedSite;
  if (err.code === "not_found" && lexists(dir) && !lexists(join(dir, "site.json"))) return MESSAGES.missingMeta;
  return null;
}

/**
 * Write `meta` as the site's `site.json`. `kept` is the record it was read from: its keys this engine does not
 * know (written by a newer engine sharing `data/`) are carried over, so a save, a rename or a restore never
 * deletes them — the metadata's counterpart of the document's `dropped_keys` rule. That holds one level down
 * too, inside `source` and `link` (the only objects in `SiteMeta`), while `meta`'s own values win. The file it
 * replaces is kept first as `site.json.bak` (`keepPreviousMeta`).
 */
function writeMeta(dir: string, meta: SiteMeta, kept: Record<string, unknown> = {}): void {
  const within = <K extends "source" | "link">(key: K): SiteMeta[K] => {
    const old = kept[key];
    return meta[key] !== null && isRecord(old) ? { ...old, ...meta[key] } : meta[key];
  };
  const record = { ...kept, ...meta, source: within("source"), link: within("link") };
  const file = join(dir, "site.json");
  keepPreviousMeta(dir, file, meta.slug);
  writeInside(dir, file, `${JSON.stringify(record, null, 2)}\n`);
}

/** Copy the current `site.json` to `site.json.bak` — only a readable one, so a broken file never replaces a good copy. */
function keepPreviousMeta(dir: string, file: string, slug: string): void {
  if (!lexists(file) || !realInside(dir, file) || !parseMetaFile(file, slug)) return;
  writeInside(dir, join(dir, META_BACKUP_FILE), readFileSync(file));
}

/** Remove `site.json.bak` (a site restored under another folder name: the copy still names the old publishing record). */
function dropMetaBackup(dir: string): void {
  const backup = join(dir, META_BACKUP_FILE);
  if (!lexists(backup)) return;
  assertWriteTarget(dir, backup);
  unlinkSync(backup);
}

/**
 * Stand-in metadata for a site folder whose `site.json` cannot be read or is missing (`unreadableMetaReason`).
 * The list shows such a folder, `broken` saying why, so the owner sees what holds its name and can move it to
 * the trash; nothing opens or saves it (`readSite` answers `invalid_content` naming `site.json`, or `not_found`).
 * The display name is the folder name, the vertical the document's when it names one, and the dates those of
 * `site.json` (of the folder when it has none).
 */
function standInMeta(dir: string, slug: string): SiteMeta {
  const file = join(dir, "site.json");
  const updatedAt = statSync(lexists(file) ? file : dir).mtime.toISOString();
  let vertical: SiteVertical = "doctor";
  try {
    const named: unknown = JSON.parse(readFileSync(join(dir, "content", "content.json"), "utf8"))?.vertical;
    if (SITE_VERTICALS.includes(named as SiteVertical)) vertical = named as SiteVertical;
  } catch {
    // no readable document: the default
  }
  return { slug, siteId: "", displayName: slug, vertical, source: { kind: "blank", ref: null }, createdAt: updatedAt, updatedAt, revision: 0, link: null };
}

// ---------------------------------------------------------------------------------------------------------
// Reading content

/** Where a site's files live: its own folder, or the linked repository. */
function contentBase(dir: string, meta: SiteMeta): string {
  return meta.link ? meta.link.path : dir;
}

/**
 * The raw and parsed document under `base` (a site folder, or a linked repository when `linked`).
 * `not_found` 404 when absent; `invalid_content` 400 carries a short field path as its message; a document of a
 * vertical this engine does not support is `unsupported_site` 400.
 */
function loadContentAt(base: string, linked: boolean): { raw: unknown; content: Content } {
  const file = join(base, "content", "content.json");
  if (!existsSync(file)) {
    throw new SiteError(
      "not_found",
      404,
      linked ? ui("Ο συνδεδεμένος φάκελος δεν βρέθηκε ή δεν έχει αρχείο περιεχομένου (content/content.json).") : MESSAGES.notFound,
    );
  }
  if (!linked && !realInside(base, file)) throw outside();
  let raw: unknown;
  try {
    raw = JSON.parse(readText(file));
  } catch {
    throw new SiteError("invalid_content", 400, "content/content.json");
  }
  if (namesUnsupportedVertical(raw)) throw unsupportedSite();
  try {
    return { raw, content: parseContent(raw) };
  } catch (err) {
    throw new SiteError("invalid_content", 400, contentIssuePath(err) ?? "content/content.json");
  }
}

function loadContent(dir: string, meta: SiteMeta): { raw: unknown; content: Content } {
  return loadContentAt(contentBase(dir, meta), meta.link !== null);
}

/**
 * The first key `raw` holds that parsing dropped (a key this engine version does not know: from a newer engine
 * sharing `data/`, or a hand edit), or `null`. A local site opened with such a key would lose it on its first
 * autosave — the save's own check compares the editor's already-shortened copy with itself — so reading for
 * editing refuses it instead.
 */
function droppedKey(raw: unknown, content: Content): string | null {
  return findDroppedKeys(raw, content, { ignore: DROPPED_KEYS_IGNORE })[0] ?? null;
}

/** Why a listed site cannot open, in Greek, or `null` — cheap checks only (existence, JSON syntax). */
function brokenReason(dir: string, meta: SiteMeta): string | null {
  if (meta.link && !existsSync(meta.link.path)) return ui("Ο συνδεδεμένος φάκελος δεν βρέθηκε: {path}.", { path: meta.link.path });
  const file = join(contentBase(dir, meta), "content", "content.json");
  if (!existsSync(file)) return ui("Ο ιστότοπος δεν έχει αρχείο περιεχομένου (content/content.json).");
  // A document that leads out of the site folder is not read for a listing; opening the site refuses it.
  if (!meta.link && !realInside(dir, file)) return null;
  if (isKnownValidDocument(file)) return null;
  try {
    JSON.parse(readText(file));
    return null;
  } catch {
    return ui("Το αρχείο περιεχομένου (content/content.json) είναι κατεστραμμένο.");
  }
}

/**
 * Every site of the workspace, most recently saved first. Skipped: `.trash` and temp folders, and whatever is
 * not a site folder — a name `siteDir` refuses, a file, a link. A folder whose `site.json` cannot be read or is
 * missing is listed with stand-in metadata (`standInMeta`) and a `broken` reason, since it still holds its
 * folder name (a new site cannot take it) and the owner can only clear it by moving it to the trash.
 *
 * Each folder's entry is kept in memory (`listingCache`) and read again only when its folder, its `site.json` or
 * its document changed on disk (`listingStamp`): with hundreds of sites, reading every document on each dashboard
 * load took seconds (audit 37, L-3). Callers get copies, so nothing they change reaches the cache.
 */
export function listSites(): SiteSummary[] {
  const root = sitesRoot();
  if (!existsSync(root)) {
    listingCache.delete(root);
    return [];
  }
  sweepLeftoversOnce(root);
  const previous = listingCache.get(root) ?? new Map<string, ListedEntry>();
  // Rebuilt on every call, so a folder that is gone (moved to the trash, renamed by hand) leaves the cache too.
  const current = new Map<string, ListedEntry>();
  const sites: SiteSummary[] = [];
  for (const name of readdirSync(root)) {
    if (name.startsWith(".")) continue;
    const entry = cachedListing(join(root, name), name, previous.get(name));
    current.set(name, entry);
    if (entry.site) sites.push(structuredClone(entry.site));
  }
  listingCache.set(root, current);
  return sites.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.slug.localeCompare(b.slug));
}

// ---------------------------------------------------------------------------------------------------------
// Leftovers of stopped runs

/** A leftover older than this is from a run that stopped: a write takes milliseconds, a restore minutes. */
const LEFTOVER_MAX_AGE_MS = 60 * 60 * 1000;
/** `writeFileAtomic`'s temp file: `<name>.tmp-<pid>-<8 hex>`. */
const TEMP_FILE_NAME = /\.tmp-\d+-[0-9a-f]{8}$/;

/** True for a `writeFileAtomic` temp file name; the sweep and the copies into a repository share this one rule. */
export function isAtomicWriteTemp(name: string): boolean {
  return TEMP_FILE_NAME.test(name);
}
/** The staging folders of `buildSite`, `convertLinkedSite` and «Επαναφορά από GitHub…», next to the sites. */
const STAGING_FOLDER_NAME = /^\.(?:tmp-create|tmp-attach|restore)-.+-[0-9a-f]{8}$/;
/** The sites folders swept by this process already (once each, at the first listing). */
const sweptRoots = new Set<string>();

/** How long after the first listing the leftovers sweep starts: the page that listed has answered by then. */
export const SWEEP_DELAY_MS = 30_000;
/** The site folders the sweep walks before it lets the editor's other work run. */
const SWEEP_SLICE = 25;

/**
 * `sweepLeftovers` once per sites folder and process, a little after the listing that asked for it, and in slices: the
 * sweep walks every site folder, which with thousands of sites is seconds that neither the first answer nor the
 * editor's other work may wait for (RS-SCALE-12). A failure is only logged (a listing must not fail for it).
 */
function sweepLeftoversOnce(root: string): void {
  if (sweptRoots.has(root)) return;
  sweptRoots.add(root);
  setTimeout(() => sweepInSlices(root, Date.now() - LEFTOVER_MAX_AGE_MS), SWEEP_DELAY_MS).unref();
}

/** `sweepLeftovers` for the sites folder `root`, `SWEEP_SLICE` entries at a time. */
function sweepInSlices(root: string, before: number): void {
  const logFailure = (err: unknown) =>
    console.error("[restoria/sites] leftovers of stopped runs were not removed:", err instanceof Error ? err.message : String(err));
  let entries: Dirent[];
  try {
    if (!existsSync(root)) return;
    entries = readdirSync(root, { withFileTypes: true });
  } catch (err) {
    logFailure(err);
    return;
  }
  let next = 0;
  const sweepSlice = () => {
    const end = Math.min(next + SWEEP_SLICE, entries.length);
    for (; next < end; next += 1) {
      // One entry that cannot be swept (a locked file) must not keep the others from it.
      try {
        sweepEntry(root, entries[next], before);
      } catch (err) {
        logFailure(err);
      }
    }
    if (next < entries.length) setImmediate(sweepSlice).unref();
  };
  sweepSlice();
}

/**
 * Test seam: the whole sweep in one go, so a test sees the paths removed without waiting for the timer and the slices
 * of `sweepLeftoversOnce` (which sweep the same entries with `sweepEntry`).
 * Remove what stopped runs left in the sites folder `root`, last changed before `before`: the staging folders next to
 * the sites and the temp files of `writeFileAtomic` inside them. Nothing else is ever removed: the trash, the save
 * locks and every other file stay. The paths removed.
 */
export function sweepLeftovers(root: string, before: number): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => sweepEntry(root, entry, before));
}

/** `sweepLeftovers` for one entry of the sites folder `root`: the paths removed. */
function sweepEntry(root: string, entry: Dirent, before: number): string[] {
  const path = join(root, entry.name);
  if (STAGING_FOLDER_NAME.test(entry.name)) return removeIfOld(path, before, "folder") ? [path] : [];
  if (entry.isDirectory() && !entry.name.startsWith(".")) return sweepTempFiles(path, before);
  return [];
}

/** The temp files under the site folder `dir` last changed before `before`, removed. */
function sweepTempFiles(dir: string, before: number): string[] {
  const removed: string[] = [];
  for (const name of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    const path = join(dir, name);
    if (isAtomicWriteTemp(name) && removeIfOld(path, before, "file")) removed.push(path);
  }
  return removed;
}

/** Remove `path` when it is a real `kind` (never a link) last changed before `before`; `true` when it was. */
function removeIfOld(path: string, before: number, kind: "file" | "folder"): boolean {
  const stats = lstatSync(path, { throwIfNoEntry: false });
  if (!stats || stats.mtimeMs >= before) return false;
  const expected = kind === "folder" ? stats.isDirectory() : stats.isFile();
  if (!expected) return false;
  rmSync(path, { recursive: kind === "folder", force: true });
  return true;
}

/** One root entry's listing (`null`: not a site folder) and the stamp of the files it was read from. */
interface ListedEntry {
  stamp: string;
  site: SiteSummary | null;
}

/** Each sites root's last listing, by entry name (a test or a second workspace has a root of its own). */
const listingCache = new Map<string, Map<string, ListedEntry>>();

/**
 * A short text that changes whenever `path` is written, replaced, removed or turned into a link («-»: absent). The
 * file id counts too: every write here is a rename of a new file (`writeFileAtomic`), and Windows may give two
 * quick writes the same modified time.
 */
function fileStamp(path: string): string {
  try {
    const stat = lstatSync(path, { bigint: true });
    const kind = stat.isSymbolicLink() ? "link" : stat.isDirectory() ? "dir" : "file";
    return `${kind}:${stat.ino}:${stat.mtimeNs}:${stat.ctimeNs}:${stat.size}`;
  } catch {
    return "-";
  }
}

/**
 * Everything `listedSite` reads for the folder `dir`: the folder itself (a link is refused), its `site.json`, and
 * the document `brokenReason` checks — in the linked repository `linkPath` when there is one.
 */
function listingStamp(dir: string, linkPath: string | null): string {
  return listingStamps(dir, linkPath).join("|");
}

/** `listingStamp`'s three parts: the folder, its `site.json`, and the document. */
function listingStamps(dir: string, linkPath: string | null): [string, string, string] {
  const documentBase = linkPath ?? dir;
  return [fileStamp(dir), fileStamp(join(dir, "site.json")), fileStamp(join(documentBase, "content", "content.json"))];
}

/** `cached` while nothing it was read from changed, else the folder listed again (`listedSite`). */
function cachedListing(dir: string, name: string, cached: ListedEntry | undefined): ListedEntry {
  const cachedLinkPath = cached?.site?.link?.path ?? null;
  // Stamped before reading: a write landing during the read changes the stamp, so the next listing reads again.
  const stamps = listingStamps(dir, cachedLinkPath);
  const stamp = stamps.join("|");
  if (cached && cached.stamp === stamp) return cached;
  const site = listedSite(name, `${stamps[0]}|${stamps[1]}`);
  const linkPath = site?.link?.path ?? null;
  // A site.json that now names another repository: stamp the document that was actually checked.
  return { stamp: linkPath === cachedLinkPath ? stamp : listingStamp(dir, linkPath), site };
}

/**
 * `listSites`' entry for the root's entry `name`, or `null` when it is not a site folder. `deployStamp` is the stamp
 * of the folder and `site.json` taken before they were read: the `deploy` block read here is kept for the overview
 * (`readSiteDeployAndHandoff`), which then does not read every `site.json` a second time.
 */
function listedSite(name: string, deployStamp: string): SiteSummary | null {
  let dir = "";
  let record: MetaRecord;
  try {
    dir = siteDir(name);
    record = readMetaRecord(dir, name);
  } catch (err) {
    const reason = dir ? unreadableMetaReason(dir, err) : null;
    return reason ? { ...standInMeta(dir, name), readOnly: false, broken: reason } : null;
  }
  rememberDeploy(join(dir, "site.json"), deployStamp, record.raw);
  const meta = record.meta;
  return { ...meta, readOnly: meta.link !== null, broken: brokenReason(dir, meta) };
}

// ---------------------------------------------------------------------------------------------------------
// The first listing after a start, read ahead

/** A file's text read ahead, and the file's stamp (`fileStamp`) taken before it was read. */
interface ReadAheadText {
  stamp: string;
  text: string;
}

/** The files read ahead for the synchronous reads of one `withReadAhead` call. */
let readAhead: ReadonlyMap<string, ReadAheadText> | null = null;

/** The file's text: from the read-ahead while the file is as it was when read ahead (a write since is read again), else read now. */
function readText(file: string): string {
  const ahead = readAhead?.get(file);
  return ahead && fileStamp(file) === ahead.stamp ? ahead.text : readFileSync(file, "utf8");
}

/** Run `work` (synchronous) with `texts` standing in for the reads of those files. */
function withReadAhead<T>(texts: ReadonlyMap<string, ReadAheadText>, work: () => T): T {
  readAhead = texts;
  try {
    return work();
  } finally {
    readAhead = null;
  }
}

/** Each local site's document file (resolved path) → the stamp of that file when a reader had opened the site's document from it. */
const validDocuments = new Map<string, string>();

/**
 * Note that site `slug`'s document opened as a valid document while its files had `filesStamp` (`siteFilesStamp`; its third
 * part is the document's own). While the file is as it was, the listing finds the document valid without reading or parsing
 * it, as it would have (`brokenReason`): «Πελάτες» keeps its clients' site facts over a restart and passes this on, so the first
 * open reads no document twice (RS-SCALE-14).
 */
export function rememberValidDocument(slug: string, filesStamp: string): void {
  const documentStamp = filesStamp.split("|")[2];
  if (documentStamp === undefined || !documentStamp.startsWith("file:")) return;
  validDocuments.set(resolve(sitesRoot(), slug, "content", "content.json"), documentStamp);
}

/** Forget every remembered document, as a restart does (the fleet script and tests). */
export function forgetValidDocuments(): void {
  validDocuments.clear();
}

/** Whether `file` is a document remembered as valid (`rememberValidDocument`) and has not changed since. */
function isKnownValidDocument(file: string): boolean {
  const known = validDocuments.get(resolve(file));
  return known !== undefined && fileStamp(file) === known;
}

/** The sites listed per round of read-ahead: enough to keep the disk busy, few enough to hold little text at once. */
const PREFETCH_BATCH = 64;

/** The text of `file` with its stamp, or nothing when it cannot be read (the synchronous read then fails as it always did). */
async function readAheadOf(file: string): Promise<[string, ReadAheadText] | null> {
  // Stamped before reading: a write landing during the read changes the stamp, so `readText` reads the file again.
  const stamp = fileStamp(file);
  // A link is not followed before the containment checks of the synchronous read have looked at it.
  if (stamp.startsWith("link:")) return null;
  try {
    return [file, { stamp, text: await readFile(file, "utf8") }];
  } catch {
    return null;
  }
}

/** The `site.json` and the own document of the site folder `dir`, read in parallel; a folder that is a link is not read. */
async function readAheadFiles(dir: string): Promise<[string, ReadAheadText][]> {
  if (!fileStamp(dir).startsWith("dir:")) return [];
  // The document is read only when `content` is a real folder: a link there leads out of the site.
  // A document known to be valid as it is (`rememberValidDocument`) is not read: the listing would only parse it.
  const documentFile = join(dir, "content", "content.json");
  const readDocument = fileStamp(join(dir, "content")).startsWith("dir:") && !isKnownValidDocument(documentFile);
  const read = await Promise.all([readAheadOf(join(dir, "site.json")), readDocument ? readAheadOf(documentFile) : null]);
  return read.filter((entry) => entry !== null);
}

/**
 * Fill the memory of `listSites` for the first listing after a start with the files of many folders read at once:
 * a disk (or a virus scanner) that makes every single read wait, as on Windows, is asked for 64 sites at a time
 * instead of one by one, which is most of the first dashboard open's time with thousands of sites (RS-SCALE-12). The entries are made
 * by the same code as the synchronous listing (`cachedListing`), only from text that was already read, so the list is
 * the same. Does nothing once the listing has memory, so a page can call it on every open.
 */
export async function prefetchSiteListing(): Promise<void> {
  const root = sitesRoot();
  if (listingCache.has(root) || !existsSync(root)) return;
  const names = readdirSync(root).filter((name) => !name.startsWith("."));
  const filled = new Map<string, ListedEntry>();
  await visitSitesReadingAhead(names, (name) => filled.set(name, cachedListing(join(root, name), name, undefined)));
  // A listing that ran meanwhile has its own memory, as new as this one.
  if (!listingCache.has(root)) listingCache.set(root, filled);
}

/**
 * Call `visit` (synchronous) for each folder name of the sites root, after reading the files of `PREFETCH_BATCH` folders
 * at a time: whatever `visit` reads of them (`site.json`, the document) comes from that read, once for each.
 */
export async function visitSitesReadingAhead(names: readonly string[], visit: (name: string) => void): Promise<void> {
  const root = sitesRoot();
  // A name that is not a direct child of the root (`../x`, a path) gets no file read.
  const direct = names.filter((name) => dirname(resolve(root, name)) === root);
  const batches: string[][] = [];
  for (let start = 0; start < direct.length; start += PREFETCH_BATCH) batches.push(direct.slice(start, start + PREFETCH_BATCH));
  const readBatch = (batch: string[]) => Promise.all(batch.map((name) => readAheadFiles(join(root, name))));
  // The next batch is being read while this one is worked on.
  let reading = batches.length > 0 ? readBatch(batches[0]) : null;
  for (let index = 0; index < batches.length; index += 1) {
    const read = await reading;
    reading = index + 1 < batches.length ? readBatch(batches[index + 1]) : null;
    withReadAhead(new Map((read ?? []).flat()), () => batches[index].forEach(visit));
  }
}

/**
 * A short text that changes whenever anything `readSite` reads for the local site `slug` changes (its folder,
 * `site.json`, document), taken before reading; `null` when that cannot be told: a bad slug, a link anywhere (its
 * target changes without a change here) or no folder. A linked site (`site.json` `link`) must not be kept by this
 * stamp: its document lies elsewhere, so a caller that keeps something read from a site checks `readOnly`.
 */
export function siteFilesStamp(slug: string): string | null {
  try {
    validateSiteSlug(slug);
  } catch {
    return null;
  }
  const stamps = listingStamps(resolve(sitesRoot(), slug), null);
  if (!stamps[0].startsWith("dir:") || stamps.some((stamp) => stamp.startsWith("link:"))) return null;
  return stamps.join("|");
}

/**
 * One site: its metadata, parsed document (`not_found` 404, `invalid_content` 400 with a field path) and folders.
 * A local site whose document holds a key this engine would drop is `invalid_content` too, naming that key, so
 * the editor never opens (and autosaves over) a shortened copy; a linked site is read-only, so it still opens.
 */
export function readSite(slug: string): { meta: SiteMeta; content: Content; readOnly: boolean; mediaDir: string; publicDir: string } {
  const dir = siteDir(slug);
  const meta = readMeta(dir, slug);
  const { raw, content } = loadContent(dir, meta);
  const dropped = meta.link ? null : droppedKey(raw, content);
  if (dropped) throw new SiteError("invalid_content", 400, dropped);
  const base = contentBase(dir, meta);
  return { meta, content, readOnly: meta.link !== null, mediaDir: join(base, "content", "media"), publicDir: join(base, "public") };
}

/** `true` when the local site `slug` is linked to a repository (read-only); `false` for any other site or none. */
export function isLinkedSite(slug: string): boolean {
  try {
    return readMetaRecord(siteDir(slug), slug).meta.link !== null;
  } catch {
    return false;
  }
}

/** `not_found` 404 unless `slug` is an existing site (a linked one too): for a route that reads or writes no site file, so it answers only for a real site. */
export function assertSiteExists(slug: string): void {
  readMetaRecord(siteDir(slug), slug);
}

/** `siteDir` + an existing site that is not linked: its folder and the `site.json` just read (one read). */
function writableSite(slug: string): MetaRecord & { dir: string } {
  const dir = siteDir(slug);
  const record = readMetaRecord(dir, slug);
  if (record.meta.link) throw new SiteError("read_only", 403, MESSAGES.readOnly);
  return { dir, ...record };
}

/** `siteDir` + an existing site that is not linked: the folder every content or media write goes to. */
export function assertWritableSite(slug: string): string {
  return writableSite(slug).dir;
}

// ---------------------------------------------------------------------------------------------------------
// Snapshots

interface Snapshot {
  id: string;
  stamp: string;
  /** When it was written, from its stamp: milliseconds since 1970 (`NaN` for a stamp that is not a real date). */
  time: number;
  reason: SnapshotReason;
  file: string;
}

/** `2026-09-29T10:11:12.345Z` → `2026-09-29T10-11-12-345Z`. */
function historyStamp(date: Date): string {
  return date.toISOString().replace(/[:.]/g, "-");
}

/**
 * `<site folder>/.history/media/<stamp>/`: where an import («Λήψη αλλαγών») keeps each local media file it replaces,
 * under its own path in the site (`public/images/hero.jpg`, …). Unlike the snapshots it is never thinned: a
 * replaced photo is the owner's file, and the only copy of it.
 */
export function replacedMediaDir(siteFolder: string, at: Date): string {
  return join(siteFolder, HISTORY_DIR, "media", historyStamp(at));
}

/** The inverse of `historyStamp`. */
function stampToIso(stamp: string): string {
  const [day, time] = stamp.split("T");
  const [h, m, s, ms] = time.slice(0, -1).split("-");
  return `${day}T${h}:${m}:${s}.${ms}Z`;
}

/** A site's snapshots, newest first. */
function listSnapshots(dir: string): Snapshot[] {
  const history = join(dir, HISTORY_DIR);
  if (!existsSync(history) || !realInside(dir, history)) return [];
  const snapshots: Snapshot[] = [];
  for (const file of readdirSync(history)) {
    if (!file.endsWith(".json")) continue;
    const id = file.slice(0, -".json".length);
    const match = HISTORY_ID_RE.exec(id);
    if (!match) continue;
    const stamp = match[1];
    snapshots.push({ id, stamp, time: Date.parse(stampToIso(stamp)), reason: match[2] as SnapshotReason, file: join(history, file) });
  }
  return snapshots.sort((a, b) => b.id.localeCompare(a.id));
}

/** Whether snapshot `file` holds exactly `bytes` — the size first, so a changed document is rarely read at all. */
function snapshotHolds(file: string, bytes: string): boolean {
  return statSync(file).size === Buffer.byteLength(bytes, "utf8") && readFileSync(file, "utf8") === bytes;
}

/**
 * Whether snapshot `file`, stamped `stampTime`, is younger than `AUTO_SNAPSHOT_MIN_AGE_MS` at `now`. Measured
 * from its stamp — unless the stamp lies ahead of the clock, because the PC clock moved backwards after it was
 * written (and every later stamp stays after it, to keep the order): then from the file's own write time, and a
 * write time ahead of the clock as well counts as old. Otherwise autosave snapshots would stop until the clock
 * caught up with the newest stamp, hours or years later.
 */
function snapshotIsRecent(file: string, stampTime: number, now: number): boolean {
  const age = now >= stampTime ? now - stampTime : now - statSync(file).mtimeMs;
  return age >= 0 && age < AUTO_SNAPSHOT_MIN_AGE_MS;
}

/**
 * Thin the history to what `snapshotsToRemove` keeps (`history-thinning.ts`: the creation snapshot, the newest 20,
 * one per hour for 2 days, one per day for 30 days, the copies made before a restore for 30 days). Best effort —
 * the old files are derived data, not a site, so one that cannot be removed (held open by another program) is
 * logged and left for the next save.
 */
function pruneSnapshots(dir: string, now: number): void {
  for (const old of snapshotsToRemove(listSnapshots(dir), now)) {
    assertInside(join(dir, HISTORY_DIR), old.file);
    try {
      unlinkSync(old.file);
    } catch (err) {
      console.error("[restoria/sites] an old snapshot could not be pruned; the next save tries again", old.file, err);
    }
  }
}

/**
 * Keep a copy of `bytes` in `.history/` (DESIGN §3.2 snapshot policy): for `auto` skipped while the newest
 * snapshot is younger than 10 minutes (`snapshotIsRecent`, checked first: it is the common autosave case and
 * costs no read), and always skipped when it equals the newest snapshot; then thin the older ones
 * (`pruneSnapshots`). Returns the id, or `null`.
 */
function writeSnapshot(dir: string, bytes: string, reason: SnapshotReason): string | null {
  const newest = listSnapshots(dir)[0];
  const now = Date.now();
  const newestTime = newest ? newest.time : 0;
  if (reason === "auto" && newest && snapshotIsRecent(newest.file, newestTime, now)) return null;
  if (newest && snapshotHolds(newest.file, bytes)) return null;

  // Strictly newer than every existing snapshot (so never a taken stamp), and "newest" is the one just written.
  const time = Math.max(now, newest ? newestTime + 1 : 0);
  const id = `${historyStamp(new Date(time))}--${reason}`;
  writeInside(dir, join(dir, HISTORY_DIR, `${id}.json`), bytes);

  pruneSnapshots(dir, now);
  return id;
}

/** The site's snapshots as the History panel lists them (newest first; `[]` for a linked site). */
export function listHistory(slug: string): HistoryEntry[] {
  const dir = siteDir(slug);
  const meta = readMeta(dir, slug);
  if (meta.link) return [];
  const snapshots = listSnapshots(dir);
  // Each file is read and parsed at most once per call: a row compares its version with the one before it, which is the next row's own.
  const documents = new Map<string, unknown>();
  const documentOf = (snapshot: Snapshot): unknown => {
    if (!documents.has(snapshot.id)) documents.set(snapshot.id, readSnapshotJson(snapshot.file));
    return documents.get(snapshot.id);
  };
  return snapshots.map((snapshot, index) => {
    const entry: HistoryEntry = {
      sha: snapshot.id,
      date: stampToIso(snapshot.stamp),
      message: SNAPSHOT_MESSAGES[snapshot.reason],
      author: null,
    };
    // What changed since the version before it in the list (UXF-17); the oldest has nothing before it.
    const older = snapshots[index + 1];
    const changed = older ? changeSince(dir, older, snapshot, () => summarizeChange(documentOf(older), documentOf(snapshot))) : null;
    return changed ? { ...entry, changed } : entry;
  });
}

/**
 * A row's change summary, remembered per pair of snapshots: a snapshot file never changes, so after a save only the new
 * pair is worked out (the History panel lists again after every save while it is open). Bounded, so a long session
 * cannot grow it without end.
 */
const CHANGE_SUMMARIES = new Map<string, ChangeSummary | null>();
const CHANGE_SUMMARIES_KEPT = 500;

function changeSince(dir: string, older: Snapshot, newer: Snapshot, work: () => ChangeSummary | null): ChangeSummary | null {
  const key = `${dir}|${older.id}|${newer.id}`;
  const known = CHANGE_SUMMARIES.get(key);
  if (known !== undefined) return known;
  const summary = work();
  if (CHANGE_SUMMARIES.size >= CHANGE_SUMMARIES_KEPT) CHANGE_SUMMARIES.clear();
  CHANGE_SUMMARIES.set(key, summary);
  return summary;
}

/** A snapshot file as plain JSON (not checked against the schema: it only feeds the change summary); `null` when unreadable. */
function readSnapshotJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

/**
 * One snapshot's document: `invalid_sha` 400, `not_found` 404, `incompatible_version` 422 (with the field) —
 * also when the snapshot holds a key this engine would drop, which restoring it would silently lose.
 */
export function readHistory(slug: string, id: string): Content {
  if (typeof id !== "string" || !HISTORY_ID_RE.test(id)) throw new SiteError("invalid_sha", 400, MESSAGES.invalidSha);
  const dir = siteDir(slug);
  const meta = readMeta(dir, slug);
  const file = join(dir, HISTORY_DIR, `${id}.json`);
  if (meta.link || !lexists(file) || !realInside(dir, file)) throw new SiteError("not_found", 404, MESSAGES.invalidSha);
  let field: string | null = null;
  try {
    const raw: unknown = JSON.parse(readFileSync(file, "utf8"));
    const content = parseContent(raw);
    field = droppedKey(raw, content);
    if (!field) return content;
  } catch (err) {
    field = contentIssuePath(err);
  }
  throw new SiteError(
    "incompatible_version",
    422,
    field
      ? ui("Αυτή η έκδοση δεν διαβάζεται από την τρέχουσα έκδοση του επεξεργαστή: {field}.", { field })
      : ui("Αυτή η έκδοση δεν διαβάζεται από την τρέχουσα έκδοση του επεξεργαστή."),
  );
}

// ---------------------------------------------------------------------------------------------------------
// Create

/** Any link (symlink or junction) at or below `path` ⇒ `unsafe_link` 400. A missing path holds none. */
function assertNoLinks(path: string): void {
  if (!lexists(path)) return;
  const stat = lstatSync(path);
  if (stat.isSymbolicLink()) throw new SiteError("unsafe_link", 400, MESSAGES.unsafeLink);
  if (!stat.isDirectory()) return;
  for (const name of readdirSync(path)) assertNoLinks(join(path, name));
}

/** Copy a folder tree into `target`, refusing any link in it (checked before and, per entry, while copying). */
function copyTree(source: string, target: string): void {
  assertNoLinks(source);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(source, target, {
    recursive: true,
    errorOnExist: true,
    force: false,
    filter: (entry) => {
      if (lstatSync(entry).isSymbolicLink()) throw new SiteError("unsafe_link", 400, MESSAGES.unsafeLink);
      return true;
    },
  });
}

function ensureMediaIndex(dir: string): void {
  const index = join(dir, "content", "media", "_index.json");
  if (!existsSync(index)) writeInside(dir, index, "{}\n");
}

function copyFiles(dir: string, files: readonly SeedMediaFile[]): void {
  for (const file of files) {
    const target = join(dir, ...file.path.split("/"));
    assertWriteTarget(dir, target);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(file.source, target);
  }
}

/** A linked repository: absolute, an existing folder outside the sites root, with a readable document. */
function checkLinkTarget(path: string): { path: string; content: Content } {
  // Before any file call: opening `\\host\share` would make Windows connect to that computer and send the login.
  if (typeof path === "string" && isNetworkPath(path)) {
    throw new SiteError("invalid_request", 400, ui("Ο φάκελος δεν μπορεί να είναι φάκελος δικτύου (\\\\υπολογιστής\\…)· αντιγράψτε τον σε φάκελο αυτού του υπολογιστή."));
  }
  if (typeof path !== "string" || !isAbsolute(path)) {
    throw new SiteError("invalid_request", 400, ui("Δώστε την πλήρη διαδρομή του φακέλου (π.χ. C:\\…\\dr-papadopoulou)."));
  }
  const target = resolve(path);
  if (!existsSync(target) || !statSync(target).isDirectory()) {
    throw new SiteError("not_found", 404, ui("Ο φάκελος δεν βρέθηκε."));
  }
  const root = sitesRoot();
  const realRoot = realpathSync(root);
  const realTarget = realpathSync(target);
  if (realTarget === realRoot || isInside(realRoot, realTarget) || isInside(realTarget, realRoot)) {
    throw new SiteError("invalid_request", 400, ui("Ο φάκελος αυτός ανήκει στον χώρο των ιστότοπων· ανοίξτε τον από τη λίστα «Οι ιστότοποί μου»."));
  }
  return { path: target, content: loadContentAt(target, true).content };
}

/** Build a new site in a staging folder next to the others, then rename it into place (all or nothing). */
function buildSite(slug: string, fill: (staging: string) => SiteMeta, extraMeta: () => Record<string, unknown> = () => ({})): SiteMeta {
  const root = sitesRoot();
  const staging = join(root, `.tmp-create-${slug}-${randomBytes(4).toString("hex")}`);
  mkdirSync(staging);
  try {
    const meta = fill(staging);
    writeMeta(staging, meta, extraMeta());
    const target = siteDir(slug);
    if (lexists(target)) throw new SiteError("exists", 409, MESSAGES.exists);
    assertInside(root, staging);
    assertInside(root, target);
    renameWithRetry(staging, target);
    return meta;
  } catch (err) {
    // Only this call's own staging folder, which never holds a link (copies refuse them).
    rmSync(staging, { recursive: true, force: true });
    throw err;
  }
}

/**
 * Create a site from one of five sources (DESIGN §3.2): the doctor example, a starter, a blank site, a duplicate
 * of another site (local or linked; history not copied), a read-only link to an existing repository, or a client
 * preset (plan 36 task 6: the doctor example with the preset's values, its photos in `content/media/client/`, and
 * a `handoff` block in `site.json`). The slug must be free (`exists` 409). Every source but `link` writes a
 * `create` snapshot, and a document that says `identity.noindex: true` (`startHidden`, plan 40 A21).
 */
export function createSite(input: { slug: string; displayName: string; source: CreateSource; variationSeed?: number }): SiteMeta {
  return createSiteWithReport(input).site;
}

/**
 * The variation seed of a new site: the request's, else the quick-start block's, else (a quick-start preset only) a
 * random one that the kept client file and `site.json` then hold, so a rebuild repeats the look. `undefined`: not varied.
 */
function variationSeedOf(input: { source: CreateSource; variationSeed?: number }): number | undefined {
  if (input.variationSeed !== undefined) return input.variationSeed;
  if (input.source.kind !== "preset" || !input.source.preset.quickstart) return undefined;
  return input.source.preset.quickstart.seed ?? randomSeed();
}

/** `createSite`, with what a preset left as the example has it (`preset`, `null` for the other sources). */
export function createSiteWithReport(input: {
  slug: string;
  displayName: string;
  source: CreateSource;
  variationSeed?: number;
  /** Only for a preset source (the quick-start file): runs after the preset is applied, before the variation. */
  prepare?: PrepareContent;
}): {
  site: SiteMeta;
  preset: PresetReport | null;
} {
  // A preset site's report and its `handoff` block, set while its staging folder is filled.
  let preset: PresetReport | null = null;
  let handoff: SiteHandoff | null = null;
  const extraMeta = () => (handoff ? { handoff } : {});
  const dir = siteDir(input.slug);
  const displayName = normalizeDisplayName(input.displayName);
  if (lexists(dir)) throw new SiteError("exists", 409, MESSAGES.exists);
  mkdirSync(sitesRoot(), { recursive: true });
  const now = new Date().toISOString();
  // A linked repository is read-only: it is never varied.
  const seed = input.source.kind === "link" ? undefined : variationSeedOf(input);
  const meta = (vertical: SiteVertical, source: SiteMeta["source"], link: SiteMeta["link"] = null): SiteMeta => ({
    slug: input.slug,
    siteId: randomUUID(),
    displayName,
    vertical,
    source,
    createdAt: now,
    updatedAt: now,
    revision: 0,
    link,
    ...(seed === undefined ? {} : { variationSeed: seed }),
  });
  const source = input.source;

  if (source.kind === "link") {
    const linked = checkLinkTarget(source.path);
    const linkedSite = buildSite(input.slug, () => meta(linked.content.vertical, { kind: "link", ref: linked.path }, { path: linked.path }));
    return { site: linkedSite, preset: null };
  }

  const site = buildSite(input.slug, (staging) => {
    const seeded = seedStagingContent(source, staging, input, displayName);
    handoff = seeded.handoff;
    preset = seeded.preset;
    const written = writeSeededContent(staging, seeded.content, source, seed, seeded.stockPhotos);
    return meta(written.vertical, { kind: source.kind, ref: seeded.ref });
  }, extraMeta);
  return { site, preset };
}

/** What `seedStagingContent` made of one source: the document, where it came from, and a preset's extras. */
interface SeededSource {
  content: Content;
  ref: string | null;
  /** The doctor example's stock hero photos, read from the example the preset was cut from (preset sources only). */
  stockPhotos: string[];
  handoff: SiteHandoff | null;
  preset: PresetReport | null;
}

/** Fill the staging folder from one source (anything but a link) and return its document and report. */
function seedStagingContent(
  source: Exclude<CreateSource, { kind: "link" }>,
  staging: string,
  input: { prepare?: PrepareContent },
  displayName: string,
): SeededSource {
  let content: Content;
  let ref: string | null = null;
  let stockPhotos: string[] = [];
  let handoff: SiteHandoff | null = null;
  let preset: PresetReport | null = null;
  const media = join(staging, "content", "media");
  if (source.kind === "example") {
    const example = exampleSeed(source.name, engineRoot());
    content = withNewSiteMobileBar(example.content);
    ref = source.name;
    if (example.mediaDir) copyTree(example.mediaDir, media);
  } else if (source.kind === "duplicate") {
    const fromDir = siteDir(source.from);
    const fromMeta = readMeta(fromDir, source.from);
    const loaded = loadContent(fromDir, fromMeta);
    const dropped = findDroppedKeys(loaded.raw, loaded.content, { ignore: DROPPED_KEYS_IGNORE });
    if (dropped.length > 0) throw droppedKeysError(dropped);
    content = loaded.content;
    ref = source.from;
    const base = contentBase(fromDir, fromMeta);
    // All three trees are checked before anything is copied, so a refusal leaves nothing half-copied behind.
    assertNoLinks(join(base, "content", "media"));
    assertNoLinks(join(base, "public", "images"));
    assertNoLinks(join(base, "content", "blog"));
    if (existsSync(join(base, "content", "media"))) copyTree(join(base, "content", "media"), media);
    if (existsSync(join(base, "public", "images"))) copyTree(join(base, "public", "images"), join(staging, "public", "images"));
    if (existsSync(join(base, "content", "blog"))) copyTree(join(base, "content", "blog"), join(staging, "content", "blog"));
  } else if (source.kind === "preset") {
    const seeded = presetSeed(source.preset, engineRoot(), { keepExampleContent: source.keepExampleContent, themeTokens: source.themeTokens });
    content = seeded.content;
    stockPhotos = exampleHeroBackgrounds([seeded.example]);
    if (seeded.mediaDir) copyTree(seeded.mediaDir, media);
    copyFiles(staging, seeded.photos.files);
    let reported = seeded;
    if (input.prepare) {
      const copied = seeded.photos.files;
      content = input.prepare(content, { photoPath: (name) => copied.find((file) => basename(file.source) === name)?.path ?? null });
      // The quick-start file fills what it names: only the parts it left out and the site still holds as the example had them stay unfilled.
      reported = { ...seeded, content, handoff: { ...seeded.handoff, unfilled: stillUnfilled(seeded.example, content, seeded.handoff.unfilled) } };
    }
    handoff = reported.handoff;
    preset = presetReport(reported, source.preset);
    // Kept in `site.json` so the card can say where the site came from (UX-024).
    ref = source.origin ?? null;
  } else {
    const seeded = seedSite(source.kind, source.vertical, displayName, engineRoot());
    // The starter and blank sites start with the phone bar too (UXF-39), written here, never read as a fallback.
    content = withNewSiteMobileBar(seeded.content);
    copyFiles(staging, seeded.media);
  }
  return { content, ref, stockPhotos, handoff, preset };
}

/** Vary and finish the seeded document, then write it, the media index and the `create` snapshot into the staging folder; returns the final document. */
function writeSeededContent(
  staging: string,
  seededContent: Content,
  source: Exclude<CreateSource, { kind: "link" }>,
  seed: number | undefined,
  stockPhotos: string[],
): Content {
  let content = seededContent;
  if (seed !== undefined) content = randomizeSite(content, seed, DEFAULT_SITE_CHOICES, SEEDED_THEME_KITS, specFor);
  // The quick-start file's own design choices come after the variation, so they win over the seed's picks.
  if (source.kind === "preset" && source.preset.quickstart) content = applyQuickstartDesign(content, source.preset.quickstart.design ?? {});
  // A split hero now draws its background: what it only inherited (the example's stock photo, a quick-start cover photo) goes, on the final layout.
  if (source.kind === "preset") content = dropInheritedSplitBackgrounds(content, { dropCover: Boolean(source.preset.quickstart), stockPhotos });
  // A new site is hidden from search engines, whatever it was cut from (a copy of a launched site included).
  content = startHidden(content);
  const bytes = serializeSeededContent(content);
  writeInside(staging, join(staging, "content", "content.json"), bytes);
  ensureMediaIndex(staging);
  writeSnapshot(staging, bytes, "create");
  return content;
}

// ---------------------------------------------------------------------------------------------------------
// Attach: a linked site becomes an editable one («Επεξεργασία εδώ…», plan 36)

/** What a linked site's repository folder holds for attaching it: read only, nothing written. */
interface LinkedSource {
  readonly meta: SiteMeta;
  /** The linked repository folder (absolute). */
  readonly path: string;
  readonly content: Content;
  /** `content/content.json` exactly as the folder holds it. */
  readonly contentBytes: Buffer;
}

const NOT_LINKED = "Ο ιστότοπος δεν είναι φάκελος μόνο για ανάγνωση, οπότε δεν χρειάζεται σύνδεση· είναι ήδη επεξεργάσιμος.";

/**
 * The linked site `slug` and its folder's document: `invalid_request` 400 when the site is not linked, `not_found`
 * 404 when the folder or its document is gone, `invalid_content` / `dropped_keys` 400 when this editor cannot edit
 * it without losing something (the same rules as a duplicate).
 */
export function readLinkedSource(slug: string): LinkedSource {
  const dir = siteDir(slug);
  const meta = readMeta(dir, slug);
  if (!meta.link) throw new SiteError("invalid_request", 400, NOT_LINKED);
  const loaded = loadContentAt(meta.link.path, true);
  const dropped = findDroppedKeys(loaded.raw, loaded.content, { ignore: DROPPED_KEYS_IGNORE });
  if (dropped.length > 0) throw droppedKeysError(dropped);
  const contentBytes = readFileSync(join(meta.link.path, "content", "content.json"));
  return { meta, path: meta.link.path, content: loaded.content, contentBytes };
}

/**
 * Turn the linked site `slug` into a local, editable one: a staging folder gets `contentBytes` as its document, the
 * linked folder's `content/media` and `public/images` (copies; the linked folder is only read), a `create` snapshot,
 * and a `site.json` with no link, revision 0, a new `siteId` and `deploy` as its block. Then the old link stub goes
 * to the trash (never deleted) and the staging folder takes its place; if that last rename fails, the stub comes back.
 */
export function convertLinkedSite(slug: string, contentBytes: Buffer, deploy: Record<string, unknown>): SiteMeta {
  const dir = siteDir(slug);
  const { meta, raw } = readMetaRecord(dir, slug);
  if (!meta.link) throw new SiteError("invalid_request", 400, NOT_LINKED);
  const linkedPath = meta.link.path;
  const root = sitesRoot();
  const staging = join(root, `.tmp-attach-${slug}-${randomBytes(4).toString("hex")}`);
  mkdirSync(staging);
  let next: SiteMeta;
  try {
    next = fillAttachedSite(staging, linkedPath, contentBytes, meta);
    const kept: Record<string, unknown> = { ...raw, deploy };
    delete kept.link;
    writeMeta(staging, next, kept);
  } catch (err) {
    // Only this call's own staging folder, which never holds a link (copies refuse them).
    rmSync(staging, { recursive: true, force: true });
    throw err;
  }
  const trashed = trashSite(slug);
  try {
    assertInside(root, staging);
    renameWithRetry(staging, dir);
  } catch (err) {
    try {
      restoreSite(trashed.entry);
    } catch (restoreErr) {
      console.error("[restoria/sites] the link stub stays in the trash; restore it from there", trashed.entry, restoreErr);
    }
    rmSync(staging, { recursive: true, force: true });
    throw err;
  }
  return next;
}

/** The attached site's files in `staging`, and its metadata. */
function fillAttachedSite(staging: string, linkedPath: string, contentBytes: Buffer, linked: SiteMeta): SiteMeta {
  const media = join(linkedPath, "content", "media");
  const images = join(linkedPath, "public", "images");
  // Both trees are checked before anything is copied, as for a duplicate.
  assertNoLinks(media);
  assertNoLinks(images);
  if (existsSync(media)) copyTree(media, join(staging, "content", "media"));
  if (existsSync(images)) copyTree(images, join(staging, "public", "images"));
  writeInside(staging, join(staging, "content", "content.json"), contentBytes);
  ensureMediaIndex(staging);
  writeSnapshot(staging, contentBytes.toString("utf8"), "create");
  const now = new Date().toISOString();
  return {
    ...linked,
    siteId: randomUUID(),
    source: { kind: "attached", ref: linkedPath },
    createdAt: now,
    updatedAt: now,
    revision: 0,
    link: null,
  };
}

/**
 * The parts of `unfilled` that `content` still holds as `example` has them. A part that is `null` (or absent) in the site is
 * filled: the file chose to leave it out, and the example's own value there is `null` too (`identity.legal`).
 */
function stillUnfilled(example: Content, content: Content, unfilled: readonly string[]): readonly string[] {
  const valueAt = (path: readonly (string | number)[]): unknown =>
    path.reduce<unknown>((value, part) => (Array.isArray(value) || isRecord(value) ? (value as Record<string | number, unknown>)[part] : undefined), content);
  return remainingUnfilled(example, content, unfilled)
    .filter((part) => unfilled.includes(part.field) && valueAt(part.path) != null)
    .map((part) => part.field);
}

function presetReport(seeded: ReturnType<typeof presetSeed>, preset: ClientPreset): PresetReport {
  const namesFolder = preset.photosFolder !== null;
  return {
    unfilled: seeded.handoff.unfilled,
    leftovers: siteLeftovers(seeded.example, seeded.content, seeded.handoff.unfilled),
    photosCopied: seeded.photos.files.length,
    photosSkipped: seeded.photos.skipped,
    photosFolderFound: namesFolder ? seeded.photos.folderFound : null,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Save, rename, media

function droppedKeysError(dropped: readonly string[]): SiteError {
  return new SiteError(
    "dropped_keys",
    400,
    ui("Το περιεχόμενο έχει πεδία που αυτή η έκδοση του επεξεργαστή δεν γνωρίζει και θα χάνονταν: {join}.", { join: dropped.join(", ") }),
  );
}

/**
 * Save a site's document (DESIGN §3.2): `stale` 409 unless `ifMatch` names this incarnation and revision;
 * `invalid_content` 400 (zod's message verbatim, which `describeInvalidContent` reads) or `dropped_keys` 400;
 * a `restore` first keeps the current document as `pre-restore` (a failure there stops the save: nothing is
 * written yet, and a restore must never lose the version it replaces); then an atomic write, revision + 1,
 * and a snapshot by the policy of `writeSnapshot`. That last snapshot is derived data written after the save
 * is already on disk, so it is best effort: a failure is logged and the save still answers its new revision —
 * a 500 there would make the tab retry with the old revision and wrongly report the site as changed elsewhere.
 */
/** How a save names its base revision and, on the local host, itself (`SAVE_ID_HEADER`). */
interface SaveOptions {
  readonly ifMatch: { siteId: string; revision: number };
  readonly reason: SaveReason;
  /** This save's own id, kept in `site.json` as `lastSaveId`. */
  readonly saveId?: string;
  /** The id of this tab's previous save, whose answer never came (`UNANSWERED_SAVE_HEADER`). */
  readonly unansweredSaveId?: string;
}

export function saveSiteContent(slug: string, raw: unknown, opts: SaveOptions): { revision: number; savedAt: string } {
  return withSaveLock(slug, () => saveSiteContentLocked(slug, raw, opts));
}

/** `saveSiteContent`'s work, run while holding the site's save lock. */
/**
 * The last save on disk is this tab's own whose answer was lost (M3): it reached the disk, so the tab's next save goes
 * on from it instead of being told that another tab saved. Several answers lost in a row (DATA-006) are a chain: each
 * save names the one before it and the same base, the last revision the tab heard back, which `site.json` records
 * with the save (`lastSaveBase`); a `site.json` from before that is read as the save right before.
 */
function isOwnUnansweredSave(opts: SaveOptions, meta: SiteMeta, metaRecord: Record<string, unknown>): boolean {
  if (!opts.unansweredSaveId || opts.ifMatch.siteId !== meta.siteId) return false;
  if (metaRecord.lastSaveId !== opts.unansweredSaveId) return false;
  const lastSaveBase = typeof metaRecord.lastSaveBase === "number" ? metaRecord.lastSaveBase : meta.revision - 1;
  return opts.ifMatch.revision === lastSaveBase;
}

/**
 * `raw` as the document a save stores, or the save's own refusal: `invalid_content` when this engine cannot read it,
 * `dropped_keys` when it would lose fields. A caller that changes other files first (`importRemoteContent`) asks this
 * before it touches anything.
 */
export function contentToSave(raw: unknown): Content {
  let content: Content;
  try {
    content = parseContent(raw);
  } catch (err) {
    throw new SiteError("invalid_content", 400, err instanceof Error ? err.message : String(err));
  }
  const dropped = findDroppedKeys(raw, content, { ignore: DROPPED_KEYS_IGNORE });
  if (dropped.length > 0) throw droppedKeysError(dropped);
  return content;
}

/** The Greek name the site's document on disk has (`effectiveSiteName`), or `null` when there is none or it cannot be read. */
function storedSiteName(file: string): string | null {
  if (!lexists(file)) return null;
  try {
    return effectiveSiteName(parseContent(JSON.parse(readFileSync(file, "utf8"))));
  } catch {
    return null;
  }
}

/**
 * The list name follows the site's name (`identity.name`, or the doctor's name while that is empty) as long as it is the
 * name the saved document had; «Μετονομασία…» makes them differ and the list name is left alone from then on
 * (RS-UX-FIX-02, UX-014). Only the list name changes: the public name is never written from here.
 */
function followedDisplayName(displayName: string, file: string, content: Content): string {
  const before = storedSiteName(file);
  const after = effectiveSiteName(content);
  if (before === null || before !== displayName.trim() || after === before) return displayName;
  try {
    return normalizeDisplayName(after);
  } catch {
    return displayName;
  }
}

function saveSiteContentLocked(slug: string, raw: unknown, opts: SaveOptions): { revision: number; savedAt: string } {
  // Read here, after the route has read the body, never earlier: the revision check needs the current site.json.
  const { dir, meta, raw: metaRecord } = writableSite(slug);
  const sameRevision = opts.ifMatch.siteId === meta.siteId && opts.ifMatch.revision === meta.revision;
  if (!sameRevision && !isOwnUnansweredSave(opts, meta, metaRecord)) {
    throw new SiteError("stale", 409, MESSAGES.stale, { revision: meta.revision });
  }
  const content = contentToSave(raw);

  const file = join(dir, "content", "content.json");
  if (opts.reason === "restore" && lexists(file)) {
    assertWriteTarget(dir, file);
    writeSnapshot(dir, readFileSync(file, "utf8"), "pre-restore");
  }
  const bytes = serializeSeededContent(content);
  const savedAt = new Date().toISOString();
  const displayName = followedDisplayName(meta.displayName, file, content);
  const next: SiteMeta = { ...meta, displayName, revision: meta.revision + 1, updatedAt: savedAt };
  // A save without an id leaves none (`undefined` is not written), so an older id can never match a later save.
  const lastSaveBase = opts.saveId ? opts.ifMatch.revision : undefined;
  writeMetaAndDocument(dir, file, bytes, next, { ...metaRecord, lastSaveId: opts.saveId, lastSaveBase });
  try {
    writeSnapshot(dir, bytes, opts.reason);
  } catch (err) {
    console.error("[restoria/sites] the save is on disk, but its history snapshot could not be written", slug, err);
  }
  return { revision: next.revision, savedAt };
}

/**
 * Write `site.json` with its new revision, then the document `file`. A stop between the two leaves the revision one
 * ahead of the document, never behind: every other tab then gets `stale`, and the tab whose answer was lost goes on
 * through `isOwnUnansweredSave` (`lastSaveId` and `lastSaveBase` are already in `site.json`). When the document cannot
 * be written, the previous `site.json` is put back (AUD-17-a-001).
 */
function writeMetaAndDocument(dir: string, file: string, bytes: string, meta: SiteMeta, record: Record<string, unknown>): void {
  assertWriteTarget(dir, file);
  const metaFile = join(dir, "site.json");
  const previousMeta = lexists(metaFile) ? readFileSync(metaFile) : null;
  writeMeta(dir, meta, record);
  try {
    writeInside(dir, file, bytes);
  } catch (err) {
    if (previousMeta !== null) writeInside(dir, metaFile, previousMeta);
    throw err;
  }
}

/** Change a site's display name (metadata only; allowed for a linked site, whose stub lives in the root). */
export function renameSite(slug: string, displayName: string): SiteMeta {
  const dir = siteDir(slug);
  const name = normalizeDisplayName(displayName);
  return withSaveLock(slug, () => {
    const { meta, raw } = readMetaRecord(dir, slug);
    const next = { ...meta, displayName: name };
    writeMeta(dir, next, raw);
    return next;
  });
}

/**
 * The site's `deploy` block (plan 35, `deploy-settings.ts`), or `null` when it has none; `invalid_content` 400
 * naming `site.json` when the block is malformed or holds a secret.
 */
export function readSiteDeploy(slug: string): SiteDeploy | null {
  return deployOf(readMetaRecord(siteDir(slug), slug).raw);
}

function deployOf(raw: Record<string, unknown>): SiteDeploy | null {
  if (raw.deploy === undefined || raw.deploy === null) return null;
  const deploy = parseDeploy(raw.deploy);
  if (!deploy) throw new SiteError("invalid_content", 400, MESSAGES.unreadableDeploy);
  return deploy;
}

/** What `readSiteDeployAndHandoff` answers for one site. */
interface DeployAndHandoff {
  deploy: SiteDeploy | null;
  handoff: SiteHandoff;
}

/** Each `site.json`'s last answer and the file's stamp (`fileStamp`), so an unchanged file is not parsed again. */
const deployCache = new Map<string, { stamp: string; value: DeployAndHandoff }>();

/**
 * Keep the `deploy` and `handoff` blocks of the `site.json` record `raw` (read for the listing) under `stamp`, the
 * stamp of the folder and file taken before the read. A block that cannot be read is not kept: `readSiteDeployAndHandoff`
 * then reads the file itself and refuses it as it always did.
 */
function rememberDeploy(file: string, stamp: string, raw: Record<string, unknown>): void {
  try {
    deployCache.set(file, { stamp, value: { deploy: deployOf(raw), handoff: parseHandoff(raw.handoff) } });
  } catch {
    deployCache.delete(file);
  }
}

/**
 * `readSiteDeploy` and `readSiteHandoff` from one read of `site.json` (the dashboard asks for every site). The answer
 * is kept until the file changes on disk: with hundreds of sites, parsing every `site.json` on each dashboard load
 * took seconds (audit 37 L-3). Callers get copies; a file that cannot be read is never kept.
 */
export function readSiteDeployAndHandoff(slug: string): DeployAndHandoff {
  validateSiteSlug(slug);
  const folder = resolve(sitesRoot(), slug);
  const file = join(folder, "site.json");
  // The folder's and the file's stamps (a link or a replaced folder changes them), taken before reading: a write
  // landing during the read changes them, so the next call reads again. Only a miss pays for `siteDir`'s full check.
  const stamp = `${fileStamp(folder)}|${fileStamp(file)}`;
  const cached = deployCache.get(file);
  if (cached && cached.stamp === stamp) return structuredClone(cached.value);
  const dir = siteDir(slug);
  const { raw } = readMetaRecord(dir, slug);
  const value = { deploy: deployOf(raw), handoff: parseHandoff(raw.handoff) };
  deployCache.set(file, { stamp, value });
  return structuredClone(value);
}

/** The site's `handoff` block (`client-preset.ts`, plan 36 task 6): what a client preset said about its handover. */
export function readSiteHandoff(slug: string): SiteHandoff {
  return parseHandoff(readMetaRecord(siteDir(slug), slug).raw.handoff);
}

/**
 * Drop `handoff.accounts` from the site's `site.json` once the client's «Πελάτες» record holds them (RS-UX-FIX-01: the
 * record is the one place; `site.json` goes to the client's repository). Every other key stays. A linked site is
 * `read_only` 403; a file without them is left as it is.
 */
export function removeSiteHandoffAccounts(slug: string): void {
  withSaveLock(slug, () => {
    const { dir, meta, raw } = writableSite(slug);
    if (!isRecord(raw.handoff) || !("accounts" in raw.handoff)) return;
    const handoff = Object.fromEntries(Object.entries(raw.handoff).filter(([key]) => key !== "accounts"));
    writeMeta(dir, meta, { ...raw, handoff });
  });
}

/** The site's own id (`site.json` `siteId`): what ties a GitHub repository to this site and no other (plan 35). */
export function readSiteId(slug: string): string {
  return readMetaRecord(siteDir(slug), slug).meta.siteId;
}

/**
 * Merge `patch` into the site's `deploy` block and write `site.json` (its other keys kept; `revision` and
 * `updatedAt` untouched, so no open editor tab turns `stale`). A linked site is `read_only` 403 — it is never
 * published from here; a result that is not a valid block, or holds a secret, is `invalid_request` 400 and
 * nothing is written. With `expectedSiteId` (the `siteId` read when the operation started), a site folder that
 * now holds another site — trashed and made again under the same name meanwhile — is `stale` 409, unwritten.
 */
export function updateSiteDeploy(slug: string, patch: DeployPatch, expectedSiteId?: string): SiteDeploy {
  return withSaveLock(slug, () => updateSiteDeployLocked(slug, patch, expectedSiteId));
}

/** `updateSiteDeploy`'s work, run while holding the site's save lock (`site.json` is read, changed and written). */
function updateSiteDeployLocked(slug: string, patch: DeployPatch, expectedSiteId?: string): SiteDeploy {
  const { dir, meta, raw } = writableSite(slug);
  if (expectedSiteId !== undefined && expectedSiteId !== meta.siteId) {
    throw new SiteError("stale", 409, MESSAGES.otherSite);
  }
  // A real change is timed for the GitHub backup (`needsBackup`); the backup's own record of itself is not one.
  const merged = stampDeployChange(raw.deploy, mergeDeploy(raw.deploy, patch), new Date());
  const deploy = parseDeploy(merged);
  if (!deploy) throw new SiteError("invalid_request", 400, MESSAGES.invalidDeploy);
  writeMeta(dir, meta, { ...raw, deploy: merged });
  return deploy;
}

/** The site's media (its own, or the linked repository's), each `url` served by `/restoria/sites/<slug>/media/…`. */
export function listSiteMedia(slug: string): MediaLibraryEntry[] {
  const dir = siteDir(slug);
  const meta = readMeta(dir, slug);
  const mediaDir = join(contentBase(dir, meta), "content", "media");
  if (!realInside(contentBase(dir, meta), mediaDir)) return [];
  // `readdirSync({recursive})` walks into linked folders too; list only what `resolveSiteFile` would serve.
  return listMediaLibrary(mediaDir)
    // A text note beside the photos (the stock photos' `LICENSE-NOTE.md`) is not media: the tab shows pictures.
    .filter((entry) => !entry.path.toLowerCase().endsWith(".md"))
    .map((entry) => ({ entry, rel: entry.path.slice("content/media/".length) }))
    .filter(({ rel }) => realInside(mediaDir, join(mediaDir, ...rel.split("/"))))
    .map(({ entry, rel }) => ({ ...entry, url: `/restoria/sites/${slug}/media/${rel.split("/").map(encodeURIComponent).join("/")}` }));
}

/**
 * Upload media straight into the site (DESIGN §3.2): the Worker's staged-media rules (`parseStagedMedia`:
 * a `content/media/` path with an image basename, png/jpg/webp/gif whose extension, declared type and magic
 * bytes agree, never SVG, 25 MiB each, at most 50), no overwrite of an existing file (`exists` 409), each
 * written atomically. Returns the fresh media list.
 */
export function writeSiteMedia(slug: string, files: { path: string; dataUrl: string }[]): MediaLibraryEntry[] {
  const dir = assertWritableSite(slug);
  const valid = parseStagedMedia({ stagedMedia: files });
  if (!valid) throw new SiteError("invalid_media", 400, MESSAGES.invalidMedia);
  const targets = valid.map((file) => ({ file, target: join(dir, ...file.path.split("/")) }));
  const seen = new Set<string>();
  for (const { file, target } of targets) {
    assertWriteTarget(dir, target);
    const key = file.path.toLowerCase();
    if (lexists(target) || seen.has(key)) {
      throw new SiteError(
        "exists",
        409,
        ui("Υπάρχει ήδη αρχείο με το όνομα {slice}. Μετονομάστε το αρχείο και δοκιμάστε ξανά.", { slice: file.path.slice("content/media/".length) }),
      );
    }
    seen.add(key);
  }
  for (const { file, target } of targets) {
    writeInside(dir, target, Buffer.from(base64FromDataUrl(file.dataUrl), "base64"));
  }
  return listSiteMedia(slug);
}

/** The bytes of one photo of the site's media (a `content/media/…` path), or `null` when the site has no such file to serve. */
export function readSiteMediaFile(slug: string, mediaPath: string): Buffer | null {
  if (!isValidMediaPath(mediaPath)) return null;
  const file = resolveSiteFile(slug, "media", mediaPath.slice(MEDIA_PATH_PREFIX.length).split("/"));
  return file === null ? null : readFileSync(file);
}

/**
 * Writes one file the editor made itself (a blurred copy of a photo) into the site's media, replacing the file of the
 * same name: the same input gives the same file, so writing it again changes nothing. The path rules are the
 * upload's (`isValidMediaPath`); a linked site is `read_only` 403. Returns the fresh media list.
 */
export function replaceSiteMedia(slug: string, mediaPath: string, bytes: Uint8Array): MediaLibraryEntry[] {
  const dir = assertWritableSite(slug);
  if (!isValidMediaPath(mediaPath)) throw new SiteError("invalid_media", 400, MESSAGES.invalidMedia);
  writeInside(dir, join(dir, ...mediaPath.split("/")), bytes);
  return listSiteMedia(slug);
}

/** The `_index.json` of site folder `dir`: the file's path, and its entries (an absent or unreadable file is no entries). */
function readMediaIndexFile(dir: string): { file: string; entries: Record<string, unknown> } {
  const file = join(dir, "content", "media", "_index.json");
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    const isObject = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed);
    return { file, entries: isObject ? (parsed as Record<string, unknown>) : {} };
  } catch {
    return { file, entries: {} };
  }
}

/** Moves the `_index.json` entry (alt text, sizes) of `from` to `to`, or drops it when `to` is `null`; nothing when it has none. */
function moveMediaIndexEntry(dir: string, from: string, to: string | null): void {
  const { file, entries } = readMediaIndexFile(dir);
  if (!(from in entries)) return;
  const { [from]: entry, ...rest } = entries;
  const next = to === null ? rest : { ...rest, [to]: entry };
  writeInside(dir, file, `${JSON.stringify(next, null, 2)}\n`);
}

/** The target of one of the site's media paths, after the path rules and the containment check. */
function mediaTarget(dir: string, mediaPath: string): string {
  if (!isValidMediaPath(mediaPath)) throw new SiteError("invalid_media", 400, MESSAGES.invalidMedia);
  const target = join(dir, ...mediaPath.split("/"));
  assertWriteTarget(dir, target);
  return target;
}

/**
 * Deletes one photo of the site (UXF-05) unless the document still uses it (`guardMediaDelete`: `409` naming the
 * pages, blocks and settings). The file is not erased: it moves to `.history/media/<stamp>/`, where a replaced
 * photo goes too, so a deleted photo can be found again. Returns the fresh media list.
 */
export function deleteSiteMedia(slug: string, mediaPath: string): MediaLibraryEntry[] {
  const dir = assertWritableSite(slug);
  const target = mediaTarget(dir, mediaPath);
  if (!lexists(target)) throw new SiteError("not_found", 404, ui("Η φωτογραφία δεν βρέθηκε."));
  const verdict = guardMediaDelete(readSite(slug).content, mediaPath);
  if (!verdict.ok) throw new SiteError("invalid_request", 409, verdict.message);
  const keptDir = replacedMediaDir(dir, new Date());
  const kept = join(keptDir, ...mediaPath.split("/"));
  assertWriteTarget(dir, kept);
  mkdirSync(dirname(kept), { recursive: true });
  renameWithRetry(target, kept);
  keepMediaIndexEntry(dir, keptDir, mediaPath);
  moveMediaIndexEntry(dir, mediaPath, null);
  return listSiteMedia(slug);
}

/**
 * Next to the files a delete keeps in `.history/media/<stamp>/`: their `_index.json` entries (alt text, sizes), so a
 * restore brings those back too. A dot name, which no media path can have (they all start with `content/media/`).
 */
const KEPT_INDEX_FILE = ".index-entries.json";

/** Copies the `_index.json` entry of `mediaPath`, if it has one, into the kept folder's `KEPT_INDEX_FILE`. */
function keepMediaIndexEntry(dir: string, keptDir: string, mediaPath: string): void {
  const { entries } = readMediaIndexFile(dir);
  if (!(mediaPath in entries)) return;
  const file = join(keptDir, KEPT_INDEX_FILE);
  const kept = readJsonRecord(file);
  writeInside(dir, file, `${JSON.stringify({ ...kept, [mediaPath]: entries[mediaPath] }, null, 2)}\n`);
}

/** A JSON object file's entries; `{}` when it is missing or not an object. */
function readJsonRecord(file: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The newest `.history/media/<stamp>/` folder that holds a kept copy of `mediaPath`, or `null`. */
function newestKeptMediaDir(dir: string, mediaPath: string): string | null {
  const root = join(dir, HISTORY_DIR, "media");
  if (!existsSync(root)) return null;
  // The stamps are ISO times, so the newest sorts last.
  const stamps = readdirSync(root).sort().reverse();
  for (const stamp of stamps) {
    const keptDir = join(root, stamp);
    if (lexists(join(keptDir, ...mediaPath.split("/")))) return keptDir;
  }
  return null;
}

/**
 * Brings a deleted photo back (UXF3-E, C2-09): the newest copy a delete kept moves back to `mediaPath`, with its
 * `_index.json` entry. Refuses a path a file has now (`exists` 409: a new photo of that name is never overwritten) and
 * a photo nothing kept (`not_found` 404). Returns the fresh media list.
 */
export function restoreSiteMedia(slug: string, mediaPath: string): MediaLibraryEntry[] {
  const dir = assertWritableSite(slug);
  const target = mediaTarget(dir, mediaPath);
  if (lexists(target)) throw new SiteError("exists", 409, ui("Υπάρχει ήδη αρχείο με αυτό το όνομα."));
  const keptDir = newestKeptMediaDir(dir, mediaPath);
  if (keptDir === null) throw new SiteError("not_found", 404, ui("Η φωτογραφία δεν βρέθηκε."));
  const kept = join(keptDir, ...mediaPath.split("/"));
  assertWriteTarget(dir, kept);
  mkdirSync(dirname(target), { recursive: true });
  assertWriteTarget(dir, target);
  moveBackExclusive(kept, target);
  restoreMediaIndexEntry(dir, keptDir, mediaPath);
  return listSiteMedia(slug);
}

/**
 * Moves the kept copy `from` back to `to` only while `to` is free (UXF3-E2 review F1). A rename would not do: on
 * Windows it replaces a file of that name, so a photo uploaded under it between the check and the move would be lost.
 * An exclusive copy is refused by the system at once instead (`exists` 409); a copy another restore took back first is
 * `not_found` 404. The kept copy then goes; if a scanner holds it, it stays in `.history`, which harms nothing.
 */
export function moveBackExclusive(from: string, to: string): void {
  try {
    copyFileSync(from, to, constants.COPYFILE_EXCL);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "EEXIST") throw new SiteError("exists", 409, ui("Υπάρχει ήδη αρχείο με αυτό το όνομα."));
    if (code === "ENOENT") throw new SiteError("not_found", 404, ui("Η φωτογραφία δεν βρέθηκε."));
    throw err;
  }
  try {
    unlinkSync(from);
  } catch {
    // Left in `.history/media`: a later delete keeps a newer copy, which a restore takes first.
  }
}

/** Puts the kept `_index.json` entry of `mediaPath` back, and takes it out of the kept folder's list. */
function restoreMediaIndexEntry(dir: string, keptDir: string, mediaPath: string): void {
  const keptFile = join(keptDir, KEPT_INDEX_FILE);
  const { [mediaPath]: entry, ...rest } = readJsonRecord(keptFile);
  if (entry === undefined) return;
  const { file, entries } = readMediaIndexFile(dir);
  writeInside(dir, file, `${JSON.stringify({ ...entries, [mediaPath]: entry }, null, 2)}\n`);
  writeInside(dir, keptFile, `${JSON.stringify(rest, null, 2)}\n`);
}

/**
 * Renames one photo of the site to `newPath` (the editor chose it with `renamedMediaPath`; this re-checks the path
 * rules and refuses a name a file already has, `exists` 409). The file and its `_index.json` entry move; the
 * references in the document are the editor's to rewrite (in the live document and its undo steps, then saved at once).
 * Returns the fresh media list.
 */
export function renameSiteMedia(slug: string, mediaPath: string, newPath: string): MediaLibraryEntry[] {
  const dir = assertWritableSite(slug);
  const target = mediaTarget(dir, mediaPath);
  const destination = mediaTarget(dir, newPath);
  if (!lexists(target)) throw new SiteError("not_found", 404, ui("Η φωτογραφία δεν βρέθηκε."));
  // A rename keeps the folder: moving a photo to another folder is not what the editor asks for.
  if (dirname(target) !== dirname(destination)) throw new SiteError("invalid_media", 400, MESSAGES.invalidMedia);
  // The file's bytes decide its type, so the extension stays (a .png renamed to .jpg would fail the next publish).
  if (extname(target).toLowerCase() !== extname(destination).toLowerCase()) throw new SiteError("invalid_media", 400, MESSAGES.invalidMedia);
  const takenName = listSiteMedia(slug).some((entry) => entry.path !== mediaPath && entry.path.toLowerCase() === newPath.toLowerCase());
  if (takenName) throw new SiteError("exists", 409, ui("Υπάρχει ήδη αρχείο με αυτό το όνομα."));
  renameWithRetry(target, destination);
  moveMediaIndexEntry(dir, mediaPath, newPath);
  return listSiteMedia(slug);
}

/**
 * The file `segments` names in a site's (or its linked repository's) `content/media` or `public/images`, or
 * `null`: segments percent-decoded once more and refused when empty, `.`/`..`, or holding `/`, `\`, `:` or a
 * control character; an extension allowlist (media: png jpg jpeg webp gif svg avif ico webm mp4 mov; public: png
 * jpg jpeg webp gif avif mp4 webm, under `images/` only; never `_index.json`); lexical and real-path containment in the area.
 */
export function resolveSiteFile(slug: string, area: "media" | "public", segments: string[]): string | null {
  let dir: string;
  let meta: SiteMeta;
  try {
    dir = siteDir(slug);
    meta = readMeta(dir, slug);
  } catch {
    return null;
  }
  const decoded: string[] = [];
  for (const segment of segments) {
    let value = segment;
    if (value.includes("%")) {
      try {
        value = decodeURIComponent(value);
      } catch {
        return null;
      }
    }
    if (!value || value === "." || value === ".." || /[/\\:\u0000-\u001f\u007f]/.test(value)) return null;
    decoded.push(value);
  }
  if (decoded.length === 0) return null;
  const ext = decoded[decoded.length - 1].includes(".") ? decoded[decoded.length - 1].split(".").pop()!.toLowerCase() : "";
  const base = contentBase(dir, meta);
  let areaRoot: string;
  if (area === "media") {
    if (!MEDIA_EXTENSIONS.has(ext)) return null;
    areaRoot = join(base, "content", "media");
  } else {
    if (!PUBLIC_EXTENSIONS.has(ext) || decoded[0] !== "images" || decoded.length < 2) return null;
    areaRoot = join(base, "public");
  }
  const file = resolve(areaRoot, ...decoded);
  if (!isInside(resolve(areaRoot), file) || !lexists(file)) return null;
  if (!realInside(base, areaRoot) || !realInside(areaRoot, file)) return null;
  return statSync(file).isFile() ? file : null;
}

// ---------------------------------------------------------------------------------------------------------
// Trash

/** `2026-09-29T10:11:12.345Z` → `20260929T101112345Z`. */
function trashStamp(date: Date): string {
  return date.toISOString().replace(/[-:.]/g, "");
}

function trashStampToIso(stamp: string): string {
  return `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(9, 11)}:${stamp.slice(11, 13)}:${stamp.slice(13, 15)}.${stamp.slice(15, 18)}Z`;
}

/** `.trash/`, created on demand: a real folder whose real path is inside the root's. */
function trashDir(): string {
  const root = sitesRoot();
  const dir = join(root, TRASH_DIR);
  mkdirSync(dir, { recursive: true });
  if (lstatSync(dir).isSymbolicLink() || !realInside(root, dir)) throw outside();
  return dir;
}

/** Move a whole site folder into or out of the trash: one another program holds open is `io_error` 500, in Greek. */
function moveSiteFolder(from: string, to: string): void {
  try {
    renameWithRetry(from, to);
  } catch (err) {
    if (isBusyCode(err)) throw new SiteError("io_error", 500, MESSAGES.busy);
    throw err;
  }
}

/** The file-system codes Windows answers when another program holds a file of the folder open. */
function isBusyCode(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException).code;
  return code === "EPERM" || code === "EBUSY" || code === "EACCES";
}

/**
 * The folder of trash entry `entry` in `trash`: a `<slug>--<stamp>` name (`TRASH_ENTRY_RE`) directly in `.trash`,
 * a real folder (not a link) whose real path is inside it — else `invalid_request` 400, or `not_found` 404 when
 * nothing is there. `listTrash` lists only the entries that pass, and `restoreSite` restores only those.
 */
function trashEntryDir(trash: string, entry: string): string {
  const invalid = () => new SiteError("invalid_request", 400, MESSAGES.invalidTrashEntry);
  if (typeof entry !== "string" || !TRASH_ENTRY_RE.test(entry)) throw invalid();
  const dir = resolve(trash, entry);
  if (dirname(dir) !== resolve(trash)) throw invalid();
  if (!lexists(dir)) throw new SiteError("not_found", 404, ui("Ο ιστότοπος δεν βρέθηκε στον κάδο."));
  const stat = lstatSync(dir);
  if (stat.isSymbolicLink() || !stat.isDirectory() || !realInside(trash, dir)) throw invalid();
  return dir;
}

/**
 * Move a site to `.trash/<slug>--<stamp>/` (never deleted; a linked site moves only its stub). A folder whose
 * `site.json` cannot be read or is missing still moves, listed under its folder name; no folder is `not_found`.
 */
export function trashSite(slug: string): TrashEntry {
  const dir = siteDir(slug);
  let displayName = slug;
  try {
    displayName = readMeta(dir, slug).displayName;
  } catch (err) {
    if (!unreadableMetaReason(dir, err)) throw err;
  }
  const trash = trashDir();
  let time = Date.now();
  while (lexists(join(trash, `${slug}--${trashStamp(new Date(time))}`))) time += 1;
  const stamp = trashStamp(new Date(time));
  const entry = `${slug}--${stamp}`;
  const target = join(trash, entry);
  assertInside(sitesRoot(), dir);
  assertInside(trash, target);
  moveSiteFolder(dir, target);
  return { entry, slug, displayName, trashedAt: trashStampToIso(stamp) };
}

/** Each trash entry's last facts and the stamp of its folder and `site.json` (`fileStamp`), per sites root. */
const trashListingCache = new Map<string, Map<string, { stamp: string; facts: TrashEntry }>>();

/**
 * What is in the trash, most recently deleted first. An entry's facts are kept until its folder or `site.json`
 * changes, so a dashboard reload does not parse every trashed `site.json` again (every «Νέο δείγμα» adds one).
 */
export function listTrash(): TrashEntry[] {
  const root = sitesRoot();
  const trash = join(root, TRASH_DIR);
  if (!lexists(trash) || lstatSync(trash).isSymbolicLink() || !realInside(root, trash)) {
    trashListingCache.delete(root);
    return [];
  }
  const previous = trashListingCache.get(root) ?? new Map<string, { stamp: string; facts: TrashEntry }>();
  // Rebuilt on every call, so an entry that is gone (restored, deleted) leaves the cache too.
  const current = new Map<string, { stamp: string; facts: TrashEntry }>();
  const entries: TrashEntry[] = [];
  for (const entry of readdirSync(trash)) {
    let dir: string;
    try {
      dir = trashEntryDir(trash, entry);
    } catch {
      continue;
    }
    // Taken before reading: a write landing during the read changes it, so the next call reads again.
    const stamp = `${fileStamp(dir)}|${fileStamp(join(dir, "site.json"))}`;
    const cached = previous.get(entry);
    if (cached && cached.stamp === stamp) {
      current.set(entry, cached);
      entries.push({ ...cached.facts });
      continue;
    }
    const { facts, readable } = trashEntryFacts(dir, entry);
    // A folder-name fallback is not kept: the next call reads `site.json` again, so one failed read is not forever.
    if (readable) current.set(entry, { stamp, facts });
    entries.push({ ...facts });
  }
  trashListingCache.set(root, current);
  return entries.sort((a, b) => b.trashedAt.localeCompare(a.trashedAt) || a.entry.localeCompare(b.entry));
}

/**
 * What the trash list shows of the entry folder `dir` named `entry` (an unreadable `site.json`: its folder name,
 * and `readable` false, so the caller does not keep that fallback).
 */
function trashEntryFacts(dir: string, entry: string): { facts: TrashEntry; readable: boolean } {
  const slug = entry.slice(0, entry.lastIndexOf("--"));
  let displayName = slug;
  let published = false;
  let linked = false;
  let readable = true;
  try {
    const record = readMetaRecord(dir, slug);
    displayName = record.meta.displayName;
    published = isRecord(record.raw.deploy);
    linked = record.meta.link !== null;
  } catch {
    // listed under its folder name
    readable = false;
  }
  const trashedAt = trashStampToIso(entry.slice(entry.lastIndexOf("--") + 2));
  const facts = { entry, slug, displayName, trashedAt, ...(published ? { published: true } : {}), ...(linked ? { linked: true } : {}) };
  return { facts, readable };
}

/**
 * The name an entry folder takes while `deleteTrashEntry` removes it: no longer `TRASH_ENTRY_RE`, so it is never
 * listed or restored half-removed.
 */
const DELETING_PREFIX = ".deleting-";

const TRASH_LINK_MESSAGE =
  "Ο φάκελος του κάδου περιέχει συντομεύσεις προς άλλους φακέλους, οπότε δεν διαγράφεται από εδώ· έτσι δεν αγγίζεται ποτέ τίποτα έξω από τον κάδο.";

/**
 * Remove trash entry `entry` from this computer for good (plan 41): its whole folder, with the history kept inside
 * it. Only a real folder directly in `.trash` (`trashEntryDir`) holding no link at any depth is removed, so nothing
 * outside the trash is ever reached; a linked site's entry is only its `site.json` stub, and the repository it
 * names is never read or touched. Online copies (GitHub, Cloudflare) are not touched either. A folder another
 * program holds open is `busy` and stays whole: it is first renamed (which Windows refuses while a file in it is
 * open), and only then removed.
 */
export function deleteTrashEntry(entry: string): TrashEntry {
  const trash = trashDir();
  const dir = trashEntryDir(trash, entry);
  const { facts } = trashEntryFacts(dir, entry);
  assertNoTrashLinks(dir);
  const doomed = join(trash, `${DELETING_PREFIX}${entry}`);
  assertInside(trash, doomed);
  // A crash between the rename and the removal leaves this folder behind: it is removed first, with the same checks.
  if (lexists(doomed)) removeTrashFolder(trash, doomed);
  moveSiteFolder(dir, doomed);
  try {
    removeTrashFolder(trash, doomed);
  } catch (err) {
    // Whatever was left goes back under its own name, so it is listed again and can be deleted later.
    putBackTrashEntry(doomed, dir);
    throw err;
  }
  return facts;
}

/** An entry «Άδειασμα κάδου» could not remove, with the sentence saying why (e.g. a program holds it open). */
export interface KeptTrashEntry {
  entry: string;
  displayName: string;
  message: string;
}

/** `assertNoLinks` with the trash's own sentence: a folder holding a link is never removed. */
function assertNoTrashLinks(dir: string): void {
  try {
    assertNoLinks(dir);
  } catch (err) {
    if (err instanceof SiteError && err.code === "unsafe_link") throw new SiteError("unsafe_link", 400, TRASH_LINK_MESSAGE);
    throw err;
  }
}

/** Remove `dir`, a real folder directly in `trash` holding no link; a file another program holds open is `busy`. */
function removeTrashFolder(trash: string, dir: string): void {
  const stat = lstatSync(dir);
  if (stat.isSymbolicLink() || !stat.isDirectory() || dirname(dir) !== trash || !realInside(trash, dir)) throw outside();
  assertNoTrashLinks(dir);
  try {
    rmSync(dir, { recursive: true });
  } catch (err) {
    if (isBusyCode(err)) throw new SiteError("io_error", 500, MESSAGES.busy);
    throw err;
  }
}

/** A removal that failed half-way: the rest of the folder takes its entry name back (logged when even that fails). */
function putBackTrashEntry(doomed: string, dir: string): void {
  try {
    if (lexists(doomed)) renameWithRetry(doomed, dir);
  } catch (err) {
    console.error("[restoria/sites] a trash entry could not get its name back after a failed delete", doomed, err);
  }
}

/**
 * Move a trashed site back (DESIGN §3.2): `entry` must match `<slug>--<stamp>`, name a real folder directly in
 * `.trash` (a link is refused: `invalid_request` 400; a missing one `not_found` 404) that holds a site. It
 * returns under its own slug, or under `opts.slug` (then `site.json` gets the new slug and its `deploy` block
 * moves to `previousDeploys`, `retireDeploy`); a taken slug is `exists` 409.
 */
export function restoreSite(entry: string, opts: { slug?: string } = {}): SiteMeta {
  const trash = trashDir();
  const source = trashEntryDir(trash, entry);
  const originalSlug = entry.slice(0, entry.lastIndexOf("--"));
  validateSiteSlug(originalSlug);
  const slug = opts.slug ?? originalSlug;
  const target = siteDir(slug);
  if (lexists(target)) {
    throw new SiteError(
      "exists",
      409,
      ui("Υπάρχει ήδη ιστότοπος με το όνομα φακέλου «{slug}». Επαναφέρετέ τον με άλλο όνομα φακέλου.", { slug }),
    );
  }
  // A folder trashed with an unreadable or missing `site.json` comes back as it went (and is listed as broken again).
  let record: MetaRecord | null = null;
  try {
    record = readMetaRecord(source, originalSlug);
  } catch (err) {
    if (!unreadableMetaReason(source, err)) throw err;
  }
  assertInside(trash, source);
  assertInside(sitesRoot(), target);
  if (!record) {
    moveSiteFolder(source, target);
    return standInMeta(target, slug);
  }
  const restored = { ...record.meta, slug };
  if (slug === originalSlug) {
    moveSiteFolder(source, target);
    return restored;
  }
  // Under another folder name, site.json is rewritten while still in the trash and only then moved: a failed move
  // never leaves a site under the new name that still carries the old site's publishing record.
  const metaFile = join(source, "site.json");
  const before = readFileSync(metaFile);
  writeMeta(source, restored, retireDeploy(record.raw, originalSlug));
  dropMetaBackup(source);
  try {
    moveSiteFolder(source, target);
  } catch (err) {
    putBackMeta(source, metaFile, before);
    throw err;
  }
  return restored;
}

/** Where `restoreSite` keeps the `deploy` blocks a site had under earlier folder names. */
export const PREVIOUS_DEPLOYS_KEY = "previousDeploys";

/**
 * The `site.json` keys of a site restored under a folder name other than `fromSlug`: the repository, Worker and
 * backup belong to the old name (plan 35), so the site comes back unpublished — but its `deploy` block is kept
 * under `previousDeploys`, the only local record of a site that may still be online.
 */
function retireDeploy(raw: Record<string, unknown>, fromSlug: string): Record<string, unknown> {
  const kept = { ...raw };
  delete kept.deploy;
  if (raw.deploy === undefined || raw.deploy === null) return kept;
  const earlier = Array.isArray(raw[PREVIOUS_DEPLOYS_KEY]) ? (raw[PREVIOUS_DEPLOYS_KEY] as unknown[]) : [];
  const retired = { slug: fromSlug, retiredAt: new Date().toISOString(), deploy: raw.deploy };
  return { ...kept, [PREVIOUS_DEPLOYS_KEY]: [...earlier, retired] };
}

/** A restore whose move failed puts the trashed site's own `site.json` back, so it can be restored as it was. */
function putBackMeta(dir: string, metaFile: string, bytes: Buffer): void {
  try {
    writeInside(dir, metaFile, bytes);
  } catch (err) {
    console.error("[restoria/sites] a trashed site.json could not be put back after a failed restore", metaFile, err);
  }
}
