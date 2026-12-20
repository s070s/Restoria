"use client";

import type { RefObject } from "react";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";

/** The panel's search box and its upload button (the file input is hidden; the button opens it). */
export function MediaLibraryPanelToolbar({
  query,
  onQueryChange,
  uploading,
  readOnly,
  fileInputRef,
  onUploadFiles,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  uploading: boolean;
  readOnly: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onUploadFiles: (fileList: FileList | null) => unknown;
}) {
  return (
    <div className="section-add">
      <input
        className={`field-input ${fieldSizeClass("q", "text")}`}
        placeholder={ui("Αναζήτηση με όνομα αρχείου…")}
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        aria-label={ui("Αναζήτηση με όνομα αρχείου…")}
      />
      <button type="button" className="button-primary" onClick={() => fileInputRef.current?.click()} disabled={uploading || readOnly}>
        {uploading ? ui("Μεταφόρτωση…") : ui("+ Ανέβασμα φωτογραφίας")}
      </button>
      <input ref={fileInputRef} type="file" accept="image/*" multiple hidden disabled={readOnly} onChange={(e) => onUploadFiles(e.target.files)} />
    </div>
  );
}

/** The error line, the status line and, after a delete, the «Επαναφορά» button. */
export function MediaLibraryPanelStatus({
  uploadError,
  written,
  statusId,
  errorRef,
  restoreRef,
  readOnly,
  onRestore,
}: {
  uploadError: string | null;
  written: { text: string; undo?: { label: string } } | null;
  statusId: string;
  errorRef: RefObject<HTMLParagraphElement | null>;
  restoreRef: RefObject<HTMLButtonElement | null>;
  readOnly: boolean;
  onRestore: () => unknown;
}) {
  return (
    <>
      <p ref={errorRef} tabIndex={-1} className={uploadError ? "save-status save-status-error" : "visually-hidden"} role="alert">
        {uploadError ?? ""}
      </p>
      <p id={statusId} className={written ? "save-status save-status-ok" : "visually-hidden"} role="status">
        {written?.text ?? ""}
      </p>
      {written?.undo ? (
        <button ref={restoreRef} type="button" className="button-ghost" aria-describedby={statusId} disabled={readOnly} onClick={() => onRestore()}>
          {ui(written.undo.label)}
        </button>
      ) : null}
    </>
  );
}
