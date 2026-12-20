"use client";

import { Check } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { Banner, Spinner } from "@/app/admin/ui-kit";
import { ui } from "@/lib/ui-text";
import { NewTabNote } from "./new-tab-note";
import {
  doctorKeyOpen,
  doneNotice,
  DRY_RUN_SLOW_MS,
  dryRunLine,
  dryRunSlowNote,
  elapsedRunLine,
  executeLabelFor,
  IMPORT_REMOTE_LABEL,
  needsTypedConfirmation,
  offersStepByStep,
  operationErrorWords,
  pendingSteps,
  planFocusTarget,
  planReadyAnnouncement,
  planSummary,
  PROGRESS_POLL_MS,
  progressStepIndex,
  progressStepLine,
  type RefusalCommand,
  typedConfirmationMatches,
  WARNING_LINKS_INTRO,
  ACCEPT_DIFFERENCES_LABEL,
  AFTER_CAPTION,
  afterAlt,
  allowedDifferencesLine,
  BEFORE_CAPTION,
  beforeAlt,
  differenceHeading,
  DIFFERENCES_TITLE,
  differencesIntro,
  pictureUrl,
} from "../lib/publish-copy";
import { closeCancels, planForAcceptance } from "../lib/activity-copy";
import type { MissingEditor } from "../lib/missing-copy";
import type { FieldLink } from "../publish/field-places";
import type { OperationDone, PublishOperation, OperationPlan, OperationResponse, StepReport, UpgradeDifferences } from "../publish/types";
import type { HandOff } from "./activity-store";
import { auditRequest } from "./publish-api";
import type { ApiResultWithBody } from "./site-api";
import { type OperationRunner, CLOSE, CANCEL, LOADING, RUNNING, RUNNING_KEPT_OPEN, useFocusOnChange, StepList, Sentences, refusalSteps, refusalFields, FieldLinks, refusalPlan, TestPublishChoice, DoctorKeySection, RefusalNextButton, DoneActions, refusalWords, SettingsForMessages, stepMessages, stringList, menuTitle, type DoneAction } from "./publish-dialog-parts";
import { TechnicianFold } from "./technician-fold";
import { WordsLink } from "./words-dialog";
import { PUBLISH_DIALOG_STYLES } from "./publish-dialog-styles";
import { OperationDialogPlanActions, OperationDialogPlanOptions, OperationDialogProgress } from "./publish-operation-dialog-parts";

// ---------------------------------------------------------------------------------------------------------
// One operation: plan → confirm → done

/** A confirmed run under way: the plan it runs and when it was sent (ms). */
interface RunUnderWay {
  readonly plan: OperationPlan;
  readonly startedAt: number;
}

/** The elapsed clock moves once a second. */
const ELAPSED_TICK_MS = 1000;
/** Audit lines written just before the click still count (the server's clock and this one may differ slightly). */
const CLOCK_MARGIN_MS = 5000;

/**
 * While a confirmed run is under way (plan 62 item 14): «Βήμα 5 από 8 · …» from the site's audit log (read every
 * `PROGRESS_POLL_MS`), and «Πέρασαν 0:42 (συνήθως …)» every second. `share` is the bar's 0–1, `null` before the first
 * step. Nothing while no run is under way.
 */
