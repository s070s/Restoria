/**
 * «Λογαριασμοί και κλειδιά…» (RS-AUTO-01): the shape of an account workflow — the Owner's work in Cloudflare, GitHub,
 * Brevo, Google and the registrars, run from the editor as a list of steps. Each step is one of three kinds:
 * - `api`: the editor does it through the service's official API (after the read-only check and the Owner's confirm);
 * - `human`: a person does it on the service's own page (sign-in, 2FA, consent, a key shown once). The editor opens the
 *   page, offers the values to copy and, where the page gives a result (a key, a code), a paste box;
 * - `check`: the editor only reads, to confirm what a person or an earlier step did.
 *
 * No step types a password or a 2FA code and no step acts on a payment page: those stay a person's own clicks.
 * Pure (no disk, no network), so client components may import it (`control-plane-gate.test.ts`).
 */

/** Whose accounts a workflow works on: the business's own, one client's, or one site's. */
export const WORKFLOW_SCOPES = ["business", "client", "site"] as const;
export type WorkflowScope = (typeof WORKFLOW_SCOPES)[number];

export const STEP_KINDS = ["api", "human", "check"] as const;
export type StepKind = (typeof STEP_KINDS)[number];

/** The state of one step of a run. */
export const STEP_RUN_STATES = ["pending", "running", "waiting_for_you", "done", "failed", "skipped"] as const;
export type StepRunState = (typeof STEP_RUN_STATES)[number];

/** The state of a workflow as the list shows it. */
export const WORKFLOW_STATES = ["never_run", "running", "waiting_for_you", "parked", "done", "failed"] as const;
export type WorkflowState = (typeof WORKFLOW_STATES)[number];

/** A value the Owner copies into a service's page (an address, a role name, a nameserver). Never a secret. */
export interface CopyValue {
  /** Greek label next to the copy button. */
  readonly label: string;
  /** May name the run's inputs as `{name}` (a zone's nameservers): the row shows once the run has every one. */
  readonly value: string;
}

/** What a human step's paste box takes. */
export interface PasteField {
  /** Greek label of the box. */
  readonly label: string;
  /** A key or a code: masked at once, registered as a secret, never shown again. */
  readonly secret: boolean;
  /** The accepted shape (a `RegExp` source); the box refuses other text before it is sent. */
  readonly pattern: string;
  /** Several lines (DNS records): a text area instead of a one-line box. Never with `secret`. */
  readonly multiline?: boolean;
}

/** The card of a human step: what to do, the page to open, what to copy and what to paste back. */
export interface HumanCard {
  /** Full Greek sentences. */
  readonly instructions: string;
  /** The deep-link id in `deep-links.ts`; absent when there is no page to open. */
  readonly linkId?: string;
  /** Fixed values of the link's placeholders; the rest come from the run's inputs (`cardLink` in `deep-links.ts`). */
  readonly linkParams?: Readonly<Record<string, string>>;
  /** Pages of which the Owner opens the one that applies (one per registrar); each button names its page. */
  readonly choiceLinkIds?: readonly string[];
  readonly copyValues: readonly CopyValue[];
  readonly paste?: PasteField;
  /** The Doctor must be at the screen for this step (Doctor-visit mode gathers these). */
  readonly needsDoctor?: boolean;
}

/** The word the Owner types before a plan with a destructive step runs (the UI and the server both read this constant). */
export const DESTRUCTIVE_CONFIRM_WORD = "ΔΙΑΓΡΑΦΗ";

/** One step as the catalogue defines it; the server side adds the work (`publish/workflow-runner.ts`). */
export interface WorkflowStepDefinition {
  /** Stable within the workflow, e.g. `"roll"`; letters, digits and dashes. */
  readonly id: string;
  /** What the step does, in Greek. */
  readonly title: string;
  readonly kind: StepKind;
  /** Required for `human` steps, absent otherwise. */
  readonly human?: HumanCard;
  /** The step deletes or replaces something: the Owner types a word before it runs. */
  readonly destructive?: boolean;
}

