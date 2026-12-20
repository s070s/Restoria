"use client";

import { blockIdHint } from "@/lib/block-id";
import { ui } from "@/lib/ui-text";
import { AUTOFOCUS } from "./dialogs";
import { fieldSizeClass } from "./field-size";
import { RequiredLegend, RequiredMark } from "./required-mark";

/** How «Αποθήκευση ως κοινή ενότητα…» saves the row: following the block, or keeping its own copy. */
type SaveAsBlockMode = "synced" | "copy";

/** The block's name field with its error line and its hint (the name as it will be saved). */
export function SaveAsBlockDialogName({
  id,
  hintId,
  errorId,
  name,
  blockId,
  error,
  onNameChange,
}: {
  id: string;
  hintId: string;
  errorId: string;
  name: string;
  blockId: string;
  error: string | null;
  onNameChange: (name: string) => void;
}) {
  return (
    <div className="admin-dialog-field">
      <RequiredLegend />
      <label htmlFor={id} className="admin-dialog-label">
        {ui("Όνομα κοινής ενότητας")}
        <RequiredMark />
      </label>
      <input
        id={id}
        aria-required="true"
        className={`admin-dialog-input ${fieldSizeClass("name", "text")}`}
        value={name}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${errorId} ${hintId}` : hintId}
        onChange={(event) => onNameChange(event.target.value)}
        {...{ [AUTOFOCUS]: "" }}
      />
      {error ? (
        <p id={errorId} className="admin-dialog-error" role="alert">
          {ui(error)}
        </p>
      ) : null}
      <p id={hintId} className="admin-dialog-hint">
        {ui(blockIdHint(name, blockId))}
      </p>
    </div>
  );
}

/** The two ways to save: synced with the block, or an independent copy. */
export function SaveAsBlockDialogMode({ id, mode, onModeChange }: { id: string; mode: SaveAsBlockMode; onModeChange: (mode: SaveAsBlockMode) => void }) {
  return (
    <fieldset className="block-mode">
      <legend className="admin-dialog-label">{ui("Τρόπος αποθήκευσης")}</legend>
      <label className="field-toggle">
        <input type="radio" name={`${id}-mode`} checked={mode === "synced"} onChange={() => onModeChange("synced")} />
        <span>{ui("Συγχρονισμένο: οι αλλαγές της κοινής ενότητας ισχύουν σε κάθε σελίδα που τη δείχνει.")}</span>
      </label>
      <label className="field-toggle">
        <input type="radio" name={`${id}-mode`} checked={mode === "copy"} onChange={() => onModeChange("copy")} />
        <span>{ui("Ανεξάρτητο αντίγραφο: αυτή η ενότητα κρατά το δικό της περιεχόμενο.")}</span>
      </label>
    </fieldset>
  );
}

/** «Άκυρο» and «Αποθήκευση» (locked until the name gives a valid id). */
export function SaveAsBlockDialogActions({ blockId, onClose }: { blockId: string; onClose: () => void }) {
  return (
    <div className="admin-dialog-actions">
      <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onClose}>
        {ui("Άκυρο")}
      </button>
      <button type="submit" className="admin-dialog-button admin-dialog-primary" disabled={blockId === ""}>
        {ui("Αποθήκευση")}
      </button>
    </div>
  );
}
