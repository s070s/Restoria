/**
 * Per-client theme overrides.
 *
 * `globals.css` defines the palette as CSS custom properties on `:root`. A
 * client's `theme.tokens` overrides any of them, which is the whole rebrand
 * story for this template: without it every instance ships the template's
 * gold-on-near-black, and the field sat in the schema with no reader at all
 * until 2026-09-05 — an owner could set it, get a green build, and see no
 * change. `typographyStyleSheet` is the same seam for type: the text styles,
 * the base font size and the `system` font stacks.
 */
import { parseHex, relativeLuminance, tintTextColors } from "@/lib/contrast";
import { FONT_ROLE_VARIABLES, FONT_ROLES, type FontRole } from "@/lib/fonts-codegen";
import { MOBILE_MAX_WIDTH, TABLET_MAX_WIDTH } from "@/lib/layout-breakpoints";
import { motionStyleSheet, type MotionTheme } from "@/lib/motion";
import type { Content } from "@/lib/schema";
import { resolveSectionBackground, resolveTintAmount, sectionLookStyleSheet, TINT_COLOR, type SectionLookTheme } from "@/lib/section-look";
import { shapeStyleSheet, type ShapeTheme } from "@/lib/theme-shape";

/** A CSS custom property name, e.g. `--gold`. */
export const TOKEN_NAME = /^--[a-z0-9]+(?:-[a-z0-9]+)*$/;

const BACKSLASH = String.fromCharCode(92);

/**
 * A token value. Deliberately a denylist of the characters that would let a
 * value break out of the declaration it sits in — `;` (new declaration), `{`
 * `}` (new rule), `<` `>` (out of the <style> element entirely) and the
 * backslash CSS uses for escapes. Everything else is allowed, because the
 * useful value space is wide: `#c9a25f`, `color-mix(in srgb, …)`,
 * `0.375rem`, a font stack with quotes and commas.
 */
export const TOKEN_VALUE = new RegExp("^[^<>{};" + BACKSLASH + BACKSLASH + "]+$");

export function isValidToken(name: string, value: string): boolean {
  return TOKEN_NAME.test(name) && TOKEN_VALUE.test(value.trim()) && value.trim().length > 0;
}

/** A token's light- and dark-mode values (plan 14 §4a.6/task 14, SPEC.md §4.2.5). */
export interface TokenPair {
  light: string;
  dark: string;
}

/**
 * Render `theme.tokens` as a stylesheet, or `""` when there is nothing to
 * override (so the layout can skip the element entirely).
 *
 * The selector is `:root:root`, not `:root`. Repeating it doubles the
 * specificity, so these declarations beat `globals.css`'s `:root` block
 * wherever the browser ends up putting this element — the override must not
 * depend on the order Next and React choose to emit stylesheets in. The dark
 * values render in a `@media (prefers-color-scheme: dark)` block, so a
 * client's rebrand follows the visitor's OS/browser preference automatically
 * — nothing downstream (`TextStyle.colorToken` included) needs to know
 * light/dark exists.
 *
 * Invalid tokens are skipped rather than escaped, and light/dark are
 * validated independently — a bad `dark` value drops only that side, not the
 * whole pair. `schema.ts` already rejects them at parse time with a field
 * path, so reaching this filter means the caller bypassed validation (a
 * future CMS writing tokens straight through, plan 15) — and silently
 * dropping one declaration is a far better failure than emitting a
 * `</style>` a content file asked for.
 */
export function themeStyleSheet(tokens: Record<string, TokenPair>): string {
  const light: string[] = [];
  const dark: string[] = [];
  for (const [name, pair] of Object.entries(tokens)) {
    if (isValidToken(name, pair.light)) light.push(`${name}:${pair.light.trim()}`);
    if (isValidToken(name, pair.dark)) dark.push(`${name}:${pair.dark.trim()}`);
  }
  if (light.length === 0 && dark.length === 0) return "";
  // `color-scheme` makes the browser's own controls and scrollbars follow the page (UXF2-B6-C, B6-23): light always,
  // dark only where the dark background really is dark (a site whose dark values equal its light ones stays light).
  if (light.length > 0) light.push("color-scheme:light");
  if (dark.length > 0 && isDarkBackground(tokens["--background"]?.dark)) dark.push("color-scheme:dark");
  let css = light.length > 0 ? `:root:root{${light.join(";")}}` : "";
  if (dark.length > 0) {
    css += `@media (prefers-color-scheme: dark){:root:root{${dark.join(";")}}}`;
  }
  return css;
}

