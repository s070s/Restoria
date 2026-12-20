import { resolveKeyword } from "./keyword";

/**
 * How the `cv` section draws its groups (plan 34, DESIGN §5.2). Pure and free of the readers (the section takes
 * its groups from `cv-groups.ts`, never `readers.ts`), so the editor's spec can import the keyword list without the schema.
 *
 * - `timeline` (default): today's markup — one group under the other, each a bordered vertical list.
 * - `two-column`: the same groups side by side from tablet width up, one column on a phone.
 * - `compact`: one line per entry, «period · title — subtitle», for a long CV.
 */
export const CV_LAYOUTS = ["timeline", "two-column", "compact"] as const;

export type CvLayout = (typeof CV_LAYOUTS)[number];

/** A stored `layout` prop of a `cv` section, or `timeline` (today's markup) for anything else. */
export function resolveCvLayout(value: unknown): CvLayout {
  return resolveKeyword(value, CV_LAYOUTS, "timeline");
}

/** With `collapse` on, the entries a group shows before «Εμφάνιση όλων» — the rest wait inside `<details>`. */
export const CV_COLLAPSE_AFTER = 6;

/**
 * A group's entries split into the ones shown and the ones behind «Εμφάνιση όλων». Without `collapse`, or with
 * no more than `CV_COLLAPSE_AFTER` entries, nothing is hidden (a "show all" over nothing helps nobody).
 */
export function splitCvEntries<T>(entries: readonly T[], collapse: boolean): { shown: T[]; hidden: T[] } {
  if (!collapse || entries.length <= CV_COLLAPSE_AFTER) return { shown: [...entries], hidden: [] };
  return { shown: entries.slice(0, CV_COLLAPSE_AFTER), hidden: entries.slice(CV_COLLAPSE_AFTER) };
}
