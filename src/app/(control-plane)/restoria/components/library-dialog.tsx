"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/app/admin/dialogs";
import type { LibraryListEntry } from "@/app/admin/host";
import { EmptyState } from "@/app/admin/ui-kit/empty-state";
import { PlaceholderBlocks } from "@/app/admin/ui-kit/placeholder";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { formatOperatorDateTime } from "@/lib/site-time";
import { ui } from "@/lib/ui-text";
import type { BatchUpdateOutcome, BatchUpdatePlanEntry } from "../lib/component-library";
import { ALL_UP_TO_DATE, planHeading, planLine, planVersion, updatableSlugs, updateAllLabel, updateButtonLabel, type UpdateAllStep } from "../lib/library-copy";
import type { LibraryBackupStatus } from "../publish/library-backup";
import { TechnicianFold } from "./technician-fold";
import { libraryBackupNowRequest, libraryBackupRequest, listLibraryRequest, planSitesRequest, updateSitesRequest } from "./library-api";

/**
 * «Βιβλιοθήκη…» on the dashboard (plan 42 phase 4, DESIGN §4.3, D10 a / D11 a): the Owner's saved components with
 * their newest version and note; «Ενημέρωση όλων» for one of them first lists the sites it would change (a dry run,
 * nothing written), and «Ενημέρωση N ιστότοπων» then brings those sites to the newest version, one site at a time
 * (`POST /restoria/api/library/<id>/update-sites`, which can simply be run again after a stop: a site already
 * updated has nothing left to do). A site whose instance changes would be dropped is left for its own
 * «Ενημέρωση» in the editor, and the dialog says so. Above them, the line of the library's GitHub backup with
 * «Αντίγραφο ασφαλείας τώρα».
 */

export const LIBRARY_LABEL = "Βιβλιοθήκη…";

/** What one «Ενημέρωση όλων» did, per site component. */
const OUTCOME_SENTENCES: Readonly<Record<BatchUpdateOutcome["outcome"], string>> = {
  updated: "{site}: ενημερώθηκε.",
  needs_confirm: "{site}: θέλει τη δική του «Ενημέρωση» στον επεξεργαστή (κάποιες αλλαγές θέσεων θα αφαιρεθούν).",
  failed: "{site}: δεν ενημερώθηκε.",
};

function outcomeLine(entry: BatchUpdateOutcome): string {
  const line = ui(OUTCOME_SENTENCES[entry.outcome], { site: entry.displayName });
  return entry.outcome === "failed" && entry.message ? `${line} ${entry.message}` : line;
}

/** The backup line: when the library last reached GitHub, and the last failure. */
function backupSentence(status: LibraryBackupStatus): string {
  const when = status.lastBackupAt ? ui("Τελευταίο αντίγραφο: {date}.", { date: formatOperatorDateTime(status.lastBackupAt) }) : ui("Κανένα αντίγραφο ακόμη.");
  return status.lastError ? `${when} ${status.lastError}` : when;
}

const LIBRARY_STYLES = `
.cp-library-list { list-style: none; margin: 0 0 0.75rem; padding: 0; display: grid; gap: 0.5rem; }
.cp-library-list > li { display: flex; flex-direction: column; gap: 0.3rem; padding: 0.5rem 0.6rem; border: 1px solid ${P.hairline}; border-radius: 8px; }
.cp-library-name { font-weight: 600; overflow-wrap: anywhere; }
.cp-library-meta { font-size: 0.85rem; color: ${P.muted}; overflow-wrap: anywhere; }
.cp-library-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.cp-library-outcomes { margin: 0; padding-inline-start: 1.1rem; font-size: 0.875rem; }
/* aria-disabled, not disabled: the pressed button keeps the keyboard focus while a request runs. */
.cp-library-list .admin-dialog-button[aria-disabled="true"], .cp-library-row > .admin-dialog-button[aria-disabled="true"] { opacity: 0.55; cursor: progress; }
`;

/** `record` without `key` (a plan or an outcome list the Owner is done with). */
function omitKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _removed, ...rest } = record;
  return rest;
}

/** The empty library's block: its title, and where an item comes from. */
const LIBRARY_EMPTY_TITLE = "Η βιβλιοθήκη είναι άδεια ακόμη";
const LIBRARY_EMPTY_TEXT = "Η βιβλιοθήκη δεν έχει ακόμη στοιχεία. Στον επεξεργαστή, στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες», ένα στοιχείο μπαίνει εδώ με «Στη βιβλιοθήκη».";

/** What the dialog is waiting for: a row's step, or the backup. */
type Busy = { id: string; step: UpdateAllStep | "backup" };

/** `aria-disabled` of a dialog button while the dialog is busy: never a native `disabled`, which would take the focus from the pressed button (CP2-04). */
export function busyAriaDisabled(busy: Busy | null): true | undefined {
  return busy !== null || undefined;
}

