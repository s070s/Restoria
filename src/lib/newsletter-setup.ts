/**
 * Whether a site shows the newsletter form and what its Brevo set-up still lacks (plan 39 task 3): one rule for
 * the editor's warning (the «Newsletter» group of «Φόρμες» and the newsletter section's form) and the publish
 * check (`publish/checks.ts`). While something is missing the Worker answers 503 `newsletter_unavailable` and the
 * visitor reads «Η εγγραφή δεν είναι διαθέσιμη…», so a site that shows the form must have them all; a site that
 * does not show it is never warned.
 *
 * Pure and React-free: the editor's bundle and the control plane both read it, and `npm test` pins it.
 */
import { pageLabel } from "@/lib/page-labels";
import { resolvedPages, routablePages } from "@/lib/page-rules";
import type { Content } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { ui } from "@/lib/ui-text";

/** What the Worker needs before it can call Brevo (`hasBrevoDoiConfig`; the key is checked apart, it is a secret). */
type NewsletterGap = "list" | "template" | "domain";

/** Each gap as the editor names its field. */
const NEWSLETTER_GAP_FIELDS: Readonly<Record<NewsletterGap, string>> = {
  list: "«Λίστα παραληπτών ενημερωτικού»",
  template: "«Πρότυπο email»",
  domain: "«Τομέας» («Ρυθμίσεις ιστότοπου» → «Ταυτότητα»)",
};

/** A served page that holds a visible newsletter section (a shared block placed on it counts). */
function placedOnServedPage(content: Content): boolean {
  const pages = resolvedPages(content);
  const served = routablePages(pages, SECTION_TYPE_SET).filter((page) => page.sectionBuilt);
  const servedSlugs = new Set(served.map((page) => page.slug));
  return pages.some((page) => servedSlugs.has(page.slug) && page.sections.some((section) => section.type === "newsletter"));
}

/** Whether visitors see a newsletter form: the footer's column is on, or a page the site serves has the section. */
export function isNewsletterShown(content: Content): boolean {
  if (content.site.footer.newsletter?.enabled === true) return true;
  return placedOnServedPage(content);
}

/** The smallest id Brevo gives a list or a template. */
export const MIN_BREVO_ID = 1;

/**
 * Whether a stored Brevo list or template id can be one: a whole number from 1 (as a number or a text of digits).
 * Stricter than the Worker's hasBrevoDoiConfig(), which only rejects a 0 or an empty text: a −3 would reach Brevo
 * and fail there, so the editor keeps calling it missing (live test plan 41).
 */
export function isBrevoId(value: Content["integrations"]["brevo"]["listId"]): boolean {
  if (value === null) return false;
  const number = typeof value === "number" ? value : /^\s*\d+\s*$/.test(value) ? Number(value) : Number.NaN;
  return Number.isInteger(number) && number >= MIN_BREVO_ID;
}

/** What is missing for the newsletter to work, in field order; none while the site shows no newsletter form. */
export function newsletterSetupGaps(content: Content): NewsletterGap[] {
  if (!isNewsletterShown(content)) return [];
  const { listId, doiTemplateId } = content.integrations.brevo;
  const gaps: NewsletterGap[] = [];
  if (!isBrevoId(listId)) gaps.push("list");
  if (!isBrevoId(doiTemplateId)) gaps.push("template");
  if (!content.identity.domain) gaps.push("domain");
  return gaps;
}

/** The gaps as one Greek list: «A», «A και B», «A, B και C». */
function joinedFields(gaps: readonly NewsletterGap[]): string {
  const names = gaps.map((gap) => ui(NEWSLETTER_GAP_FIELDS[gap]));
  if (names.length <= 1) return names.join("");
  return ui("{names} και {last}", { names: names.slice(0, -1).join(", "), last: names[names.length - 1] });
}

