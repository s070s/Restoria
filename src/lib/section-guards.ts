import { LEGAL_SLUGS } from "@/lib/legal-slugs";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";

/**
 * Which sections of a page may be deleted or hidden. A module of its own with almost no imports, because the
 * editor's preview frame draws the same greyed commands as the editor and its bundle budget has no room for
 * `section-ops` and the field specs behind it. `section-ops` re-exports these.
 */

type Page = Content["pages"][number];
type SectionEntry = Page["sections"][number];

/** Whether the entry is hidden (the optional `hidden: true` of a section: kept on the page, not rendered publicly). */
export function isSectionHidden(entry: SectionEntry): boolean {
  return entry.hidden === true;
}

/**
 * Why the section at raw index `index` cannot be deleted or hidden, or `null` when it can. The home page and the
 * legal pages (privacy, terms, cookies) must always show something: a page with no visible section is not served,
 * and for these pages that would break the site's address or its legal links (plan 62, the practice handoff).
 * Only the last VISIBLE section of such a page is locked; a hidden one can always go.
 */
export function sectionLockReason(page: Page, index: number): string | null {
  const entry = page.sections[index];
  if (!entry || isSectionHidden(entry)) return null;
  if (page.slug !== "home" && !LEGAL_SLUGS.has(page.slug)) return null;
  const visibleCount = page.sections.filter((candidate) => !isSectionHidden(candidate)).length;
  if (visibleCount > 1) return null;
  return page.slug === "home"
    ? ui("Η αρχική σελίδα χρειάζεται τουλάχιστον μία ορατή ενότητα.")
    : ui("Μια νομική σελίδα χρειάζεται τουλάχιστον μία ορατή ενότητα.");
}
