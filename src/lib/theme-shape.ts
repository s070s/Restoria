/**
 * The roundness of a site (DRK1112): `theme.shape`, as keyword lists, resolvers and one stylesheet.
 *
 * Three independent choices:
 * - `corners` — the corner radius of cards, boxes and fields: `square` 0, `standard` 0.375rem (today's look),
 *   `soft` 0.75rem, `round` 1.25rem. It sets `--radius`, which every `rounded-*` utility derives from
 *   (`globals.css`), so it needs no markup.
 * - `buttons` — `pill` (fully round ends, today's look) or `rounded` (`--shape-button-radius`, read by the buttons
 *   that carry the `m-button` hook class, `parts/recipes.ts`, and by the header's and the menu sheet's pill buttons).
 * - `menuBar` — `bar` (the full-width header, today's look) or `floating` (an inset rounded bar:
 *   `--shape-menu-inset` and `--shape-menu-radius`, read by the header).
 *
 * A missing key, and the keyword that names today's look, give exactly the CSS and the markup of a site that never
 * heard of the setting: `shapeStyleSheet` returns `""` and the editor stores nothing (`withShape`). The values the
 * header draws with (`navbar.tsx`) and the rules for the hook classes are in `shapeStyleSheet`; this file is the one
 * source of the keywords and the variables. It holds no Greek text (the editor's words are in `src/app/admin/shape-editor.tsx`) and imports
 * nothing but a breakpoint and the id of the page wrapper, because `schema.ts` imports its keyword lists.
 */
import { TAILWIND_BREAKPOINTS } from "@/lib/layout-breakpoints";
import { MAIN_CONTENT_ID } from "@/lib/site-chrome";

export const SHAPE_CORNERS = ["square", "standard", "soft", "round"] as const;
export const SHAPE_BUTTONS = ["pill", "rounded"] as const;
export const SHAPE_MENU_BARS = ["bar", "floating"] as const;

export type ShapeCorners = (typeof SHAPE_CORNERS)[number];
export type ShapeButtons = (typeof SHAPE_BUTTONS)[number];
export type ShapeMenuBar = (typeof SHAPE_MENU_BARS)[number];

/** `theme.shape` as the document stores it: every key optional, nothing stored for today's look. */
export interface ThemeShape {
  corners?: ShapeCorners;
  buttons?: ShapeButtons;
  menuBar?: ShapeMenuBar;
}

/** What a theme reads here; the whole `theme` fits. */
export interface ShapeTheme {
  shape?: ThemeShape;
}

/** The three choices, by key. */
export type ShapeKey = keyof ThemeShape;

/** Each choice's keywords, in the order a list shows them. */
export const SHAPE_CHOICES = {
  corners: SHAPE_CORNERS,
  buttons: SHAPE_BUTTONS,
  menuBar: SHAPE_MENU_BARS,
} as const satisfies Record<ShapeKey, readonly string[]>;

/** The keyword that names today's look: what a missing key means, and what the editor never stores. */
export const SHAPE_DEFAULTS = {
  corners: "standard",
  buttons: "pill",
  menuBar: "bar",
} as const satisfies { [K in ShapeKey]: (typeof SHAPE_CHOICES)[K][number] };

/** The CSS variables `shapeStyleSheet` writes (besides `--radius`, which the page already defines). */
export const SHAPE_VARIABLES = {
  buttonRadius: "--shape-button-radius",
  menuInset: "--shape-menu-inset",
  menuRadius: "--shape-menu-radius",
} as const;

/** `--radius` per corner keyword. `0rem`, not `0`: a unitless zero inside `calc(var(--radius) * 0.6)` is not a length. */
export const CORNER_RADIUS: Readonly<Record<ShapeCorners, string>> = {
  square: "0rem",
  standard: "0.375rem",
  soft: "0.75rem",
  round: "1.25rem",
};

/** A card's corner once `corners` is not today's: `--radius-xl` of `globals.css` (`--radius` × 1.4), written out because `@theme inline` does not emit the variable. */
export const CARD_RADIUS = "calc(var(--radius) * 1.4)";
/** The buttons that turn from a pill into `rounded`: the ones with the hook class, and every `Button` drawn as a pill (the header's, the menu sheet's). */
export const ROUNDED_BUTTON_SELECTORS = ":root:root .m-button,:root:root .site-button.rounded-full";

/** The corner of a button that is `rounded` rather than a pill. */
export const BUTTON_RADIUS_ROUNDED = "0.75rem";
/** The marker of the floating header (`navbar.tsx`): the rules below that make room under the taller bar key on it. */
export const FLOATING_HEADER_ATTRIBUTE = "data-shape-floating";
/** What the floating bar takes beyond the room the page reserves for the solid header: the inset above the card plus the card's 2 px border. */
const FLOATING_EXTRA_HEIGHT = "calc(var(--shape-menu-inset) + 2px)";
/** A floating bar's gap to the screen edges (12 px), and its corner on a phone, where it is a card of two rows. */
export const MENU_INSET = "0.75rem";
export const MENU_RADIUS_PHONE = "1.5rem";
/** From the `lg` width up a floating bar is a pill: a radius larger than the bar is tall. */
export const MENU_RADIUS_WIDE = "9999px";

