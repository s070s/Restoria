"use client";

import { useId, useState, type FormEvent } from "react";
import { componentNameProblem, MAX_COMPONENT_NAME_WORDS } from "@/lib/parts/component-edits";
import { PARTS_LIMITS } from "@/lib/parts/limits";
import { COMPONENT_CATEGORIES, type ComponentCategory } from "@/lib/parts/tokens";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import { AUTOFOCUS, Dialog } from "./dialogs";
import { RequiredLegend, RequiredMark } from "./required-mark";

/**
 * The saved components' small dialogs (plan 42 phase 4, DESIGN §4.2): «Αποθήκευση στοιχείου» (a name, suggested,
 * and a category) and the category names the picker's chips and the «Κοινές ενότητες» tab show.
 */

/** A component category's name («Κάρτα», «Λωρίδα»…), one word each. */
export const COMPONENT_CATEGORY_LABELS: Readonly<Record<ComponentCategory, string>> = {
  card: "Κάρτα",
  band: "Λωρίδα",
  list: "Λίστα",
  contact: "Επικοινωνία",
  media: "Πολυμέσα",
  other: "Άλλο",
};

/** A category's name, or «Άλλο» for one this engine does not know. */
export function categoryLabel(category: string): string {
  const known = (COMPONENT_CATEGORIES as readonly string[]).includes(category) ? (category as ComponentCategory) : "other";
  return ui(COMPONENT_CATEGORY_LABELS[known]);
}

const NAME_PROBLEMS = {
  empty: "Γράψτε ένα όνομα για το στοιχείο.",
  "too-long": "Το όνομα είναι μεγάλο: έως {max} χαρακτήρες.",
  "too-many-words": "Το όνομα έχει πολλές λέξεις: έως {words}, π.χ. «Κάρτα ιατρού».",
} as const;

/**
 * «Αποθήκευση στοιχείου»: the name (the box's own suggestion first) and the category. `onSave` answers the Greek
 * sentence of a refusal, or null when it was saved (the dialog then closes).
 */
export function SaveComponentDialog({
  suggested,
  onSave,
  onClose,
}: {
  suggested: string;
  onSave: (name: string, category: ComponentCategory) => string | null;
  onClose: () => void;
}) {
  const [name, setName] = useState(suggested);
  const [category, setCategory] = useState<ComponentCategory>("card");
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problem = componentNameProblem(name);
    if (problem) {
      setError(ui(NAME_PROBLEMS[problem], { max: PARTS_LIMITS.maxComponentNameLength, words: MAX_COMPONENT_NAME_WORDS }));
      return;
    }
    const refusal = onSave(name.trim(), category);
    if (refusal) setError(refusal);
  };
  return (
    <Dialog open lightDismiss={false} title="Αποθήκευση στοιχείου" description={ui("Το κουτί γίνεται στοιχείο του ιστότοπου· εδώ μένει μια θέση του, που αλλάζει μαζί του.")} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="admin-dialog-field">
          <RequiredLegend />
          <label htmlFor={`${id}-name`} className="admin-dialog-label">
            {ui("Όνομα")}
            <RequiredMark />
          </label>
          <input
            id={`${id}-name`}
            aria-required="true"
            className={`admin-dialog-input ${fieldSizeClass("name", "text")}`}
            value={name}
            maxLength={PARTS_LIMITS.maxComponentNameLength}
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : `${id}-hint`}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            {...{ [AUTOFOCUS]: "" }}
          />
          <p id={`${id}-hint`} className="admin-dialog-hint">
            {ui("Δύο ή τρεις λέξεις, π.χ. «Κάρτα ιατρού».")}
          </p>
          {error ? (
            <p id={`${id}-error`} className="admin-dialog-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <div className="admin-dialog-field">
          <label htmlFor={`${id}-category`} className="admin-dialog-label">
            {ui("Κατηγορία")}
          </label>
          <select id={`${id}-category`} className={`admin-dialog-input ${fieldSizeClass("", "select")}`} value={category} onChange={(event) => setCategory(event.target.value as ComponentCategory)}>
            {COMPONENT_CATEGORIES.map((option) => (
              <option key={option} value={option}>
                {ui(COMPONENT_CATEGORY_LABELS[option])}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-dialog-actions">
          <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onClose}>
            {ui("Άκυρο")}
          </button>
          <button type="submit" className="admin-dialog-button admin-dialog-primary">
            {ui("Αποθήκευση")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
