/**
 * The work of «Αποχώρηση πελάτη» (RS-AUTO-16-a, definition `lib/workflow-offboard.ts`). It makes no outside call at all:
 * - «Σημείωση της ώρας έναρξης»: the run's start time becomes the value `startedAt`.
 * - The pasted site name is checked against the editor's own sites; «Το αποθετήριο» reads the site's `<org>/<repo>` into
 *   the values `owner` and `repo`, which fill the link of the transfer step.
 * - The transfer is never done by the editor (it cannot be undone): that step only waits for the Owner and the Doctor.
 * - «Νέο κλειδί build»: done when the site's stored build key (`siteKeyDates`, a date, never the key) is newer than
 *   `startedAt`.
 * - The two seat steps only wait.
 */
import { SiteError } from "../lib/site-error";
import { readSiteDeploy } from "../lib/sites";
import { CLIENT_OFFBOARD } from "../lib/workflow-offboard";
import { ui } from "@/lib/ui-text";
import { nowOf } from "./operation-base";
import { siteKeyDates } from "./site-keys";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const NO_SITE_SENTENCE = "Δεν βρέθηκε ιστότοπος με όνομα «{slug}» στον επεξεργαστή.";
const NO_REPO_SENTENCE = "Ο ιστότοπος «{slug}» δεν έχει αποθετήριο στο GitHub, οπότε δεν υπάρχει τι να μεταφερθεί.";
const NO_SITE_NAME_SENTENCE = "Γράψτε πρώτα το όνομα του ιστότοπου.";
const NO_START_SENTENCE = "Λείπει η ώρα έναρξης της ροής· ξεκινήστε τη ροή ξανά.";
const OLD_KEY_SENTENCE = "Ο ιστότοπος «{slug}» δεν έχει ακόμη νέο κλειδί build: το αποθηκευμένο είναι παλιότερο από την έναρξη αυτής της ροής ή λείπει. Τρέξτε τη ροή «Κλειδί build του γιατρού» και ξαναδοκιμάστε.";

const NEEDS_YOU = { async plan() { return { state: "needs_you" as const }; } };

/** The `<org>/<repo>` of the site as `{ owner, repo }`, or a refusal with a sentence (no such site, no repository). */
function repositoryOf(slug: string): { owner: string; repo: string } {
  let full: string | undefined;
  try {
    full = readSiteDeploy(slug)?.github?.repo;
  } catch (err) {
    if (!(err instanceof SiteError)) throw err;
    throw new SiteError("invalid_request", 400, ui(NO_SITE_SENTENCE, { slug }), { reason: "no_site" });
  }
  const [owner, repo] = (full ?? "").split("/");
  if (!owner || !repo) throw new SiteError("invalid_request", 400, ui(NO_REPO_SENTENCE, { slug }), { reason: "no_repo" });
  return { owner, repo };
}

function slugOf(ctx: WorkflowStepContext): string {
  // The typed name, else the client's own site (`clientStartInputs`).
  const slug = (ctx.inputs.site ?? ctx.inputs.clientSite)?.trim() ?? "";
  if (slug === "") throw new SiteError("invalid_request", 400, ui(NO_SITE_NAME_SENTENCE), { field: "site" });
  return slug;
}

async function checkSite(_ctx: WorkflowStepContext, pasted?: string): Promise<{ ok: boolean; detail: string }> {
  const slug = pasted?.trim() ?? "";
  if (slug === "") return { ok: false, detail: ui(NO_SITE_NAME_SENTENCE) };
  try {
    const { owner, repo } = repositoryOf(slug);
    return { ok: true, detail: ui("Ο ιστότοπος «{slug}» έχει το αποθετήριο {owner}/{repo}.", { slug, owner, repo }) };
  } catch (err) {
    if (err instanceof SiteError && err.code === "invalid_request") return { ok: false, detail: err.message };
    throw err;
  }
}

async function checkNewKey(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const slug = slugOf(ctx);
  const startedAt = Date.parse(ctx.inputs.startedAt ?? "");
  if (Number.isNaN(startedAt)) throw new SiteError("invalid_request", 409, ui(NO_START_SENTENCE), { reason: "no_start" });
  const stored = (await siteKeyDates(slug)).build;
  if (stored === null || Date.parse(stored) <= startedAt) return { ok: false, detail: ui(OLD_KEY_SENTENCE, { slug }) };
  return { ok: true, detail: ui("Ο ιστότοπος «{slug}» έχει νέο κλειδί build.", { slug }) };
}

export const CLIENT_OFFBOARD_IMPL: WorkflowImplementation = {
  definition: CLIENT_OFFBOARD,
  handlers: {
    started: {
      async plan() {
        return { state: "will_create", detail: ui("Ο επεξεργαστής σημειώνει την ώρα έναρξης· δεν αλλάζει τίποτα αλλού.") };
      },
      async run(ctx) {
        return { detail: ui("Η ώρα έναρξης σημειώθηκε."), outputs: { startedAt: nowOf(ctx.deps).toISOString() } };
      },
    },
    site: {
      async plan(ctx) {
        const known = ctx.inputs.clientSite?.trim() ?? "";
        if (known === "") return { state: "needs_you" };
        const verdict = await checkSite(ctx, known);
        // A site with no repository is the Owner's to answer: the step waits and says why.
        return verdict.ok ? { state: "exists", detail: verdict.detail } : { state: "needs_you", detail: verdict.detail };
      },
      check: checkSite,
    },
    repo: {
      async plan() {
        return { state: "will_create", detail: ui("Ο επεξεργαστής διαβάζει το αποθετήριο του ιστότοπου· δεν αλλάζει τίποτα.") };
      },
      async run(ctx) {
        const { owner, repo } = repositoryOf(slugOf(ctx));
        return { detail: `${owner}/${repo}`, outputs: { owner, repo } };
      },
    },
    transfer: NEEDS_YOU,
    "new-key": { plan: NEEDS_YOU.plan, check: checkNewKey },
    "cf-seat": NEEDS_YOU,
    "gh-seat": NEEDS_YOU,
  },
};
