import { plainButton } from "@/components/ui/button-classes";
import { FOOTER_GRID_WITHOUT_HOURS, META_TEXT } from "@/lib/site-chrome";
import { cn } from "@/lib/utils";

/*
 * The frame's recipes (plan 43, D7 b): the exact class strings the footer draws, moved here from `footer.tsx` (not
 * copied), as `recipes.ts` holds the sections': `Footer` and its preset (`presets/footer.ts`) read the same ones while
 * both exist. A file of its own while the section waves edit `recipes.ts`.
 */

/** The footer itself. */
export const FOOTER_CLASS = "border-t border-border bg-surface";

/**
 * «Μεγάλο όνομα» (RS-UI-V07): the line and the call button beside the other columns, and the name very large on a soft tint
 * at the foot. The button is the primary one in plain classes (`plainButton`), so the frame ships no button code.
 */
export const FOOTER_BIG_TOP_CLASS = "mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 pt-14 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-16 md:px-6";
export const FOOTER_BIG_LEAD_CLASS = "min-w-0";
export const FOOTER_BIG_BLURB_CLASS = "max-w-sm text-lg leading-snug break-words";
const FOOTER_BIG_CALL_CLASS = "mt-6";
export const FOOTER_BIG_CALL_BUTTON_CLASS = plainButton(
  "default",
  "default",
  ["rounded-lg", "text-sm", "min-h-8", "px-2.5"],
  `m-button h-12 min-h-11 rounded-full px-8 text-sm tracking-wide ${FOOTER_BIG_CALL_CLASS}`,
).className;
export const FOOTER_BIG_COLUMNS_CLASS = "grid min-w-0 grid-cols-1 gap-8 sm:grid-cols-2";
// The room at the foot is for the letters that hang below the line (ρ, ς): the band clips what leaves it.
export const FOOTER_BIG_NAME_BAND_CLASS = "mt-10 overflow-hidden px-4 pt-8 pb-6 md:px-6";
export const FOOTER_BIG_NAME_CLASS = "text-center font-display text-[clamp(1.5rem,11vw,11rem)] leading-[0.9] break-words text-foreground";
/** The same name with a longer word in it: drawn smaller, so that a phone never breaks the word in the middle. */
const FOOTER_BIG_NAME_LONG_CLASS = "text-center font-display text-[clamp(1.5rem,8.4vw,9rem)] leading-[0.9] break-words text-foreground";
const FOOTER_BIG_NAME_LONGEST_CLASS = "text-center font-display text-[clamp(1.25rem,6.6vw,7rem)] leading-[0.9] break-words text-foreground";
/** The most letters of a word each size holds on one line of a 320 to 1280 px screen. */
const FOOTER_BIG_WORD_LETTERS = { usual: 13, long: 17 };

export function footerBigNameClass(name: string): string {
  const longest = Math.max(...name.split(/[\s-]+/).map((word) => word.length));
  if (longest <= FOOTER_BIG_WORD_LETTERS.usual) return FOOTER_BIG_NAME_CLASS;
  return longest <= FOOTER_BIG_WORD_LETTERS.long ? FOOTER_BIG_NAME_LONG_CLASS : FOOTER_BIG_NAME_LONGEST_CLASS;
}

/** The small gold label over each column (and the brand line): meta text, 13 px (audit I30). */
export const FOOTER_COLUMN_LABEL_CLASS = cn(META_TEXT, "font-medium tracking-[0.25em] text-gold case-labels");

/** The columns: brand, hours and contact, plus the newsletter when the site has one (`FOOTER_GRID_WITHOUT_HOURS`). */
export const FOOTER_GRID_CLASS = {
  threeColumns: `mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-3 md:px-6 ${FOOTER_GRID_WITHOUT_HOURS.threeColumns}`,
  fourColumns: `mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-2 md:px-6 lg:grid-cols-4 ${FOOTER_GRID_WITHOUT_HOURS.fourColumns}`,
} as const;

