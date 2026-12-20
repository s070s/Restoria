import type { LayoutOverride } from "./schema";

/**
 * The one place the screen-width edges live (plan 42 phase 5, item 8). Tailwind's default `sm` / `md` / `lg`
 * edges, in `rem` (what a CSS `@media (width < …rem)` string needs) and in pixels (what `window.innerWidth`
 * and `sizes` strings compare against). Tailwind class names such as `md:px-6` stay literal in the components,
 * because Tailwind only finds classes it can read as plain text; the key here is that prefix. `globals.css`
 * cannot import this file, so its `width < 40rem` queries must stay equal to `TAILWIND_BREAKPOINTS.sm.rem`.
 */
export const TAILWIND_BREAKPOINTS = {
  sm: { rem: 40, pixels: 640 },
  md: { rem: 48, pixels: 768 },
  lg: { rem: 64, pixels: 1024 },
} as const;

/** The editor only edits text in place on the preview from Tailwind's `md` width up (below it the page is one pane). */
export const INLINE_EDIT_MIN_WIDTH = TAILWIND_BREAKPOINTS.md.pixels;

/**
 * Shared by the real production renderer (`src/components/sections/
 * freeform.tsx`, plan 15 task 9) and the `/admin` editor's preview
 * simulation (`src/app/admin/preview/PreviewApp.tsx`) so both agree on what
 * "desktop"/"tablet"/"mobile" mean in real pixels — this repo defines no
 * breakpoints anywhere else (`src/app/globals.css` has none), so these are
 * this feature's own convention, chosen to match Tailwind v4's default
 * `sm`/`lg` cutoffs rather than inventing new numbers.
 */
// Freeform keeps its OWN edges on purpose (owner decision D14 a): `max-width` that includes 640 / 1024 px, where
// Tailwind's `sm` / `lg` start AT 640 / 1024 px. Do not derive these from `TAILWIND_BREAKPOINTS` until freeform is
// migrated, or its generated CSS text (and the goldens) would change.
export const MOBILE_MAX_WIDTH = 640;
export const TABLET_MAX_WIDTH = 1024;

/** The three screen sizes a freeform element has its own position for (`ElementLayout.desktop|tablet|mobile`). */
export type LayoutBreakpoint = "desktop" | "tablet" | "mobile";
export const LAYOUT_BREAKPOINTS: readonly LayoutBreakpoint[] = ["desktop", "tablet", "mobile"];

/** The breakpoint whose `@media` rule (`freeformElementCss`) applies at a viewport `width` in CSS pixels. */
export function breakpointForWidth(width: number): LayoutBreakpoint {
  if (width <= MOBILE_MAX_WIDTH) return "mobile";
  if (width <= TABLET_MAX_WIDTH) return "tablet";
  return "desktop";
}

/** The freeform grid's columns, and the rows an element may start on or span: enough for any real layout, and few
 * enough that a mistyped 999 cannot make a section thousands of pixels tall (audit 38 FREE-5). */
export const GRID_COLUMNS = 12;
export const GRID_ROWS = 24;

/** The whole numbers each position field takes — the editor's inputs and `safeLayoutOverride` share them. */
export const LAYOUT_LIMITS = {
  x: { min: 0, max: GRID_COLUMNS - 1 },
  y: { min: 0, max: GRID_ROWS - 1 },
  w: { min: 1, max: GRID_COLUMNS },
  h: { min: 1, max: GRID_ROWS },
  order: { min: -99, max: 99 },
} as const;

export type LayoutField = keyof typeof LAYOUT_LIMITS;

/** `value` as a whole number inside `field`'s limits (`LAYOUT_LIMITS`); `null` stays «not set», and so does a
 * value that is no finite number. */
export function clampLayoutValue(field: LayoutField, value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const { min, max } = LAYOUT_LIMITS[field];
  const rounded = Math.round(value);
  // `Math.round(-0.4)` is -0: equal to 0 but not the value to put in a document.
  return Math.min(max, Math.max(min, rounded)) || 0;
}

/**
 * An override that always fits the grid: every number whole and inside `LAYOUT_LIMITS`, and a span cut so the
 * element ends on the grid's last column / row at most (x 10 with w 6 becomes w 2). Stored data is never
 * rewritten; this is applied when the CSS is made, so an out-of-range value typed before the limits existed
 * draws a sane layout instead of a page that scrolls sideways (audit 38 FREE-5).
 */
