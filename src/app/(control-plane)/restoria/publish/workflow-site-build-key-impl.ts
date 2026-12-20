/**
 * The work of «Κλειδί build του γιατρού» (RS-AUTO-06-b, definition `lib/workflow-site-build-key.ts`).
 * - A stored key that Cloudflare still accepts for the site's account (`checkDoctorKey`, GET only) ends the workflow:
 *   the plan says «exists» and every later step is skipped.
 * - The pasted key is checked with `checkDoctorKey` and, only when it passes, stored with `writeSiteKey` right there:
 *   a pasted secret never reaches a later step in memory, so the api step reads it back from the keys file. A refused
 *   key keeps the step waiting with Cloudflare's reason and stores nothing.
 * - `connectBuildKey` is what the repair path does with a Doctor key: register it as the account's build key, point the
 *   site's trigger at it and record its id in `site.json`. Every step of it is repeatable, so a retry changes nothing twice.
 * The key itself is registered as a secret by the readers and checkers; no line, output or error holds it.
 */
import { SiteError } from "../lib/site-error";
import { updateSiteDeploy } from "../lib/sites";
import { buildHandTickedPermissions } from "../lib/build-key-template";
import { SITE_BUILD_KEY } from "../lib/workflow-site-build-key";
import { ui } from "@/lib/ui-text";
import { auditCalls } from "./audit";
import { checkDoctorKey, findDoctorBuildToken, registerDoctorBuildToken } from "./doctor-build-key";
import type { CloudflareClient } from "./http";
import { nowOf, requireProvisioned, type ProvisionedSite } from "./operation-base";
import { findBuildTrigger, findWorkerTag, patchBuildTrigger } from "./provision-builds";
import { requireSecrets } from "./secrets";
import { readSiteKey, writeSiteKey } from "./site-keys";
import { workflowAuditLog, workflowCloudflare } from "./workflow-clients";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const SITE_PREFIX = "site:";

/** The slug of a site workflow's account key (`site:<slug>`); a refusal for any other account. */
export function siteSlugOf(accountKey: string): string {
  if (!accountKey.startsWith(SITE_PREFIX)) throw new SiteError("invalid_request", 400, ui("Αυτή η ροή εργασιών δουλεύει σε έναν ιστότοπο."));
  return accountKey.slice(SITE_PREFIX.length);
}

/** A provisioned site that builds on Workers Builds: a direct-deploy site is built on this PC and has no build key. */
export function requireBuildSite(slug: string): ProvisionedSite {
  const site = requireProvisioned(slug);
  if (site.deploy.directDeploy) {
    throw new SiteError("invalid_request", 400, ui("Αυτός ο ιστότοπος κατασκευάζεται σε αυτόν τον υπολογιστή, οπότε δεν έχει κλειδί build."));
  }
  return site;
}

export const onCallOf = (ctx: WorkflowStepContext) => auditCalls(workflowAuditLog(ctx.accountKey), "workflow");

/** Cloudflare's refusal of a pasted key, in its own Greek sentence (`checkDoctorKey` words every lasting one this way). */
export function isKeyRefusal(err: unknown): err is SiteError {
  return err instanceof SiteError && err.code === "invalid_request";
}

/** `{ok: true}` when Cloudflare accepts `key` for the site's account; the refusal's sentence otherwise. GET only. */
export async function keyVerdict(ctx: WorkflowStepContext, site: ProvisionedSite, key: string): Promise<{ ok: true; tokenId: string } | { ok: false; reason: string }> {
  try {
    return { ok: true, tokenId: await checkDoctorKey(key, site.accountId, ctx.deps.fetch, onCallOf(ctx)) };
  } catch (err) {
    if (isKeyRefusal(err)) return { ok: false, reason: err.message };
    throw err;
  }
}

/** Where a stored key stands: none, refused (with the reason) or accepted. */
type StoredState = { readonly kind: "none" } | { readonly kind: "refused"; readonly reason: string } | { readonly kind: "accepted" };

async function storedState(ctx: WorkflowStepContext): Promise<StoredState> {
  const slug = siteSlugOf(ctx.accountKey);
  const site = requireBuildSite(slug);
  const key = await readSiteKey(slug, "build");
  if (!key) return { kind: "none" };
  const verdict = await keyVerdict(ctx, site, key);
  return verdict.ok ? { kind: "accepted" } : { kind: "refused", reason: verdict.reason };
}

