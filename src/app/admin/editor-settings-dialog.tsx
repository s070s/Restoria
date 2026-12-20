"use client";

import { useId, useState } from "react";
import { ui, UI_LANGUAGES, type UiLanguage } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import { chooseUiLanguage } from "@/lib/ui-text/ui-language-setting";
import { useUiLanguage } from "@/lib/ui-text/use-ui-language";
import { AUTOFOCUS, Dialog } from "./dialogs";
import { EDITOR_SETTINGS_LABEL } from "./editor-settings-label";

/**
 * «Ρυθμίσεις επεξεργαστή…» (RS-EDITOR-EN): the editor's own settings, in the dashboard's ⋯ menu only: the editor itself
 * has the one control on its bar (UXF-30). Today one setting, the editor language («Γλώσσα επεξεργαστή»): stored
 * with the editor, so it is the same in every browser on this computer (`ui-text/index.ts`). The ΕΛ/EN switch
 * of the same name is a shortcut to it.
 * A choice applies and is stored at once; the status line says whether the editor kept it.
 */

const DESCRIPTION = "Οι ρυθμίσεις του ίδιου του επεξεργαστή, όχι των ιστότοπων. Ισχύουν σε κάθε πρόγραμμα περιήγησης αυτού του υπολογιστή.";
const LANGUAGE_LABEL = "Γλώσσα επεξεργαστή";
const LANGUAGE_HINT = "Η γλώσσα των μενού, των κουμπιών και των μηνυμάτων του επεξεργαστή. Τα κείμενα του ιστότοπου δεν αλλάζουν.";

/** Each language is named in itself, whichever language the editor shows. */
const LANGUAGE_NAMES: Readonly<Record<UiLanguage, string>> = {
  el: "Ελληνικά", // ui-text-keep: a language's own name
  en: "English",
};

/** What the status line says after the last choice. */
type Outcome = "saved" | "unsaved" | null;

/** `onSaved` runs after a stored choice (the dashboard draws its server-built sentences again). */
export function EditorSettingsDialog({ onClose, onSaved }: { onClose: () => void; onSaved?: () => void }) {
  const id = useId();
  const language = useUiLanguage();
  const [outcome, setOutcome] = useState<Outcome>(null);

  const choose = async (next: UiLanguage) => {
    const kept = await chooseUiLanguage(next);
    setOutcome(kept ? "saved" : "unsaved");
    if (kept) onSaved?.();
  };

  const selectId = `${id}-language`;
  const hintId = `${id}-language-hint`;
  return (
    <Dialog
      open
      lightDismiss={false}
      title={ui(EDITOR_SETTINGS_LABEL).replace("…", "")}
      description={DESCRIPTION}
      onClose={onClose}
      footer={
        <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={onClose} {...{ [AUTOFOCUS]: "" }}>
          {ui("Κλείσιμο")}
        </button>
      }
    >
      <div className="admin-dialog-field">
        <label className="admin-dialog-label" htmlFor={selectId}>
          {ui(LANGUAGE_LABEL)}
        </label>
        <select
          id={selectId}
          className={`admin-dialog-input ${fieldSizeClass("", "select")}`}
          value={language}
          aria-describedby={hintId}
          onChange={(event) => void choose(event.target.value as UiLanguage)}
        >
          {UI_LANGUAGES.map((option) => (
            <option key={option} value={option} lang={option}>
              {LANGUAGE_NAMES[option]}
            </option>
          ))}
        </select>
        <p id={hintId} className="admin-dialog-hint">
          {ui(LANGUAGE_HINT)}
        </p>
        {/* A live region inside the modal: the shell's own live region is inert while a dialog is open. */}
        <p className="admin-dialog-hint" role="status">
          {outcome === "saved" ? ui("Η γλώσσα αποθηκεύτηκε.") : ""}
          {outcome === "unsaved" ? ui("Η γλώσσα άλλαξε εδώ, αλλά δεν αποθηκεύτηκε· δοκιμάστε ξανά.") : ""}
        </p>
      </div>
    </Dialog>
  );
}