/** A keyword of `list`, or the default when `value` is missing or not one of them (a document that skipped validation). */
function keywordOf<T extends string>(list: readonly T[], value: unknown, fallback: T): T {
  return typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : fallback;
}

export function resolveCorners(shape: ThemeShape | undefined): ShapeCorners {
  return keywordOf(SHAPE_CORNERS, shape?.corners, SHAPE_DEFAULTS.corners);
}

export function resolveButtons(shape: ThemeShape | undefined): ShapeButtons {
  return keywordOf(SHAPE_BUTTONS, shape?.buttons, SHAPE_DEFAULTS.buttons);
}

export function resolveMenuBar(shape: ThemeShape | undefined): ShapeMenuBar {
  return keywordOf(SHAPE_MENU_BARS, shape?.menuBar, SHAPE_DEFAULTS.menuBar);
}

/** Whether the header is the floating bar: what the navbar asks instead of reading the keyword itself. */
export function isFloatingMenuBar(theme: ShapeTheme): boolean {
  return resolveMenuBar(theme.shape) === "floating";
}

/**
 * The room under the floating bar. The bar is `FLOATING_EXTRA_HEIGHT` taller than the solid header the pages and the
 * spacers were sized for, so: the spacer the bar and the top bar leave in the flow (the header's next sibling, `aria-hidden`)
 * grows by it; a page frame (`<main class>`, the section and legal pages; the hero home's `<main>` has no class and stays under
 * the see-through bar) right after the header gets it as a margin, and after the bar's spacer from `lg`, where that spacer is hidden.
 */
export function floatingRoomRules(): string {
  const header = `header[${FLOATING_HEADER_ATTRIBUTE}]`;
  const frame = `#${MAIN_CONTENT_ID}>main[class]{margin-top:${FLOATING_EXTRA_HEIGHT}}`;
  const wide = `@media (min-width:${TAILWIND_BREAKPOINTS.lg.rem}rem){${header}+[aria-hidden]:not([inert])+${frame}}`;
  return `${header}+[aria-hidden]{box-sizing:content-box;padding-top:${FLOATING_EXTRA_HEIGHT}}${header}+${frame}${wide}`;
}

/**
 * The roundness as CSS, or `""` when every choice is today's look, so a site that sets nothing emits nothing.
 * `readers.getThemeStyleSheet()` appends it (through `lookStyleSheet`, theme.ts), in the same `<style>`.
 *
 * One `:root:root` rule (the doubled selector of `themeStyleSheet`, so it outranks `globals.css` wherever React puts
 * the element) holding only the variables that differ from today's, then the rules that read them:
 * - `corners` other than today's: `--radius` (cards, images and fields all draw `rounded-lg` or a multiple of it) and
 *   the `m-card` boxes, which sit one step above the fields (`CARD_RADIUS`), so a card stays rounder than what is in it;
 * - `buttons: rounded`: every pill button (`m-button`, and any `site-button` that is `rounded-full`, the header's
 *   button included) takes `--shape-button-radius`;
 * - `menuBar: floating`: from `lg` up its phone corner turns into a pill (the header reads the variables, `navbar.tsx`).
 */
export function shapeStyleSheet(theme: ShapeTheme): string {
  const declarations: string[] = [];
  const rules: string[] = [];
  const corners = resolveCorners(theme.shape);
  if (corners !== SHAPE_DEFAULTS.corners) {
    declarations.push(`--radius:${CORNER_RADIUS[corners]}`);
    rules.push(`:root:root .m-card{border-radius:${CARD_RADIUS}}`);
  }
  if (resolveButtons(theme.shape) !== SHAPE_DEFAULTS.buttons) {
    declarations.push(`${SHAPE_VARIABLES.buttonRadius}:${BUTTON_RADIUS_ROUNDED}`);
    rules.push(`${ROUNDED_BUTTON_SELECTORS}{border-radius:var(${SHAPE_VARIABLES.buttonRadius})}`);
  }
  const floating = isFloatingMenuBar(theme);
  if (floating) declarations.push(`${SHAPE_VARIABLES.menuInset}:${MENU_INSET}`, `${SHAPE_VARIABLES.menuRadius}:${MENU_RADIUS_PHONE}`);
  if (declarations.length === 0) return "";
  let css = `:root:root{${declarations.join(";")}}${rules.join("")}`;
  if (floating) css += floatingRoomRules();
  if (floating) css += `@media (min-width:${TAILWIND_BREAKPOINTS.lg.rem}rem){:root:root{${SHAPE_VARIABLES.menuRadius}:${MENU_RADIUS_WIDE}}}`;
  return css;
}

/**
 * `theme` with one choice set. The keyword that names today's look removes the key, and the last key removed removes
 * `shape` itself, so a site left as it was stores nothing (the same rule as `withLetterCase`). Pure: a copy comes back.
 */
export function withShape<T extends ShapeTheme, K extends ShapeKey>(theme: T, key: K, value: (typeof SHAPE_CHOICES)[K][number]): T {
  const shape: ThemeShape = { ...theme.shape };
  if (value === SHAPE_DEFAULTS[key]) delete shape[key];
  else (shape as Record<ShapeKey, string>)[key] = value;
  const next: T = { ...theme, shape };
  if (Object.keys(shape).length === 0) delete next.shape;
  return next;
}
