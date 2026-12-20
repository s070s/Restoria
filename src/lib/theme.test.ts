import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
// The base document of the stylesheet tests: the engine's example, which a site repository keeps too; a client's own
// `content/content.json` has pages that add their own CSS.
import contentJson from "../../content/examples/doctor.content.json";
import { BASE_PALETTE } from "@/lib/base-palette";
import { motionStyleSheet } from "@/lib/motion";
import { shapeStyleSheet } from "@/lib/theme-shape";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import {
  isNormalCase,
  isValidToken,
  LETTER_CASE_GROUPS,
  letterCaseStyleSheet,
  resolveRootColors,
  ROOT_BACKGROUND,
  ROOT_FOREGROUND,
  themeStyleSheet,
  typographyStyleSheet,
  type ThemeTypography,
} from "@/lib/theme";

const BACKSLASH = String.fromCharCode(92);

test("no tokens renders no stylesheet at all", () => {
  // The layout keys off the empty string to skip the <style> element.
  assert.equal(themeStyleSheet({}), "");
});

test("tokens render a :root:root block plus a prefers-color-scheme: dark override", () => {
  // Doubling the selector is what makes the override independent of the
  // order Next emits stylesheets in.
  assert.equal(
    themeStyleSheet({
      "--gold": { light: "#1e88e5", dark: "#90caf9" },
      "--radius": { light: "0.75rem", dark: "0.75rem" },
    }),
    ":root:root{--gold:#1e88e5;--radius:0.75rem;color-scheme:light}" +
      "@media (prefers-color-scheme: dark){:root:root{--gold:#90caf9;--radius:0.75rem}}",
  );
});

test("UXF2-B6-C (B6-23): the page says light, and dark only when the dark background really is dark", () => {
  const same = themeStyleSheet({ "--background": { light: "#ffffff", dark: "#ffffff" } });
  assert.ok(same.includes(":root:root{--background:#ffffff;color-scheme:light}"), same);
  assert.ok(!same.includes("color-scheme:dark"), "identical light and dark values: the dark block is not dark");
  const dark = themeStyleSheet({ "--background": { light: "#ffffff", dark: "#0c0b09" } });
  assert.ok(dark.includes("@media (prefers-color-scheme: dark){:root:root{--background:#0c0b09;color-scheme:dark}}"), dark);
  const noBackground = themeStyleSheet({ "--gold": { light: "#1e88e5", dark: "#90caf9" } });
  assert.ok(!noBackground.includes("color-scheme:dark"), "no dark background set: nothing to judge");
});

test("values keep the punctuation real CSS needs", () => {
  const css = themeStyleSheet({
    "--border": {
      light: "color-mix(in srgb, #fff 12%, transparent)",
      dark: "color-mix(in srgb, #000 12%, transparent)",
    },
  });
  assert.ok(css.includes(":root:root{--border:color-mix(in srgb, #fff 12%, transparent);color-scheme:light}"));
  assert.ok(
    css.includes(
      "@media (prefers-color-scheme: dark){:root:root{--border:color-mix(in srgb, #000 12%, transparent)}}",
    ),
  );
});

test("a value that would escape the <style> element is dropped, not emitted", () => {
  // content.json is operator-authored, but it is still data, and this string
  // ends up inside a <style> tag in every page of the site.
  const css = themeStyleSheet({
    "--gold": { light: "#fff</style><script>alert(1)</script>", dark: "#111" },
    "--surface": { light: "#161411", dark: "#f5f5f0" },
  });
  assert.ok(!css.includes("<"));
  assert.ok(!css.includes("script"));
  // --gold's light side is dropped, but its (valid) dark side still renders —
  // light/dark are validated independently, one bad side doesn't sink the pair.
  assert.equal(
    css,
    ":root:root{--surface:#161411;color-scheme:light}" +
      "@media (prefers-color-scheme: dark){:root:root{--gold:#111;--surface:#f5f5f0}}",
  );
});

test("a value that would start a new declaration or rule is dropped", () => {
  assert.equal(themeStyleSheet({ "--gold": { light: "red;background:url(x)", dark: "red;background:url(x)" } }), "");
  assert.equal(themeStyleSheet({ "--gold": { light: "red}body{display:none", dark: "red}body{display:none" } }), "");
  assert.equal(
    themeStyleSheet({ "--gold": { light: BACKSLASH + "0000", dark: BACKSLASH + "0000" } }),
    "",
  );
});

test("only custom-property names are accepted", () => {
  assert.ok(isValidToken("--gold", "#fff"));
  assert.ok(isValidToken("--gold-soft", "#fff"));
  assert.ok(!isValidToken("gold", "#fff"), "a bare name is not a custom property");
  assert.ok(!isValidToken("--Gold", "#fff"), "globals.css names are lowercase");
  assert.ok(!isValidToken("--gold:x", "#fff"));
  assert.ok(!isValidToken("--", "#fff"));
});

