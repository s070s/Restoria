/**
 * Google fonts stored in the site (plan 39 A4), the editor's half: before a publish or an engine upgrade is
 * committed, every Google font the site's build asks for is downloaded once from Google and stored in the site's
 * working copy, `content/fonts/` with its list `fonts.json` (`src/lib/stored-fonts.ts` has the format and the
 * request). The site's build on Cloudflare then loads the stored files with `next/font/local` and never asks
 * Google: the network is needed on the Owner's PC only, at publish.
 *
 * - A font stored with the current character set (`FONT_SUBSET`) whose every file is there is kept: publishing an
 *   unchanged site downloads nothing.
 * - One CSS request per font, then each distinct file once. The answer must be exactly the expected faces, as
 *   woff2 files on fonts.gstatic.com, under the size limits; anything else counts as not downloaded.
 * - A font that was not downloaded keeps its older stored copy when there is one; otherwise it is left out, its
 *   build asks Google as before, and the plan says so (`fontStoreSentences`). Nothing else stops.
 * - The folder holds the list, its files and one `<family>-ofl.txt` per font: the copyright line read from the font
 *   file and the SIL Open Font License text, which the license asks to travel with every copy (OFL §2; AUD-24-a-001).
 *   A family not under the OFL is not stored; its build asks Google, as when a download fails. A font stored earlier
 *   gets its license file from its stored file, with no download. A font the site no longer uses is removed, and a
 *   site with no Google font has no folder.
 * - Downloads stay in memory for the editor's run (`DownloadCache`): a plan's download serves its confirmed run,
 *   and every other site with the same font («Αναβάθμιση όλων…»).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { googleFontRequests, type GoogleFontRequest } from "@/lib/fonts-codegen";
import { googleFamilyInfo } from "@/lib/google-fonts";
import { parseContent } from "@/lib/schema";
import {
  cssFaces,
  findStoredFont,
  FONT_SUBSET,
  fontRequest,
  parseStoredFontsList,
  STORED_FONTS_FOLDER,
  STORED_FONTS_LIST,
  storedFileName,
  storedFontsListText,
  storedLicenseName,
  type CssFace,
  type FontRequest,
  type StoredFace,
  type StoredFont,
} from "@/lib/stored-fonts";
import { ui } from "@/lib/ui-text";
import { writeFileAtomic } from "../lib/sites";
import { fontLicenseText } from "./font-license";
import { REQUEST_TIMEOUT_MS, type HttpFetch } from "./http";
import { CONTENT_PATH } from "./publish-checkout";

/** Google picks the file format by the browser that asks: this one gets woff2, as `next/font/google`'s does. */
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/104.0.0.0 Safari/537.36";
/** Where Google serves font files: an answer naming any other address is not used. */
const FONT_FILES_ORIGIN = "https://fonts.gstatic.com/";
/** The first four bytes of every woff2 file. */
const WOFF2_SIGNATURE = "wOF2";
/** The CSS answer is a few kB; a Latin and Greek font file tens of kB. */
const MAX_CSS_BYTES = 64 * 1024;
const MAX_FONT_BYTES = 4 * 1024 * 1024;
/** Hex characters of a file's SHA-256 kept in its name: enough to tell two versions of a font apart. */
const FINGERPRINT_LENGTH = 10;
/** Fonts kept in memory for the editor's run; the oldest is dropped first. */
const MAX_CACHED_FONTS = 64;

/** One font as downloaded: its faces, the bytes of each distinct file by its stored name, and its license file's text. */
interface DownloadedFont {
  readonly faces: readonly StoredFace[];
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly license: string;
}

/** Downloads by request address, for the editor's run. */
export type DownloadCache = Map<string, DownloadedFont>;

/** What storing the fonts did, for the plan. */
export interface StoreFontsResult {
  /** Something in `content/fonts/` changed (a font or a license file stored or removed): there is something to stage. */
  readonly changed: boolean;
  /** Fonts this run stored that were not stored before, e.g. `["Manrope"]`. */
  readonly added: readonly string[];
  /** Fonts that were not downloaded and have no stored copy: their build asks Google, as before. */
  readonly failed: readonly string[];
}

/** Stores the site's Google fonts in a working copy (`storeSiteFonts`); tests pass their own or none. */
export type FontStore = (repoDir: string) => Promise<StoreFontsResult>;

interface StoreFontsDeps {
  /** The global `fetch` in production, a fake in tests. */
  readonly fetch: HttpFetch;
  readonly cache?: DownloadCache;
}

const RUN_CACHE: DownloadCache = new Map();

/** The production store: `fetchFn` and this editor's download cache. */
export function fontStore(fetchFn: HttpFetch): FontStore {
  return (repoDir) => storeSiteFonts(repoDir, { fetch: fetchFn, cache: RUN_CACHE });
}

