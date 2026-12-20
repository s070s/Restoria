/**
 * The work of a composed workflow (`lib/workflow-compose.ts`): each step runs its part's handler. The part sees the
 * run's values as it would alone: a value stored under a prefixed step id (a non-secret paste) is also given under the
 * part's own step id, so a part that reads `ctx.inputs.list` still finds it.
 */
import { ui } from "@/lib/ui-text";
import { SiteError } from "../lib/site-error";
import { composedStepId } from "../lib/workflow-compose";
import type { WorkflowDefinition } from "../lib/workflow-model";
import type { WorkflowImplementation, WorkflowStepContext, WorkflowStepHandler } from "./workflow-runner";

/** A part's implementation under its prefix, or the handler of one extra step (none for a step that only waits). */
export type ComposedImplementationPart = { readonly prefix: string; readonly impl: WorkflowImplementation } | { readonly stepId: string; readonly handler?: WorkflowStepHandler };

/** `ctx` with the part's own step ids readable without the prefix. */
function partContext(ctx: WorkflowStepContext, prefix: string): WorkflowStepContext {
  const start = `${prefix}-`;
  const own: Record<string, string> = {};
  for (const [key, value] of Object.entries(ctx.inputs)) {
    if (key.startsWith(start)) own[key.slice(start.length)] = value;
  }
  return { ...ctx, inputs: { ...ctx.inputs, ...own } };
}

export interface ComposeOptions {
  /**
   * A part's plan that cannot be read yet (it needs what an earlier part makes: a domain, a zone) does not stop the whole
   * plan: the step is planned to run, with the reason, and its own work checks again when its turn comes.
   */
  readonly deferPlanErrors?: boolean;
}

/** The plan of a step whose read was refused (a Greek sentence), when the composed workflow defers it. */
function deferredPlan(err: SiteError) {
  const reason = err.message;
  return { state: "will_create" as const, detail: ui("Ελέγχεται όταν έρθει η σειρά του: {reason}", { reason }) };
}

function prefixedHandler(handler: WorkflowStepHandler, prefix: string, options: ComposeOptions): WorkflowStepHandler {
  const check = handler.check;
  const run = handler.run;
  return {
    plan: async (ctx) => {
      try {
        return await handler.plan(partContext(ctx, prefix));
      } catch (err) {
        // Only a refusal waits for its turn; an unexpected error is a bug and stops the plan as before.
        if (!options.deferPlanErrors || !(err instanceof SiteError)) throw err;
        return deferredPlan(err);
      }
    },
    ...(run ? { run: (ctx: WorkflowStepContext) => run(partContext(ctx, prefix)) } : {}),
    ...(check ? { check: (ctx: WorkflowStepContext, pasted?: string) => check(partContext(ctx, prefix), pasted) } : {}),
  };
}

export function composeImplementation(definition: WorkflowDefinition, parts: readonly ComposedImplementationPart[], options: ComposeOptions = {}): WorkflowImplementation {
  const handlers: Record<string, WorkflowStepHandler> = {};
  for (const part of parts) {
    if ("stepId" in part) {
      if (part.handler) handlers[part.stepId] = part.handler;
      continue;
    }
    for (const [stepId, handler] of Object.entries(part.impl.handlers)) handlers[composedStepId(part.prefix, stepId)] = prefixedHandler(handler, part.prefix, options);
  }
  const missing = definition.steps.filter((step) => step.kind !== "human" && !handlers[step.id]).map((step) => step.id);
  if (missing.length > 0) throw new Error(`composed workflow "${definition.id}": no handler for ${missing.join(", ")}`);
  return { definition, handlers };
}
