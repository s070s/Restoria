import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { compositeOver, contrastRatio, NORMAL_TEXT_MINIMUM, parseColorMix, resolvePalette } from "@/lib/contrast";
import { SOFT_TINTS, softTintClass, type SoftTint } from "@/lib/soft-tints";
import { DOCTOR_EXAMPLE, loadContent, sourceText } from "@/lib/test-fixtures/spec-harness";

const css = readFileSync(resolve(process.cwd(), "src", "app", "globals.css"), "utf8");
const PALETTES = [
  { name: "the base palette", tokens: {} },
  { name: "the doctor example", tokens: loadContent(DOCTOR_EXAMPLE).theme.tokens },
];

/** The class a tint's data stands for. Built from its parts: a whole class written here would reach every site's stylesheet. */
const builtClass = ({ token, percent, over }: SoftTint) => `bg-[color:color-mix(in_srgb,var(--${token})_${percent}%,var(--${over}))]`;

/** A palette color as the browser draws it on `behind`: a translucent token is composited over it. */
function colorOn(palette: Map<string, string>, token: string, behind?: string): string {
  const value = palette.get(token);
  assert.ok(value, `the palette declares no --${token}`);
  const mix = parseColorMix(value);
  if (!mix) return value;
  assert.ok(behind, `--${token} is translucent and has nothing behind it`);
  return compositeOver(mix.color, mix.percent, behind);
}

test("soft tints: three, taken in turn, and a bad index gets the first", () => {
  assert.equal(SOFT_TINTS.length, 3);
  const classes = SOFT_TINTS.map((tint) => tint.className);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(softTintClass), [...classes, ...classes]);
  for (const index of [-1, 1.5, Number.NaN]) assert.equal(softTintClass(index), classes[0], String(index));
});

test("soft tints: each class is the one its color, percent and base stand for", () => {
  for (const tint of SOFT_TINTS) assert.equal(tint.className, builtClass(tint));
  assert.ok(sourceText("src/lib/soft-tints.ts").includes(SOFT_TINTS[0].className), "the scanner finds the class written out");
});

test("soft tints: body and muted text stay AA on every tint, in both palettes, light and dark", () => {
  for (const { name, tokens } of PALETTES) {
    for (const mode of ["light", "dark"] as const) {
      const palette = resolvePalette(css, tokens, mode);
      for (const tint of SOFT_TINTS) {
        const base = colorOn(palette, tint.over);
        const behind = compositeOver(colorOn(palette, tint.token, base), tint.percent, base);
        for (const text of ["foreground", "muted-foreground"]) {
          const ratio = contrastRatio(colorOn(palette, text, behind), behind);
          assert.ok(ratio >= NORMAL_TEXT_MINIMUM, `${name}, ${mode}: --${text} on ${tint.percent}% ${tint.token} over ${tint.over} is ${ratio.toFixed(2)}:1`);
        }
      }
    }
  }
});
