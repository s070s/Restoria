"use client";

import { useId, useState } from "react";
import { specFor } from "@/lib/field-specs";
import type { Content } from "@/lib/schema";
import { SEEDED_THEME_KITS } from "@/lib/theme-kits";
import {
  DEFAULT_SITE_CHOICES,
  parseSeed,
  randomizeSite,
  randomSeed,
  rerollSeed,
  sameDocument,
  seedLabel,
  seedProblem,
  siteVariationAnnouncement,
  type SiteVariationChoices,
} from "@/lib/variation";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import { AUTOFOCUS, Dialog } from "./dialogs";
import { RequiredLegend, RequiredMark } from "./required-mark";

/** The dialog's three parts of a variation, in the order they are offered. */
const CHOICE_LABELS: Record<keyof SiteVariationChoices, string> = {
  theme: "Χρώματα και γραμματοσειρές",
  layouts: "Διατάξεις ενοτήτων",
  order: "Σειρά ενοτήτων",
};
const CHOICE_KEYS = Object.keys(CHOICE_LABELS) as (keyof SiteVariationChoices)[];

const NOTHING_CHOSEN = "Επιλέξτε τουλάχιστον ένα από τα παραπάνω.";

/** `randomizeSite` rebuilds the order from a fixed one, so the Owner's own order is lost: said while «Σειρά ενοτήτων» is ticked (UXF3-H). */
const ORDER_REPLACED = "Η σειρά των ενοτήτων ξεκινά από την αρχή· η σειρά που έχετε τώρα αντικαθίσταται (η «Αναίρεση» τη φέρνει πίσω).";

/** The hint under the «Σειρά ενοτήτων» tick; nothing while it is off. */
export function OrderReplacedHint({ order }: { order: boolean }) {
  return order ? <p className="admin-dialog-hint">{ui(ORDER_REPLACED)}</p> : null;
}

/** What the dialog's status line says after the last «Εφαρμογή» or «Άλλη παραλλαγή». */
type Outcome = { seed: number; changed: boolean } | null;

/** The status line's text for `outcome`. */
export function outcomeText(outcome: Outcome): string {
  if (outcome === null) return ui("Δεν έχει εφαρμοστεί ακόμη καμία παραλλαγή.");
  if (!outcome.changed) return ui("Καμία αλλαγή: η «{name}» είναι ήδη εφαρμοσμένη.", { name: seedLabel(outcome.seed) });
  return ui("Εφαρμοσμένη: «{name}».", { name: seedLabel(outcome.seed) });
}

/** «Τι αλλάζει»: the three ticks, the hint under «Σειρά ενοτήτων» and the status line that says when none is ticked. */
function VariationDialogChoices({
  choices,
  onChoices,
  nothingChosen,
}: {
  choices: SiteVariationChoices;
  onChoices: (next: SiteVariationChoices) => void;
  nothingChosen: boolean;
}) {
  return (
    <fieldset className="admin-dialog-field variation-choices">
      <legend className="admin-dialog-label">{ui("Τι αλλάζει")}</legend>
      {CHOICE_KEYS.map((key) => (
        <label key={key} className="variation-choice">
          <input type="checkbox" checked={choices[key]} onChange={(event) => onChoices({ ...choices, [key]: event.target.checked })} />
          {ui(CHOICE_LABELS[key])}
        </label>
      ))}
      <OrderReplacedHint order={choices.order} />
      {/* Always rendered, so the hint is announced when the last box is unticked (it disables two buttons). */}
      <p className="admin-dialog-hint" role="status">
        {nothingChosen ? ui(NOTHING_CHOSEN) : ""}
      </p>
    </fieldset>
  );
}

/** The seed field with its error or hint, and the status line of the last outcome. */
function VariationDialogSeed({
  inputId,
  errorId,
  seedText,
  onSeedText,
  showError,
  problem,
  outcome,
  onEnter,
}: {
  inputId: string;
  errorId: string;
  seedText: string;
  onSeedText: (text: string) => void;
  showError: boolean;
  problem: string | null;
  outcome: Outcome;
  onEnter: () => void;
}) {
  return (
    <div className="admin-dialog-field">
      <RequiredLegend />
      <label className="admin-dialog-label" htmlFor={inputId}>
        {ui("Παραλλαγή εμφάνισης")}
        <RequiredMark />
      </label>
      <input
        id={inputId}
        aria-required="true"
        className={`admin-dialog-input ${fieldSizeClass("seed", "text")}`}
        inputMode="numeric"
        value={seedText}
        aria-invalid={showError && problem !== null}
        aria-describedby={showError && problem ? errorId : undefined}
        onChange={(event) => onSeedText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          onEnter();
        }}
      />
      {showError && problem ? (
        <p id={errorId} className="admin-dialog-error" role="alert">
          {ui(problem)}
        </p>
      ) : (
        <p className="admin-dialog-hint">{ui("Ο ίδιος αριθμός δίνει πάντα την ίδια παραλλαγή· γράψτε έναν παλιό για να την ξαναβρείτε.")}</p>
      )}
      {/* A live region inside the modal: the shell's own live region is inert while this dialog is open. */}
      <p className="admin-dialog-hint" role="status">{outcomeText(outcome)}</p>
    </div>
  );
}

