/**
 * A plain-JS mirror of `globals.css`'s `:root` block (plan 15 task 11) — the
 * in-browser `/admin` style editor's live contrast validator needs these
 * declared values without fetching or parsing the actual built stylesheet at
 * runtime (an admin-only micro-app has no business depending on a
 * build-hashed CSS asset's URL). `base-palette.test.ts` keeps this in sync by
 * reading the real file from disk at test time, the same way
 * `contrast.test.ts` already does — update both together, or the test fails.
 *
 * `BASE_CSS_TEXT` re-serializes this object back into `--name: value;` text
 * so `@/lib/contrast`'s `resolvePalette()` — written once, tested against
 * the real file — can merge a draft's `theme.tokens` over it exactly as
 * `:root:root` does in the browser, without a second merge implementation.
 */
export const BASE_PALETTE: Record<string, string> = {
  background: "#0c0b09",
  foreground: "#f3ede3",
  surface: "#161411",
  gold: "#c9a25f",
  "gold-soft": "#d9b87a",
  card: "#161411",
  "card-foreground": "#f3ede3",
  popover: "#1a1713",
  "popover-foreground": "#f3ede3",
  primary: "#c9a25f",
  "primary-foreground": "#0c0b09",
  secondary: "#1e1b17",
  "secondary-foreground": "#f3ede3",
  muted: "#1e1b17",
  "muted-foreground": "#a89f91",
  accent: "#241f19",
  "accent-foreground": "#f3ede3",
  destructive: "#cd7259",
  border: "color-mix(in srgb, #f3ede3 12%, transparent)",
  input: "color-mix(in srgb, #f3ede3 38%, transparent)",
  ring: "color-mix(in srgb, #c9a25f 60%, transparent)",
  "chart-1": "#c9a25f",
  "chart-2": "#a89f91",
  "chart-3": "#6f665a",
  "chart-4": "#4a443c",
  "chart-5": "#2c2823",
  radius: "0.375rem",
  "section-y": "clamp(1.75rem, 1.2rem + 1.5vw, 2.75rem)",
  sidebar: "#161411",
  "sidebar-foreground": "#f3ede3",
  "sidebar-primary": "#c9a25f",
  "sidebar-primary-foreground": "#0c0b09",
  "sidebar-accent": "#241f19",
  "sidebar-accent-foreground": "#f3ede3",
  "sidebar-border": "color-mix(in srgb, #f3ede3 12%, transparent)",
  "sidebar-ring": "color-mix(in srgb, #c9a25f 60%, transparent)",
};

export const BASE_CSS_TEXT = Object.entries(BASE_PALETTE)
  .map(([name, value]) => `--${name}: ${value};`)
  .join("\n");

/** Editable color-token candidates: only the base tokens whose value is a
 * plain hex color — `<input type="color">` cannot represent a `color-mix()`
 * or a length like `--radius`, and neither is what plan 15 task 11 means by
 * "colors." */
export const EDITABLE_COLOR_TOKENS: string[] = Object.entries(BASE_PALETTE)
  .filter(([, value]) => /^#[0-9a-fA-F]{3,8}$/.test(value))
  .map(([name]) => name);
