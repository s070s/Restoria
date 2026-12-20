/**
 * The work of «Ειδοποίηση για αποτυχημένη δημοσίευση» (RS-AUTO-07-b, definition `lib/workflow-build-alert.ts`).
 * The alert's email is the business login's (`cloudflareEmail` of the saved settings). An account that offers no such alert
 * (every Free account seen, live run 2026-12-10) needs nothing: both steps are skipped with a line that says why. Cloudflare
 * refusing the request (`needsYou` of `ensureBuildFailureAlert`) ends the step as done with a line that names the
 * Notifications page and its address: the run never fails for it. The second step only reads, and says the same when the
 * alert is not there.
 */
import { deepLink } from "../lib/deep-links";
import { SiteError } from "../lib/site-error";
import { BUILD_ALERT } from "../lib/workflow-build-alert";
import { ui } from "@/lib/ui-text";
import { BUILD_ALERT_DEEP_LINK_ID, buildFailureAlertOffered, ensureBuildFailureAlert, findBuildFailureAlert } from "./build-alerts";
import { requireSecrets } from "./secrets";
import { siteTarget } from "./workflow-site";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const NOTHING_NEEDED_SENTENCE =
  "Το Cloudflare δεν προσφέρει ειδοποίηση για αποτυχημένη κατασκευή, οπότε δεν χρειάζεται τίποτα: κάθε κατασκευή ξεκινά από δημοσίευση του επεξεργαστή, που δείχνει την αποτυχία της στην «Κατάσταση δημοσίευσης…».";

/** Both steps' plan on an account with no failed-build alert type: skipped, with the reason. */
async function notOfferedPlan(ctx: WorkflowStepContext): Promise<{ state: "skipped"; detail: string } | null> {
  const { cf, accountId } = await siteTarget(ctx);
  return (await buildFailureAlertOffered(cf, accountId)) ? null : { state: "skipped", detail: ui(NOTHING_NEEDED_SENTENCE) };
}

const NO_EMAIL_SENTENCE = "Το email του λογαριασμού Cloudflare δεν είναι γνωστό· αποθηκεύστε πρώτα το κλειδί στις «Ρυθμίσεις δημοσίευσης…».";

/** The sentence that sends the Owner to the account's Notifications page, with its address. */
function openNotificationsSentence(accountId: string): string {
  return ui("Ανοίξτε τη σελίδα «Notifications» του Cloudflare και φτιάξτε την ειδοποίηση με το χέρι: {link}", { link: deepLink(BUILD_ALERT_DEEP_LINK_ID, { accountId }) });
}

async function businessEmail(): Promise<string> {
  const email = (await requireSecrets()).cloudflareEmail?.trim() ?? "";
  if (email === "") throw new SiteError("invalid_request", 400, ui(NO_EMAIL_SENTENCE), { reason: "no_email" });
  return email;
}

async function makeAlert(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const { cf, accountId } = await siteTarget(ctx);
  const result = await ensureBuildFailureAlert(cf, accountId, await businessEmail());
  if ("notOffered" in result) return { detail: ui(NOTHING_NEEDED_SENTENCE) };
  if (result.needsYou) return { detail: `${result.reason} ${openNotificationsSentence(accountId)}` };
  return { detail: result.changed ? ui("Η ειδοποίηση «{name}» δημιουργήθηκε.", { name: result.alert.name }) : ui("Η ειδοποίηση «{name}» υπήρχε ήδη.", { name: result.alert.name }) };
}

async function checkAlert(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const { cf, accountId } = await siteTarget(ctx);
  const alert = await findBuildFailureAlert(cf, accountId);
  if (alert === null) return { ok: true, detail: openNotificationsSentence(accountId) };
  return { ok: true, detail: alert.enabled ? ui("Η ειδοποίηση «{name}» είναι ενεργή.", { name: alert.name }) : ui("Η ειδοποίηση «{name}» υπάρχει αλλά είναι κλειστή· ανοίξτε την στη σελίδα Notifications του Cloudflare.", { name: alert.name }) };
}

export const BUILD_ALERT_IMPL: WorkflowImplementation = {
  definition: BUILD_ALERT,
  handlers: {
    alert: {
      async plan(ctx) {
        const notOffered = await notOfferedPlan(ctx);
        if (notOffered) return notOffered;
        const { cf, accountId } = await siteTarget(ctx);
        const alert = await findBuildFailureAlert(cf, accountId);
        return alert ? { state: "exists", detail: alert.name } : { state: "will_create" };
      },
      run: makeAlert,
    },
    "alert-state": {
      async plan(ctx) {
        return (await notOfferedPlan(ctx)) ?? { state: "will_create" };
      },
      check: checkAlert,
    },
  },
};
