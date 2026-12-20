import { ui } from "./ui-text";

/**
 * Whether the site's review rating is ready to be published (plan 34, DESIGN §4.6; p33-37 #1). Ticking
 * «Εμφάνιση βαθμολογίας» used to invent a 5.0 from one review dated today; now it starts empty
 * (`average: 0, count: 0, asOf: ""`, which the schema accepts) and this check names what is missing. The
 * sentence blocks Publish and shows as a sticky warning on both hosts; a draft or a local save is never
 * blocked by it (a draft is not public, and refusing it would lose unrelated edits).
 *
 * Structural input, no schema import: the editor calls it on every render without pulling zod in.
 */

/** The fields of `content.rating` the check reads. */
interface RatingFigures {
  average: number;
  count: number;
  asOf: string;
}

export const RATING_PROBLEM = "Η βαθμολογία χρειάζεται μέσο όρο 1–5, αριθμό κριτικών και ημερομηνία πηγής.";

/**
 * `null` when there is no rating to show (`rating` is `null`) or it is complete: an average from 1 to 5, at
 * least one review, and the date the figure was taken from its source (a date `Date.parse` reads). Otherwise
 * the one Greek sentence naming all three, so the owner fixes them in one go.
 */
export function ratingProblem(rating: RatingFigures | null | undefined): string | null {
  if (!rating) return null;
  const averageOk = Number.isFinite(rating.average) && rating.average >= 1 && rating.average <= 5;
  const countOk = Number.isInteger(rating.count) && rating.count >= 1;
  const asOf = typeof rating.asOf === "string" ? rating.asOf.trim() : "";
  const asOfOk = asOf !== "" && !Number.isNaN(Date.parse(asOf));
  return averageOk && countOk && asOfOk ? null : ui(RATING_PROBLEM);
}

/** The review texts a rating carries — the ones the site shows and the candidates kept beside them. */
export function storedReviewCount(
  rating: { featuredReviews?: readonly unknown[]; candidates?: readonly unknown[] } | null | undefined,
): number {
  return (rating?.featuredReviews?.length ?? 0) + (rating?.candidates?.length ?? 0);
}

/**
 * What the editor asks before «Εμφάνιση βαθμολογίας» is unticked on a rating that carries review texts. The
 * switch writes `rating: null`, and the reviews are part of the rating: they go with it, and the editor has no
 * field to type them back — so the owner is told, once, before it happens (review round 1 of wave C).
 */
export function ratingRemovalMessage(reviews: number): string {
  if (reviews === 1) {
    return ui(
      "Μαζί με τη βαθμολογία θα αφαιρεθεί από τον ιστότοπο και η 1 κριτική που είναι αποθηκευμένη με αυτήν. Ο επεξεργαστής δεν έχει πεδία για να την ξαναγράψετε: επιστρέφει μόνο με «Αναίρεση», όσο ο επεξεργαστής μένει ανοιχτός, ή από το ιστορικό εκδόσεων.",
    );
  }
  return ui(
    "Μαζί με τη βαθμολογία θα αφαιρεθούν από τον ιστότοπο και οι {count} κριτικές που είναι αποθηκευμένες με αυτήν. Ο επεξεργαστής δεν έχει πεδία για να τις ξαναγράψετε: επιστρέφουν μόνο με «Αναίρεση», όσο ο επεξεργαστής μένει ανοιχτός, ή από το ιστορικό εκδόσεων.",
    { count: reviews },
  );
}