export interface WorkflowDefinition {
  /** Stable, e.g. `"cp-key-roll"`; letters, digits and dashes. */
  readonly id: string;
  /** The name in the list, in Greek. */
  readonly title: string;
  /** One Greek sentence on what it is for. */
  readonly description: string;
  readonly scope: WorkflowScope;
  readonly steps: readonly WorkflowStepDefinition[];
}

/** One step of a run, as saved and shown. `detail` is Greek, passed through `redact()`, never a secret. */
export interface WorkflowStepRun {
  readonly id: string;
  readonly state: StepRunState;
  readonly detail?: string;
  /** ISO time the step ended (done, failed or skipped). */
  readonly endedAt?: string;
  /** The confirmed plan said this step needs a person though it is not a human step: a resumed run waits there too. */
  readonly waitsForYou?: true;
  /** A paste before it may have changed what the confirmed plan read: the step reads its plan again at its turn. */
  readonly replan?: true;
}

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The problems of a definition, as English developer sentences (empty when it is sound): ids well formed and unique,
 * every human step with its card, no card on other kinds, at least one step. The catalogue test runs it on every
 * workflow, so a broken definition never reaches the editor.
 */
export function definitionProblems(definition: WorkflowDefinition): string[] {
  const problems: string[] = [];
  if (!ID_PATTERN.test(definition.id)) problems.push(`workflow id "${definition.id}" is not lower-case words joined by dashes`);
  if (definition.steps.length === 0) problems.push(`workflow "${definition.id}" has no steps`);
  const seen = new Set<string>();
  for (const step of definition.steps) {
    if (!ID_PATTERN.test(step.id)) problems.push(`step id "${step.id}" is not lower-case words joined by dashes`);
    if (seen.has(step.id)) problems.push(`step id "${step.id}" appears twice`);
    seen.add(step.id);
    if (step.kind === "human" && !step.human) problems.push(`human step "${step.id}" has no card`);
    if (step.kind !== "human" && step.human) problems.push(`${step.kind} step "${step.id}" has a card`);
    if (step.human?.paste) problemsOfPattern(step.id, step.human.paste.pattern, problems);
    if (step.human?.paste?.multiline && step.human.paste.secret) problems.push(`step "${step.id}" has a secret paste box of several lines`);
  }
  return problems;
}

function problemsOfPattern(stepId: string, pattern: string, problems: string[]): void {
  try {
    new RegExp(pattern);
  } catch {
    problems.push(`step "${stepId}" has a paste pattern that is not a valid RegExp`);
  }
}

/**
 * The state the list shows for a run: parked wins, then a failed step, then a step waiting for a person, then one
 * running; all steps done or skipped is done; no run at all is never run.
 */
export function workflowState(steps: readonly WorkflowStepRun[] | null, parked: boolean): WorkflowState {
  if (steps === null) return "never_run";
  if (parked) return "parked";
  if (steps.some((step) => step.state === "failed")) return "failed";
  if (steps.some((step) => step.state === "waiting_for_you")) return "waiting_for_you";
  const finished = steps.every((step) => step.state === "done" || step.state === "skipped");
  return finished ? "done" : "running";
}

/** The first step a run continues from (the failed or waiting one, else the first pending), or `null` when finished. */
export function resumeStepId(steps: readonly WorkflowStepRun[]): string | null {
  const open = steps.find((step) => step.state === "failed" || step.state === "waiting_for_you" || step.state === "running");
  if (open) return open.id;
  return steps.find((step) => step.state === "pending")?.id ?? null;
}

/** The steps of a new run: every step pending. */
export function freshStepRuns(definition: WorkflowDefinition): WorkflowStepRun[] {
  return definition.steps.map((step) => ({ id: step.id, state: "pending" }));
}
