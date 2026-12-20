import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { EASY_HIDE_WORD_CLASS, EASY_SHOW_WORD_CLASS, EASY_WORDS_CLASS } from "@/lib/easy-use";

interface AccordionItemProps {
  /** What the closed item shows: a question, a title (plain words, no heading). */
  summary: ReactNode;
  /** What opens under it. */
  children: ReactNode;
  /** RS-UI-C01 «Εύκολη χρήση»: the words beside the arrow; absent = today's markup. */
  easy?: { show: string; hide: string };
}

/**
 * One item that opens under its title: a native `<details>`, so it opens without JavaScript, answers Enter and Space,
 * and every answer is in the page's HTML. The FAQ's questions (`FaqQuestion`) and the «Ακορντεόν» list of the
 * building parts draw it, so both look and behave the same; the arrow turns only where motion is welcome.
 */
export function AccordionItem({ summary, children, easy }: AccordionItemProps) {
  const arrow = <ChevronDown aria-hidden="true" className="size-4 shrink-0 motion-safe:transition-transform group-open:rotate-180" />;
  const rowHeight = easy ? "min-h-14" : "min-h-11";
  return (
    <details className="group border-b border-border py-4">
      <summary className={`flex ${rowHeight} cursor-pointer list-none items-center justify-between gap-4 font-medium [overflow-wrap:anywhere] [&::-webkit-details-marker]:hidden`}>
        {summary}
        {easy ? (
          // The words are decoration: screen readers hear the open state of the `<details>` itself.
          <span className={EASY_WORDS_CLASS}>
            <span aria-hidden="true" className={EASY_SHOW_WORD_CLASS}>
              {easy.show}
            </span>
            <span aria-hidden="true" className={EASY_HIDE_WORD_CLASS}>
              {easy.hide}
            </span>
            {arrow}
          </span>
        ) : (
          arrow
        )}
      </summary>
      <div className="mt-3 space-y-3 text-muted-foreground">{children}</div>
    </details>
  );
}
