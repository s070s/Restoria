import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { googleFamilyInfo } from "@/lib/google-fonts";
import {
  cssFaces,
  findStoredFont,
  FONT_SUBSET,
  fontRequest,
  fontSubsetText,
  nextMetricsKey,
  parseStoredFontsList,
  STORED_FONTS_ABOUT,
  storedFileName,
  storedFontLookup,
  storedFontsListText,
  type StoredFont,
} from "@/lib/stored-fonts";

/*
 * Google fonts stored in the site (plan 39 A4): the list `content/fonts/fonts.json`, the CSS API request and the
 * reading of its answer. The downloading is `publish/store-fonts.ts`'s, tested with a fake fetch.
 */

const MANROPE: StoredFont = {
  family: "Manrope",
  weights: [300, 400, 700],
  subset: FONT_SUBSET,
  faces: [
    { file: "manrope-c1a0038508.woff2", weight: "300" },
    { file: "manrope-c1a0038508.woff2", weight: "400" },
    { file: "manrope-c1a0038508.woff2", weight: "700" },
  ],
};

/** The shape of the CSS API's answer to a `text=` request (the URLs shortened). */
const MANROPE_CSS = ["300", "400", "700"]
  .map(
    (weight) =>
      `@font-face {\n  font-family: 'Manrope';\n  font-style: normal;\n  font-weight: ${weight};\n  font-display: swap;\n` +
      `  src: url(https://fonts.gstatic.com/l/font?kit=xn7gYHE41ni1AdIRsgW7&skey=c397ded15edc0853&v=v20) format('woff2');\n` +
      "  unicode-range: U+20-7e, U+a0-ff, U+370-377;\n}\n",
  )
  .join("");

test("a stored font holds Google's latin and greek characters, printable ones only", () => {
  const text = fontSubsetText();
  for (const character of ["A", "z", "0", "€", "–", "«", "»", "ά", "Ω", "ΐ", "ϊ", "·"]) assert.ok(text.includes(character), character);
  for (const character of ["\n", "\u007f", "ł", "ș", "Ж", "ἀ"]) assert.ok(!text.includes(character), JSON.stringify(character));
  assert.equal(new Set(text).size, [...text].length, "each character once");
});

test("the list reads back what it writes, and an entry that is not well formed is left out", () => {
  const text = storedFontsListText([MANROPE]);
  assert.ok(text.endsWith("}\n"));
  assert.deepEqual(parseStoredFontsList(JSON.parse(text)), { about: STORED_FONTS_ABOUT, fonts: [MANROPE] });

  const broken = [
    { ...MANROPE, family: 'Manrope"); evil("' },
    { ...MANROPE, family: "  Manrope  " },
    { ...MANROPE, weights: ["400"] },
    { ...MANROPE, faces: [] },
    { ...MANROPE, faces: [{ file: "../../src/app/page.tsx", weight: "400" }] },
    { ...MANROPE, faces: [{ file: "Manrope.woff2", weight: "400" }] },
    { ...MANROPE, faces: [{ file: "manrope.ttf", weight: "400" }] },
    { ...MANROPE, faces: [{ file: "manrope.woff2", weight: "bold" }] },
    { ...MANROPE, subset: 1 },
    "Manrope",
  ];
  assert.deepEqual(parseStoredFontsList({ fonts: [...broken, MANROPE] })?.fonts, [MANROPE]);
  for (const notAList of [null, [], "fonts", { fonts: "Manrope" }]) assert.equal(parseStoredFontsList(notAList), null);
});

test("a font is found by its family and its weights as a set; the build uses it only when every file is there", () => {
  assert.equal(findStoredFont([MANROPE], "Manrope", [700, 300, 400, 400]), MANROPE);
  assert.equal(findStoredFont([MANROPE], "Manrope", [300, 400]), undefined);
  assert.equal(findStoredFont([MANROPE], "Inter", [300, 400, 700]), undefined);

  const list = { about: STORED_FONTS_ABOUT, fonts: [MANROPE] };
  const lookup = storedFontLookup(list, (file) => file === "manrope-c1a0038508.woff2", (family) => family === "Lora");
  assert.deepEqual(lookup("Manrope", [300, 400, 700]), { faces: MANROPE.faces, serif: false });
  assert.equal(storedFontLookup(list, () => false, () => false)("Manrope", [300, 400, 700]), undefined, "a missing file");
});

