import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { BUNDLED_FONTS, bundledFont, bundledFontUrl, bundledWeightRange, PUBLIC_FOLDER } from "@/lib/bundled-fonts";
import { googleFamilyName } from "@/lib/fonts-codegen";

/*
 * The fonts the engine carries itself (plan 40 F8): each file is in the engine and is what the data says — a woff2
 * file with that weight range and those letters, read with the font reader `next/font/local` uses at build time —
 * and its licence is beside it.
 */

const root = process.cwd();
/** The most a carried font may weigh: Unageo's Latin + Greek variable file is about 24 kB. */
const MAX_FONT_BYTES = 100 * 1024;
const LATIN_LETTERS = "AZaz09«»—’€";
const GREEK_LETTERS = "ΑΩαωάέήίόύώΐΰϊϋςΆΈΉΊΌΎΏ";

/** What Next's font reader (fontkit, as `next/font/local` loads it) says about a font file. */
interface ReadFont {
  type: string;
  variationAxes: Record<string, { min: number; max: number } | undefined>;
  hasGlyphForCodePoint(codePoint: number): boolean;
}

function readFont(bytes: Buffer): ReadFont {
  const fontkit = createRequire(import.meta.url)("next/dist/compiled/@next/font/dist/fontkit").default;
  const open = (fontkit.default ?? fontkit) as (buffer: Buffer) => ReadFont;
  return open(bytes);
}

function assertLetters(font: ReadFont, family: string, letters: string): void {
  for (const letter of letters) assert.ok(font.hasGlyphForCodePoint(letter.codePointAt(0) ?? 0), `${family} has «${letter}»`);
}

test("each font the engine carries is a woff2 file in public/ with the weight range and the letters its data says", () => {
  for (const font of BUNDLED_FONTS) {
    assert.ok(font.folder.startsWith(PUBLIC_FOLDER), font.folder);
    const bytes = readFileSync(join(root, font.folder, font.file));
    assert.ok(bytes.length < MAX_FONT_BYTES, `${font.file}: ${bytes.length} bytes`);
    const read = readFont(bytes);
    assert.equal(read.type, "WOFF2");
    const weightAxis = read.variationAxes.wght;
    assert.deepEqual([weightAxis?.min, weightAxis?.max], [font.lightest, font.heaviest], `${font.family}: one file, every weight`);
    assertLetters(read, font.family, LATIN_LETTERS);
    if (font.greek) assertLetters(read, font.family, GREEK_LETTERS);
  }
});

test("each font the engine carries has its licence beside it and a name the codegen and the editor accept", () => {
  for (const font of BUNDLED_FONTS) {
    const licence = readFileSync(join(root, font.folder, font.licence), "utf8");
    assert.match(licence, /SIL OPEN FONT LICENSE Version 1\.1/);
    assert.ok(licence.includes(`The ${font.family} Project Authors`), "the copyright notice travels with the font");
    assert.equal(googleFamilyName(font.family), font.family);
    // The address the preview loads is the file Next serves from public/.
    assert.ok(existsSync(join(root, PUBLIC_FOLDER, bundledFontUrl(font))), bundledFontUrl(font));
  }
});

test("Unageo: the exact family name, the address the preview loads and the range the build declares", () => {
  const unageo = bundledFont("Unageo");
  assert.ok(unageo);
  assert.equal(bundledFontUrl(unageo), "/fonts/unageo/unageo.woff2");
  assert.equal(bundledWeightRange(unageo), "300 900");
  assert.equal(bundledFont("unageo"), undefined, "only the exact name");
  assert.equal(bundledFont("Manrope"), undefined, "a Google family is not carried");
});
