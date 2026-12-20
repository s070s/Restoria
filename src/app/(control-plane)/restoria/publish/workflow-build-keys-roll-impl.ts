/**
 * The work of «Ανανέωση κλειδιών build» (RS-AUTO-04-b, definition `lib/workflow-build-keys-roll.ts`).
 *
 * Where each site stands is read from the keys file and `site.json`, not kept in the run, so a retry (or a second run)
 * continues from what is really done: a site HAS A NEW KEY when the key stored for it is accepted by Cloudflare and is
 * not the one `site.json` names as its build key (`deploy.cloudflare.deployTokenId`); it is SWITCHED once `site.json`
 * names the stored key (`connectBuildKey` writes that id last, after the registration and the trigger).
 * - «new-keys»: each paste is checked for the NEXT site of the list that has no new key and stored for it; the step stays
 *   waiting, saying which site is next, until every site has one.
 * - «switch»: sites are switched in the list's order; the first failure stops the step naming the site, and a retry
 *   passes over the sites already switched (no write call for them).
 * - Deleting an old key is the Doctor's own click («delete-old»): the key is in the Doctor's account, and neither
 *   `builds.ts` nor API-FACTS has a call that deletes a Workers Builds key. The editor's own key is never touched.
 * A pasted key is checked and stored in the same call and never kept anywhere else; lines name sites, never keys.
 */
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { listSites } from "../lib/sites";
import { buildHandTickedPermissions } from "../lib/build-key-template";
import { BUILD_KEYS_ROLL } from "../lib/workflow-build-keys-roll";
import { ui } from "@/lib/ui-text";
import { cloudflareClient } from "./http";
import { nowOf, type ProvisionedSite } from "./operation-base";
import { requireSecrets } from "./secrets";
import { readSiteKey, writeSiteKey } from "./site-keys";
import { workflowCloudflare } from "./workflow-clients";
import { connectBuildKey, keyVerdict, onCallOf, requireBuildSite } from "./workflow-site-build-key-impl";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const NO_SITES = "Δεν υπάρχουν ιστότοποι που κατασκευάζονται στο Cloudflare.";
const ALL_HAVE_KEYS = "Όλοι οι ιστότοποι έχουν νέο κλειδί.";

/** The provisioned sites that build on Workers Builds, in the dashboard's order. Direct-deploy and attached sites have no Restoria build key. */
export function listBuildSites(): string[] {
  const slugs: string[] = [];
  for (const summary of listSites()) {
    if (summary.broken) continue;
    try {
      const site = requireBuildSite(summary.slug);
      if (site.deploy.mode !== "attached") slugs.push(summary.slug);
    } catch (err) {
      if (!(err instanceof SiteError)) throw err;
    }
  }
  return slugs;
}

/** The run's saved list (`list` step output), else the sites as they are now. */
function sitesOfRun(ctx: WorkflowStepContext): string[] {
  const text = ctx.inputs.sites;
  if (!text) return listBuildSites();
  const parsed: unknown = JSON.parse(text);
  return Array.isArray(parsed) ? parsed.filter((slug): slug is string => typeof slug === "string") : [];
}

interface SiteKeys {
  readonly slug: string;
  readonly site: ProvisionedSite;
  /** The key stored for the site (registered as a secret by `readSiteKey`), or `null`. */
  readonly stored: string | null;
  /** The stored key's id when Cloudflare accepts it, else `null`. */
  readonly storedTokenId: string | null;
}

/** The id of `key` when Cloudflare says it is active; `null` for any refusal. GET only. */
async function verifiedId(ctx: WorkflowStepContext, key: string): Promise<string | null> {
  const client = cloudflareClient({ token: key, fetch: ctx.deps.fetch, readOnly: true, onCall: onCallOf(ctx) });
  try {
    const verified = await client.get<unknown>("/user/tokens/verify");
    return isRecord(verified) && verified.status === "active" && typeof verified.id === "string" ? verified.id : null;
  } catch (err) {
    if (err instanceof SiteError && (err.code === "provider_auth" || err.code === "invalid_request")) return null;
    throw err;
  }
}

async function keysOf(ctx: WorkflowStepContext, slug: string): Promise<SiteKeys> {
  const site = requireBuildSite(slug);
  const stored = await readSiteKey(slug, "build");
  return { slug, site, stored, storedTokenId: stored ? await verifiedId(ctx, stored) : null };
}

const hasNewKey = (keys: SiteKeys): boolean => keys.storedTokenId !== null && keys.storedTokenId !== keys.site.cloudflare.deployTokenId;
const isSwitched = (keys: SiteKeys): boolean => keys.storedTokenId !== null && keys.storedTokenId === keys.site.cloudflare.deployTokenId;

async function allKeys(ctx: WorkflowStepContext): Promise<SiteKeys[]> {
  const all: SiteKeys[] = [];
  for (const slug of sitesOfRun(ctx)) all.push(await keysOf(ctx, slug));
  return all;
}