/** «Κλείσιμο», «Άλλη παραλλαγή» and «Εφαρμογή». */
function VariationDialogActions({
  onClose,
  onReroll,
  onApplyTyped,
  nothingChosen,
}: {
  onClose: () => void;
  onReroll: () => void;
  onApplyTyped: () => void;
  nothingChosen: boolean;
}) {
  return (
    <div className="admin-dialog-actions">
      <button type="button" className="admin-dialog-button" onClick={onClose}>
        {ui("Κλείσιμο")}
      </button>
      <button type="button" className="admin-dialog-button" onClick={onReroll} disabled={nothingChosen}>
        {ui("Άλλη παραλλαγή")}
      </button>
      <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={onApplyTyped} disabled={nothingChosen} {...{ [AUTOFOCUS]: "" }}>
        {ui("Εφαρμογή")}
      </button>
    </div>
  );
}

/**
 * «Περισσότερα» → «Τυχαία παραλλαγή ιστότοπου…» (plan 34, DESIGN §10 "Operator addition 2026-09-30 (3)"). Every
 * «Εφαρμογή» or «Άλλη παραλλαγή» varies the document as it was when the dialog opened (`variation.ts`), so a reroll replaces
 * the previous variation instead of adding to it; a seed gives the same look whatever the site showed before
 * (audit 38 THEME-08). Each one is a single undoable, announced change (`onApply` is the frame's `commit`); a
 * variation that would leave the document as it is commits nothing (THEME-15). The dialog sits in the bottom-left corner over
 * the sidebar without dimming the page, so the preview shows each variation while the dialog stays open. Loaded
 * with `next/dynamic`.
 */
export default function VariationDialog({
  content,
  onApply,
  onClose,
}: {
  content: Content;
  onApply: (doc: Content, text: string) => void;
  onClose: () => void;
}) {
  const id = useId();
  // The document the variations start from: the one open when the dialog opened.
  const [base] = useState(content);
  const [choices, setChoices] = useState<SiteVariationChoices>(DEFAULT_SITE_CHOICES);
  const [seedText, setSeedText] = useState(() => String(randomSeed()));
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [showError, setShowError] = useState(false);

  const problem = seedProblem(seedText);
  const nothingChosen = !choices.theme && !choices.layouts && !choices.order;

  function apply(seed: number) {
    if (nothingChosen) return;
    const next = randomizeSite(base, seed, choices, SEEDED_THEME_KITS, specFor);
    // The same number again: no save, no extra undo step, no notice.
    const changed = !sameDocument(next, content);
    if (changed) onApply(next, siteVariationAnnouncement(seed));
    setOutcome({ seed, changed });
  }

  function applyTyped() {
    const seed = parseSeed(seedText);
    if (seed === null) {
      setShowError(true);
      return;
    }
    setShowError(false);
    apply(seed);
  }

  function reroll() {
    // A fresh number whose look differs from what the site shows now.
    const seed = rerollSeed(base, content, choices, SEEDED_THEME_KITS, specFor);
    setSeedText(String(seed));
    setShowError(false);
    apply(seed);
  }

  const inputId = `${id}-seed`;
  const errorId = `${id}-error`;
  return (
    <Dialog
      open
      lightDismiss={false}
      title="Τυχαία παραλλαγή ιστότοπου"
      description="Αλλάζει μόνο την εμφάνιση: τα κείμενα, οι φωτογραφίες και τα στοιχεία του ιατρείου μένουν όπως είναι. Κάθε εφαρμογή αναιρείται με «Αναίρεση»."
      onClose={onClose}
      className="variation-dialog"
    >
      <VariationDialogChoices choices={choices} onChoices={setChoices} nothingChosen={nothingChosen} />
      <VariationDialogSeed
        inputId={inputId}
        errorId={errorId}
        seedText={seedText}
        onSeedText={setSeedText}
        showError={showError}
        problem={problem}
        outcome={outcome}
        onEnter={applyTyped}
      />
      <VariationDialogActions onClose={onClose} onReroll={reroll} onApplyTyped={applyTyped} nothingChosen={nothingChosen} />
      <style href="admin-variation-dialog" precedence="default">
        {VARIATION_STYLES}
      </style>
    </Dialog>
  );
}

const VARIATION_STYLES = `
.admin-dialog.variation-dialog { width: min(400px, calc(100vw - 32px)); margin: auto auto 16px 16px; }
.admin-dialog.variation-dialog::backdrop { background: transparent; }
.variation-choices { border: 0; padding: 0; }
.variation-choice { display: flex; align-items: center; gap: 0.5rem; min-height: 40px; }
.variation-choice input { width: 1.1rem; height: 1.1rem; }
@media (pointer: coarse) { .variation-choice { min-height: 44px; } }
`;
