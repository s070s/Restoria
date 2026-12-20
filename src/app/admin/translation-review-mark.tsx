"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Content } from "@/lib/schema";
import { markTranslationReviewed, pairKey, reviewsAsked, type TextPair } from "@/lib/translation-review";
import { ui } from "@/lib/ui-text";

/**
 * The review marks of machine translations (todo p27-04): the editor frame shares which bilingual texts wait for a
 * check, and each `LocalizedField` draws «Ελέγχθηκε» under its English when it holds one of them. Its own file, with
 * no editor import, so the field kit can draw the mark. Outside a provider nothing is drawn.
 */

const TRANSLATION_REVIEWED_LABEL = "Ελέγχθηκε";

interface TranslationReviewValue {
  /** The keys (`pairKey`) of the pairs that wait for a check. */
  pending: ReadonlySet<string>;
  /** «Ελέγχθηκε»; absent on a read-only site. */
  markReviewed?: (pair: TextPair) => void;
}

const TranslationReviewContext = createContext<TranslationReviewValue | null>(null);

/** Shares which bilingual texts wait for a check with every `LocalizedField`, without threading it through each form. */
export function TranslationReviewProvider({
  content,
  commit,
  readOnly,
  children,
}: {
  content: Content;
  commit: (doc: Content, text: string) => void;
  readOnly: boolean;
  children?: ReactNode;
}) {
  // The walk over the document runs when the document changes, not on every render of the frame.
  const pending = useMemo(() => new Set(reviewsAsked(content).map(pairKey)), [content]);
  const value = useMemo<TranslationReviewValue>(() => {
    if (readOnly) return { pending };
    const markReviewed = (pair: TextPair) => commit(markTranslationReviewed(content, pair), ui("Η μετάφραση σημειώθηκε ως ελεγμένη."));
    return { pending, markReviewed };
  }, [pending, content, commit, readOnly]);
  return <TranslationReviewContext.Provider value={value}>{children}</TranslationReviewContext.Provider>;
}

/** The line under a bilingual field whose English the machine wrote and nobody has checked yet; else nothing. */
export function TranslationReviewMark({ value }: { value: TextPair }) {
  const review = useContext(TranslationReviewContext);
  if (!review || !review.pending.has(pairKey(value))) return null;
  const markReviewed = review.markReviewed;
  return (
    <p className="save-status save-status-warn" data-translation-review="">
      {ui("Αυτόματη μετάφραση: διαβάστε τα αγγλικά πριν από τη δημοσίευση.")}{" "}
      {markReviewed ? (
        <button type="button" className="button-ghost" onClick={() => markReviewed({ el: value.el, en: value.en })}>
          {ui(TRANSLATION_REVIEWED_LABEL)}
        </button>
      ) : null}
    </p>
  );
}

