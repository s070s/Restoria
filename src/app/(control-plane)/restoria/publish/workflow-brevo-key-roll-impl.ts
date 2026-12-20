/**
 * The work of «Ανανέωση κλειδιού Brevo» (RS-AUTO-04-c, definition `lib/workflow-brevo-key-roll.ts`).
 * - «new-key»: the pasted key gets the same check `saveBrevoKey` makes (`brevoKeyProblem` for its shape, then Brevo's
 *   `GET /v3/account`) and is NOT saved. A pasted secret cannot reach the api step through the run, so the editor keeps
 *   it, with the site's old key (`readSiteKey`, read before anything is replaced), in this process's memory only, per site.
 * - «install»: `saveBrevoKey` (it writes the Worker secret) and then `writeSiteKey`, so the editor's copy follows the
 *   Worker's. If the process restarted since the paste the memory is empty and the step says to paste again.
 * - «delete-old»: Brevo's `GET /v3/account` with the OLD key must now answer 401. `site-keys.ts` keeps no earlier value, so
 *   the old key is the one held in memory since «new-key». Without it (none was stored, or the process restarted) the
 *   check cannot ask about the old key: it only proves the NEW key still works, so a wrong key was not deleted, and says so.
 * No key is written to the run, an audit line, an output or an error.
 */
import { brevoKeyProblem } from "../lib/brevo-key-copy";
import { SiteError } from "../lib/site-error";
import { BREVO_KEY_ROLL } from "../lib/workflow-brevo-key-roll";
import { ui } from "@/lib/ui-text";
import { assertBrevoAcceptsKey, readBrevoKeyStatus, saveBrevoKey } from "./brevo-key";
import { registerSecret } from "./redact";
import { nowOf, requireProvisioned } from "./operation-base";
import { readSiteKey, writeSiteKey } from "./site-keys";
import { siteSlugOf } from "./workflow-site-build-key-impl";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

/** What a roll holds between its steps: the new key until it is installed, the old key until its deletion is proved. */
interface RollMemory {
  newKey: string | null;
  oldKey: string | null;
}

const memory = new Map<string, RollMemory>();

/** Tests only: forget every roll in memory (as a restart does). */
export function forgetBrevoRollsForTests(): void {
  memory.clear();
}

/** A refusal of a key by Brevo or a check that could not be made: Brevo's sentence, to show and wait. */
function isBrevoRefusal(err: unknown): err is SiteError {
  return err instanceof SiteError && (err.code === "invalid_request" || err.code === "provider_error");
}

async function checkNewKey(ctx: WorkflowStepContext, pasted?: string): Promise<{ ok: boolean; detail: string }> {
  if (!pasted) return { ok: false, detail: ui("Επικολλήστε το κλειδί.") };
  const slug = siteSlugOf(ctx.accountKey);
  const problem = brevoKeyProblem(pasted);
  if (problem) return { ok: false, detail: ui(problem) };
  const oldKey = await readSiteKey(slug, "brevo");
  if (pasted === oldKey) return { ok: false, detail: ui("Αυτό είναι το τωρινό κλειδί· φτιάξτε νέο στο Brevo.") };
  try {
    await assertBrevoAcceptsKey(pasted, ctx.deps.fetch);
  } catch (err) {
    if (isBrevoRefusal(err)) return { ok: false, detail: err.message };
    throw err;
  }
  memory.set(slug, { newKey: pasted, oldKey });
  return { ok: true, detail: ui("Το Brevo δέχεται το νέο κλειδί· δεν έχει αποθηκευτεί ακόμη.") };
}

