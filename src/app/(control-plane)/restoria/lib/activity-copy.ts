/**
 * The activity tray's words and small decisions (plan 62 Phase 5, option B, contract §3.10): a confirmed publish (or
 * any site operation) runs in a corner box while the Owner keeps working — its steps and clock while the request runs,
 * then the build on Cloudflare, read every `BUILD_POLL_MS` until it is online or failed. Pure, so a node test pins it;
 * `components/publish-tray.tsx` draws it and `components/activity-store.ts` keeps what survives a page change.
 *
 * Imported by client components: types only from server modules (`control-plane-gate.test.ts`).
 */
import { ui } from "@/lib/ui-text";
import type { ApiResultWithBody } from "../components/site-api";
import type { OperationPlan, OperationResponse, PublishBadge, PublishStatus } from "../publish/types";
import { BUILD_PROBLEM_LABELS, buildProblemOf, type BuildProblem } from "./attention-copy";
import { bulkActivity, bulkCounts, bulkStatusLine, bulkTally, type BulkRunView } from "./bulk-upgrade";
import { badgeLabel, BUILD_STEP_OF, type BuildStepPosition, clockText, LOST_ANSWER_MESSAGE, PUBLISH_MENU_LABELS, RETRY_BUILD_LABEL, usualBuildDuration } from "./publish-copy";

/** The tray reads the build's status this often until it ends (the status dialog's own rhythm). */
export const BUILD_POLL_MS = 10_000;

/** How long a Workers Build usually takes (plan 61: ≈4.5 minutes for a site's first build, 2–3 minutes later ones): the bar fills over it, never past 95 %. */
export const USUAL_BUILD_MS = 270_000;
export const LATER_BUILD_MS = 150_000;
const BUILD_BAR_LIMIT = 0.95;

/** An activity older than this, found when a page opens, is forgotten: whatever it was has long ended. */
export const ACTIVITY_MAX_AGE_MS = 60 * 60 * 1000;

/** What a page change keeps (sessionStorage `restoria:activity`, a list with one entry per site): the site, the request or its build, and when. */
export interface StoredActivity {
  readonly slug: string;
  readonly kind: "publish" | "build";
  readonly startedAt: number;
  /** The plan's build step, so a page change keeps the line «Βήμα 3 από 3 · …» (E13). */
  readonly step?: BuildStepPosition;
}

/** The build step a stored entry names, when it looks like one. */
function parseStoredStep(value: unknown): BuildStepPosition | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { number, total, title } = value as Record<string, unknown>;
  if (typeof number !== "number" || typeof total !== "number" || typeof title !== "string") return undefined;
  if (!Number.isInteger(number) || !Number.isInteger(total) || number < 1 || number > total) return undefined;
  return { number, total, title };
}

/** The stored activity, when `raw` holds one young enough to follow; else `null` (missing, broken or too old). */
export function parseStoredActivity(raw: string | null, now: number): StoredActivity | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { slug, kind, startedAt, step } = value as Record<string, unknown>;
  if (typeof slug !== "string" || slug === "") return null;
  if (kind !== "publish" && kind !== "build") return null;
  if (typeof startedAt !== "number" || !Number.isFinite(startedAt)) return null;
  if (now - startedAt > ACTIVITY_MAX_AGE_MS) return null;
  const parsedStep = parseStoredStep(step);
  return parsedStep ? { slug, kind, startedAt, step: parsedStep } : { slug, kind, startedAt };
}

/** The stored activities, newest first: one entry per site, the entry of the earlier version (a single object) included. Broken and old ones are dropped. */
export function parseStoredActivities(raw: string | null, now: number): StoredActivity[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  const entries = Array.isArray(value) ? value : [value];
  const activities: StoredActivity[] = [];
  for (const entry of entries) {
    const activity = parseStoredActivity(JSON.stringify(entry), now);
    if (activity && !activities.some((kept) => kept.slug === activity.slug)) activities.push(activity);
  }
  return activities;
}

/** `activity` first, replacing the earlier entry of its site (the other sites' entries stay). */
export function withStoredActivity(list: readonly StoredActivity[], activity: StoredActivity): StoredActivity[] {
  return [activity, ...list.filter((entry) => entry.slug !== activity.slug)];
}

/** The list without the site's entry (its build ended, or its tray was closed). */
export function withoutStoredActivity(list: readonly StoredActivity[], slug: string): StoredActivity[] {
  return list.filter((entry) => entry.slug !== slug);
}

