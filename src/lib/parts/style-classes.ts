import type {
  Align,
  Background,
  Border,
  BoxWidth,
  ButtonLook,
  Hover,
  ImageAspect,
  ImageFit,
  Justify,
  Radius,
  Shadow,
  SpacerHeight,
  SpaceStep,
  TextColor,
  TextRole,
  TextSize,
} from "./tokens";
import { TAILWIND_BREAKPOINTS } from "@/lib/layout-breakpoints";
import { SPACE_STEPS } from "./tokens";

/*
 * The building parts' class table (plan 42 phase 2, DESIGN-PHASES-2-5 §2.3–§2.4): every token value maps to ONE
 * literal Tailwind class string, written out here in full, so Tailwind finds each one by scanning this file and no
 * class is ever put together from pieces at run time (it would never reach the CSS). Mobile first: the phone's
 * value is the plain class, the tablet's carries `sm:`, the desktop's `lg:`, and a device gets a class only when its
 * value differs from the smaller device's. Tailwind's own edges (40rem, 64rem), D14.
 */

/** One token's classes on each device. Every value has a class on the tablet and the desktop (it may undo the
 * smaller device's); the phone's may be "" for the value that needs none. */
export interface DeviceTable<Value extends string> {
  phone: Record<Value, string>;
  tablet: Record<Value, string>;
  desktop: Record<Value, string>;
}

/** A token's value on each device, after the cascade desktop → tablet → phone. */
export interface DeviceValues<Value> {
  desktop: Value;
  tablet: Value;
  phone: Value;
}

/**
 * The cascade of D2: the stored base is the desktop's; the tablet keeps it unless it overrides it; the phone keeps
 * the tablet's. `fallback` stands for "not set".
 */
export function cascade<Value>(base: Value | undefined, tablet: Value | undefined, phone: Value | undefined, fallback: Value): DeviceValues<Value> {
  const desktopValue = base ?? fallback;
  const tabletValue = tablet ?? desktopValue;
  return { desktop: desktopValue, tablet: tabletValue, phone: phone ?? tabletValue };
}

/** Whether a token changes anything from its fallback on some device. */
export function isSetAnywhere<Value>(values: DeviceValues<Value>, fallback: Value): boolean {
  return values.desktop !== fallback || values.tablet !== fallback || values.phone !== fallback;
}

/** The classes of one token on every device: the phone's, then each larger device's where it differs. */
export function deviceClasses<Value extends string>(table: DeviceTable<Value>, values: DeviceValues<Value>): string {
  const classes = [table.phone[values.phone]];
  if (values.tablet !== values.phone) classes.push(table.tablet[values.tablet]);
  if (values.desktop !== values.tablet) classes.push(table.desktop[values.desktop]);
  return joinClasses(...classes);
}

