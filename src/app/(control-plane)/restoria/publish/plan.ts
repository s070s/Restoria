/**
 * Dry run and confirmation (plan 35, DESIGN §2 «Dry-run/confirm», WP0): every operation builds its plan with
 * `makePlan` (step texts redacted, hash computed), answers it while `confirm` is not `true`, and executes only
 * when `isConfirmedExecution` says the operator confirmed exactly this plan.
 */
import { createHash } from "node:crypto";
import { SiteError } from "../lib/site-error";
import { publishError } from "./errors";
import { redact } from "./redact";
import type { OperationPlan, OperationRequest, PublishOperation, StepReport } from "./types";
import { ui } from "@/lib/ui-text";

/**
 * The hash of what the operator is shown: operation, slug, each step's id, state, detail and flags, the warnings,
 * and whether it is a test publish (a dry run and its confirmation must agree on that too).
 */
export function planHash(
  operation: PublishOperation,
  slug: string,
  steps: readonly StepReport[],
  warnings: readonly string[] = [],
  test: boolean = false,
): string {
  const shown = steps.map((step) => [step.id, step.state, step.detail ?? "", step.destructive === true, step.manual?.instructions ?? ""]);
  // A normal plan hashes exactly as before the test publish existed.
  const hashed = test ? [operation, slug, shown, warnings, "test"] : [operation, slug, shown, warnings];
  return createHash("sha256").update(JSON.stringify(hashed)).digest("hex");
}

/** A plan with every text redacted and its hash; `test` marks a test publish («Δοκιμαστική δημοσίευση»). */
export function makePlan(
  operation: PublishOperation,
  slug: string,
  steps: readonly StepReport[],
  warnings: readonly string[] = [],
  test: boolean = false,
): OperationPlan {
  // redact() returns deep copies, so the plan never shares an object with the caller.
  const safeSteps = redact(steps);
  const safeWarnings = redact(warnings);
  const hash = planHash(operation, slug, safeSteps, safeWarnings, test);
  return { operation, slug, steps: safeSteps, warnings: safeWarnings, planHash: hash, ...(test ? { test: true } : {}) };
}

/** The refusal of a destructive plan confirmed without the site's folder name typed exactly (DESIGN §2). */
function typedConfirmationRefusal(slug: string): SiteError {
  const sentence = ui("Αυτή η ενέργεια αλλάζει ή αφαιρεί κάτι οριστικά. Για να την επιβεβαιώσετε, γράψτε ακριβώς το όνομα φακέλου του ιστότοπου: {slug}.", { slug });
  return new SiteError("invalid_request", 400, sentence, { field: "typedConfirmation" });
}

/**
 * `false` for a dry run (`confirm` absent or `false`): answer the plan. `true` when the request confirms this very
 * plan. Throws `plan_changed` (with the new plan in its details) when it confirms another one, or none, and
 * `invalid_request` (`details.field`: `"typedConfirmation"`) when a plan with a `destructive` step is confirmed
 * without the site's slug typed: type-to-confirm is enforced here, not only by the dialog.
 */
export function isConfirmedExecution(request: OperationRequest, plan: OperationPlan): boolean {
  if (request.confirm !== true) return false;
  if (request.planHash !== plan.planHash) throw publishError("plan_changed", { plan });
  const destructive = plan.steps.some((step) => step.destructive === true);
  const typed = typeof request.typedConfirmation === "string" ? request.typedConfirmation.trim() : "";
  if (destructive && typed !== plan.slug) throw typedConfirmationRefusal(plan.slug);
  return true;
}
