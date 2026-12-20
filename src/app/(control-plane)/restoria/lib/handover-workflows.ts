/**
 * The handover guide's link to the account workflows (RS-AUTO-01-j): which guide step is done by which workflow, the
 * «Ροές: N/M» of a client's row on «Πίνακας παράδοσης», and the tick a finished run gives its step. Pure (no disk, no
 * network), so the guide, the board and node tests use it as it is.
 */
import type { HandoverStep } from "./handover";
import { BREVO_NEWSLETTER_ID } from "./workflow-brevo-newsletter";
import { CLIENT_CF_ACCOUNT_ID } from "./workflow-client-cf-account";
import { DOMAIN_EMAIL_ID } from "./workflow-domain-email";
import { DOMAIN_NAMESERVERS_ID } from "./workflow-domain-nameservers";
import { GOOGLE_CHECKS_ID } from "./workflow-google";
import { ZONE_PUBLIC_ID } from "./workflow-zone-public";
import type { WorkflowListEntry } from "./workflows-list";

/** The id of a handover step (`HandoverStep.id`). */
export type HandoverStepId = HandoverStep["id"];

/**
 * The workflow that does a guide step: «Άνοιγμα ροής» opens its run view, and a finished run ticks the step.
 * Each workflow's own task fills its row when the workflow exists (e.g. `firstPublish` has none yet).
 */
export const HANDOVER_WORKFLOWS: Partial<Record<HandoverStepId, string>> = {
  account: CLIENT_CF_ACCOUNT_ID,
  domain: DOMAIN_NAMESERVERS_ID,
  mail: DOMAIN_EMAIL_ID,
  https: ZONE_PUBLIC_ID,
  indexing: GOOGLE_CHECKS_ID,
  newsletter: BREVO_NEWSLETTER_ID,
};

/** The newest run of a workflow for one account, as the list route answers it (only what the guide needs). */
export interface WorkflowRunFact {
  readonly id: number;
  readonly workflowId: string;
  readonly accountKey: string;
  readonly state: string;
}

/**
 * `steps` with each mapped step's `workflowId` set, and a step whose workflow's newest run is `done` reported `done`
 * (it ticks itself). `runs` are the runs of this site and this client only (the caller picks them); of several runs of
 * one workflow the highest id is the newest.
 */
export function withWorkflowTicks(
  steps: readonly HandoverStep[],
  runs: readonly WorkflowRunFact[],
  map: Readonly<Partial<Record<HandoverStepId, string>>> = HANDOVER_WORKFLOWS,
): HandoverStep[] {
  return steps.map((step) => {
    const workflowId = map[step.id];
    if (workflowId === undefined) return step;
    const newest = runs.filter((run) => run.workflowId === workflowId).reduce<WorkflowRunFact | null>((latest, run) => (latest === null || run.id > latest.id ? run : latest), null);
    return { ...step, workflowId, ...(newest?.state === "done" ? { state: "done" as const } : {}) };
  });
}

/** The runs of the list answer that belong to a site or its client, as the facts the guide uses. */
export function runFactsFor(entries: readonly WorkflowListEntry[], accountKeys: readonly string[]): WorkflowRunFact[] {
  return entries.flatMap((entry) =>
    entry.runs.filter((run) => accountKeys.includes(run.accountKey)).map((run) => ({ id: run.id, workflowId: entry.definition.id, accountKey: run.accountKey, state: run.state })),
  );
}

export interface FlowProgress {
  readonly done: number;
  readonly total: number;
}

/**
 * «Ροές: N/M» of a client's row: of the client-scope workflows that have a run for this client, how many are done.
 * `null` when none has a run (the row then says nothing).
 */
export function clientFlowProgress(entries: readonly WorkflowListEntry[], clientId: number): FlowProgress | null {
  const accountKey = `client:${clientId}`;
  let done = 0;
  let total = 0;
  for (const entry of entries) {
    if (entry.definition.scope !== "client") continue;
    const run = entry.runs.find((candidate) => candidate.accountKey === accountKey);
    if (!run) continue;
    total += 1;
    if (run.state === "done") done += 1;
  }
  return total === 0 ? null : { done, total };
}

/** The row's words, e.g. «Ροές: 2/3». */
export const FLOW_PROGRESS_SENTENCE = "Ροές: {done}/{total}";
