"use client";

import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { ui } from "@/lib/ui-text";
import { executeLabelFor, PUBLISH_MENU_LABELS, PUBLISHED_NOW_LABEL, RETRY_READ_LABEL, rollbackVersionLines, type RefusalCommand } from "../lib/publish-copy";
import type { OperationDone } from "../publish/types";
import { operationRequest, rollbackVersionsRequest, type RollbackVersion } from "./publish-api";
import { type PublishSite, CANCEL, SettingsForMessages, menuTitle, type DoneAction } from "./publish-dialog-parts";
import { WordsLink } from "./words-dialog";
import { OperationDialog } from "./publish-operation-dialog";
import { PUBLISH_DIALOG_STYLES } from "./publish-dialog-styles";

// ---------------------------------------------------------------------------------------------------------
// Rollback: choose a version, then the plan

/** A version told apart by its date, who published it and what changed; the commit is small, last (UXF-23). */
function VersionText({ version }: { version: RollbackVersion }) {
  const lines = rollbackVersionLines(version);
  return (
    <span>
      {lines.title}
      {lines.detail ? (
        <>
          <br />
          {lines.detail}
        </>
      ) : null}
      {lines.hash ? (
        <>
          <br />
          <small>{lines.hash}</small>
        </>
      ) : null}
    </span>
  );
}

/** What the rollback dialog's live region says: loading, then how many older versions there are. */
function rollbackListStatus(count: number | null): string {
  if (count === null) return ui("Φόρτωση εκδόσεων…");
  if (count === 0) return ui("Δεν υπάρχει παλαιότερη έκδοση για επαναφορά.");
  return count === 1 ? ui("Υπάρχει 1 παλαιότερη έκδοση· διαλέξτε την παρακάτω.") : ui("Υπάρχουν {count} παλαιότερες εκδόσεις· διαλέξτε μία παρακάτω.", { count });
}

/** The dialog's buttons: «Άκυρο», «Δοκιμή ξανά» when the version list could not be read, «Συνέχεια» once there is a choice. */
export function RollbackActions({
  error,
  hasChoices,
  canContinue,
  cancelRef,
  onClose,
  onRetry,
  onContinue,
}: {
  error: string | null;
  hasChoices: boolean;
  canContinue: boolean;
  /** «Άκυρο», where the focus goes when «Δοκιμή ξανά» (pressed, so gone) reads the list again. */
  cancelRef?: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onRetry: () => void;
  onContinue: () => void;
}) {
  return (
    <div className="admin-dialog-actions">
      <button ref={cancelRef} type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onClose} {...(!hasChoices ? { [AUTOFOCUS]: "" } : {})}>
        {ui(CANCEL)}
      </button>
      {error ? (
        <button type="button" className="admin-dialog-button" onClick={onRetry}>
          {ui(RETRY_READ_LABEL)}
        </button>
      ) : null}
      {hasChoices ? (
        <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={onContinue} aria-disabled={!canContinue || undefined}>
          {ui("Συνέχεια")}
        </button>
      ) : null}
    </div>
  );
}

