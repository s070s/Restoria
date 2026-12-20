"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { Dialog } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { ui, uiLanguage } from "@/lib/ui-text";
import {
  appliedOutcome,
  CANNOT_IMPORT,
  CHOOSE_FILE_FIRST,
  clearKeys,
  DEFAULT_FORMAT,
  diffRowId,
  diffIsEmpty,
  emptiedGroups,
  exportableSites,
  fieldTitle,
  startAutoCheck,
  updatableSites,
  warningsOf,
  type SiteChoice,
} from "../lib/quickstart-copy";
import type { DiffField, PlaceChange, QuickstartDiff, QuickstartFormat, QuickstartProblem, QuickstartUpload } from "../lib/quickstart-types";
import { exportRequest, updateApplyRequest, updatePreviewRequest, type QuickstartResult } from "./quickstart-api";
import { FormatFields, isNothing, PickedFilesField, ProblemsList, QuickstartStyles, RefusalHelp, StatusLine, uploadOf, useChosenFiles, type ChosenState } from "./quickstart-dialogs";
import { useRequestGuard } from "./site-dialogs";

/**
 * The quick-start file's dialogs of one site (RS-QUICKSTART-FILE, Stream D, plan §6.2): «Εξαγωγή αρχείου γρήγορης έναρξης…»
 * and «Ενημέρωση από αρχείο γρήγορης έναρξης…» (the update). The row menu fixes the site; Ctrl K opens them with a «Ιστότοπος»
 * choice. The update is always checked first: «Έλεγχος αρχείου» shows what would change, and only «Εφαρμογή» saves,
 * as one new version the Owner can undo from «Ιστορικό εκδόσεων…».
 */

const EXPORT_DIALOG_TITLE = "Εξαγωγή αρχείου γρήγορης έναρξης";
const UPDATE_DIALOG_TITLE = "Ενημέρωση από αρχείο γρήγορης έναρξης";
const APPLIED_SENTENCE = "Οι αλλαγές αποθηκεύτηκαν ως νέα έκδοση. Αναίρεση από το «Ιστορικό εκδόσεων…».";
const NOTHING_TO_CHANGE_SENTENCE = "Το αρχείο δεν αλλάζει τίποτα.";