/** Below this relative luminance a background counts as dark (the middle of WCAG's 0 to 1). */
const DARK_BACKGROUND_LUMINANCE = 0.5;
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** True for a hex colour whose luminance is under the middle; any other value (`color-mix`, a name) is not judged dark. */
function isDarkBackground(value: string | undefined): boolean {
  const color = value?.trim();
  if (!color || !HEX_COLOR.test(color)) return false;
  return relativeLuminance(parseHex(color)) < DARK_BACKGROUND_LUMINANCE;
}

/**
 * The palette the two root pages fall back to: `globals.css`'s `--background`
 * and `--foreground`. `base-palette.test.ts` keeps `BASE_PALETTE` in step with
 * that file and `theme.test.ts` holds these two to `BASE_PALETTE`, so a rebrand
 * of the base palette cannot leave the root pages behind.
 */
export const ROOT_BACKGROUND = "#0c0b09";
export const ROOT_FOREGROUND = "#f3ede3";

/**
 * The background and foreground of the root pages (engine-doctor-parity spec
 * §3.10): `src/app/global-not-found.tsx`, which Cloudflare serves as `out/404.html` for
 * every miss, and the `/` redirect `src/app/(root-redirect)/layout.tsx`.
 *
 * Both render their own `<html>`/`<body>` outside every layout, so `globals.css`
 * and the `<style href="theme-tokens">` element never reach them — they paint
 * with inline styles, and read what to paint with here, at build time. The
 * theme's *light* `--background` / `--foreground` override wins, each on its
 * own; a token the theme does not set (or sets to something `isValidToken`
 * would drop from the stylesheet) falls back to the palette `globals.css`
 * ships. Only the light value is read: an inline style cannot follow
 * `prefers-color-scheme`, and these screens are seen for a moment.
 *
 * `global-error.tsx` is not one of them and keeps its own literals: it is a
 * client component, so reading the theme there would ship the whole content
 * document to the browser, and the last-resort error screen must not depend on
 * the data whose failure can put a visitor on it.
 */
export function resolveRootColors(tokens: Record<string, TokenPair>): {
  background: string;
  foreground: string;
} {
  const light = (name: string, fallback: string): string => {
    const value = tokens[name]?.light;
    return typeof value === "string" && isValidToken(name, value) ? value.trim() : fallback;
  };
  return {
    background: light("--background", ROOT_BACKGROUND),
    foreground: light("--foreground", ROOT_FOREGROUND),
  };
}

/** The part of `theme` that describes type — what `typographyStyleSheet` reads. */
export type ThemeTypography = Pick<Content["theme"], "fonts" | "textStyles" | "baseFontSize">;
type TextStyle = Content["theme"]["textStyles"][string];

/** A number as CSS text — no exponent, no trailing zeros — or `null` when it is not a number CSS can hold. */
function cssNumber(value: number): string | null {
  return Number.isFinite(value) ? String(Number(value.toFixed(4))) : null;
}

/** A positive, finite number — the only kind a size or a line height can usefully be. The style editor writes 0
 * when a size box is emptied, and `font-size:0rem` would blank the text. */
function isPositive(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value > 0;
}

/** A CSS `font-weight` value is 1–1000 (the editor writes 0 for an emptied box; a variable that held it would
 * make the mobile menu's `var(--heading-weight, 500)` invalid rather than 500). */
function isWeight(value: number): boolean {
  return Number.isFinite(value) && value >= 1 && value <= 1000;
}

/** A record's own entry, so a key such as "constructor" never reads off the prototype. */
function own<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/** The CSS variable that carries a text style's typeface: `heading` and `body` are the two roles the
 * generated fonts module loads (`fonts-codegen.ts`); any other `fontRef` names nothing that is loaded. */
function fontVariable(fontRef: string): string | null {
  return Object.hasOwn(FONT_ROLE_VARIABLES, fontRef) ? FONT_ROLE_VARIABLES[fontRef as FontRole] : null;
}

/** The generic family keywords CSS defines — written bare, never quoted. */
const GENERIC_FAMILIES = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "emoji",
  "math",
  "fangsong",
]);

/**
 * A `system` font's stack — `family`, quoted unless it is a generic keyword, then the `fallback` stack as
 * written — or `null` when there is nothing usable to define. Both come from a content file and end up
 * inside a `<style>` element, so each is held to the rule tokens are: a family carrying a quote, a
 * backslash, `<`, `>`, `{`, `}` or `;` is dropped (a pair of quotes around the whole name is taken off
 * first), and so is a fallback `isValidToken` would refuse.
 */