/**
 * The tray's rows with `row` on top: a site's new run replaces that site's earlier row once it ended, never while its
 * request still runs (a second «Δημοσίευση» is refused as busy by the server; the first run's answer must not be lost),
 * and no other site's row (UXF-24: every activity keeps its row).
 */
export function trayListWith<T extends { readonly site: { readonly slug: string }; readonly state: { readonly phase: string } }>(rows: readonly T[], row: T): T[] {
  return [row, ...rows.filter((other) => other.site.slug !== row.site.slug || other.state.phase === "running")];
}

/** The tray's colour family (the kit's `StatusTone`). */
type TrayTone = "ok" | "build" | "fail" | "warn" | "local";
type TrayStepState = "done" | "now" | "todo" | "failed";

/** Where the tray stands. */
export type TrayState =
  /** The confirmed request runs: `stepIndex` is the plan's step the audit log names last (`null` before the first). */
  | { readonly phase: "running"; readonly title: string; readonly plan: Pick<OperationPlan, "operation" | "steps">; readonly startedAt: number; readonly stepIndex: number | null }
  /** The request ended and Cloudflare builds; `status` is the last answer (`null` before the first). */
  | {
      readonly phase: "building";
      readonly siteName: string;
      readonly startedAt: number;
      readonly status: (Pick<PublishStatus, "build"> & Partial<Pick<PublishStatus, "liveSha">>) | null;
      /** Found again after a page change as a request: whether a build runs is not known until the first status (UXF-24). */
      readonly unconfirmed?: boolean;
      /** The flow's word before the first status: the site's first build (the slow one) (UXF3-O, C3-04). */
      readonly firstBuild?: boolean;
      /** Where the plan's build step stands among its steps: the line says «Βήμα 3 από 3 · …» like the run did (E13). */
      readonly step?: BuildStepPosition;
    }
  /** The build ended: online, a problem «Νέα κατασκευή» fixes, or another badge. */
  /** `retryRefusal`: the reason the editor gave for refusing «Νέα κατασκευή» (shown under the box; the button works again). */
  | { readonly phase: "built"; readonly siteName: string; readonly badge: PublishBadge; readonly problem: BuildProblem | null; readonly retryRefusal?: string }
  /** The request ended with nothing left to build. */
  | { readonly phase: "done"; readonly title: string }
  /** The request was refused or failed; «Λεπτομέρειες» shows why. `unanswered`: no answer came back at all, so it may have run (UXF-18). */
  | { readonly phase: "refused"; readonly title: string; readonly message: string; readonly unanswered?: boolean }
  /**
   * The run stopped before sending anything and waits for the Owner's choice: page differences to look at (RS-UPG-SAFE)
   * or a step that needs them. Not a failure: no red, no «Ξανά»; «Λεπτομέρειες» shows the choice.
   */
  | { readonly phase: "stopped"; readonly title: string; readonly message: string }
  /** The Owner cancelled a stopped run: nothing was sent. */
  | { readonly phase: "cancelled"; readonly title: string }
  /** «Αναβάθμιση όλων…»: the editor's background run (`ticking`: it moves on by itself); it has no site of its own (UXF-24 review). */
  | { readonly phase: "bulk"; readonly run: BulkRunView; readonly ticking: boolean };

interface TrayView {
  readonly title: string;
  readonly tone: TrayTone;
  readonly progress: number | null;
  readonly clock?: string;
  readonly steps?: readonly { readonly label: string; readonly state: TrayStepState }[];
  /** One more sentence under the title (what to do, or why it failed). */
  readonly note?: string;
  /** `false`: the box has no ✕ (its request still runs, so its answer must stay visible); otherwise it can be closed. */
  readonly closable?: boolean;
}

/** Under a running box that has no ✕: when it can be closed. */
export const RUNNING_CLOSE_NOTE = "Η ενέργεια συνεχίζει· το κουτί κλείνει με ✕ όταν τελειώσει.";

/** «Δουλέψτε κανονικά…»: the sentence that says the box never blocks the work. */
export const KEEP_WORKING_NOTE = "Δουλέψτε κανονικά· η ενέργεια συνεχίζει εδώ. Μην κλείσετε τον επεξεργαστή.";