function useRunProgress(slug: string | undefined, run: RunUnderWay | null): { stepLine: string | null; elapsedLine: string | null; share: number | null } {
  // The step of the run it was read for: a line of an earlier run is never shown for the next one.
  const [step, setStep] = useState<{ startedAt: number; line: string | null; index: number | null } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!run) return;
    const timer = window.setInterval(() => setNow(Date.now()), ELAPSED_TICK_MS);
    return () => window.clearInterval(timer);
  }, [run]);
  useEffect(() => {
    if (!run || !slug) return;
    let cancelled = false;
    const look = async () => {
      const result = await auditRequest(slug);
      if (cancelled || !result.ok) return;
      const since = run.startedAt - CLOCK_MARGIN_MS;
      setStep({ startedAt: run.startedAt, line: progressStepLine(run.plan, result.value, since), index: progressStepIndex(run.plan, result.value, since) });
    };
    void look();
    const timer = window.setInterval(() => void look(), PROGRESS_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [slug, run]);
  if (!run) return { stepLine: null, elapsedLine: null, share: null };
  const current = step?.startedAt === run.startedAt ? step : null;
  const total = run.plan.steps.length;
  // Before the audit log names a step the first one is under way: the line and the bar never start without a step (E13).
  const index = current?.index ?? (total > 0 ? 0 : null);
  // The tray's rule (`runningView`): the step under way counts as half done.
  const share = index === null || total === 0 ? null : (index + 0.5) / total;
  const stepLine = current?.line ?? (index === null ? null : ui("Βήμα {number} από {total} · {title}", { number: 1, total, title: ui(run.plan.steps[0].title) }));
  // The clock starts at the click, also before its first tick.
  return { stepLine, elapsedLine: elapsedRunLine(run.plan.operation, run.startedAt, Math.max(now, run.startedAt)), share };
}

/**
 * The dry run's clock (UXF-22): «Πέρασαν 0:07» from the moment the check starts, and after `DRY_RUN_SLOW_MS` that it is
 * slower than usual. Mounted only while the check runs, so every new check counts from zero. Not a live region (it
 * changes every second); the slow note is said once, through the dialog's one live region.
 */
function DryRunClock() {
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), ELAPSED_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  return <p className="admin-dialog-text">{dryRunLine(Math.max(0, now - startedAt))}</p>;
}

/** The confirm button of the plan now shown: the flow's own, or the one of the plan the dialog asked for (a rebuild, an import). */
function confirmLabel(flowLabel: string, extra: Record<string, unknown>): string {
  if (extra.importRemote === true) return executeLabelFor("import");
  if (extra.rebuild === true) return executeLabelFor("rebuild");
  return flowLabel;
}

/** What the dialog's one live region says in `phase`, and how it looks (hidden while it says nothing). */
function phaseAnnouncement(phase: Phase, executeLabel: string, slow: boolean, readOnlyDifferences?: string): { text: string; className: string } {
  if (phase.kind === "loading") {
    const slowNote = slow ? dryRunSlowNote(DRY_RUN_SLOW_MS) : null;
    return { text: slowNote ? `${ui(phase.text)} ${slowNote}` : ui(phase.text), className: "admin-dialog-text cp-working" };
  }
  if (phase.kind === "differences") {
    return { text: readOnlyDifferences ?? differencesIntro(phase.differences.pages.length, phase.differences.views), className: "cp-publish-notice" };
  }
  // A refusal says itself in its own `role="alert"` below. A notice does not name the button, so it is added.
  if (phase.kind === "plan" && phase.notice) {
    return { text: [ui(phase.notice), planReadyAnnouncement(phase.plan, executeLabel)].filter(Boolean).join(" "), className: "cp-publish-notice" };
  }
  // The focus stays on «Άκυρο» when a plan arrives, so the button to press is named here, out of sight.
  const text = phase.kind === "plan" ? planReadyAnnouncement(phase.plan, executeLabel) : phase.kind === "done" ? ui(doneNotice(phase.done.steps)) : "";
  const visible = phase.kind === "done" && text;
  return { text, className: visible ? "cp-publish-notice" : "cp-visually-hidden" };
}

/** The ids of a plan's warnings and of its summary sentence inside the dialog `id`. */
function planDescriptionIds(id: string): { warningsId: string; summaryId: string } {
  return { warningsId: `${id}-plan-warnings`, summaryId: `${id}-plan-summary` };
}

/**
 * The `aria-describedby` of the control that takes the focus when `plan` arrives: its warnings and its summary. The
 * focus moving there is all a screen reader says, so without them the plan would be confirmed unheard.
 */
export function planDescribedBy(id: string, plan: Pick<OperationPlan, "warnings">): string {
  const { warningsId, summaryId } = planDescriptionIds(id);
  return plan.warnings.length > 0 ? `${warningsId} ${summaryId}` : summaryId;
}


type Phase =
  /** `running`: the confirmed run is under way — no button to press by mistake, focus on the sentence. */
  | { kind: "loading"; text: string; running?: boolean }
  | { kind: "plan"; plan: OperationPlan; notice: string | null }
  | { kind: "done"; done: OperationDone }
  | { kind: "differences"; differences: UpgradeDifferences }
  | {
      kind: "error";
      message: string;
      code: string | null;
      steps: StepReport[];
      lines: string[];
      fields: FieldLink[];
      technician: string | null;
      field: string | null;
      /** The refusal's `reason` (its details): which next command fits (`refusalNextStep`). */
      reason: string | null;
      lost: boolean;
    };