async function install(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const slug = siteSlugOf(ctx.accountKey);
  const roll = memory.get(slug);
  if (!roll?.newKey) {
    throw new SiteError("invalid_request", 400, ui("Το νέο κλειδί δεν είναι πια στη μνήμη του επεξεργαστή· επικολλήστε το ξανά στο βήμα «Νέο κλειδί στο Brevo»."));
  }
  const saved = await saveBrevoKey(slug, roll.newKey, { fetch: ctx.deps.fetch });
  await writeSiteKey(slug, "brevo", roll.newKey, nowOf(ctx.deps));
  memory.set(slug, { newKey: null, oldKey: roll.oldKey });
  const detail = ui("Το νέο κλειδί εγκαταστάθηκε στον ιστότοπο.");
  return { detail: saved.publishNeeded ? `${detail} ${ui("Πατήστε «Δημοσίευση» για να ισχύσει ο έλεγχος Turnstile της φόρμας.")}` : detail };
}

/** Whether the old key still answers: it must not. A Brevo 401 for it is the proof. */
async function checkOldKeyGone(ctx: WorkflowStepContext, oldKey: string): Promise<{ ok: boolean; detail: string }> {
  registerSecret(oldKey);
  try {
    await assertBrevoAcceptsKey(oldKey, ctx.deps.fetch);
  } catch (err) {
    if (err instanceof SiteError && err.code === "invalid_request") return { ok: true, detail: ui("Το παλιό κλειδί δεν απαντά πια: το Brevo το αρνείται.") };
    if (isBrevoRefusal(err)) return { ok: false, detail: err.message };
    throw err;
  }
  return { ok: false, detail: ui("Το παλιό κλειδί απαντά ακόμη· διαγράψτε το στη σελίδα «Κλειδιά API του Brevo» και πατήστε ξανά «Έλεγχος».") };
}

/** Without the old key: only the stored NEW key is read, to prove it still works (the Owner did not delete the wrong one). */
async function checkNewKeyStillWorks(ctx: WorkflowStepContext, slug: string): Promise<{ ok: boolean; detail: string }> {
  const stored = await readSiteKey(slug, "brevo");
  if (!stored) return { ok: false, detail: ui("Δεν υπάρχει αποθηκευμένο νέο κλειδί· επαναλάβετε τη ροή από την αρχή.") };
  try {
    await assertBrevoAcceptsKey(stored, ctx.deps.fetch);
  } catch (err) {
    if (err instanceof SiteError && err.code === "invalid_request") {
      return { ok: false, detail: ui("Το νέο κλειδί δεν γίνεται δεκτό από το Brevo· ίσως διαγράψατε το λάθος κλειδί. Φτιάξτε ξανά νέο κλειδί με τη ροή.") };
    }
    if (isBrevoRefusal(err)) return { ok: false, detail: err.message };
    throw err;
  }
  return { ok: true, detail: ui("Το νέο κλειδί λειτουργεί. Το παλιό κλειδί δεν ήταν γνωστό στον επεξεργαστή, οπότε δεν ελέγχθηκε ότι διαγράφηκε.") };
}

async function checkDeleted(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const slug = siteSlugOf(ctx.accountKey);
  const oldKey = memory.get(slug)?.oldKey ?? null;
  const verdict = oldKey ? await checkOldKeyGone(ctx, oldKey) : await checkNewKeyStillWorks(ctx, slug);
  if (verdict.ok) memory.delete(slug);
  return verdict;
}

export const BREVO_KEY_ROLL_IMPL: WorkflowImplementation = {
  definition: BREVO_KEY_ROLL,
  handlers: {
    "new-key": {
      async plan(ctx) {
        requireProvisioned(siteSlugOf(ctx.accountKey));
        return { state: "needs_you" };
      },
      check: checkNewKey,
    },
    install: {
      async plan(ctx) {
        const status = await readBrevoKeyStatus(siteSlugOf(ctx.accountKey), ctx.deps);
        return { state: "will_create", detail: status.set ? ui("Ο ιστότοπος έχει ήδη κλειδί Brevo· θα αντικατασταθεί.") : ui("Ο ιστότοπος δεν έχει ακόμη κλειδί Brevo.") };
      },
      run: install,
    },
    "delete-old": {
      async plan() {
        return { state: "needs_you" };
      },
      check: checkDeleted,
    },
  },
};
