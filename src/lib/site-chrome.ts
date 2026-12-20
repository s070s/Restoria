/**
 * Shared constants of the site chrome (header, menu sheet, footer). A plain module, not a component file: the
 * header is a client component and `SiteShell` is not, and a constant exported from a `"use client"` file reaches a
 * server component as a client reference, not as its value.
 */

/** The id of the wrapper around every page's `<main>` (`SiteShell`): the skip link's target. */
export const MAIN_CONTENT_ID = "main-content";

/** The id of the jump target before a page's booking or contact section (`SectionRenderer`): the second skip link's. */
export const CONTACT_SKIP_ID = "page-contact";

/**
 * The size of small secondary text in the chrome — the language switch, the footer's column labels, the legal and
 * registry lines and the copyright row: 13 px at a 16 px root (audit I30, «meta text ≥ 13 px»). An arbitrary value,
 * not a theme key: `cn()` (tailwind-merge) reads an unknown `text-<name>` as a colour and would drop it.
 */
export const META_TEXT = "text-[0.8125rem]";

/**
 * The marker a page's body puts on an element that lists the opening hours (the contact section's hours card). A
 * page that carries it shows the hours once: the footer's hours column hides itself (`FOOTER_HOURS_COLUMN`).
 */
export const PAGE_HOURS_ATTRIBUTE = "data-page-hours";

/**
 * The footer's hours column: hidden on a page whose body already lists the hours (an automatic rule, no setting).
 * Pure CSS (`body:has(...)`), because the footer sits in the shared layout, which a static export renders without
 * knowing the page. A browser without `:has()` (before 2023) simply keeps both lists. The attribute is spelled out:
 * Tailwind only sees whole class names written in the source. A marker inside a `<dialog>` (a contact section in a
 * pop-up, closed until the visitor opens it) does not count (`:not(dialog *)`, UXF2-B6-D review): the page itself does
 * not show those hours.
 */
export const FOOTER_HOURS_COLUMN = "[body:has([data-page-hours]:not(dialog_*))_&]:hidden";

/**
 * The same rule for the address and the phone number (UXF2-B6-D, B6-16): the contact section's address card and phone
 * card print them, so the footer's own rows for them hide on that page. Only those two rows: the e-mail and the social
 * links are not in the cards and stay. The rows, not the whole contact column, because the column holds those too
 * (a column with neither hides whole, `footerContactColumnRule`).
 */
export const PAGE_ADDRESS_ATTRIBUTE = "data-page-address";
export const PAGE_PHONE_ATTRIBUTE = "data-page-phone";
export const FOOTER_ADDRESS_ROW = "[body:has([data-page-address]:not(dialog_*))_&]:hidden";
export const FOOTER_PHONE_ROW = "[body:has([data-page-phone]:not(dialog_*))_&]:hidden";
const FOOTER_PHONE_AND_ADDRESS_ROWS = "[body:has([data-page-phone]:not(dialog_*)):has([data-page-address]:not(dialog_*))_&]:hidden";

/**
 * The rule for the footer's whole contact column when it holds no e-mail and no social or chat link: it hides on a page
 * that prints every row it has, so its «Επικοινωνία» title never stands over an empty list. "" when it has no such row.
 */
export function footerContactColumnRule(hasPhoneRow: boolean, hasAddressRow: boolean): string {
  if (hasPhoneRow && hasAddressRow) return FOOTER_PHONE_AND_ADDRESS_ROWS;
  if (hasPhoneRow) return FOOTER_PHONE_ROW;
  if (hasAddressRow) return FOOTER_ADDRESS_ROW;
  return "";
}

/** The footer grid on such a page: one column fewer, so no empty track is left where the hours were. */
export const FOOTER_GRID_WITHOUT_HOURS = {
  threeColumns: "md:[body:has([data-page-hours]:not(dialog_*))_&]:grid-cols-2",
  fourColumns: "lg:[body:has([data-page-hours]:not(dialog_*))_&]:grid-cols-3",
} as const;