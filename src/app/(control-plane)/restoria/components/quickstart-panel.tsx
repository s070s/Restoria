"use client";

import { useId, useState } from "react";
import { ui } from "@/lib/ui-text";
import { useUiLanguage } from "@/lib/ui-text/use-ui-language";
import { CONVERT_BUTTON_LABEL, DEFAULT_FORMAT, QUICKSTART_NAME, QUICKSTART_PANEL_HINT, TEMPLATE_BUTTON_LABEL, templateSavedSentence } from "../lib/quickstart-copy";
import type { QuickstartFormat } from "../lib/quickstart-types";
import { FormatFields, QuickstartConvertDialog, QuickstartStyles, StatusLine } from "./quickstart-dialogs";
import { templateRequest } from "./quickstart-api";

/**
 * The panel «Αρχείο γρήγορης έναρξης» inside the fold «Αρχείο για τον ιατρό: …» (`FILE_FOLD_LABEL`) of «Νέος πελάτης…» (RS-QUICKSTART-FILE, plan §6.1, D18; UXF-11). It sits
 * outside the sheet's form element, so none of its buttons can submit it, and every button is `type="button"`: the
 * blank file downloads at once with the panel's choices (the format, and «Επιλογές εμφάνισης»); «Μετατροπή…» opens its dialog,
 * where the file picker opens from a click inside the dialog (a browser needs that gesture). A filled-in file is loaded through
 * the sheet's one file door, «Επιλογή αρχείου…», which opens the import dialog for a quick-start file (UXF3-C14-O).
 */
export function QuickstartPanel() {
  const id = useId();
  // Draws the panel again when «Γλώσσα επεξεργαστή: ΕΛ | EN» changes; the file's labels always follow the editor's language.
  const language = useUiLanguage();
  const [format, setFormat] = useState<QuickstartFormat>(DEFAULT_FORMAT);
  // «Επιλογές εμφάνισης»: unticked at first, so the Doctor's template has no look choices (spec §3).
  const [design, setDesign] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [state, setState] = useState<{ kind: "idle" | "working" } | { kind: "done"; fileName: string } | { kind: "failed"; message: string }>({ kind: "idle" });
  const busy = state.kind === "working";

  const downloadTemplate = async () => {
    if (busy) return;
    setState({ kind: "working" });
    const result = await templateRequest({ format, labels: language, design });
    setState(result.ok ? { kind: "done", fileName: result.value.fileName } : { kind: "failed", message: result.message });
  };

  const statusText = busy ? ui("Φτιάχνεται το κενό αρχείο…") : state.kind === "done" ? templateSavedSentence(state.fileName) : "";
  return (
    <section className="cp-qs-panel" aria-labelledby={`${id}-title`} aria-busy={busy}>
      <QuickstartStyles />
      <h3 id={`${id}-title`}>{ui(QUICKSTART_NAME)}</h3>
      <p className="admin-dialog-hint">{ui(QUICKSTART_PANEL_HINT)}</p>
      <FormatFields id={id} format={format} onFormat={setFormat} design={design} onDesign={setDesign} disabled={busy} />
      <div className="cp-qs-row">
        <button type="button" className="admin-dialog-button" disabled={busy} onClick={() => void downloadTemplate()}>
          {ui(TEMPLATE_BUTTON_LABEL)}
        </button>
        <button type="button" className="admin-dialog-button" onClick={() => setConvertOpen(true)}>
          {ui(CONVERT_BUTTON_LABEL)}
        </button>
      </div>
      <StatusLine text={statusText} busy={busy} />
      {state.kind === "failed" ? (
        <p className="admin-dialog-error" role="alert">
          {state.message}
        </p>
      ) : null}
      {convertOpen ? <QuickstartConvertDialog open initialFormat={format} onClose={() => setConvertOpen(false)} /> : null}
    </section>
  );
}
