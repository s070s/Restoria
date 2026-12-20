/**
 * The one font check (audit 38 THEME-01, THEME-02, THEME-13): what is wrong with a `theme.fonts` entry, said in
 * Greek. The Στυλ tab shows it under the font's row as it is typed, and the publish checks
 * (`publish/checks.ts`) refuse a publish on the problems that would stop the site's build.
 *
 * - A Google font: the family must be a Google Fonts family and every weight one the family has (`next/font/google`
 *   fails the build on an unknown family or weight, and on a family with no variable axis and no weight). A font the
 *   engine carries (`bundled-fonts.ts`, e.g. Unageo) is picked the same way; its one file holds every weight, so its
 *   weights are never a problem.
 * - A custom file: the address must be `content/media/fonts/<file>` and, when the site's files are known, exist.
 * - Any font: a fallback stack the preview and the build both use (`fonts-live.ts`'s rule), and a system family
 *   name the preview can show.
 * - A text style (plan 39 A24): its weight must be one its font loads, else the browser shows the nearest loaded
 *   weight (`textStyleWeightProblem`, a note under the style's row and in the publish checks).
 *
 * Pure and data-free: the Google family list is passed in (`GoogleFamilyLookup`), so the editor's first load does
 * not carry it — the Στυλ tab loads `google-fonts.ts` on demand. No zod.
 */
import { bundledFont } from "@/lib/bundled-fonts";
import { FONT_ROLES, googleFamilyName, type FontRole } from "@/lib/fonts-codegen";
import { FALLBACK_STACK, SYSTEM_FAMILY } from "@/lib/fonts-live";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";

type Fonts = Content["theme"]["fonts"];
type FontRef = Fonts[string];
type TextStyle = Content["theme"]["textStyles"][string];

/** What Next's font data says about one Google family (or `google-fonts.ts` about a font the engine carries). */
export interface GoogleFamilyInfo {
  /** Its weights as Next names them: "400", "700", … and "variable" when it has a weight axis. */
  weights: readonly string[];
  /** Whether it has the Greek subset. */
  greek: boolean;
  /** The engine carries the family itself (`bundled-fonts.ts`): its one file holds every weight, whatever a font of it
   *  lists, so the editor lists none. */
  bundled?: boolean;
}

/** The Google family of that exact name, or `undefined` when there is none. */
export type GoogleFamilyLookup = (family: string) => GoogleFamilyInfo | undefined;

/** One problem with a font. */
interface FontProblem {
  /** The site's build would fail on it, so publishing is refused; otherwise only a warning. */
  blocking: boolean;
  text: string;
}

/** The marker of the Greek subset in `encodeGoogleFamily`'s text. */
const GREEK_MARK = "greek";
/** The word Next's font data puts among a family's weights when it has a weight axis. */
export const VARIABLE = "variable";

/** One family of Next's font data as the short text `google-fonts-data.ts` holds: «400 700 variable greek». */
export function encodeGoogleFamily(metadata: { weights: readonly string[]; subsets: readonly string[] }): string {
  const parts = [...metadata.weights];
  if (metadata.subsets.includes(GREEK_MARK)) parts.push(GREEK_MARK);
  return parts.join(" ");
}

/** `encodeGoogleFamily`'s text read back. */
export function decodeGoogleFamily(text: string): GoogleFamilyInfo {
  const parts = text.split(" ");
  return { weights: parts.filter((part) => part !== GREEK_MARK), greek: parts.includes(GREEK_MARK) };
}

/** The weights tried when a new family has none of the old ones and no variable axis. */
const PREFERRED_WEIGHTS = [400, 700];

/**
 * The weights to load once a font's family becomes the one `info` describes (THEME-01): none for a font the engine
 * carries (its file holds every weight); the old weights the new family also has; else none for a variable family
 * (it loads every weight); else 400 and 700 where it has them; else its first weight.
 */
export function weightsForFamily(oldWeights: readonly number[], info: GoogleFamilyInfo): number[] {
  if (info.bundled) return [];
  const kept = oldWeights.filter((weight) => info.weights.includes(String(weight)));
  if (kept.length > 0) return kept;
  if (info.weights.includes(VARIABLE)) return [];
  const preferred = PREFERRED_WEIGHTS.filter((weight) => info.weights.includes(String(weight)));
  if (preferred.length > 0) return preferred;
  const first = info.weights.find((weight) => weight !== VARIABLE);
  return first === undefined ? [] : [Number(first)];
}

/**
 * The weights to load once the name box holds `family` (the Στυλ tab, per keystroke): a font the engine carries
 * none; the font's own weights from when the screen opened when the typed name is that family (typing a font back
 * restores it even after both roles changed, AUD-02-z1-001); the paired role's own weights when the typed name is
 * its family (typing the shared font back restores it, and the build shares one font file, AUD-02-f-002); else
 * `weightsForFamily` of the weights the box started with.
 */
