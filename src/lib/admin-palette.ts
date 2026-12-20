/**
 * The colours `/admin`'s stylesheet (`ADMIN_STYLES`, `src/app/admin/admin-styles.ts`)
 * is built from — named tokens instead of literals scattered through a CSS
 * string, so the whole editor's contrast can be checked in one place.
 *
 * **Every text colour here must reach WCAG AA on the background it is drawn
 * on** — 4.5:1 for text, 3:1 for the focus ring — and `admin-palette.test.ts`
 * enforces it with the same `contrastRatio` the style editor's own publish
 * gate uses (`src/lib/contrast.ts`). A tweak that lightens a grey therefore
 * fails `npm test` rather than an owner's eyes; `#777` on white (4.48:1) is the
 * value that used to slip under the line and that `muted` replaces.
 *
 * Plain 6-digit hex only: `contrastRatio` parses nothing else, and the test
 * rejects any other shape. Decorative-only colours (the drag handle's grey,
 * hairline borders) are outside the text rule and stay where they are used.
 *
 * Light and dark (task 36-3): `ADMIN_PALETTE` is the light scheme and
 * `ADMIN_PALETTE_DARK` the dark one, held to the same pairs. The stylesheets do
 * not use either directly: they use `ADMIN_COLORS` — one `var(--rs-…)` per
 * token — and `ADMIN_TOKENS_CSS` defines those variables on `:root`, switching
 * to the dark values under `prefers-color-scheme: dark`.
 */
export const ADMIN_PALETTE = {
  /** Body text and the filled neutral controls (active tab chip). */
  ink: "#1b1a17",
  /** Secondary text: field descriptions, hints, commit hashes, drop-zone hints. */
  muted: "#5a574f",
  /** The header subtitle. */
  subtle: "#5f5c54",
  /** Dividers between sections and the empty part of the build ring. */
  hairline: "#e2dfd8",
  /** Decorative edges of cards and sheets (never the only sign of a control: that is `control`). */
  border: "#cfcbc1",
  /** Input, button and switch borders: 3:1 on every background they sit on (WCAG 1.4.11, plan 62 Phase 5). */
  control: "#858175",
  /** Cards, inputs, sheets and bars. */
  surface: "#ffffff",
  /** Recessed panels and hover: the JSON view, the media picker. */
  surfaceAlt: "#efede8",
  /** The app's background and the preview's backdrop. */
  page: "#f7f6f3",
  /** Success text and the build ring's fill. */
  ok: "#16703a",
  /** The pale fill behind success text (the «Online ✓» pill). */
  okBg: "#e3f3e8",
  /** Error text. */
  danger: "#b42318",
  /** The pale panel behind an error list (the contrast banner). */
  dangerBg: "#fdebe9",
  /** Warning text, drawn on `warnBg`. */
  warnInk: "#774a00",
  warnBg: "#fff2da",
  /** The keyboard focus ring (3 px, offset 2 px). */
  focus: "#4338ca",
  /** The one accent: primary buttons, the selected section (outline row and canvas box), the current location. */
  accent: "#4f46e5",
  /** The accent's pale tint behind a selected row or chip. */
  accentBg: "#ecebfd",
  /** Text on `accentBg`, and links. */
  accentInk: "#3730a3",
  /** Text on an accent fill (primary buttons). */
  onAccent: "#ffffff",
} as const;

export type AdminColor = keyof typeof ADMIN_PALETTE;

/** The dark scheme: the same tokens, the same contrast rules (`admin-palette.test.ts`). */
export const ADMIN_PALETTE_DARK: Readonly<Record<AdminColor, string>> = {
  ink: "#efeee9",
  muted: "#b0aea6",
  subtle: "#a9a79f",
  hairline: "#333336",
  border: "#46464a",
  control: "#7a7870",
  surface: "#1b1b1d",
  surfaceAlt: "#262629",
  page: "#121212",
  ok: "#63d48e",
  okBg: "#143022",
  danger: "#ff8f85",
  dangerBg: "#3b1d1b",
  warnInk: "#ffcf70",
  warnBg: "#352812",
  focus: "#c7d0ff",
  accent: "#a5b4fc",
  accentBg: "#272a4d",
  accentInk: "#c7d0ff",
  onAccent: "#14123a",
};

/** `surfaceAlt` → `--rs-surface-alt`: the CSS variable of a token. */
export function adminColorVar(name: AdminColor): string {
  return `--rs-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}

const COLOR_NAMES = Object.keys(ADMIN_PALETTE) as AdminColor[];

/** What the stylesheets write: `var(--rs-ink)` and so on, so one rule serves both schemes. */
export const ADMIN_COLORS = Object.fromEntries(COLOR_NAMES.map((name) => [name, `var(${adminColorVar(name)})`])) as Readonly<
  Record<AdminColor, string>
>;

function colorDeclarations(palette: Readonly<Record<AdminColor, string>>): string {
  return COLOR_NAMES.map((name) => `${adminColorVar(name)}: ${palette[name]};`).join(" ");
}

/** The shadows of the light scheme: cards (`-1`) and floating layers (`-2`: sheets, popovers, the tray). */
const LIGHT_SHADOWS = "--rs-shadow-1: 0 1px 2px rgba(20,18,12,.06), 0 6px 18px rgba(20,18,12,.07); --rs-shadow-2: 0 24px 60px rgba(20,18,12,.25);";
const DARK_SHADOWS = "--rs-shadow-1: 0 1px 2px rgba(0,0,0,.5); --rs-shadow-2: 0 24px 60px rgba(0,0,0,.65);";

/** The dark scheme's declarations: written twice, for the system setting and for the manual switch. */
const DARK_DECLARATIONS = `color-scheme: dark; ${colorDeclarations(ADMIN_PALETTE_DARK)}
    ${DARK_SHADOWS}`;

/**
 * The editor's design tokens on `:root` (task 36-3, plan 62 Phase 5): the colours of both schemes, then spacing,
 * radius, type scale, control heights, font stack and shadows — one source for the editor shell and the
 * control-plane pages, which both render it (same `href`, so a page that has both keeps one copy).
 *
 * The dark scheme applies when the system asks for it, unless the Owner chose light (`<html data-theme="light">`),
 * and always when the Owner chose dark (`data-theme="dark"`, `admin-theme.ts`).
 */
export const ADMIN_TOKENS_CSS = `
:root { color-scheme: light; ${colorDeclarations(ADMIN_PALETTE)}
  --rs-font: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --rs-space-1: 0.25rem; --rs-space-2: 0.5rem; --rs-space-3: 0.75rem; --rs-space-4: 1rem; --rs-space-5: 1.5rem; --rs-space-6: 2rem;
  --rs-radius-sm: 6px; --rs-radius-md: 10px; --rs-radius-lg: 14px; --rs-radius-xl: 18px; --rs-radius-pill: 999px;
  --rs-text-xs: 0.75rem; --rs-text-sm: 0.8125rem; --rs-text-md: 0.875rem; --rs-text-base: 0.9375rem; --rs-text-lg: 1.0625rem; --rs-text-xl: 1.375rem;
  --rs-control-h: 38px; --rs-input-h: 42px;
  ${LIGHT_SHADOWS}
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { ${DARK_DECLARATIONS}
  }
}
:root[data-theme="dark"] { ${DARK_DECLARATIONS}
}
`;

/**
 * The width every ΕΛ/EN pill starts from: the fields' language tabs (`.locale-tab`) and the menu-language switch
 * (`.ui-language-button`), so the two sets line up (live test plan 41: the menu's were narrower).
 */
export const LANGUAGE_PILL_MIN_WIDTH = "3.2rem";
