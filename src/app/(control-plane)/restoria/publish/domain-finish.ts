/**
 * The steps «Σύνδεση τομέα…» adds once the domain is active (plan 62, item 17), so the Owner no longer does them by
 * hand in Cloudflare:
 *
 * | Step | What | How |
 * |---|---|---|
 * | G1 | the Google Search Console verification TXT record (only when a code was typed), confirmed in public DNS | list, `POST …/dns_records`, `public-dns.ts` |
 * | D6 | «Always Use HTTPS» on the zone (http → 301 https) | GET, `PATCH /zones/{id}/settings/always_use_https` |
 * | D7 | the Worker's workers.dev and preview addresses off | GET, `POST …/subdomain` |
 * | D8 | `"workers_dev": false, "preview_urls": false` in the site's `wrangler.jsonc`, since every deploy would switch them on again | the working copy, one commit pushed |
 *
 * A site without a domain keeps workers.dev (nothing here runs before the zone is active). The plan reads what
 * Cloudflare holds (GET only) and the working copy as it was last synced; the run syncs it with GitHub first, so a
 * copy that is behind costs one step that changes nothing.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SiteError } from "../lib/site-error";
import { readSiteDeploy, updateSiteDeploy } from "../lib/sites";
import { planDnsRecordCreateCall } from "../provisioning/domain-attach";
import { hasWorkersDevOff } from "../provisioning/wrangler-config";
import { sameCommit } from "./builds";
import { assertPushLogin } from "./github-login";
import { cloudflarePermissionSentence, type CloudflareClient } from "./http";
import type { PlannedStep, ProvisionedSite } from "./operation-base";
import { commitAuthor, commitOf, githubRepoUrl, openWorkingCopy, PUBLISH_BRANCH, siteRepoDir, syncToRemote } from "./publish-checkout";
import { readPublicTxt } from "./public-dns";
import type { PublishCommandRunner } from "./run-command";
import { commitAndPush, turnOffWorkersDevInWorkingCopy } from "./working-copy";
import { readSubdomain, writeSubdomain, type ScriptSubdomain } from "./workers-api";
import type { HttpFetch } from "./http";
import { ui } from "@/lib/ui-text";

const ZONE_SETTING_PERMISSION = "Zone Settings: Edit";

export const GOOGLE_VISIBLE =
  "Ο κωδικός επαλήθευσης Google φαίνεται ήδη στο δημόσιο DNS: πατήστε «Verify» στο Google Search Console και μετά στείλτε το sitemap.xml (Sitemaps).";
export const GOOGLE_NOT_VISIBLE_YET =
  "Ο κωδικός επαλήθευσης Google μπήκε στο Cloudflare αλλά δεν φαίνεται ακόμη στο δημόσιο DNS (λίγα λεπτά, ή μέχρι να ενεργοποιηθεί ο τομέας). Μετά πατήστε «Verify» στο Google Search Console· η επαλήθευση μπορεί να αργήσει έως μία ημέρα.";
/** D6 when the key may not read the zone's settings: the permission, or the same switch by hand. */
export const HTTPS_BY_HAND =
  "Ή ενεργοποιήστε το με το χέρι: Cloudflare → ο τομέας → SSL/TLS → Edge Certificates → «Always Use HTTPS» on.";

/** «Always Use HTTPS» as the zone holds it; `unreadable` when the key may not read zone settings. */
type HttpsSetting = "on" | "off" | "unreadable";

/** What the finishing steps need to know, read with GET calls only (and the local working copy). */
export interface FinishState {
  readonly https: HttpsSetting;
  readonly subdomain: ScriptSubdomain;
  /** The working copy's `wrangler.jsonc` already keeps workers.dev off. */
  readonly wranglerOff: boolean;
}

/** A zone as `site-domain.ts` reads it. */
interface ActiveZone {
  readonly id: string;
  readonly name: string;
}

