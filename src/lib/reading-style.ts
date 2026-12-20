/** «Ανάγνωση κειμένου» (RS-UI-S27): absent = today's text sizes and widths; 'comfortable' = about 66 letters per line, body text at least 18 px, headings on one size ratio. */
export const READING_STYLES = ["comfortable"] as const;

export type ReadingStyle = (typeof READING_STYLES)[number];

export function isComfortableReading(theme: { reading?: ReadingStyle }): boolean {
  return theme.reading === "comfortable";
}

const READING_BODY = "max(1rem,18px)";
const READING_LINE_HEIGHT = 1.55;
const READING_MEASURE = "66ch";
const HEADING_RATIO = 1.2;
const HEADING_STEPS = ["xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl"] as const;

/** One heading step: the body size times the ratio to the step's power (xl = 1), four decimals, trailing zeros dropped. */
function headingStepRule(step: (typeof HEADING_STEPS)[number], power: number): string {
  return `--text-${step}:calc(var(--reading-body)*${Number((HEADING_RATIO ** power).toFixed(4))})`;
}

/**
 * The «Ανάγνωση κειμένου» choice as CSS, or `""` for every theme that does not set `comfortable`, so a site that sets
 * nothing emits nothing (the unchanged-sites rule). Why these selectors: `:root:root` outranks Tailwind's `@theme`
 * defaults; a sized list (`[data-section-size]`, the section's «Μέγεθος») re-sets its own steps and keeps them, so the
 * Owner's per-section size still wins; `main :where(p,li)` has the weight of one tag, so every explicit width class
 * (`max-w-2xl`, `max-w-prose`) still wins and only text with no width of its own is held near 66 letters.
 */
export function readingStyleSheet(theme: { reading?: ReadingStyle }): string {
  if (!isComfortableReading(theme)) return "";
  const headingSteps = HEADING_STEPS.map((step, index) => headingStepRule(step, index + 1));
  const variables = [
    `--reading-body:${READING_BODY}`,
    "--text-base:var(--reading-body)",
    `--text-base--line-height:${READING_LINE_HEIGHT}`,
    `--leading-relaxed:${READING_LINE_HEIGHT}`,
    "--text-lg:max(1.125rem,var(--reading-body))",
    ...headingSteps,
  ];
  return (
    `:root:root{${variables.join(";")}}` +
    `body{font-size:var(--reading-body);line-height:${READING_LINE_HEIGHT}}` +
    `main :where(p,li){max-width:${READING_MEASURE}}` +
    "main :where(.text-center) :where(p){margin-inline:auto}"
  );
}