/** The same grid for a site that entered no opening hours: no hours column, so one column fewer (ENGINE-08). */
export const FOOTER_GRID_NO_HOURS_CLASS = {
  twoColumns: "mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-2 md:px-6",
  threeColumns: "mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-2 md:px-6 lg:grid-cols-3",
} as const;

/** The brand column: the name (under the brand line when there is one), the short text. */
export const FOOTER_WORDMARK_CLASS = "font-display text-2xl tracking-wide";
export const FOOTER_WORDMARK_UNDER_LINE_CLASS = "font-display text-2xl tracking-wide mt-4";
export const FOOTER_BLURB_CLASS = "mt-4 text-sm leading-relaxed text-muted-foreground";

/** The hours column: the week's list, one day's row, the day's name, its times (the closed word in the list's
 * own colour: red read as a warning, plan 72). */
export const FOOTER_HOURS_LIST_CLASS = "mt-4 space-y-1.5 text-sm text-muted-foreground";
export const FOOTER_DAY_CLASS = "flex justify-between gap-4";
export const FOOTER_DAY_NAME_CLASS = "shrink-0";
export const FOOTER_DAY_TIMES_CLASS = "text-right";
export const FOOTER_DAY_CLOSED_CLASS = "text-right";
/** One range stays whole, so a narrow column wraps only between ranges, never inside one as «17:00-» / «20:00». */
export const FOOTER_RANGE_CLASS = "whitespace-nowrap";

/** The contact column: its list, the call and e-mail rows, a long address's wrap, the address row and its pin. */
export const FOOTER_CONTACT_LIST_CLASS = "mt-4 space-y-3 text-sm text-muted-foreground";
export const FOOTER_CONTACT_LINK_CLASS = "flex min-h-6 w-fit max-w-full items-center gap-2 [overflow-wrap:anywhere] transition-colors hover:text-gold";
export const FOOTER_CONTACT_ICON_CLASS = "size-4 shrink-0";
/** break-all: a long address must wrap inside a 288 px column at 320 px, not widen the page. */
export const FOOTER_EMAIL_CLASS = "min-w-0 break-all";
export const FOOTER_ADDRESS_CLASS = "flex min-w-0 items-start gap-2";
export const FOOTER_ADDRESS_ICON_CLASS = "mt-0.5 size-4 shrink-0";
export const FOOTER_SOCIAL_CLASS = "mt-5";

/** The newsletter column: its text and the form's box. */
export const FOOTER_NEWSLETTER_TEXT_CLASS = "mt-4 text-sm text-muted-foreground";
export const FOOTER_NEWSLETTER_FORM_CLASS = "mt-4";

/** A row under the columns, with a line above it. */
export const FOOTER_ROW_CLASS = "border-t border-border";
/** The registry, legal and «Τελευταία ενημέρωση» lines: the plain `--muted-foreground`, the palette's own colour. */
export const FOOTER_LEGAL_LINES_CLASS = cn("mx-auto max-w-6xl space-y-1 px-4 py-4 text-center text-muted-foreground md:px-6", META_TEXT);
/** The no-JavaScript row of the menu's main pages, and one of its links. */
export const FOOTER_PAGES_CLASS = cn("mx-auto flex max-w-6xl flex-wrap justify-center gap-x-5 gap-y-1 px-4 py-4 text-muted-foreground md:px-6", META_TEXT);
export const FOOTER_PAGE_LINK_CLASS = "inline-flex min-h-11 items-center whitespace-nowrap hover:text-gold";
/** The last row: copyright, the legal pages' links, the place. */
export const FOOTER_BOTTOM_CLASS = cn(
  "mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-center text-muted-foreground md:flex-row md:px-6 md:text-left",
  META_TEXT,
);
export const FOOTER_LEGAL_ROW_CLASS = "flex flex-wrap justify-center gap-x-5 gap-y-1";
export { FOOTER_LEGAL_PAGE_CLASS } from "./footer-legal-class";