function runningView(state: Extract<TrayState, { phase: "running" }>, now: number): TrayView {
  const total = state.plan.steps.length;
  const current = state.stepIndex ?? 0;
  const steps = state.plan.steps.map((step, index) => ({
    label: step.title,
    state: index < current ? ("done" as const) : index === current ? ("now" as const) : ("todo" as const),
  }));
  // Every line names its step from the first moment, with the same total throughout: before the audit log names one, the first is under way (E13).
  const title = total === 0 ? ui(state.title) : ui("Βήμα {number} από {total} · {title}", { number: current + 1, total, title: ui(state.plan.steps[current].title) });
  const progress = total > 0 ? (current + 0.5) / total : null;
  // No ✕ while the request runs (its answer must stay visible): the note says when the box can be closed (UXF2-B5-B, B5-14).
  const note = `${ui(KEEP_WORKING_NOTE)} ${ui(RUNNING_CLOSE_NOTE)}`;
  return { title, tone: "build", progress, clock: clockText(now - state.startedAt), steps, note, closable: false };
}

/**
 * Whether the build is the site's first (the slow one). Once a status answered, the status dialog's own fact decides: no
 * live version yet. That also covers a build found again after a page change and «Νέα κατασκευή», which have no flow to
 * ask (UXF3-P2 review F1). Before it, the flow's `firstBuild`.
 */
function isFirstBuild(state: Extract<TrayState, { phase: "building" }>): boolean {
  const liveSha = state.status?.liveSha;
  if (liveSha !== undefined) return liveSha === null;
  return state.firstBuild === true;
}

function buildingView(state: Extract<TrayState, { phase: "building" }>, now: number): TrayView {
  const { step } = state;
  const stepLine = step ? ui("Βήμα {number} από {total} · {title}", { number: step.number, total: step.total, title: ui(step.title) }) : null;
  // A request found again after a page change may already be online: it says it is being checked, not «κατασκευάζεται».
  if (state.unconfirmed && state.status === null) {
    const checking = ui("{name}: ελέγχεται η δημοσίευση…", { name: state.siteName });
    return { title: stepLine ?? checking, tone: "build", progress: null, clock: clockText(Math.max(0, now - state.startedAt)), ...(stepLine ? { note: checking } : {}) };
  }
  const cloudflareStart = Date.parse(state.status?.build?.startedAt ?? "");
  const startedAt = Number.isNaN(cloudflareStart) ? state.startedAt : cloudflareStart;
  const elapsed = Math.max(0, now - startedAt);
  const firstBuild = isFirstBuild(state);
  const usual = ui("Στο Cloudflare ({usual}). Δουλέψτε κανονικά.", { usual: ui(usualBuildDuration(firstBuild)) });
  return {
    title: stepLine ?? ui("{name}: κατασκευάζεται…", { name: state.siteName }),
    tone: "build",
    progress: Math.min(BUILD_BAR_LIMIT, elapsed / (firstBuild ? USUAL_BUILD_MS : LATER_BUILD_MS)),
    clock: clockText(elapsed),
    note: usual,
  };
}

/** Said under a build that starts again, until the answer (the status dialog's own sentence). */
export const RETRYING_BUILD_NOTE = "Η κατασκευή ξεκινά ξανά…";

/** «Δεν έγινε: Νέα κατασκευή.» and the editor's reason, under a box whose retry was refused. */
function retryRefusalNote(reason: string | undefined): string | undefined {
  if (!reason) return undefined;
  return `${ui("Δεν έγινε: {title}", { title: ui(RETRY_BUILD_LABEL) })}. ${ui(reason)}`;
}

function builtView(state: Extract<TrayState, { phase: "built" }>, retrying: boolean): TrayView {
  // A full green bar says «done» for a site that is online only (UXF2-B5-B, B5-31); a failed build shows a full red bar
  // (Owner E13, 2026-11-25), and any other badge has nothing to fill.
  const note = retrying ? ui(RETRYING_BUILD_NOTE) : retryRefusalNote(state.retryRefusal);
  if (state.problem) return { title: `${state.siteName}: ${ui(BUILD_PROBLEM_LABELS[state.problem])}`, tone: "fail", progress: 1, ...(note ? { note } : {}) };
  if (state.badge !== "online") return { title: `${state.siteName}: ${ui(badgeLabel(state.badge))}`, tone: "warn", progress: null, ...(note ? { note } : {}) };
  return { title: `${state.siteName}: ${ui(badgeLabel(state.badge))}`, tone: "ok", progress: 1 };
}

/** The state of the bulk upgrade's row for the editor's answer (`ticking`: the run moves on by itself). */
export function bulkTrayState(run: BulkRunView, ticking: boolean): Extract<TrayState, { phase: "bulk" }> {
  return { phase: "bulk", run, ticking };
}

