"use client";

import type { ComponentProps, ReactNode } from "react";
import { AUTOFOCUS } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { WorkingIcon } from "@/app/admin/ui-kit/spinner";
import { ui } from "@/lib/ui-text";
import { draftDateLabel, type ClientSheetDraft } from "../lib/client-sheet-draft";
import { BACK_LABEL, CREATE_SITE_LABEL, DISCARD_DRAFT_LABEL, FIRST_PUBLISH_LATER_SENTENCE, FIRST_STEP, FOLDER_NAME_HINT, NEXT_LABEL, type ClientStep } from "../lib/client-wizard-copy";
import type { RequestGuard } from "./site-dialogs";

/** Parts of the new-client sheet (`client-dialog.tsx`): each draws one region and keeps no state of its own. */

/** The offer to go on from the kept draft, or to start empty. */
export function ClientSiteSheetDraftOffer({ draftOffer, onContinue, onStartEmpty }: { draftOffer: ClientSheetDraft; onContinue: () => void; onStartEmpty: () => void }) {
  return (
    <div className="cp-draft-offer">
      <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={onContinue} {...{ [AUTOFOCUS]: "" }}>
        {ui("Συνέχεια από το πρόχειρο της {date}", { date: draftDateLabel(draftOffer.savedAt) })}
      </button>
      <button type="button" className="admin-dialog-button" onClick={onStartEmpty}>
        {ui(DISCARD_DRAFT_LABEL)}
      </button>
    </div>
  );
}

/** The names of the photos a restored draft held: the files are asked for again. */
export function ClientSiteSheetLostPhotos({ names }: { names: readonly string[] }) {
  return (
    <p role="status" className="admin-dialog-hint">
      {ui("Οι φωτογραφίες δεν κρατούνται στο πρόχειρο· διαλέξτε ξανά: {names}.", { names: names.join(", ") })}
    </p>
  );
}

/** The alerts under the form: the fields to correct, and the server's or reader's refusal. */
export function ClientSiteSheetAlerts({ showProblems, error }: { showProblems: boolean; error: string | null }) {
  return (
    <>
      {showProblems ? (
        <p className="admin-dialog-error cp-form-alert" role="alert">
          {ui("Διορθώστε τα πεδία με κόκκινο μήνυμα και πατήστε ξανά «Δημιουργία ιστότοπου».")}
        </p>
      ) : null}
      {error ? (
        <p className="admin-dialog-error cp-form-alert" role="alert">
          {ui(error)}
        </p>
      ) : null}
    </>
  );
}

type ButtonRef = ComponentProps<"button">["ref"];
type InputChange = ComponentProps<"input">["onChange"];

/** A framed group of fields of the sheet. */
export function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="cp-client-group">
      <legend>{ui(legend)}</legend>
      <div className="cp-client-grid">{children}</div>
    </fieldset>
  );
}

/** The sheet's footer buttons: «Άκυρο», «Πίσω», the create button (in the DOM on every step) and «Επόμενο». */
export function ClientSiteSheetFooter({
  guard,
  step,
  onLastStep,
  formId,
  createButton,
  nextButton,
  requestClose,
  goBack,
  goForward,
}: {
  guard: RequestGuard;
  step: ClientStep;
  onLastStep: boolean;
  formId: string;
  createButton: ButtonRef;
  nextButton: ButtonRef;
  requestClose: () => unknown;
  goBack: () => unknown;
  goForward: () => unknown;
}) {
  return (
    <>
      <button type="button" className="admin-dialog-button admin-dialog-quiet" disabled={guard.busy} onClick={requestClose}>
        {ui("Άκυρο")}
      </button>
      {step !== FIRST_STEP ? (
        <button type="button" className="admin-dialog-button" disabled={guard.busy} onClick={goBack}>
          {ui(BACK_LABEL)}
        </button>
      ) : null}
      {/* The create button belongs to the form on every step (hidden before the last), so Enter always has its default button. */}
      <button ref={createButton} type="submit" className="admin-dialog-button admin-dialog-primary" form={formId} hidden={!onLastStep} aria-busy={guard.busy || undefined} aria-disabled={guard.busy || undefined}>
        <WorkingIcon working={guard.busy} />
        {ui(CREATE_SITE_LABEL)}
      </button>
      {onLastStep ? null : (
        <button ref={nextButton} type="button" className="admin-dialog-button admin-dialog-primary" onClick={goForward}>
          {ui(NEXT_LABEL)}
        </button>
      )}
    </>
  );
}

/** The site's name on the last step: one line, with its hint, problem and «already exists» notice. */
export function ClientSiteSheetNameField({
  id,
  name,
  error,
  notice,
  onBlur,
  onChange,
}: {
  id: string;
  name: string;
  error: string | null;
  notice: string | null;
  onBlur: () => unknown;
  onChange: InputChange;
}) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={`${id}-site-name`} className="admin-dialog-label">
        {ui("Όνομα")}
        <RequiredMark />
      </label>
      <input
        id={`${id}-site-name`}
        aria-required="true"
        className={`admin-dialog-input ${fieldSizeClass("name", "text")}`}
        value={name}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-site-name-hint${error ? ` ${id}-site-name-error` : ""}${notice ? ` ${id}-site-name-notice` : ""}`}
        onBlur={onBlur}
        onChange={onChange}
      />
      <p id={`${id}-site-name-hint`} className="admin-dialog-hint">
        {ui("Στη λίστα «Οι ιστότοποί μου».")}
      </p>
      {error ? (
        <p id={`${id}-site-name-error`} className="admin-dialog-error">
          {ui(error)}
        </p>
      ) : null}
      {notice ? (
        <p id={`${id}-site-name-notice`} className="admin-dialog-hint">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

/** The site's folder name on the last step: with its hint, problem and the line about what was made of what was typed. */
export function ClientSiteSheetFolderField({
  id,
  value,
  error,
  notice,
  onBlur,
  onChange,
}: {
  id: string;
  value: string;
  error: string | null;
  notice: string | null;
  onBlur: () => unknown;
  onChange: InputChange;
}) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={`${id}-folder`} className="admin-dialog-label">
        {ui("Όνομα φακέλου")}
        <RequiredMark />
      </label>
      <input
        id={`${id}-folder`}
        aria-required="true"
        className={`admin-dialog-input ${fieldSizeClass("folder", "text")}`}
        value={value}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-folder-hint${error ? ` ${id}-folder-error` : ""}${notice ? ` ${id}-folder-notice` : ""}`}
        onBlur={onBlur}
        onChange={onChange}
      />
      <p id={`${id}-folder-hint`} className="admin-dialog-hint">
        {ui(FOLDER_NAME_HINT)}
      </p>
      {error ? (
        <p id={`${id}-folder-error`} className="admin-dialog-error">
          {ui(error)}
        </p>
      ) : null}
      {notice ? (
        <p id={`${id}-folder-notice`} className="admin-dialog-hint">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

/** The last step's «Ιστότοπος» group (the site's name and folder) with the legend above it and the line about the first publish below. */
export function ClientSiteSheetSiteGroup({ children }: { children: ReactNode }) {
  return (
    <>
      <RequiredLegend />
      <Group legend="Ιστότοπος">{children}</Group>
      <p className="admin-dialog-hint">{ui(FIRST_PUBLISH_LATER_SENTENCE)}</p>
    </>
  );
}
