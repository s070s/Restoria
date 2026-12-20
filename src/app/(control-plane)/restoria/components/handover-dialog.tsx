"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { SPAM_CHECK_BUTTON_LABEL } from "@/lib/forms-turnstile";
import { ui } from "@/lib/ui-text";
import { NewTabNote } from "./new-tab-note";
import {
  handoverCommand,
  handoverComplete,
  HANDOVER_GROUP_LABELS,
  HANDOVER_VERIFY_STATE_LABELS,
  handoverSteps,
  handoverSummary,
  ONLINE_STEP_ID,
  nextOpenStepId,
  onlineVerdict,
  openRequiredSteps,
  splitStepDetail,
  stepsOfGroup,
  PREVIEW_STEP_ID,
  SEARCH_CONSOLE_STEP_ID,
  TURNSTILE_STEP_ID,
  VERIFY_STEP_ID,
  type HandoverChecks,
  type HandoverCommand,
  type HandoverFacts,
  type HandoverGroup,
  type HandoverMessage,
  type HandoverStep,
  type HandoverVerification,
  type LinkPreviewCheck,
} from "../lib/handover";
import { GROUP_SWITCH_LABEL, groupButtonLabel, groupCounts, ringHeadline, ringShare, startingGroup } from "../lib/handover-copy";
import type { HandoverUndo } from "../lib/client-rules";
import { GO_PUBLIC_LABEL } from "../lib/go-public";
import { MISSING_LABEL, type MissingEditor } from "../lib/missing-copy";
import { HANDOVER_WORKFLOWS, runFactsFor, withWorkflowTicks, type WorkflowRunFact } from "../lib/handover-workflows";
import { namesPublishSettings, PUBLISH_MENU_LABELS, RETRY_READ_LABEL } from "../lib/publish-copy";
import type { PublishBadge } from "../publish/types";
import { FieldGo } from "./leftover-list";
import {
  confirmTurnstileRequest,
  handedOverRequest,
  handoverChecksRequest,
  handoverOnlineRequest,
  handoverPackRequest,
  handoverPreviewRequest,
  handoverRequest,
  handoverStepRequest,
  handoverVerifyRequest,
  statusRequest,
  undoHandedOverRequest,
} from "./publish-api";
import { PRINT_FAILED_SENTENCE, printHtml, browserPrintHost } from "./print-html";
import { menuTitle, SettingsForMessages } from "./publish-dialog-parts";
import { HandoverDialogNotes, HandoverFooterMark, HandoverFooterNotes, HandoverFooterPack, StepRowError, StepRowHeader } from "./handover-dialog-parts";
import { saveFile } from "./save-file";
import { TechnicianFold } from "./technician-fold";
import { WorkflowsDialog } from "./workflows-dialog";
import { fetchWorkflows } from "./workflows-api";

/**
 * «Οδηγός παράδοσης…» (plan 36 task 6, grouped in plan 62 Phase 3): the site's handover steps (`handover.ts`) under
 * «Τώρα», «Μετά τον τομέα» and «Αργότερα», with where each stands, the exact clicks of the ones a person does, and a
 * button for the ones a command of the editor does. It reads the facts from disk first, then — for a site already
 * published — asks «Κατάσταση δημοσίευσης…» once (so «online» is checked live) and, once a domain is attached, the
 * domain checks (HTTPS, workers.dev, the Google TXT). When every step the editor checks is done, «Εκτύπωση πακέτου παράδοσης…»
 * is offered by itself (the primary button, with a sentence).
 *
 * Plan 62 Phase 5 (D4): a ring with how many steps are done, and one group at a time behind a switch with each group's
 * count (`handover-copy.ts`); it opens on the first group with a step still open.
 */

const COMMAND_LABELS: Readonly<Record<HandoverCommand, string>> = {
  publish: "Πρώτη δημοσίευση…",
  status: PUBLISH_MENU_LABELS.status,
  domain: PUBLISH_MENU_LABELS.domain,
  missing: MISSING_LABEL,
  goPublic: GO_PUBLIC_LABEL,
  brevoKey: PUBLISH_MENU_LABELS.brevoKey,
};

const COPY_LABEL = "Αντιγραφή";
const COPIED_LABEL = "Αντιγράφηκε";
const COPIED_MS = 2000;

/** The button of the step «Έλεγχος παράδοσης»: one read of every machine-checkable line of ACCESS-MODEL §0b. */
const VERIFY_LABEL = "Έλεγχος παράδοσης";
const VERIFYING_LABEL = "Διαβάζεται…";

/** The button of the step «Προεπισκόπηση συνδέσμου»: the editor reads the live home page's tags and share image again. */
const PREVIEW_LABEL = "Έλεγχος προεπισκόπησης";

/** The fold of a step that holds the vendor's exact clicks (UXF-21). */
const DETAILED_STEPS_LABEL = "Βήματα αναλυτικά";

/** The tick box of a step a person does (the guide and the client's checklist write the same field). */
const TICK_LABEL = "Έγινε";
/** The text download is plain text (no Markdown marks), saved as `.txt`. */
const PACK_FILE_TYPE = "text/plain;charset=utf-8";

/** The sentence above the buttons once every step is done. */
export const GUIDE_COMPLETE_SENTENCE =
  "Όλα τα απαραίτητα βήματα έγιναν. Πατήστε «Εκτύπωση πακέτου παράδοσης…», δώστε το στον ιατρό και πατήστε «Σήμανση ως παραδομένο».";

/** What «Εκτύπωση πακέτου παράδοσης…» says once the print window is open: nothing in «Πελάτες» changed. */
/** Added after `PRINT_FAILED_SENTENCE` in this dialog, where the text file is the other way to get the pack. */
export const PRINT_FAILED_ALTERNATIVE = "Ή πατήστε «Λήψη ως αρχείο κειμένου (.txt)».";
const PACK_PRINTED_SENTENCE = "Το πακέτο άνοιξε για εκτύπωση. Δεν άλλαξε τίποτα στους «Πελάτες»· η παράδοση σημειώνεται με το «Σήμανση ως παραδομένο».";