test("an empty or whitespace-only value is dropped rather than emitted", () => {
  // `--gold:;` is a parse error that takes the whole declaration block with
  // it in some engines; there is no useful reading of a blank override.
  assert.equal(themeStyleSheet({ "--gold": { light: "", dark: "" } }), "");
  assert.equal(themeStyleSheet({ "--gold": { light: "   ", dark: "   " } }), "");
});

// --- resolveRootColors: the 404 and the root redirect (spec §3.10) ------------------

test("a theme with no tokens leaves the root pages the palette globals.css ships", () => {
  assert.deepEqual(resolveRootColors({}), { background: "#0c0b09", foreground: "#f3ede3" });
  // The fallback is the base palette, not a copy that can drift from it —
  // base-palette.test.ts ties BASE_PALETTE to globals.css.
  assert.equal(ROOT_BACKGROUND, BASE_PALETTE.background);
  assert.equal(ROOT_FOREGROUND, BASE_PALETTE.foreground);
});

test("the theme's light --background and --foreground win, each on its own", () => {
  const both = resolveRootColors({
    "--background": { light: "#ffffff", dark: "#000000" },
    "--foreground": { light: "#1a1a1a", dark: "#eeeeee" },
  });
  assert.deepEqual(both, { background: "#ffffff", foreground: "#1a1a1a" });

  assert.deepEqual(resolveRootColors({ "--background": { light: "#fafaf7", dark: "#101010" } }), {
    background: "#fafaf7",
    foreground: ROOT_FOREGROUND,
  });
  assert.deepEqual(resolveRootColors({ "--foreground": { light: "#222", dark: "#ddd" } }), {
    background: ROOT_BACKGROUND,
    foreground: "#222",
  });
});

test("only the light value is read — an inline style cannot follow prefers-color-scheme", () => {
  // A token with a dark side alone changes nothing for the root pages.
  const darkOnly = resolveRootColors({ "--background": { light: "", dark: "#000000" } });
  assert.equal(darkOnly.background, ROOT_BACKGROUND);
  const lightWins = resolveRootColors({ "--background": { light: "#ffffff", dark: "#000000" } });
  assert.equal(lightWins.background, "#ffffff");
});

test("a value themeStyleSheet would drop is not painted either — the fallback stands", () => {
  for (const bad of ["", "   ", "#fff;background:url(x)", "red}body{display:none", "#fff</style>", BACKSLASH + "0000"]) {
    assert.deepEqual(
      resolveRootColors({
        "--background": { light: bad, dark: "#000" },
        "--foreground": { light: bad, dark: "#fff" },
      }),
      { background: ROOT_BACKGROUND, foreground: ROOT_FOREGROUND },
      JSON.stringify(bad),
    );
  }
});

test("a colour is used as written, trimmed; color-mix() and other real CSS survive", () => {
  assert.equal(resolveRootColors({ "--background": { light: "  #fdfdfb ", dark: "#000" } }).background, "#fdfdfb");
  assert.equal(
    resolveRootColors({ "--foreground": { light: "color-mix(in srgb, #000 92%, #fff)", dark: "#fff" } }).foreground,
    "color-mix(in srgb, #000 92%, #fff)",
  );
});

test("other tokens change nothing for the root pages", () => {
  assert.deepEqual(
    resolveRootColors({
      "--gold": { light: "#1e88e5", dark: "#90caf9" },
      "--card": { light: "#ffffff", dark: "#000000" },
    }),
    { background: ROOT_BACKGROUND, foreground: ROOT_FOREGROUND },
  );
});

test("no root page hard-codes the base palette: global-not-found.tsx and the '/' redirect's layout read resolveRootColors (global-error.tsx is the one exception)", () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const appDir = path.join(repoRoot, "src", "app");
  const literal = new RegExp(`${ROOT_BACKGROUND}|${ROOT_FOREGROUND}`, "i");
  const read = (name: string) => fs.readFileSync(path.join(appDir, name), "utf8");
  // The "/" redirect lives in its own route group since Next 16.4 required it to have a root layout.
  const rootRedirectFiles = ["(root-redirect)/layout.tsx", "(root-redirect)/page.tsx"];
  const topLevel = fs.readdirSync(appDir).filter((name) => name.endsWith(".tsx") && name !== "global-error.tsx");
  assert.ok(topLevel.includes("global-not-found.tsx"), "the root 404 was not found");
  for (const name of [...topLevel, ...rootRedirectFiles]) {
    assert.ok(!literal.test(read(name)), `src/app/${name} hard-codes the base palette — read resolveRootColors(theme.tokens)`);
  }
  // The two documents painted before any stylesheet — the 404 and the "/" redirect — read the theme.
  for (const name of ["global-not-found.tsx", "(root-redirect)/layout.tsx"]) {
    assert.ok(read(name).includes("resolveRootColors("), `src/app/${name} does not read the theme's colours`);
  }
  // global-error.tsx is a "use client" component: reading the theme there would ship the
  // whole content document to the browser, and the last-resort error screen must not
  // depend on the data whose failure can put a visitor on it. It keeps its literals.
  assert.ok(/^"use client"/.test(read("global-error.tsx")), "global-error.tsx is a client component — the reason it keeps its literals");
});

