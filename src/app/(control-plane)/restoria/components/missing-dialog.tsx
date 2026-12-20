"use client";

import { useCallback, useContext, useEffect, useRef, useState, type RefCallback, type RefObject } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { BOTTOM_SHEET_HEIGHT, NARROW_QUERY, Z_LAYERS } from "@/lib/admin-layout";
import { ui } from "@/lib/ui-text";
import { editorFieldUrl } from "../lib/editor-field-url";
import {
  blockingRows,
  findingsWithoutFields,
  groupMissingRows,
  MISSING_STATE_WORDS,
  missingCount,
  missingNextStep,
  missingRows,
  MISSING_TITLE,
  nextMissingRow,
  pathKey,
  settingsStepFirst,
  PLACE_SEPARATOR,
  testBlockingCount,
  testBlockingRows,
  TEST_INDEXABLE_ID,
  type ClearablePart,
  type MissingEditor,
  type MissingFinding,
  type MissingGroup,
  type MissingReport,
  type MissingRow,
} from "../lib/missing-copy";
import { EVERY_PUBLISH_NEEDS_SETTINGS as SETTINGS_STEP, GO_TO_FIELD_LABEL, RETRY_READ_LABEL, SETTINGS_LABEL, TEST_PUBLISH_COMMAND_LABEL } from "../lib/publish-copy";
import { FieldGo } from "./leftover-list";
import { missingRequest, settingsRequest } from "./publish-api";
import type { ApiResultWithBody } from "./site-api";
import type { SecretsStatus } from "../publish/secrets";
import { type PublishSite, CANCEL, CLOSE, SettingsForMessages, SettingsOpenerContext } from "./publish-dialog-parts";
import { PUBLISH_DIALOG_STYLES } from "./publish-dialog-styles";

/**
 * «Τι λείπει πριν τη δημοσίευση» (RS-UX-FIX-04, UX-021; UXF-12): the pre-publish checks as one list, read from the site's
 * files with no publishing key saved. What stops a real publish first, then what only warns; the fields grouped by the
 * place the Owner edits them, each with its «Μετάβαση». In the editor «Μετάβαση» opens the field in place and the list
 * stays as a docked bar (`MissingDock`); on the dashboard it is a link that opens the editor at the field
 * (`editorFieldUrl`). A site made from a client file offers «Άδειασμα όλων» for the example's CV, credentials and the
 * like (`ClearOffer`). The task bar's badge, Ctrl K and the handover guide open it.
 */

const BLOCKING_HEADING = "Σταματούν τη δημοσίευση";
const WARNINGS_HEADING = "Προειδοποιήσεις (η δημοσίευση προχωρά)";
/** Said once under the heading, not once per check. */
const BLOCKING_SENTENCE = "Η «Δημοσίευση» δεν προχωρά μέχρι να διορθωθούν τα παρακάτω.";
/** What the reasons of each group are called: the blocking ones say why the publish stops, the warnings what they mean. */
const WHY_BLOCKING = "Γιατί σταματά;";
const WHY_WARNINGS = "Τι σημαίνουν;";
// Not «όλους τους ελέγχους»: the engine's version is checked by «Δημοσίευση» alone (it needs git, this list reads files only).
const NOTHING_MISSING = "Δεν λείπει τίποτα στο περιεχόμενο και τα αρχεία του ιστότοπου. Η «Δημοσίευση» ελέγχει επιπλέον την έκδοση της μηχανής του ιστότοπου.";

/** A row inside its page's group does not repeat the page: «Αρχική → 1. Κεντρική εικόνα → Τίτλος» reads «1. Κεντρική εικόνα → Τίτλος». */
function rowLabel(row: MissingRow): string {
  const pagePrefix = row.page === undefined ? null : `${row.page}${PLACE_SEPARATOR}`;
  return pagePrefix !== null && row.label.startsWith(pagePrefix) ? row.label.slice(pagePrefix.length) : row.label;
}

/** «Μετάβαση» to one field: a button that opens it in place in the editor, a link to the editor's address on the dashboard. */
function GoControl({ slug, row, editor }: { slug: string; row: MissingRow; editor?: MissingEditor }) {
  if (editor) return <FieldGo className="cp-go" slug={slug} path={row.path} where={row.label} editor={editor} />;
  return (
    <a className="cp-go" href={editorFieldUrl(slug, row.path)} aria-label={ui("Μετάβαση: {where}", { where: ui(row.label) })}>
      {ui(GO_TO_FIELD_LABEL)}
    </a>
  );
}