/** What «Λήψη ως αρχείο κειμένου (.txt)» says once the browser has the file: it saved a file and changed nothing in «Πελάτες». */
const PACK_SAVED_SENTENCE = "Το πακέτο αποθηκεύτηκε στις λήψεις. Δεν άλλαξε τίποτα στους «Πελάτες»· η παράδοση σημειώνεται με το «Σήμανση ως παραδομένο».";

/** What «Σήμανση ως παραδομένο» says: the client is now «Παραδόθηκε», or no client has the site. */
function handedOverSentence(changed: number): string {
  if (changed > 0) return ui("Στους «Πελάτες» ο πελάτης του ιστότοπου είναι τώρα «Παραδόθηκε».");
  return ui("Κανένας πελάτης στους «Πελάτες» δεν έχει αυτόν τον ιστότοπο· διαλέξτε τον εκεί στο «Ιστότοπος» για να φαίνεται η παράδοση.");
}

/** Why «Σήμανση ως παραδομένο» cannot be pressed: the client is already «Παραδόθηκε», steps are still open, or no client (that is not lost) has the site. */
export function handOverBlockedSentence(openTitles: readonly string[], activeClient: boolean, handedOver: boolean): string | null {
  if (handedOver) return ui("Ο πελάτης είναι ήδη «Παραδόθηκε».");
  if (openTitles.length > 0) return ui("Το «Σήμανση ως παραδομένο» θα ανοίξει όταν γίνουν όλα τα βήματα. Μένουν: {steps}.", { steps: openTitles.map((title) => ui(title)).join(", ") });
  if (!activeClient) return ui("Για το «Σήμανση ως παραδομένο» και για να σημειώνονται τα βήματα εδώ, διαλέξτε τον ιστότοπο σε έναν πελάτη στους «Πελάτες», στο «Ιστότοπος».");
  return null;
}

interface HandoverFooterProps {
  /** The site is published: only then the pack and the mark are offered. */
  readonly provisioned: boolean;
  /** Every required step is done: the print button becomes the main one. */
  readonly complete: boolean;
  readonly packBusy: boolean;
  readonly canHandOver: boolean;
  /** Why «Σήμανση ως παραδομένο» waits (`handOverBlockedSentence`), or null. */
  readonly handOverBlocked: string | null;
  readonly markRef: RefObject<HTMLButtonElement | null>;
  readonly onPrint: () => void;
  readonly onText: () => void;
  readonly onHandOver: () => void;
  readonly onClose: () => void;
  /** The first read of the facts failed: «Δοκιμή ξανά» beside «Κλείσιμο» (UXF3-N, C3-15). */
  readonly onRetry?: () => void;
}

/**
 * The guide's buttons, with what the print does and why the mark waits right above them (UXF2-B12-H, B2-17). The mark is
 * `aria-disabled`, not `disabled`, so it keeps its place in the tab order and a screen reader still reaches its reason.
 */
export function HandoverFooter({ provisioned, complete, packBusy, canHandOver, handOverBlocked, markRef, onPrint, onText, onHandOver, onClose, onRetry }: HandoverFooterProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeButton = (
    <button ref={closeRef} type="button" className={complete ? "admin-dialog-button" : "admin-dialog-button admin-dialog-primary"} onClick={onClose} {...(complete ? {} : { [AUTOFOCUS]: "" })}>
      {ui("Κλείσιμο")}
    </button>
  );
  // «Δοκιμή ξανά» goes once pressed: the focus moves to «Κλείσιμο» first, which keeps its place (the same slot of the
  // same fragment while the facts load again), never the page behind the dialog.
  const retryButton = onRetry ? (
    <button
      type="button"
      className="admin-dialog-button"
      onClick={() => {
        closeRef.current?.focus();
        onRetry();
      }}
    >
      {ui(RETRY_READ_LABEL)}
    </button>
  ) : null;
  if (onRetry || !provisioned) {
    return (
      <>
        {retryButton}
        {closeButton}
      </>
    );
  }
  return (
    <>
      <HandoverFooterNotes handOverBlocked={handOverBlocked} />
      <HandoverFooterPack complete={complete} packBusy={packBusy} onPrint={onPrint} onText={onText} />
      <HandoverFooterMark markRef={markRef} canHandOver={canHandOver} handOverBlocked={handOverBlocked} onHandOver={onHandOver} />
      {closeButton}
    </>
  );
}

/**
 * A ready message for the Doctor with «Αντιγραφή» (plan 39 task 2b). A browser that blocks the clipboard still shows
 * the text, selected for a manual copy.
 */
function MessageBox({ message, id }: { message: HandoverMessage; id: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    const box = document.getElementById(id) as HTMLTextAreaElement | null;
    navigator.clipboard?.writeText(message.text).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), COPIED_MS);
      },
      () => box?.select(),
    );
  };
  return (
    <div className="cp-handover-message">
      <label htmlFor={id} className="cp-handover-message-label">
        {ui(message.label)}
      </label>
      <textarea id={id} className={`admin-dialog-input cp-handover-message-text ${fieldSizeClass("message", "multiline")}`} readOnly rows={5} value={message.text} />
      <button type="button" className="admin-dialog-button" onClick={copy}>
        {ui(copied ? COPIED_LABEL : COPY_LABEL)}
      </button>
      <span className="cp-visually-hidden" role="status">
        {copied ? ui(COPIED_LABEL) : ""}
      </span>
    </div>
  );
}

/**
 * The tick box of a manual step: it writes the client's record (the same field his checklist shows). Its name carries the step, so
 * two boxes are told apart by a screen reader; it is disabled while its request runs (the box shows what the record holds).
 */
