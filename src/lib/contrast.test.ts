import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { BASE_PALETTE } from "@/lib/base-palette";
import { hexToHsl } from "@/lib/color";
import {
  compositeOver,
  contrastRatio,
  parseColorMix,
  parseHex,
  relativeLuminance,
  resolvePalette,
  suggestPassingTone,
  validateThemeContrast,
  withContrastFix,
} from "@/lib/contrast";
import { resolveSectionBackground, resolveTintAmount, type SectionLookTheme } from "@/lib/section-look";
import { initUiLanguage } from "@/lib/ui-text";
import { ENGLISH } from "@/lib/ui-text/english";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const css = fs.readFileSync(path.join(repoRoot, "src", "app", "globals.css"), "utf8");
const content = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "content", "content.json"), "utf8"),
) as { theme?: { tokens?: Record<string, { light: string; dark: string }> } };

/** Read a `--token: #hex;` value out of a resolved palette (see resolvePalette). */
function hexToken(palette: Map<string, string>, name: string): string {
  const value = palette.get(name);
  assert.ok(value, `palette declares no --${name}`);
  const found = /^(#[0-9a-fA-F]{3,8})$/.exec(value.trim());
  assert.ok(found, `--${name} is not a plain-hex value: "${value}"`);
  return found[1];
}

/** Read a `--token: color-mix(in srgb, #hex N%, transparent);` value out of a resolved palette. */
function mixToken(palette: Map<string, string>, name: string): { color: string; percent: number } {
  const value = palette.get(name);
  assert.ok(value, `palette declares no --${name}`);
  const found = parseColorMix(value);
  assert.ok(found, `--${name} is not a color-mix value: "${value}"`);
  return found;
}

/**
 * The palette every check below runs against: `globals.css` with the site's
 * real `theme.tokens` (`content/content.json`) layered over it — the
 * *effective* palette a browser renders via `:root:root`, not just the
 * template's own defaults. Since plan 42 the example's `theme.tokens` is a light
 * practice palette, so these checks hold it to the same thresholds.
 *
 * Checked in both modes: a `{light, dark}` pair (p14-06) can be legible in
 * one and not the other, and `@media (prefers-color-scheme: dark)` means a
 * visitor's OS setting — not a build-time choice — decides which one ships.
 */
const PALETTE = resolvePalette(css, content.theme?.tokens ?? {}, "light");
const DARK_PALETTE = resolvePalette(css, content.theme?.tokens ?? {}, "dark");

test("the maths agrees with the WCAG reference values", () => {
  assert.equal(Math.round(contrastRatio("#000000", "#ffffff")), 21);
  assert.equal(contrastRatio("#123456", "#123456").toFixed(2), "1.00");
  assert.equal(relativeLuminance(parseHex("#ffffff")).toFixed(4), "1.0000");
  assert.deepEqual(parseHex("#abc"), parseHex("#aabbcc"));
});

test("compositing a translucent token matches the browser's srgb mix", () => {
  // 50% of white over black is the midpoint, rounded.
  assert.equal(compositeOver("#ffffff", 50, "#000000"), "#808080");
  assert.equal(compositeOver("#ffffff", 0, "#123456"), "#123456");
  assert.equal(compositeOver("#ffffff", 100, "#123456"), "#ffffff");
});

test("resolvePalette lets an override win over globals.css, exactly like :root:root", () => {
  const overridden = resolvePalette(css, {
    "--background": { light: "#ffffff", dark: "#000000" },
  });
  assert.equal(overridden.get("background"), "#ffffff");
  assert.equal(resolvePalette(css, { "--background": { light: "#ffffff", dark: "#000000" } }, "dark").get("background"), "#000000");
  // Everything not overridden still comes through from globals.css.
  assert.equal(overridden.get("surface"), resolvePalette(css, {}).get("surface"));
});

/** Input, Textarea and SelectTrigger are transparent boxes whose only edge
 * is border-input, so this ratio is what makes a form field visible at all
 * (WCAG 1.4.11, 3:1). It sat at 1.47:1 until 2026-09-05. */
function assertInputBoundaryVisible(palette: Map<string, string>) {
  const { color, percent } = mixToken(palette, "input");
  const background = hexToken(palette, "background");
  const surface = hexToken(palette, "surface");
  for (const behind of [background, surface]) {
    const composited = compositeOver(color, percent, behind);
    const ratio = contrastRatio(composited, behind);
    assert.ok(ratio >= 3, `--input is ${ratio.toFixed(2)}:1 over ${behind}, needs 3:1`);
  }
}

test("--input draws a perceivable field boundary (WCAG 1.4.11, 3:1)", () => {
  assertInputBoundaryVisible(PALETTE);
  assertInputBoundaryVisible(DARK_PALETTE);
});

test("a theme.tokens override that makes --input illegible fails the 1.4.11 check", () => {
  // The template-side, test-time half of this guard — a client rebrand
  // through theme.tokens used to be invisible to this test, which only ever
  // regex-parsed globals.css. p15-11 is the CMS-side live validator; it does
  // not replace this build-time guard.
  const illegibleTokens = {
    "--input": { light: "color-mix(in srgb, #f3ede3 5%, transparent)", dark: "color-mix(in srgb, #f3ede3 5%, transparent)" },
  };
  assert.throws(() => assertInputBoundaryVisible(resolvePalette(css, illegibleTokens, "light")));
  assert.throws(() => assertInputBoundaryVisible(resolvePalette(css, illegibleTokens, "dark")));
});

/** Every use of --destructive is text: form validation messages, and the
 * "closed" days in the hours table. It sat at 3.73:1 on --surface until
 * 2026-09-05. */
function assertDestructiveReadable(palette: Map<string, string>) {
  const destructive = hexToken(palette, "destructive");
  const background = hexToken(palette, "background");
  const surface = hexToken(palette, "surface");
  for (const behind of [background, surface]) {
    const ratio = contrastRatio(destructive, behind);
    assert.ok(ratio >= 4.5, `--destructive is ${ratio.toFixed(2)}:1 over ${behind}, needs 4.5:1`);
  }
  // Badge and Button render it on a 10% wash of itself, which is darker
  // still than --surface.
  const tint = compositeOver(destructive, 10, surface);
  const onTint = contrastRatio(destructive, tint);
  assert.ok(onTint >= 4.5, `--destructive on its own tint is ${onTint.toFixed(2)}:1`);
}

test("--destructive is readable as small text (WCAG AA, 4.5:1)", () => {
  assertDestructiveReadable(PALETTE);
  assertDestructiveReadable(DARK_PALETTE);
});

/** Guards the palette as a whole: these three carry nearly every word on the
 * site, and a future theme edit that darkens one is a silent regression no
 * page would fail to render. */
function assertBodyTextReadable(palette: Map<string, string>) {
  const background = hexToken(palette, "background");
  const surface = hexToken(palette, "surface");
  for (const name of ["foreground", "muted-foreground", "gold"]) {
    for (const behind of [background, surface]) {
      const ratio = contrastRatio(hexToken(palette, name), behind);
      assert.ok(ratio >= 4.5, `--${name} is ${ratio.toFixed(2)}:1 over ${behind}`);
    }
  }
}

test("the text colours the site actually reads with clear AA", () => {
  assertBodyTextReadable(PALETTE);
  assertBodyTextReadable(DARK_PALETTE);
});

test("validateThemeContrast: no overrides at all reports no failures (the shipped palette passes)", () => {
  assert.deepEqual(validateThemeContrast({}), []);
});

test("validateThemeContrast: an override that makes body text illegible is reported, in both modes", () => {
  const failures = validateThemeContrast({
    "--foreground": { light: "#0d0c0a", dark: "#0d0c0a" }, // near-black on a near-black background
  });
  assert.ok(failures.some((f) => f.message.includes("Φωτεινό") && f.message.includes("foreground")));
  assert.ok(failures.some((f) => f.message.includes("Σκούρο") && f.message.includes("foreground")));
});

test("UXF-40: the ratio of a failure has two decimals and the language's decimal sign; dark is «Σκούρο θέμα» (R-177, R-181)", () => {
  const overrides = { "--foreground": { light: "#0d0c0a", dark: "#0d0c0a" } };
  try {
    initUiLanguage("el", null);
    const greek = validateThemeContrast(overrides).map((failure) => failure.message);
    assert.ok(greek.some((message) => message.startsWith("Σκούρο θέμα: ")), greek.join(" | "));
    assert.ok(!greek.some((message) => message.includes("Σκοτεινό")));
    assert.ok(greek.every((message) => /αντίθεση \d+,\d{2}:1 /.test(message) && message.includes("τουλάχιστον 4,5:1")), greek.join(" | "));
    initUiLanguage("en", ENGLISH);
    const english = validateThemeContrast(overrides).map((failure) => failure.message);
    assert.ok(english.every((message) => /\d+\.\d{2}:1/.test(message) && message.includes("at least 4.5:1")), english.join(" | "));
  } finally {
    initUiLanguage("el", null);
  }
});

test("validateThemeContrast: an override that stays legible reports nothing new", () => {
  const failures = validateThemeContrast({
    "--gold": { light: "#c9a25f", dark: "#d9b87a" },
  });
  assert.deepEqual(failures, []);
});

test("validateThemeContrast: a «#…» colour CSS cannot read fails once, and its pairs are not judged (THEME-03)", () => {
  const failures = validateThemeContrast({
    "--input": { light: "color-mix(in srgb, #f3ede3 38%, transparent)", dark: "#NaNNaNNaN" },
  });
  assert.deepEqual(
    failures.map((failure) => failure.message),
    ["Σκούρο θέμα: το χρώμα --input («#NaNNaNNaN») δεν είναι έγκυρο χρώμα — διαλέξτε το ξανά."],
  );
  const background = validateThemeContrast({ "--background": { light: "#12", dark: "#0c0b09" } });
  assert.equal(background.length, 1, "no «NaN:1» ratio lines for the pairs on that background");
  assert.match(background[0].message, /--background/);
  // The kits' and the base palette's own values stay valid.
  assert.deepEqual(validateThemeContrast({ "--ring": { light: "color-mix(in srgb, #c9a25f 60%, transparent)", dark: "#c9a25f80" } }), []);
});

/* ---- «Διόρθωση» of a colour that is hard to read (UXF-06) ---- */

const FAILING_PAIRS: { color: string; behind: string; minimum: number }[] = [
  { color: "#c9a25f", behind: "#ffffff", minimum: 4.5 },
  { color: "#a89f91", behind: "#ffffff", minimum: 4.5 },
  { color: "#cd7259", behind: "#fbf7f0", minimum: 4.5 },
  { color: "#6f665a", behind: "#161411", minimum: 4.5 },
  { color: "#4a443c", behind: "#0c0b09", minimum: 4.5 },
];

/** Hue distance in degrees on the colour wheel. */
function hueDistance(first: string, second: string): number {
  const gap = Math.abs(hexToHsl(first).h - hexToHsl(second).h);
  return Math.min(gap, 360 - gap);
}

test("suggestPassingTone: a passing tone for 5 known failing pairs, the hue kept within 2 degrees", () => {
  for (const { color, behind, minimum } of FAILING_PAIRS) {
    assert.ok(contrastRatio(color, behind) < minimum, `${color} on ${behind} fails today`);
    const tone = suggestPassingTone(color, behind, minimum);
    assert.ok(tone, `${color} on ${behind} has a tone`);
    assert.ok(contrastRatio(tone.value, behind) >= minimum, `${tone.value} on ${behind} passes`);
    assert.ok(hueDistance(color, tone.value) <= 2, `${color} → ${tone.value} keeps its hue`);
  }
});

test("suggestPassingTone: darker on a light background, lighter on a dark one; a passing colour is not changed; two backgrounds are both met", () => {
  assert.equal(suggestPassingTone("#c9a25f", "#ffffff", 4.5)?.direction, "darker");
  assert.equal(suggestPassingTone("#4a443c", "#0c0b09", 4.5)?.direction, "lighter");
  assert.equal(suggestPassingTone("#000000", "#ffffff", 4.5), null, "nothing to fix");
  const both = suggestPassingTone("#a89f91", ["#ffffff", "#ece6da"], 4.5);
  assert.ok(both);
  for (const behind of ["#ffffff", "#ece6da"]) assert.ok(contrastRatio(both.value, behind) >= 4.5);
  assert.equal(suggestPassingTone("#12", "#ffffff", 4.5), null, "an unreadable colour has no tone");
});

test("validateThemeContrast: a failing text colour carries its fix, and applying it clears the failure (nothing is changed by the check)", () => {
  const tokens = {
    "--background": { light: "#ffffff", dark: "#0c0b09" },
    "--surface": { light: "#f6f2ea", dark: "#161411" },
    "--gold": { light: "#c9a25f", dark: "#c9a25f" },
  };
  const before = JSON.stringify(tokens);
  const failures = validateThemeContrast(tokens);
  assert.equal(JSON.stringify(tokens), before, "the check never edits the colours");
  const gold = failures.filter((failure) => failure.fix?.token === "--gold" && failure.fix.mode === "light");
  assert.ok(gold.length > 0, "the failing gold has a fix");
  assert.equal(gold[0].fix?.direction, "darker");
  const fixed = { ...tokens, "--gold": { ...tokens["--gold"], light: gold[0].fix!.value } };
  assert.deepEqual(
    validateThemeContrast(fixed).filter((failure) => failure.fix?.token === "--gold" && failure.fix.mode === "light"),
    [],
  );
});

type Tokens = Record<string, { light: string; dark: string }>;

/** The failures of `mode` for one token. */
function failuresOf(failures: ReturnType<typeof validateThemeContrast>, token: string, mode: "light" | "dark") {
  return failures.filter((failure) => failure.pair?.token === token && failure.pair.mode === mode);
}

test("withContrastFix: a colour the site inherits from the base palette gets the fixed tone in that mode and keeps the base value in the other (UXF-06 review 1)", () => {
  const tokens: Tokens = {
    "--background": { light: "#b8b8b8", dark: "#0c0b09" },
    "--surface": { light: "#b8b8b8", dark: "#161411" },
  };
  const gold = validateThemeContrast(tokens).find((failure) => failure.fix?.token === "--gold" && failure.fix.mode === "light");
  assert.ok(gold?.fix, "the inherited gold fails on this background and has a fix");
  assert.equal("--gold" in tokens, false, "the theme does not hold it");
  const before = JSON.stringify(tokens);
  const fixed = withContrastFix(tokens, gold.fix);
  assert.equal(JSON.stringify(tokens), before, "the given theme is not edited");
  assert.equal(fixed["--gold"].light, gold.fix.value);
  assert.equal(fixed["--gold"].dark, BASE_PALETTE.gold, "the other mode keeps what the site showed");
  assert.deepEqual(failuresOf(validateThemeContrast(fixed), "--gold", "light"), []);
});

test("withContrastFix: a colour the theme holds changes only in its mode", () => {
  const tokens: Tokens = { "--gold": { light: "#c9a25f", dark: "#d4af37" } };
  const fixed = withContrastFix(tokens, { token: "--gold", mode: "light", direction: "darker", value: "#7a5c1c" });
  assert.deepEqual(fixed["--gold"], { light: "#7a5c1c", dark: "#d4af37" });
});

test("a section-band failure carries a fix that clears it on every background (UXF-06 review 3)", () => {
  const tokens: Tokens = {
    "--background": { light: "#ffffff", dark: "#0c0b09" },
    "--surface": { light: "#ffffff", dark: "#161411" },
    "--muted": { light: "#cccccc", dark: "#161411" },
    "--foreground": { light: "#6a6a6a", dark: "#f0f0f0" },
  };
  const band = failuresOf(validateThemeContrast(tokens, ["background", "muted"]), "--foreground", "light");
  assert.ok(band.length > 0, "the text fails on the muted band");
  assert.equal(band[0].pair?.behind, "--muted");
  assert.ok(band[0].fix, "the band row has a fix");
  const fixed = withContrastFix(tokens, band[0].fix);
  assert.deepEqual(failuresOf(validateThemeContrast(fixed, ["background", "muted"]), "--foreground", "light"), []);
});

test("a plain-hex field outline that is too faint carries a fix with its own subject (UXF-06 review 3)", () => {
  const tokens: Tokens = {
    "--background": { light: "#ffffff", dark: "#0c0b09" },
    "--surface": { light: "#ffffff", dark: "#161411" },
    "--input": { light: "#eeeeee", dark: "#333333" },
  };
  const outline = failuresOf(validateThemeContrast(tokens), "--input", "light");
  assert.ok(outline.length > 0 && outline[0].fix, "the faint outline has a fix");
  assert.equal(outline[0].fix.direction, "darker");
  const fixed = withContrastFix(tokens, outline[0].fix);
  assert.deepEqual(failuresOf(validateThemeContrast(fixed), "--input", "light"), []);
});

test("a colour-mix field outline always ends in a fix that clears its rows: the theme's own strength raised, or a plain tone for the inherited one (UXF-06 re-review 1)", () => {
  const page: Tokens = {
    "--background": { light: "#ffffff", dark: "#0c0b09" },
    "--surface": { light: "#ffffff", dark: "#161411" },
  };
  // The theme has no outline of its own: the base palette's pale 38 % mix is shown.
  const inherited = failuresOf(validateThemeContrast(page), "--input", "light");
  assert.ok(inherited.length > 0 && inherited.every((failure) => failure.fix), "the inherited outline carries a fix");
  assert.deepEqual(failuresOf(validateThemeContrast(withContrastFix(page, inherited[0].fix!)), "--input", "light"), []);
  // The theme holds a black 38 % mix: black cannot pass at 38 %, so the fix raises the strength.
  const mixed: Tokens = { ...page, "--input": { light: "color-mix(in srgb, #000000 38%, transparent)", dark: "#333333" } };
  const own = failuresOf(validateThemeContrast(mixed), "--input", "light");
  assert.ok(own.length > 0 && own.every((failure) => failure.fix), "the colour-mix outline carries a fix");
  assert.match(own[0].fix!.value, /^color-mix\(in srgb, #000000 \d+%, transparent\)$/);
  assert.equal(own[0].fix!.direction, "darker");
  assert.deepEqual(failuresOf(validateThemeContrast(withContrastFix(mixed, own[0].fix!)), "--input", "light"), []);
});

test("the brand colour fix is judged against the tint it makes: one click clears the page rows and the tint row (UXF-06 re-review 2a)", () => {
  const tokens: Tokens = {
    "--background": { light: "#ffffff", dark: "#0c0b09" },
    "--surface": { light: "#ffffff", dark: "#161411" },
    "--gold": { light: "#c9a25f", dark: "#c9a25f" },
  };
  const bands = ["background", "tint"];
  const gold = failuresOf(validateThemeContrast(tokens, bands), "--gold", "light");
  assert.ok(gold.some((failure) => failure.pair?.behind === "--tint"), "the gold fails on the tint");
  assert.ok(gold.every((failure) => failure.fix), "page and tint rows both carry the fix");
  assert.equal(new Set(gold.map((failure) => failure.fix?.value)).size, 1, "one value, so one button");
  const fixed = withContrastFix(tokens, gold[0].fix!);
  assert.deepEqual(failuresOf(validateThemeContrast(fixed, bands), "--gold", "light"), []);
});

test("the check changes no existing site's colours: the shipped content files give no failure and an identical resolved palette (hard rule)", () => {
  const files = [
    path.join(repoRoot, "content", "content.json"),
    path.join(repoRoot, "content", "examples", "doctor.content.json"),
    path.join(repoRoot, "..", "dr-deigmatias", "content", "content.json"),
  ].filter((file) => fs.existsSync(file));
  assert.ok(files.length >= 2);
  for (const file of files) {
    const theme = (JSON.parse(fs.readFileSync(file, "utf8")) as { theme?: { tokens?: Tokens } & SectionLookTheme }).theme;
    const tokens = theme?.tokens ?? {};
    const before = JSON.stringify([resolvePalette(css, tokens, "light"), resolvePalette(css, tokens, "dark")].map((palette) => [...palette]));
    // With the site's own section bands: its tint rows are part of "0 failures" too.
    const band = resolveSectionBackground(theme ?? {});
    const failures = validateThemeContrast(tokens, band?.colors, resolveTintAmount(band));
    const after = JSON.stringify([resolvePalette(css, tokens, "light"), resolvePalette(css, tokens, "dark")].map((palette) => [...palette]));
    assert.equal(after, before, `${file}: palette unchanged`);
    assert.deepEqual(failures, [], `${file}: nothing to fix`);
  }
});
