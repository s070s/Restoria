/** Test oracle: the longest an always-shown «Στυλ» look hint may be (UXF-34, R-140); the rest sits behind «Περισσότερα». */
export const LOOK_HINT_MAX_WORDS = 20;

/** The number of words in a text (spaces separate them). */
export function hintWordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}
