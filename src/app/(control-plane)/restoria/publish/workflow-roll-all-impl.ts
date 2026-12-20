/**
 * The work of «Ανανέωση όλων των κλειδιών» (`lib/workflow-roll-all.ts`): the first step notes when the run started; the
 * three business renewals run as they do alone; the last step lists the sites with a Brevo key dated before that start
 * and waits until there is none (a site with no Brevo key has nothing to renew).
 */
import { quoted, ui } from "@/lib/ui-text";
import { listSites } from "../lib/sites";
import { ROLL_ALL, ROLL_ALL_BREVO_STEP, ROLL_ALL_START_STEP, ROLL_ALL_STARTED_INPUT } from "../lib/workflow-roll-all";
import { nowOf } from "./operation-base";
import { siteKeyDates } from "./site-keys";
import { BUILD_KEYS_ROLL_IMPL } from "./workflow-build-keys-roll-impl";
import { composeImplementation } from "./workflow-compose-impl";
import { CP_KEY_ROLL_IMPL } from "./workflow-cp-roll-impl";
import { GITHUB_ROLL_IMPL } from "./workflow-github-roll-impl";
import type { WorkflowImplementation, WorkflowStepContext, WorkflowStepHandler } from "./workflow-runner";

interface BrevoSite {
  readonly slug: string;
  readonly date: string;
}

/** Every site with a stored Brevo key and its date. */
async function brevoSites(): Promise<BrevoSite[]> {
  const sites: BrevoSite[] = [];
  for (const summary of listSites()) {
    const date = (await siteKeyDates(summary.slug)).brevo;
    if (date) sites.push({ slug: summary.slug, date });
  }
  return sites;
}

const START: WorkflowStepHandler = {
  plan: async () => ({ state: "will_create" }),
  run: async (ctx) => {
    const startedAt = nowOf(ctx.deps).toISOString();
    return { detail: ui("Ξεκίνησε: {when}.", { when: startedAt.slice(0, 16).replace("T", " ") }), outputs: { [ROLL_ALL_STARTED_INPUT]: startedAt } };
  },
};

const BREVO_SITES: WorkflowStepHandler = {
  plan: async () => {
    const sites = await brevoSites();
    if (sites.length === 0) return { state: "skipped", detail: ui("Κανένας ιστότοπος δεν έχει κλειδί Brevo.") };
    return { state: "needs_you", detail: ui("Ιστότοποι με κλειδί Brevo: {sites}.", { sites: sites.map((site) => site.slug).join(", ") }) };
  },
  check: async (ctx: WorkflowStepContext) => {
    const startedAt = ctx.inputs[ROLL_ALL_STARTED_INPUT];
    if (!startedAt) return { ok: false, detail: ui("Λείπει η ώρα έναρξης της ανανέωσης· ξεκινήστε τη ροή ξανά.") };
    const pending = (await brevoSites()).filter((site) => site.date < startedAt).map((site) => site.slug);
    if (pending.length === 0) return { ok: true, detail: ui("Κάθε ιστότοπος με κλειδί Brevo έχει νέο κλειδί.") };
    return { ok: false, detail: ui("Μένουν: {sites}. Ανοίξτε τους και ολοκληρώστε την {workflow}.", { sites: pending.join(", "), workflow: quoted(ui("Ανανέωση κλειδιού Brevo")) }) };
  },
};

export const ROLL_ALL_IMPL: WorkflowImplementation = composeImplementation(ROLL_ALL, [
  { stepId: ROLL_ALL_START_STEP, handler: START },
  { prefix: "cp", impl: CP_KEY_ROLL_IMPL },
  { prefix: "github", impl: GITHUB_ROLL_IMPL },
  { prefix: "build", impl: BUILD_KEYS_ROLL_IMPL },
  { stepId: ROLL_ALL_BREVO_STEP, handler: BREVO_SITES },
]);