/** The «Ιστότοπος» choice of a dialog Ctrl K opened; the row menu passes the site and no choice is drawn. */
function SiteSelect({ id, sites, value, onChange, disabled }: { id: string; sites: readonly SiteChoice[]; value: string; onChange: (slug: string) => void; disabled: boolean }) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={`${id}-site`} className="admin-dialog-label">
        {ui("Ιστότοπος")}
      </label>
      <select id={`${id}-site`} className={`admin-dialog-input ${fieldSizeClass("", "select")}`} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        {sites.map((site) => (
          <option key={site.slug} value={site.slug}>
            {site.displayName}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The site a dialog works on: the one the row menu named, else the choice's value (the first one that may be served). */
function useTargetSite(fixed: SiteChoice | null, choices: readonly SiteChoice[]) {
  const [picked, setPicked] = useState<string | null>(null);
  const slug = fixed?.slug ?? picked ?? choices[0]?.slug ?? "";
  return { slug, setPicked, showSelect: fixed === null };
}

// ---- export ----
/** «Εξαγωγή αρχείου γρήγορης έναρξης…»: a site's data as a quick-start file; a linked read-only site may be exported too. */
export function QuickstartExportDialog({ open, sites, site, onClose }: { open: boolean; sites: readonly SiteChoice[]; site: SiteChoice | null; onClose: () => void }) {
  const id = useId();
  const guard = useRequestGuard(onClose);
  const choices = exportableSites(sites);
  const target = useTargetSite(site, choices);
  const [format, setFormat] = useState<QuickstartFormat>(DEFAULT_FORMAT);
  const [state, setState] = useState<{ kind: "idle" | "working" | "done" } | { kind: "failed"; message: string }>({ kind: "idle" });
  const busy = state.kind === "working";

  const run = async () => {
    if (busy || !target.slug) return;
    guard.start();
    setState({ kind: "working" });
    const result = await exportRequest(target.slug, { format, labels: uiLanguage() });
    if (!guard.finish()) return;
    setState(result.ok ? { kind: "done" } : { kind: "failed", message: result.message });
  };

  const statusText = busy ? ui("Φτιάχνεται το αρχείο…") : state.kind === "done" ? ui("Το αρχείο κατέβηκε.") : "";
  return (
    <Dialog
      open={open}
      lightDismiss={false}
      title={EXPORT_DIALOG_TITLE}
      description={site ? ui("Κατεβάζει τα στοιχεία του ιστότοπου «{name}» σε αρχείο γρήγορης έναρξης.", { name: site.displayName }) : "Κατεβάζει τα στοιχεία ενός ιστότοπου σε αρχείο γρήγορης έναρξης."}
      onClose={guard.close}
    >
      <QuickstartStyles />
      <div aria-busy={busy}>
        {target.showSelect ? <SiteSelect id={id} sites={choices} value={target.slug} onChange={target.setPicked} disabled={busy} /> : null}
        <FormatFields id={id} format={format} onFormat={setFormat} disabled={busy} />
        <StatusLine text={statusText} busy={busy} />
        {state.kind === "failed" ? (
          <p className="admin-dialog-error" role="alert">
            {state.message}
          </p>
        ) : null}
        <div className="admin-dialog-actions">
          <button type="button" className="admin-dialog-button" disabled={busy} onClick={guard.close}>
            {ui("Κλείσιμο")}
          </button>
          <button type="button" className="admin-dialog-button admin-dialog-primary" disabled={busy || !target.slug} onClick={() => void run()}>
            {ui("Εξαγωγή")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

// ---- update ----
type UpdatePhase =
  | { kind: "pick" }
  | { kind: "checking" }
  | { kind: "refused"; message: string; problems: readonly QuickstartProblem[] }
  | { kind: "review"; diff: QuickstartDiff }
  | { kind: "applying"; diff: QuickstartDiff }
  | { kind: "stale"; message: string }
  | { kind: "applied"; warnings: readonly QuickstartProblem[] }
  | { kind: "nothing" }
  | { kind: "error"; message: string };

function FieldTable({ caption, fields, withBefore }: { caption: string; fields: readonly DiffField[]; withBefore: boolean }) {
  if (fields.length === 0) return null;
  return (
    <section className="cp-qs-block">
      <h3 className="cp-qs-step">{ui(caption)}</h3>
      <table className="cp-qs-table">
        <thead>
          <tr>
            <th scope="col">{ui("Στοιχείο")}</th>
            {withBefore ? <th scope="col">{ui("Πριν")}</th> : null}
            <th scope="col">{withBefore ? ui("Μετά") : ui("Τιμή")}</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((field) => (
            <tr key={diffRowId(field)}>
              <th scope="row">{fieldTitle(field)}</th>
              {withBefore ? <td>{field.before}</td> : null}
              <td>{field.after}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function PlaceList({ heading, places }: { heading: string; places: readonly PlaceChange[] }) {
  if (places.length === 0) return null;
  return (
    <section>
      <h3 className="cp-qs-step">{ui(heading)}</h3>
      <ul>
        {places.map((place) => (
          <li key={`${place.page}-${place.sectionType ?? ""}-${place.label}`}>{place.label}</li>
        ))}
      </ul>
    </section>
  );
}

/**
 * «Κενά στο αρχείο»: what the file leaves empty while the site has a value; «Διαγραφή» once per field (its languages
 * share one tick, the key), off by default. The row's title is the tick's label.
 */
function EmptiedTable({ id, emptied, ticked, onTick, disabled }: { id: string; emptied: readonly DiffField[]; ticked: ReadonlySet<string>; onTick: (keys: readonly string[], on: boolean) => void; disabled: boolean }) {
  if (emptied.length === 0) return null;
  const groups = emptiedGroups(emptied);
  const allKeys = groups.map((group) => group.key);
  const allTicked = allKeys.every((key) => ticked.has(key));
  return (
    <section className="cp-qs-block">
      <h3 className="cp-qs-step">{ui("Κενά στο αρχείο")}</h3>
      <p className="admin-dialog-hint">{ui("Αν δεν επιλέξετε «Διαγραφή», η τιμή μένει όπως είναι στον ιστότοπο.")}</p>
      <label className="cp-qs-choice">
        <input type="checkbox" className="cp-qs-tick" checked={allTicked} disabled={disabled} onChange={(event) => onTick(allKeys, event.target.checked)} />
        <span>{ui("Επιλογή όλων")}</span>
      </label>
      <table className="cp-qs-table">
        <thead>
          <tr>
            <th scope="col">{ui("Διαγραφή")}</th>
            <th scope="col">{ui("Στοιχείο")}</th>
            <th scope="col">{ui("Τιμή τώρα")}</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => {
            const tickId = `${id}-clear-${group.key}`;
            return (
              <tr key={group.key}>
                <td>
                  <input
                    id={tickId}
                    type="checkbox"
                    className="cp-qs-tick"
                    checked={ticked.has(group.key)}
                    disabled={disabled}
                    aria-label={ui("Διαγραφή: {label}", { label: group.title })}
                    onChange={(event) => onTick([group.key], event.target.checked)}
                  />
                </td>
                <th scope="row">
                  <label htmlFor={tickId}>{group.title}</label>
                </th>
                <td>
                  {group.values.map((value) => (
                    <div key={value}>{value}</div>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** The review of an update: every group of change as its own heading, with real tables. */
export function UpdateReview({ id, diff, ticked, onTick, disabled }: { id: string; diff: QuickstartDiff; ticked: ReadonlySet<string>; onTick: (keys: readonly string[], on: boolean) => void; disabled: boolean }) {
  return (
    <div>
      <FieldTable caption="Θα αλλάξουν" fields={diff.changed} withBefore />
      <FieldTable caption="Θα προστεθούν" fields={diff.added} withBefore={false} />
      <EmptiedTable id={id} emptied={diff.emptied} ticked={ticked} onTick={onTick} disabled={disabled} />
      <PlaceList heading="Θα προστεθούν σελίδες/ενότητες" places={diff.addedPlaces} />
      <PlaceList heading="Θα αφαιρεθούν σελίδες/ενότητες" places={diff.removedPlaces} />
      {diff.ignored.length > 0 ? (
        <section>
          <h3 className="cp-qs-step">{ui("Δεν αλλάζουν από αρχείο")}</h3>
          <ul>
            {diff.ignored.map((item) => (
              <li key={item.key}>
                {item.label}: {item.reason}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {warningsOf(diff.warnings).length > 0 ? <ProblemsList problems={warningsOf(diff.warnings)} heading="Προειδοποιήσεις" /> : null}
    </div>
  );
}

const updateStatus = (phase: UpdatePhase): string => {
  if (phase.kind === "checking") return ui("Γίνεται έλεγχος του αρχείου…");
  // The check starts on the pick, with no button pressed: its end is said too (UXF2-B12-C review).
  if (phase.kind === "review") return ui("Το αρχείο ελέγχθηκε.");
  if (phase.kind === "applying") return ui("Αποθηκεύονται οι αλλαγές…");
  if (phase.kind === "applied") return ui(APPLIED_SENTENCE);
  if (phase.kind === "nothing") return ui(NOTHING_TO_CHANGE_SENTENCE);
  return "";
};

/** The refusal of a file: the sentence, what to fix and the help for it. */
function QuickstartUpdateDialogRefusal({ message, problems }: { message: string; problems: readonly QuickstartProblem[] }) {
  return (
    <>
      <p className="admin-dialog-error" role="alert">
        {problems.length > 0 ? ui(CANNOT_IMPORT) : message}
      </p>
      <ProblemsList problems={problems} heading="Τι πρέπει να διορθωθεί" focusFirst />
      <RefusalHelp problems={problems} />
    </>
  );
}

/** A stale answer: the sentence and «Έλεγχος ξανά». */
function QuickstartUpdateDialogStale({ message, onCheckAgain }: { message: string; onCheckAgain: () => unknown }) {
  return (
    <div role="alert">
      <p className="admin-dialog-error">{message}</p>
      <button type="button" className="admin-dialog-button" onClick={onCheckAgain}>
        {ui("Έλεγχος ξανά")}
      </button>
    </div>
  );
}

interface QuickstartUpdateDialogActionsProps {
  finished: boolean;
  busy: boolean;
  closeButton: RefObject<HTMLButtonElement | null>;
  onClose: () => unknown;
  /** The check could not run: «Έλεγχος αρχείου» is offered. */
  retryable: boolean;
  retryDisabled: boolean;
  onRetry: () => unknown;
  reviewing: boolean;
  onApply: () => unknown;
}

/** The buttons: close or cancel, the retry of a check that could not run, and «Εφαρμογή» while a review shows. */
function QuickstartUpdateDialogActions({ finished, busy, closeButton, onClose, retryable, retryDisabled, onRetry, reviewing, onApply }: QuickstartUpdateDialogActionsProps) {
  return (
    <div className="admin-dialog-actions">
      <button ref={closeButton} type="button" className={finished ? "admin-dialog-button" : "admin-dialog-button admin-dialog-quiet"} disabled={busy} onClick={onClose}>
        {ui(finished ? "Κλείσιμο" : "Άκυρο")}
      </button>
      {/* A check that could not run (no answer from the server) is retried here; a picked file is checked by itself. */}
      {retryable ? (
        <button type="button" className="admin-dialog-button admin-dialog-primary" disabled={retryDisabled} onClick={onRetry}>
          {ui("Έλεγχος αρχείου")}
        </button>
      ) : null}
      {reviewing ? (
        <button type="button" className="admin-dialog-button admin-dialog-primary" disabled={busy} onClick={onApply}>
          {ui("Εφαρμογή")}
        </button>
      ) : null}
    </div>
  );
}

/** «Ενημέρωση από αρχείο γρήγορης έναρξης…»: check, review, then «Εφαρμογή» as one new version. */
export function QuickstartUpdateDialog({
  open,
  sites,
  site,
  onClose,
  onApplied,
}: {
  open: boolean;
  sites: readonly SiteChoice[];
  site: SiteChoice | null;
  onClose: () => void;
  /** The version is saved: the dashboard reads its lists again. */
  onApplied?: (slug: string) => void;
}) {
  const id = useId();
  const guard = useRequestGuard(onClose);
  const choices = updatableSites(sites);
  const target = useTargetSite(site, choices);
  const { chosen, setChosen, arranged, ready } = useChosenFiles();
  const [phase, setPhase] = useState<UpdatePhase>({ kind: "pick" });
  const [upload, setUpload] = useState<QuickstartUpload | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const busy = phase.kind === "checking" || phase.kind === "applying";

  /** A picked file is checked by itself, once per pick, as in the import dialog (UXF2-B12-C, B2-14); a changed site asks for a new check. */
  const lastCheckedPick = useRef<ChosenState | null>(null);

  const tick = (keys: readonly string[], on: boolean) => {
    const next = new Set(ticked);
    for (const key of keys) {
      if (on) next.add(key);
      else next.delete(key);
    }
    setTicked(next);
  };

  /** The check of a read file: `built` is what the file reading answered (a file that cannot be read is its refusal). */
  const preview = async (built: QuickstartResult<QuickstartUpload>) => {
    setTicked(new Set());
    const result = built.ok ? await updatePreviewRequest(target.slug, built.value) : built;
    if (!guard.finish()) return;
    if (!result.ok) return setPhase({ kind: "refused", message: result.message, problems: result.problems });
    setPhase(result.value.empty || diffIsEmpty(result.value.diff) ? { kind: "nothing" } : { kind: "review", diff: result.value.diff });
  };

  const check = async () => {
    const built = uploadOf(arranged);
    if (!built || busy || !target.slug) return;
    // The busy state starts before the file is read, as in the import dialog.
    guard.start();
    setPhase({ kind: "checking" });
    const read = await built;
    setUpload(read.ok ? read.value : null);
    await preview(read);
  };

  /** «Έλεγχος ξανά» after a stale answer: the same file, read again from memory. */
  const checkAgain = async () => {
    if (!upload) return;
    guard.start();
    setPhase({ kind: "checking" });
    await preview({ ok: true, value: upload });
  };

  const apply = async () => {
    if (phase.kind !== "review" || !upload) return;
    const { diff } = phase;
    guard.start();
    setPhase({ kind: "applying", diff });
    const result = await updateApplyRequest(target.slug, upload, diff.base, clearKeys(diff.emptied, ticked));
    if (!guard.finish()) return;
    if (result.ok) {
      // `nothing_to_change` is an ok answer with no revision: the existing «Το αρχείο δεν αλλάζει τίποτα.» state, no new version.
      const outcome = appliedOutcome(result.value);
      setPhase(outcome === "applied" ? { kind: "applied", warnings: "warnings" in result.value ? (result.value.warnings ?? []) : [] } : { kind: "nothing" });
      onApplied?.(target.slug);
      return;
    }
    if (result.code === "stale") return setPhase({ kind: "stale", message: result.message });
    setPhase({ kind: "error", message: result.message });
  };

  useEffect(() => {
    startAutoCheck({ ready: ready && Boolean(target.slug), isBatch: false, busy, chosen }, lastCheckedPick, () => void check());
  });

  const chooseSite = (slug: string) => {
    target.setPicked(slug);
    // The file was checked against the other site: check it again against this one.
    lastCheckedPick.current = null;
    setPhase({ kind: "pick" });
  };

  const reviewDiff = phase.kind === "review" || phase.kind === "applying" ? phase.diff : null;
  const reviewing = reviewDiff !== null;
  const finished = phase.kind === "applied" || phase.kind === "nothing";
  // The button that applied is gone: «Κλείσιμο» takes the focus, so a keyboard user is not left on the page behind.
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (finished) closeButton.current?.focus();
  }, [finished]);
  // The picker was disabled during the check, so the focus was lost: a new review takes it, once per check.
  const reviewStart = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reviewDiff) reviewStart.current?.focus();
  }, [reviewDiff]);
  return (
    <Dialog
      open={open}
      lightDismiss={false}
      title={UPDATE_DIALOG_TITLE}
      description={site ? ui("Ενημερώνει τον ιστότοπο «{name}» από ένα αρχείο γρήγορης έναρξης. Πρώτα δείχνει τι θα αλλάξει.", { name: site.displayName }) : "Ενημερώνει έναν ιστότοπο από ένα αρχείο γρήγορης έναρξης. Πρώτα δείχνει τι θα αλλάξει."}
      onClose={guard.close}
      wide
    >
      <QuickstartStyles />
      <div aria-busy={busy}>
        {target.showSelect ? <SiteSelect id={id} sites={choices} value={target.slug} onChange={chooseSite} disabled={busy || reviewing || finished} /> : null}
        <h3 className="cp-qs-step">{ui("Επιλέξτε το αρχείο")}</h3>
        <PickedFilesField
          id={id}
          chosen={chosen}
          arranged={arranged}
          onChange={(next) => {
            setChosen(next);
            setPhase({ kind: "pick" });
          }}
          disabled={busy}
        />
        {isNothing(chosen) && phase.kind === "pick" ? <p className="admin-dialog-hint">{ui(CHOOSE_FILE_FIRST)}</p> : null}
        <StatusLine text={updateStatus(phase)} busy={busy} />
        {phase.kind === "refused" ? <QuickstartUpdateDialogRefusal message={phase.message} problems={phase.problems} /> : null}
        {reviewDiff ? (
          <div ref={reviewStart} tabIndex={-1}>
            <UpdateReview id={id} diff={reviewDiff} ticked={ticked} onTick={tick} disabled={busy} />
          </div>
        ) : null}
        {phase.kind === "applied" ? <ProblemsList problems={warningsOf(phase.warnings)} heading="Προειδοποιήσεις" /> : null}
        {phase.kind === "stale" ? <QuickstartUpdateDialogStale message={phase.message} onCheckAgain={() => void checkAgain()} /> : null}
        {phase.kind === "error" ? (
          <p className="admin-dialog-error cp-form-alert" role="alert">
            {phase.message}
          </p>
        ) : null}
        <QuickstartUpdateDialogActions
          finished={finished}
          busy={busy}
          closeButton={closeButton}
          onClose={guard.close}
          retryable={phase.kind === "refused" && phase.problems.length === 0}
          retryDisabled={busy || !ready || !target.slug}
          onRetry={() => void check()}
          reviewing={reviewing}
          onApply={() => void apply()}
        />
      </div>
    </Dialog>
  );
}
