/**
 * `practice.cv`'s five groups, in canonical display order, and which of them have entries. Pure and free of
 * zod and the readers (plan 34 W0 moved it out of `readers.ts`), so the `/admin` editor can import it without
 * pulling the content schema into its bundle; `readers.ts` re-exports it for existing callers.
 */
export const CV_GROUPS = [
  "education",
  "experience",
  "collaborations",
  "memberships",
  "publications",
] as const;

/** One of `practice.cv`'s five groups, by name. */
export type CvGroup = (typeof CV_GROUPS)[number];

/**
 * What the `cv` section's `hiddenGroups` can name (DRK1112): the five groups and the spoken languages, which the
 * section draws after them from `practice.languages`, in the order the section draws them.
 */
export const CV_HIDEABLE = [...CV_GROUPS, "languages"] as const;

/** One part of the CV that can be hidden: a group, or `languages`. */
export type CvHideable = (typeof CV_HIDEABLE)[number];

/**
 * The parts of the CV the section's `hiddenGroups` prop hides. A stored value that is not a list, and any word
 * that is not a part of the CV, is ignored, so an empty or damaged prop shows the whole CV as it always did.
 */
export function hiddenCvParts(value: unknown): CvHideable[] {
  if (!Array.isArray(value)) return [];
  return CV_HIDEABLE.filter((part) => value.includes(part));
}

/**
 * Which of `practice.cv`'s five groups actually have entries, in canonical
 * display order — the `cv.tsx` section's auto-hide-when-empty behavior (plan
 * 17 §3's 2026-07-25 delta), pulled out as a pure function so it is testable
 * without rendering.
 */
export function nonEmptyCvGroups(cv: Readonly<Record<CvGroup, readonly unknown[]>>): CvGroup[] {
  return CV_GROUPS.filter((group) => cv[group].length > 0);
}
