/**
 * Three soft tints mixed from the site's own colors, taken in turn by the looks that need a gentle background (RS-UI-V07).
 * Each keeps body and muted text at WCAG AA, light and dark (`soft-tints.test.ts`). Pure data.
 */
export interface SoftTint {
  /** The theme color mixed in. */
  token: "gold" | "foreground";
  percent: number;
  /** The theme color it is mixed over. */
  over: "background" | "surface";
  /** Written out whole, so Tailwind's scanner sees it; the test holds it to the three fields above. */
  className: string;
}

export const SOFT_TINTS: readonly SoftTint[] = [
  { token: "gold", percent: 10, over: "background", className: "bg-[color:color-mix(in_srgb,var(--gold)_10%,var(--background))]" },
  { token: "gold", percent: 8, over: "surface", className: "bg-[color:color-mix(in_srgb,var(--gold)_8%,var(--surface))]" },
  { token: "foreground", percent: 5, over: "background", className: "bg-[color:color-mix(in_srgb,var(--foreground)_5%,var(--background))]" },
];

/** The tint class for the item at `index`, in turn; anything but a whole number from 0 up gets the first. */
export function softTintClass(index: number): string {
  const tint = Number.isInteger(index) && index >= 0 ? SOFT_TINTS[index % SOFT_TINTS.length] : SOFT_TINTS[0];
  return tint.className;
}