// --- typographyStyleSheet: text styles, the base font size and system fonts (spec §3.2) -----------------

type Style = ThemeTypography["textStyles"][string];
const style = (weight: number, over: Partial<Style> = {}): Style => ({ fontRef: "heading", weight, letterSpacing: 0, ...over });
const typography = (over: Partial<ThemeTypography> = {}): ThemeTypography => ({ baseFontSize: null, fonts: {}, textStyles: {}, ...over });
const fontRef = (source: "google" | "custom" | "system", family: string, fallback = "sans-serif") => ({
  family,
  source,
  url: null,
  fallback,
  weights: [],
});
const braces = (css: string, char: string) => css.split(char).length - 1;
/** No stylesheet may leave its <style> element or unbalance its own blocks. */
function assertWellFormed(css: string, label: string) {
  assert.ok(!css.includes("<") && !css.includes(">"), label + ": no angle brackets");
  assert.equal(braces(css, "{"), braces(css, "}"), label + ": balanced braces");
}

const FORK: ThemeTypography = typography({
  baseFontSize: 106.25,
  fonts: { heading: fontRef("google", "Manrope"), body: fontRef("google", "Manrope") },
  textStyles: {
    body: style(300, { fontRef: "body" }),
    heading1: style(700),
    heading2: style(700),
    heading3: style(700),
    kicker: style(500, { fontRef: "body", sizeRem: { desktop: 0.75, tablet: 0.75, mobile: 0.75 } }),
  },
});

test("a theme with no base size, no text style and no system font emits no typography at all", () => {
  // The layout keys off the empty string to skip the <style> element — so a document that sets none emits nothing.
  assert.equal(typographyStyleSheet(typography()), "");
  // A loaded (google or custom) font defines its variable through next/font, not here.
  assert.equal(typographyStyleSheet(typography({ fonts: { heading: fontRef("google", "Playfair Display"), body: fontRef("custom", "Mine") } })), "");
  // A key nothing reads validates and does nothing.
  assert.equal(typographyStyleSheet(typography({ textStyles: { accent: style(600), Heading1: style(600), heading4: style(600) } })), "");
});

test("the doctor fork's typography: html 106.25%, body 300, h1–h3 700, kicker 500 at 0.75rem", () => {
  assert.equal(
    typographyStyleSheet(FORK),
    ":root{--heading-weight:700}" +
      "@layer base{html{font-size:106.25%}" +
      ":root body{font-weight:300;font-family:var(--font-inter)}" +
      ":root h1{font-weight:700;font-family:var(--font-display)}" +
      ":root h2{font-weight:700;font-family:var(--font-display)}" +
      ":root h3{font-weight:700;font-family:var(--font-display)}}" +
      ":root .kicker{font-weight:500;font-size:0.75rem;font-family:var(--font-inter)}",
  );
  assertWellFormed(typographyStyleSheet(FORK), "the fork's set");
});

test("the base size alone is one html rule in the base layer", () => {
  assert.equal(typographyStyleSheet(typography({ baseFontSize: 106.25 })), "@layer base{html{font-size:106.25%}}");
  assert.equal(typographyStyleSheet(typography({ baseFontSize: 100 })), "@layer base{html{font-size:100%}}");
  assert.equal(typographyStyleSheet(typography({ baseFontSize: null })), "");
});

test("element rules are in @layer base, so utilities win, and prefixed with :root, so preflight's h1 rule does not; the kicker is unlayered", () => {
  const css = typographyStyleSheet(FORK);
  const layerEnd = css.indexOf(":root .kicker");
  const layered = css.slice(css.indexOf("@layer base{"), layerEnd);
  for (const selector of [":root body{", ":root h1{", ":root h2{", ":root h3{", "html{"]) assert.ok(layered.includes(selector), selector + " is in the layer");
  assert.ok(!layered.includes(".kicker"), "the kicker is not in the layer");
  // No bare element selector: a bare `h1` and preflight's `h1` tie on layer and specificity, and source order decides.
  for (const element of ["body", "h1", "h2", "h3"]) {
    assert.ok(!css.includes("{" + element + "{") && !css.includes("}" + element + "{"), "a bare " + element + " rule");
  }
  // The kicker rule ends the sheet, outside every block.
  assert.ok(css.endsWith("}") && css.indexOf(":root .kicker{") > css.indexOf("@layer base{"));
  assert.equal(braces(layered, "{"), braces(layered, "}"), "the layer closes before the kicker rule");
});

