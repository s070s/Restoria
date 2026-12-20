import { getControlPlaneDb } from "../../lib/db";
import { guard, handle, json } from "../../lib/route-guards";
import { WORKFLOWS } from "../../lib/workflow-catalogue";
import { workflowState } from "../../lib/workflow-model";
import { latestRunsByWorkflow } from "../../lib/workflow-runs";

/**
 * «Λογαριασμοί και κλειδιά…» (RS-AUTO-01): `GET` lists the workflow catalogue, each with the newest run of every account
 * it ran for (its steps, whether it is parked and the state the list shows). Loopback only, like every route here;
 * running a workflow is `POST /restoria/api/workflows/[id]`.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handle(() => {
    const runs = latestRunsByWorkflow(getControlPlaneDb());
    const workflows = WORKFLOWS.map((definition) => ({
      definition,
      runs: runs
        .filter((run) => run.workflowId === definition.id)
        .map((run) => ({ ...run, state: workflowState(run.steps, run.parked) })),
    }));
    return json({ ok: true, workflows });
  });
}