/** The editor's warning for these gaps, or `null` when there is nothing to say. */
export function newsletterSetupSentence(gaps: readonly NewsletterGap[]): string | null {
  if (gaps.length === 0) return null;
  const fields = joinedFields(gaps);
  const problem =
    gaps.length === 1
      ? ui("Ο ιστότοπος δείχνει φόρμα newsletter, αλλά δεν έχει οριστεί {fields}.", { fields })
      : ui("Ο ιστότοπος δείχνει φόρμα newsletter, αλλά δεν έχουν οριστεί {fields}.", { fields });
  // «συμπληρωθεί» for one missing field, «συμπληρωθούν» for more (live test plan 41).
  const consequence =
    gaps.length === 1
      ? ui("Μέχρι να συμπληρωθεί, η εγγραφή δεν γίνεται και ο επισκέπτης βλέπει ότι δεν είναι διαθέσιμη.")
      : ui("Μέχρι να συμπληρωθούν, η εγγραφή δεν γίνεται και ο επισκέπτης βλέπει ότι δεν είναι διαθέσιμη.");
  const keyHint = ui("Θα χρειαστεί επίσης το «Κλειδί Brevo…» από το μενού ⋯ του ιστότοπου στην αρχική σελίδα της Restoria.");
  return `${problem} ${consequence} ${keyHint}`;
}

/** The publish check's reason for these gaps (`publish/checks.ts`), or `null`. */
export function newsletterCheckSentence(gaps: readonly NewsletterGap[]): string | null {
  if (gaps.length === 0) return null;
  const fields = joinedFields(gaps);
  const problem =
    gaps.length === 1
      ? ui("Ο ιστότοπος δείχνει φόρμα newsletter, αλλά δεν έχει οριστεί {fields}, οπότε κανείς δεν θα μπορούσε να εγγραφεί.", { fields })
      : ui("Ο ιστότοπος δείχνει φόρμα newsletter, αλλά δεν έχουν οριστεί {fields}, οπότε κανείς δεν θα μπορούσε να εγγραφεί.", { fields });
  const fix =
    gaps.length === 1
      ? ui("Συμπληρώστε το στις «Ρυθμίσεις ιστότοπου» → «Φόρμες» → «Newsletter» ή κρύψτε τη φόρμα newsletter (ενότητα και υποσέλιδο).")
      : ui("Συμπληρώστε τα στις «Ρυθμίσεις ιστότοπου» → «Φόρμες» → «Newsletter» ή κρύψτε τη φόρμα newsletter (ενότητα και υποσέλιδο).");
  return `${problem} ${fix}`;
}

/** A stored list id as the number input shows it: a numeric text («12») counts, anything else is empty. */
export function listIdNumber(listId: Content["integrations"]["brevo"]["listId"]): number | null {
  if (typeof listId === "number") return listId;
  if (listId === null || listId.trim() === "") return null;
  const parsed = Number(listId);
  return Number.isFinite(parsed) ? parsed : null;
}

/** One option of «Σελίδα επιστροφής»: the page's slug, or `""` for «none chosen» (the site's root). */
interface ReturnPageChoice {
  value: string;
  label: string;
}

export const RETURN_PAGE_DEFAULT_LABEL = "Αρχική σελίδα (προεπιλογή)";

/**
 * «Σελίδα επιστροφής»'s options: the root first (stored as `null`), then every other page the site serves, by its
 * tab name. A stored page the site no longer serves stays listed, marked, so the dropdown shows what is stored; the
 * Worker sends visitors to the root for it.
 */
export function returnPageChoices(content: Content, stored: string | null): ReturnPageChoice[] {
  const served = routablePages(resolvedPages(content), SECTION_TYPE_SET).filter((page) => page.slug !== "home");
  const servedSlugs = new Set(served.map((page) => page.slug));
  const choices: ReturnPageChoice[] = [{ value: "", label: ui(RETURN_PAGE_DEFAULT_LABEL) }];
  for (const page of content.pages) {
    if (servedSlugs.has(page.slug)) choices.push({ value: page.slug, label: pageLabel(page) });
  }
  if (stored && stored !== "home" && !servedSlugs.has(stored)) {
    choices.push({ value: stored, label: ui("/{page} (η σελίδα δεν εμφανίζεται πια· ανοίγει η αρχική)", { page: stored }) });
  }
  return choices;
}
