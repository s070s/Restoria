"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { LOCAL_SENTENCES } from "@/lib/publish-status";
import type { Content } from "@/lib/schema";
import { applyMachineTranslations, untranslatedTexts } from "@/lib/translation-review";
import { ui } from "@/lib/ui-text";
import { useEditor } from "./editor-context";
import { readJsonBody } from "./host";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

/**
 * «Αυτόματη μετάφραση» (todo p27-04): the local editor's button fills every empty English text from the Owner's
 * LibreTranslate (`POST <base>/api/translate`) as one undoable step, and every filled field then shows
 * «Ελέγχθηκε» until someone has read it; Publish waits for all of them (`translationReviewProblem`). Without
 * the translator the button says so, and the English is typed by hand as always.
 */

const TRANSLATE_LABEL = "Αυτόματη μετάφραση";
/** The translations of the route's answer, or `null` when it is not one English text per Greek text sent. */
export function translationsFromAnswer(body: unknown, sent: readonly string[]): Map<string, string> | null {
  if (typeof body !== "object" || body === null) return null;
  const translations = (body as { translations?: unknown }).translations;
  if (!Array.isArray(translations) || translations.length !== sent.length) return null;
  if (!translations.every((text) => typeof text === "string")) return null;
  return new Map(sent.map((greek, index) => [greek, translations[index] as string]));
}

/** The sentence for a failed request: «not set up» when the route says so, else «did not answer». */
function failureSentence(response: Response | null, body: unknown): string {
  const error = typeof body === "object" && body !== null ? (body as { error?: unknown }).error : undefined;
  if (response?.status === 503 && error === "translation_not_configured") return ui(LOCAL_SENTENCES.translation_not_configured);
  return ui(LOCAL_SENTENCES.translation_unreachable);
}

/** The button, its line and its progress. Rendered by the Ιστότοπος tab on the local host only. */
export function MachineTranslation({ content, url }: { content: Content; url: string }) {
  const { commit, announce } = useEditor();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Walking the whole document for the empty English texts must not hold up a keystroke: the count and the texts
  // sent follow the document a moment later (EDITOR-PANELS-12). The result is applied to the document as it is.
  const settledContent = useDeferredValue(content);
  const texts = useMemo(() => untranslatedTexts(settledContent), [settledContent]);

  async function translate() {
    setBusy(true);
    setMessage(null);
    announce(ui("Αυτόματη μετάφραση…"));
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texts }) });
      const body = await readJsonBody(response);
      const translations = response.ok ? translationsFromAnswer(body, texts) : null;
      if (!translations) {
        setMessage(failureSentence(response, body));
        return;
      }
      const step = applyMachineTranslations(content, translations);
      if (step.filled === 0) {
        setMessage(ui("Ο μεταφραστής δεν έδωσε κανένα κείμενο."));
        return;
      }
      commit(step.doc, ui("Μεταφράστηκαν {count} πεδία. Ελέγξτε τα πριν από τη δημοσίευση.", { count: step.filled }));
    } catch {
      setMessage(ui(LOCAL_SENTENCES.translation_unreachable));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="field-group" data-machine-translation="">
      <SubgroupTitle>{ui(TRANSLATE_LABEL)}</SubgroupTitle>
      <p className="field-desc">
        {ui(
          "Γράφει τα αγγλικά όσων κειμένων έχουν μόνο ελληνικά, με το LibreTranslate αυτού του υπολογιστή. Κάθε πεδίο που μεταφράζεται γράφει «Ελέγχθηκε» από κάτω, και η δημοσίευση περιμένει μέχρι να τα διαβάσετε όλα.",
        )}
      </p>
      <div className="section-add">
        <button type="button" className="button-ghost" disabled={busy || texts.length === 0} aria-busy={busy} onClick={() => void translate()}>
          {ui("Μετάφραση κενών")}
        </button>
        <span className="field-desc">{ui("Κείμενα χωρίς αγγλικά: {count}", { count: texts.length })}</span>
      </div>
      {busy ? <p role="status" className="field-desc">{ui("Γίνεται μετάφραση…")}</p> : null}
      {message ? (
        <p role="status" className="save-status save-status-warn">
          {message}
        </p>
      ) : null}
    </div>
  );
}
