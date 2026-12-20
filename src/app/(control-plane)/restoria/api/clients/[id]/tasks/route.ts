import type { ClientTask } from "../../../../lib/client-rules";
import { addTask, parseClientId, parseTaskBody, readClientNextStep, removeTask, setTaskDone } from "../../../../lib/clients";
import { isRecord } from "../../../../lib/is-record";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { SiteError } from "../../../../lib/site-error";

/**
 * A client's tasks: `POST {title, dueDate?}` adds one of the Owner's own, `PATCH {taskId, done}` ticks or unticks
 * one, `DELETE ?task=<id>` removes one of the Owner's own (a handover step only gets ticked). Each answers the list and
 * the client's «next step» after the change (`nextStep`, the list row's, UXF2-B12-A).
 */
export const dynamic = "force-dynamic";

function tasksAnswer(clientId: number, tasks: ClientTask[]) {
  return { ok: true, tasks, nextStep: readClientNextStep(clientId) };
}

const NOT_A_TASK = "Η εργασία δεν στάλθηκε σωστά· φορτώστε ξανά τη σελίδα.";

function taskIdOf(value: unknown): number {
  const id = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isSafeInteger(id) || id < 1) throw new SiteError("invalid_request", 400, NOT_A_TASK);
  return id;
}

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/clients/[id]/tasks">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handle(async () => {
    const clientId = parseClientId(id);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    return json(tasksAnswer(clientId, addTask(clientId, parseTaskBody(read.body))), 201);
  });
}

export async function PATCH(request: Request, ctx: RouteContext<"/restoria/api/clients/[id]/tasks">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handle(async () => {
    const clientId = parseClientId(id);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const body = isRecord(read.body) ? read.body : {};
    if (typeof body.done !== "boolean") throw new SiteError("invalid_request", 400, NOT_A_TASK);
    return json(tasksAnswer(clientId, setTaskDone(clientId, taskIdOf(body.taskId), body.done)));
  });
}

export async function DELETE(request: Request, ctx: RouteContext<"/restoria/api/clients/[id]/tasks">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handle(() => {
    const clientId = parseClientId(id);
    const taskId = taskIdOf(new URL(request.url).searchParams.get("task"));
    return json(tasksAnswer(clientId, removeTask(clientId, taskId)));
  });
}
