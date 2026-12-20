/**
 * The list of «Λογαριασμοί και κλειδιά…» (RS-AUTO-01-e): the catalogue grouped by scope (Επιχείρηση / Πελάτης /
 * Ιστότοπος), the one state word of each workflow and the accounts a run can be opened for. What `GET
 * /restoria/api/workflows` answers is typed here. Pure (no disk, no network), so the client dialog imports it
 * (`control-plane-gate.test.ts`); every Greek text is shown through `ui()` at render.
 */
import { WORKFLOW_SCOPES, type WorkflowDefinition, type WorkflowScope, type WorkflowState, type WorkflowStepRun } from "./workflow-model";

/** One account's newest run of a workflow, as the list route answers it. */
export interface WorkflowRunSummary {
  readonly id: number;
  readonly accountKey: string;
  readonly steps: readonly WorkflowStepRun[];
  readonly parked: boolean;
  readonly inputs: Readonly<Record<string, string>>;
  readonly state: WorkflowState;
}

export interface WorkflowListEntry {
  readonly definition: WorkflowDefinition;
  readonly runs: readonly WorkflowRunSummary[];
}

export interface WorkflowGroup {
  readonly scope: WorkflowScope;
  /** Greek heading. */
  readonly title: string;
  readonly entries: readonly WorkflowListEntry[];
}

export const SCOPE_TITLES: Readonly<Record<WorkflowScope, string>> = {
  business: "Επιχείρηση",
  client: "Πελάτης",
  site: "Ιστότοπος",
};

/** The word the list shows for each state. */
export const STATE_WORDS: Readonly<Record<WorkflowState, string>> = {
  never_run: "Δεν έχει τρέξει",
  running: "Σε εξέλιξη",
  waiting_for_you: "Περιμένει εσάς",
  parked: "Για αργότερα",
  done: "Ολοκληρώθηκε",
  failed: "Απέτυχε",
};

/** Which run a workflow's one word speaks for: the one that needs the Owner most (a workflow may have runs of many accounts). */
const ATTENTION_ORDER: readonly WorkflowState[] = ["waiting_for_you", "failed", "running", "parked", "done"];

/** The state the list shows for a workflow: its most urgent run's, or never run when it has none. */
export function listState(runs: readonly Pick<WorkflowRunSummary, "state">[]): WorkflowState {
  for (const wanted of ATTENTION_ORDER) {
    if (runs.some((run) => run.state === wanted)) return wanted;
  }
  return "never_run";
}

/** The entries by scope, in the order business, client, site; a scope with no workflow has no group. */
export function groupWorkflows(entries: readonly WorkflowListEntry[]): WorkflowGroup[] {
  return WORKFLOW_SCOPES.map((scope) => ({ scope, title: SCOPE_TITLES[scope], entries: entries.filter((entry) => entry.definition.scope === scope) })).filter(
    (group) => group.entries.length > 0,
  );
}

/** The account key of the one account a business workflow works on. */
export const BUSINESS_ACCOUNT_KEY = "business";
const CLIENT_KEY_PATTERN = /^[A-Za-z0-9-]{1,64}$/;
const SITE_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function clientAccountKey(id: string): string | null {
  return CLIENT_KEY_PATTERN.test(id) ? `client:${id}` : null;
}

export function siteAccountKey(slug: string): string | null {
  return SITE_KEY_PATTERN.test(slug) ? `site:${slug}` : null;
}

/** Which of `keys` a workflow of `scope` works on: the business, the first site or the first client key; `null` when none fits. */
export function accountKeyFor(scope: WorkflowScope, keys: readonly string[]): string | null {
  if (scope === "business") return BUSINESS_ACCOUNT_KEY;
  return keys.find((key) => key.startsWith(`${scope}:`)) ?? null;
}

export interface AccountChoice {
  readonly accountKey: string;
  /** Greek label with `{name}` free; see `accountLabelParts`. */
  readonly label: string;
  readonly name: string;
}

/** The Greek sentence source and name of an account key, for `ui(label, {name})`. */
export function accountLabelParts(accountKey: string): { label: string; name: string } {
  if (accountKey.startsWith("client:")) return { label: "Πελάτης {name}", name: accountKey.slice("client:".length) };
  if (accountKey.startsWith("site:")) return { label: "Ιστότοπος {name}", name: accountKey.slice("site:".length) };
  return { label: "Η επιχείρηση", name: "" };
}

/**
 * The accounts a run of the workflow can be opened for: a business workflow has the one; a site workflow every site given
 * and every site that has a run; a client workflow every client that has a run (a new one is typed by its number).
 */
export function accountChoices(entry: WorkflowListEntry, siteSlugs: readonly string[]): AccountChoice[] {
  const { scope } = entry.definition;
  const keys: string[] = [];
  if (scope === "business") keys.push(BUSINESS_ACCOUNT_KEY);
  if (scope === "site") keys.push(...siteSlugs.flatMap((slug) => siteAccountKey(slug) ?? []));
  for (const run of entry.runs) {
    if (!keys.includes(run.accountKey)) keys.push(run.accountKey);
  }
  return keys.map((accountKey) => ({ accountKey, ...accountLabelParts(accountKey) }));
}

/** One step of Doctor-visit mode (RS-AUTO-05-d): a step the Doctor does at the screen, not finished yet. */
export interface DoctorVisitStep {
  readonly definition: WorkflowDefinition;
  readonly accountKey: string;
  readonly stepId: string;
  /** Greek, shown with `ui()`. */
  readonly stepTitle: string;
}

const FINISHED_STEP_STATES: ReadonlySet<string> = new Set(["done", "skipped"]);

/**
 * Every step marked `needsDoctor` of the client and site workflows, for every account a run can be opened for, gathered
 * into one sitting: account by account (in the order they first appear), and inside an account in catalogue and step
 * order. A step its account's newest run finished (done or skipped) is left out.
 */
export function doctorVisitSteps(entries: readonly WorkflowListEntry[], siteSlugs: readonly string[]): DoctorVisitStep[] {
  const byAccount = new Map<string, DoctorVisitStep[]>();
  for (const entry of entries) {
    if (entry.definition.scope === "business") continue;
    const doctorSteps = entry.definition.steps.filter((step) => step.human?.needsDoctor);
    if (doctorSteps.length === 0) continue;
    for (const { accountKey } of accountChoices(entry, siteSlugs)) {
      const run = entry.runs.find((candidate) => candidate.accountKey === accountKey);
      for (const step of doctorSteps) {
        const state = run?.steps.find((ran) => ran.id === step.id)?.state;
        if (state && FINISHED_STEP_STATES.has(state)) continue;
        const list = byAccount.get(accountKey) ?? [];
        list.push({ definition: entry.definition, accountKey, stepId: step.id, stepTitle: step.title });
        byAccount.set(accountKey, list);
      }
    }
  }
  return [...byAccount.values()].flat();
}