/** Store the Google fonts the working copy's document asks for (see the module comment). */
export async function storeSiteFonts(repoDir: string, deps: StoreFontsDeps): Promise<StoreFontsResult> {
  const requests = siteFontRequests(repoDir);
  // A document that cannot be read is refused by the publish or the upgrade itself: nothing is touched here.
  if (requests === null) return { changed: false, added: [], failed: [] };
  const folder = join(repoDir, ...STORED_FONTS_FOLDER.split("/"));
  const previous = readStoredList(folder);
  const kept: StoredFont[] = [];
  const added: string[] = [];
  const failed: string[] = [];
  let licenseWritten = false;
  for (const request of requests) {
    const current = licensedCopy(completeCopy(previous, request, folder, true), folder);
    if (current) {
      kept.push(current.font);
      licenseWritten ||= current.written;
      continue;
    }
    const downloaded = await downloadFont(request, deps);
    if (downloaded) {
      writeFontFiles(folder, request.family, downloaded);
      kept.push({ family: request.family, weights: request.weights, subset: FONT_SUBSET, faces: downloaded.faces });
      added.push(request.family);
      continue;
    }
    const older = licensedCopy(completeCopy(previous, request, folder, false), folder);
    if (older) {
      kept.push(older.font);
      licenseWritten ||= older.written;
    } else {
      failed.push(request.family);
    }
  }
  const folderChanged = writeStoredList(folder, kept);
  return { changed: folderChanged || licenseWritten || added.length > 0, added, failed };
}

/** The plan's lines about the fonts: the ones stored now, and the ones that could not be. */
export function fontStoreSentences(result: StoreFontsResult | null): string[] {
  if (result === null) return [];
  const lines: string[] = [];
  if (result.added.length > 0) {
    lines.push(ui("Γραμματοσειρές που αποθηκεύονται τώρα στον ιστότοπο: {families}. Η κατασκευή του δεν θα τις ζητά από το Google.", { families: result.added.join(", ") }));
  }
  if (result.failed.length > 0) {
    lines.push(
      ui("Γραμματοσειρές που δεν αποθηκεύτηκαν στον ιστότοπο (δεν κατέβηκαν από το Google): {families}. Η κατασκευή θα τις κατεβάσει η ίδια, όπως πριν· η επόμενη δημοσίευση ή αναβάθμιση θα δοκιμάσει ξανά.", { families: result.failed.join(", ") }),
    );
  }
  return lines;
}

/** The Google fonts the site's build asks for (`googleFontRequests`); `null` when the document cannot be read. */
function siteFontRequests(repoDir: string): GoogleFontRequest[] | null {
  try {
    const raw: unknown = JSON.parse(readFileSync(join(repoDir, ...CONTENT_PATH.split("/")), "utf8"));
    return googleFontRequests(parseContent(raw).theme.fonts);
  } catch {
    return null;
  }
}

/** The fonts `fonts.json` lists; none when there is no list or it cannot be read. */
function readStoredList(folder: string): readonly StoredFont[] {
  const listPath = join(folder, STORED_FONTS_LIST);
  if (!existsSync(listPath)) return [];
  try {
    return parseStoredFontsList(JSON.parse(readFileSync(listPath, "utf8")))?.fonts ?? [];
  } catch {
    return [];
  }
}

function isWoff2(bytes: Uint8Array): boolean {
  return new TextDecoder().decode(bytes.subarray(0, WOFF2_SIGNATURE.length)) === WOFF2_SIGNATURE;
}

function isStoredFile(path: string): boolean {
  return existsSync(path) && isWoff2(readFileSync(path));
}

/** The listed copy of `request` whose every file is there; with the current character set only, or with any. */
function completeCopy(previous: readonly StoredFont[], request: GoogleFontRequest, folder: string, currentSubsetOnly: boolean): StoredFont | null {
  const font = findStoredFont(previous, request.family, request.weights);
  if (!font || (currentSubsetOnly && font.subset !== FONT_SUBSET)) return null;
  return font.faces.every((face) => isStoredFile(join(folder, face.file))) ? font : null;
}

/**
 * A kept font with its license file in the folder: made from its first stored file when missing, with no download.
 * `null` for no font, or a font whose file is not under the OFL (it is then handled as not stored).
 */
function licensedCopy(font: StoredFont | null, folder: string): { font: StoredFont; written: boolean } | null {
  if (font === null) return null;
  const licensePath = join(folder, storedLicenseName(font.family));
  if (existsSync(licensePath)) return { font, written: false };
  if (font.faces.length === 0) return null;
  const license = fontLicenseText(readFileSync(join(folder, font.faces[0].file)));
  if (license === null) return null;
  writeFileAtomic(licensePath, license);
  return { font, written: true };
}