function TickBox({ step, onTick, ticking }: { step: HandoverStep; onTick: (done: boolean) => void; ticking?: boolean }) {
  return (
    <label className="cp-handover-tick">
      <input
        type="checkbox"
        data-step-tick={step.id}
        aria-label={ui("{step}: έγινε", { step: ui(step.title) })}
        checked={step.state === "done"}
        disabled={ticking}
        onChange={(event) => onTick(event.target.checked)}
      />
      {ui(TICK_LABEL)}
    </label>
  );
}

/**
 * «Έλεγχος online» is automatic in both places: the live answer is written on the client's record, so his checklist shows it
 * too. The editor decides what to write from its own status read: this only asks it to, when this window's clear answer (a build
 * still running says nothing) differs from what is recorded. `setWriting` is on while that request runs, so «Σήμανση ως
 * παραδομένο» waits for it instead of meeting a record that is about to change.
 */
function recordLiveOnline(
  slug: string,
  liveBadge: PublishBadge,
  read: HandoverFacts,
  setFacts: (update: (current: HandoverFacts | null) => HandoverFacts | null) => void,
  setWriting: (writing: boolean) => void,
): void {
  if (!read.clientId) return;
  const verdict = onlineVerdict(liveBadge);
  if (verdict === null || verdict === (read.recorded ?? []).includes(ONLINE_STEP_ID)) return;
  setWriting(true);
  void handoverOnlineRequest(slug).then((answer) => {
    setWriting(false);
    if (answer.ok) setFacts((current) => (current ? { ...current, recorded: answer.value } : current));
  });
}

/** The ring's circle: its radius and length (the SVG's own units). */
const RING_RADIUS = 15;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** «Έγιναν 9 από 14» beside a ring filled as far, with the guide's summary sentence under it. */
function ProgressRing({ steps }: { steps: readonly HandoverStep[] }) {
  const filled = ringShare(steps) * RING_LENGTH;
  return (
    <div className="cp-handover-ring">
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r={RING_RADIUS} className="cp-handover-ring-track" />
        <circle cx="18" cy="18" r={RING_RADIUS} className="cp-handover-ring-fill" strokeDasharray={`${filled} ${RING_LENGTH}`} transform="rotate(-90 18 18)" />
      </svg>
      <div>
        <p className="cp-handover-ring-headline">{ringHeadline(steps)}</p>
        <p className="admin-dialog-hint">{ui(handoverSummary(steps))}</p>
      </div>
    </div>
  );
}

/** «Τώρα 4/4 · Μετά τον τομέα 3/5 · Αργότερα 2/5»: one group on show at a time. */
function GroupSwitch({ steps, group, onGroup }: { steps: readonly HandoverStep[]; group: HandoverGroup; onGroup: (group: HandoverGroup) => void }) {
  return (
    <div className="cp-handover-groups" role="group" aria-label={ui(GROUP_SWITCH_LABEL)}>
      {groupCounts(steps).map((count) => (
        <button key={count.group} type="button" aria-pressed={count.group === group} onClick={() => onGroup(count.group)}>
          {groupButtonLabel(count)}
        </button>
      ))}
    </div>
  );
}

/** Opens a step's command dialog; `spamCheck`: the dialog opens on the spam check (the Turnstile step). */
type HandoverCommandHandler = (command: HandoverCommand, spamCheck?: boolean) => void;

/** The step's command button: it opens that command's own dialog. */
// The Turnstile step's button is the Φόρμες tab's «Ρύθμιση ελέγχου κατά των spam…»: the same dialog, spam check first (UXF3-M).
function CommandButton({ stepId, command, onCommand }: { stepId: string; command: HandoverCommand; onCommand: HandoverCommandHandler }) {
  const spamCheck = command === "brevoKey" && stepId === TURNSTILE_STEP_ID;
  return (
    <button type="button" className="admin-dialog-button cp-handover-command" onClick={() => onCommand(command, spamCheck)}>
      {ui(spamCheck ? SPAM_CHECK_BUTTON_LABEL : COMMAND_LABELS[command])}
    </button>
  );
}

/** «Άνοιγμα ροής»: the account workflow that does this step, opened at its run view for this site (a business workflow for the business). */
function OpenWorkflowButton({ workflowId, slug }: { workflowId: string; slug: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="admin-dialog-button cp-handover-command" onClick={() => setOpen(true)}>
        {ui("Άνοιγμα ροής")}
      </button>
      {open ? <WorkflowsDialog onClose={() => setOpen(false)} siteSlugs={[slug]} initial={{ workflowId, accountKeys: [`site:${slug}`] }} /> : null}
    </>
  );
}

/** What «Έλεγχος παράδοσης» found, line by line: «πέρασε», «απέτυχε» or «δεν διαβάστηκε», with what to do. */
function VerificationLines({ verification }: { verification: HandoverVerification }) {
  return (
    <ul className="cp-handover-verify">
      {verification.lines.map((line) => (
        <li key={line.id} className={`cp-handover-verify-line cp-handover-verify-${line.state}`} data-verify-line={line.id} data-verify-state={line.state}>
          <span className="cp-handover-verify-label">{line.label}</span>
          <span className="cp-handover-verify-state">{ui(HANDOVER_VERIFY_STATE_LABELS[line.state])}</span>
          <span className="cp-handover-verify-note">
            {line.note}
            {line.todo ? ` ${line.todo}` : ""}
          </span>
          {line.technician ? <TechnicianFold command={line.technician} /> : null}
        </li>
      ))}
    </ul>
  );
}

