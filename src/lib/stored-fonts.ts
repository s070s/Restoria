/**
 * Google fonts stored in the site (plan 39 A4) — the list and the requests, the pure half.
 *
 * A site's build used to download its Google fonts from Google (`next/font/google`), so every build depended on
 * Google answering, and on Google never changing a font. The editor now stores each Google font a site uses in
 * the site's own repository, in `content/fonts/` (`STORED_FONTS_FOLDER`), with a list of what is there,
 * `content/fonts/fonts.json` (`StoredFontsList`). The site's fonts module then loads a stored font with
 * `next/font/local` (`fonts-codegen.ts`); a font the site does not store still comes from Google, as before.
 *
 * One request per font to the Google Fonts CSS API (`fontRequest`): its weights, or a variable family's whole
 * weight range, and `text=` with the characters of Google's own `latin` and `greek` subsets (`fontSubsetText`).
 * Google answers with one woff2 file per weight holding exactly those characters; the weights of a variable family
 * all name the same file, which is stored once. The downloading is the editor's, on the Owner's PC, at
 * «Δημοσίευση» and «Αναβάθμιση μηχανής…» (`publish/store-fonts.ts`); the build only reads the list
 * (`scripts/generate-fonts.mjs`). No disk, no network and no Node built-ins here.
 */
import type { GoogleFamilyInfo } from "@/lib/font-check";
import {
  googleFamilyName,
  STORED_FONTS_FOLDER,
  weightsKey,
  type GoogleFontRequest,
  type StoredFontLookup,
} from "@/lib/fonts-codegen";
import { GOOGLE_FONTS_CSS } from "@/lib/fonts-live";
import { isRecord } from "@/lib/is-record";

export { STORED_FONTS_FOLDER };

/** The list of stored fonts, inside `STORED_FONTS_FOLDER`. */
export const STORED_FONTS_LIST = "fonts.json";

/** The character set a stored font holds, by version: a font stored with an older set is downloaded again. */
export const FONT_SUBSET = "latin-greek-1";

/** The list's first field, for whoever opens the file in the site's repository. */
export const STORED_FONTS_ABOUT =
  "Written by the Restoria editor at publish: the site's Google fonts, which its build loads from these files instead of from Google (src/lib/stored-fonts.ts).";

/**
 * Google's `latin` and `greek` subsets (their `unicode-range`), printable characters only: what a stored font
 * holds. A character outside them (ł, ș, Cyrillic) shows in the fallback font.
 */
const SUBSET_RANGES: readonly (readonly [number, number])[] = [
  [0x20, 0x7e],
  [0xa0, 0xff],
  [0x131, 0x131],
  [0x152, 0x153],
  [0x2bb, 0x2bc],
  [0x2c6, 0x2c6],
  [0x2da, 0x2da],
  [0x2dc, 0x2dc],
  [0x304, 0x304],
  [0x308, 0x308],
  [0x329, 0x329],
  [0x2000, 0x206f],
  [0x20ac, 0x20ac],
  [0x2122, 0x2122],
  [0x2191, 0x2191],
  [0x2193, 0x2193],
  [0x2212, 0x2212],
  [0x2215, 0x2215],
  [0xfeff, 0xfeff],
  [0xfffd, 0xfffd],
  [0x370, 0x377],
  [0x37a, 0x37f],
  [0x384, 0x38a],
  [0x38c, 0x38c],
  [0x38e, 0x3a1],
  [0x3a3, 0x3ff],
];

/** A stored file's name: lowercase letters, digits and hyphens, then `.woff2` (`storedFileName`). */
const STORED_FILE = /^[a-z0-9][a-z0-9-]*\.woff2$/;
/** A face's weight as the CSS API declares it: one weight, or a variable family's range ("200 800"). */
const FACE_WEIGHT = /^[1-9]\d{0,3}(?: [1-9]\d{0,3})?$/;
/** The heaviest weight a font can declare. */
const MAX_WEIGHT = 1000;
/** Next's font data marks a family with a weight axis with this word among its weights. */
const VARIABLE = "variable";

