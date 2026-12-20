"use client";

import { useEffect, useRef, useState } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { EmptyState } from "@/app/admin/ui-kit/empty-state";
import { formatHistoryDate } from "@/lib/history";
import { ui } from "@/lib/ui-text";
import { auditSentence, PUBLISH_MENU_LABELS, RETRY_READ_LABEL } from "../lib/publish-copy";
import { DEFAULT_AUDIT_LINES } from "../publish/audit-actions";
import type { AuditEntry } from "../publish/audit";
import { auditRequest } from "./publish-api";
import { type PublishSite, CLOSE, SettingsForMessages, menuTitle } from "./publish-dialog-parts";
import { PUBLISH_DIALOG_STYLES } from "./publish-dialog-styles";

// ---------------------------------------------------------------------------------------------------------
// «Αρχείο ενεργειών…»

/** An audit entry's parts: when and what happened (Greek sentence), the result, and the raw call the log keeps (technical English). */
function auditParts(entry: AuditEntry): { when: string; sentence: string; result: string; call: string } {
  const step = entry.step ? ` · ${entry.step}` : "";
  const status = entry.status ? ` (${entry.status})` : "";
  // A plan's expected read that found nothing is news, not an error (UXF2-B5-E).
  const outcome = entry.absent ? ui("δεν υπάρχει ακόμη") : entry.ok ? ui("εντάξει") : ui("απέτυχε");
  return {
    when: formatHistoryDate(entry.at),
    sentence: auditSentence(entry),
    result: `${outcome}${status}`,
    call: `${entry.operation}${step} · ${entry.action}${entry.test ? " (test)" : ""}`,
  };
}

/** One row of «Αρχείο ενεργειών…»: a Greek sentence; the raw call, the only English, is behind «Λεπτομέρειες». */
export function AuditRow({ entry }: { entry: AuditEntry }) {
  const parts = auditParts(entry);
  return (
    <li className={isFailure(entry) ? "cp-audit-failed" : undefined}>
      {parts.when} · {parts.sentence} · {parts.result}
      <details>
        <summary>{ui("Λεπτομέρειες")}</summary>
        <span lang="en">{parts.call}</span>
      </details>
    </li>
  );
}

/** A real failure: not ok, and not a read that only found the thing is not there yet. */
function isFailure(entry: AuditEntry): boolean {
  return !entry.ok && !entry.absent;
}

const EMPTY_LOG_TITLE = "Καμία ενέργεια ακόμη";
const EMPTY_LOG_TEXT = "Δεν έχει γίνει ακόμη καμία ενέργεια για αυτόν τον ιστότοπο.";

/**
 * The dialog's one live line: loading, nothing yet, or the count («Αποτυχίες» while only failures show). One element
 * whose text changes, so a screen reader hears the count when the log arrives and when the switch is pressed.
 */
export function auditStatusText(entries: AuditEntry[] | null, failuresOnly: boolean, failed: boolean): string {
  if (failed) return "";
  if (entries === null) return ui("Φόρτωση…");
  if (entries.length === 0) return ui(EMPTY_LOG_TEXT);
  if (failuresOnly) return ui("Αποτυχίες: {count}.", { count: entries.filter(isFailure).length });
  return ui("Καταχωρίσεις: {count}.", { count: entries.length });
}

/** «Μόνο αποτυχίες», the note a full log needs, and the list; the dialog holds the state and the live line. */
export function AuditBody({ entries, failuresOnly, onToggleFailures }: { entries: AuditEntry[]; failuresOnly: boolean; onToggleFailures: () => void }) {
  const newestFirst = [...entries].reverse();
  const shown = failuresOnly ? newestFirst.filter(isFailure) : newestFirst;
  const fullLog = entries.length >= DEFAULT_AUDIT_LINES;
  return (
    <>
      <p className="admin-dialog-text">
        <button type="button" className="admin-dialog-button" aria-pressed={failuresOnly} onClick={onToggleFailures}>
          {ui("Μόνο αποτυχίες")}
        </button>
      </p>
      {fullLog ? <p className="admin-dialog-text">{ui("Δείχνονται οι {count} πιο πρόσφατες καταχωρίσεις.", { count: DEFAULT_AUDIT_LINES })}</p> : null}
      {shown.length > 0 ? (
        <ol className="cp-audit">
          {shown.map((entry, index) => (
            <AuditRow key={`${entry.at}-${index}`} entry={entry} />
          ))}
        </ol>
      ) : null}
    </>
  );
}

/** An empty log's block; `aria-hidden`, since the live line above says its sentence. */
export function EmptyLog() {
  return (
    <div aria-hidden="true">
      <EmptyState title={EMPTY_LOG_TITLE} text={EMPTY_LOG_TEXT} />
    </div>
  );
}

export function AuditDialog({ site, onClose }: { site: PublishSite; onClose: () => void }) {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState<{ message: string; code: string | null } | null>(null);
  const [failuresOnly, setFailuresOnly] = useState(false);
  // «Δοκιμή ξανά» after a failed read asks for one more read (UXF3-N, C3-15).
  const [reads, setReads] = useState(0);
  /** «Κλείσιμο», where the focus goes when «Δοκιμή ξανά» (pressed, so gone) reads again: never the page behind the dialog. */
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    void auditRequest(site.slug).then((result) => (result.ok ? setEntries(result.value) : setError({ message: result.message, code: result.code })));
  }, [site.slug, reads]);
  return (
    <Dialog open lightDismiss title={menuTitle(PUBLISH_MENU_LABELS.audit)} description={ui("Οι ενέργειες στο Cloudflare και στο GitHub για τον «{name}», με τη νεότερη πρώτη. Τα τεχνικά στοιχεία κάθε γραμμής είναι στις «Λεπτομέρειες».", { name: site.displayName })} onClose={onClose} wide>
      <style href="cp-publish-dialogs" precedence="default">
        {PUBLISH_DIALOG_STYLES}
      </style>
      {error ? (
        <p className="admin-dialog-error cp-form-alert" role="alert">
          {ui(error.message)}
        </p>
      ) : null}
      <SettingsForMessages messages={[error?.message]} codes={[error?.code]} alone />
      {/* An empty log's sentence is drawn by the block under this line, so here only a screen reader gets it. */}
      <p className={!error && entries?.length === 0 ? "kit-visually-hidden" : "admin-dialog-text"} role="status">
        {auditStatusText(entries, failuresOnly, error !== null)}
      </p>
      {!error && entries?.length === 0 ? <EmptyLog /> : null}
      {!error && entries && entries.length > 0 ? (
        <AuditBody entries={entries} failuresOnly={failuresOnly} onToggleFailures={() => setFailuresOnly((current) => !current)} />
      ) : null}
      <div className="admin-dialog-actions">
        {error && !entries ? (
          <button
            type="button"
            className="admin-dialog-button"
            onClick={() => {
              closeButton.current?.focus();
              setError(null);
              setReads((count) => count + 1);
            }}
          >
            {ui(RETRY_READ_LABEL)}
          </button>
        ) : null}
        <button ref={closeButton} type="button" className="admin-dialog-button admin-dialog-primary" onClick={onClose} {...{ [AUTOFOCUS]: "" }}>
          {ui(CLOSE)}
        </button>
      </div>
    </Dialog>
  );
}