function bulkView(state: Extract<TrayState, { phase: "bulk" }>): TrayView {
  const { run, ticking } = state;
  const counts = bulkCounts(run.sites);
  // «Διακοπή» was pressed while a site is still being built: the row follows it and says the run stops after it (UXF-24 re-review N4).
  if (ticking && run.paused) return { title: ui("Η αναβάθμιση σταματά μετά τον τρέχοντα ιστότοπο…"), tone: "build", progress: null, note: bulkTally(run) };
  // While it moves: what it does now, and how many sites are online or failed of all. After it: the sentence of how it stands.
  if (ticking) {
    const share = counts.total > 0 ? (counts.live + counts.failed + counts.differ) / counts.total : null;
    return { title: bulkActivity(run.next), tone: "build", progress: share, note: bulkTally(run) };
  }
  const clean = run.phase === "done" && counts.failed === 0 && counts.differ === 0 && !run.paused;
  return { title: bulkStatusLine(run), tone: clean ? "ok" : "warn", progress: run.phase === "done" ? 1 : null, note: run.sites.length > 0 ? bulkTally(run) : undefined };
}

/** What a request found again after a page change is called while no answer says more. */
const FOUND_AGAIN_TITLE = "Δημοσίευση";

/**
 * The state once a status shows that no build runs (any more). A row that follows a build ends in the badge it reads.
 * A request found again after a page change (`unconfirmed`) whose first status shows no build may still run on the server
 * or have been lost, so it says no answer came, unless the site is online on the revision that was published (UXF-24 review).
 */
export function stateOnceBuildEnded(
  current: Extract<TrayState, { phase: "building" }>,
  status: Pick<PublishStatus, "badge" | "revision" | "publishedRevision" | "build" | "buildKeyRefused">,
): TrayState {
  if (current.unconfirmed && current.status === null) {
    const confirmedOnline = status.badge === "online" && status.publishedRevision === status.revision;
    if (!confirmedOnline) return refusedState(FOUND_AGAIN_TITLE, { status: null, message: "" });
  }
  return { phase: "built", siteName: current.siteName, badge: status.badge, problem: buildProblemOf(status) };
}

/** A status poll found no build running: the row's state after it (a row that is no longer building is left alone). */
export function stateAfterBuildPoll(state: TrayState, status: Parameters<typeof stateOnceBuildEnded>[1]): TrayState {
  return state.phase === "building" ? stateOnceBuildEnded(state, status) : state;
}

/** What the tray shows for `state` at `now`; `retrying`: «Νέα κατασκευή» was pressed and has no answer yet. */
export function trayView(state: TrayState, now: number, { retrying = false }: { retrying?: boolean } = {}): TrayView {
  if (state.phase === "bulk") return bulkView(state);
  if (state.phase === "running") return runningView(state, now);
  if (state.phase === "building") return buildingView(state, now);
  if (state.phase === "built") return builtView(state, retrying);
  if (state.phase === "done") return { title: ui("Έγινε: {title}", { title: ui(state.title) }), tone: "ok", progress: 1 };
  // A stop that waits for the Owner is calm, not a failure (E13: red is for a failed run).
  if (state.phase === "stopped") return { title: ui("{title}: περιμένει την επιλογή σας", { title: ui(state.title) }), tone: "warn", progress: null, note: ui(state.message) };
  if (state.phase === "cancelled") return { title: ui("Ακυρώθηκε: {title}", { title: ui(state.title) }), tone: "local", progress: null, note: ui(CANCELLED_NOTE) };
  // A lost answer keeps its cause (the editor is not answering) and adds that the action may have run (UXF-18).
  if (state.unanswered) {
    const note = [state.message ? ui(state.message) : "", ui(LOST_ANSWER_MESSAGE)].filter(Boolean).join(" ");
    return { title: ui("Δεν ήρθε απάντηση: {title}", { title: ui(state.title) }), tone: "warn", progress: null, note };
  }
  return { title: ui("Δεν έγινε: {title}", { title: ui(state.title) }), tone: "fail", progress: null, note: ui(state.message) };
}

/**
 * Said when the request of a confirmed run got no answer (the editor closed, the connection dropped): the run may have
 * reached Cloudflare or GitHub, so «Δεν έγινε» would be a guess (UXF-18). One sentence with the operation dialog's
 * (`publish-copy.ts`, UXF2-B5-F).
 */
export { LOST_ANSWER_MESSAGE };

