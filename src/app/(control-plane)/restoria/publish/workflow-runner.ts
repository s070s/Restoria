/**
 * Runs the steps of an account workflow («Λογαριασμοί και κλειδιά…», RS-AUTO-01): plan (read only) → the Owner's
 * confirm with the plan's hash → the steps in order, each one saved in the run's row (`lib/workflow-runs.ts`) and
 * written to the audit log. The catalogue (`lib/workflow-model.ts`) says WHAT the steps are; a `WorkflowImplementation`
 * here adds the work of each one:
 * - `api` steps `run()` after their `plan()` said «θα γίνει»;
 * - `check` steps `check()` (read only);
 * - `human` steps stop the run («χρειάζεται εσάς») until `submitHumanStep` brings the pasted value and the step's
 *   `check` agrees; the run then goes on.
 *
 * One run per account at a time (`busy` for a second caller). A failed step keeps the finished ones; `fromStepId` starts
 * again at it. A provider's «slow down» (429 with a short `retry-after`) is waited out once. A pasted secret is
 * registered at once and only ever handed on in memory (`onSecret`): never to the run's row, an audit line or an error.
 */
import type { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { SiteError } from "../lib/site-error";
import { DESTRUCTIVE_CONFIRM_WORD, freshStepRuns, resumeStepId, workflowState, type HumanCard, type WorkflowDefinition, type WorkflowState, type WorkflowStepDefinition, type WorkflowStepRun } from "../lib/workflow-model";
import { createWorkflowRun, latestWorkflowRun, runById, updateWorkflowRun, type WorkflowRunRow } from "../lib/workflow-runs";
import { appendAuditSafely, WORKSPACE_LOG } from "./audit";
import { auditAction, type AuditAction } from "./audit-actions";
import { publishError } from "./errors";
import { nowOf, withSteps, type OperationDeps } from "./operation-base";
import { redact, redactedMessage, registerSecret } from "./redact";
import type { StepReport } from "./types";
import { ui } from "@/lib/ui-text";

/** The longest «slow down» a step waits for; a longer one stops the step with a sentence. */
export const MAX_WAIT_SECONDS = 120;
/** The longest value a paste box takes. */
const MAX_PASTED_LENGTH = 2000;
const SITE_ACCOUNT_PREFIX = "site:";

/** What a step's `plan()` says about it: DESIGN §2's three words, or that it is not needed. */
export type WorkflowPlanState = "exists" | "will_create" | "needs_you" | "skipped";

export interface WorkflowStepHandler {
  /** Read only (`ctx.readOnly`): what exists, what will be done, what needs a person. */
  plan(ctx: WorkflowStepContext): Promise<{ readonly state: WorkflowPlanState; readonly detail?: string }>;
  /** An `api` step's work. `outputs` are non-secret values the next steps may read from `ctx.inputs`. */
  run?(ctx: WorkflowStepContext): Promise<{ readonly detail?: string; readonly outputs?: Readonly<Record<string, string>> }>;
  /** A `check` step's read, or the check of a `human` step after the paste (`pasted` is in memory only). */
  check?(ctx: WorkflowStepContext, pasted?: string): Promise<{ readonly ok: boolean; readonly detail: string }>;
}

/** A workflow's definition and the work of each of its steps (a `human` step may have no handler: it only waits). */
export interface WorkflowImplementation {
  readonly definition: WorkflowDefinition;
  readonly handlers: Readonly<Record<string, WorkflowStepHandler>>;
}

/** What the caller gives the runner: the database, the outside world and whose accounts the run works on. */
export interface WorkflowEnv {
  readonly db: DatabaseSync;
  readonly deps: OperationDeps;
  /** `"business"`, `"client:<id>"` or `"site:<slug>"`. */
  readonly accountKey: string;
  /** Non-secret values a NEW run starts with. */
  readonly inputs?: Readonly<Record<string, string>>;
  /** Waits `ms` (tests pass a fake). */
  readonly sleep?: (ms: number) => Promise<void>;
  /** Told the value a `secret` paste box was given, once its step is done: the only place it goes (memory). */
  readonly onSecret?: (stepId: string, value: string) => void;
}

/** What a step's handler gets. */
export interface WorkflowStepContext {
  readonly deps: OperationDeps;
  readonly accountKey: string;
  /** The run's non-secret values so far (the start values and earlier steps' outputs). */
  readonly inputs: Readonly<Record<string, string>>;
  /** `true` while planning: build the provider client with `readOnly: true`. */
  readonly readOnly: boolean;
  /** One line in the audit log, for this step. */
  readonly audit: (action: AuditAction, ok: boolean, detail?: string) => void;
}

export interface WorkflowPlan {
  readonly workflowId: string;
  readonly accountKey: string;
  readonly steps: readonly StepReport[];
  readonly warnings: readonly string[];
  readonly planHash: string;
}

export interface WorkflowRunOutcome {
  readonly runId: number;
  readonly steps: readonly WorkflowStepRun[];
  readonly state: WorkflowState;
}

export interface WorkflowRunOptions {
  /** The hash of the plan the Owner confirmed; required to start a run. */
  readonly planHash?: string;
  /** The word typed to confirm a plan with a destructive step (`DESTRUCTIVE_CONFIRM_WORD`); required then. */
  readonly confirmWord?: string;
  /** Continue the latest run from this step (retry of a failed one); no plan is asked for again. */
  readonly fromStepId?: string;
}

const accountsRunning = new Set<string>();

function invalidField(field: string, sentence?: string): SiteError {
  const message = sentence ?? ui("Ο τοπικός επεξεργαστής δεν δέχτηκε το αίτημα, επειδή λείπουν ή δεν είναι σωστά κάποια στοιχεία του.");
  return new SiteError("invalid_request", 400, message, { field });
}

/** `work` while no other run works on the account; `busy` otherwise. */
async function withAccountLock<T>(accountKey: string, work: () => Promise<T>): Promise<T> {
  if (accountsRunning.has(accountKey)) throw publishError("busy");
  accountsRunning.add(accountKey);
  try {
    return await work();
  } finally {
    accountsRunning.delete(accountKey);
  }
}

/** The audit log a run writes to: the site's own for `site:<slug>`, else the workspace's. */
function auditSlugOf(accountKey: string): string {
  return accountKey.startsWith(SITE_ACCOUNT_PREFIX) ? accountKey.slice(SITE_ACCOUNT_PREFIX.length) : WORKSPACE_LOG;
}

function stepContext(env: WorkflowEnv, inputs: Readonly<Record<string, string>>, stepId: string, readOnly: boolean): WorkflowStepContext {
  const slug = auditSlugOf(env.accountKey);
  const audit = (action: AuditAction, ok: boolean, detail?: string): void =>
    appendAuditSafely(slug, { operation: "workflow", step: stepId, action, ok, ...(detail === undefined ? {} : { detail }) });
  return { deps: env.deps, accountKey: env.accountKey, inputs, readOnly, audit };
}

function handlerOf(impl: WorkflowImplementation, step: WorkflowStepDefinition): WorkflowStepHandler {
  const handler = impl.handlers[step.id];
  if (handler) return handler;
  // A human step with no work of its own only waits for the Owner.
  if (step.kind === "human") return { plan: async () => ({ state: "needs_you" }) };
  throw new Error(`workflow "${impl.definition.id}" has no handler for step "${step.id}"`);
}

/** The hash of what the Owner is shown (a sibling of `planHash` in `plan.ts`, which is tied to `PublishOperation`). */
function workflowPlanHash(workflowId: string, accountKey: string, steps: readonly StepReport[], warnings: readonly string[]): string {
  const shown = steps.map((step) => [step.id, step.state, step.detail ?? "", step.destructive === true, step.manual?.instructions ?? ""]);
  return createHash("sha256").update(JSON.stringify([workflowId, accountKey, shown, warnings])).digest("hex");
}

function reportOf(step: WorkflowStepDefinition, plan: { state: WorkflowPlanState; detail?: string }): StepReport {
  const manual = plan.state === "needs_you" && step.human ? { instructions: step.human.instructions } : undefined;
  return {
    id: step.id,
    title: step.title,
    state: plan.state,
    ...(plan.detail === undefined ? {} : { detail: plan.detail }),
    ...(step.destructive ? { destructive: true } : {}),
    ...(manual ? { manual } : {}),
  };
}

/** The steps of a run as an operation's reports (what `withSteps` puts in an error). */
function reportsOfRun(definition: WorkflowDefinition, runs: readonly WorkflowStepRun[]): StepReport[] {
  return runs.map((run, index) => {
    const state = run.state === "pending" ? "will_create" : run.state === "waiting_for_you" ? "needs_you" : run.state;
    return { id: run.id, title: definition.steps[index].title, state, ...(run.detail === undefined ? {} : { detail: run.detail }) };
  });
}

/** What the Owner is shown before anything changes: every step's `plan()`, read only, and the hash to confirm. */
export async function planWorkflow(impl: WorkflowImplementation, env: WorkflowEnv): Promise<WorkflowPlan> {
  const { definition } = impl;
  const inputs = env.inputs ?? {};
  const reports: StepReport[] = [];
  for (const step of definition.steps) {
    try {
      reports.push(reportOf(step, await handlerOf(impl, step).plan(stepContext(env, inputs, step.id, true))));
    } catch (err) {
      throw withSteps(err, [...reports, { id: step.id, title: step.title, state: "failed" }]);
    }
  }
  const steps = redact(reports);
  const warnings: string[] = [];
  return { workflowId: definition.id, accountKey: env.accountKey, steps, warnings, planHash: workflowPlanHash(definition.id, env.accountKey, steps, warnings) };
}

/** A provider's «slow down» the step may wait out: its seconds, `null` when it is not one, `"too_long"` above the bound. */
function slowDownSeconds(err: unknown): number | null | "too_long" {
  if (!(err instanceof SiteError) || err.code !== "provider_error" || err.details.status !== 429) return null;
  const seconds = err.details.retryAfterSeconds;
  if (typeof seconds !== "number") return null;
  return seconds <= MAX_WAIT_SECONDS ? seconds : "too_long";
}

function tooLongError(seconds: number): SiteError {
  const sentence = ui("Η υπηρεσία ζητά να περιμένετε {seconds} δευτερόλεπτα, περισσότερο από όσο περιμένει ο επεξεργαστής. Δοκιμάστε ξανά αργότερα.", { seconds });
  return publishError("provider_error", { status: 429, retryAfterSeconds: seconds }, sentence);
}

const sleepFor = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The mutable progress of one execution: the row, its steps and inputs, saved after every change. */
class RunProgress {
  constructor(
    private readonly env: WorkflowEnv,
    readonly runId: number,
    readonly steps: WorkflowStepRun[],
    public inputs: Record<string, string>,
  ) {}

  private now(): string {
    return nowOf(this.env.deps).toISOString();
  }

  /** Set step `index` (its detail redacted) and save. */
  setStep(index: number, state: WorkflowStepRun["state"], detail?: string): void {
    const ended = state === "done" || state === "failed" || state === "skipped";
    this.steps[index] = {
      id: this.steps[index].id,
      state,
      ...(detail === undefined ? {} : { detail: redact(detail) }),
      ...(ended ? { endedAt: this.now() } : {}),
      ...(this.steps[index].waitsForYou ? { waitsForYou: true as const } : {}),
      ...(this.steps[index].replan && state === "pending" ? { replan: true as const } : {}),
    };
    updateWorkflowRun(this.env.db, this.runId, { steps: this.steps }, this.now());
  }

  /**
   * The confirmed plan's marks on the steps after `index` (not reached yet) no longer hold: a value pasted there may
   * change what that plan read (a user name, a key). Those steps read their plan again at their turn (`replan`), when
   * every step before them has done its work.
   */
  forgetPlanAfter(index: number): void {
    for (let later = index + 1; later < this.steps.length; later++) {
      if (this.steps[later].state === "skipped" || this.steps[later].waitsForYou) this.steps[later] = { id: this.steps[later].id, state: "pending", replan: true };
    }
    updateWorkflowRun(this.env.db, this.runId, { steps: this.steps }, this.now());
  }

  addInputs(outputs: Readonly<Record<string, string>>): void {
    this.inputs = { ...this.inputs, ...outputs };
    updateWorkflowRun(this.env.db, this.runId, { inputs: this.inputs }, this.now());
  }

  outcome(parked: boolean): WorkflowRunOutcome {
    return { runId: this.runId, steps: [...this.steps], state: workflowState(this.steps, parked) };
  }
}

/** `attempt` once; a short «slow down» is waited out (shown as the step's detail) and the step tried one more time. */
async function withSlowDownWait<T>(env: WorkflowEnv, progress: RunProgress, index: number, ctx: WorkflowStepContext, attempt: () => Promise<T>): Promise<T> {
  try {
    return await attempt();
  } catch (err) {
    const wait = slowDownSeconds(err);
    if (wait === null) throw err;
    if (wait === "too_long") throw tooLongError(Number((err as SiteError).details.retryAfterSeconds));
    progress.setStep(index, "running", ui("Αναμονή {seconds} δευτερόλεπτα…", { seconds: wait }));
    ctx.audit(auditAction.stepWaiting(), true, `${wait}s`);
    await (env.sleep ?? sleepFor)(wait * 1000);
    return await attempt();
  }
}

/** The work of one `api` or `check` step; its detail. */
async function doStepWork(
  handler: WorkflowStepHandler,
  step: WorkflowStepDefinition,
  ctx: WorkflowStepContext,
  progress: RunProgress,
): Promise<{ detail?: string; outputs?: Readonly<Record<string, string>> }> {
  if (step.kind === "check") {
    if (!handler.check) throw new Error(`step "${step.id}" is a check with no check()`);
    const result = await handler.check(ctx);
    if (!result.ok) throw publishError("checks_failed", {}, redact(result.detail));
    return { detail: result.detail };
  }
  if (!handler.run) throw new Error(`step "${step.id}" is an api step with no run()`);
  return handler.run({ ...ctx, inputs: progress.inputs });
}

/** Run step `index`: running → done, or failed (rethrown with the steps so far). */
async function executeStep(impl: WorkflowImplementation, env: WorkflowEnv, progress: RunProgress, index: number): Promise<void> {
  const step = impl.definition.steps[index];
  const ctx = stepContext(env, progress.inputs, step.id, false);
  progress.setStep(index, "running");
  ctx.audit(auditAction.stepStarted(), true, impl.definition.id);
  try {
    const result = await withSlowDownWait(env, progress, index, ctx, () => doStepWork(handlerOf(impl, step), step, ctx, progress));
    if (result.outputs) progress.addInputs(result.outputs);
    progress.setStep(index, "done", result.detail);
    ctx.audit(auditAction.stepDone(), true, result.detail);
  } catch (err) {
    progress.setStep(index, "failed", redactedMessage(err));
    ctx.audit(auditAction.stepFailed(), false, redactedMessage(err));
    throw withSteps(err, reportsOfRun(impl.definition, progress.steps));
  }
}

/**
 * Mark a human step «χρειάζεται εσάς» and save: the run stops here. The step keeps its plan's line (what to tick, which
 * names are pending): from the confirmed plan, else from its `plan()` read now, since the run's inputs may fill it.
 */
async function waitForPerson(impl: WorkflowImplementation, env: WorkflowEnv, progress: RunProgress, index: number, planned?: StepReport): Promise<void> {
  const step = impl.definition.steps[index];
  let detail = planned?.detail;
  if (detail === undefined) {
    try {
      detail = (await handlerOf(impl, step).plan(stepContext(env, progress.inputs, step.id, true))).detail;
    } catch {
      detail = undefined; // the line is a help only: a failed read leaves it out
    }
  }
  progress.setStep(index, "waiting_for_you", detail === undefined ? undefined : redact(detail));
  stepContext(env, progress.inputs, step.id, false).audit(auditAction.stepWaiting(), true, impl.definition.id);
}

/**
 * The plan of a step read at its turn, for a step a paste unmarked (`replan`): it sees what the steps before it made.
 * A read that fails leaves the step to its own work, which checks again.
 */
async function planAtItsTurn(impl: WorkflowImplementation, env: WorkflowEnv, progress: RunProgress, index: number): Promise<StepReport | undefined> {
  const step = impl.definition.steps[index];
  try {
    return reportOf(step, await handlerOf(impl, step).plan(stepContext(env, progress.inputs, step.id, true)));
  } catch {
    return undefined;
  }
}

/**
 * Go through the steps from `start`: a step the plan found «exists» or «skipped» is skipped, a human step (or one the
 * plan says needs a person) stops the run, the rest run. Returns when the run stops or finishes.
 */
async function continueFrom(
  impl: WorkflowImplementation,
  env: WorkflowEnv,
  progress: RunProgress,
  start: number,
  planned: ReadonlyMap<string, StepReport>,
  retried?: number,
): Promise<WorkflowRunOutcome> {
  const { steps } = impl.definition;
  for (let index = start; index < steps.length; index++) {
    const state = progress.steps[index].state;
    if (state === "done" || state === "skipped") continue;
    const plan = planned.get(steps[index].id) ?? (progress.steps[index].replan ? await planAtItsTurn(impl, env, progress, index) : undefined);
    // A resumed run has no plan in memory: the confirmed one's waits are kept on the steps (`planStepRuns`); the step a
    // retry names goes on, since that is what the retry asks.
    const waits = plan?.state === "needs_you" || (plan === undefined && progress.steps[index].waitsForYou === true && index !== retried);
    if (plan?.state === "exists" || plan?.state === "skipped") {
      progress.setStep(index, "skipped", plan.detail);
      continue;
    }
    if (steps[index].kind === "human" || waits) {
      await waitForPerson(impl, env, progress, index, plan);
      return progress.outcome(false);
    }
    await executeStep(impl, env, progress, index);
  }
  return progress.outcome(false);
}

function indexOfStep(definition: WorkflowDefinition, stepId: string): number {
  const index = definition.steps.findIndex((step) => step.id === stepId);
  if (index < 0) throw invalidField("stepId");
  return index;
}

function progressOf(env: WorkflowEnv, run: WorkflowRunRow): RunProgress {
  return new RunProgress(env, run.id, [...run.steps], { ...run.inputs });
}

/**
 * The steps of a new run with the confirmed plan kept on them, so a run that goes on later (after a human step, a
 * retry, a restart) follows the plan the Owner saw: a step it found «exists» or «skipped» is skipped from the start,
 * and a non-human step it said needs a person is marked to wait. The plan is never read again mid-run: a later step's
 * read would not see what the steps before it made (a pasted key, say).
 */
function planStepRuns(definition: WorkflowDefinition, planned: readonly StepReport[], now: string): WorkflowStepRun[] {
  const byId = new Map(planned.map((step) => [step.id, step]));
  return freshStepRuns(definition).map((stepRun, index) => {
    const plan = byId.get(stepRun.id);
    if (plan?.state === "exists" || plan?.state === "skipped") {
      return { id: stepRun.id, state: "skipped" as const, ...(plan.detail === undefined ? {} : { detail: plan.detail }), endedAt: now };
    }
    if (plan?.state === "needs_you" && definition.steps[index].kind !== "human") return { ...stepRun, waitsForYou: true as const };
    return stepRun;
  });
}

/** Start a confirmed run: the plan is rebuilt and must be the one the Owner saw (`plan_changed` otherwise). */
async function startRun(impl: WorkflowImplementation, env: WorkflowEnv, options: WorkflowRunOptions): Promise<WorkflowRunOutcome> {
  const plan = await planWorkflow(impl, env);
  if (options.planHash !== plan.planHash) throw publishError("plan_changed", { plan });
  // A plan that deletes or replaces something needs the typed word, whatever the browser did.
  if (plan.steps.some((step) => step.destructive) && options.confirmWord !== DESTRUCTIVE_CONFIRM_WORD) {
    throw invalidField("confirmWord", ui("Για να γίνει η διαγραφή, πληκτρολογήστε τη λέξη «{word}».", { word: DESTRUCTIVE_CONFIRM_WORD }));
  }
  const now = nowOf(env.deps).toISOString();
  const stepRuns = planStepRuns(impl.definition, plan.steps, now);
  const runId = createWorkflowRun(env.db, impl.definition.id, env.accountKey, stepRuns, now, { ...(env.inputs ?? {}) });
  const progress = new RunProgress(env, runId, [...stepRuns], { ...(env.inputs ?? {}) });
  appendAuditSafely(auditSlugOf(env.accountKey), { operation: "workflow", action: auditAction.confirmed(), ok: true, detail: `${impl.definition.id}, plan ${plan.planHash.slice(0, 12)}` });
  return continueFrom(impl, env, progress, 0, new Map(plan.steps.map((step) => [step.id, step])));
}

const PARKED_SENTENCE = "Αυτή η ροή είναι παρκαρισμένη· βγάλτε την από το πάρκινγκ για να συνεχίσει.";

/** Continue the latest run from `fromStepId` (a retry of the failed step, or where it stopped). */
async function resumeRun(impl: WorkflowImplementation, env: WorkflowEnv, fromStepId: string): Promise<WorkflowRunOutcome> {
  const run = latestWorkflowRun(env.db, impl.definition.id, env.accountKey);
  if (!run) throw invalidField("fromStepId");
  if (run.parked) throw invalidField("action", ui(PARKED_SENTENCE));
  const index = indexOfStep(impl.definition, fromStepId);
  // Only the step the run stopped at goes again: a later one would pass over a failed step or a waiting card.
  const step = run.steps[index];
  const humanWaits = step.state === "waiting_for_you" && impl.definition.steps[index].kind === "human";
  if (fromStepId !== resumeStepId(run.steps) || humanWaits) throw invalidField("fromStepId");
  const progress = progressOf(env, run);
  // The step goes back to the start of its work; the finished ones before it are kept.
  if (progress.steps[index].state === "failed" || progress.steps[index].state === "running") progress.setStep(index, "pending");
  return continueFrom(impl, env, progress, index, new Map(), index);
}

/**
 * Run the workflow. Without `fromStepId` it starts a new run and `planHash` must be the confirmed plan's; with it the
 * latest run goes on from that step (a retry). One run per account at a time: a second caller gets `busy`.
 */
export async function runWorkflow(impl: WorkflowImplementation, env: WorkflowEnv, options: WorkflowRunOptions = {}): Promise<WorkflowRunOutcome> {
  return withAccountLock(env.accountKey, () => (options.fromStepId === undefined ? startRun(impl, env, options) : resumeRun(impl, env, options.fromStepId)));
}

/** The pasted text checked against the card's box; `undefined` when the card has none and nothing was pasted. */
function checkedPaste(card: HumanCard, pasted: string | undefined): string | undefined {
  if (!card.paste) {
    if (pasted !== undefined) throw invalidField("value");
    return undefined;
  }
  const trimmed = pasted?.trim();
  if (!trimmed || trimmed.length > MAX_PASTED_LENGTH || !new RegExp(card.paste.pattern).test(trimmed)) throw invalidField("value");
  // A key is a secret from the moment it is here: before any check, line or error can quote it.
  if (card.paste.secret) registerSecret(trimmed);
  return trimmed;
}

/**
 * The Owner did the human step: validate the paste, register it when secret, run the step's `check`; when it agrees the
 * step is done (a secret value goes to `onSecret` only; another pasted value is kept in the run's inputs under the
 * step's id) and the run goes on. A check that does not agree keeps the step waiting, with its sentence.
 */
export async function submitHumanStep(
  impl: WorkflowImplementation,
  env: WorkflowEnv,
  runId: number,
  stepId: string,
  pasted?: string,
): Promise<WorkflowRunOutcome> {
  return withAccountLock(env.accountKey, async () => {
    const run = runById(env.db, runId);
    if (!run || run.workflowId !== impl.definition.id || run.accountKey !== env.accountKey) throw invalidField("runId");
    if (run.parked) throw invalidField("action", ui(PARKED_SENTENCE));
    const index = indexOfStep(impl.definition, stepId);
    const step = impl.definition.steps[index];
    if (step.kind !== "human" || !step.human || run.steps[index].state !== "waiting_for_you") throw invalidField("stepId");
    const value = checkedPaste(step.human, pasted);
    const progress = progressOf(env, run);
    const ctx = stepContext(env, progress.inputs, step.id, false);
    const verdict = (await handlerOf(impl, step).check?.(ctx, value)) ?? { ok: true, detail: "" };
    if (!verdict.ok) {
      progress.setStep(index, "waiting_for_you", verdict.detail);
      return progress.outcome(run.parked);
    }
    if (value !== undefined && step.human.paste?.secret) env.onSecret?.(step.id, value);
    else if (value !== undefined) progress.addInputs({ [step.id]: value });
    if (value !== undefined) progress.forgetPlanAfter(index);
    progress.setStep(index, "done", verdict.detail || undefined);
    ctx.audit(auditAction.stepDone(), true, verdict.detail || undefined);
    return continueFrom(impl, env, progress, index + 1, new Map());
  });
}

/** Park a run (the Owner sets it aside) or take it out of the parking. */
export function parkWorkflowRun(env: Pick<WorkflowEnv, "db" | "deps">, runId: number, parked: boolean): void {
  if (!runById(env.db, runId)) throw invalidField("runId");
  updateWorkflowRun(env.db, runId, { parked }, nowOf(env.deps).toISOString());
}

/** The step a run goes on from (`resumeStepId`), or `null` when it is finished. */
export function resumePointOf(run: WorkflowRunRow): string | null {
  return resumeStepId(run.steps);
}