export function StepRow({
  step,
  slug,
  editor,
  onCommand,
  onConfirmTurnstile,
  verification,
  verifying,
  onVerify,
  previewing,
  onCheckPreview,
  onTick,
  ticking,
  open,
  error,
}: {
  step: HandoverStep;
  /** The site's folder name: a step done in the editor gets «Μετάβαση» to its field. */
  slug?: string;
  /** Opened from an editor: «Μετάβαση» opens the field there, in place, instead of loading the editor again (UXF-12). */
  editor?: MissingEditor;
  onCommand: HandoverCommandHandler;
  /** The Turnstile step's «Επιβεβαίωση Turnstile»; without it the step shows no button. */
  onConfirmTurnstile?: () => void;
  /** The step «Έλεγχος παράδοσης»: its last answer, whether a read is running, and the button that starts one. */
  verification?: HandoverVerification | null;
  verifying?: boolean;
  onVerify?: () => void;
  /** The step «Προεπισκόπηση συνδέσμου»: whether a read is running, and the button that starts one. */
  previewing?: boolean;
  onCheckPreview?: () => void;
  /** A manual step's tick box; without it (no client has the site) the step shows none. */
  onTick?: (done: boolean) => void;
  /** The tick box's request is running: the box waits for the answer. */
  ticking?: boolean;
  /** The step's «Βήματα αναλυτικά» starts open: only the next step to do (UXF-21). */
  open?: boolean;
  /** Why this step's check or tick failed: drawn under the step, where the button was pressed (B5-21). */
  error?: string;
}) {
  const errorRef = useRef<HTMLParagraphElement>(null);
  // The error the row had when it was drawn (its group was opened again) leaves the focus where it is.
  const seenError = useRef(error);
  // A new error takes the focus, so a keyboard or screen-reader user is where the answer is, not left on the button;
  // the focus reads it, so it has no `role="alert"` of its own (that would speak it twice).
  useEffect(() => {
    if (error && error !== seenError.current) errorRef.current?.focus();
    seenError.current = error;
  }, [error]);
  const command = handoverCommand(step);
  const time = step.minutes > 0 && step.state === "needs_you" ? ui(" · περίπου {minutes} λεπτά", { minutes: step.minutes }) : "";
  const title = ui(step.title);
  // UXF-21: the step says who and what in one sentence; the vendor's exact clicks wait behind «Βήματα αναλυτικά».
  const { summary, rest } = splitStepDetail(ui(step.detail));
  const notDone = step.state !== "done";
  const showMessage = Boolean(step.message) && (notDone || step.id === SEARCH_CONSOLE_STEP_ID);
  const showLaterMessage = Boolean(step.laterMessage) && notDone;
  const showSettings = notDone && namesPublishSettings([step.detail]);
  // The fold opens only when it holds something: the rest of the text, a message, the technician's command or the settings button.
  const hasMore = rest !== "" || showMessage || showLaterMessage || Boolean(step.technician) || showSettings;
  const showField = Boolean(slug && step.field) && notDone;
  const showUrl = Boolean(step.url) && (notDone || step.id === PREVIEW_STEP_ID);
  const showAppLink = Boolean(step.appLink) && notDone;
  return (
    <li className={`cp-handover-step cp-handover-${step.state}`}>
      <StepRowHeader step={step} title={title} time={time} summary={summary} />
      <StepRowActions
        step={step}
        title={title}
        command={command}
        slug={slug}
        editor={editor}
        onCommand={onCommand}
        onConfirmTurnstile={onConfirmTurnstile}
        verification={verification}
        verifying={verifying}
        onVerify={onVerify}
        previewing={previewing}
        onCheckPreview={onCheckPreview}
        onTick={onTick}
        ticking={ticking}
        showField={showField}
        showUrl={showUrl}
        showAppLink={showAppLink}
      />
      {error ? <StepRowError error={error} errorRef={errorRef} /> : null}
      {hasMore ? <StepRowMore step={step} title={title} rest={rest} open={open} showMessage={showMessage} showLaterMessage={showLaterMessage} notDone={notDone} /> : null}
    </li>
  );
}

interface StepRowActionsProps {
  readonly step: HandoverStep;
  readonly title: string;
  readonly command: HandoverCommand | null;
  readonly slug?: string;
  readonly editor?: MissingEditor;
  readonly onCommand: HandoverCommandHandler;
  readonly onConfirmTurnstile?: () => void;
  readonly verification?: HandoverVerification | null;
  readonly verifying?: boolean;
  readonly onVerify?: () => void;
  readonly previewing?: boolean;
  readonly onCheckPreview?: () => void;
  readonly onTick?: (done: boolean) => void;
  readonly ticking?: boolean;
  /** Which of the step's links show (decided by the row from the step's state). */
  readonly showField: boolean;
  readonly showUrl: boolean;
  readonly showAppLink: boolean;
}

/** A step's buttons, links and tick box, in the order a person meets them: its command, its field, its pages, its checks. */
function StepRowActions({
  step,
  title,
  command,
  slug,
  editor,
  onCommand,
  onConfirmTurnstile,
  verification,
  verifying,
  onVerify,
  previewing,
  onCheckPreview,
  onTick,
  ticking,
  showField,
  showUrl,
  showAppLink,
}: StepRowActionsProps) {
  return (
    <>
      {command ? <CommandButton stepId={step.id} command={command} onCommand={onCommand} /> : null}
      {showField && slug && step.field ? <FieldGo className="cp-handover-link" slug={slug} path={step.field} where={title} editor={editor} /> : null}
      {showUrl && step.url ? (
        <a className="cp-handover-link" href={step.url} target="_blank" rel="noopener noreferrer">
          {ui("Άνοιγμα σελίδας ({host})", { host: new URL(step.url).host })}
          <NewTabNote />
        </a>
      ) : null}
      {step.workflowId && step.state !== "done" && slug ? <OpenWorkflowButton workflowId={step.workflowId} slug={slug} /> : null}
      {showAppLink ? (
        <a className="cp-handover-link" href={step.appLink}>
          {ui("Άνοιγμα στους «Πελάτες»")}
        </a>
      ) : null}
      {step.id === TURNSTILE_STEP_ID && step.state !== "done" && onConfirmTurnstile ? (
        <button type="button" className="admin-dialog-button cp-handover-command" onClick={onConfirmTurnstile}>
          {ui("Επιβεβαίωση Turnstile")}
        </button>
      ) : null}
      {step.id === VERIFY_STEP_ID && onVerify ? (
        <button type="button" className="admin-dialog-button cp-handover-command" onClick={onVerify} disabled={verifying}>
          {ui(verifying ? VERIFYING_LABEL : VERIFY_LABEL)}
        </button>
      ) : null}
      {step.id === VERIFY_STEP_ID && verification ? <VerificationLines verification={verification} /> : null}
      {step.id === PREVIEW_STEP_ID && onCheckPreview ? (
        <button type="button" className="admin-dialog-button cp-handover-command" onClick={onCheckPreview} disabled={previewing}>
          {ui(previewing ? VERIFYING_LABEL : PREVIEW_LABEL)}
        </button>
      ) : null}
      {step.manual && onTick ? <TickBox step={step} onTick={onTick} ticking={ticking} /> : null}
    </>
  );
}