test("a text style states only what it names: weight alone is one declaration", () => {
  assert.equal(typographyStyleSheet(typography({ textStyles: { heading1: style(700, { fontRef: "" }) } })), ":root{--heading-weight:700}@layer base{:root h1{font-weight:700}}");
  assert.equal(typographyStyleSheet(typography({ textStyles: { body: style(300, { fontRef: "" }) } })), "@layer base{:root body{font-weight:300}}");
  assert.equal(typographyStyleSheet(typography({ textStyles: { kicker: style(500, { fontRef: "" }) } })), ":root .kicker{font-weight:500}");
});

test("size, line height, letter spacing, colour and typeface follow the weight when the style has them", () => {
  const full = style(600, {
    fontRef: "body",
    sizeRem: { desktop: 1.125, tablet: 1.125, mobile: 1.125 },
    lineHeight: 1.6,
    letterSpacing: 0.05,
    colorToken: "--muted-foreground",
  });
  assert.equal(
    typographyStyleSheet(typography({ textStyles: { body: full } })),
    "@layer base{:root body{font-weight:600;font-size:1.125rem;line-height:1.6;letter-spacing:0.05em;color:var(--muted-foreground);font-family:var(--font-inter)}}",
  );
});

test("tablet and mobile sizes become media rules only where they change the size in force", () => {
  const sizes = (desktop: number, tablet: number, mobile: number) =>
    typographyStyleSheet(typography({ textStyles: { heading2: style(600, { fontRef: "", sizeRem: { desktop, tablet, mobile } }) } }));
  const head = "@layer base{:root h2{font-weight:600;font-size:2.5rem}";
  const tabletRule = "@media (max-width:1024px){:root h2{font-size:2rem}}";
  const mobileRule = "@media (max-width:640px){:root h2{font-size:1.75rem}}";
  assert.equal(sizes(2.5, 2, 1.75), head + tabletRule + mobileRule + "}", "all three differ: both media rules, mobile last so it wins");
  assert.equal(sizes(2.5, 2.5, 2.5), head + "}", "all equal: no media rule");
  assert.equal(sizes(2.5, 2.5, 1.75), head + mobileRule + "}", "only mobile differs");
  assert.equal(sizes(2.5, 2, 2), head + tabletRule + "}", "tablet differs and mobile follows it: no mobile rule");
  assert.equal(
    sizes(2.5, 2, 2.5),
    head + tabletRule + "@media (max-width:640px){:root h2{font-size:2.5rem}}}",
    "mobile back to the desktop size still needs its rule, or the tablet one would win below 640px",
  );
  // The kicker's media rules use its own unlayered selector.
  const kicker = typographyStyleSheet(typography({ textStyles: { kicker: style(500, { fontRef: "", sizeRem: { desktop: 0.75, tablet: 0.7, mobile: 0.65 } }) } }));
  assert.equal(
    kicker,
    ":root .kicker{font-weight:500;font-size:0.75rem}" +
      "@media (max-width:1024px){:root .kicker{font-size:0.7rem}}@media (max-width:640px){:root .kicker{font-size:0.65rem}}",
  );
});

test("letter spacing is in em, and 0 (the default) leaves the element's own tracking alone", () => {
  const spaced = (letterSpacing: number) => typographyStyleSheet(typography({ textStyles: { kicker: style(500, { fontRef: "", letterSpacing }) } }));
  assert.equal(spaced(0.2), ":root .kicker{font-weight:500;letter-spacing:0.2em}");
  assert.equal(spaced(-0.02), ":root .kicker{font-weight:500;letter-spacing:-0.02em}");
  assert.equal(spaced(0), ":root .kicker{font-weight:500}", "the engine's own tracking-[0.28em] is not overridden with none");
});

test("a colour is a custom property reference — anything else is not emitted", () => {
  const coloured = (colorToken: string | undefined) => typographyStyleSheet(typography({ textStyles: { body: style(400, { fontRef: "", colorToken }) } }));
  assert.equal(coloured("--gold"), "@layer base{:root body{font-weight:400;color:var(--gold)}}");
  assert.equal(coloured("--gold-soft"), "@layer base{:root body{font-weight:400;color:var(--gold-soft)}}");
  for (const bad of ["gold", "--Gold", "--gold);x{", "--", "", "#fff"]) assert.equal(coloured(bad), "@layer base{:root body{font-weight:400}}", JSON.stringify(bad));
  assert.equal(coloured(undefined), "@layer base{:root body{font-weight:400}}");
});