/** The refused tray state for a failed answer: a refusal says «Δεν έγινε», a lost answer (`status` `null`) says it is unknown (its own cause stays in `message`). */
export function refusedState(title: string, answer: { readonly status: number | null; readonly message: string }): Extract<TrayState, { phase: "refused" }> {
  if (answer.status === null) return { phase: "refused", title, message: answer.message, unanswered: true };
  return { phase: "refused", title, message: answer.message };
}

/**
 * The state after «Νέα κατασκευή» failed: a refusal the editor answered keeps the built box, with its reason and the
 * button working again (UXF2-B5-B review F2); a lost answer is the refused state, whose button opens the status, as
 * the build may have started.
 */
export function stateAfterRetryRefusal(state: TrayState, answer: { readonly status: number | null; readonly message: string }): TrayState {
  if (state.phase !== "built" || answer.status === null) return refusedState(RETRY_BUILD_LABEL, answer);
  return { ...state, retryRefusal: answer.message };
}

/** Said when an answer is a plan again (a step needs the Owner): «Λεπτομέρειες» shows what. */
export const NEEDS_YOU_MESSAGE = "Η ενέργεια σταμάτησε σε ένα βήμα που χρειάζεται εσάς· δείτε τις λεπτομέρειες.";

/** Said when an upgrade stopped on page differences (RS-UPG-SAFE): nothing was sent, the choice is the Owner's. */
export const DIFFERENCES_WAIT_MESSAGE = "Βρέθηκαν διαφορές σε σελίδες· δεν στάλθηκε τίποτα. Δείτε τες στις «Λεπτομέρειες» και επιλέξτε «Αποδοχή αυτών των διαφορών» ή «Άκυρο».";

/** Under a stopped run the Owner cancelled. */
export const CANCELLED_NOTE = "Δεν στάλθηκε τίποτα· ο δημοσιευμένος ιστότοπος δεν άλλαξε.";

/** The state of a run whose answer is not `done`: it stopped and waits for the Owner (page differences, or a step for them). */
export function stoppedState(title: string, answer: OperationResponse): Extract<TrayState, { phase: "stopped" }> {
  return { phase: "stopped", title, message: answer.kind === "differences" ? DIFFERENCES_WAIT_MESSAGE : NEEDS_YOU_MESSAGE };
}

/** A stopped run the Owner cancelled from its «Λεπτομέρειες» («Άκυρο»); any other state stays as it is. */
export function stateAfterCancel(state: TrayState): TrayState {
  return state.phase === "stopped" ? { phase: "cancelled", title: state.title } : state;
}

/**
 * The plan «Αποδοχή αυτών των διαφορών» runs again (and hands to the tray with its steps): the one confirmed in this
 * dialog, else, opened from the tray's «Λεπτομέρειες» on a stopped run (`answered`), the plan that run confirmed.
 * `null`: no plan is known, so the acceptance runs in the dialog.
 */
export function planForAcceptance(confirmed: OperationPlan | null, opened: { readonly answered?: unknown; readonly answeredPlan?: OperationPlan }): OperationPlan | null {
  if (confirmed) return confirmed;
  if (opened.answered === undefined) return null;
  return opened.answeredPlan ?? null;
}

/** «Άκυρο» (not «Κλείσιμο») of the operation dialog: on a plan, or on page differences the Owner may accept. */
export function closeCancels(phase: string, readOnlyDifferences: boolean): boolean {
  return phase === "plan" || (phase === "differences" && !readOnlyDifferences);
}

/** «Λεπτομέρειες»: the dialog of the finished or refused operation, or the build's status. */
export const DETAILS_LABEL = "Λεπτομέρειες";

/** A box whose work still goes on: a request or a build running, or the upgrade run moving on or working on a site. */
export function trayInProgress(state: TrayState): boolean {
  if (state.phase === "running" || state.phase === "building") return true;
  return state.phase === "bulk" && (state.ticking || state.run.working);
}

/**
 * The folded stack's one line on a phone, when two or more boxes are open (UXF2-B12-F, B1-31). A box that has ended (done,
 * refused, built) is not «σε εξέλιξη»: then the line counts both, so a refused one is not hidden behind it (review F4).
 */
export function traySummary(states: readonly TrayState[]): string {
  const running = states.filter(trayInProgress).length;
  const ended = states.length - running;
  if (ended === 0) return ui("{count} δημοσιεύσεις σε εξέλιξη", { count: running });
  return ui("Σε εξέλιξη: {running} · Τελείωσαν: {ended}", { running, ended });
}