function systemFontStack(family: string, fallback: string): string | null {
  // A control character (a pasted newline) becomes a space, and runs of spaces one space.
  const flat = [...family]
    .map((ch) => (ch.charCodeAt(0) < 32 ? " " : ch))
    .join("")
    .split(" ")
    .filter(Boolean)
    .join(" ");
  const wrapped = flat.length >= 2 && (flat.startsWith('"') || flat.startsWith("'")) && flat.endsWith(flat[0]);
  const name = wrapped ? flat.slice(1, -1).trim() : flat;
  const stack: string[] = [];
  if (name !== "" && !name.includes('"') && !name.includes("'") && isValidToken("--font", name)) {
    stack.push(GENERIC_FAMILIES.has(name.toLowerCase()) ? name.toLowerCase() : `"${name}"`);
  }
  if (isValidToken("--font", fallback)) stack.push(fallback.trim());
  return stack.length > 0 ? stack.join(", ") : null;
}

/** The declarations of one text style, in a fixed order. `sizeRem` contributes its desktop size here; the
 * tablet and mobile ones are media rules (`sizeRules`). A number CSS would reject or that would blank the text
 * — see `isPositive` and `isWeight` — is left out, and the rest of the style still applies. */
function styleDeclarations(style: TextStyle): string[] {
  const out: string[] = [];
  if (isWeight(style.weight)) out.push(`font-weight:${cssNumber(style.weight)}`);
  if (style.sizeRem && isPositive(style.sizeRem.desktop)) out.push(`font-size:${cssNumber(style.sizeRem.desktop)}rem`);
  if (isPositive(style.lineHeight)) out.push(`line-height:${cssNumber(style.lineHeight)}`);
  // `letterSpacing` is in em and defaults to 0 — which cannot be told from "not set" once parsed, so 0 leaves
  // the element's own tracking alone (the kicker's, for one) instead of forcing it to none.
  const spacing = style.letterSpacing === 0 ? null : cssNumber(style.letterSpacing);
  if (spacing !== null) out.push(`letter-spacing:${spacing}em`);
  if (style.colorToken !== undefined && TOKEN_NAME.test(style.colorToken)) out.push(`color:var(${style.colorToken})`);
  const family = fontVariable(style.fontRef);
  if (family !== null) out.push(`font-family:var(${family})`);
  return out;
}

/** A style's tablet and mobile sizes as media rules on `selector`, only where they change the size in force:
 * tablet when it differs from desktop, mobile when it differs from what is in force at tablet width (both
 * rules apply below the mobile cut-off and the later one wins, so a mobile size equal to the desktop one still
 * needs its rule after a tablet one). A size that is not positive is "not set" at that width — the style
 * editor writes 0 when a size box is emptied. `sizeRem` is all-or-nothing, so there is nothing without it. */
function sizeRules(style: TextStyle, selector: string): string {
  const { sizeRem } = style;
  if (!sizeRem) return "";
  // Compared as the CSS text they become, so 1.5 and 1.50000001 are one size.
  const size = (value: number) => (isPositive(value) ? cssNumber(value) : null);
  let css = "";
  let inForce = size(sizeRem.desktop);
  const tablet = size(sizeRem.tablet);
  if (tablet !== null && tablet !== inForce) {
    css += `@media (max-width:${TABLET_MAX_WIDTH}px){${selector}{font-size:${tablet}rem}}`;
    inForce = tablet;
  }
  const mobile = size(sizeRem.mobile);
  if (mobile !== null && mobile !== inForce) {
    css += `@media (max-width:${MOBILE_MAX_WIDTH}px){${selector}{font-size:${mobile}rem}}`;
  }
  return css;
}

/** Text style key → the element it styles. Only these four keys, `kicker`, `menu`, `buttons` and `cardText` are read; any other validates and does nothing. */
const ELEMENT_STYLES = [
  ["body", ":root body"],
  ["heading1", ":root h1"],
  ["heading2", ":root h2"],
  ["heading3", ":root h3"],
] as const;

/** The kicker's rule sits above every layer: `:root .kicker` (0,1,1). */
const KICKER_SELECTOR = ":root .kicker";

/** Text style key → the selector of the unlayered rule it writes, like the kicker's: `menu` for the menu links
 * (`case-menu`), `buttons` for every button (`site-button`), `cardText` for the text of the service cards
 * (`card-text`) — the last two are marker classes no stylesheet styles. */
const UNLAYERED_STYLES = [
  ["kicker", KICKER_SELECTOR],
  ["menu", ":root .case-menu"],
  ["buttons", ":root .site-button"],
  ["cardText", ":root .card-text"],
] as const;

/** Heading style key → its large gold titles (`case-titles`, a kicker promoted to the title): their `text-gold`
 * utility beats the layered element rule, so the style's colour reaches them through an unlayered rule of its own. */
