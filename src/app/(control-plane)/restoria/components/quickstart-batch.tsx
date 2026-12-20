"use client";

import { useRef, useState } from "react";
import { ui } from "@/lib/ui-text";
import {
  BATCH_CHECKING,
  BATCH_COLUMN_FILE,
  BATCH_COLUMN_STATUS,
  BATCH_COLUMN_TICK,
  BATCH_CREATED,
  BATCH_CREATING,
  BATCH_FAILED,
  BATCH_NOT_MADE,
  BATCH_SKIPPED,
  BATCH_STOPPING,
  BATCH_UNTICKED,
  BATCH_WILL_CREATE,
  FILE_UNREADABLE,
  problemLine,
  refusals,
  type BatchEntry,
} from "../lib/quickstart-copy";
import {
  assignBatchFolders,
  finishedStatus,
  foundStatus,
  isCreatable,
  rowFromCheck,
  skippedRow,
  tickedRows,
  wasStopped,
  type BatchOutcome,
  type BatchRow,
} from "../lib/quickstart-batch";
import { checkImportRequest, createImportRequest, readUpload } from "./quickstart-api";
import type { RequestGuard } from "./site-dialogs";

/**
 * The import dialog's part for a folder with several data files (RS-QS-FOLDER-17): every file is checked, one after the
 * other (never a burst of requests), the list shows what each would make or why it is skipped, and «Δημιουργία N
 * ιστοτόπων» creates the creatable ones one after the other, each as the single import makes a site (a hidden draft).
 * A failure of one file never stops the others.
 */

type BatchPhase =
  | { kind: "idle" }
  | { kind: "checking"; current: number; total: number }
  | { kind: "checked"; rows: readonly BatchRow[] }
  | { kind: "creating"; rows: readonly BatchRow[]; current: number; total: number }
  /** `stopped`: «Άκυρο» or Esc ended the run before every creatable row was tried; `outcomes` holds the ones that were. */
  | { kind: "finished"; rows: readonly BatchRow[]; outcomes: readonly BatchOutcome[]; stopped: boolean };

const batchStatus = (phase: BatchPhase, stopping: boolean, unticked: ReadonlySet<string>): string => {
  if (phase.kind === "checking") return ui(BATCH_CHECKING, { current: phase.current, total: phase.total });
  if (phase.kind === "creating") {
    const progress = ui(BATCH_CREATING, { current: phase.current, total: phase.total });
    return stopping ? `${progress} ${ui(BATCH_STOPPING)}` : progress;
  }
  if (phase.kind === "checked") {
    return foundStatus(tickedRows(phase.rows, unticked).length, phase.rows.length);
  }
  if (phase.kind === "finished") return finishedStatus(phase.rows, phase.outcomes, phase.stopped, unticked);
  return "";
};

/** One file's check: a request only for a file the size rules accept and the browser can read. */
async function checkEntry(entry: BatchEntry<File>): Promise<BatchRow> {
  const fileName = entry.file.name;
  if (entry.problems.length > 0) return skippedRow(fileName, entry.problems);
  const read = await readUpload({ file: entry.file, zip: entry.zip, photos: entry.photos });
  if (!read.ok) return skippedRow(fileName, [read.message]);
  const result = await checkImportRequest(read.value);
  if (result.ok) return rowFromCheck(fileName, result.value);
  const reasons = refusals(result.problems).map(problemLine);
  return skippedRow(fileName, reasons.length > 0 ? reasons : [result.message]);
}

/** One site's creation with the folder and name its row holds: the answer, never a throw. */
async function createRow(row: BatchRow, entry: BatchEntry<File> | undefined): Promise<BatchOutcome> {
  const named = { fileName: row.fileName, listName: row.listName, folder: row.folder };
  if (!entry) return { ...named, ok: false, message: ui(FILE_UNREADABLE) };
  const read = await readUpload({ file: entry.file, zip: entry.zip, photos: entry.photos });
  if (!read.ok) return { ...named, ok: false, message: read.message };
  const result = await createImportRequest(read.value, { folder: row.folder, listName: row.listName.trim() });
  if (!result.ok) return { ...named, ok: false, message: result.message };
  return { ...named, ok: true, slug: result.value.slug, editorUrl: result.value.editorUrl };
}

