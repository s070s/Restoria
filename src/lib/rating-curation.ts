/**
 * Curating scraped reviews (plan 04 §3 task 5, todo p04-05): the owner moves a review from `rating.candidates`
 * (the scraped pool, never shown on the site) into `rating.featuredReviews` (what the site shows), discards it,
 * or takes a featured one back into the pool. Pure functions: the editor's `RatingForm` calls them and saves the
 * result through the usual draft/Publish path, so no new endpoint exists for this.
 */
import type { Content } from "./schema";

/** A shown rating (`content.rating` when it is not `null`). */
type Rating = NonNullable<Content["rating"]>;

/** A copy of `list` without the entry at `index`. */
function withoutEntry<Entry>(list: readonly Entry[], index: number): Entry[] {
  return list.filter((_, position) => position !== index);
}

/** Whether `index` names an existing entry of `list` (a stale click after an undo must change nothing). */
function hasEntry(list: readonly unknown[], index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < list.length;
}

/** «Προβολή»: the candidate at `index` goes to the end of the featured reviews, so the site starts showing it. */
export function featureCandidate(rating: Rating, index: number): Rating {
  if (!hasEntry(rating.candidates, index)) return rating;
  const chosen = rating.candidates[index];
  return {
    ...rating,
    featuredReviews: [...rating.featuredReviews, chosen],
    candidates: withoutEntry(rating.candidates, index),
  };
}

/** The row that takes the keyboard when row `index` of `keys` goes: the next one, else the one before, else none. */
export function neighbourKey(keys: readonly string[], index: number): string | null {
  return keys[index + 1] ?? keys[index - 1] ?? null;
}

/**
 * What takes the keyboard after a review command (EDITOR-PANELS-03), the first that exists: the next row's same
 * button, the list's heading, «Αναίρεση», the other list's heading. None (both lists empty, nothing to undo) is null.
 */
export function reviewFocusTarget<T>(targets: {
  button: T | null | undefined;
  ownHeading: T | null | undefined;
  undoButton: T | null | undefined;
  otherHeading: T | null | undefined;
}): T | null {
  return targets.button ?? targets.ownHeading ?? targets.undoButton ?? targets.otherHeading ?? null;
}

/** «Απόρριψη»: the candidate at `index` leaves the pool; it was never on the site. */
export function discardCandidate(rating: Rating, index: number): Rating {
  if (!hasEntry(rating.candidates, index)) return rating;
  return { ...rating, candidates: withoutEntry(rating.candidates, index) };
}

/** «Αφαίρεση»: the featured review at `index` goes back to the pool, so it can be featured again later. */
export function unfeatureReview(rating: Rating, index: number): Rating {
  if (!hasEntry(rating.featuredReviews, index)) return rating;
  const chosen = rating.featuredReviews[index];
  return {
    ...rating,
    featuredReviews: withoutEntry(rating.featuredReviews, index),
    candidates: [...rating.candidates, chosen],
  };
}