test("the typeface follows the heading and body roles; any other fontRef names nothing that is loaded", () => {
  const family = (fontRefName: string) =>
    typographyStyleSheet(typography({ textStyles: { body: style(400, { fontRef: fontRefName }) } }));
  assert.ok(family("heading").includes("font-family:var(--font-display)"));
  assert.ok(family("body").includes("font-family:var(--font-inter)"));
  for (const other of ["accent", "", "constructor", "__proto__", "Body"]) assert.ok(!family(other).includes("font-family"), JSON.stringify(other));
});

test("--heading-weight is heading1's weight, and only heading1's", () => {
  const vars = (textStyles: ThemeTypography["textStyles"]) => typographyStyleSheet(typography({ textStyles })).includes("--heading-weight");
  assert.equal(vars({ heading1: style(700) }), true);
  assert.equal(vars({ heading2: style(700), heading3: style(700), body: style(300), kicker: style(500) }), false);
  assert.equal(vars({}), false);
  assert.ok(typographyStyleSheet(typography({ textStyles: { heading1: style(650) } })).startsWith(":root{--heading-weight:650}"));
});

test("a system font role defines the variable its typeface would have loaded into — from its family and fallback", () => {
  const fonts = {
    heading: fontRef("system", "Georgia", "serif"),
    body: fontRef("system", "Segoe UI", "system-ui, sans-serif"),
  };
  assert.equal(
    typographyStyleSheet(typography({ fonts })),
    ':root{--font-display:"Georgia", serif;--font-inter:"Segoe UI", system-ui, sans-serif}',
    "heading first, then body; a family name is quoted",
  );
  // One system role, one loaded role: only the system one is defined here.
  assert.equal(typographyStyleSheet(typography({ fonts: { heading: fontRef("google", "Playfair Display"), body: fontRef("system", "Arial", "sans-serif") } })), ':root{--font-inter:"Arial", sans-serif}');
  // A generic family keyword is written bare (and lower-cased); a name wrapped in quotes is unwrapped and quoted once.
  assert.equal(typographyStyleSheet(typography({ fonts: { body: fontRef("system", "System-UI", "sans-serif") } })), ":root{--font-inter:system-ui, sans-serif}");
  assert.equal(typographyStyleSheet(typography({ fonts: { body: fontRef("system", "'Helvetica Neue'", "Arial, sans-serif") } })), ':root{--font-inter:"Helvetica Neue", Arial, sans-serif}');
  // Either half alone is a stack; neither is nothing to define.
  assert.equal(typographyStyleSheet(typography({ fonts: { body: fontRef("system", "", "sans-serif") } })), ":root{--font-inter:sans-serif}");
  assert.equal(typographyStyleSheet(typography({ fonts: { body: fontRef("system", "Arial", "") } })), ':root{--font-inter:"Arial"}');
  assert.equal(typographyStyleSheet(typography({ fonts: { body: fontRef("system", "  ", " ") } })), "");
  // Only the two roles the generated module knows are read.
  assert.equal(typographyStyleSheet(typography({ fonts: { accent: fontRef("system", "Arial", "sans-serif") } })), "");
  // It comes before everything else, in the same :root block as --heading-weight.
  assert.ok(typographyStyleSheet(typography({ fonts, textStyles: { heading1: style(700) } })).startsWith(':root{--font-display:"Georgia", serif;--font-inter:"Segoe UI", system-ui, sans-serif;--heading-weight:700}'));
});

test("a system font's family and fallback come from a content file and cannot leave the stylesheet", () => {
  const stack = (family: string, fallback: string) => typographyStyleSheet(typography({ fonts: { body: fontRef("system", family, fallback) } }));
  // An unusable family drops out; the fallback still gives the role a stack.
  for (const family of ['A"B', "A'B", "A;B", "A{B", "A}B", "A<B", "A>B", "A" + BACKSLASH + "B", "</style><script>alert(1)</script>"]) {
    assert.equal(stack(family, "sans-serif"), ":root{--font-inter:sans-serif}", JSON.stringify(family));
  }
  // An unusable fallback drops out; the family stands alone.
  for (const fallback of ["a;b", "a}b", "a{b", "</style>", "a" + BACKSLASH + "b"]) {
    assert.equal(stack("Arial", fallback), ':root{--font-inter:"Arial"}', JSON.stringify(fallback));
  }
  assert.equal(stack("A;B", "a;b"), "", "nothing usable: nothing emitted");
  // A pasted newline is a space.
  assert.equal(stack("Segoe" + String.fromCharCode(10) + "UI", "sans-serif"), ':root{--font-inter:"Segoe UI", sans-serif}');
  for (const [family, fallback] of [["</style>", "x"], ["Arial", "</style>"], ["A{B", "x;y"]]) assertWellFormed(stack(family, fallback), family + " / " + fallback);
});