/** What `createTickedSites` needs from the hook. */
type CreateRun = {
  rows: readonly BatchRow[];
  creatable: readonly BatchRow[];
  guard: RequestGuard;
  setPhase: (phase: BatchPhase) => void;
  stopRequested: { readonly current: boolean };
  entries: ReadonlyMap<string, BatchEntry<File>>;
  onCreated?: (editorUrl: string) => void;
};

/** Creates the ticked sites one by one until the run is stopped; the outcomes made, or null when the guard cancelled the run. */
async function createTickedSites(run: CreateRun): Promise<BatchOutcome[] | null> {
  const { rows, creatable, guard, setPhase, stopRequested, entries, onCreated } = run;
  const outcomes: BatchOutcome[] = [];
  for (const [index, row] of creatable.entries()) {
    if (stopRequested.current) break;
    guard.start();
    setPhase({ kind: "creating", rows, current: index + 1, total: creatable.length });
    const outcome = await createRow(row, entries.get(row.fileName));
    outcomes.push(outcome);
    if (outcome.ok) onCreated?.(outcome.editorUrl);
    if (!guard.finish(true)) return null;
  }
  return outcomes;
}

/**
 * The state of a batch import. `taken` holds the folder names the workspace already has, `existingNames` the names its
 * sites have in the list; `guard` is the dialog's.
 * `close` (the dialog's «Άκυρο» and Esc): while sites are being created it stops the run after the site in flight and
 * shows the list with what was made and what was not (the sites already made stay); while files are checked, nothing
 * is written, so it closes the dialog after the request in flight (the guard). A second request while the run is
 * stopping closes the dialog the same way, after the site in flight; two clicks never start two runs. `onCreated` is told
 * of every site made, even when the dialog was closed meanwhile (the client sheet clears its draft, UXF2-B12-C review).
 */
export function useBatchImport(guard: RequestGuard, taken: ReadonlySet<string>, onCreated?: (editorUrl: string) => void, existingNames: ReadonlySet<string> = new Set()) {
  const [phase, setPhase] = useState<BatchPhase>({ kind: "idle" });
  const [stopping, setStopping] = useState(false);
  /** The file names of creatable rows the person unticked in the check list. */
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const stopRequested = useRef(false);
  const entries = useRef<ReadonlyMap<string, BatchEntry<File>>>(new Map());
  const busy = phase.kind === "checking" || phase.kind === "creating";

  const close = () => {
    if (phase.kind !== "creating" || stopRequested.current) return guard.close();
    stopRequested.current = true;
    setStopping(true);
  };

  /** Forget the last check: the picks changed. */
  const reset = () => {
    setUnticked(new Set());
    setPhase({ kind: "idle" });
  };

  /** Ticks or unticks a row of the check list; only while the list waits for «Δημιουργία». */
  const toggle = (fileName: string) => {
    if (phase.kind !== "checked") return;
    const next = new Set(unticked);
    if (!next.delete(fileName)) next.add(fileName);
    setUnticked(next);
  };

  const check = async (batch: readonly BatchEntry<File>[]) => {
    if (busy || batch.length === 0) return;
    entries.current = new Map(batch.map((entry) => [entry.file.name, entry]));
    setUnticked(new Set());
    const rows: BatchRow[] = [];
    for (const [index, entry] of batch.entries()) {
      guard.start();
      setPhase({ kind: "checking", current: index + 1, total: batch.length });
      rows.push(await checkEntry(entry));
      if (!guard.finish(true)) return;
    }
    guard.finish();
    setPhase({ kind: "checked", rows: assignBatchFolders(rows, taken, existingNames) });
  };

  const create = async () => {
    if (busy || phase.kind !== "checked") return;
    const rows = phase.rows;
    const creatable = tickedRows(rows, unticked);
    stopRequested.current = false;
    const outcomes = await createTickedSites({ rows, creatable, guard, setPhase, stopRequested, entries: entries.current, onCreated });
    if (!outcomes) return;
    guard.finish();
    setStopping(false);
    setPhase({ kind: "finished", rows, outcomes, stopped: wasStopped(outcomes.length, creatable.length) });
  };

  const rows = phase.kind === "checked" || phase.kind === "creating" || phase.kind === "finished" ? phase.rows : [];
  return {
    phase,
    busy,
    status: batchStatus(phase, stopping, unticked),
    check,
    create,
    close,
    reset,
    unticked,
    toggle,
    /** The sites «Δημιουργία N ιστοτόπων» would make: the creatable rows still ticked. */
    creatableCount: phase.kind === "checked" ? tickedRows(rows, unticked).length : 0,
    checked: rows.length > 0,
    finished: phase.kind === "finished",
  };
}