function httpsSettingPath(zoneId: string): string {
  return `/zones/${zoneId}/settings/always_use_https`;
}

async function readHttpsSetting(cf: CloudflareClient, zoneId: string): Promise<HttpsSetting> {
  try {
    const setting = await cf.get<{ value?: unknown } | null>(httpsSettingPath(zoneId));
    return setting?.value === "on" ? "on" : "off";
  } catch (err) {
    // A key without «Zone Settings: Edit» (made before plan 62) must not block the domain: D6 then asks for it.
    if (err instanceof SiteError && err.code === "provider_auth") return "unreadable";
    throw err;
  }
}

/** The working copy's `wrangler.jsonc` as last synced, keeping workers.dev off; `false` when there is none. */
function workingCopyWranglerOff(slug: string): boolean {
  const file = join(siteRepoDir(slug), "wrangler.jsonc");
  if (!existsSync(file)) return false;
  return hasWorkersDevOff(readFileSync(file, "utf8"));
}

/** What D6–D8 find now (GET only), once the zone is active. */
export async function readFinishState(cf: CloudflareClient, slug: string, site: ProvisionedSite, zoneId: string): Promise<FinishState> {
  const [https, subdomain] = await Promise.all([readHttpsSetting(cf, zoneId), readSubdomain(cf, site.accountId, site.workerName)]);
  return { https, subdomain, wranglerOff: workingCopyWranglerOff(slug) };
}

/**
 * What D8 needs to push: who commits, through which runner (the operation's audited one) and which `fetch` checks the
 * `gh` login, when it is, and whether it pushed (the push builds by itself).
 */
export interface WranglerPushContext {
  readonly run: PublishCommandRunner;
  readonly fetch: HttpFetch;
  readonly now: () => Date;
  readonly githubLogin: string;
  readonly pushed: { value: boolean };
}

/**
 * D8: sync the working copy with GitHub, keep workers.dev off in `wrangler.jsonc`, commit and push when it changed
 * (as the settings' GitHub login only, like every push), and record the push as the last publish when `main` was it.
 */
async function pushWranglerChange(slug: string, site: ProvisionedSite, push: WranglerPushContext): Promise<void> {
  const copy = openWorkingCopy(slug, push.run);
  await syncToRemote(copy, githubRepoUrl(site.github.repo));
  const mainBefore = await commitOf(copy, `origin/${PUBLISH_BRANCH}`);
  if (!turnOffWorkersDevInWorkingCopy(copy.dir)) return;
  await assertPushLogin(slug, "domain", push.run, push.fetch);
  const message = "chore(site): workers.dev and preview addresses off (own domain)";
  const pushed = await commitAndPush(push.run, slug, message, commitAuthor(push.githubLogin));
  if (!pushed) return;
  push.pushed.value = true;
  recordPush(slug, mainBefore, pushed.headSha, push.now());
}

/**
 * The push becomes the last publish only when `main` was still the last publish from here (like the upgrade's
 * `publishRecord`): without it the publish window's «Νέα κατασκευή» would build the commit from before D8, which has workers.dev on,
 * and the row's retry («Νέα κατασκευή») would refuse the site's own `main` as «someone else published». Another `main` is left for «Λήψη αλλαγών».
 */
function recordPush(slug: string, mainBefore: string | null, pushedSha: string, now: Date): void {
  const recorded = readSiteDeploy(slug)?.github?.lastPublishedSha ?? null;
  if (!sameCommit(recorded, mainBefore)) return;
  updateSiteDeploy(slug, { github: { lastPublishedSha: pushedSha, lastPublishedAt: now.toISOString() } });
}