test("the typography and the token overrides share one stylesheet: the tokens first, then the type", () => {
  const withTheme = (theme: Record<string, unknown>) => {
    const raw = structuredClone(contentJson) as unknown as Record<string, unknown>;
    raw.theme = theme;
    return parseContent(raw);
  };
  const tokens = { "--gold": { light: "#1e88e5", dark: "#90caf9" } };
  const both = withTheme({ tokens, baseFontSize: 106.25, textStyles: { heading1: { fontRef: "heading", weight: 700 } } });
  const readers = createReaders(both, { assertSample: false });
  assert.equal(readers.getThemeStyleSheet(), themeStyleSheet(both.theme.tokens) + typographyStyleSheet(both.theme));
  assert.ok(readers.getThemeStyleSheet().startsWith(":root:root{--gold:#1e88e5;color-scheme:light}"));
  assert.ok(readers.getThemeStyleSheet().endsWith(":root h1{font-weight:700;font-family:var(--font-display)}}"));
  // Type alone, tokens alone, and neither.
  assert.ok(createReaders(withTheme({ baseFontSize: 110 }), { assertSample: false }).getThemeStyleSheet() === "@layer base{html{font-size:110%}}");
  assert.equal(createReaders(withTheme({ tokens }), { assertSample: false }).getThemeStyleSheet(), themeStyleSheet(both.theme.tokens));
  assert.equal(createReaders(withTheme({}), { assertSample: false }).getThemeStyleSheet(), "", "a theme that sets nothing emits nothing: the site is unchanged");
});

test("the mobile menu's title follows --heading-weight with a 500 fallback (sheet.tsx bakes font-medium into it)", () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  // The sheet's content moved from navbar.tsx to mobile-nav.tsx (p33-11); the title is still the classic sheet's.
  const mobileNav = fs.readFileSync(path.join(repoRoot, "src", "components", "layout", "mobile-nav.tsx"), "utf8");
  assert.ok(mobileNav.includes('style={{ fontWeight: "var(--heading-weight, 500)" }}'), "the title reads the variable");
  const sheet = fs.readFileSync(path.join(repoRoot, "src", "components", "ui", "sheet.tsx"), "utf8");
  assert.ok(sheet.includes("font-heading text-base font-medium text-foreground"), "font-medium is 500: the fallback keeps today's weight");
});

test("a number CSS cannot hold, or that would blank the text, is left out — and the rest of the style still applies", () => {
  const css = (over: Partial<Style>, extra: Partial<ThemeTypography> = {}) =>
    typographyStyleSheet(typography({ textStyles: { body: style(400, { fontRef: "", ...over }) }, ...extra }));
  // The style editor writes 0 when a size box is emptied: font-size:0rem would make the text vanish.
  assert.equal(css({ sizeRem: { desktop: 0, tablet: 0, mobile: 0 } }), "@layer base{:root body{font-weight:400}}");
  assert.equal(css({ lineHeight: 0 }), "@layer base{:root body{font-weight:400}}");
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1]) {
    assert.equal(css({ sizeRem: { desktop: bad, tablet: bad, mobile: bad }, lineHeight: bad }), "@layer base{:root body{font-weight:400}}", String(bad));
  }
  assert.equal(css({ letterSpacing: Number.NaN }), "@layer base{:root body{font-weight:400}}");
  assert.equal(typographyStyleSheet(typography({ baseFontSize: Number.NaN })), "");
  assert.equal(typographyStyleSheet(typography({ baseFontSize: 0 })), "");
  // A weight outside CSS's 1–1000 is dropped, and heading1's does not become --heading-weight.
  for (const weight of [0, -400, 1001, Number.NaN]) {
    assert.equal(typographyStyleSheet(typography({ textStyles: { heading1: style(weight, { fontRef: "" }) } })), "", String(weight));
  }
  assert.equal(typographyStyleSheet(typography({ textStyles: { heading1: style(1, { fontRef: "" }) } })), ":root{--heading-weight:1}@layer base{:root h1{font-weight:1}}");
  assert.equal(typographyStyleSheet(typography({ textStyles: { heading1: style(1000, { fontRef: "" }) } })), ":root{--heading-weight:1000}@layer base{:root h1{font-weight:1000}}");
  // A size that was emptied at one width is just not set there: the widths that have one still get their rules.
  const sized = (desktop: number, tablet: number, mobile: number) => css({ sizeRem: { desktop, tablet, mobile } });
  assert.equal(sized(2, 0, 1.5), "@layer base{:root body{font-weight:400;font-size:2rem}@media (max-width:640px){:root body{font-size:1.5rem}}}");
  assert.equal(sized(0, 1.75, 1.75), "@layer base{:root body{font-weight:400}@media (max-width:1024px){:root body{font-size:1.75rem}}}", "no desktop size: the tablet one is the first");
  // Trailing zeros and float noise do not reach the stylesheet.
  assert.equal(css({ lineHeight: 1.1 + 0.2 }), "@layer base{:root body{font-weight:400;line-height:1.3}}");
  assert.equal(css({ sizeRem: { desktop: 1.50000001, tablet: 1.5, mobile: 1.5 } }), "@layer base{:root body{font-weight:400;font-size:1.5rem}}");
});