export function weightsForTypedFamily(
  family: string,
  startWeights: readonly number[],
  info: GoogleFamilyInfo,
  paired: FontRef | undefined,
  original?: FontRef,
): number[] {
  if (info.bundled) return [];
  if (original && isGoogleFamily(original, family)) return [...original.weights];
  if (paired && isGoogleFamily(paired, family)) return [...paired.weights];
  return weightsForFamily(startWeights, info);
}

/** True when `font` is a Google font of the typed `family` (case and outer spaces ignored). */
function isGoogleFamily(font: FontRef, family: string): boolean {
  return font.source === "google" && font.family.trim().toLowerCase() === family.trim().toLowerCase();
}

/** The weights of `font` its Google family does not have, or that it lacks (no weight for a non-variable family). */
function weightProblem(font: FontRef, name: string, info: GoogleFamilyInfo): FontProblem | null {
  // The build loads a font the engine carries from its one file, whatever weights the font lists.
  if (info.bundled) return null;
  const unknown = font.weights.filter((weight) => !info.weights.includes(String(weight)));
  if (unknown.length > 0) {
    return { blocking: true, text: ui("Η «{name}» δεν έχει πάχος {weights}. Πατήστε «Διόρθωση πάχους».", { name, weights: unknown.join(", ") }) };
  }
  if (font.weights.length === 0 && !info.weights.includes(VARIABLE)) {
    return { blocking: true, text: ui("Η «{name}» χρειάζεται πάχη για να φορτωθεί. Πατήστε «Διόρθωση πάχους».", { name }) };
  }
  return null;
}

/** The family «Διόρθωση πάχους» fixes the weights for: a known Google family with a weight problem; else `null`. */
export function fixableFamily(font: FontRef, lookup: GoogleFamilyLookup | undefined): GoogleFamilyInfo | null {
  if (font.source !== "google" || !lookup) return null;
  const name = googleFamilyName(font.family);
  if (name === null) return null;
  const info = lookup(name);
  if (!info) return null;
  return weightProblem(font, name, info) ? info : null;
}

function googleProblems(font: FontRef, lookup: GoogleFamilyLookup | undefined): FontProblem[] {
  if (font.family.trim() === "") {
    return [{ blocking: false, text: ui("Κενό όνομα: ο ιστότοπος δείχνει την προεπιλεγμένη γραμματοσειρά.") }];
  }
  const name = googleFamilyName(font.family);
  if (name === null) {
    return [{ blocking: true, text: ui("Το «{family}» δεν είναι όνομα γραμματοσειράς Google (μόνο γράμματα, αριθμοί και κενά).", { family: font.family }) }];
  }
  // The family list has not arrived yet (the editor loads it on demand): nothing more can be said.
  if (!lookup) return [];
  const info = lookup(name);
  if (!info) {
    return [{ blocking: true, text: ui("Η «{name}» δεν υπάρχει στις γραμματοσειρές Google. Διαλέξτε μία από τη λίστα.", { name }) }];
  }
  const problems: FontProblem[] = [];
  const weights = weightProblem(font, name, info);
  if (weights) problems.push(weights);
  if (!info.greek) {
    problems.push({ blocking: false, text: ui("Η «{name}» δεν έχει ελληνικά γράμματα: τα ελληνικά δείχνονται με την εναλλακτική γραμματοσειρά.", { name }) });
  }
  return problems;
}

