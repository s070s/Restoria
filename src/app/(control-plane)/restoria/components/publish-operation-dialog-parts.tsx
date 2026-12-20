"use client";

import type { ReactNode } from "react";
import { AUTOFOCUS } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { ProgressBar } from "@/app/admin/ui-kit";
import { ui } from "@/lib/ui-text";
import { manualSteps, needsTypedConfirmation, offersStepByStep, pendingSteps, REBUILD_LABEL, STEP_BY_STEP_LABEL, typedConfirmationLabel } from "../lib/publish-copy";
import type { OperationPlan } from "../publish/types";
import { CHECK_AGAIN, type DoneAction } from "./publish-dialog-parts";

// ---------------------------------------------------------------------------------------------------------
// The parts of the operation dialog's screens (publish-operation-dialog.tsx)

/** The step, the bar and the clock of a confirmed run under way; nothing while none is. */
export function OperationDialogProgress({
  running,
  stepLine,
  share,
  elapsedLine,
  title,
}: {
  running: boolean;
  stepLine: string | null;
  share: number | null;
  elapsedLine: string | null;
  title: string;
}) {
  return (
    <>
      {/* Not a live region: the step and the clock change often; the sentence above says the run is under way. */}
      {running && stepLine ? <p className="admin-dialog-text">{stepLine}</p> : null}
      {running && share !== null ? <ProgressBar value={share} tone="build" label={ui(title)} /> : null}
      {running && elapsedLine ? <p className="admin-dialog-text">{elapsedLine}</p> : null}
    </>
  );
}

/** The name the Owner types before a destructive plan runs, with its red sentence once it does not match. */
function OperationDialogTypedConfirmation({
  id,
  slug,
  typed,
  typedError,
  describedBy,
  onTyped,
}: {
  id: string;
  slug: string;
  typed: string;
  typedError: boolean;
  describedBy: string | undefined;
  onTyped: (value: string) => void;
}) {
  return (
    <div className="admin-dialog-field">
      <RequiredLegend />
      <label htmlFor={`${id}-typed`} className="admin-dialog-label">
        {ui(typedConfirmationLabel(slug))}
        <RequiredMark />
      </label>
      <input
        id={`${id}-typed`}
        aria-required="true"
        className={`admin-dialog-input ${fieldSizeClass("name", "text")}`}
        value={typed}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={typedError || undefined}
        aria-describedby={[typedError ? `${id}-typed-error` : "", describedBy].filter(Boolean).join(" ")}
        onChange={(event) => onTyped(event.target.value)}
        // A destructive plan starts at the name to type, never on the red button.
        {...{ [AUTOFOCUS]: "" }}
      />
      {typedError ? (
        <p id={`${id}-typed-error`} className="admin-dialog-error">
          {ui("Το όνομα φακέλου δεν ταιριάζει. Γράψτε ακριβώς «{name}».", { name: slug })}
        </p>
      ) : null}
    </div>
  );
}

/** What a plan with steps to run asks before its button: the step-by-step choice and, when destructive, the typed name. */
export function OperationDialogPlanOptions({
  id,
  plan,
  stepByStep,
  onStepByStep,
  typed,
  typedError,
  describedBy,
  onTyped,
}: {
  id: string;
  plan: OperationPlan;
  stepByStep: boolean;
  onStepByStep: (checked: boolean) => void;
  typed: string;
  typedError: boolean;
  describedBy: string | undefined;
  onTyped: (value: string) => void;
}) {
  return (
    <>
      {offersStepByStep(plan.operation) ? (
        <label className="cp-choice">
          <input type="checkbox" checked={stepByStep} onChange={(event) => onStepByStep(event.target.checked)} />
          <span>{ui("{label}: να γίνεται ένα βήμα κάθε φορά, με έλεγχο ανάμεσα.", { label: ui(STEP_BY_STEP_LABEL) })}</span>
        </label>
      ) : null}
      {needsTypedConfirmation(plan) ? (
        <OperationDialogTypedConfirmation id={id} slug={plan.slug} typed={typed} typedError={typedError} describedBy={describedBy} onTyped={onTyped} />
      ) : null}
    </>
  );
}

/** The buttons under a plan: «Άκυρο» (or «Κλείσιμο»), the settings, the opener's own, then the one that goes on. */
export function OperationDialogPlanActions({
  phase,
  cancelButton,
  settingsButton,
  planAction,
  rebuildable,
  extra,
  buttonLabel,
  describedBy,
  plan,
}: {
  phase: { plan: OperationPlan };
  cancelButton: ReactNode;
  settingsButton: ReactNode;
  planAction: DoneAction | undefined;
  rebuildable: boolean;
  extra: Record<string, unknown>;
  buttonLabel: string;
  describedBy: string | undefined;
  /** Asks for the plan again with this extra request (the dialog's own `plan`). */
  plan: (nextExtra: Record<string, unknown>) => unknown;
}) {
  const nothingToRun = pendingSteps(phase.plan).length === 0;
  return (
    <div className="admin-dialog-actions">
      {/* «Άκυρο» takes the focus, not the button that changes things: a late answer must not be one Enter from a publish. */}
      {cancelButton}
      {settingsButton}
      {planAction ? (
        <button type="button" className="admin-dialog-button" onClick={planAction.onSelect}>
          {ui(planAction.label)}
        </button>
      ) : null}
      {nothingToRun && manualSteps(phase.plan.steps).length > 0 ? (
        <button type="button" className="admin-dialog-button" onClick={() => void plan(extra)}>
          {ui(CHECK_AGAIN)}
        </button>
      ) : null}
      {nothingToRun && rebuildable && !extra.rebuild ? (
        <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={() => void plan({ rebuild: true })}>
          {ui(REBUILD_LABEL)}
        </button>
      ) : null}
      {!nothingToRun ? (
        <button
          type="submit"
          className={`admin-dialog-button ${needsTypedConfirmation(phase.plan) ? "admin-dialog-danger" : "admin-dialog-primary"}`}
          aria-describedby={describedBy}
        >
          {ui(buttonLabel)}
        </button>
      ) : null}
    </div>
  );
}