// --- the «Κεφαλαία» switch (plan 49) ------------------------------------------------------------------------------

test("letterCaseStyleSheet: nothing when no group is set to normal, so an existing site's theme CSS is unchanged", () => {
  assert.equal(letterCaseStyleSheet({}), "");
  assert.equal(letterCaseStyleSheet({ letterCase: {} }), "");
  assert.equal(letterCaseStyleSheet({ letterCase: { titles: "upper", menu: "upper", buttons: "upper", labels: "upper" } }), "");
  const spacedKicker = { kicker: { fontRef: "body", sizeRem: { desktop: 1, tablet: 0, mobile: 0 }, weight: 500, lineHeight: 1.5, letterSpacing: 0.3 } };
  assert.equal(letterCaseStyleSheet({ textStyles: spacedKicker }), "", "a kicker letter spacing alone emits nothing");
  assert.deepEqual([...LETTER_CASE_GROUPS], ["titles", "menu", "buttons", "labels"]);
  assert.equal(isNormalCase(undefined, "menu"), false);
  assert.equal(isNormalCase({ menu: "normal" }, "menu"), true);
  assert.equal(isNormalCase({ menu: "normal" }, "titles"), false);
});

test("letterCaseStyleSheet: one unlayered rule per normal group, the labels group also covering every .kicker", () => {
  const reset = "{text-transform:none;letter-spacing:normal}";
  assert.equal(letterCaseStyleSheet({ letterCase: { titles: "normal" } }), `:root .case-titles${reset}`);
  assert.equal(letterCaseStyleSheet({ letterCase: { menu: "normal", buttons: "upper" } }), `:root .case-menu${reset}`);
  assert.equal(letterCaseStyleSheet({ letterCase: { labels: "normal" } }), `:root .case-labels,:root .kicker${reset}`);
  assert.equal(
    letterCaseStyleSheet({ letterCase: { labels: "normal", buttons: "normal", menu: "normal", titles: "normal" } }),
    `:root .case-titles${reset}:root .case-menu${reset}:root .case-buttons${reset}:root .case-labels,:root .kicker${reset}`,
    "always in the group order, whatever order the document lists them",
  );
});

test("labels set to normal keep a «Υπέρτιτλος» letter spacing the Owner set: the kicker loses only its capitals", () => {
  const style = (letterSpacing: number) => ({ kicker: { fontRef: "body", sizeRem: { desktop: 1, tablet: 0, mobile: 0 }, weight: 500, lineHeight: 1.5, letterSpacing } });
  const reset = "{text-transform:none;letter-spacing:normal}";
  assert.equal(
    letterCaseStyleSheet({ letterCase: { labels: "normal" }, textStyles: style(0.3) }),
    `:root .case-labels${reset}:root .kicker{text-transform:none}`,
    "the other .case-labels elements still go back to normal spacing",
  );
  assert.equal(letterCaseStyleSheet({ letterCase: { labels: "normal" }, textStyles: style(0) }), `:root .case-labels,:root .kicker${reset}`, "0 is «not set»");
  assert.equal(letterCaseStyleSheet({ letterCase: { titles: "normal" }, textStyles: style(0.3) }), `:root .case-titles${reset}`, "only the labels group holds the kicker");
});

test("the switch's rules come last in the theme stylesheet, after the kicker's own rule (which keeps its own letter spacing)", () => {
  const raw = structuredClone(contentJson) as unknown as Record<string, unknown>;
  raw.theme = {
    textStyles: { kicker: { fontRef: "body", weight: 500, letterSpacing: 0.3 } },
    letterCase: { labels: "normal" },
  };
  const content = parseContent(raw);
  const css = createReaders(content, { assertSample: false }).getThemeStyleSheet();
  const kickerAt = css.indexOf(":root .kicker{font-weight:500");
  const switchAt = css.indexOf(":root .case-labels{text-transform:none;letter-spacing:normal}:root .kicker{text-transform:none}");
  assert.ok(kickerAt >= 0 && switchAt > kickerAt, css);
  assert.ok(css.endsWith(":root .kicker{text-transform:none}"), css);
});

