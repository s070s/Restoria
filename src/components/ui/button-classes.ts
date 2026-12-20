/**
 * The classes of `Button` (`button.tsx`), as plain strings: the one source both it and `plainButton` read. The client
 * components every public page loads (the header, the cookie banner, the consent card) draw their buttons through
 * `plainButton`, so neither `tailwind-merge` nor `class-variance-authority` nor the `Slot` has to reach the browser
 * (plan 42 audit item 7). No imports, on purpose.
 */
export const BUTTON_BASE =
  "site-button group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-normal [overflow-wrap:anywhere] text-center max-w-full transition-all select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

const VARIANT_DEFAULT =
  "bg-primary text-primary-foreground hover:bg-primary/80"

const VARIANT_OUTLINE =
  "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50"

const VARIANT_SECONDARY =
  "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground"

const VARIANT_GHOST =
  "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50"

const VARIANT_DESTRUCTIVE =
  "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40"

const VARIANT_LINK =
  "text-primary underline-offset-4 hover:underline"

const SIZE_DEFAULT =
  "min-h-8 py-1 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2"

const SIZE_XS =
  "min-h-6 py-0.5 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3"

const SIZE_SM =
  "min-h-7 py-0.5 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5"

const SIZE_LG =
  "min-h-9 py-1 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2"

const SIZE_ICON =
  "size-8"

const SIZE_ICON_XS =
  "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3"

const SIZE_ICON_SM =
  "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg"

const SIZE_ICON_LG =
  "size-9"

export const BUTTON_VARIANTS = {
  default: VARIANT_DEFAULT,
  outline: VARIANT_OUTLINE,
  secondary: VARIANT_SECONDARY,
  ghost: VARIANT_GHOST,
  destructive: VARIANT_DESTRUCTIVE,
  link: VARIANT_LINK,
} as const

export const BUTTON_SIZES = {
  default: SIZE_DEFAULT,
  xs: SIZE_XS,
  sm: SIZE_SM,
  lg: SIZE_LG,
  icon: SIZE_ICON,
  "icon-xs": SIZE_ICON_XS,
  "icon-sm": SIZE_ICON_SM,
  "icon-lg": SIZE_ICON_LG,
} as const

/**
 * The variants and sizes `plainButton` draws: a map of its own over the same strings, so a bundle that draws only these
 * does not carry the others (the whole of `BUTTON_VARIANTS` and `BUTTON_SIZES` is only read by `button.tsx`).
 */
const PLAIN_VARIANTS = { default: VARIANT_DEFAULT, outline: VARIANT_OUTLINE, ghost: VARIANT_GHOST } as const
const PLAIN_SIZES = { default: SIZE_DEFAULT, sm: SIZE_SM, icon: SIZE_ICON } as const
type ButtonVariant = keyof typeof PLAIN_VARIANTS
type ButtonSize = keyof typeof PLAIN_SIZES

/**
 * What `<Button variant size className={extra}>` puts on its element, without `cn`: the attributes `Button` sets
 * (spread them first, as `Button` does) and the class list in the same order. `tailwind-merge` drops, of two classes
 * that set the same thing, the earlier one: `replaced` names those of the base, the variant and the size that `extra`
 * sets again (the `inline-flex` a `hidden` replaces, the `rounded-lg` a `rounded-full` replaces). `class-names.test.ts`
 * compares every use with the real `Button`, so a missing or an extra name is a failing test, not a changed button.
 */
export function plainButton(variant: ButtonVariant, size: ButtonSize, replaced: readonly string[], extra: string) {
  const className = [BUTTON_BASE, PLAIN_VARIANTS[variant], PLAIN_SIZES[size]]
    .join(" ")
    .split(" ")
    .filter((name) => !replaced.includes(name))
    .concat(extra.split(" "))
    .filter(Boolean)
    .join(" ")
  return { "data-slot": "button", "data-variant": variant, "data-size": size, className }
}

/**
 * The two big round buttons of the error page: `<Button variant className="h-11 rounded-full px-8 tracking-widest case-buttons">`.
 * The page's own height, corners and padding replace the base's and the size's; the outline's border colour replaces the base's.
 */
export function errorPageButton(variant: ButtonVariant) {
  const replaced = ["rounded-lg", "px-2.5", ...(variant === "outline" ? ["border-transparent"] : [])]
  return plainButton(variant, "default", replaced, "h-11 rounded-full px-8 tracking-widest case-buttons")
}

/**
 * The small round button of the consent card and the cookie banner: `<Button variant size="sm" className="rounded-full
 * tracking-widest case-buttons whitespace-nowrap max-w-none">`. `rounded-full` replaces the base's and the size's own corners, the size's own text and
 * icon size replace the base's, `whitespace-nowrap` and `max-w-none` replace the base's `whitespace-normal` and `max-w-full` (these pills keep one line and their width, as before), and the
 * outline's border colour replaces the base's transparent one.
 */
export function smallPillButton(variant: ButtonVariant) {
  const replaced = [
    "rounded-lg",
    "rounded-[min(var(--radius-md),12px)]",
    "text-sm",
    "[&_svg:not([class*='size-'])]:size-4",
    "whitespace-normal",
    "max-w-full",
    ...(variant === "outline" ? ["border-transparent"] : []),
  ]
  return plainButton(variant, "sm", replaced, "rounded-full tracking-widest case-buttons whitespace-nowrap max-w-none")
}