/** What a dialog button's click does: `action` when nothing is busy, else nothing (CP2-04). */
export function whenIdle(busy: Busy | null, action: () => void): void {
  if (busy === null) action();
}

/** The line of the library's GitHub backup, with its button once there is something to back up. */
function LibraryDialogBackup({ entries, backup, busy, backupNow }: { entries: LibraryListEntry[] | null; backup: LibraryBackupStatus | null; busy: Busy | null; backupNow: () => void }) {
  return (
    <div className="cp-library-row">
      <p className="cp-library-meta" role="status">
        {backup ? backupSentence(backup) : ui("Φόρτωση…")}
      </p>
      {/* Nothing to back up in an empty library; the line beside it still says when the last backup was (UXF3-C14-R, C1-18). */}
      {entries && entries.length > 0 ? (
        <button type="button" className="admin-dialog-button" aria-disabled={busyAriaDisabled(busy)} onClick={() => whenIdle(busy, () => void backupNow())}>
          {ui("Αντίγραφο ασφαλείας τώρα")}
        </button>
      ) : null}
    </div>
  );
}

/** The sites «Ενημέρωση όλων» would change, with the button that does it and «Άκυρο». */
function LibraryDialogPlan({ plan, busy, updateAll, cancelPlan }: { plan: BatchUpdatePlanEntry[]; busy: Busy | null; updateAll: () => void; cancelPlan: () => void }) {
  return (
    <div className="cp-library-plan" role="status">
      {plan.length === 0 ? <p className="cp-library-meta">{ui(ALL_UP_TO_DATE)}</p> : null}
      {plan.length > 0 ? (
        <>
          <p className="cp-library-meta">{planHeading(plan)}</p>
          <ul className="cp-library-outcomes">
            {plan.map((planned) => (
              <li key={`${planned.slug}-${planned.blockId}`}>{planLine(planned)}</li>
            ))}
          </ul>
          <div className="cp-library-row">
            {updatableSlugs(plan).length > 0 ? (
              <button type="button" className="admin-dialog-button admin-dialog-primary" aria-disabled={busyAriaDisabled(busy)} onClick={() => whenIdle(busy, () => void updateAll())}>
                {updateButtonLabel(updatableSlugs(plan).length)}
              </button>
            ) : null}
            <button type="button" className="admin-dialog-button admin-dialog-quiet" aria-disabled={busyAriaDisabled(busy)} onClick={() => whenIdle(busy, () => cancelPlan())}>
              {ui("Άκυρο")}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

/** What the last «Ενημέρωση όλων» did, per site component. */
function LibraryDialogOutcomes({ outcome }: { outcome: BatchUpdateOutcome[] }) {
  return (
    <ul className="cp-library-outcomes" role="status">
      {outcome.length === 0 ? <li>{ui(ALL_UP_TO_DATE)}</li> : null}
      {outcome.map((entry) => (
        <li key={`${entry.slug}-${entry.blockId}`}>{outcomeLine(entry)}</li>
      ))}
    </ul>
  );
}

interface LibraryDialogEntryProps {
  readonly entry: LibraryListEntry;
  readonly busy: Busy | null;
  /** The plan the Owner is looking at, if any. */
  readonly plan?: BatchUpdatePlanEntry[];
  /** What the last update did, if it ran. */
  readonly outcome?: BatchUpdateOutcome[];
  /** Hands the row's «Ενημέρωση όλων» button to the dialog, which returns the focus to it. */
  readonly onUpdateButton: (button: HTMLButtonElement | null) => void;
  readonly planUpdateAll: () => void;
  readonly updateAll: () => void;
  readonly cancelPlan: () => void;
}

/** One library item: its name, newest version and note, «Ενημέρωση όλων», and the plan or outcome list that follows. */
function LibraryDialogEntry({ entry, busy, plan, outcome, onUpdateButton, planUpdateAll, updateAll, cancelPlan }: LibraryDialogEntryProps) {
  const newest = entry.versions.at(-1);
  const step = busy?.id === entry.id && busy.step !== "backup" ? busy.step : null;
  return (
    <li>
      <span className="cp-library-name">{entry.name}</span>
      <span className="cp-library-meta">
        {ui("Έκδοση {version}", { version: entry.latest })}
        {newest ? ` · ${newest.note}` : ""}
      </span>
      <div className="cp-library-row">
        <button
          type="button"
          className="admin-dialog-button"
          aria-disabled={busyAriaDisabled(busy)}
          aria-label={ui("Ενημέρωση όλων: {name}", { name: entry.name })}
          ref={onUpdateButton}
          onClick={() => whenIdle(busy, () => void planUpdateAll())}
        >
          {updateAllLabel(step)}
        </button>
      </div>
      {plan ? <LibraryDialogPlan plan={plan} busy={busy} updateAll={updateAll} cancelPlan={cancelPlan} /> : null}
      {outcome ? <LibraryDialogOutcomes outcome={outcome} /> : null}
    </li>
  );
}

export function LibraryDialog({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const [entries, setEntries] = useState<LibraryListEntry[] | null>(null);
  const [backup, setBackup] = useState<LibraryBackupStatus | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, BatchUpdateOutcome[]>>({});
  const [plans, setPlans] = useState<Record<string, BatchUpdatePlanEntry[]>>({});
  // One «Ενημέρωση όλων» button per row: the focus returns to it when the plan or the outcome list that held it is gone.
  const updateAllButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const refocus = useRef<string | null>(null);

  // Runs after the render that removed the plan or the outcome (and re-enabled the buttons): only then can the button take the focus.
  useEffect(() => {
    if (refocus.current === null || busy !== null) return;
    updateAllButtons.current[refocus.current]?.focus();
    refocus.current = null;
  });

  useEffect(() => {
    let alive = true;
    void listLibraryRequest().then((answer) => {
      if (!alive) return;
      if (answer.ok) setEntries(answer.value);
      else setFailure(answer.message);
    });
    void libraryBackupRequest().then((answer) => {
      if (alive && answer.ok) setBackup(answer.value);
    });
    return () => {
      alive = false;
    };
  }, []);

  /** Step one of «Ενημέρωση όλων»: the sites it would change, written nowhere. */
  async function planUpdateAll(id: string, notice: string | null = null) {
    setBusy({ id, step: "plan" });
    setFailure(notice);
    const answer = await planSitesRequest(id);
    setBusy(null);
    if (!answer.ok) {
      setFailure(answer.message);
      return;
    }
    setOutcomes((current) => omitKey(current, id));
    setPlans((current) => ({ ...current, [id]: answer.value }));
  }

  /** Step two: only the sites of the plan the Owner saw. */
  async function updateAll(id: string) {
    const plan = plans[id] ?? [];
    const version = planVersion(plan);
    if (version === null) return;
    setBusy({ id, step: "update" });
    setFailure(null);
    const answer = await updateSitesRequest(id, updatableSlugs(plan), version);
    setBusy(null);
    if (!answer.ok) {
      // The library got a newer version since the plan (409): nothing was written, so show the sentence and the plan again.
      if (answer.code === "stale") {
        setPlans((current) => omitKey(current, id));
        // The effect waits until nothing is busy, so the focus lands once the new plan is in and the button is enabled again.
        refocus.current = id;
        await planUpdateAll(id, answer.message);
      } else {
        setFailure(answer.message);
      }
      return;
    }
    setPlans((current) => omitKey(current, id));
    setOutcomes((current) => ({ ...current, [id]: answer.value }));
    refocus.current = id;
    if (answer.value.some((entry) => entry.outcome === "updated")) onChanged();
  }

  async function backupNow() {
    setBusy({ id: "backup", step: "backup" });
    setFailure(null);
    const answer = await libraryBackupNowRequest();
    setBusy(null);
    if (answer.ok) setBackup(answer.value.backup);
    else setFailure(answer.message);
  }

  return (
    <Dialog open lightDismiss={false} wide title="Βιβλιοθήκη" description={ui("Τα στοιχεία που μοιράζονται οι ιστότοποί σας. Ένας ιστότοπος αλλάζει μόνο όταν το ζητήσετε.")} onClose={onClose}>
      <style href="cp-library-dialog" precedence="default">
        {LIBRARY_STYLES}
      </style>
      <LibraryDialogBackup entries={entries} backup={backup} busy={busy} backupNow={() => void backupNow()} />
      {backup?.lastError ? <TechnicianFold command={backup.technician} /> : null}
      {failure ? (
        <p role="alert" className="admin-dialog-error">
          {failure}
        </p>
      ) : null}
      {entries === null && !failure ? (
        <>
          <p role="status" className="kit-visually-hidden">
            {ui("Φόρτωση…")}
          </p>
          <ul className="cp-library-list">
            <PlaceholderBlocks count={3} shape="row" item="li" />
          </ul>
        </>
      ) : null}
      {entries?.length === 0 ? <EmptyState title={LIBRARY_EMPTY_TITLE} text={LIBRARY_EMPTY_TEXT} /> : null}
      {entries && entries.length > 0 ? (
        <ul className="cp-library-list">
          {entries.map((entry) => (
            <LibraryDialogEntry
              key={entry.id}
              entry={entry}
              busy={busy}
              plan={plans[entry.id]}
              outcome={outcomes[entry.id]}
              onUpdateButton={(button) => {
                updateAllButtons.current[entry.id] = button;
              }}
              planUpdateAll={() => void planUpdateAll(entry.id)}
              updateAll={() => void updateAll(entry.id)}
              cancelPlan={() => {
                setPlans((current) => omitKey(current, entry.id));
                refocus.current = entry.id;
              }}
            />
          ))}
        </ul>
      ) : null}
      <div className="admin-dialog-actions">
        <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={onClose}>
          {ui("Κλείσιμο")}
        </button>
      </div>
    </Dialog>
  );
}
