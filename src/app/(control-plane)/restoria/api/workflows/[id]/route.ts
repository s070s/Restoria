import { getControlPlaneDb } from "../../../lib/db";
import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";
import { SiteError } from "../../../lib/site-error";
import { workflowState } from "../../../lib/workflow-model";
import { latestWorkflowRun } from "../../../lib/workflow-runs";
import { requestRecord, requiredText } from "../../../publish/operation-base";
import { operationDeps } from "../../../publish/operation-deps";
import { clientStartInputs } from "../../../publish/workflow-clients";
import { definitionOf, implementationOf } from "../../../publish/workflow-registry";
import { parkWorkflowRun, planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "../../../publish/workflow-runner";
import { ui } from "@/lib/ui-text";

/**
 * One account workflow (RS-AUTO-01). `GET ?accountKey=…` answers its definition and the newest run for that account.
 * `POST {action, accountKey, planHash?, stepId?, value?}`: `plan` (read only, answers the plan and its hash), `confirm`
 * (runs it, `planHash` required, and `confirmWord` when a step is destructive), `submit` (the Owner did a human step: `stepId`, and `value` for a paste box),
 * `retry` (from `stepId`), `park` and `unpark`. A pasted value is never stored or answered back (`workflow-runner.ts`).
 */
export const dynamic = "force-dynamic";

/** `business`, `client:<id>` or `site:<slug>`. */
const ACCOUNT_KEY = /^(business|client:[A-Za-z0-9-]{1,64}|site:[a-z0-9]+(?:-[a-z0-9]+)*)$/;
const ACTIONS = ["plan", "confirm", "submit", "retry", "park", "unpark"] as const;
type Action = (typeof ACTIONS)[number];
const ACTION_PATTERN = new RegExp(`^(${ACTIONS.join("|")})$`);
const STEP_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HASH = /^[0-9a-f]{64}$/;
/** The typed confirm word is judged by the runner; here only its length is bounded. */
const CONFIRM_WORD = /^.{1,40}$/u;
/** The longest pasted value a request may carry (the runner holds it to the same bound). */
const MAX_VALUE_LENGTH = 2000;

type Params = RouteContext<"/restoria/api/workflows/[id]">;

/** `business`, `client` or `site`, from the account key's form (ACCOUNT_KEY). */
function scopeOfAccountKey(accountKey: string): string {
  return accountKey.split(":")[0];
}

function invalidField(field: string): SiteError {
  return new SiteError("invalid_request", 400, ui("Ο τοπικός επεξεργαστής δεν δέχτηκε το αίτημα, επειδή λείπουν ή δεν είναι σωστά κάποια στοιχεία του."), { field });
}

/** An optional string field that matches `pattern` (when given); `invalid_request` naming it otherwise. */
function optionalField(body: Record<string, unknown>, field: string, pattern: RegExp): string | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !pattern.test(value)) throw invalidField(field);
  return value;
}

function requiredField(body: Record<string, unknown>, field: string, pattern: RegExp): string {
  const value = optionalField(body, field, pattern);
  if (value === undefined) throw invalidField(field);
  return value;
}

function workflowEnv(accountKey: string): WorkflowEnv {
  const db = getControlPlaneDb();
  return { db, deps: operationDeps(), accountKey, inputs: clientStartInputs(db, accountKey) };
}

/** The account's newest run of the workflow; `invalid_request` when it never ran (`submit`, `park`, `unpark`). */
function existingRun(env: WorkflowEnv, id: string) {
  const run = latestWorkflowRun(env.db, id, env.accountKey);
  if (!run) throw invalidField("accountKey");
  return run;
}

export async function GET(request: Request, ctx: Params) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handlePublishing(() => {
    const accountKey = new URL(request.url).searchParams.get("accountKey") ?? "";
    if (!ACCOUNT_KEY.test(accountKey)) throw invalidField("accountKey");
    const definition = definitionOf(id);
    const run = latestWorkflowRun(getControlPlaneDb(), id, accountKey);
    return json({ ok: true, definition, run: run ? { ...run, state: workflowState(run.steps, run.parked) } : null });
  });
}

export async function POST(request: Request, ctx: Params) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const body = requestRecord(read.body);
    const action = requiredText(body, "action", ACTION_PATTERN) as Action;
    const env = workflowEnv(requiredText(body, "accountKey", ACCOUNT_KEY));
    const impl = implementationOf(id);
    // A workflow works only on an account of its own scope: another key would take another lock and another log.
    if (scopeOfAccountKey(env.accountKey) !== impl.definition.scope) throw invalidField("accountKey");
    if (action === "plan") return json({ ok: true, kind: "plan", plan: await planWorkflow(impl, env) });
    if (action === "confirm") return json({ ok: true, kind: "run", ...(await runWorkflow(impl, env, { planHash: requiredField(body, "planHash", HASH), confirmWord: optionalField(body, "confirmWord", CONFIRM_WORD) })) });
    if (action === "retry") return json({ ok: true, kind: "run", ...(await runWorkflow(impl, env, { fromStepId: requiredField(body, "stepId", STEP_ID) })) });
    const run = existingRun(env, id);
    if (action === "submit") {
      const stepId = requiredField(body, "stepId", STEP_ID);
      const value = body.value;
      if (value !== undefined && (typeof value !== "string" || value.length > MAX_VALUE_LENGTH)) throw invalidField("value");
      return json({ ok: true, kind: "run", ...(await submitHumanStep(impl, env, run.id, stepId, value)) });
    }
    parkWorkflowRun(env, run.id, action === "park");
    return json({ ok: true, kind: "parked", parked: action === "park" });
  });
}
