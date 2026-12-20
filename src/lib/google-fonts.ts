/**
 * The Google Fonts families a site build accepts (`google-fonts-data.ts`, generated from Next's own font data), for
 * the Στυλ tab's font list and the font check (`font-check.ts`). The editor imports this module only on demand
 * (`import()` in `style-editor.tsx`), so the list never weighs on its first load; the publish checks import it
 * directly.
 *
 * The list and the check also know the fonts the engine carries itself (`bundled-fonts.ts`, plan 40 F8): a `google`
 * font may name one, and its build loads the engine's file instead of asking Google.
 */
import { BUNDLED_FONTS, bundledFont, type BundledFont } from "@/lib/bundled-fonts";
import { decodeGoogleFamily, VARIABLE, type GoogleFamilyInfo } from "@/lib/font-check";
import { GOOGLE_FONT_DATA } from "@/lib/google-fonts-data";

/** Every family name, in Next's (alphabetical) order. */
export const GOOGLE_FONT_FAMILIES: readonly string[] = Object.keys(GOOGLE_FONT_DATA);

/** The families the Στυλ tab's list shows first, as «Προτεινόμενες» (the Owner's choice, plan 40 F8): only fonts
 *  with Greek letters. Every other family, DM Sans among them, stays in the full list. */
export const SUGGESTED_FAMILIES: readonly string[] = ["Open Sans", "Manrope", "Unageo"];

/** The Στυλ tab's font list: the suggested families, then the fonts the engine carries, then every Google family. */
export const FONT_LIST_FAMILIES: readonly string[] = [
  ...new Set([...SUGGESTED_FAMILIES, ...BUNDLED_FONTS.map((font) => font.family), ...GOOGLE_FONT_FAMILIES]),
];

/** The step between the named weights of a variable font's range: 300, 400, … 900. */
const WEIGHT_STEP = 100;

/** A font the engine carries, as the font check sees it: every hundred of its range, and a weight axis. */
function bundledFamilyInfo(font: BundledFont): GoogleFamilyInfo {
  const weights: string[] = [];
  for (let weight = font.lightest; weight <= font.heaviest; weight += WEIGHT_STEP) weights.push(String(weight));
  return { weights: [...weights, VARIABLE], greek: font.greek, bundled: true };
}

/**
 * The family of that exact name, or `undefined` (a `GoogleFamilyLookup`). A font the engine carries comes first,
 * even if Google has a family of that name too: its build uses the engine's file.
 */
export function googleFamilyInfo(family: string): GoogleFamilyInfo | undefined {
  const bundled = bundledFont(family);
  if (bundled) return bundledFamilyInfo(bundled);
  if (!Object.hasOwn(GOOGLE_FONT_DATA, family)) return undefined;
  return decodeGoogleFamily(GOOGLE_FONT_DATA[family]);
}