interface StepRowMoreProps {
  readonly step: HandoverStep;
  readonly title: string;
  /** The rest of the step's detail, after its first sentence. */
  readonly rest: string;
  readonly open?: boolean;
  readonly showMessage: boolean;
  readonly showLaterMessage: boolean;
  readonly notDone: boolean;
}

/** The fold «Βήματα αναλυτικά»: the vendor's exact clicks, the ready messages, the technician's command and the settings button. */
function StepRowMore({ step, title, rest, open, showMessage, showLaterMessage, notDone }: StepRowMoreProps) {
  return (
    <details className="cp-handover-more" open={open}>
      <summary aria-label={ui("{step}: βήματα αναλυτικά", { step: title })}>{ui(DETAILED_STEPS_LABEL)}</summary>
      {rest ? <span className="cp-handover-detail">{rest}</span> : null}
      {showMessage && step.message ? <MessageBox message={step.message} id={`cp-handover-message-${step.id}`} /> : null}
      {showLaterMessage && step.laterMessage ? <MessageBox message={step.laterMessage} id={`cp-handover-later-${step.id}`} /> : null}
      {step.technician ? <TechnicianFold command={step.technician} /> : null}
      {notDone ? <SettingsForMessages messages={[step.detail]} className="admin-dialog-button cp-handover-settings" /> : null}
    </details>
  );
}

/** The guide's own error, the sentence that offers the settings, and the ring (or «Φόρτωση…» while the facts are read). */
function HandoverDialogStatus({ error, packNote, loaded, steps }: { error: string | null; packNote: string | null; loaded: boolean; steps: readonly HandoverStep[] }) {
  return (
    <>
      {error ? (
        <p className="admin-dialog-error" role="alert">
          {ui(error)}
        </p>
      ) : null}
      <SettingsForMessages messages={[error, packNote]} alone />
      <div role="status">{error ? null : loaded ? <ProgressRing steps={steps} /> : <p className="admin-dialog-text">{ui("Φόρτωση…")}</p>}</div>
    </>
  );
}

interface HandoverDialogGroupProps {
  readonly steps: readonly HandoverStep[];
  readonly group: HandoverGroup;
  readonly onGroup: (group: HandoverGroup) => void;
  readonly slug: string;
  readonly editor?: MissingEditor;
  readonly onCommand: HandoverCommandHandler;
  readonly onConfirmTurnstile: () => void;
  readonly verification: HandoverVerification | null;
  readonly verifying: boolean;
  readonly onVerify: () => void;
  readonly previewing: boolean;
  /** Only a published site can read its link preview again. */
  readonly onCheckPreview?: () => void;
  /** Only a site with a client has tick boxes. */
  readonly onTick?: (stepId: string, done: boolean) => void;
  readonly tickingStep: string | null;
  readonly stepError: { stepId: string; message: string } | null;
}

/** The group switch and the steps of the group on show, one `StepRow` each. */
function HandoverDialogGroup({
  steps,
  group,
  onGroup,
  slug,
  editor,
  onCommand,
  onConfirmTurnstile,
  verification,
  verifying,
  onVerify,
  previewing,
  onCheckPreview,
  onTick,
  tickingStep,
  stepError,
}: HandoverDialogGroupProps) {
  return (
    <>
      <GroupSwitch steps={steps} group={group} onGroup={onGroup} />
      <section className="cp-handover-group" aria-labelledby={`cp-handover-group-${group}`}>
        <h3 id={`cp-handover-group-${group}`} className="cp-handover-group-title">
          {ui(HANDOVER_GROUP_LABELS[group])}
        </h3>
        <ol className="cp-handover">
          {stepsOfGroup(steps, group).map((step) => (
            <StepRow
              key={step.id}
              step={step}
              open={step.id === nextOpenStepId(stepsOfGroup(steps, group))}
              slug={slug}
              editor={editor}
              onCommand={onCommand}
              onConfirmTurnstile={onConfirmTurnstile}
              verification={verification}
              verifying={verifying}
              onVerify={onVerify}
              previewing={previewing}
              onCheckPreview={onCheckPreview}
              onTick={onTick ? (done) => onTick(step.id, done) : undefined}
              ticking={tickingStep === step.id}
              error={stepError?.stepId === step.id ? stepError.message : undefined}
            />
          ))}
        </ol>
      </section>
    </>
  );
}