const TITLE_COLOR_STYLES = [
  ["heading1", ":root h1.case-titles"],
  ["heading2", ":root h2.case-titles"],
  ["heading3", ":root h3.case-titles"],
] as const;

/**
 * The site's typography as a stylesheet (engine-doctor-parity spec §3.2), or `""` when the theme sets none —
 * no base font size, no text style the engine reads and no `system` font — so a site that sets nothing
 * emits nothing. `readers.getThemeStyleSheet()` concatenates it onto `themeStyleSheet`'s tokens
 * CSS, so it lands in the same `<style href="theme-tokens">` element.
 *
 * - **Base size.** `baseFontSize` (a percentage) is `html{font-size:<n>%}`, which scales every `rem`.
 * - **Element rules** — `body`, `h1`, `h2`, `h3` from the text styles `body` and `heading1`–`heading3` — sit
 *   in `@layer base`, so every utility class on a component still wins (the small uppercase `h3` labels in
 *   the footer keep their look). Inside that layer the selector is `:root h1`, not `h1`: preflight's own
 *   `h1,h2,h3{font-weight:inherit}` has the same layer and the same specificity as a bare `h1`, so a bare
 *   rule would win only if this element happened to land after Tailwind's sheet. The prefix wins wherever
 *   React puts it — the same reasoning as `themeStyleSheet`'s doubled `:root`.
 * - **The kicker** is `:root .kicker`, outside every layer: unlayered rules beat the layered `.kicker`
 *   utility whatever the order, and `:root` keeps it above any other unlayered rule. `menu`, `buttons` and
 *   `cardText` are unlayered the same way.
 * - **Title colour.** A heading style's colour also reaches the large gold titles of its level
 *   (`:root h2.case-titles`, unlayered), which the layered element rule cannot recolour; the small gold labels
 *   (`case-labels`) keep their colour.
 * - **A style states only what it names.** Weight always; size (with its tablet and mobile media rules, at
 *   the cut-offs of `layout-breakpoints.ts`), line height, letter spacing (em; 0 leaves the element's own),
 *   colour (`var(<colorToken>)`) and typeface (`heading` → `--font-display`, `body` → `--font-inter`) when
 *   present.
 * - **`--heading-weight`** is `heading1`'s weight as a custom property. The mobile menu's title reads it
 *   (`sheet.tsx` bakes `font-medium` into that element, out of any heading rule's reach) with a 500
 *   fallback, so a site with no `heading1` keeps what it had.
 * - **`system` fonts.** The generated fonts module loads nothing for a `system` role and so defines no
 *   variable — and `font-family: var(--font-inter)` with none is invalid, so the page would fall to the
 *   browser's default serif. A `system` role therefore defines its variable here, from `family` and
 *   `fallback`.
 */
export function typographyStyleSheet(theme: ThemeTypography): string {
  const root: string[] = [];
  for (const role of FONT_ROLES) {
    const font = own(theme.fonts, role);
    if (font?.source !== "system") continue;
    const stack = systemFontStack(font.family, font.fallback);
    if (stack !== null) root.push(`${FONT_ROLE_VARIABLES[role]}:${stack}`);
  }
  const heading1 = own(theme.textStyles, "heading1");
  if (heading1 && isWeight(heading1.weight)) root.push(`--heading-weight:${cssNumber(heading1.weight)}`);

  const base: string[] = [];
  if (theme.baseFontSize !== null && isPositive(theme.baseFontSize)) base.push(`html{font-size:${cssNumber(theme.baseFontSize)}%}`);
  for (const [key, selector] of ELEMENT_STYLES) {
    const style = own(theme.textStyles, key);
    if (!style) continue;
    const declarations = styleDeclarations(style);
    if (declarations.length > 0) base.push(`${selector}{${declarations.join(";")}}`);
    base.push(sizeRules(style, selector));
  }

  let css = root.length > 0 ? `:root{${root.join(";")}}` : "";
  const layered = base.join("");
  if (layered !== "") css += `@layer base{${layered}}`;
  for (const [key, selector] of UNLAYERED_STYLES) {
    const style = own(theme.textStyles, key);
    if (!style) continue;
    const declarations = styleDeclarations(style);
    if (declarations.length > 0) css += `${selector}{${declarations.join(";")}}`;
    css += sizeRules(style, selector);
  }
  for (const [key, selector] of TITLE_COLOR_STYLES) {
    const token = own(theme.textStyles, key)?.colorToken;
    if (token !== undefined && TOKEN_NAME.test(token)) css += `${selector}{color:var(${token})}`;
  }
  return css;
}

