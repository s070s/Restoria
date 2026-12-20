/**
 * One site's last page compare, under `data/compare/<slug>/`: the pictures of the differing views, the saved result
 * (`result.json`) and the trees and builds the compare needs again (`before-tree/`, `before-out/`, `after-out/`).
 * An acceptance of differences names their hash, so it counts for exactly those views of that engine.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { controlPlaneDataDir } from "../lib/db";
import { validateSiteSlug, writeFileAtomic } from "../lib/sites";
import { publishError } from "./errors";
import type { CompareView, PageCompareResult } from "./page-compare";

/** `before_push`: the site as it is against its upgraded build. `live`: the deployed pages against that build. */
type CompareKind = "before_push" | "live";

export interface SavedCompare {
  readonly kind: CompareKind;
  readonly engineSha: string;
  readonly at: string;
  readonly result: PageCompareResult;
  readonly differencesHash: string;
}

/** The folders of one compare; only `pictureDir` is made, the others are filled by the build that needs them. */
export interface CompareFolders {
  readonly pictureDir: string;
  readonly afterOut: string;
  readonly beforeOut: string;
  readonly beforeTree: string;
}

const RESULT_FILE = "result.json";
/** The live compare's own folder (its result and pictures): a later upgrade's `startCompare` leaves it. */
const LIVE_FOLDER = "live";
/** `pending-<commit>.json` in the live folder while that commit's compare waits or runs (`markLiveComparePending`). */
const PENDING_PREFIX = "pending-";
const COMMIT = /^[0-9a-f]{7,40}$/i;
/** The view's number (at least three digits; four from view 1,000 on), its width, colour scheme and side. */
const PICTURE_NAME = /^[0-9]{3,}-(390|1280)-(light|dark)-(before|after)\.png$/;

/** `data/compare/<slug>`; a slug has no dot or slash, so the folder is never another one (`.browser-profile`). */
export function compareDir(slug: string): string {
  validateSiteSlug(slug);
  return join(controlPlaneDataDir(), "compare", slug);
}

/** The folder of the compare of `kind`: the live one is its own, apart from the compare before the push. */
function resultDir(slug: string, kind: CompareKind): string {
  const dir = compareDir(slug);
  return kind === "live" ? join(dir, LIVE_FOLDER) : dir;
}

/** The pictures of the live compare: not `compareFolders(slug).pictureDir`, which the compare before the push uses. */
export function livePictureDir(slug: string): string {
  return join(resultDir(slug, "live"), "pictures");
}

export function compareFolders(slug: string): CompareFolders {
  const dir = compareDir(slug);
  return { pictureDir: join(dir, "pictures"), afterOut: join(dir, "after-out"), beforeOut: join(dir, "before-out"), beforeTree: join(dir, "before-tree") };
}

/**
 * The live compare runs without the site's lock, so this process notes what it holds: the sites whose folder a live
 * compare is reading now, and how many compares each site has started (a waiting live compare then sees that the kept
 * build is a newer run's).
 */
const liveCompareRunning = new Set<string>();
const comparesStarted = new Map<string, number>();

/** Held while a live compare reads the site's folder; the returned function lets it go. */
export function holdCompare(slug: string): () => void {
  liveCompareRunning.add(slug);
  return () => void liveCompareRunning.delete(slug);
}

/** `true` while a live compare reads the site's folder: a rollback waits, as a new upgrade does. */
export function isCompareHeld(slug: string): boolean {
  return liveCompareRunning.has(slug);
}

export function startedCompares(slug: string): number {
  return comparesStarted.get(slug) ?? 0;
}

/** The site's last compare removed (its live compare's folder stays), its folder made again; `busy` while its live compare runs. */
export function startCompare(slug: string): CompareFolders {
  if (isCompareHeld(slug)) throw publishError("busy", { slug });
  comparesStarted.set(slug, startedCompares(slug) + 1);
  const dir = compareDir(slug);
  if (existsSync(dir)) {
    for (const entry of readdirSync(dir)) {
      if (entry !== LIVE_FOLDER) rmSync(join(dir, entry), { recursive: true, force: true });
    }
  }
  const folders = compareFolders(slug);
  mkdirSync(folders.pictureDir, { recursive: true });
  return folders;
}