async function pasteNewKey(ctx: WorkflowStepContext, pasted?: string): Promise<{ ok: boolean; detail: string }> {
  const pending = (await allKeys(ctx)).filter((keys) => !hasNewKey(keys));
  const next = pending[0];
  if (!next) return { ok: true, detail: ui(ALL_HAVE_KEYS) };
  if (!pasted) return { ok: false, detail: ui("Επικολλήστε το κλειδί για τον {site}.", { site: next.slug }) };
  const verdict = await keyVerdict(ctx, next.site, pasted);
  if (!verdict.ok) return { ok: false, detail: ui("Ιστότοπος {site}: {reason}", { site: next.slug, reason: verdict.reason }) };
  if (verdict.tokenId === next.site.cloudflare.deployTokenId) {
    return { ok: false, detail: ui("Αυτό είναι το τωρινό κλειδί του {site}· φτιάξτε νέο.", { site: next.slug }) };
  }
  await writeSiteKey(next.slug, "build", pasted, nowOf(ctx.deps));
  const following = pending[1];
  if (!following) return { ok: true, detail: ui("Αποθηκεύτηκε για {site}· {allHaveKeys}", { site: next.slug, allHaveKeys: ui(ALL_HAVE_KEYS) }) };
  return { ok: false, detail: ui("Αποθηκεύτηκε για {site}· επικολλήστε το κλειδί για τον {next}.", { site: next.slug, next: following.slug }) };
}

/** A refusal that names the site, keeping the original's kind. */
function namedFailure(slug: string, err: unknown): unknown {
  if (!(err instanceof SiteError)) return err;
  return new SiteError(err.code, err.status, ui("Ο ιστότοπος {site} δεν άλλαξε κλειδί build: {reason}", { site: slug, reason: err.message }), err.details);
}

async function switchSites(ctx: WorkflowStepContext): Promise<{ detail: string; outputs: Record<string, string> }> {
  const cf = workflowCloudflare(ctx, (await requireSecrets()).cloudflareApiToken);
  const switched: string[] = [];
  for (const slug of sitesOfRun(ctx)) {
    const keys = await keysOf(ctx, slug);
    if (isSwitched(keys)) {
      switched.push(slug);
      continue;
    }
    if (!keys.stored) throw new SiteError("invalid_request", 400, ui("Ο ιστότοπος {site} δεν έχει νέο κλειδί· επαναλάβετε το βήμα των νέων κλειδιών.", { site: slug }));
    try {
      await connectBuildKey(ctx, cf, slug, keys.stored);
    } catch (err) {
      throw namedFailure(slug, err);
    }
    switched.push(slug);
  }
  return { detail: ui("Άλλαξε το κλειδί build: {sites}.", { sites: switched.join(", ") }), outputs: { switched: JSON.stringify(switched) } };
}

/** Steps after the list are needed only when some site builds on Workers Builds. */
function whenSites(ctx: WorkflowStepContext, state: "needs_you" | "will_create", detail: (sites: string) => string) {
  const sites = sitesOfRun(ctx);
  if (sites.length === 0) return { state: "skipped" as const, detail: ui(NO_SITES) };
  return { state, detail: detail(sites.join(", ")) };
}

export const BUILD_KEYS_ROLL_IMPL: WorkflowImplementation = {
  definition: BUILD_KEYS_ROLL,
  handlers: {
    list: {
      async plan() {
        const sites = listBuildSites();
        if (sites.length === 0) return { state: "exists", detail: ui(NO_SITES) };
        return { state: "will_create", detail: sites.join(", ") };
      },
      async run() {
        const sites = listBuildSites();
        return { detail: sites.length === 0 ? ui(NO_SITES) : sites.join(", "), outputs: { sites: JSON.stringify(sites) } };
      },
    },
    "new-keys": {
      async plan(ctx) {
        if (sitesOfRun(ctx).length === 0) return { state: "skipped", detail: ui(NO_SITES) };
        const pending = (await allKeys(ctx)).filter((keys) => !hasNewKey(keys));
        if (pending.length === 0) return { state: "exists", detail: ui(ALL_HAVE_KEYS) };
        const next = pending[0].slug;
        const rest = pending.slice(1).map((keys) => keys.slug).join(", ");
        // The next site, and the ones after it only when there are any (live run 2026-12-10: one site was named twice).
        const order = rest ? ui("Επόμενος ιστότοπος: {next}. Μετά: {rest}.", { next, rest }) : ui("Επόμενος ιστότοπος: {next}.", { next });
        const byHand = buildHandTickedPermissions();
        if (byHand.length === 0) return { state: "needs_you", detail: order };
        return { state: "needs_you", detail: `${order} ${ui("Προσθέστε με το χέρι: {permissions}.", { permissions: byHand.join(", ") })}` };
      },
      check: pasteNewKey,
    },
    switch: {
      plan: async (ctx) => whenSites(ctx, "will_create", (sites) => ui("Θα αλλάξει κλειδί: {sites}.", { sites })),
      run: switchSites,
    },
    "delete-old": {
      plan: async (ctx) => whenSites(ctx, "needs_you", (sites) => ui("Ιστότοποι: {sites}.", { sites })),
    },
  },
};