function storedLine(state: StoredState): string {
  if (state.kind === "accepted") return ui("Το αποθηκευμένο κλειδί γίνεται δεκτό από το Cloudflare.");
  if (state.kind === "refused") return ui("Το αποθηκευμένο κλειδί δεν γίνεται δεκτό: {reason}", { reason: state.reason });
  return ui("Δεν υπάρχει αποθηκευμένο κλειδί.");
}

/** A step after the first is not needed while a stored key works. */
/** The permissions to tick by hand, when the form cannot fill one in (none today). */
function byHandLine(): string | undefined {
  const byHand = buildHandTickedPermissions();
  return byHand.length === 0 ? undefined : ui("Προσθέστε με το χέρι: {permissions}.", { permissions: byHand.join(", ") });
}

async function unlessStored(ctx: WorkflowStepContext, state: "needs_you" | "will_create", detail?: string) {
  if ((await storedState(ctx)).kind === "accepted") return { state: "skipped" as const, detail: ui("Δεν χρειάζεται: υπάρχει αποθηκευμένο κλειδί που λειτουργεί.") };
  return detail === undefined ? { state } : { state, detail };
}

/**
 * What the repair path does with the Doctor's key, repeatable: the key is checked, registered as the account's build key
 * (unless that registration exists), the site's trigger is pointed at it and its id is written to `site.json`. The id is
 * written last, so a site that holds it is completely switched. Returns the key's id.
 */
export async function connectBuildKey(ctx: WorkflowStepContext, cf: CloudflareClient, slug: string, key: string): Promise<string> {
  const site = requireBuildSite(slug);
  const tokenId = await checkDoctorKey(key, site.accountId, ctx.deps.fetch, onCallOf(ctx));
  const registered = await findDoctorBuildToken(cf, site.accountId, slug, tokenId);
  const uuid = registered?.tokenId === tokenId ? registered.uuid : await registerDoctorBuildToken(cf, site.accountId, slug, key, tokenId);
  const workerTag = await findWorkerTag(cf, site.accountId, site.workerName);
  const trigger = workerTag ? await findBuildTrigger(cf, site.accountId, workerTag) : null;
  if (trigger) await patchBuildTrigger(cf, site.accountId, trigger, uuid);
  if (site.cloudflare.deployTokenId !== tokenId) updateSiteDeploy(slug, { cloudflare: { deployTokenId: tokenId, accountId: site.accountId } });
  return tokenId;
}

async function checkPastedKey(ctx: WorkflowStepContext, pasted?: string): Promise<{ ok: boolean; detail: string }> {
  if (!pasted) return { ok: false, detail: ui("Επικολλήστε το κλειδί.") };
  const slug = siteSlugOf(ctx.accountKey);
  const verdict = await keyVerdict(ctx, requireBuildSite(slug), pasted);
  if (!verdict.ok) return { ok: false, detail: verdict.reason };
  await writeSiteKey(slug, "build", pasted, nowOf(ctx.deps));
  return { ok: true, detail: ui("Το κλειδί ελέγχθηκε και αποθηκεύτηκε.") };
}

async function connect(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const slug = siteSlugOf(ctx.accountKey);
  const key = await readSiteKey(slug, "build");
  if (!key) throw new SiteError("invalid_request", 400, ui("Δεν υπάρχει αποθηκευμένο κλειδί· κάντε πρώτα το βήμα της δημιουργίας του κλειδιού."));
  const cf = workflowCloudflare(ctx, (await requireSecrets()).cloudflareApiToken);
  await connectBuildKey(ctx, cf, slug, key);
  return { detail: ui("Το κλειδί αποθηκεύτηκε και συνδέθηκε με το build του ιστότοπου.") };
}

export const SITE_BUILD_KEY_IMPL: WorkflowImplementation = {
  definition: SITE_BUILD_KEY,
  handlers: {
    stored: {
      async plan(ctx) {
        const state = await storedState(ctx);
        return { state: state.kind === "accepted" ? "exists" : "will_create", detail: storedLine(state) };
      },
      async check(ctx) {
        return { ok: true, detail: storedLine(await storedState(ctx)) };
      },
    },
    "make-key": {
      plan: (ctx) => unlessStored(ctx, "needs_you", byHandLine()),
      check: checkPastedKey,
    },
    connect: { plan: (ctx) => unlessStored(ctx, "will_create"), run: connect },
  },
};