/** The font from this run's downloads or from Google; `null` when it cannot be stored or Google's answer is not usable. */
async function downloadFont(request: GoogleFontRequest, deps: StoreFontsDeps): Promise<DownloadedFont | null> {
  const google = fontRequest(request, googleFamilyInfo(request.family));
  if (google === null) return null;
  const cached = deps.cache?.get(google.url);
  if (cached) return cached;
  try {
    const downloaded = await fetchFont(request.family, google, deps.fetch);
    remember(deps.cache, google.url, downloaded);
    return downloaded;
  } catch {
    // Offline, Google refused, or an answer of another shape: the build asks Google itself, as before.
    return null;
  }
}

/** The CSS answer's faces, then each distinct file once, named after its bytes. */
async function fetchFont(family: string, request: FontRequest, fetchFn: HttpFetch): Promise<DownloadedFont> {
  const css = new TextDecoder().decode(await fetchBytes(fetchFn, request.url, MAX_CSS_BYTES));
  const faces = cssFaces(css);
  assertExpectedFaces(faces, request.faceWeights);
  const fileOfUrl = new Map<string, string>();
  const files = new Map<string, Uint8Array>();
  const stored: StoredFace[] = [];
  for (const face of faces) {
    let file = fileOfUrl.get(face.url);
    if (file === undefined) {
      const bytes = await fetchBytes(fetchFn, face.url, MAX_FONT_BYTES);
      if (!isWoff2(bytes)) throw new Error(`${face.url} is not a woff2 file`);
      file = storedFileName(family, createHash("sha256").update(bytes).digest("hex").slice(0, FINGERPRINT_LENGTH));
      fileOfUrl.set(face.url, file);
      files.set(file, bytes);
    }
    stored.push({ file, weight: face.weight });
  }
  stored.sort((first, second) => Number.parseInt(first.weight, 10) - Number.parseInt(second.weight, 10));
  // Every file of a family carries the same notice: the first one speaks for the font.
  const license = fontLicenseText(files.values().next().value as Uint8Array);
  if (license === null) throw new Error("not an OFL font or no readable name table");
  return { faces: stored, files, license };
}

/** Exactly the asked faces, each a normal-style woff2 file on Google's font host. */
function assertExpectedFaces(faces: readonly CssFace[], expected: readonly string[]): void {
  const answered = faces.map((face) => face.weight).sort();
  const asked = [...expected].sort();
  if (answered.join(",") !== asked.join(",")) throw new Error(`Google answered the weights ${answered.join(", ")}, not ${asked.join(", ")}`);
  for (const face of faces) {
    if (face.style !== "normal" || face.format !== "woff2" || !face.url.startsWith(FONT_FILES_ORIGIN)) {
      throw new Error(`an unexpected face: ${face.style} ${face.format} ${face.url}`);
    }
  }
}

async function fetchBytes(fetchFn: HttpFetch, url: string, limit: number): Promise<Uint8Array> {
  const response = await fetchFn(url, { headers: { "User-Agent": BROWSER_USER_AGENT }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > limit) throw new Error(`${url} sent ${bytes.length} bytes`);
  return bytes;
}

function remember(cache: DownloadCache | undefined, url: string, font: DownloadedFont): void {
  if (!cache) return;
  cache.set(url, font);
  const oldest = cache.keys().next();
  if (cache.size > MAX_CACHED_FONTS && !oldest.done) cache.delete(oldest.value);
}

function writeFontFiles(folder: string, family: string, font: DownloadedFont): void {
  mkdirSync(folder, { recursive: true });
  for (const [name, bytes] of font.files) writeFileAtomic(join(folder, name), bytes);
  writeFileAtomic(join(folder, storedLicenseName(family)), font.license);
}

/** The folder holds exactly `fonts`, their files and their license files (no fonts: no folder); whether anything in it changed. */
function writeStoredList(folder: string, fonts: readonly StoredFont[]): boolean {
  if (fonts.length === 0) {
    if (!existsSync(folder)) return false;
    rmSync(folder, { recursive: true, force: true });
    return true;
  }
  mkdirSync(folder, { recursive: true });
  const wanted = new Set([
    STORED_FONTS_LIST,
    ...fonts.flatMap((font) => [storedLicenseName(font.family), ...font.faces.map((face) => face.file)]),
  ]);
  let changed = false;
  for (const entry of readdirSync(folder)) {
    if (wanted.has(entry)) continue;
    rmSync(join(folder, entry), { recursive: true, force: true });
    changed = true;
  }
  const listPath = join(folder, STORED_FONTS_LIST);
  const text = storedFontsListText(fonts);
  // A checkout may hold the list with CRLF line endings (core.autocrlf): the same list all the same.
  const previous = existsSync(listPath) ? readFileSync(listPath, "utf8").replace(/\r\n/g, "\n") : null;
  if (previous === text) return changed;
  writeFileAtomic(listPath, text);
  return true;
}