/** The upgraded build kept for the live compare, removed: it is a whole built site. */
export function discardKeptBuild(slug: string): void {
  rmSync(compareFolders(slug).afterOut, { recursive: true, force: true });
}

/** A live compare that was asked for and has not ended: the pushed commit, and when (ms). */
interface PendingLiveCompare {
  readonly slug: string;
  readonly sha: string;
  readonly since: number;
}

/**
 * The file that says the live compare of one pushed commit waits or runs (one per commit: a later push's compare may
 * wait beside it). It outlives the editor, so a compare an editor never ended is noticed by the next one.
 */
function pendingFile(slug: string, sha: string): string {
  if (!COMMIT.test(sha)) throw new Error("not a commit id");
  return join(resultDir(slug, "live"), `${PENDING_PREFIX}${sha}.json`);
}

/** Noted when a live compare is asked for; `clearLiveComparePending` removes it whatever the compare's end. */
export function markLiveComparePending(slug: string, sha: string, since: number): void {
  mkdirSync(resultDir(slug, "live"), { recursive: true });
  writeFileAtomic(pendingFile(slug, sha), `${JSON.stringify({ since })}\n`);
}

export function clearLiveComparePending(slug: string, sha: string): void {
  rmSync(pendingFile(slug, sha), { force: true });
}

/** Every live compare that was asked for and has not ended (a file that cannot be read is left out). */
export function pendingLiveCompares(): PendingLiveCompare[] {
  const root = join(controlPlaneDataDir(), "compare");
  if (!existsSync(root)) return [];
  const pending: PendingLiveCompare[] = [];
  for (const slug of readdirSync(root)) {
    const liveDir = join(root, slug, LIVE_FOLDER);
    if (existsSync(liveDir)) pending.push(...pendingInLiveFolder(slug, liveDir));
  }
  return pending;
}

/** The pending live compares noted in one site's live folder. */
function pendingInLiveFolder(slug: string, liveDir: string): PendingLiveCompare[] {
  const pending: PendingLiveCompare[] = [];
  for (const name of readdirSync(liveDir)) {
    const sha = name.startsWith(PENDING_PREFIX) && name.endsWith(".json") ? name.slice(PENDING_PREFIX.length, -".json".length) : "";
    if (!COMMIT.test(sha)) continue;
    try {
      const value = JSON.parse(readFileSync(join(liveDir, name), "utf8")) as { since?: unknown };
      if (typeof value.since === "number") pending.push({ slug, sha, since: value.since });
    } catch {
      // A half-written file: left out, as a compare that was never asked for.
    }
  }
  return pending;
}

export function differencesHash(engineSha: string, differences: readonly CompareView[]): string {
  const views = differences.map((view) => `${view.path} ${view.width} ${view.scheme}`).sort();
  return createHash("sha256").update(JSON.stringify([engineSha, views])).digest("hex");
}

export function saveCompare(slug: string, saved: SavedCompare): void {
  const dir = resultDir(slug, saved.kind);
  mkdirSync(dir, { recursive: true });
  writeFileAtomic(join(dir, RESULT_FILE), `${JSON.stringify(saved, null, 2)}\n`);
}

/** The saved compare of `kind`, or `null` when there is none or its file cannot be read. */
export function readCompare(slug: string, kind: CompareKind = "before_push"): SavedCompare | null {
  const file = join(resultDir(slug, kind), RESULT_FILE);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as SavedCompare;
  } catch {
    return null;
  }
}

/** One picture's file, only for a name the compare itself writes, so no other file can be asked for. */
export function picturePath(slug: string, name: string, kind: CompareKind = "before_push"): string | null {
  if (!PICTURE_NAME.test(name)) return null;
  const pictureDir = kind === "live" ? livePictureDir(slug) : compareFolders(slug).pictureDir;
  const file = join(pictureDir, name);
  return existsSync(file) ? file : null;
}