/** «Σύμπτυξη»: the summary's button once it has opened the boxes, to fold them again. */
export const FOLD_TRAYS_LABEL = "Σύμπτυξη";

/** What a box's button does; the component maps it to the dialog or request it opens. */
export type TrayButtonAction = "bulkDetails" | "status" | "retry" | "handover" | "answer" | "again";

/** The button of a refused run that opens its flow again, with a new dry run (a failed build's retry is `RETRY_BUILD_LABEL`). */
export const RUN_AGAIN_LABEL = "Ξανά";

interface TrayButton {
  readonly label: string;
  readonly action: TrayButtonAction;
  /** `true`: pressed already, waiting for its answer (shown `aria-disabled`, never `disabled`, so the focus stays). */
  readonly disabled?: boolean;
}

/**
 * The run's answer for «Λεπτομέρειες» once the site is built and online: the answer was written while the build still
 * ran (its build step U3 or P7 «σε εξέλιξη»), so that step is shown done, and the end screen no longer offers to follow
 * the build (`buildStillRunning` is false). Any other answer is returned as it is.
 */
export function answerOfBuiltRun(answered: ApiResultWithBody<OperationResponse>): ApiResultWithBody<OperationResponse> {
  if (!answered.ok || answered.value.kind !== "done") return answered;
  const done = answered.value;
  const buildStep = BUILD_STEP_OF[done.operation];
  if (!buildStep) return answered;
  const steps = done.steps.map((step) => (step.id === buildStep && step.state === "running" ? { ...step, state: "done" as const } : step));
  return { ok: true, value: { ...done, steps } };
}

/**
 * The buttons of a box by phase. `offersHandover`: a first publish went online, so what is left of the handover is the
 * next thing to see; `retrying`: «Νέα κατασκευή» has no answer yet (UXF2-B5-B, B5-28); `canRunAgain`: the box knows
 * which flow it ran, so a refused one can be opened again.
 */
export function trayButtons(
  state: TrayState,
  { retrying, offersHandover, canRunAgain = false, hasAnswer = false }: { retrying: boolean; offersHandover: boolean; canRunAgain?: boolean; hasAnswer?: boolean },
): TrayButton[] {
  // The bulk upgrade's dialog shows each site's line; it keeps running with that dialog closed.
  if (state.phase === "bulk") return [{ label: DETAILS_LABEL, action: "bulkDetails" }];
  if (state.phase === "building") return [{ label: PUBLISH_MENU_LABELS.status, action: "status" }];
  if (state.phase === "built") {
    const buttons: TrayButton[] = [];
    if (state.problem) buttons.push({ label: RETRY_BUILD_LABEL, action: "retry", disabled: retrying });
    if (!state.problem && offersHandover) buttons.push({ label: PUBLISH_MENU_LABELS.handover, action: "handover" });
    // A site that went online: «Λεπτομέρειες» is the end screen of the run (its title, the live address, «Κλείσιμο»), when the run's answer is known (E13).
    buttons.push({ label: DETAILS_LABEL, action: hasAnswer && !state.problem && state.badge === "online" ? "answer" : "status" });
    return buttons;
  }
  // A stopped run's choice is in its «Λεπτομέρειες» (the differences screen: «Άκυρο» or «Αποδοχή αυτών των διαφορών»); a cancelled one has nothing more.
  if (state.phase === "stopped") return [{ label: DETAILS_LABEL, action: "answer" }];
  if (state.phase === "cancelled") return [];
  // Only an answered refusal is offered again: after a lost answer the run may have happened (UXF-18).
  if (state.phase === "refused" && !state.unanswered && canRunAgain) {
    return [
      { label: RUN_AGAIN_LABEL, action: "again" },
      { label: finishedButtonLabel(state), action: "answer" },
    ];
  }
  // A lost answer has no details to show: the status tells whether the action ran (UXF-18).
  if (state.phase === "done" || state.phase === "refused") {
    return [{ label: finishedButtonLabel(state), action: state.phase === "refused" && state.unanswered ? "status" : "answer" }];
  }
  return [];
}

/**
 * The button of a finished or refused run: «Λεπτομέρειες», except for a lost answer, which has no details to show:
 * «Κατάσταση δημοσίευσης…» tells whether the action ran (UXF-18).
 */
export function finishedButtonLabel(state: Extract<TrayState, { phase: "done" | "refused" }>): string {
  return state.phase === "refused" && state.unanswered ? PUBLISH_MENU_LABELS.status : DETAILS_LABEL;
}