/** One row's status cell: its outcome once tried, else what the check decided (`stopped`: the run ended before this row). */
function StatusCell({ row, outcome, stopped, ticked }: { row: BatchRow; outcome: BatchOutcome | undefined; stopped: boolean; ticked: boolean }) {
  if (outcome) {
    return (
      <>
        <span className="cp-qs-severity">{ui(outcome.ok ? BATCH_CREATED : BATCH_FAILED)}</span>
        {outcome.ok ? null : outcome.message}
      </>
    );
  }
  if (isCreatable(row) && !ticked) {
    return (
      <>
        <span className="cp-qs-severity">{ui(BATCH_SKIPPED)}</span>
        {ui(BATCH_UNTICKED)}
      </>
    );
  }
  if (isCreatable(row) && stopped) {
    return (
      <>
        <span className="cp-qs-severity">{ui(BATCH_SKIPPED)}</span>
        {ui(BATCH_NOT_MADE)}
      </>
    );
  }
  if (isCreatable(row)) {
    return (
      <>
        <span className="cp-qs-severity">{ui(BATCH_WILL_CREATE)}</span>
        {row.warnings.map((warning) => (
          <div key={warning}>{warning}</div>
        ))}
      </>
    );
  }
  return (
    <>
      <span className="cp-qs-severity">{ui(BATCH_SKIPPED)}</span>
      {row.problems.map((problem) => (
        <div key={problem}>{problem}</div>
      ))}
    </>
  );
}

/** The list of the folder's files with what each would make or did make; a made site's folder name opens its editor. */
export function BatchTable({ phase, unticked = new Set(), onToggle }: { phase: BatchPhase; unticked?: ReadonlySet<string>; onToggle?: (fileName: string) => void }) {
  if (phase.kind !== "checked" && phase.kind !== "creating" && phase.kind !== "finished") return null;
  const outcomes = new Map((phase.kind === "finished" ? phase.outcomes : []).map((outcome) => [outcome.fileName, outcome]));
  return (
    <section className="cp-qs-block">
      <h3 className="cp-qs-step">{ui("Τι βρέθηκε")}</h3>
      <table className="cp-qs-table">
        <thead>
          <tr>
            <th scope="col">{ui(BATCH_COLUMN_TICK)}</th>
            <th scope="col">{ui(BATCH_COLUMN_FILE)}</th>
            <th scope="col">{ui("Ιατρός")}</th>
            <th scope="col">{ui("Όνομα φακέλου")}</th>
            <th scope="col">{ui(BATCH_COLUMN_STATUS)}</th>
          </tr>
        </thead>
        <tbody>
          {phase.rows.map((row) => {
            const outcome = outcomes.get(row.fileName);
            return (
              <tr key={row.fileName}>
                <td>
                  {isCreatable(row) ? (
                    <input
                      type="checkbox"
                      className="cp-qs-tick"
                      checked={!unticked.has(row.fileName)}
                      disabled={phase.kind !== "checked"}
                      aria-label={ui("Δημιουργία του {file}", { file: row.fileName })}
                      onChange={() => onToggle?.(row.fileName)}
                    />
                  ) : null}
                </td>
                <th scope="row">{row.fileName}</th>
                <td>{row.doctorName}</td>
                <td>{outcome?.ok ? <a href={outcome.editorUrl}>{row.folder}</a> : row.folder}</td>
                <td>
                  <StatusCell row={row} outcome={outcome} stopped={phase.kind === "finished" && phase.stopped} ticked={!unticked.has(row.fileName)} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
