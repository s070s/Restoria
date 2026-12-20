/**
 * The example's legal pages (privacy, terms, cookies) in a new site: the one sentence that says whose site it is
 * (D15), the placeholder markers that tell the example's own sentences apart, and the fill of those placeholders.
 * Pure: it reads no file. The quickstart writer and the client-file maker both fill the pages through it.
 */
import { isRecord } from "./is-record";
import { list, pageBySlug, propsOf, rec, sectionsOf } from "./content-tree";

export type Pair = { el: string; en: string };

/** What the sentence says about the site's owner; `""` for a missing value. */
export interface LegalFacts {
  readonly legalName: Pair;
  readonly practiceName: Pair;
  readonly doctorName: Pair;
  readonly vatNumber: string;
  readonly registeredAddress: string;
  readonly street: string;
  readonly city: string;
  readonly email: string;
}

const LEGAL_PAGE_SLUGS = ["privacy", "terms", "cookies"] as const;

/** The example's placeholder sentences (`PLACEHOLDER_MARKERS` of `client-leftovers.ts`), compared without accents. */
export const PLACEHOLDER_MARKERS = ["ενδεικτικο κειμενο", "placeholder text"]; // ui-text-keep: a match key, never shown

const normalizeForMatch = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(); // ui-text-keep: a match key, never shown

/** «Ο ιστότοπος αυτός ανήκει στο …» (D15): the placeholder sentence of the example's legal pages, from the facts. */
export function ownershipSentence(facts: LegalFacts): Pair {
  const address = facts.registeredAddress || [facts.street, facts.city].filter(Boolean).join(", ");
  const who = (pair: Pair, locale: keyof Pair): string => pair[locale] || pair.el;
  const { legalName, practiceName, doctorName } = facts;
  const name = (locale: keyof Pair) => who(legalName.el || legalName.en ? legalName : practiceName.el || practiceName.en ? practiceName : doctorName, locale);
  const vat = facts.vatNumber;
  const greek = [`Ο ιστότοπος αυτός ανήκει στο ${name("el")}${vat ? `, ΑΦΜ ${vat}` : ""}${address ? `, ${address}` : ""}.`, facts.email ? `Για τα προσωπικά σας δεδομένα: ${facts.email}.` : ""].filter(Boolean).join(" "); // ui-text-keep: site text, not interface text
  const english = [`This website belongs to ${name("en")}${vat ? `, Tax ID (ΑΦΜ) ${vat}` : ""}${address ? `, ${address}` : ""}.`, facts.email ? `For your personal data: ${facts.email}.` : ""].filter(Boolean).join(" "); // ui-text-keep: site text, not interface text
  return { el: greek, en: english };
}

/** Whether a `{ el, en }` text still says it is the example's placeholder. */
export function holdsPlaceholder(value: unknown): boolean {
  const pair = rec(value);
  return [pair.el, pair.en].some((text) => typeof text === "string" && PLACEHOLDER_MARKERS.some((marker) => normalizeForMatch(text).includes(marker)));
}

/** The entries of a legal section's `sections` list, those that hold a placeholder now saying `sentence`. */
export function fillPlaceholderEntries(entries: unknown, sentence: Pair): unknown[] {
  return list(entries).map((entry) => (isRecord(entry) && holdsPlaceholder(entry.p) ? { ...entry, p: sentence } : entry));
}

/** The first `legal` section of each legal page of `content`, its placeholder entries replaced by `sentence`. */
export function fillLegalPlaceholders(content: Record<string, unknown>, sentence: Pair): void {
  for (const slug of LEGAL_PAGE_SLUGS) {
    const page = pageBySlug(content, slug);
    const section = page ? sectionsOf(page).find((candidate) => candidate.type === "legal") : undefined;
    if (!section) continue;
    const props = propsOf(section);
    props.sections = fillPlaceholderEntries(props.sections, sentence);
  }
}