export function HandoverDialog({
  site,
  editor,
  onClose,
  onCommand,
}: {
  site: { slug: string; displayName: string };
  /** Opened from an editor: the steps' «Μετάβαση» open their field in it (`StepRow`). */
  editor?: MissingEditor;
  onClose: () => void;
  onCommand: HandoverCommandHandler;
}) {
  const [facts, setFacts] = useState<HandoverFacts | null>(null);
  const [badge, setBadge] = useState<PublishBadge | null>(null);
  const [checks, setChecks] = useState<HandoverChecks | null>(null);
  const [verification, setVerification] = useState<HandoverVerification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [linkPreview, setLinkPreview] = useState<LinkPreviewCheck | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** A failed check or tick of one step: shown under that step (B5-21); `error` stays for the guide itself and the footer's buttons. */
  const [stepError, setStepError] = useState<{ stepId: string; message: string } | null>(null);
  const [packBusy, setPackBusy] = useState(false);
  const [packNote, setPackNote] = useState<string | null>(null);
  /** «Σήμανση ως παραδομένο» is running, and what its «Αναίρεση» sends back once it ran. */
  const [handOverBusy, setHandOverBusy] = useState(false);
  const [handOverUndo, setHandOverUndo] = useState<{ undo: HandoverUndo; changed: number; wasHandedOver: boolean } | null>(null);
  const [handOverNote, setHandOverNote] = useState<string | null>(null);
  /** The step whose tick request runs, and whether the live «Έλεγχος online» is being recorded: both hold the mark back for a moment. */
  const [tickingStep, setTickingStep] = useState<string | null>(null);
  const [onlineWriting, setOnlineWriting] = useState(false);
  /** Focus stays inside the dialog: after the mark it goes to «Αναίρεση», after the undo back to the mark (see the effect below). */
  const undoButtonRef = useRef<HTMLButtonElement>(null);
  const handOverButtonRef = useRef<HTMLButtonElement>(null);
  const focusAfterRender = useRef<"undo" | "mark" | null>(null);
  /** The group the Owner chose; until then the first one with a step still open (`startingGroup`). */
  const [chosenGroup, setChosenGroup] = useState<HandoverGroup | null>(null);
  /** How many times the facts were read: «Δοκιμή ξανά» after a failed first read asks for one more. */
  const [reads, setReads] = useState(0);
  /** The newest runs of this site and its client (read only when a guide step has a workflow, `HANDOVER_WORKFLOWS`). */
  const [flowRuns, setFlowRuns] = useState<readonly WorkflowRunFact[]>([]);

  useEffect(() => {
    if (Object.keys(HANDOVER_WORKFLOWS).length === 0) return;
    let alive = true;
    const accountKeys = [`site:${site.slug}`, ...(facts?.clientId ? [`client:${facts.clientId}`] : [])];
    void fetchWorkflows().then((result) => {
      if (alive && result.ok) setFlowRuns(runFactsFor(result.value, accountKeys));
    });
    return () => {
      alive = false;
    };
  }, [site.slug, facts?.clientId, reads]);

  useEffect(() => {
    void handoverRequest(site.slug).then((result) => {
      if (!result.ok) return setError(result.message);
      setFacts(result.value);
      // Published: the live home page's link preview is read too (a refusal or no answer leaves its step open).
      if (result.value.provisioned) {
        setPreviewing(true);
        void handoverPreviewRequest(site.slug).then((answer) => {
          setPreviewing(false);
          if (answer.ok) setLinkPreview(answer.value);
        });
      }
      // Published: ask Cloudflare once whether the address shows it (a refusal leaves the step «αυτόματα»).
      if (!result.value.provisioned) return;
      void statusRequest(site.slug).then((status) => {
        if (!status.ok) return;
        setBadge(status.value.badge);
        recordLiveOnline(site.slug, status.value.badge, result.value, setFacts, setOnlineWriting);
      });
      // A domain attached: what «Σύνδεση τομέα…» set up is checked live, so those steps tick themselves.
      if (!result.value.attachedDomain) return;
      void handoverChecksRequest(site.slug).then((answer) => {
        if (answer.ok) setChecks(answer.value);
      });
    });
  }, [site.slug, reads]);

  // A guide step done by an account workflow ticks itself when that workflow's newest run for this site or its client is done.
  const steps = facts ? withWorkflowTicks(handoverSteps(facts, badge, checks, verification, undefined, linkPreview), flowRuns) : [];
  const complete = facts?.provisioned === true && handoverComplete(steps);
  const hasClient = Boolean(facts?.clientId);
  const activeClient = facts?.activeClient === true;
  const openTitles = openRequiredSteps(steps).map((step) => step.title);
  const handOverBlocked = facts?.provisioned === true ? handOverBlockedSentence(openTitles, activeClient, facts.handedOver === true) : null;
  const canHandOver = complete && activeClient && facts?.handedOver !== true && !handOverBusy && !onlineWriting;
  const group = chosenGroup ?? startingGroup(steps);

  useEffect(() => {
    const target = focusAfterRender.current === "undo" ? undoButtonRef.current : focusAfterRender.current === "mark" ? handOverButtonRef.current : null;
    if (!target || target.disabled) return;
    target.focus();
    focusAfterRender.current = null;
  }, [handOverUndo, canHandOver]);

  /** The Owner's tick: store it with the site, then show the step as done (`needed` is what was just confirmed). */
  const confirmTurnstile = async () => {
    setStepError(null);
    const result = await confirmTurnstileRequest(site.slug, true);
    if (!result.ok) return setStepError({ stepId: TURNSTILE_STEP_ID, message: result.message });
    setError(null);
    setFacts((current) => (current?.turnstile ? { ...current, turnstile: { ...current.turnstile, confirmed: result.value } } : current));
  };

  /** A manual step's tick: written on the client's record first, then shown (the checklist shows the same field). */
  const tickStep = async (stepId: string, done: boolean) => {
    setTickingStep(stepId);
    setStepError(null);
    const result = await handoverStepRequest(site.slug, stepId, done);
    setTickingStep(null);
    if (!result.ok) return setStepError({ stepId, message: result.message });
    setError(null);
    setFacts((current) => (current ? { ...current, recorded: result.value } : current));
  };

  /** «Σήμανση ως παραδομένο»: refused with the open steps while one is open; otherwise it shows the undo line. */
  const handOver = async () => {
    setHandOverBusy(true);
    setError(null);
    const wasHandedOver = facts?.handedOver === true;
    const result = await handedOverRequest(site.slug);
    setHandOverBusy(false);
    if (!result.ok) return setError(result.message);
    focusAfterRender.current = "undo";
    setHandOverUndo({ undo: result.value.undo, changed: result.value.changed, wasHandedOver });
    setHandOverNote(handedOverSentence(result.value.changed));
    setFacts((current) => (current ? { ...current, handedOver: result.value.changed > 0 } : current));
  };

  /** «Αναίρεση»: the client and the guide task go back as they were before the mark. */
  const undoHandOver = async () => {
    if (!handOverUndo) return;
    setHandOverBusy(true);
    setError(null);
    const result = await undoHandedOverRequest(site.slug, handOverUndo.undo);
    setHandOverBusy(false);
    if (!result.ok) return setError(result.message);
    focusAfterRender.current = "mark";
    setFacts((current) => (current ? { ...current, handedOver: handOverUndo.wasHandedOver } : current));
    setHandOverUndo(null);
    setHandOverNote(ui("Η παράδοση αναιρέθηκε: ο πελάτης γύρισε στην προηγούμενη κατάστασή του."));
  };

  /** «Έλεγχος παράδοσης»: one read-only check; its lines replace the last ones, and the step ticks only when all pass. */
  const verify = async () => {
    setVerifying(true);
    setError(null);
    setStepError(null);
    setVerification(null);
    const result = await handoverVerifyRequest(site.slug);
    setVerifying(false);
    if (!result.ok) return setStepError({ stepId: VERIFY_STEP_ID, message: result.message });
    setVerification(result.value);
  };

  /** «Έλεγχος προεπισκόπησης»: the live home page's tags and share image are read again; the step ticks only on a pass. */
  const checkPreview = async () => {
    setPreviewing(true);
    setError(null);
    setStepError(null);
    const result = await handoverPreviewRequest(site.slug);
    setPreviewing(false);
    if (!result.ok) return setStepError({ stepId: PREVIEW_STEP_ID, message: result.message });
    setLinkPreview(result.value);
  };

  /** The pack is printed (A4, one print stylesheet); «Λήψη ως αρχείο κειμένου (.txt)» saves the text file instead (UXF-21). */
  const makePack = async (mode: "print" | "text") => {
    setPackBusy(true);
    setPackNote(null);
    const result = await handoverPackRequest(site.slug);
    if (!result.ok) {
      setPackBusy(false);
      return setPackNote(ui(result.message));
    }
    if (mode === "text") {
      setPackBusy(false);
      saveFile({ name: result.value.fileName, text: result.value.text }, PACK_FILE_TYPE);
      return setPackNote(ui(PACK_SAVED_SENTENCE));
    }
    const printed = await printHtml(result.value.html, browserPrintHost());
    setPackBusy(false);
    setPackNote(printed.ok ? ui(PACK_PRINTED_SENTENCE) : `${ui(PRINT_FAILED_SENTENCE)} ${ui(PRINT_FAILED_ALTERNATIVE)}`);
  };

  const retryRead = () => {
    setError(null);
    setReads((count) => count + 1);
  };

  return (
    <Dialog
      open
      lightDismiss={!packBusy && !handOverBusy}
      title={menuTitle(PUBLISH_MENU_LABELS.handover)}
      description={ui("Τα βήματα παράδοσης του «{name}», με τη σειρά: τι έγινε, τι κάνει ο επεξεργαστής και τι χρειάζεται εσάς.", { name: site.displayName })}
      onClose={onClose}
      placement="side"
      footer={
        <HandoverFooter
          provisioned={facts?.provisioned === true}
          complete={complete}
          packBusy={packBusy}
          canHandOver={canHandOver}
          handOverBlocked={handOverBlocked}
          markRef={handOverButtonRef}
          onPrint={() => void makePack("print")}
          onText={() => void makePack("text")}
          onHandOver={() => void handOver()}
          onClose={onClose}
          onRetry={error && !facts ? retryRead : undefined}
        />
      }
    >
      <style href="cp-handover-dialog" precedence="default">
        {HANDOVER_STYLES}
      </style>
      <HandoverDialogStatus error={error} packNote={packNote} loaded={facts !== null} steps={steps} />
      {steps.length > 0 ? (
        <HandoverDialogGroup
          steps={steps}
          group={group}
          onGroup={setChosenGroup}
          slug={site.slug}
          editor={editor}
          onCommand={onCommand}
          onConfirmTurnstile={() => void confirmTurnstile()}
          verification={verification}
          verifying={verifying}
          onVerify={() => void verify()}
          previewing={previewing}
          onCheckPreview={facts?.provisioned ? () => void checkPreview() : undefined}
          onTick={hasClient ? (stepId, done) => void tickStep(stepId, done) : undefined}
          tickingStep={tickingStep}
          stepError={stepError}
        />
      ) : null}
      {complete ? <p className="admin-dialog-text cp-handover-complete">{ui(GUIDE_COMPLETE_SENTENCE)}</p> : null}
      <HandoverDialogNotes packNote={packNote} handOverNote={handOverNote} showUndo={handOverUndo !== null} undoRef={undoButtonRef} handOverBusy={handOverBusy} onUndo={() => void undoHandOver()} />
    </Dialog>
  );
}