/** Every character of `SUBSET_RANGES`, for the CSS API's `text=`. */
export function fontSubsetText(): string {
  let text = "";
  for (const [first, last] of SUBSET_RANGES) {
    for (let code = first; code <= last; code++) text += String.fromCodePoint(code);
  }
  return text;
}

// ---------------------------------------------------------------------------------------------------------
// The list, content/fonts/fonts.json

/** One stored face: its file in `STORED_FONTS_FOLDER` and its weight as the CSS API declared it. */
export interface StoredFace {
  readonly file: string;
  readonly weight: string;
}

/** One stored Google font. */
export interface StoredFont {
  readonly family: string;
  /** The weights the document asks for; `[]` for every weight of a variable family. */
  readonly weights: readonly number[];
  /** The character set its files hold (`FONT_SUBSET`). */
  readonly subset: string;
  readonly faces: readonly StoredFace[];
}

/** `content/fonts/fonts.json`. */
interface StoredFontsList {
  readonly about: string;
  readonly fonts: readonly StoredFont[];
}

function isWeight(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_WEIGHT;
}

function parseFace(raw: unknown): StoredFace | null {
  if (!isRecord(raw) || typeof raw.file !== "string" || typeof raw.weight !== "string") return null;
  if (!STORED_FILE.test(raw.file) || !FACE_WEIGHT.test(raw.weight)) return null;
  return { file: raw.file, weight: raw.weight };
}

function parseFont(raw: unknown): StoredFont | null {
  if (!isRecord(raw) || typeof raw.family !== "string" || typeof raw.subset !== "string") return null;
  if (googleFamilyName(raw.family) !== raw.family) return null;
  if (!Array.isArray(raw.weights) || !raw.weights.every(isWeight)) return null;
  if (!Array.isArray(raw.faces) || raw.faces.length === 0) return null;
  const faces: StoredFace[] = [];
  for (const entry of raw.faces) {
    const face = parseFace(entry);
    if (face === null) return null;
    faces.push(face);
  }
  return { family: raw.family, weights: raw.weights, subset: raw.subset, faces };
}

/**
 * The list as read from `fonts.json`: an entry that is not well formed is left out (that font then comes from
 * Google), and only checked values reach the generated module. `null` when the file holds no list at all.
 */
export function parseStoredFontsList(raw: unknown): StoredFontsList | null {
  if (!isRecord(raw) || !Array.isArray(raw.fonts)) return null;
  const fonts: StoredFont[] = [];
  for (const entry of raw.fonts) {
    const font = parseFont(entry);
    if (font !== null) fonts.push(font);
  }
  return { about: STORED_FONTS_ABOUT, fonts };
}

/** The list's text: two-space JSON and a final newline, like `content.json`. */
export function storedFontsListText(fonts: readonly StoredFont[]): string {
  const list: StoredFontsList = { about: STORED_FONTS_ABOUT, fonts };
  return `${JSON.stringify(list, null, 2)}\n`;
}

/** The listed font for a family and its weights (the same set, in any order), or `undefined`. */
export function findStoredFont(fonts: readonly StoredFont[], family: string, weights: readonly number[]): StoredFont | undefined {
  return fonts.find((font) => font.family === family && weightsKey(font.weights) === weightsKey(weights));
}

/**
 * The build's lookup (`fonts-codegen.ts`): a listed font whose every file is there. `fileExists` is asked with a
 * file name inside `STORED_FONTS_FOLDER`; `isSerif` comes from Next's font metrics (`nextMetricsKey`).
 */
export function storedFontLookup(
  list: StoredFontsList,
  fileExists: (file: string) => boolean,
  isSerif: (family: string) => boolean,
): StoredFontLookup {
  return (family, weights) => {
    const font = findStoredFont(list.fonts, family, weights);
    if (!font || !font.faces.every((face) => fileExists(face.file))) return undefined;
    return { faces: font.faces, serif: isSerif(family) };
  };
}

/**
 * The key of a family in Next's font metrics (`next/dist/server/capsize-font-metrics.json`), spelled the way
 * Next's own `font-utils` spells it: `EB Garamond` → `eBGaramond`. Its `category` says whether `next/font/google`
 * measures the fallback against Times New Roman (a serif) or Arial.
 */