test("a family's key in Next's font metrics is spelled as Next spells it, so a serif is known as one", () => {
  const metricsPath = createRequire(import.meta.url).resolve("next/dist/server/capsize-font-metrics.json");
  const metrics: Record<string, { category?: string }> = JSON.parse(readFileSync(metricsPath, "utf8"));
  const expected: Record<string, string> = {
    Manrope: "sans-serif",
    Inter: "sans-serif",
    "EB Garamond": "serif",
    "Source Serif 4": "serif",
    "Playfair Display": "serif",
    "Noto Sans": "sans-serif",
  };
  for (const [family, category] of Object.entries(expected)) assert.equal(metrics[nextMetricsKey(family)]?.category, category, family);
  assert.equal(nextMetricsKey("EB Garamond"), "eBGaramond");
});

test("the request asks for the document's weights, or a variable family's whole range, with the characters to keep", () => {
  const manrope = fontRequest({ family: "Manrope", weights: [700, 300, 400, 300] }, googleFamilyInfo("Manrope"));
  assert.ok(manrope);
  assert.ok(manrope.url.startsWith("https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;700&text="), manrope.url);
  assert.deepEqual(manrope.faceWeights, ["300", "400", "700"]);
  assert.equal(decodeURIComponent(new URL(manrope.url).search.split("&text=")[1]), fontSubsetText());

  const variable = fontRequest({ family: "EB Garamond", weights: [] }, googleFamilyInfo("EB Garamond"));
  assert.ok(variable?.url.startsWith("https://fonts.googleapis.com/css2?family=EB+Garamond:wght@400..800&text="), variable?.url);
  assert.deepEqual(variable?.faceWeights, ["400 800"]);

  const oneWeight = fontRequest({ family: "Nabla", weights: [] }, { weights: ["400", "variable"], greek: false });
  assert.ok(oneWeight?.url.startsWith("https://fonts.googleapis.com/css2?family=Nabla&text="), oneWeight?.url);
  assert.deepEqual(oneWeight?.faceWeights, ["400"]);

  assert.equal(fontRequest({ family: "Totally Unknown", weights: [400] }, undefined), null, "not a Google family");
  assert.equal(fontRequest({ family: "Lato", weights: [] }, googleFamilyInfo("Lato")), null, "no weights and no weight axis");
});

test("the answer's faces are read with their weight, style, file address and format", () => {
  const faces = cssFaces(MANROPE_CSS);
  assert.deepEqual(
    faces.map((face) => [face.weight, face.style, face.format]),
    [["300", "normal", "woff2"], ["400", "normal", "woff2"], ["700", "normal", "woff2"]],
  );
  assert.equal(faces[0].url, "https://fonts.gstatic.com/l/font?kit=xn7gYHE41ni1AdIRsgW7&skey=c397ded15edc0853&v=v20");
  const range = cssFaces("@font-face { font-family: 'X'; font-weight: 200 800; src: url('https://fonts.gstatic.com/a.woff2') format(\"woff2\"); }");
  assert.deepEqual(range, [{ weight: "200 800", style: "normal", url: "https://fonts.gstatic.com/a.woff2", format: "woff2" }]);
  assert.deepEqual(cssFaces("/* an error page */ <html>…</html>"), []);
  assert.deepEqual(cssFaces("@font-face { font-weight: 400; }"), [], "no src");
});

test("a stored file is named after its family and a fingerprint of its bytes", () => {
  assert.equal(storedFileName("Manrope", "c1a0038508"), "manrope-c1a0038508.woff2");
  assert.equal(storedFileName("Source Serif 4", "0123abcd"), "source-serif-4-0123abcd.woff2");
});
