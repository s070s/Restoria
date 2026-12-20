import { Star } from "lucide-react";
import type { ReactNode } from "react";
import { QuoteText, type QuoteTextLabels } from "@/components/home/quote-text";

/*
 * The reviews strip's own small pieces as preset leaves (plan 42 phase 3, wave D): the row of five stars, and a
 * review's quote (`QuoteText`, the client island that folds a long quote to 6 lines with «Περισσότερα»).
 */

/** How many stars a row has. */
export const STAR_COUNT = 5;

/**
 * The row of five stars, filled up to `value` (rounded). With a `label` («5 στα 5») the row is an image named by it
 * (UXF-37); without one it is decorative, since the score is written beside it. `motion`: the site's
 * icon kind for each star, inside a host (`iconMotion`, 4.3); none for a site that sets no icon default.
 */
export function renderStars(key: string, value: number, className: string, motion: Record<string, unknown> = {}, label?: string): ReactNode {
  const naming = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <div key={key} className="flex flex-wrap text-gold" {...naming}>
      {Array.from({ length: STAR_COUNT }).map((_, index) => (
        <Star key={index} className={className} fill={index < Math.round(value) ? "currentColor" : "none"} {...motion} />
      ))}
    </div>
  );
}

/** A review's quote in its typographic quotes, folded to 6 lines with the «Περισσότερα» / «Λιγότερα» toggle. */
export function renderQuote(key: string, text: string, labels: QuoteTextLabels): ReactNode {
  return <QuoteText key={key} text={text} labels={labels} />;
}
