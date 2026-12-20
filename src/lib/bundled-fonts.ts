/**
 * Fonts the engine carries itself (plan 40 F8). Their files are part of the engine, in `public/fonts/<name>/` with
 * the font's licence beside them, so they reach every site with the engine (first publish, «Αναβάθμιση μηχανής…»).
 * A site picks one like a Google font — a `google` font of `theme.fonts` named after the family, chosen from the
 * Στυλ tab's list — and then:
 * - its build loads the engine's file with `next/font/local` (`fonts-codegen.ts`): no Google, no network;
 * - the font check knows its weights (`google-fonts.ts`'s `googleFamilyInfo`);
 * - the editor never downloads or stores it (`googleFontRequests` leaves it out);
 * - the local editor's preview loads the same file (`fonts-live.ts`): Next serves `public/` at the site's root.
 *
 * Pure data, no imports: the build's codegen, the font check and the preview all read it.
 */

/** One font the engine carries: a variable font whose one woff2 file holds every weight of its range. */
export interface BundledFont {
  readonly family: string;
  /** Its folder in the engine, from the repository's root: the file, and the licence beside it. */
  readonly folder: string;
  /** The woff2 file inside `folder`. */
  readonly file: string;
  /** The font's licence, beside the file: it travels with every copy. */
  readonly licence: string;
  /** The lightest weight the file holds. */
  readonly lightest: number;
  /** The heaviest weight the file holds. */
  readonly heaviest: number;
  /** Whether it has the Greek letters. */
  readonly greek: boolean;
}

/** The folder Next serves at the site's root: `public/fonts/x` is `/fonts/x`. */
export const PUBLIC_FOLDER = "public/";

/**
 * Unageo 2.2 by Richard Sepši (SIL Open Font License 1.1, https://github.com/RichardSepsi/Unageo): the release's
 * upright variable font, cut to the engine's Latin and Greek characters (the set of a stored Google font,
 * `fontSubsetText`) and saved as woff2. docs/developer/DEVELOPER-GUIDE/ §8 «Fonts» says how to make it again.
 */
const UNAGEO: BundledFont = {
  family: "Unageo",
  folder: "public/fonts/unageo",
  file: "unageo.woff2",
  licence: "OFL.txt",
  lightest: 300,
  heaviest: 900,
  greek: true,
};

export const BUNDLED_FONTS: readonly BundledFont[] = [UNAGEO];

/** The font the engine carries under exactly this family name, or `undefined`. */
export function bundledFont(family: string): BundledFont | undefined {
  return BUNDLED_FONTS.find((font) => font.family === family);
}

/** Its weight range as `@font-face` and `next/font/local` write it: "300 900". */
export function bundledWeightRange(font: BundledFont): string {
  return `${font.lightest} ${font.heaviest}`;
}

/** Its file's address on a site and in the editor: `/fonts/unageo/unageo.woff2`. */
export function bundledFontUrl(font: BundledFont): string {
  return `/${font.folder.slice(PUBLIC_FOLDER.length)}/${font.file}`;
}