/**
 * The end of a finished operation, one short screen: «Έγινε: …», the live address, any warning, the steps folded away,
 * and the buttons. It adds no live region: the dialog's one says it is done.
 */
export function OperationDoneScreen({ done, title, settings, actions }: { done: OperationDone; title: string; settings: ReactNode; actions: ReactNode }) {
  return (
    <>
      <p className="cp-done-title">
        <Check aria-hidden="true" size={18} /> {ui("Έγινε: {title}", { title: menuTitle(title) })}
      </p>
      {done.url ? (
        <p className="admin-dialog-text">
          {ui("Διεύθυνση:")}{" "}
          <a href={done.url} target="_blank" rel="noopener noreferrer">
            {done.url}
            <NewTabNote />
          </a>
        </p>
      ) : null}
      {done.warnings.length > 0 ? (
        <details className="cp-done-steps">
          <summary>{ui("Σημειώσεις ({count})", { count: done.warnings.length })}</summary>
          <Sentences lines={done.warnings} />
        </details>
      ) : null}
      <details className="cp-done-steps">
        <summary>{ui("Βήματα")}</summary>
        <StepList steps={done.steps} operation={done.operation} />
      </details>
      {settings ? <div className="admin-dialog-actions">{settings}</div> : null}
      {actions}
    </>
  );
}

/** What «Αποδοχή αυτών των διαφορών» sends: the confirmation of the same plan, naming exactly these differences. */
export function acceptDifferencesRequest(extra: Record<string, unknown>, differences: Pick<UpgradeDifferences, "planHash" | "differencesHash">) {
  return { ...extra, confirm: true, planHash: differences.planHash, acceptDifferences: differences.differencesHash };
}

/** One picture of a differing view, under its caption. */
function DifferencePicture({ caption, src, alt }: { caption: string; src: string; alt: string }) {
  return (
    <figure>
      <figcaption>{ui(caption)}</figcaption>
      {/* eslint-disable-next-line @next/next/no-img-element -- a PNG the editor's own route serves; next/image cannot optimise it */}
      <img src={src} alt={alt} loading="lazy" />
    </figure>
  );
}

/**
 * The page differences that stopped an upgrade (RS-UPG-SAFE): each differing view with its pictures side by side,
 * then the buttons. `closeButton` (the default, with the focus) sends nothing; without `onAccept` the screen is only read.
 */
export function DifferencesScreen({ differences, closeButton, onAccept }: { differences: UpgradeDifferences; closeButton: ReactNode; onAccept?: () => void }) {
  return (
    <>
      {differences.allowed.length > 0 ? <p className="admin-dialog-text">{allowedDifferencesLine(differences.allowed)}</p> : null}
      {/* A scrolling list takes the keyboard focus, so it scrolls without a mouse. */}
      <div className="cp-differences" role="region" aria-label={ui(DIFFERENCES_TITLE)} tabIndex={0}>
        {differences.pages.map((page) => (
          <section key={page.before} className="cp-difference">
            <h3>{differenceHeading(page)}</h3>
            <div className="cp-difference-pair">
              <DifferencePicture caption={BEFORE_CAPTION} src={pictureUrl(differences.slug, page.before, differences.live)} alt={beforeAlt(page.path)} />
              <DifferencePicture caption={AFTER_CAPTION} src={pictureUrl(differences.slug, page.after, differences.live)} alt={afterAlt(page.path)} />
            </div>
          </section>
        ))}
      </div>
      <div className="admin-dialog-actions">
        {closeButton}
        {onAccept ? (
          <button type="button" className="admin-dialog-button" onClick={onAccept}>
            {ui(ACCEPT_DIFFERENCES_LABEL)}
          </button>
        ) : null}
      </div>
    </>
  );
}