/** The groups of capital-letter text the «Κεφαλαία» switch turns on or off, each drawn by a `case-<group>` class. */
export const LETTER_CASE_GROUPS = ["titles", "menu", "buttons", "labels"] as const;
export type LetterCaseGroup = (typeof LETTER_CASE_GROUPS)[number];

/** The value that turns a group's capitals off; absent or `"upper"` keeps them. */
const NORMAL_CASE = "normal";

/** The part of `theme` the switch reads. */
type ThemeLetterCase = Content["theme"]["letterCase"];

/** What `letterCaseStyleSheet` reads: the switch, and the text styles (the «Υπέρτιτλος» letter spacing). */
interface LetterCaseTheme {
  letterCase?: ThemeLetterCase;
  textStyles?: Content["theme"]["textStyles"];
}

/** Whether the theme turns `group`'s capitals off. */
export function isNormalCase(letterCase: ThemeLetterCase, group: LetterCaseGroup): boolean {
  return letterCase?.[group] === NORMAL_CASE;
}

/** The elements of one group. The labels group also holds every `.kicker`, which carries its capitals through
 * `@apply case-labels` (globals.css) rather than the class itself. */
function letterCaseSelector(group: LetterCaseGroup): string {
  const own = `:root .case-${group}`;
  return group === "labels" ? `${own},${KICKER_SELECTOR}` : own;
}

/** The declarations that turn a group's capitals off: the letter spacing goes back to normal with them. */
const NORMAL_CASE_RULE = "{text-transform:none;letter-spacing:normal}";

/** Whether the theme's «Υπέρτιτλος» text style sets a letter spacing of its own (0 is «not set», as in `typographyStyleSheet`). */
function kickerHasOwnSpacing(textStyles: LetterCaseTheme["textStyles"]): boolean {
  const spacing = textStyles?.kicker?.letterSpacing;
  return typeof spacing === "number" && spacing !== 0;
}

/** One normal group's rule. A kicker with its own letter spacing keeps it: only its capitals go. */
function normalCaseRule(group: LetterCaseGroup, keepKickerSpacing: boolean): string {
  if (group !== "labels" || !keepKickerSpacing) return `${letterCaseSelector(group)}${NORMAL_CASE_RULE}`;
  return `:root .case-labels${NORMAL_CASE_RULE}${KICKER_SELECTOR}{text-transform:none}`;
}

/**
 * The «Κεφαλαία» switch as CSS, or `""` when every group keeps its capitals, so a site that sets nothing emits
 * nothing. `readers.getThemeStyleSheet()` appends it after `typographyStyleSheet`, in the same `<style>`.
 *
 * Each group set to `"normal"` is one unlayered rule: it beats the layered `case-*` utilities and every
 * `tracking-*` class whatever the order, and it comes after the kicker's own rule so it wins that tie too.
 * The letter spacing goes back to normal because the wide tracking is made for capitals and looks broken on
 * ordinary letters — except a letter spacing the Owner set on «Υπέρτιτλος» himself, which the kicker keeps.
 */
export function letterCaseStyleSheet(theme: LetterCaseTheme): string {
  const keepKickerSpacing = kickerHasOwnSpacing(theme.textStyles);
  let css = "";
  for (const group of LETTER_CASE_GROUPS) {
    if (!isNormalCase(theme.letterCase, group)) continue;
    css += normalCaseRule(group, keepKickerSpacing);
  }
  return css;
}

/**
 * The roundness (`theme.shape`, `theme-shape.ts`), the motion (`theme.motion`, `motion.ts`) as CSS variables and the look
 * of the sections (`theme.sections`, `section-look.ts`: the bands and the focus, as rules), or `""` when the theme sets
 * none — the one seam they reach the page through. `readers.getThemeStyleSheet()` appends it after `letterCaseStyleSheet`,
 * in the same `<style>`; the rules that read the variables are in `globals.css`.
 */
export function lookStyleSheet(theme: ShapeTheme & MotionTheme & SectionLookTheme & { tokens?: Record<string, TokenPair> }): string {
  // The small texts of a tint band take a darker brand colour where the tint's strength would leave them under 4.5:1 (computed
  // from the palette the page really has: `theme.tokens` over the base palette).
  const band = resolveSectionBackground(theme);
  const tintText = band?.colors.includes(TINT_COLOR) ? tintTextColors(theme.tokens ?? {}, resolveTintAmount(band)) : undefined;
  return shapeStyleSheet(theme) + motionStyleSheet(theme) + sectionLookStyleSheet(theme, tintText);
}
