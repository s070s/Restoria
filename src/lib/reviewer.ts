/**
 * Reviewer names are shown as initials only («Maria Example» -> «M. E.»): a
 * patient's full name never reaches the rendered HTML, the RSC payload or any
 * structured data. Pure and React-free so the content getter, the tests and any
 * page can share it.
 *
 * Rules:
 *  - a name PART is a run of letters (with their combining marks and apostrophes)
 *    that starts at a letter; whitespace, hyphens, dots and every other character
 *    separate parts, so «Άννα-Μαρία» has two and «G.K.» has two;
 *  - each part gives its FIRST letter (by code point, so an astral letter is never
 *    cut in half) upper-cased with the Greek locale, which drops the tonos:
 *    «Άννα» -> «Α.», «Βασίλειος» -> «Β.», «ΠΑΝΑΓΙΩΤΗΣ» -> «Π.»;
 *  - each initial is followed by a dot and the initials are joined by one space;
 *  - input that already is initials («Γ. Κ.», «G.K.», «Γ.») comes out in the same
 *    «Γ. Κ.» form, so applying the function twice changes nothing (idempotent);
 *  - a name with no letter in it (empty, blank, digits, an emoji) gives «».
 */
const NAME_PART = /\p{L}[\p{L}\p{M}'’ʼ]*/gu;
const LETTER = /\p{L}/u;
const GREEK_LETTER = /\p{Script=Greek}/u;
const TONOS = /\u{301}/gu; // the combining acute (tonos)

function initialOf(part: string): string {
  // Upper-case the WHOLE part and take its first letter: ICU's Greek rule keeps the
  // accent of a lone «ή» (the word «or»), which a one-letter slice would always be,
  // so «Ήρα» would come out «Ή.». Upper-casing can also expand a letter (ß -> SS):
  // keep the first letter of the result.
  const first = Array.from(part.toLocaleUpperCase("el")).find((ch) => LETTER.test(ch)) ?? Array.from(part)[0];
  // What ICU still leaves accented (a lone «Ή.», an initial typed with a tonos) loses it here;
  // only the tonos, only on Greek letters: «Ϊ» and Latin «É» keep their marks.
  return GREEK_LETTER.test(first) ? first.normalize("NFD").replace(TONOS, "").normalize("NFC") : first;
}

export function reviewerInitials(name: string): string {
  return Array.from(name.matchAll(NAME_PART), ([part]) => `${initialOf(part)}.`).join(" ");
}

/**
 * The same review list with every `author` reduced to initials. The content
 * getters run it on the way out (the stored names are already initials; this is
 * the safety net for a full name pasted into `rating.featuredReviews` later).
 */
export function withReviewerInitials<T extends { author: string }>(reviews: readonly T[]): T[] {
  return reviews.map((review) => ({ ...review, author: reviewerInitials(review.author) }));
}
