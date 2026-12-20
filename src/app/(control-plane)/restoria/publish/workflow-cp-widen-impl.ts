/**
 * The work of «Κλειδί για όλους τους πελάτες» (RS-AUTO-03-d, definition `lib/workflow-cp-widen.ts`): the plan reads
 * what would change (`key-policies.ts`, GET only), the step writes it in one `PUT`, the proof checks the key as a save
 * does. A permission Cloudflare offers no group for, or a group without a known scope, is left to the key's page.
 */
import { SiteError } from "../lib/site-error";
import { CP_KEY_WIDEN } from "../lib/workflow-cp-widen";
import { ui } from "@/lib/ui-text";
import { applyWidening, planWidening, type WideningPlan } from "./key-policies";
import { requireSecrets } from "./secrets";
import { workflowCloudflare } from "./workflow-clients";
import { proveSavedKey } from "./workflow-cp-roll-impl";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const ALREADY_WIDE = "Το κλειδί φτάνει ήδη σε όλους τους λογαριασμούς και όλες τις διευθύνσεις, με όλα τα δικαιώματα.";
const UNKNOWN_SCOPE =
  "Το Cloudflare δεν λέει πού ισχύει ένα από τα δικαιώματα του κλειδιού, οπότε ο επεξεργαστής δεν το αλλάζει. Ανοίξτε τα «Κλειδιά API του Cloudflare», πατήστε «Edit» στο κλειδί και επιλέξτε «All accounts» και «All zones».";

async function widening(ctx: WorkflowStepContext): Promise<WideningPlan> {
  const secrets = await requireSecrets();
  return planWidening(workflowCloudflare(ctx, secrets.cloudflareApiToken));
}

/** The change in one line: every account and zone, the permissions added, the ones left for the key's page. */
function changeLine(plan: WideningPlan): string {
  const parts = [ui("Όλοι οι λογαριασμοί και όλες οι διευθύνσεις.")];
  if (plan.added.length > 0) parts.push(ui("Προστίθενται: {permissions}.", { permissions: plan.added.join(", ") }));
  if (plan.unresolved.length > 0) parts.push(ui("Με το χέρι στη σελίδα του κλειδιού: {permissions}.", { permissions: plan.unresolved.join(", ") }));
  return parts.join(" ");
}

export const CP_KEY_WIDEN_IMPL: WorkflowImplementation = {
  definition: CP_KEY_WIDEN,
  handlers: {
    widen: {
      async plan(ctx) {
        const plan = await widening(ctx);
        if (plan.unknownScope) return { state: "will_create", detail: ui(UNKNOWN_SCOPE) };
        if (!plan.policies) return { state: "exists", detail: ui(ALREADY_WIDE) };
        return { state: "will_create", detail: changeLine(plan) };
      },
      async run(ctx) {
        const plan = await widening(ctx);
        if (plan.unknownScope) throw new SiteError("provider_error", 502, ui(UNKNOWN_SCOPE));
        await applyWidening(workflowCloudflare(ctx, (await requireSecrets()).cloudflareApiToken), plan);
        return { detail: plan.policies ? changeLine(plan) : ui(ALREADY_WIDE) };
      },
    },
    proof: {
      async plan() {
        return { state: "will_create" };
      },
      check: proveSavedKey,
    },
  },
};
