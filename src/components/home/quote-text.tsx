"use client";

import { useLayoutEffect, useRef, useState } from "react";

/** The two words of the toggle under a long quote («Περισσότερα» / «Λιγότερα») and the quote marks of the page's language («…» Greek, “…” English). */
export interface QuoteTextLabels {
  more: string;
  less: string;
  open: string;
  close: string;
}

/**
 * A review's text, cut to 6 lines with «…» so one long review does not make every card in the row tall (plan 41,
 * Owner's choice 2026-10-07). The toggle shows only when the text really is longer than 6 lines, and opens the
 * whole text in place. Without JavaScript the first 6 lines show.
 */
export function QuoteText({ text, labels }: { text: string; labels: QuoteTextLabels }) {
  const textRef = useRef<HTMLSpanElement>(null);
  const [isLong, setIsLong] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useLayoutEffect(() => {
    const paragraph = textRef.current;
    if (!paragraph || isOpen) return;
    // Clamped, the box is shorter than its text exactly when lines were hidden.
    const measure = () => setIsLong(paragraph.scrollHeight > paragraph.clientHeight + 1);
    measure();
    // A zoom, rotate, font load or text-spacing change after load can clip a quote that fitted; measure again
    // whenever its box changes (AUD-12-e-001).
    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resizeObserver?.observe(paragraph);
    // A wider letter or word spacing alone makes the text longer without changing the clamped box, so a style added
    // after load (a stylesheet or a reader's extension) measures again too.
    const styleObserver = typeof MutationObserver === "undefined" ? null : new MutationObserver(measure);
    styleObserver?.observe(document.head, { childList: true, subtree: true, characterData: true });
    styleObserver?.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
    return () => {
      resizeObserver?.disconnect();
      styleObserver?.disconnect();
    };
  }, [text, isOpen]);

  return (
    <>
      <span ref={textRef} className={isOpen ? "block" : "line-clamp-6"}>
        {/* One string, so the server writes one text node (no `<!-- -->` between the marks and the quote). */}
        {`${labels.open}${text}${labels.close}`}
      </span>
      {isLong ? (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((open) => !open)}
          className="mx-auto mt-3 inline-flex min-h-11 items-center px-2 font-sans text-xs font-normal tracking-[0.15em] text-gold not-italic case-labels transition-colors hover:text-gold-soft"
        >
          {isOpen ? labels.less : labels.more}
        </button>
      ) : null}
    </>
  );
}