export function OperationDialog({
  title,
  description,
  run,
  executeLabel,
  rebuildable = false,
  testOption,
  doctorKeyOption = false,
  doneAction,
  onRefused,
  onCommand,
  siteSlug,
  editor,
  planAction,
  onHandOff,
  answered,
  answeredPlan,
  onStopCancelled,
  readOnlyDifferences,
  onClose,
  onDone,
}: {
  /** With `answered`: the plan that run confirmed, so «Αποδοχή αυτών των διαφορών» runs it again in the tray with its steps. */
  answeredPlan?: OperationPlan;
  /** «Άκυρο» on the plan or the page differences of a stopped run the tray holds: its row then says it was cancelled. */
  onStopCancelled?: () => void;
  /** The differences are only looked at (the live pages after a deploy): this sentence opens them, with «Κλείσιμο» alone. */
  readOnlyDifferences?: string;
  /** Opened from an editor: the refused checks' and the warnings' «Μετάβαση» open their field there, in place (UXF-12). */
  editor?: MissingEditor;
  /**
   * The activity tray takes the confirmed run (plan 62 Phase 5): the confirm button hands the request over and the opener
   * closes the dialog, so the Owner keeps working. «Βήμα-βήμα» still runs here (each step comes back as a plan).
   */
  onHandOff?: (handOff: HandOff) => void;
  /** The tray's «Λεπτομέρειες»: the dialog opens on this answer instead of a new dry run (its `onDone` already ran). */
  answered?: ApiResultWithBody<OperationResponse>;
  /** One more button next to the plan's own («Άλλος τομέας ή κωδικός Google…»). */
  planAction?: DoneAction;
  title: string;
  description?: string;
  run: OperationRunner;
  /** The site the operation is about: a refusal of the publish checks then offers «Μετάβαση» to each field. */
  siteSlug?: string;
  /** The flow's own confirm button (`executeLabelFor`): never a generic «Run». */
  executeLabel: string;
  /** «Δημοσίευση»: a plan with nothing to send offers «Νέα κατασκευή», and `remote_changed` offers the import. */
  rebuildable?: boolean;
  /** «Δημοσίευση» and «Πρώτη δημοσίευση…»: the test-publish choice, ticked at first when the last publish was one. */
  testOption?: { initial: boolean };
  /** «Πρώτη δημοσίευση…» and its repair: the field for the Doctor's build key (plan 66). */
  doctorKeyOption?: boolean;
  /** The button the finished operation offers next, chosen from its answer (a publish: «Κατάσταση δημοσίευσης…»). */
  doneAction?: (done: OperationDone) => DoneAction | undefined;
  /** A refusal the opener corrects itself (its form, kept as typed): `true` when it took it over. */
  onRefused?: (refusal: { code: string | null; field: string | null; message: string }) => boolean;
  /** A refusal that names another command (`refusalNextStep`) offers it as a button; the opener opens it. Without it «Έλεγχος ξανά» stays. */
  onCommand?: (command: RefusalCommand) => void;
  onClose: () => void;
  onDone?: (done: OperationDone) => void;
}) {
  const id = useId();
  const body = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "loading", text: LOADING });
  const [extra, setExtra] = useState<Record<string, unknown>>({});
  const [stepByStep, setStepByStep] = useState(false);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState(false);
  const [test, setTest] = useState(testOption?.initial === true);
  const [doctorKey, setDoctorKey] = useState("");
  // Whether a key went with the request the shown plan or refusal answers: the field's fold is decided by it, never by
  // the key being typed (a field drawn anew under the cursor would lose the focus; review R1).
  const [keySent, setKeySent] = useState(false);
  // Every request of a test publish carries `test: true`, the dry runs and the confirmation alike (it is in the hash);
  // a pasted Doctor's key goes with every request too (never kept anywhere else).
  const withTest = (body: Record<string, unknown>, testNow: boolean, keyNow: string = doctorKey) => {
    const withKey = keyNow.trim() ? { ...body, doctorBuildKey: keyNow.trim() } : body;
    return testNow ? { ...withKey, test: true } : withKey;
  };
  // The operation of the last plan or answer: the steps a refusal carries are labelled in its words.
  const [operation, setOperation] = useState<PublishOperation | null>(null);
  const [underWay, setUnderWay] = useState<RunUnderWay | null>(null);
  // The plan the Owner confirmed: «Αποδοχή αυτών των διαφορών» runs the same operation, so it is kept past the differences
  // screen (`planForAcceptance`: opened from the tray on a stopped run, that run's plan).
  const confirmedPlan = useRef<OperationPlan | null>(null);
  const progress = useRunProgress(siteSlug, underWay);
  useFocusOnChange(body, phase.kind);

  const answer = (result: ApiResultWithBody<OperationResponse>, fromRun: boolean, reported = false, confirmed = false) => {
    setUnderWay(null);
    if (result.ok) {
      const value = result.value;
      if (value.kind === "differences") {
        setOperation(value.differences.operation);
        setPhase({ kind: "differences", differences: value.differences });
        return;
      }
      setOperation(value.kind === "plan" ? value.plan.operation : value.operation);
      if (value.kind === "plan") {
        setPhase({ kind: "plan", plan: value.plan, notice: fromRun ? "Έγινε ένα βήμα. Δείτε τι απομένει." : null });
        return;
      }
      setPhase({ kind: "done", done: value });
      if (!reported) onDone?.(value);
      return;
    }
    const changed = result.code === "plan_changed" ? refusalPlan(result.body) : null;
    if (changed) {
      setPhase({ kind: "plan", plan: changed, notice: result.message });
      return;
    }
    const field = typeof result.body?.field === "string" ? result.body.field : null;
    if (onRefused?.({ code: result.code, field, message: result.message })) return;
    const lines = [...stringList(result.body?.blocking), ...stringList(result.body?.problems), ...stringList(result.body?.warnings)];
    // A confirmed run that got no answer may have run: the line says so, and «Έλεγχος κατάστασης» finds out (B5-12).
    const lost = confirmed && result.status === null;
    setPhase({
      kind: "error",
      message: operationErrorWords(result, { confirmed }),
      code: result.code,
      steps: refusalSteps(result.body),
      lines,
      fields: refusalFields(result.body),
      technician: result.technician ?? null,
      field,
      reason: typeof result.body?.reason === "string" ? result.body.reason : null,
      lost,
    });
  };

  const plan = async (nextExtra: Record<string, unknown>, testNow: boolean = test) => {
    setExtra(nextExtra);
    setTyped("");
    setTypedError(false);
    setKeySent(doctorKey.trim() !== "");
    setPhase({ kind: "loading", text: LOADING });
    answer(await run(withTest(nextExtra, testNow)), false);
  };

  const changeTest = (checked: boolean) => {
    setTest(checked);
    void plan(extra, checked);
  };
  const testChoice = testOption ? <TestPublishChoice id={id} checked={test} onChange={changeTest} /> : null;
  // Open only where the key is needed (its step asks, the refusal names it, or a key was just sent); else folded away (B5-15).
  const doctorKeyField = (steps: readonly StepReport[], field: string | null) =>
    doctorKeyOption ? (
      <DoctorKeySection id={id} value={doctorKey} open={doctorKeyOpen({ steps, field, sent: keySent })} onChange={setDoctorKey} onCheck={() => void plan(extra)} />
    ) : null;

  // The dry run, once, when the dialog opens.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // Reopened from the tray («Λεπτομέρειες»): its answer is shown as it came, without a new dry run (and, like a
    // request's answer, after this render).
    const first = answered ? Promise.resolve(answered) : run(withTest({}, test));
    void first.then((result) => answer(result, false, answered !== undefined));
    // `answer` and `run` are stable for the dialog's life: it is mounted per flow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const execute = async (event: FormEvent) => {
    event.preventDefault();
    if (phase.kind !== "plan") return;
    const current = phase.plan;
    const typedNeeded = needsTypedConfirmation(current);
    // The name to type is the plan's own slug, the one `isConfirmedExecution` compares it with.
    if (typedNeeded && !typedConfirmationMatches(typed, current.slug)) {
      setTypedError(true);
      document.getElementById(`${id}-typed`)?.focus();
      return;
    }
    // Only for an operation that honours it (the checkbox is hidden for the others; a leftover tick is not sent).
    const stepWise = stepByStep && offersStepByStep(current.operation);
    const request = {
      ...extra,
      confirm: true,
      planHash: current.planHash,
      ...(stepWise ? { stepByStep: true } : {}),
      ...(typedNeeded ? { typedConfirmation: typed.trim() } : {}),
    };
    const startedAt = Date.now();
    confirmedPlan.current = current;
    if (onHandOff && !stepWise) {
      onHandOff({ plan: current, startedAt, request: run(withTest(request, test)) });
      return;
    }
    setKeySent(doctorKey.trim() !== "");
    setPhase({ kind: "loading", text: RUNNING, running: true });
    setUnderWay({ plan: current, startedAt });
    answer(await run(withTest(request, test)), stepWise, false, true);
  };

  const acceptDifferences = async (differences: UpgradeDifferences) => {
    const plan = planForAcceptance(confirmedPlan.current, { answered, answeredPlan });
    const startedAt = Date.now();
    const request = run(withTest(acceptDifferencesRequest(extra, differences), test));
    // Like `execute`: the run (20+ minutes) goes to the activity tray, not into a dialog that cannot be closed.
    if (onHandOff && plan) {
      onHandOff({ plan, startedAt, request });
      return;
    }
    setPhase({ kind: "loading", text: RUNNING, running: true });
    if (plan) setUnderWay({ plan, startedAt });
    answer(await request, false, false, true);
  };

  const { warningsId, summaryId } = planDescriptionIds(id);
  const planDescription = phase.kind === "plan" ? planDescribedBy(id, phase.plan) : undefined;
  const buttonLabel = confirmLabel(executeLabel, extra);

  const cancels = closeCancels(phase.kind, readOnlyDifferences !== undefined);
  // «Άκυρο» on the plan or the page differences of a stopped run ends it: the tray row that held it says so.
  const closeOrCancel = () => {
    if (cancels) onStopCancelled?.();
    onClose();
  };
  const closeButton = (focus: boolean, weight: "quiet" | "main" = "quiet") => (
    <button
      type="button"
      className={`admin-dialog-button ${weight === "main" ? "admin-dialog-primary" : "admin-dialog-quiet"}`}
      onClick={closeOrCancel}
      aria-describedby={focus ? planDescription : undefined}
      {...(focus ? { [AUTOFOCUS]: "" } : {})}
    >
      {ui(cancels ? CANCEL : CLOSE)}
    </button>
  );

  // While the confirmed run is under way, Esc (or a close the browser forces) never hides its answer: the dialog
  // stays, or is shown again (a new `key` opens it anew), and says why.
  const [reopened, setReopened] = useState(0);
  const running = phase.kind === "loading" && phase.running === true;
  const keepOpen = () => {
    setReopened((count) => count + 1);
    setPhase({ kind: "loading", text: RUNNING_KEPT_OPEN, running: true });
  };

  // The dry run is slow after `DRY_RUN_SLOW_MS`: the dialog's one live region says so, once (never a second region).
  const dryRunning = phase.kind === "loading" && !phase.running;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!dryRunning) return;
    const timer = window.setTimeout(() => setSlow(true), DRY_RUN_SLOW_MS);
    // Each new check counts from zero: the note is cleared when this one ends.
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [dryRunning]);
  const announced = phaseAnnouncement(phase, buttonLabel, slow, readOnlyDifferences);
  // Every sentence the dialog shows now: when one sends the Owner to «Ρυθμίσεις δημοσίευσης…», the button is here.
  const shown =
    phase.kind === "plan"
      ? [...phase.plan.warnings, ...stepMessages(phase.plan.steps)]
      : phase.kind === "done"
        ? [...phase.done.warnings, ...stepMessages(phase.done.steps)]
        : phase.kind === "error"
          ? [phase.message, ...phase.lines, ...stepMessages(phase.steps)]
          : [];
  const settingsButton = <SettingsForMessages messages={shown} codes={[phase.kind === "error" ? phase.code : null]} />;

  return (
    <Dialog key={reopened} open lightDismiss={false} title={phase.kind === "differences" ? ui(DIFFERENCES_TITLE) : title} description={description} onClose={running ? keepOpen : onClose} wide>
      <style href="cp-publish-dialogs" precedence="default">
        {PUBLISH_DIALOG_STYLES}
      </style>
      <div ref={body}>
        {/* One live region for the dialog's whole life, its text changed per phase: a region inserted already
            filled is not reliably announced, and the focus moving to a button would speak over it. While the
            confirmed run is under way it holds the focus (no «Κλείσιμο» then: a second Enter would hide the answer). */}
        <p className={announced.className} role="status" {...(running ? { tabIndex: -1, [AUTOFOCUS]: "" } : {})}>
          {phase.kind === "loading" ? <Spinner size={16} /> : null}
          {announced.text}
        </p>
        {phase.kind === "loading" && !phase.running ? <DryRunClock /> : null}
        {phase.kind === "loading" && !phase.running ? <div className="admin-dialog-actions">{closeButton(true)}</div> : null}
        {/* Not a live region: the step and the clock change often; the sentence above says the run is under way. */}
        <OperationDialogProgress running={running} stepLine={progress.stepLine} share={progress.share} elapsedLine={progress.elapsedLine} title={title} />

        {phase.kind === "plan" ? (
          <form onSubmit={execute} noValidate>
            {testChoice}
            {doctorKeyField(phase.plan.steps, null)}
            <Sentences lines={phase.plan.warnings} id={warningsId} />
            {siteSlug ? <FieldLinks slug={siteSlug} fields={phase.plan.warningFields ?? []} intro={WARNING_LINKS_INTRO} editor={editor} /> : null}
            <StepList steps={phase.plan.steps} operation={phase.plan.operation} />
            <p className="admin-dialog-text" id={summaryId}>
              {ui(planSummary(phase.plan, buttonLabel))}
            </p>
            {pendingSteps(phase.plan).length > 0 ? (
              <OperationDialogPlanOptions
                id={id}
                plan={phase.plan}
                stepByStep={stepByStep}
                onStepByStep={setStepByStep}
                typed={typed}
                typedError={typedError}
                describedBy={planDescription}
                onTyped={(value) => {
                  setTyped(value);
                  setTypedError(false);
                }}
              />
            ) : null}
            <OperationDialogPlanActions
              phase={phase}
              cancelButton={closeButton(planFocusTarget(phase.plan) === "cancel")}
              settingsButton={settingsButton}
              planAction={planAction}
              rebuildable={rebuildable}
              extra={extra}
              buttonLabel={buttonLabel}
              describedBy={planDescription}
              plan={plan}
            />
          </form>
        ) : null}

        {phase.kind === "differences" ? (
          <DifferencesScreen
            differences={phase.differences}
            closeButton={closeButton(true)}
            onAccept={readOnlyDifferences === undefined ? () => void acceptDifferences(phase.differences) : undefined}
          />
        ) : null}

        {phase.kind === "done" ? <OperationDoneScreen done={phase.done} title={title} settings={settingsButton} actions={<DoneActions action={doneAction?.(phase.done)} close={closeButton} />} /> : null}

        {phase.kind === "error" ? (
          <>
            <Sentences lines={phase.lines} />
            <TechnicianFold command={phase.technician} />
            {siteSlug ? <FieldLinks slug={siteSlug} fields={phase.fields} editor={editor} /> : null}
            <StepList steps={phase.steps} operation={operation} />
            {testChoice}
            {/* A refused key is corrected here: «Έλεγχος κλειδιού» asks for the plan again with the new one. */}
            {doctorKeyField(phase.steps, phase.field)}
            {/* The banner's one action sits inside it (E18): the settings when the message names them, else the refusal's way on. */}
            <Banner
              title={ui("Δεν έγινε: {title}", { title: menuTitle(title) })}
              action={
                <SettingsForMessages
                  messages={shown}
                  codes={[phase.code]}
                  otherwise={<RefusalNextButton code={phase.code} reason={phase.reason} lost={phase.lost} onCommand={onCommand} onCheckAgain={() => void plan(extra)} />}
                />
              }
            >
              {refusalWords(phase.code, phase.message)}
            </Banner>
            <div className="admin-dialog-actions">
              {closeButton(true)}
              {rebuildable && phase.code === "remote_changed" ? (
                <button type="button" className="admin-dialog-button" onClick={() => void plan({ importRemote: true })}>
                  {ui(IMPORT_REMOTE_LABEL)}
                </button>
              ) : null}
            </div>
          </>
        ) : null}
        <WordsLink />
      </div>
    </Dialog>
  );
}
