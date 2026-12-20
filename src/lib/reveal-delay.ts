/**
 * The longest a block waits before its fade-in (ENGINE2-05). Every block of a list waits for its own scroll into
 * view and then for its delay; with the delay growing with the position in the whole list, item 40 of a blog stayed
 * blank for four seconds after it appeared. A delay is only a stagger within one screenful, so it stops growing here.
 */
export const MAX_STAGGER_SECONDS = 0.5;

/** The delay of item `index` of a list that staggers by `stepSeconds`: the step times its position, never above the cap. */
export function staggerDelay(index: number, stepSeconds: number): number {
  return Math.min(index * stepSeconds, MAX_STAGGER_SECONDS);
}
