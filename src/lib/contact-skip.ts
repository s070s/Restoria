/*
 * RS-UI-C12: which part of a page the second skip link «Μετάβαση στην επικοινωνία» jumps to, and which pages have one.
 * Pure: the section renderer draws the jump target and the header the link from the same rule.
 */
import { isCalcomSetUp } from "@/lib/cal-booking-page";
import { resolvedPages, routablePages } from "@/lib/page-rules";
import type { Content } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";

/** The booking and contact sections, the one preferred first. */
const CONTACT_SKIP_TYPES = ["cal-booking", "contact-form", "contact-details"] as const;

/** The `forms[]` entry a contact form section draws: its `formId`, else «contact». */
export function contactFormId(props: Readonly<Record<string, unknown>> | undefined): string {
  return typeof props?.formId === "string" && props.formId !== "" ? props.formId : "contact";
}

/** What the sections themselves check before they draw anything. */
interface ContactSkipChecks {
  /** A booking section draws nothing until Cal.com is set up. */
  readonly calcomSetUp: boolean;
  /** A contact form section draws nothing when no `forms[]` entry has its id. */
  readonly hasForm: (id: string) => boolean;
}

interface SkipSection {
  readonly type: string;
  readonly props?: Readonly<Record<string, unknown>>;
}

function drawsContact(section: SkipSection, checks: ContactSkipChecks): boolean {
  if (section.type === "cal-booking") return checks.calcomSetUp;
  return section.type !== "contact-form" || checks.hasForm(contactFormId(section.props));
}

/** The index of the section the link jumps to, or -1: only a section that draws something. */
export function contactSkipIndex(sections: readonly SkipSection[], checks: ContactSkipChecks): number {
  for (const type of CONTACT_SKIP_TYPES) {
    const index = sections.findIndex((section) => section.type === type && drawsContact(section, checks));
    if (index >= 0) return index;
  }
  return -1;
}

/** The site paths («/» for home, «/contact») of the served pages that have such a section. */
export function contactSkipPaths(content: Content): string[] {
  const checks: ContactSkipChecks = {
    calcomSetUp: isCalcomSetUp(content.integrations.calcom),
    hasForm: (id) => content.forms.some((form) => form.id === id),
  };
  const pages = resolvedPages(content);
  return routablePages(pages, SECTION_TYPE_SET)
    .filter((route) => contactSkipIndex(pages.find((page) => page.slug === route.slug)?.sections ?? [], checks) >= 0)
    .map((route) => route.path || "/");
}
