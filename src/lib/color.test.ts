import assert from "node:assert/strict";
import { test } from "node:test";
import { autoDarkValue, autoDarkVariant, hexToHsl, hslToHex, isHexColor, tokenColor, withPickedColor, type Hsl } from "@/lib/color";

function channels(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16)) as [number, number, number];
}

/** Rounding an RGB color to integer H/S/L and back is lossy by design —
 * each channel should land within a couple of steps of the original, not
 * bit-for-bit identical. */
function assertCloseHex(actual: string, expected: string, tolerance = 2) {
  const a = channels(actual);
  const e = channels(expected);
  for (let i = 0; i < 3; i++) {
    assert.ok(
      Math.abs(a[i] - e[i]) <= tolerance,
      `${actual} vs ${expected}: channel ${i} differs by more than ${tolerance}`,
    );
  }
}

test("hexToHsl/hslToHex round-trip a color within integer-rounding tolerance", () => {
  for (const hex of ["#c9a25f", "#0c0b09", "#ffffff", "#000000", "#ff0000"]) {
    assertCloseHex(hslToHex(hexToHsl(hex)), hex);
  }
});

test("hexToHsl reads known values correctly", () => {
  assert.deepEqual(hexToHsl("#ffffff"), { h: 0, s: 0, l: 100 });
  assert.deepEqual(hexToHsl("#000000"), { h: 0, s: 0, l: 0 });
  assert.deepEqual(hexToHsl("#ff0000"), { h: 0, s: 100, l: 50 });
});

function assertCloseHsl(actual: Hsl, expected: Hsl, tolerance = 1) {
  assert.ok(Math.abs(actual.h - expected.h) <= tolerance, `hue ${actual.h} vs ${expected.h}`);
  assert.ok(Math.abs(actual.s - expected.s) <= tolerance, `saturation ${actual.s} vs ${expected.s}`);
}

test("autoDarkVariant keeps hue/saturation and inverts lightness", () => {
  const light = "#f3ede3"; // near-white, this site's --foreground
  const dark = autoDarkVariant(light);
  const lightHsl = hexToHsl(light);
  const darkHsl = hexToHsl(dark);
  assertCloseHsl(darkHsl, lightHsl);
  assert.ok(darkHsl.l < lightHsl.l, "a light color's auto-dark counterpart should be darker");
});

test("autoDarkVariant clamps away from pure black/white", () => {
  assert.notEqual(autoDarkVariant("#ffffff"), "#000000");
  assert.notEqual(autoDarkVariant("#000000"), "#ffffff");
});

test("autoDarkVariant leaves a value that is not a hex colour alone, and keeps an alpha part (THEME-03)", () => {
  assert.equal(autoDarkVariant("color-mix(in srgb, #1c1915 55%, transparent)"), "color-mix(in srgb, #1c1915 55%, transparent)");
  assert.equal(autoDarkVariant("#NaNNaNNaN"), "#NaNNaNNaN");
  assert.equal(autoDarkVariant("#fff"), autoDarkVariant("#ffffff"));
  assert.equal(autoDarkVariant("#ffffff80"), `${autoDarkVariant("#ffffff")}80`);
  assert.equal(isHexColor("#abcd"), true);
  assert.equal(isHexColor("#NaNNaNNaN"), false);
});

test("«↻ αυτόματο σκοτεινό» on a colour mix darkens its colour and keeps its percent; nothing for a non-colour (THEME-03)", () => {
  const dark = autoDarkValue("color-mix(in srgb, #1c1915 55%, transparent)");
  assert.equal(dark, `color-mix(in srgb, ${autoDarkVariant("#1c1915")} 55%, transparent)`);
  assert.doesNotMatch(dark ?? "", /NaN/);
  assert.equal(autoDarkValue("#ffffff"), autoDarkVariant("#ffffff"));
  assert.equal(autoDarkValue("0.375rem"), null);
  assert.equal(autoDarkValue("#NaNNaNNaN"), null);
});

test("a colour picker shows a mix's own colour and keeps its percent when another is picked (THEME-04)", () => {
  const mix = "color-mix(in srgb, #0f2624 12%, transparent)";
  assert.deepEqual(tokenColor(mix), { picker: "#0f2624", percent: 12 });
  assert.equal(withPickedColor(mix, "#336699"), "color-mix(in srgb, #336699 12%, transparent)");
  assert.deepEqual(tokenColor("#ABC"), { picker: "#aabbcc", percent: null });
  assert.equal(withPickedColor("#aabbcc80", "#336699"), "#33669980");
  assert.equal(withPickedColor("#aabbcc", "#336699"), "#336699");
  assert.equal(tokenColor("0.375rem"), null);
  assert.equal(tokenColor("#NaNNaNNaN"), null);
});
