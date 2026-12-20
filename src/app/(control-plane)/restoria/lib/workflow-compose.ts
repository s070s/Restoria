/**
 * One workflow made of others (RS-AUTO-04-d, 13-a, 15-a): their steps in order, each id prefixed with its part's
 * prefix (`cp-roll` → `cp-roll-check-key`), so two parts may share a step id. Extra steps (a human step that points at
 * a site's own workflow) may sit between parts. The run is one run: it resumes at the step it stopped on like any other.
 * Pure, so the catalogue stays client-safe; `publish/workflow-compose-impl.ts` composes the work the same way.
 */
import type { WorkflowDefinition, WorkflowStepDefinition } from "./workflow-model";

/** A part: a whole workflow under a prefix, or one extra step as it is. */
export type ComposedPart = { readonly prefix: string; readonly definition: WorkflowDefinition } | { readonly step: WorkflowStepDefinition };

/** The id a part's step has in the composed workflow. */
export function composedStepId(prefix: string, stepId: string): string {
  return `${prefix}-${stepId}`;
}

export function composeDefinition(head: Omit<WorkflowDefinition, "steps">, parts: readonly ComposedPart[]): WorkflowDefinition {
  const steps = parts.flatMap((part) => ("step" in part ? [part.step] : part.definition.steps.map((step) => ({ ...step, id: composedStepId(part.prefix, step.id) }))));
  return { ...head, steps };
}