export function RollbackDialog({
  site,
  onClose,
  onDone,
  doneAction,
  onCommand,
}: {
  site: PublishSite;
  onClose: () => void;
  onDone: (done: OperationDone) => void;
  /** What the finished rollback offers next («Κατάσταση δημοσίευσης…»). */
  doneAction?: (done: OperationDone) => DoneAction | undefined;
  /** The command a refusal of the rollback names (hidden site, build under way), opened by the flows. */
  onCommand?: (command: RefusalCommand) => void;
}) {
  const id = useId();
  const [versions, setVersions] = useState<RollbackVersion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string>("");
  // Whether the Owner picked a version: the first older one is chosen for them when the list loads, which is not a choice.
  const [picked, setPicked] = useState(false);
  const [confirmed, setConfirmed] = useState<string | null>(null);

  // Counts the reads: «Δοκιμή ξανά» asks for one more.
  const [reads, setReads] = useState(0);

  useEffect(() => {
    void rollbackVersionsRequest(site.slug).then((result) => {
      if (!result.ok) return setError(result.message);
      setVersions(result.value);
      setChosen(result.value.find((version) => !version.current)?.id ?? "");
    });
  }, [site.slug, reads]);
  // «Δοκιμή ξανά» after a failed read: the sentence goes and the list is read again, said as loading. The pressed
  // button goes with the sentence, so the focus moves to «Άκυρο» first (never to the page behind the dialog).
  const cancelButton = useRef<HTMLButtonElement>(null);
  const retry = () => {
    cancelButton.current?.focus();
    setError(null);
    setVersions(null);
    setReads((count) => count + 1);
  };

  if (confirmed) {
    return (
      <OperationDialog
        title={menuTitle(PUBLISH_MENU_LABELS.rollback)}
        run={(body) => operationRequest(site.slug, "rollback", { ...body, versionId: confirmed })}
        executeLabel={executeLabelFor("rollback")}
        doneAction={doneAction}
        onCommand={onCommand}
        onClose={onClose}
        onDone={onDone}
      />
    );
  }
  const choices = versions?.filter((version) => !version.current) ?? [];
  const current = versions?.find((version) => version.current) ?? null;
  return (
    <Dialog
      open
      lightDismiss={!picked}
      title={menuTitle(PUBLISH_MENU_LABELS.rollback)}
      description={ui("Διαλέξτε την έκδοση του «{name}» που θα βλέπουν οι επισκέπτες. Το περιεχόμενο σε αυτόν τον υπολογιστή δεν αλλάζει.", { name: site.displayName })}
      onClose={onClose}
      wide
    >
      <style href="cp-publish-dialogs" precedence="default">
        {PUBLISH_DIALOG_STYLES}
      </style>
      <RollbackDialogStatus error={error} count={versions === null ? null : choices.length} />
      {current ? (
        <p className="admin-dialog-text">
          <strong>{ui(PUBLISHED_NOW_LABEL)}:</strong> <VersionText version={current} />
        </p>
      ) : null}
      {choices.length > 0 ? (
        <RollbackDialogChoices
          id={id}
          choices={choices}
          chosen={chosen}
          onChoose={(versionId) => {
            setChosen(versionId);
            setPicked(true);
          }}
        />
      ) : null}
      <WordsLink />
      <RollbackActions
        error={error}
        hasChoices={choices.length > 0}
        canContinue={Boolean(chosen)}
        cancelRef={cancelButton}
        onClose={onClose}
        onRetry={retry}
        onContinue={() => chosen && setConfirmed(chosen)}
      />
    </Dialog>
  );
}

/** The read's refusal (with the settings opener it may need) and the live region that says how many versions there are. */
function RollbackDialogStatus({ error, count }: { error: string | null; count: number | null }) {
  return (
    <>
      {error ? (
        <p className="admin-dialog-error cp-form-alert" role="alert">
          {ui(error)}
        </p>
      ) : null}
      <SettingsForMessages messages={[error]} alone />
      {/* One live region, its text changed when the list arrives, so the arrival is announced. */}
      <p className="admin-dialog-text" role="status">
        {error ? "" : rollbackListStatus(count)}
      </p>
    </>
  );
}

/** The older versions as radio buttons, one to pick. */
function RollbackDialogChoices({
  id,
  choices,
  chosen,
  onChoose,
}: {
  id: string;
  choices: readonly RollbackVersion[];
  chosen: string;
  onChoose: (versionId: string) => unknown;
}) {
  return (
    <fieldset className="cp-choices">
      <legend>{ui("Έκδοση")}</legend>
      {choices.map((version) => (
        <label key={version.id} className="cp-choice">
          <input type="radio" name={`${id}-version`} value={version.id} checked={chosen === version.id} onChange={() => onChoose(version.id)} />
          <VersionText version={version} />
        </label>
      ))}
    </fieldset>
  );
}