export function nextMetricsKey(family: string): string {
  return family
    .replace(/(?:^\w|[A-Z]|\b\w)/g, (letter: string, index: number) => (index === 0 ? letter.toLowerCase() : letter.toUpperCase()))
    .replace(/\s+/g, "");
}

// ---------------------------------------------------------------------------------------------------------
// The request to Google and its answer

/** What the editor asks Google for, for one font. */
export interface FontRequest {
  readonly url: string;
  /** The `font-weight` of each face the answer must have: `["300", "400", "700"]`, or `["200 800"]`. */
  readonly faceWeights: readonly string[];
}

/** A variable family's weight range, from the weights Next's font data names for it; `null` without a weight axis. */
function weightRange(info: GoogleFamilyInfo): readonly [number, number] | null {
  if (!info.weights.includes(VARIABLE)) return null;
  const named = info.weights.filter((weight) => weight !== VARIABLE).map(Number);
  if (named.length === 0) return null;
  return [Math.min(...named), Math.max(...named)];
}

/**
 * The CSS API request for one font (`info` from Next's font data), or `null` when it cannot be stored: a family
 * `info` does not know, or no weights for a family without a weight range. The build's own `next/font/google`
 * call refuses both, so the build keeps that call and says why.
 */
export function fontRequest(font: GoogleFontRequest, info: GoogleFamilyInfo | undefined): FontRequest | null {
  if (!info) return null;
  const family = `family=${font.family.replace(/ /g, "+")}`;
  const text = `text=${encodeURIComponent(fontSubsetText())}`;
  if (font.weights.length > 0) {
    const weights = [...new Set(font.weights)].sort((first, second) => first - second);
    return { url: `${GOOGLE_FONTS_CSS}?${family}:wght@${weights.join(";")}&${text}`, faceWeights: weights.map(String) };
  }
  const range = weightRange(info);
  if (range === null) return null;
  const [lightest, heaviest] = range;
  // A variable family whose only axis is not the weight: its one weight, as Google serves it by default.
  if (lightest === heaviest) return { url: `${GOOGLE_FONTS_CSS}?${family}&${text}`, faceWeights: [String(lightest)] };
  return { url: `${GOOGLE_FONTS_CSS}?${family}:wght@${lightest}..${heaviest}&${text}`, faceWeights: [`${lightest} ${heaviest}`] };
}

/** One `@font-face` of the CSS API's answer. */
export interface CssFace {
  readonly weight: string;
  readonly style: string;
  readonly url: string;
  readonly format: string;
}

/** The `@font-face` rules of a CSS API answer; a rule without a weight or a `src` is left out. */
export function cssFaces(css: string): CssFace[] {
  const faces: CssFace[] = [];
  for (const block of css.split("@font-face").slice(1)) {
    const body = block.slice(block.indexOf("{") + 1, block.indexOf("}"));
    const weight = /font-weight:\s*([^;]+);/.exec(body)?.[1]?.trim();
    const style = /font-style:\s*([^;]+);/.exec(body)?.[1]?.trim() ?? "normal";
    const source = /src:\s*url\(\s*['"]?([^'")\s]+)['"]?\s*\)\s*format\(\s*['"]?([\w-]+)['"]?\s*\)/.exec(body);
    if (!weight || !source) continue;
    faces.push({ weight, style, url: source[1], format: source[2] });
  }
  return faces;
}

/**
 * A stored file's name: the family and a fingerprint of its bytes (`manrope-c1a0038508.woff2`), so the same file
 * keeps one name and a changed one gets another.
 */
export function storedFileName(family: string, fingerprint: string): string {
  return `${storedFamilySlug(family)}-${fingerprint}.woff2`;
}

/** The name of a font's license file beside its files (`manrope-ofl.txt`): the same family slug, then `-ofl.txt`. */
export function storedLicenseName(family: string): string {
  return `${storedFamilySlug(family)}-ofl.txt`;
}

function storedFamilySlug(family: string): string {
  return family.toLowerCase().replace(/ /g, "-");
}
