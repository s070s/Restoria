import { plainButton } from "@/components/ui/button-classes";

/**
 * The classes of the header's two buttons, the ones `cn(buttonVariants(...))` gave them, and of its row. `navbar.tsx` is on
 * every page, and `cn` (`tailwind-merge`, ~28 KB), `buttonVariants` and the `Slot` of `Button` would have shipped with it
 * (plan 42 audit item 7). `class-names.test.ts` compares every result with the real `Button` and `cn`.
 */

/** The header's row. `flex`, `gap-4` and `px-4` give way to the centred header's grid, gap and padding (`cn` dropped them). */
export const HEADER_ROW_CLASS = "mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:h-20 md:px-6";
/**
 * The centred header's row. Three tracks — 1fr auto 1fr — keep the mark on the true centre whatever the sides hold
 * (`minmax(0,…)` stops a wide right slot from pushing it off-centre); from lg the row is the flex row it always was.
 */
export const HEADER_ROW_CENTERED_CLASS =
  "mx-auto h-16 max-w-6xl items-center justify-between md:h-20 md:px-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 px-2 lg:flex lg:gap-4";

/**
 * The name never breaks over two lines (RS-HEADER-POLISH; live dr-deigmatias, 1280 px: «Ανδρέας / Δειγματιάς»). It
 * used to shrink to its longest word, so a row that was too full never overflowed and never collapsed: the name took the
 * squeeze. Now the brand link never shrinks (`BRAND_NEVER_SHRINKS`) and the name never wraps, so the row's overflow
 * measurement (`rowOverflow`, navbar.tsx) sees what the name needs, and the header first leaves the name out (the logo
 * stays), then collapses the menu to the hamburger (`header-fit.ts`). Literals, for Tailwind's scanner. The classic
 * header's name is drawn at every width; the centred header draws it from `xl`, where `xl:not-sr-only` also resets
 * `sr-only`'s own `white-space: nowrap`.
 */
export const BRAND_NEVER_SHRINKS = "shrink-0";
/** The brand link is a 44 px target; the row (`h-16`) centres it, so nothing moves (AUD-10-a-004). */
export const BRAND_LINK_TARGET = "min-h-11 min-w-11";
export const BRAND_NAME_NOWRAP_CLASSIC = "whitespace-nowrap";
export const BRAND_NAME_NOWRAP_CENTERED = "xl:whitespace-nowrap";
/**
 * A classic name beside no logo (nothing to fall back to) is drawn at a size that follows the phone's width below 390 px
 * (1.1rem at 320 px, the usual 1.5rem from about 390 px), so it still fits on one line; the same size as before from there up.
 */
export const BRAND_NAME_FLUID_SIZE = "text-[clamp(1.1rem,9.14vw_-_0.73rem,1.5rem)]";

/**
 * The header's call-to-action link: `<Button asChild className="hidden rounded-full px-5 tracking-widest case-buttons sm:inline-flex">`.
 * `hidden` replaces the base's `inline-flex`, `rounded-full` its `rounded-lg`, `px-5` the size's `px-2.5`, `whitespace-nowrap` the base's
 * `whitespace-normal` (a button label wraps, the header row's text never does).
 */
export const HEADER_CTA_BUTTON = plainButton(
  "default",
  "default",
  ["inline-flex", "rounded-lg", "px-2.5", "whitespace-normal"],
  "hidden rounded-full px-5 tracking-widest case-buttons whitespace-nowrap sm:inline-flex",
);

/**
 * The hamburger: `<Button variant="ghost" size="icon" className={cn(visibility, "size-11", !centered && "-mx-1.5")}>`. `visibility` is the
 * navbar's `lg:hidden`, `hidden` or `hidden lg:inline-flex` (or nothing); a `hidden` button is no longer `inline-flex`, and
 * the 44 px button replaces the 32 px one. The classic header's takes 32 px of the row as before (`-mx-1.5` hands back the
 * 6 px each side of the larger target, RS-HEADER-POLISH); the centred header's always was 44 px. `max-w-full` is dropped: in a
 * cluster with nothing else (no phone, no CTA) it capped the button at the cluster's 34 px (AUD-10-d-002).
 */
export function menuButton(visibility: string | false, centered: boolean) {
  const hidden = visibility !== false && visibility.split(" ").includes("hidden");
  const replaced = [...(hidden ? ["inline-flex"] : []), "size-8", "max-w-full"];
  return plainButton("ghost", "icon", replaced, [visibility, "size-11", !centered && "-mx-1.5"].filter(Boolean).join(" "));
}

/**
 * The floating menu bar (`theme.shape.menuBar: "floating"`, DRK1112, `theme-shape.ts`). The header itself keeps only its
 * place (fixed, full width, no background: the announcement bar stays a full-width strip above the bar); the CARD inside
 * it is the bar. It is inset by `--shape-menu-inset` (12 px) from the screen edges and from the top, and is drawn solid
 * over the hero as well as after a scroll (a soft background, a border and a shadow), so the menu stays readable on any
 * photo. Its corner is `--shape-menu-radius`: a rounded card of 1.5rem on a phone (two rows), a pill from `lg` up. The
 * card clips nothing (the desktop menu's drop-downs hang below it). On a phone it takes a little padding of its own, so
 * the rows stay clear of the curved corners.
 */
/** `pointer-events-none`: the header spans the screen, and its transparent gutters beside the card must not block taps on the page; what is drawn in it takes them back (`FLOATING_CARD_CLASS`, `FLOATING_ANNOUNCEMENT_CLASS`, `FLOATING_SKIP_LINK_CLASS`). */
export const FLOATING_HEADER_CLASS = "pointer-events-none fixed inset-x-0 top-0 z-40 overflow-x-clip";
export const FLOATING_ANNOUNCEMENT_CLASS = "pointer-events-auto";
export const FLOATING_SKIP_LINK_CLASS = "pointer-events-auto";
const FLOATING_CARD_CLASS =
  "pointer-events-auto mx-auto mt-[var(--shape-menu-inset)] w-[calc(100%_-_var(--shape-menu-inset)_*_2)] max-w-6xl rounded-[var(--shape-menu-radius)] border border-border bg-background transition-shadow duration-300 max-lg:px-1";
/** The bar's shadow: soft at the top of the page, stronger once the visitor has scrolled (the same 24 px as the solid header). */
const FLOATING_CARD_SHADOW = { top: "shadow-md", scrolled: "shadow-lg" } as const;

export function floatingCardClass(scrolled: boolean): string {
  return `${FLOATING_CARD_CLASS} ${scrolled ? FLOATING_CARD_SHADOW.scrolled : FLOATING_CARD_SHADOW.top}`;
}

/**
 * The phone menu sheet beside a floating bar: the side that faces the page takes the card's phone corner (1.5rem,
 * `MENU_RADIUS_PHONE`; a literal here for Tailwind's scanner, a test keeps the two equal), and the sheet clips what
 * scrolls inside it to that corner. Not the bar's own variable: that one is a pill from `lg` up, and a full-height
 * panel is not.
 */
export const FLOATING_SHEET_CLASS = "overflow-hidden data-[side=left]:rounded-r-[1.5rem] data-[side=right]:rounded-l-[1.5rem]";
