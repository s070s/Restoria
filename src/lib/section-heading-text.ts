/**
 * The kicker and title a plan 34 section (faq, steps, logo-strip) shows above its content (DESIGN §5.3). What
 * the owner wrote wins, even a kicker alone (`SectionHeading` then promotes it to the heading). Only a section
 * with neither gets the neutral pair from the messages file, so it always opens with a heading and the
 * headings nested under it (an FAQ group, a step) never skip a level.
 */
export function headingText(
  kicker: string | undefined,
  title: string | undefined,
  fallback: { kicker: string; title: string },
): { kicker: string; title: string } {
  const ownKicker = kicker?.trim() ?? "";
  const ownTitle = title?.trim() ?? "";
  if (!ownKicker && !ownTitle) return fallback;
  return { kicker: ownKicker, title: ownTitle };
}