/** Classes joined with one space, the empty ones left out. */
export function joinClasses(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

/* ---- per device ---- */

/** How a part is laid out: hidden, or the display its kind draws with. */
export type DisplayValue = "hidden" | "block" | "flex" | "grid" | "inline-flex";

export const DISPLAY: DeviceTable<DisplayValue> = {
  phone: { hidden: "hidden", block: "", flex: "flex", grid: "grid", "inline-flex": "inline-flex" },
  tablet: { hidden: "sm:hidden", block: "sm:block", flex: "sm:flex", grid: "sm:grid", "inline-flex": "sm:inline-flex" },
  desktop: { hidden: "lg:hidden", block: "lg:block", flex: "lg:flex", grid: "lg:grid", "inline-flex": "lg:inline-flex" },
};

/** The direction of a «Στήλη» / «Σειρά» box; a row wraps onto the next line when it runs out of room. */
export type DirectionValue = "column" | "row" | "column-reverse" | "row-reverse";

export const DIRECTION: DeviceTable<DirectionValue> = {
  phone: { column: "flex-col", row: "flex-row flex-wrap", "column-reverse": "flex-col-reverse", "row-reverse": "flex-row-reverse flex-wrap" },
  tablet: { column: "sm:flex-col sm:flex-nowrap", row: "sm:flex-row sm:flex-wrap", "column-reverse": "sm:flex-col-reverse sm:flex-nowrap", "row-reverse": "sm:flex-row-reverse sm:flex-wrap" },
  desktop: { column: "lg:flex-col lg:flex-nowrap", row: "lg:flex-row lg:flex-wrap", "column-reverse": "lg:flex-col-reverse lg:flex-nowrap", "row-reverse": "lg:flex-row-reverse lg:flex-wrap" },
};

/** A grid's columns, 1–6 (`tokens.ts` MIN_COLUMNS–MAX_COLUMNS). */
export type ColumnsValue = "1" | "2" | "3" | "4" | "5" | "6";

export const COLUMNS: DeviceTable<ColumnsValue> = {
  phone: { "1": "grid-cols-1", "2": "grid-cols-2", "3": "grid-cols-3", "4": "grid-cols-4", "5": "grid-cols-5", "6": "grid-cols-6" },
  tablet: { "1": "sm:grid-cols-1", "2": "sm:grid-cols-2", "3": "sm:grid-cols-3", "4": "sm:grid-cols-4", "5": "sm:grid-cols-5", "6": "sm:grid-cols-6" },
  desktop: { "1": "lg:grid-cols-1", "2": "lg:grid-cols-2", "3": "lg:grid-cols-3", "4": "lg:grid-cols-4", "5": "lg:grid-cols-5", "6": "lg:grid-cols-6" },
};

/** «Απόσταση» between a box's or a list's parts. */
export const GAP: DeviceTable<SpaceStep> = {
  phone: { none: "", xs: "gap-2", s: "gap-4", m: "gap-6", l: "gap-8", xl: "gap-12" },
  tablet: { none: "sm:gap-0", xs: "sm:gap-2", s: "sm:gap-4", m: "sm:gap-6", l: "sm:gap-8", xl: "sm:gap-12" },
  desktop: { none: "lg:gap-0", xs: "lg:gap-2", s: "lg:gap-4", m: "lg:gap-6", l: "lg:gap-8", xl: "lg:gap-12" },
};

/** «Εσωτερικό»: the room inside a box or a button. */
export const PADDING: DeviceTable<SpaceStep> = {
  phone: { none: "", xs: "p-2", s: "p-4", m: "p-6", l: "p-8", xl: "p-12" },
  tablet: { none: "sm:p-0", xs: "sm:p-2", s: "sm:p-4", m: "sm:p-6", l: "sm:p-8", xl: "sm:p-12" },
  desktop: { none: "lg:p-0", xs: "lg:p-2", s: "lg:p-4", m: "lg:p-6", l: "lg:p-8", xl: "lg:p-12" },
};

/** The classes every box with a «Πλάτος» shares: centred, as wide as it may be. */
export const WIDTH_BASE_CLASS = "mx-auto w-full";

/** «Πλάτος»: full, today's section width (`max-w-6xl`), a reading width (`max-w-3xl`) and a narrow one (`max-w-xl`). */
export const WIDTH: DeviceTable<BoxWidth> = {
  phone: { full: "", wide: "max-w-6xl", text: "max-w-3xl", narrow: "max-w-xl" },
  tablet: { full: "sm:max-w-none", wide: "sm:max-w-6xl", text: "sm:max-w-3xl", narrow: "sm:max-w-xl" },
  desktop: { full: "lg:max-w-none", wide: "lg:max-w-6xl", text: "lg:max-w-3xl", narrow: "lg:max-w-xl" },
};

/**
 * A box's «Στοίχιση» of its parts and of the text in them. "stretch" = not set: the parts fill the box's width and
 * the text keeps the alignment of the box around it.
 */
export type BoxAlignValue = Align | "stretch";

export const BOX_ALIGN: DeviceTable<BoxAlignValue> = {
  phone: { stretch: "", start: "items-start text-start", center: "items-center text-center", end: "items-end text-end" },
  tablet: {
    stretch: "sm:items-stretch sm:[text-align:inherit]",
    start: "sm:items-start sm:text-start",
    center: "sm:items-center sm:text-center",
    end: "sm:items-end sm:text-end",
  },
  desktop: {
    stretch: "lg:items-stretch lg:[text-align:inherit]",
    start: "lg:items-start lg:text-start",
    center: "lg:items-center lg:text-center",
    end: "lg:items-end lg:text-end",
  },
};

/** How a box spreads its parts along its direction. */
export const JUSTIFY: DeviceTable<Justify> = {
  phone: { start: "justify-start", center: "justify-center", end: "justify-end", between: "justify-between" },
  tablet: { start: "sm:justify-start", center: "sm:justify-center", end: "sm:justify-end", between: "sm:justify-between" },
  desktop: { start: "lg:justify-start", center: "lg:justify-center", end: "lg:justify-end", between: "lg:justify-between" },
};

/** A text's «Στοίχιση»; "inherit" = not set, the alignment of its box. */
export type TextAlignValue = Align | "inherit";

export const TEXT_ALIGN: DeviceTable<TextAlignValue> = {
  phone: { inherit: "", start: "text-start", center: "text-center", end: "text-end" },
  tablet: { inherit: "sm:[text-align:inherit]", start: "sm:text-start", center: "sm:text-center", end: "sm:text-end" },
  desktop: { inherit: "lg:[text-align:inherit]", start: "lg:text-start", center: "lg:text-center", end: "lg:text-end" },
};

/*
 * «Απόσταση πάνω» / «Απόσταση κάτω» (plan 62 Phase 5): a part's room above and below it. These are the engine's own
 * class names, not Tailwind's: Tailwind writes a utility into every site's stylesheet once its name appears in the
 * sources, and most margin utilities appear nowhere today, so Tailwind names would change every site's CSS. Their
 * rules (`SPACE_AROUND_CSS`) reach a page only when one of its trees sets a value (`draw-part.tsx`): a site that
 * sets none keeps its stylesheet byte for byte. Same steps as «Απόσταση» (xs 0.5rem … xl 3rem) and same edges.
 */

/** The room of each step, as the `gap` scale's. */
const SPACE_AROUND_SIZE: Record<SpaceStep, string> = { none: "0", xs: "0.5rem", s: "1rem", m: "1.5rem", l: "2rem", xl: "3rem" };

type AroundSide = "above" | "below";

const AROUND_PROPERTY: Record<AroundSide, string> = { above: "margin-top", below: "margin-bottom" };

/** One device's class per step: `rs-above-m` on the phone, `rs-t-above-m` from the tablet, `rs-d-above-m` from the desktop. */
function aroundRow(prefix: string, side: AroundSide, undoClass: boolean): Record<SpaceStep, string> {
  const row = {} as Record<SpaceStep, string>;
  for (const step of SPACE_STEPS) row[step] = step === "none" && !undoClass ? "" : `${prefix}${side}-${step}`;
  return row;
}

function aroundTable(side: AroundSide): DeviceTable<SpaceStep> {
  return { phone: aroundRow("rs-", side, false), tablet: aroundRow("rs-t-", side, true), desktop: aroundRow("rs-d-", side, true) };
}

export const SPACE_ABOVE: DeviceTable<SpaceStep> = aroundTable("above");
export const SPACE_BELOW: DeviceTable<SpaceStep> = aroundTable("below");

/** The rules of one device's classes, both sides. */
function aroundRules(device: keyof DeviceTable<SpaceStep>): string {
  const rules: string[] = [];
  for (const side of ["above", "below"] as const) {
    const row = (side === "above" ? SPACE_ABOVE : SPACE_BELOW)[device];
    for (const step of SPACE_STEPS) {
      if (row[step] !== "") rules.push(`.${row[step]}{${AROUND_PROPERTY[side]}:${SPACE_AROUND_SIZE[step]}}`);
    }
  }
  return rules.join("");
}

/** The stylesheet of the classes above, mobile first, at Tailwind's own `sm` and `lg` edges. */
export const SPACE_AROUND_CSS = [
  aroundRules("phone"),
  `@media (min-width:${TAILWIND_BREAKPOINTS.sm.rem}rem){${aroundRules("tablet")}}`,
  `@media (min-width:${TAILWIND_BREAKPOINTS.lg.rem}rem){${aroundRules("desktop")}}`,
].join("\n");

/** «Κενό»: a spacer's height. */
export const SPACER_HEIGHT: DeviceTable<SpacerHeight> = {
  phone: { xs: "h-2", s: "h-4", m: "h-8", l: "h-12", xl: "h-20" },
  tablet: { xs: "sm:h-2", s: "sm:h-4", m: "sm:h-8", l: "sm:h-12", xl: "sm:h-20" },
  desktop: { xs: "lg:h-2", s: "lg:h-4", m: "lg:h-8", l: "lg:h-12", xl: "lg:h-20" },
};

/** One type scale, xs to 5xl; each text role uses four steps of it («Γράμματα» s–xl, `ROLE_SCALE`). */
type ScaleStep = "xs" | "sm" | "base" | "lg" | "xl" | "2xl" | "3xl" | "4xl" | "5xl";

export const TEXT_SCALE: DeviceTable<ScaleStep> = {
  phone: { xs: "text-xs", sm: "text-sm", base: "text-base", lg: "text-lg", xl: "text-xl", "2xl": "text-2xl", "3xl": "text-3xl", "4xl": "text-4xl", "5xl": "text-5xl" },
  tablet: {
    xs: "sm:text-xs",
    sm: "sm:text-sm",
    base: "sm:text-base",
    lg: "sm:text-lg",
    xl: "sm:text-xl",
    "2xl": "sm:text-2xl",
    "3xl": "sm:text-3xl",
    "4xl": "sm:text-4xl",
    "5xl": "sm:text-5xl",
  },
  desktop: {
    xs: "lg:text-xs",
    sm: "lg:text-sm",
    base: "lg:text-base",
    lg: "lg:text-lg",
    xl: "lg:text-xl",
    "2xl": "lg:text-2xl",
    "3xl": "lg:text-3xl",
    "4xl": "lg:text-4xl",
    "5xl": "lg:text-5xl",
  },
};

/** «Γράμματα» s–xl inside each role's range: a title never gets a paragraph's size, nor a paragraph a title's. */
export const ROLE_SCALE: Record<TextRole, Record<TextSize, ScaleStep>> = {
  title: { s: "2xl", m: "3xl", l: "4xl", xl: "5xl" },
  subtitle: { s: "lg", m: "xl", l: "2xl", xl: "3xl" },
  kicker: { s: "xs", m: "sm", l: "base", xl: "lg" },
  paragraph: { s: "sm", m: "base", l: "lg", xl: "xl" },
  small: { s: "xs", m: "sm", l: "base", xl: "lg" },
};

/* ---- the same on every device ---- */

/** Each role's own look, and its size when no «Γράμματα» is chosen (the sections' own sizes). */
export const ROLE_CLASS: Record<TextRole, string> = {
  title: "leading-tight text-balance",
  subtitle: "font-display leading-snug",
  kicker: "kicker",
  paragraph: "leading-relaxed",
  small: "leading-relaxed",
};

export const ROLE_DEFAULT_SIZE: Record<TextRole, string> = {
  title: "text-3xl md:text-4xl",
  subtitle: "text-xl md:text-2xl",
  kicker: "",
  paragraph: "",
  small: "text-sm",
};

/**
 * «Φόντο»: a theme colour role, with the text colour that belongs on it (so no pair is chosen by hand, D3). The
 * presets built from the site's colours (plan 62) draw with the very classes of a section's tone (`tone.ts`).
 */
export const BACKGROUND: Record<Background, string> = {
  none: "",
  page: "bg-background text-foreground",
  surface: "bg-surface text-foreground",
  subtle: "bg-muted text-foreground",
  accent: "bg-gold text-primary-foreground",
  tint: "bg-[color:var(--tone-tint,var(--surface))] text-foreground",
  fade: "bg-[image:linear-gradient(to_bottom,var(--background),var(--tone-fade,var(--surface)))] text-foreground",
  glow: "bg-[image:linear-gradient(to_bottom_right,var(--background),var(--tone-glow,var(--surface)))] text-foreground",
};

/** «Χρώμα» of a text or an icon. "auto" keeps the colour of the box it sits on. */
export const TEXT_COLOR: Record<TextColor, string> = {
  auto: "",
  muted: "text-muted-foreground",
  accent: "text-gold",
};

export const BORDER: Record<Border, string> = { none: "", line: "border border-border" };

export const RADIUS: Record<Radius, string> = { none: "", s: "rounded-md", m: "rounded-lg", l: "rounded-2xl", full: "rounded-full" };

export const SHADOW: Record<Shadow, string> = { none: "", soft: "shadow-md" };

/** «Εφέ» on hover and keyboard focus; the movement only for a visitor who has not asked for less motion. */
export const HOVER: Record<Hover, string> = {
  none: "",
  lift: "transition-[translate,box-shadow] duration-300 ease-out hover:shadow-lg focus-within:shadow-lg motion-safe:hover:-translate-y-1 motion-safe:focus-within:-translate-y-1 motion-reduce:transition-none",
  glow: "transition-shadow duration-300 hover:ring-2 hover:ring-gold/45 focus-within:ring-2 focus-within:ring-gold/45 motion-reduce:transition-none",
};

export const IMAGE_ASPECT: Record<ImageAspect, string> = {
  auto: "h-auto",
  "1:1": "aspect-square",
  "4:3": "aspect-[4/3]",
  "16:9": "aspect-video",
  "3:4": "aspect-[3/4]",
};

export const IMAGE_FIT: Record<ImageFit, string> = { cover: "object-cover", contain: "object-contain" };

/** The classes every part image has: the width of its box. */
export const IMAGE_BASE_CLASS = "w-full";

/** A button's look → today's `Button` variant. */
export const BUTTON_VARIANT: Record<ButtonLook, "default" | "outline" | "ghost" | "link"> = {
  primary: "default",
  outline: "outline",
  quiet: "ghost",
  link: "link",
};

/**
 * A button's own size: at least 44 px high on every look (§2.5 touch size). A long label wraps inside the button
 * (`whitespace-normal` replaces the Button's no-wrap, `max-w-full` keeps it inside its box) instead of widening the
 * page on a phone.
 */
export const BUTTON_CLASS: Record<ButtonLook, string> = {
  primary: "h-auto min-h-11 max-w-full rounded-full px-6 py-2 text-center text-sm tracking-wide whitespace-normal",
  outline: "h-auto min-h-11 max-w-full rounded-full px-6 py-2 text-center text-sm tracking-wide whitespace-normal",
  quiet: "h-auto min-h-11 max-w-full rounded-full px-6 py-2 text-center text-sm tracking-wide whitespace-normal",
  link: "h-auto min-h-11 max-w-full px-0 text-center text-sm whitespace-normal underline underline-offset-4",
};

/** A box or a picture inside a row: they share the row's width (a button keeps its own). */
export const ROW_ITEM_CLASS = "min-w-0 flex-1";

/**
 * On an accent background (§2.5 contrast): the colours that belong on it. The accent kicker, links and list marks
 * turn the on-accent colour, and each button look is redrawn in it (the Button variants are drawn for the page).
 */
export const ON_ACCENT_KICKER_CLASS = "font-medium case-labels tracking-[0.28em] text-primary-foreground";
/** The kicker's own size (`.kicker`), when no «Γράμματα» is chosen. */
export const ON_ACCENT_KICKER_SIZE = "text-[0.7rem]";
export const ON_ACCENT_RICH_CLASS = "[&_a]:text-primary-foreground [&_li]:marker:text-primary-foreground";
export const ON_ACCENT_BUTTON_CLASS: Record<ButtonLook, string> = {
  primary: "bg-primary-foreground text-primary hover:bg-primary-foreground/85",
  outline: "border-primary-foreground/60 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground",
  quiet: "text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground",
  link: "text-primary-foreground",
};

/** A box whose whole surface is one link: the positioning context of the stretched link below. */
export const LINKED_BOX_CLASS = "group relative";

/** The link of a clickable box, on its first text: `::after` stretches it over the box (one tab stop, one name =
 * that text); the focus ring is drawn on the `::after`, around the whole box (the services cards' pattern). */
export const STRETCHED_LINK_CLASS =
  "after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-gold";

/** An icon's size next to a text. */
export const ICON_CLASS = "size-6 shrink-0";

/** The line of a «Γραμμή». */
export const DIVIDER_CLASS = "w-full border-border";

/** The text a list shows when it has no items. */
export const LIST_EMPTY_CLASS = "text-muted-foreground";

/** A list drawn as a real list: no bullets, the items laid out by the list's own classes. */
export const LIST_RESET_CLASS = "list-none";
