/**
 * Where the on-site Cal.com booking widget lives (plan 39, GAPS-01). The doctor hero's «Κλείστε ραντεβού online»
 * button leads there, so it needs the PAGE that holds a `cal-booking` section — the widget's anchor exists only
 * inside that section. Pure: the readers pass the document's resolved pages in (`resolvedPages`), and a plain unit
 * test pins the rules.
 */
import { resolvedPages, routablePages, type RulePage } from "@/lib/page-rules";
import type { Content } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";

/** The id the widget's `<div>` carries (`cal-booking.tsx`), the anchor of the link. */
export const CAL_BOOKING_ANCHOR = "cal-booking-inline";

/** The section type that draws the widget. */
const CAL_BOOKING_TYPE = "cal-booking";

/** The editor's warning (GAPS-01): Cal.com is set up, a hero would show its booking button, no page can take it there. */
export const CAL_BOOKING_MISSING =
  "Το Cal.com είναι ρυθμισμένο, αλλά καμία σελίδα δεν έχει την ενότητα «Κράτηση ραντεβού». Το κουμπί κράτησης online της κεντρικής εικόνας δεν εμφανίζεται μέχρι να την προσθέσετε.";

/** What is needed for the widget to draw anything (`CalBooking` renders nothing without both). */
export function isCalcomSetUp(calcom: { username: string | null; eventType: string | null }): boolean {
  return Boolean(calcom.username) && Boolean(calcom.eventType);
}

/**
 * The link to the booking widget, as a site path with its anchor (`/contact#cal-booking-inline`; the home page is
 * `/#cal-booking-inline`), or `null`: Cal.com is not set up, or no page the site serves holds a visible
 * `cal-booking` section. The first such page in document order wins. `pages` carry resolved sections, so a hidden
 * one does not count; `registryTypes` is `SECTION_TYPE_SET`.
 */
export function calBookingHref(
  calcom: { username: string | null; eventType: string | null },
  pages: readonly RulePage[],
  registryTypes: ReadonlySet<string>,
): string | null {
  if (!isCalcomSetUp(calcom)) return null;
  const served = routablePages(pages, registryTypes);
  for (const page of pages) {
    const route = served.find((candidate) => candidate.slug === page.slug);
    const holdsWidget = page.sections.some((section) => section.type === CAL_BOOKING_TYPE);
    if (route && holdsWidget) return `${route.path || "/"}#${CAL_BOOKING_ANCHOR}`;
  }
  return null;
}

/**
 * The warning the editor shows, or `null`: Cal.com is set up and some page has a doctor hero (whose button this is),
 * but no page the site serves holds a `cal-booking` section. Says nothing otherwise — a site without Cal.com, or
 * without a hero, loses no button. It never blocks a save or a publish: the hero then falls back to its
 * DoctorAnytime and phone buttons.
 */
export function calBookingProblem(content: Content): string | null {
  const calcom = content.integrations.calcom;
  if (!isCalcomSetUp(calcom)) return null;
  const pages = resolvedPages(content);
  const hasHero = pages.some((page) => page.sections.some((section) => section.type === "doctor-hero"));
  if (!hasHero) return null;
  return calBookingHref(calcom, pages, SECTION_TYPE_SET) === null ? CAL_BOOKING_MISSING : null;
}