test("site code draws capitals only through a letter-case group, so the switch reaches every one", () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  // The site-drawn folders; the editor (`src/app/admin`) keeps its own capitals.
  const folders = ["src/components", "src/lib/parts", "src/app/[locale]"];
  // A bare `uppercase` class token inside a class string (comments and prose say "uppercase," or "uppercase.").
  const classToken = /["'`\s]uppercase["'`\s]/;
  const offenders: string[] = [];
  for (const folder of folders) {
    for (const entry of fs.readdirSync(path.join(repoRoot, folder), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.tsx?$/.test(entry.name) || entry.name.includes(".test.")) continue;
      const file = path.join(entry.parentPath, entry.name);
      if (classToken.test(fs.readFileSync(file, "utf8"))) offenders.push(path.relative(repoRoot, file));
    }
  }
  assert.deepEqual(offenders, [], "use case-titles / case-menu / case-buttons / case-labels instead of uppercase");
  const css = fs.readFileSync(path.join(repoRoot, "src/app/globals.css"), "utf8");
  for (const group of LETTER_CASE_GROUPS) {
    assert.match(css, new RegExp(String.raw`@utility case-${group} \{\s*text-transform: uppercase;\s*\}`), group);
  }
});

test("the menu and buttons styles are unlayered rules on case-menu and site-button, after the kicker, and only when set", () => {
  const menu = typographyStyleSheet(typography({ fonts: { body: fontRef("google", "Manrope") }, textStyles: { menu: style(700, { fontRef: "body" }) } }));
  assert.equal(menu, ":root .case-menu{font-weight:700;font-family:var(--font-inter)}");
  const both = typographyStyleSheet(typography({ textStyles: { buttons: style(700, { fontRef: "" }), menu: style(600, { fontRef: "" }), kicker: style(500, { fontRef: "" }) } }));
  assert.equal(both, ":root .kicker{font-weight:500}:root .case-menu{font-weight:600}:root .site-button{font-weight:700}");
  assert.equal(typographyStyleSheet(typography({ textStyles: { menu: style(700, { fontRef: "" }) } })).includes("@layer"), false);
  // Neither style set: the sheet is what it was.
  assert.equal(typographyStyleSheet(FORK).includes("site-button"), false);
});

test("the card text style is an unlayered rule on card-text, only when set", () => {
  const cards = typographyStyleSheet(typography({ textStyles: { cardText: style(400, { fontRef: "" }) } }));
  assert.equal(cards, ":root .card-text{font-weight:400}");
  assert.equal(typographyStyleSheet(FORK).includes("card-text"), false);
});

test("a heading style's colour also reaches the gold titles of its level, unlayered; no colour, no title rule", () => {
  const black = typographyStyleSheet(typography({ textStyles: { heading2: style(700, { fontRef: "", colorToken: "--foreground" }) } }));
  assert.equal(black, "@layer base{:root h2{font-weight:700;color:var(--foreground)}}:root h2.case-titles{color:var(--foreground)}");
  const weightOnly = typographyStyleSheet(typography({ textStyles: { heading1: style(700, { fontRef: "" }) } }));
  assert.equal(weightOnly.includes("case-titles"), false);
});

test("DRK1112: a theme without shape and motion renders the stylesheet it always did; a set one adds its variables after the capitals switch", () => {
  const withTheme = (theme: Record<string, unknown>) => {
    const raw = structuredClone(contentJson) as unknown as Record<string, unknown>;
    raw.theme = theme;
    return parseContent(raw);
  };
  const tokens = { "--gold": { light: "#1e88e5", dark: "#90caf9" } };
  const plain = withTheme({ tokens, letterCase: { titles: "normal" } });
  const before = themeStyleSheet(plain.theme.tokens) + typographyStyleSheet(plain.theme) + letterCaseStyleSheet(plain.theme);
  assert.equal(createReaders(plain, { assertSample: false }).getThemeStyleSheet(), before, "no shape, no motion: the same bytes");
  const looked = withTheme({ tokens, letterCase: { titles: "normal" }, shape: { corners: "round" }, motion: { level: "calm" } });
  const css = createReaders(looked, { assertSample: false }).getThemeStyleSheet();
  assert.equal(css, before + shapeStyleSheet({ shape: { corners: "round" } }) + motionStyleSheet({ motion: { level: "calm" } }));
  assert.equal(createReaders(withTheme({ shape: { corners: "round" } }), { assertSample: false }).getThemeStyleSheet(), shapeStyleSheet({ shape: { corners: "round" } }));
});
