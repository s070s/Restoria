/**
 * The browser side of `/restoria/api/workflows` (RS-AUTO-01-e, f): the list, one workflow's run state, and its actions
 * (plan, confirm, submit a human step, retry, park, unpark), plus the link check of a human step's page. Same rules as
 * `reminders-api.ts`: JSON bodies, the route's own Greek sentence on a refusal, types only from the server modules. A
 * pasted value goes in one request body and is never kept here.
 */
import type { WorkflowDefinition } from "../lib/workflow-model";
import type { WorkflowListEntry, WorkflowRunSummary } from "../lib/workflows-list";
import type { WorkflowPlan, WorkflowRunOutcome } from "../publish/workflow-runner";
import { requestJson, type ApiResultWithBody } from "./site-api";

export type { WorkflowListEntry, WorkflowRunSummary } from "../lib/workflows-list";
export type { WorkflowPlan, WorkflowRunOutcome } from "../publish/workflow-runner";

const WORKFLOWS_PATH = "/restoria/api/workflows";
const LINK_CHECK_PATH = `${WORKFLOWS_PATH}/link-check`;

export type LinkState = "present" | "missing" | "unknown";

export interface LinkCheckAnswer {
  readonly url: string;
  readonly state: LinkState;
}

/** A workflow's state for one account: its definition and the newest run, or `null` when it never ran. */
export interface WorkflowRunAnswer {
  readonly definition: WorkflowDefinition;
  readonly run: WorkflowRunSummary | null;
}

export const fetchWorkflows = (): Promise<ApiResultWithBody<WorkflowListEntry[]>> =>
  requestJson(WORKFLOWS_PATH, { method: "GET" }, (body) => (Array.isArray(body.workflows) ? (body.workflows as WorkflowListEntry[]) : []));

const pathOf = (id: string): string => `${WORKFLOWS_PATH}/${encodeURIComponent(id)}`;

export const fetchWorkflowRun = (id: string, accountKey: string): Promise<ApiResultWithBody<WorkflowRunAnswer>> =>
  requestJson(`${pathOf(id)}?accountKey=${encodeURIComponent(accountKey)}`, { method: "GET" }, (body) => body as unknown as WorkflowRunAnswer);

function post<T>(id: string, body: Record<string, unknown>, pick: (answer: Record<string, unknown>) => T): Promise<ApiResultWithBody<T>> {
  return requestJson(pathOf(id), { method: "POST", body }, pick);
}

const outcomeOf = (answer: Record<string, unknown>): WorkflowRunOutcome => answer as unknown as WorkflowRunOutcome;

/** «Έλεγχος»: the plan and its hash; nothing changes. */
export const planWorkflowRequest = (id: string, accountKey: string) => post(id, { action: "plan", accountKey }, (answer) => answer.plan as WorkflowPlan);

/** The confirm (named by the workflow's title): confirms the plan the Owner saw; `confirmWord` when a step is destructive. */
export const confirmWorkflowRequest = (id: string, accountKey: string, planHash: string, confirmWord?: string) =>
  post(id, { action: "confirm", accountKey, planHash, ...(confirmWord === undefined ? {} : { confirmWord }) }, outcomeOf);

/** «Επανάληψη βήματος». */
export const retryStepRequest = (id: string, accountKey: string, stepId: string) => post(id, { action: "retry", accountKey, stepId }, outcomeOf);

/** «Έλεγχος» of a human step: the step is done; `value` is the paste box's text (a secret goes only in this request). */
export const submitStepRequest = (id: string, accountKey: string, stepId: string, value?: string) =>
  post(id, { action: "submit", accountKey, stepId, ...(value === undefined ? {} : { value }) }, outcomeOf);

/** «Σε αναμονή» (`true`) or «Συνέχεια» (`false`). */
export const parkWorkflowRequest = (id: string, accountKey: string, parked: boolean) =>
  post(id, { action: parked ? "park" : "unpark", accountKey }, (answer) => answer.parked === true);

/** Asks whether the page of a deep link still exists; the address comes back from the server. */
export const checkLinkRequest = (linkId: string, params: Readonly<Record<string, string>>): Promise<ApiResultWithBody<LinkCheckAnswer>> =>
  requestJson(LINK_CHECK_PATH, { method: "POST", body: { id: linkId, params } }, (answer) => ({ url: String(answer.url), state: answer.state as LinkState }));