/** Where a custom font file must be: the build loads it from this folder. */
export const CUSTOM_FONT_FOLDER = "content/media/fonts/";
const CUSTOM_FONT_PATH = /^content\/media\/fonts\/[^/\\?#]+$/;

function customProblems(font: FontRef, mediaPaths: ReadonlySet<string> | undefined): FontProblem[] {
  const url = (font.url ?? "").trim();
  if (url === "") return [{ blocking: false, text: ui("Χωρίς αρχείο: ο ιστότοπος δείχνει την προεπιλεγμένη γραμματοσειρά.") }];
  if (!CUSTOM_FONT_PATH.test(url)) {
    return [{ blocking: true, text: ui("Το αρχείο πρέπει να είναι στον φάκελο {folder} (π.χ. {folder}my-font.woff2).", { folder: CUSTOM_FONT_FOLDER }) }];
  }
  if (mediaPaths && !mediaPaths.has(url)) return [{ blocking: true, text: ui("Το αρχείο «{url}» δεν υπάρχει στον ιστότοπο.", { url }) }];
  return [];
}

function systemProblems(font: FontRef): FontProblem[] {
  const name = font.family.trim().replace(/\s+/g, " ");
  if (name === "" || SYSTEM_FAMILY.test(name)) return [];
  return [{ blocking: false, text: ui("Το όνομα «{family}» έχει χαρακτήρες που η προεπισκόπηση αγνοεί (μόνο γράμματα, αριθμοί, κενά και παύλες).", { family: font.family }) }];
}

function fallbackProblems(font: FontRef): FontProblem[] {
  const fallback = font.fallback.trim();
  if (fallback === "" || FALLBACK_STACK.test(fallback)) return [];
  return [
    {
      blocking: false,
      text: ui("Η εναλλακτική «{fallback}» έχει χαρακτήρες που δεν επιτρέπονται (μόνο γράμματα, αριθμοί, κενά, κόμματα, εισαγωγικά και παύλες), οπότε αγνοείται.", { fallback: font.fallback }),
    },
  ];
}

/**
 * Every problem of one font. `lookup` is the Google family list (without it a Google family is checked only for
 * its form); `mediaPaths` the site's `content/media/…` files (without it a custom file is checked only for its
 * folder).
 */
export function fontProblems(font: FontRef, lookup?: GoogleFamilyLookup, mediaPaths?: ReadonlySet<string>): FontProblem[] {
  let own: FontProblem[];
  if (font.source === "google") own = googleProblems(font, lookup);
  else if (font.source === "custom") own = customProblems(font, mediaPaths);
  else own = systemProblems(font);
  return [...own, ...fallbackProblems(font)];
}

// ---------------------------------------------------------------------------------------------------------
// Text style weights (plan 39 A24)

/** The text styles whose element is a heading: without a font of their own they show the heading font. */
const HEADING_STYLES: ReadonlySet<string> = new Set(["heading1", "heading2", "heading3"]);
/** The weight range CSS Fonts 4 treats specially when the asked weight is not loaded. */
const NORMAL_WEIGHT = 400;
const MEDIUM_WEIGHT = 500;

/** The font role a text style's text shows in: the role its `fontRef` names, else its element's own font
 *  (`theme.ts` sets no family for any other `fontRef`). */
function styleRole(styleKey: string, style: TextStyle): FontRole {
  const named = FONT_ROLES.find((role) => role === style.fontRef);
  if (named) return named;
  return HEADING_STYLES.has(styleKey) ? "heading" : "body";
}

/**
 * The weights the site loads for `role`, or `null` when any weight shows as asked or it is not known here: no
 * font for the role (the engine's typeface, which is variable), a Google font with no weights listed (a variable
 * family), a font the engine carries (one file with every weight), a custom file or a system font.
 */
function loadedWeights(fonts: Fonts, role: FontRole): readonly number[] | null {
  if (!Object.hasOwn(fonts, role)) return null;
  const font = fonts[role];
  if (font.source !== "google" || font.family.trim() === "" || font.weights.length === 0) return null;
  const name = googleFamilyName(font.family);
  if (name !== null && bundledFont(name)) return null;
  return font.weights;
}

/**
 * The loaded weight the browser shows for `weight` (CSS Fonts 4 font matching): itself when loaded; from 400 to
 * 500, the next heavier up to 500, then lighter ones, then heavier ones; below 400, lighter first; above 500,
 * heavier first.
 */
export function shownWeight(weight: number, loaded: readonly number[]): number {
  if (loaded.includes(weight)) return weight;
  const ascending = [...loaded].sort((first, second) => first - second);
  const lighter = ascending.filter((candidate) => candidate < weight).reverse();
  const heavier = ascending.filter((candidate) => candidate > weight);
  let order: number[];
  if (weight >= NORMAL_WEIGHT && weight <= MEDIUM_WEIGHT) {
    const upToMedium = heavier.filter((candidate) => candidate <= MEDIUM_WEIGHT);
    const pastMedium = heavier.filter((candidate) => candidate > MEDIUM_WEIGHT);
    order = [...upToMedium, ...lighter, ...pastMedium];
  } else if (weight < NORMAL_WEIGHT) {
    order = [...lighter, ...heavier];
  } else {
    order = [...heavier, ...lighter];
  }
  return order[0] ?? weight;
}

/** A text style's weight its font does not load: a note, and the weight the page shows instead. */
interface StyleWeightProblem extends FontProblem {
  /** What «Διόρθωση πάχους» sets: the weight the browser shows already, so the page does not change. */
  readonly shownWeight: number;
}

/**
 * A text style whose weight its font does not load (plan 39 A24): the browser shows the nearest loaded weight
 * (`shownWeight`), so the style says one thing and the page shows another. Never blocking: the build is fine.
 * `null` when the weight is loaded or any weight shows as asked (`loadedWeights`).
 */
export function textStyleWeightProblem(styleKey: string, style: TextStyle, fonts: Fonts): StyleWeightProblem | null {
  const role = styleRole(styleKey, style);
  const loaded = loadedWeights(fonts, role);
  if (loaded === null || loaded.includes(style.weight)) return null;
  const shown = shownWeight(style.weight, loaded);
  const text = ui("Η «{family}» δεν φορτώνει πάχος {weight} (φορτώνει {weights}), οπότε δείχνεται το {shown}. Πατήστε «Διόρθωση πάχους».", {
    family: fonts[role].family.trim(),
    weight: style.weight,
    weights: loaded.join(", "),
    shown,
  });
  return { blocking: false, text, shownWeight: shown };
}