function GroupRows({ slug, group, editor }: { slug: string; group: MissingGroup; editor?: MissingEditor }) {
  return (
    <section>
      <h4 className="cp-missing-group">{group.heading}</h4>
      <ul className="cp-missing-rows">
        {group.rows.map((row) => (
          <li key={pathKey(row.path)}>
            <span>{ui(rowLabel(row))}</span>
            {row.state === undefined ? null : <span className="cp-missing-state">{ui(MISSING_STATE_WORDS[row.state])}</span>}
            <GoControl slug={slug} row={row} editor={editor} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A finding that names no field (a missing file, a font): its sentence, then its items, as the refused publish lists them. */
function FindingWithoutFields({ finding }: { finding: MissingFinding }) {
  return (
    <li className="cp-missing-finding">
      <p className="admin-dialog-text">{ui(finding.message)}</p>
      {finding.items.length > 0 ? (
        <ul className="cp-field-links">
          {finding.items.map((item, index) => (
            <li key={`${index}-${item}`}>{item}</li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** What each check that names fields says, once each and out of the way: the rows are what the Owner works through. */
function WhyChecks({ findings, summary }: { findings: readonly MissingFinding[]; summary: string }) {
  const messages = [...new Set(findings.filter((finding) => finding.fields.length > 0).map((finding) => ui(finding.message)))];
  if (messages.length === 0) return null;
  return (
    <details className="cp-missing-why">
      <summary>{ui(summary)}</summary>
      {messages.map((message) => (
        <p key={message} className="admin-dialog-text">
          {message}
        </p>
      ))}
    </details>
  );
}

function FindingGroup({
  slug,
  heading,
  findings,
  sentence,
  whySummary,
  editor,
}: {
  slug: string;
  heading: string;
  findings: readonly MissingFinding[];
  sentence?: string;
  whySummary: string;
  editor?: MissingEditor;
}) {
  if (findings.length === 0) return null;
  const groups = groupMissingRows(missingRows(findings));
  return (
    <section>
      <h3 className="cp-missing-heading">{ui(heading)}</h3>
      {sentence ? <p className="admin-dialog-text">{ui(sentence)}</p> : null}
      {groups.map((group) => (
        <GroupRows key={group.key} slug={slug} group={group} editor={editor} />
      ))}
      <ul className="cp-missing-list">
        {findingsWithoutFields(findings).map((finding) => (
          <FindingWithoutFields key={finding.id} finding={finding} />
        ))}
      </ul>
      <WhyChecks findings={findings} summary={whySummary} />
    </section>
  );
}

/** The list itself, for the dialog and for a node test. */
export function MissingList({ slug, report, editor }: { slug: string; report: MissingReport; editor?: MissingEditor }) {
  if (report.blocking.length === 0 && report.warnings.length === 0) return <p className="admin-dialog-text">{ui(NOTHING_MISSING)}</p>;
  return (
    <>
      <FindingGroup slug={slug} heading={BLOCKING_HEADING} findings={report.blocking} sentence={BLOCKING_SENTENCE} whySummary={WHY_BLOCKING} editor={editor} />
      <FindingGroup slug={slug} heading={WARNINGS_HEADING} findings={report.warnings} whySummary={WHY_WARNINGS} editor={editor} />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// The next step (UXF2-B5-A, B5-01): the list never ends without a way on

const TEST_STEP = "Για να δοκιμάσετε τη δημοσίευση πριν συμπληρωθούν αυτά: «Δοκιμαστική δημοσίευση…». Τα στοιχεία του πελάτη φαίνονται τότε ως προειδοποιήσεις και ο ιστότοπος ανοίγει σε όποιον έχει τη διεύθυνσή του, αλλά δεν εμφανίζεται στο Google.";
const FIX_FIRST_STEP = "{count} από αυτά σταματούν και τη δοκιμαστική δημοσίευση. Ξεκινήστε από αυτά.";
const INDEXABLE_STEP = "Ο ιστότοπος είναι ανοιχτός στο Google, οπότε δεν γίνεται δοκιμαστική δημοσίευση· συμπληρώστε τα παραπάνω για την κανονική.";
const GO_TO_FIRST_LABEL = "Μετάβαση στο πρώτο";

/** «Μετάβαση στο πρώτο»: the first row that stops even a test publish, opened in place in the editor, or by the editor's address on the dashboard. */
function GoToFirst({ slug, report, editor }: { slug: string; report: MissingReport; editor?: MissingEditor }) {
  const first = testBlockingRows(report)[0];
  if (!first) return null;
  if (editor) {
    return (
      <button type="button" className="admin-dialog-button" onClick={() => editor.goTo(first.path)}>
        {ui(GO_TO_FIRST_LABEL)}
      </button>
    );
  }
  return (
    <a className="admin-dialog-button" href={editorFieldUrl(slug, first.path)}>
      {ui(GO_TO_FIRST_LABEL)}
    </a>
  );
}

/** Only the site being open to Google stops a test publish: filling in the rows above cannot help, so there is nothing to go to. */
function onlyIndexableStops(report: MissingReport): boolean {
  const blocking = report.test?.blocking ?? [];
  return blocking.length > 0 && blocking.every((finding) => finding.id === TEST_INDEXABLE_ID);
}

/**
 * What to do next, under the list: the settings when none are saved, a test publish when it would pass, else the rows that
 * stop even that. Nothing while the plain «Δημοσίευση» is the next step. `onSettings` is `null` where no dialog can open them.
 * `testHold`: why a publish may not start now (a hidden site, a problem that holds publishing back): said instead of the button.
 */
export function MissingNextStep({
  slug,
  report,
  settingsSaved,
  testHold = null,
  onTestPublish,
  onSettings,
  editor,
}: {
  slug: string;
  report: MissingReport;
  settingsSaved: boolean;
  testHold?: string | null;
  onTestPublish: () => void;
  onSettings: (() => void) | null;
  editor?: MissingEditor;
}) {
  const step = missingNextStep(report, settingsSaved);
  if (step === "none") return null;
  if (step === "settings") {
    return (
      <div className="cp-clear-box" data-next-step="settings">
        <p className="admin-dialog-text">{ui(SETTINGS_STEP)}</p>
        {onSettings ? (
          <button type="button" className="admin-dialog-button" onClick={onSettings}>
            {ui(SETTINGS_LABEL)}
          </button>
        ) : null}
      </div>
    );
  }
  if (step === "test" && testHold !== null) {
    return (
      <div className="cp-clear-box" data-next-step="held">
        <p className="admin-dialog-text">{ui(testHold)}</p>
      </div>
    );
  }
  if (step === "test") {
    return (
      <div className="cp-clear-box" data-next-step="test">
        <p className="admin-dialog-text">{ui(TEST_STEP)}</p>
        <button type="button" className="admin-dialog-button" onClick={onTestPublish}>
          {ui(TEST_PUBLISH_COMMAND_LABEL)}
        </button>
      </div>
    );
  }
  if (onlyIndexableStops(report)) {
    return (
      <div className="cp-clear-box" data-next-step="fixFirst">
        <p className="admin-dialog-text">{ui(INDEXABLE_STEP)}</p>
      </div>
    );
  }
  return (
    <div className="cp-clear-box" data-next-step="fixFirst">
      <p className="admin-dialog-text">{ui(FIX_FIRST_STEP, { count: testBlockingCount(report) })}</p>
      <GoToFirst slug={slug} report={report} editor={editor} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// «Άδειασμα όλων»: the example's leftovers emptied at once

const CLEAR_HEADING = "Στοιχεία του παραδείγματος";
const CLEAR_INTRO = "Ο ιστότοπος κρατά ακόμη στοιχεία του παραδείγματος. Αν τα αδειάσετε, οι ενότητες που μένουν χωρίς στοιχεία κρύβονται από τον ιστότοπο.";
const CLEAR_ALL = "Άδειασμα όλων";
const CLEAR_ASK_TITLE = "Να αδειάσουν όλα τα στοιχεία του παραδείγματος;";
const CLEAR_ASK_LIST = "Θα αδειάσουν:";
const CLEAR_ASK_KEPT = "Ό,τι έχετε αλλάξει εσείς δεν αγγίζεται. Μπορείτε να τα φέρετε πίσω με «Αναίρεση» ή Ctrl+Z.";
const CLEAR_DONE = "Άδειασαν {count} στοιχεία. Η «Αναίρεση» τα φέρνει πίσω.";
const CLEAR_NONE = "Δεν άδειασε τίποτα: τα στοιχεία έχουν ήδη αλλάξει.";
const CLEAR_UNDONE = "Τα στοιχεία επανήλθαν.";
const UNDO = "Αναίρεση";

/**
 * Where the offer is: not asked yet (`undone`: it is back after «Αναίρεση»), asked once (what will go is listed), or
 * answered.
 */
export type ClearPhase = { step: "offer"; undone?: boolean } | { step: "ask" } | { step: "done"; cleared: number };

/** Marks the element that takes the focus after a step of the offer (`shouldFocusClearTarget`); tests and the e2e read it. */
const CLEAR_FOCUS = "data-clear-focus";

/**
 * Whether the focus moves after the offer went from `previous` to `next`. Every step replaces the button that was
 * pressed (its box is swapped for the next one), so the focus would fall to the page: it goes to the element that now
 * stands there (the question's «Άκυρο», the answer, «Άδειασμα όλων» again). Not when the dialog opens (`previous` is
 * `null`): the dialog's own first focus rule runs then.
 */
export function shouldFocusClearTarget(previous: ClearPhase | null, next: ClearPhase): boolean {
  return previous !== null && previous.step !== next.step;
}

/** Moves the focus to the element of the new box that carries it (`CLEAR_FOCUS`). */
type TakeFocus = RefCallback<HTMLElement>;

const CLEAR_TARGET = { [CLEAR_FOCUS]: "" };

function ClearOfferDone({ cleared, onUndo, takeFocus }: { cleared: number; onUndo: () => unknown; takeFocus: TakeFocus }) {
  return (
    <div className="cp-clear-box" role="status" tabIndex={-1} ref={takeFocus} {...CLEAR_TARGET}>
      <p className="admin-dialog-text">{cleared === 0 ? ui(CLEAR_NONE) : ui(CLEAR_DONE, { count: cleared })}</p>
      {cleared > 0 ? (
        <button type="button" className="admin-dialog-button" onClick={onUndo}>
          {ui(UNDO)}
        </button>
      ) : null}
    </div>
  );
}

function ClearOfferUndoneNotice({ takeFocus }: { takeFocus: TakeFocus }) {
  return (
    <p className="admin-dialog-text cp-clear-box" role="status" tabIndex={-1} ref={takeFocus} {...CLEAR_TARGET}>
      {ui(CLEAR_UNDONE)}
    </p>
  );
}

function ClearOfferAsk({ parts, onCancel, onConfirm, takeFocus }: { parts: readonly ClearablePart[]; onCancel: () => unknown; onConfirm: () => unknown; takeFocus: TakeFocus }) {
  return (
    <div className="cp-clear-box" role="group" aria-label={ui(CLEAR_ASK_TITLE)}>
      <h3 className="cp-missing-heading">{ui(CLEAR_ASK_TITLE)}</h3>
      <p className="admin-dialog-text">{ui(CLEAR_ASK_LIST)}</p>
      <ul className="cp-field-links">
        {parts.map((part) => (
          <li key={pathKey(part.path)}>{ui(part.label)}</li>
        ))}
      </ul>
      <p className="admin-dialog-text">{ui(CLEAR_ASK_KEPT)}</p>
      <div className="admin-dialog-actions">
        <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onCancel} ref={takeFocus} {...{ [AUTOFOCUS]: "" }} {...CLEAR_TARGET}>
          {ui(CANCEL)}
        </button>
        <button type="button" className="admin-dialog-button admin-dialog-danger" onClick={onConfirm}>
          {ui("Άδειασμα")}
        </button>
      </div>
    </div>
  );
}

function ClearOfferStart({ onAsk, undone, takeFocus }: { onAsk: () => unknown; undone: boolean; takeFocus: TakeFocus }) {
  return (
    <div className="cp-clear-box">
      <h3 className="cp-missing-heading">{ui(CLEAR_HEADING)}</h3>
      <p className="admin-dialog-text">{ui(CLEAR_INTRO)}</p>
      {/* After «Αναίρεση» the status line above is what the focus goes to; after «Άκυρο», this button. */}
      <button type="button" className="admin-dialog-button" onClick={onAsk} {...(undone ? {} : { ref: takeFocus, ...CLEAR_TARGET })}>
        {ui(CLEAR_ALL)}
      </button>
    </div>
  );
}

/**
 * The offer: what would be emptied, asked once with a clear verb button («Άδειασμα»), and afterwards «Αναίρεση». It
 * shows exactly the parts `applyExampleClear` will empty, never a count alone. After each step the focus goes to the
 * element marked `CLEAR_FOCUS` of the new box.
 */
export function ClearOffer({
  parts,
  phase,
  onAsk,
  onCancel,
  onConfirm,
  onUndo,
}: {
  parts: readonly ClearablePart[];
  phase: ClearPhase;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  onUndo: () => void;
}) {
  const focusTarget = useRef<HTMLElement | null>(null);
  const previous = useRef<ClearPhase | null>(null);
  const takeFocus = useCallback((element: HTMLElement | null) => {
    focusTarget.current = element;
  }, []);
  useEffect(() => {
    if (shouldFocusClearTarget(previous.current, phase)) focusTarget.current?.focus();
    previous.current = phase;
  }, [phase]);
  if (phase.step === "done") return <ClearOfferDone cleared={phase.cleared} onUndo={onUndo} takeFocus={takeFocus} />;
  const undone = phase.step === "offer" && phase.undone === true;
  const undoneNotice = undone ? <ClearOfferUndoneNotice takeFocus={takeFocus} /> : null;
  if (phase.step === "ask") {
    if (parts.length === 0) return null;
    return <ClearOfferAsk parts={parts} onCancel={onCancel} onConfirm={onConfirm} takeFocus={takeFocus} />;
  }
  // One fragment whether the parts are read yet or not: the status line keeps its place (and the focus) when they arrive.
  return (
    <>
      {undoneNotice}
      {parts.length > 0 ? <ClearOfferStart onAsk={onAsk} undone={undone} takeFocus={takeFocus} /> : null}
    </>
  );
}

/** Whether the next step may take the settings as saved: unreadable ones count as saved, so a step still shows and the plan then says what is wrong (review R2). */
export function settingsSavedFrom(result: ApiResultWithBody<SecretsStatus>): boolean {
  return result.ok ? result.value.configured : true;
}

/** What the read said so far: the failure (with its settings link), or «Φόρτωση…» until the first answer. */
function MissingDialogStatus({ error, loaded }: { error: { message: string; code: string | null } | null; loaded: boolean }) {
  return (
    <>
      {error ? (
        <p className="admin-dialog-error cp-form-alert" role="alert">
          {ui(error.message)}
        </p>
      ) : null}
      <SettingsForMessages messages={[error?.message]} codes={[error?.code]} alone />
      <div role="status">{error || loaded ? null : <p className="admin-dialog-text">{ui("Φόρτωση…")}</p>}</div>
    </>
  );
}

function MissingDialogActions({
  showRetry,
  onRetry,
  closeButton,
  asking,
  onClose,
}: {
  showRetry: boolean;
  onRetry: () => unknown;
  closeButton: RefObject<HTMLButtonElement | null>;
  asking: boolean;
  onClose: () => unknown;
}) {
  return (
    <div className="admin-dialog-actions">
      {/* The first read failed: nothing else can be done here, so it can be tried again (UXF3-N, C3-15). */}
      {showRetry ? (
        <button type="button" className="admin-dialog-button" onClick={onRetry}>
          {ui(RETRY_READ_LABEL)}
        </button>
      ) : null}
      <button ref={closeButton} type="button" className="admin-dialog-button admin-dialog-primary" onClick={onClose} {...(asking ? {} : { [AUTOFOCUS]: "" })}>
        {ui(CLOSE)}
      </button>
    </div>
  );
}

export function MissingDialog({
  site,
  editor,
  testHold = null,
  onTestPublish,
  onClose,
}: {
  site: PublishSite;
  editor?: MissingEditor;
  /** Why a publish may not start now (`MissingNextStep`), or `null`. */
  testHold?: string | null;
  onTestPublish: () => void;
  onClose: () => void;
}) {
  const openSettings = useContext(SettingsOpenerContext);
  const [report, setReport] = useState<MissingReport | null>(null);
  /** Whether publish settings are saved on this computer: `null` until read (the next step waits for it). */
  const [settingsSaved, setSettingsSaved] = useState<boolean | null>(null);
  const [error, setError] = useState<{ message: string; code: string | null } | null>(null);
  const [clearPhase, setClearPhase] = useState<ClearPhase>({ step: "offer" });
  /** «Κλείσιμο», where the focus goes when «Δοκιμή ξανά» (pressed, so gone) reads again: never the page behind the dialog. */
  const closeButton = useRef<HTMLButtonElement>(null);
  const read = useCallback(
    () => missingRequest(site.slug).then((result) => (result.ok ? setReport(result.value) : setError({ message: result.message, code: result.code }))),
    [site.slug],
  );
  useEffect(() => {
    void read();
  }, [read]);
  useEffect(() => {
    void settingsRequest().then((result) => setSettingsSaved(settingsSavedFrom(result)));
  }, []);
  const parts = report?.clearable ?? [];
  const asking = clearPhase.step === "ask";
  async function clearAll() {
    if (!editor) return;
    const cleared = await editor.clear(parts);
    setClearPhase({ step: "done", cleared });
    await read();
  }
  async function undoClear() {
    if (!editor) return;
    await editor.undo();
    // The offer is back (the re-read list brings the parts again), with the status line that says so.
    setClearPhase({ step: "offer", undone: true });
    await read();
  }
  const nextStep =
    report && settingsSaved !== null ? (
      <MissingNextStep slug={site.slug} report={report} settingsSaved={settingsSaved} testHold={testHold} onTestPublish={onTestPublish} onSettings={openSettings} editor={editor} />
    ) : null;
  const settingsFirst = report ? settingsStepFirst(report, settingsSaved) : false;
  return (
    <Dialog
      open
      lightDismiss
      title={ui(MISSING_TITLE)}
      description={ui("Όσα σταματούν τη δημοσίευση του «{name}» και όσα χρειάζονται προσοχή.", { name: site.displayName })}
      onClose={onClose}
      wide
    >
      <style href="cp-publish-dialogs" precedence="default">
        {PUBLISH_DIALOG_STYLES}
      </style>
      <style href="cp-missing-dialog" precedence="default">
        {MISSING_STYLES}
      </style>
      <MissingDialogStatus error={error} loaded={report !== null} />
      {editor ? (
        <ClearOffer parts={parts} phase={clearPhase} onAsk={() => setClearPhase({ step: "ask" })} onCancel={() => setClearPhase({ step: "offer" })} onConfirm={() => void clearAll()} onUndo={() => void undoClear()} />
      ) : null}
      {/* The settings step comes first when it is the next one, so it shows without scrolling (AUD-01-j-001). */}
      {settingsFirst ? nextStep : null}
      {report ? <MissingList slug={site.slug} report={report} editor={editor} /> : null}
      {settingsFirst ? null : nextStep}
      <MissingDialogActions
        showRetry={Boolean(error && !report)}
        onRetry={() => {
          closeButton.current?.focus();
          setError(null);
          void read();
        }}
        closeButton={closeButton}
        asking={asking}
        onClose={onClose}
      />
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------
// The docked bar

const DOCK_LABEL = "Επόμενο που λείπει ({count})";
const NEXT = "Επόμενο";
const LIST = "Λίστα";

/**
 * What stays on screen after a «Μετάβαση» from the list: «Επόμενο που λείπει (n)» with «Επόμενο» (the next field of the
 * list, after the one the Owner is at) and «Λίστα» (the full list again). `n` follows the report the editor re-reads
 * after every save, so it goes down as fields are filled; at zero the bar is gone. `hidden`: a dialog is open over it;
 * the bar stays mounted, so «Λίστα» is still there for the dialog to give the focus back to when it closes.
 */
export function MissingDock({
  report,
  currentKey,
  hidden = false,
  onGo,
  onList,
  onClose,
}: {
  report: MissingReport | null;
  currentKey: string | null;
  hidden?: boolean;
  onGo: (row: MissingRow) => void;
  onList: () => void;
  onClose: () => void;
}) {
  if (!report) return null;
  const count = missingCount(report);
  if (count === 0) return null;
  const next = nextMissingRow(blockingRows(report), currentKey);
  return (
    <section className="cp-missing-dock" aria-label={ui(MISSING_TITLE)} hidden={hidden}>
      <style href="cp-missing-dock" precedence="default">
        {DOCK_STYLES}
      </style>
      <p className="cp-missing-dock-text" role="status">
        {ui(DOCK_LABEL, { count })}
      </p>
      {next ? (
        <button type="button" className="cp-missing-dock-button" onClick={() => onGo(next)}>
          {ui(NEXT)}
        </button>
      ) : null}
      <button type="button" className="cp-missing-dock-button" onClick={onList}>
        {ui(LIST)}
      </button>
      <button type="button" className="cp-missing-dock-button" onClick={onClose}>
        {ui(CLOSE)}
      </button>
    </section>
  );
}

/** The task bar's badge: what the focus goes to when the docked bar is closed (it stays when the bar goes). */
const MISSING_BADGE_SELECTOR = "[data-missing-badge]";

/** Puts the focus on the task bar's «Τι λείπει» badge (`root`: the document); `false` when there is none. */
export function focusMissingBadge(root: { querySelector(selector: string): { focus(): void } | null }): boolean {
  const badge = root.querySelector(MISSING_BADGE_SELECTOR);
  if (!badge) return false;
  badge.focus();
  return true;
}

export const MISSING_STYLES = `
.cp-missing-heading { margin: 0.75rem 0 0.4rem; font-size: 1rem; }
.cp-missing-group { margin: 0.6rem 0 0.25rem; font-size: 0.9rem; color: ${P.muted}; }
.cp-missing-list { list-style: none; margin: 0 0 0.75rem; padding: 0; display: grid; gap: 0.5rem; }
.cp-missing-list .cp-field-links { max-height: none; }
.cp-missing-rows { list-style: none; margin: 0 0 0.5rem; padding: 0; display: grid; gap: 0.25rem; }
.cp-missing-rows li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.25rem 0.75rem; padding: 0.15rem 0.5rem; border: 1px solid ${P.hairline}; border-radius: 6px; overflow-wrap: anywhere; }
/* The auto end margin keeps the word next to the label while «Μετάβαση» stays at the end of the row. */
.cp-missing-state { margin-inline-end: auto; font-size: 0.85rem; color: ${P.muted}; }
.cp-missing-why { margin: 0 0 0.75rem; font-size: 0.9rem; }
.cp-missing-why summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; gap: 0.4rem; list-style: none; font-weight: 600; }
.cp-missing-why summary::-webkit-details-marker { display: none; }
.cp-missing-why summary::before { content: ""; flex: none; width: 0.45rem; height: 0.45rem; margin: 0 0.15rem; border-right: 2px solid ${P.muted}; border-bottom: 2px solid ${P.muted}; transform: rotate(-45deg); transition: transform 120ms ease; }
.cp-missing-why[open] summary::before { transform: rotate(45deg); }
@media (prefers-reduced-motion: reduce) { .cp-missing-why summary::before { transition: none; } }
.cp-clear-box { margin: 0 0 0.75rem; padding: 0.5rem 0.75rem; border: 1px solid ${P.hairline}; border-radius: 8px; }
`;

export const DOCK_STYLES = `
.cp-missing-dock { position: fixed; left: 50%; bottom: 1rem; transform: translateX(-50%); z-index: ${Z_LAYERS.missingDock}; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; max-width: calc(100vw - 1rem); padding: 0.4rem 0.75rem; border: 1px solid ${P.hairline}; border-radius: 10px; background: ${P.surfaceAlt}; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2); }
.cp-missing-dock-text { margin: 0; font-weight: 600; }
.cp-missing-dock-button { min-height: 44px; padding: 0 0.75rem; border: 1px solid ${P.hairline}; border-radius: 8px; background: transparent; color: ${P.accentInk}; font: inherit; font-weight: 600; cursor: pointer; }
/* \`display: flex\` above would beat the hidden attribute: the bar stays mounted while a dialog is open, so the focus can come back to it. */
.cp-missing-dock[hidden] { display: none; }
/* On a narrow window the editing sheet is a bottom sheet: the bar stands above its top edge, never behind or over its fields. */
@media ${NARROW_QUERY} {
  body:has(.editor-inspector) .cp-missing-dock { bottom: calc(${BOTTOM_SHEET_HEIGHT} + 8px); }
}
/* A running tray fills the bottom of a phone: the bar stands above it (UXF2-B5-A; --kit-tray-h is the tray's measured height). */
@media (max-width: 767px) {
  body:has(.kit-tray) .cp-missing-dock { bottom: calc(var(--kit-tray-h, 7rem) + 16px + env(safe-area-inset-bottom)); }
  body:has(.kit-tray):has(.editor-inspector) .cp-missing-dock { bottom: calc(${BOTTOM_SHEET_HEIGHT} + var(--kit-tray-h, 7rem) + 16px); }
}
`;
