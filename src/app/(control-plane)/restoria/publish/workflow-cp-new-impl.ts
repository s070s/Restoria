/**
 * The work of «Νέο κλειδί Cloudflare» (RS-AUTO-03-a, definition `lib/workflow-cp-new.ts`).
 * - The GitHub names are asked only when no settings are saved; otherwise those steps are skipped.
 * - The pasted key goes through `saveAndCheckSettings`, the same check and save as «Ρυθμίσεις δημοσίευσης…»: a refused
 *   key keeps the step waiting with Cloudflare's reason, so the Owner can paste again; nothing is saved then.
 * - Two-step sign-in is read from the key's user (`two_factor_authentication_enabled` of `GET /user`): off, or
 *   unreadable, is a warning in the step's line, never a stop.
 */
import { handTickedPermissions } from "../lib/cp-key-template";
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { CP_KEY_NEW } from "../lib/workflow-cp-new";
import { ui } from "@/lib/ui-text";
import { readSecrets, requireSecrets } from "./secrets";
import { saveAndCheckSettings } from "./settings-check";
import { workflowCloudflare } from "./workflow-clients";
import { proveSavedKey } from "./workflow-cp-roll-impl";
import type { WorkflowImplementation, WorkflowStepContext, WorkflowStepHandler } from "./workflow-runner";

const TWO_STEP_ON = "Η σύνδεση δύο βημάτων του λογαριασμού Cloudflare είναι ενεργή.";
const TWO_STEP_OFF =
  "Προσοχή: ο λογαριασμός Cloudflare δεν έχει σύνδεση δύο βημάτων. Ενεργοποιήστε την στο «My Profile → Authentication» του Cloudflare· το κλειδί λειτουργεί και χωρίς αυτήν.";
const TWO_STEP_UNKNOWN = "Η σύνδεση δύο βημάτων δεν διαβάστηκε· ελέγξτε την στο «My Profile → Authentication» του Cloudflare.";

/** A GitHub name step: skipped when the settings already hold the name. */
function githubNameStep(saved: "githubOrg" | "expectedGithubLogin"): WorkflowStepHandler {
  return {
    async plan() {
      const secrets = await readSecrets();
      return secrets?.[saved] ? { state: "exists", detail: secrets[saved] } : { state: "needs_you" };
    },
  };
}

/** The GitHub names to save with the key: the ones just typed, else the saved ones. */
async function githubNames(ctx: WorkflowStepContext): Promise<{ githubOrg: string; expectedGithubLogin: string }> {
  const saved = await readSecrets();
  return {
    githubOrg: ctx.inputs["github-org"] ?? saved?.githubOrg ?? "",
    expectedGithubLogin: ctx.inputs["github-login"] ?? saved?.expectedGithubLogin ?? "",
  };
}

async function checkPastedKey(ctx: WorkflowStepContext, pasted?: string): Promise<{ ok: boolean; detail: string }> {
  if (!pasted) return { ok: false, detail: ui("Επικολλήστε το κλειδί.") };
  try {
    await saveAndCheckSettings({ cloudflareApiToken: pasted, ...(await githubNames(ctx)) }, { fetch: ctx.deps.fetch, now: ctx.deps.now });
  } catch (err) {
    // A refusal keeps the step open with the sentence the settings dialog shows; anything else is a real failure.
    if (err instanceof SiteError && (err.code === "provider_auth" || err.code === "provider_error" || err.code === "invalid_request")) {
      return { ok: false, detail: err.message };
    }
    throw err;
  }
  return { ok: true, detail: ui("Το κλειδί αποθηκεύτηκε.") };
}

async function checkTwoStep(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const secrets = await requireSecrets();
  let user: unknown;
  try {
    user = await workflowCloudflare(ctx, secrets.cloudflareApiToken).get<unknown>("/user");
  } catch {
    return { ok: true, detail: ui(TWO_STEP_UNKNOWN) };
  }
  const enabled = isRecord(user) ? user.two_factor_authentication_enabled : undefined;
  if (enabled === true) return { ok: true, detail: ui(TWO_STEP_ON) };
  if (enabled === false) return { ok: true, detail: ui(TWO_STEP_OFF) };
  return { ok: true, detail: ui(TWO_STEP_UNKNOWN) };
}

export const CP_KEY_NEW_IMPL: WorkflowImplementation = {
  definition: CP_KEY_NEW,
  handlers: {
    "github-org": githubNameStep("githubOrg"),
    "github-login": githubNameStep("expectedGithubLogin"),
    "make-key": {
      async plan() {
        const byHand = handTickedPermissions();
        if (byHand.length === 0) return { state: "needs_you" };
        return { state: "needs_you", detail: ui("Προσθέστε με το χέρι: {permissions}.", { permissions: byHand.join(", ") }) };
      },
      check: checkPastedKey,
    },
    "two-step": {
      async plan() {
        return { state: "will_create" };
      },
      check: checkTwoStep,
    },
    proof: {
      async plan() {
        return { state: "will_create" };
      },
      check: proveSavedKey,
    },
  },
};