export function safeLayoutOverride(override: LayoutOverride): LayoutOverride {
  const x = clampLayoutValue("x", override.x);
  const y = clampLayoutValue("y", override.y);
  const w = clampLayoutValue("w", override.w);
  const h = clampLayoutValue("h", override.h);
  return {
    x,
    y,
    w: w !== null && x !== null ? Math.min(w, GRID_COLUMNS - x) : w,
    h: h !== null && y !== null ? Math.min(h, GRID_ROWS - y) : h,
    order: clampLayoutValue("order", override.order),
    hidden: override.hidden,
  };
}

/**
 * One breakpoint's `LayoutOverride` (schema.ts) as plain CSS declarations —
 * `x`/`y` are 0-indexed grid-column/row starts, `w`/`h` their span, `order`
 * the CSS `order` property, `hidden` a `display: none` at that breakpoint
 * only. Every field is independently optional (a `LayoutOverride` can set
 * just `order` with no position change, etc.) — never assume they arrive
 * together. Returns `{}` for `null` (no override at this breakpoint).
 */
export function layoutOverrideDeclarations(raw: LayoutOverride | null): Record<string, string> {
  if (!raw) return {};
  const override = safeLayoutOverride(raw);
  const decl: Record<string, string> = {};
  if (override.x !== null && override.w !== null) decl["grid-column"] = `${override.x + 1} / span ${override.w}`;
  else if (override.x !== null) decl["grid-column-start"] = String(override.x + 1);
  else if (override.w !== null) decl["grid-column"] = `span ${override.w}`;

  if (override.y !== null && override.h !== null) decl["grid-row"] = `${override.y + 1} / span ${override.h}`;
  else if (override.y !== null) decl["grid-row-start"] = String(override.y + 1);
  else if (override.h !== null) decl["grid-row"] = `span ${override.h}`;

  if (override.order !== null) decl.order = String(override.order);
  if (override.hidden) decl.display = "none";
  return decl;
}

function toCssBody(decl: Record<string, string>): string {
  return Object.entries(decl)
    .map(([property, value]) => `${property}: ${value};`)
    .join(" ");
}

/**
 * A complete `<style>` block's text for one `FreeformElement`: an unscoped
 * base rule (the "default responsive grid" every element starts from —
 * SPEC.md §3.1 — a plain full-width single-column stack) plus one real
 * `@media` rule per breakpoint that actually carries an override. Scoped by
 * `elementId` via a `data-el` attribute selector, never a class name, so
 * multiple freeform sections/instances on one page never collide.
 *
 * Deliberately CSS-only: the caller must always render every element in
 * `elements[]`'s own array order regardless of which rule below ends up
 * active at a given viewport width — `order`/`grid-column`/`grid-row` only
 * ever change *visual* position, never markup order (schema.ts's
 * `ElementLayout` docblock states this rule; this function is the one place
 * that must not violate it, since it's the only thing that can vary layout
 * by breakpoint at all).
 */
export function freeformElementCss(
  elementId: string,
  layout: { desktop: LayoutOverride | null; tablet: LayoutOverride | null; mobile: LayoutOverride | null },
): string {
  const selector = `[data-el="${elementId}"]`;
  const rules = [`${selector} { grid-column: 1 / -1; }`];

  const desktop = layoutOverrideDeclarations(layout.desktop);
  if (Object.keys(desktop).length > 0) {
    rules.push(`@media (min-width: ${TABLET_MAX_WIDTH + 1}px) { ${selector} { ${toCssBody(desktop)} } }`);
  }
  const tablet = layoutOverrideDeclarations(layout.tablet);
  if (Object.keys(tablet).length > 0) {
    rules.push(
      `@media (min-width: ${MOBILE_MAX_WIDTH + 1}px) and (max-width: ${TABLET_MAX_WIDTH}px) { ${selector} { ${toCssBody(tablet)} } }`,
    );
  }
  const mobile = layoutOverrideDeclarations(layout.mobile);
  if (Object.keys(mobile).length > 0) {
    rules.push(`@media (max-width: ${MOBILE_MAX_WIDTH}px) { ${selector} { ${toCssBody(mobile)} } }`);
  }
  return rules.join("\n");
}