const HANDOVER_STYLES = `
/* The step list does not scroll by itself: the dialog is the one scroll area, like the other dialogs. */
.cp-handover { list-style: none; margin: 0 0 0.75rem; padding: 0; display: grid; gap: 0.4rem; }
.cp-handover-group-title { margin: 0.75rem 0 0.4rem; font-size: 1rem; }
.cp-handover-ring { display: flex; gap: 0.9rem; align-items: center; margin: 0 0 0.9rem; }
.cp-handover-ring svg { flex: none; width: 3.5rem; height: 3.5rem; }
.cp-handover-ring circle { fill: none; stroke-width: 4; }
.cp-handover-ring-track { stroke: ${P.hairline}; }
.cp-handover-ring-fill { stroke: ${P.accent}; stroke-linecap: round; }
.cp-handover-ring-headline { margin: 0; font-weight: 700; }
.cp-handover-ring .admin-dialog-hint { margin: 0.15rem 0 0; }
.cp-handover-groups { display: inline-flex; flex-wrap: wrap; gap: 2px; padding: 2px; border: 1px solid ${P.control}; border-radius: 8px; background: ${P.surfaceAlt}; }
.cp-handover-groups button { padding: 0.35rem 0.75rem; border: 0; border-radius: 6px; background: transparent; color: ${P.ink}; font: inherit; font-size: 0.9rem; cursor: pointer; }
.cp-handover-groups button[aria-pressed="true"] { background: ${P.surface}; font-weight: 600; box-shadow: 0 0 0 1px ${P.border}; }
.cp-handover-complete { font-weight: 600; color: ${P.ok}; }
.cp-handover-tick { grid-column: 1 / -1; display: inline-flex; align-items: center; gap: 0.5rem; min-height: 24px; font-weight: 600; }
@media (pointer: coarse) {
  .cp-handover-tick { min-height: 44px; }
}
.cp-handover-step { display: grid; grid-template-columns: 1fr auto; gap: 0.2rem 0.75rem; padding: 0.5rem 0.65rem; border: 1px solid ${P.hairline}; border-radius: 8px; font-size: 0.9rem; }
.cp-handover-title { font-weight: 600; overflow-wrap: anywhere; }
.cp-handover-state { font-size: 0.8rem; font-weight: 600; white-space: nowrap; color: ${P.muted}; }
.cp-handover-done .cp-handover-state { color: ${P.ok}; }
.cp-handover-automatic .cp-handover-state { color: ${P.accentInk}; }
.cp-handover-needs_you { border-color: ${P.warnInk}; background: ${P.warnBg}; }
.cp-handover-needs_you .cp-handover-state { color: ${P.warnInk}; }
.cp-handover-detail, .cp-handover-link, .cp-handover-command { grid-column: 1 / -1; overflow-wrap: anywhere; }
.cp-handover-detail { color: ${P.ink}; white-space: pre-line; }
.cp-handover-actor { font-weight: 700; }
/* The vendor's exact clicks wait in a fold; its inner pieces use the step's own two columns. */
.cp-handover-more { grid-column: 1 / -1; }
.cp-handover-more > summary { cursor: pointer; font-weight: 600; color: ${P.accentInk}; min-height: 24px; }
.cp-handover-more[open] > summary { margin-bottom: 0.3rem; }
.cp-handover-more[open] { display: grid; gap: 0.3rem; }
/* A link is at least 24 px tall (WCAG 2.5.8), 44 px on a touch screen, like the dialog's buttons. */
.cp-handover-link { color: ${P.accentInk}; justify-self: start; display: inline-flex; align-items: center; min-height: 24px; }
@media (pointer: coarse) {
  .cp-handover-link { min-height: 44px; }
  .cp-handover-more > summary { min-height: 44px; }
}
/* In an editor «Μετάβαση» is a button that looks like the link it replaces. */
button.cp-handover-link { padding: 0; border: 0; background: none; font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer; }
.cp-handover-command, .cp-handover-settings { justify-self: start; }
.cp-handover-settings { grid-column: 1 / -1; }
.cp-handover-command:disabled { opacity: 0.6; cursor: not-allowed; }
/* The footer notes sit on their own line above the buttons; «Σήμανση ως παραδομένο» keeps focus while it waits (aria-disabled). */
.cp-handover-footer-note { flex: 1 0 100%; margin: 0; text-align: start; }
.cp-handover-mark[aria-disabled="true"] { opacity: 0.55; }
/* One pack menu on a phone, the two buttons elsewhere; the wrappers add no box of their own. */
.cp-handover-pack-wide { display: contents; }
.cp-handover-pack-narrow { display: none; }
@media (max-width: 767px) {
  .cp-handover-pack-wide, #cp-handover-print-hint { display: none; }
  .cp-handover-pack-narrow { display: contents; }
}
.cp-handover-error { grid-column: 1 / -1; margin: 0; }
/* position: relative: the hidden status text inside is placed here, not at some other spot in the dialog. */
.cp-handover-message { position: relative; grid-column: 1 / -1; display: grid; gap: 0.3rem; justify-items: start; }
.cp-handover-message-label { font-weight: 600; }
.cp-handover-message-text { width: 100%; font-size: 0.85rem; white-space: pre-wrap; resize: none; }
.cp-handover-verify { grid-column: 1 / -1; list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
.cp-handover-verify-line { display: grid; grid-template-columns: 1fr auto; gap: 0.1rem 0.75rem; padding: 0.35rem 0.5rem; border: 1px solid ${P.hairline}; border-radius: 6px; font-size: 0.85rem; }
.cp-handover-verify-label { font-weight: 600; overflow-wrap: anywhere; }
.cp-handover-verify-state { font-weight: 600; white-space: nowrap; color: ${P.muted}; }
.cp-handover-verify-pass .cp-handover-verify-state { color: ${P.ok}; }
.cp-handover-verify-fail { border-color: ${P.warnInk}; background: ${P.warnBg}; }
.cp-handover-verify-fail .cp-handover-verify-state { color: ${P.warnInk}; }
.cp-handover-verify-note { grid-column: 1 / -1; overflow-wrap: anywhere; }
.cp-visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
`;