function httpsStep(zone: ActiveZone, accountId: string, state: FinishState, cf: CloudflareClient): PlannedStep {
  const title = ui("Πάντα HTTPS");
  const detail = ui("{domain}: http → https (301)", { domain: zone.name });
  if (state.https === "on") return { report: { id: "D6", title, state: "exists", detail } };
  if (state.https === "unreadable") {
    const instructions = `${cloudflarePermissionSentence(ZONE_SETTING_PERMISSION)} ${ui(HTTPS_BY_HAND)}`;
    const url = `https://dash.cloudflare.com/${accountId}/${zone.name}/ssl-tls/edge-certificates`;
    return { report: { id: "D6", title, state: "needs_you", detail, manual: { instructions, url } } };
  }
  return {
    report: { id: "D6", title, state: "will_create", detail },
    run: async () => void (await cf.send("PATCH", httpsSettingPath(zone.id), { value: "on" })),
  };
}

function subdomainStep(site: ProvisionedSite, state: FinishState, cf: CloudflareClient): PlannedStep {
  const off = !state.subdomain.enabled && !state.subdomain.previews_enabled;
  const report = { id: "D7", title: ui("Κλείσιμο της προσωρινής διεύθυνσης (workers.dev)"), detail: ui("Ιστότοπος «{worker}»: workers.dev και προεπισκοπήσεις", { worker: site.workerName }) };
  if (off) return { report: { ...report, state: "exists" } };
  return {
    report: { ...report, state: "will_create" },
    run: () => writeSubdomain(cf, site.accountId, site.workerName, { enabled: false, previews_enabled: false }),
  };
}

function wranglerStep(slug: string, site: ProvisionedSite, state: FinishState, push: WranglerPushContext): PlannedStep {
  const report = { id: "D8", title: ui("Ρύθμιση wrangler"), detail: ui("wrangler.jsonc: workers_dev και preview_urls κλειστά σε κάθε δημοσίευση") };
  if (state.wranglerOff) return { report: { ...report, state: "exists" } };
  return { report: { ...report, state: "will_create" }, run: () => pushWranglerChange(slug, site, push) };
}

/** D6–D8, in the order they run (HTTPS, the address off now, then for every later deploy). */
export function finishSteps(
  slug: string,
  site: ProvisionedSite,
  zone: ActiveZone,
  state: FinishState,
  cf: CloudflareClient,
  push: WranglerPushContext,
): PlannedStep[] {
  return [httpsStep(zone, site.accountId, state, cf), subdomainStep(site, state, cf), wranglerStep(slug, site, state, push)];
}

/** A record as `GET /zones/{id}/dns_records` lists it. */
interface ZoneRecord {
  readonly type: string;
  readonly name: string;
  readonly content: string;
}

/** TXT content as DNS means it: without the quotes Cloudflare may show around it. */
function bareTxt(content: string): string {
  return content.trim().replace(/^"|"$/g, "");
}

/** G1: the Google verification TXT at the domain; it may go in while the zone is still pending (like R1…). */
export function googleStep(
  domain: string,
  value: string,
  zoneRecords: readonly ZoneRecord[],
  zone: () => ActiveZone | null,
  cf: CloudflareClient,
): PlannedStep {
  const exists = zoneRecords.some((record) => record.type === "TXT" && record.name.toLowerCase() === domain && bareTxt(record.content) === value);
  const report = { id: "G1", title: ui("Επαλήθευση Google"), detail: `TXT ${domain} → ${value}` };
  if (exists) return { report: { ...report, state: "exists" } };
  const create = async () => {
    const target = zone();
    if (!target) throw new Error("googleStep: the domain's zone does not exist yet");
    const call = planDnsRecordCreateCall(target.id, { type: "TXT", name: domain, content: value });
    await cf.send("POST", call.path, call.body);
  };
  return { report: { ...report, state: "will_create" }, run: create };
}

/** After G1 exists or ran: whether the public resolver already answers the code (GET only). */
export async function googleVisibilitySentence(fetch: HttpFetch, domain: string, value: string): Promise<string> {
  const values = await readPublicTxt(fetch, domain);
  return values?.includes(value) ? GOOGLE_VISIBLE : GOOGLE_NOT_VISIBLE_YET;
}
