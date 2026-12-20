/**
 * The Cloudflare calls of the site operations (plan 35, DESIGN §3 as amended by §7, WP4) that are not Workers
 * Builds calls (those are `builds.ts`'s, sent by `provision-builds.ts`): the Worker's versions and deployments
 * (status, rollback), its workers.dev address and its custom domains (offline), and its secrets
 * («Κλειδί Brevo…»). All of them go
 * through `CloudflareClient` (`http.ts`), so refusals, redaction, the audit log and `readOnly` dry runs are
 * handled there; every path segment taken from a stored id or an answer is URL-encoded.
 *
 * The endpoint shapes follow Cloudflare's API reference as of 2026-10; the supervised live run (h35-01) confirms
 * them on a real account. A version is matched to the commit it was built from by its message
 * (`workers/message`), which the build's deploy command sets to the commit (`--message $WORKERS_CI_COMMIT_SHA`,
 * WP2's trigger configuration).
 */
import { isCommitSha } from "./builds";
import type { CloudflareClient } from "./http";

export interface WorkerVersion {
  readonly id: string;
  readonly number?: number;
  readonly metadata?: { readonly created_on?: string; readonly source?: string } | null;
  readonly annotations?: Readonly<Record<string, string>> | null;
}

interface WorkerDeployment {
  readonly id: string;
  readonly created_on?: string;
  readonly versions: ReadonlyArray<{ readonly version_id: string; readonly percentage: number }>;
}

export interface WorkerDomain {
  readonly id: string;
  readonly hostname: string;
  readonly service?: string;
  readonly zone_id?: string;
}

/** The Worker's workers.dev address and its preview addresses. */
export interface ScriptSubdomain {
  readonly enabled: boolean;
  readonly previews_enabled: boolean;
}

/** Versions offered for a rollback. */
const RECENT_VERSIONS = 50;
const segment = encodeURIComponent;

function accountPath(accountId: string): string {
  return `/accounts/${segment(accountId)}`;
}

function scriptPath(accountId: string, workerName: string): string {
  return `${accountPath(accountId)}/workers/scripts/${segment(workerName)}`;
}

function newestFirst<T>(items: readonly T[], time: (item: T) => string | undefined): T[] {
  return [...items].sort((a, b) => (Date.parse(time(b) ?? "") || 0) - (Date.parse(time(a) ?? "") || 0));
}

function versionTime(version: WorkerVersion): string | undefined {
  return version.metadata?.created_on;
}

/** The Worker's versions, newest first. */
export async function listVersions(cf: CloudflareClient, accountId: string, workerName: string): Promise<WorkerVersion[]> {
  const answer = await cf.get<{ items?: WorkerVersion[] } | null>(`${scriptPath(accountId, workerName)}/versions?per_page=${RECENT_VERSIONS}`);
  const items = Array.isArray(answer?.items) ? answer.items : [];
  return [...items].sort((a, b) => (b.number ?? 0) - (a.number ?? 0) || (Date.parse(versionTime(b) ?? "") || 0) - (Date.parse(versionTime(a) ?? "") || 0));
}

/** The deployment serving the Worker now, or `null` when it was never deployed. */
export async function activeDeployment(cf: CloudflareClient, accountId: string, workerName: string): Promise<WorkerDeployment | null> {
  const answer = await cf.get<{ deployments?: WorkerDeployment[] } | null>(`${scriptPath(accountId, workerName)}/deployments`);
  const deployments = Array.isArray(answer?.deployments) ? answer.deployments : [];
  return newestFirst(deployments, (deployment) => deployment.created_on)[0] ?? null;
}

/** The version a deployment serves to most visitors (all of them, for every deployment the editor makes). */
export function servedVersionId(deployment: WorkerDeployment | null): string | null {
  if (!deployment || deployment.versions.length === 0) return null;
  const main = [...deployment.versions].sort((a, b) => b.percentage - a.percentage)[0];
  return main.version_id;
}

/**
 * Whether the Worker serves a version older than its newest (after «Επαναφορά έκδοσης…», until the next build
 * deploys again): the status's «Δημοσιευμένη παλαιότερη έκδοση», and «Δημοσίευση» with nothing to send then builds.
 */
export async function servesOlderVersion(cf: CloudflareClient, accountId: string, workerName: string): Promise<boolean> {
  const [versions, deployment] = await Promise.all([listVersions(cf, accountId, workerName), activeDeployment(cf, accountId, workerName)]);
  const served = servedVersionId(deployment);
  const newest = versions[0]?.id ?? null;
  return served !== null && newest !== null && served !== newest;
}

/** Serve `versionId` to every visitor at once (rollback: no build, DESIGN §3 «Rollback»). */
export async function deployVersion(
  cf: CloudflareClient,
  accountId: string,
  workerName: string,
  versionId: string,
  message: string,
): Promise<void> {
  await cf.send("POST", `${scriptPath(accountId, workerName)}/deployments`, {
    strategy: "percentage",
    versions: [{ version_id: versionId, percentage: 100 }],
    annotations: { "workers/message": message },
  });
}

/** The commit a version was built from (its message), or `null` when the message is not a commit id. */
export function versionSha(version: WorkerVersion): string | null {
  const message = version.annotations?.["workers/message"]?.trim().toLowerCase() ?? "";
  return isCommitSha(message) ? message : null;
}

export async function readSubdomain(cf: CloudflareClient, accountId: string, workerName: string): Promise<ScriptSubdomain> {
  const answer = await cf.get<Partial<ScriptSubdomain> | null>(`${scriptPath(accountId, workerName)}/subdomain`);
  return { enabled: answer?.enabled === true, previews_enabled: answer?.previews_enabled === true };
}

export async function writeSubdomain(cf: CloudflareClient, accountId: string, workerName: string, value: ScriptSubdomain): Promise<void> {
  await cf.send("POST", `${scriptPath(accountId, workerName)}/subdomain`, value);
}

/** The account's own workers.dev subdomain (`<sub>` of `<worker>.<sub>.workers.dev`), or `null` when it has none. */
export async function readAccountSubdomain(cf: CloudflareClient, accountId: string): Promise<string | null> {
  const answer = await cf.getOrNull<{ subdomain?: unknown } | null>(`${accountPath(accountId)}/workers/subdomain`);
  return typeof answer?.subdomain === "string" && answer.subdomain !== "" ? answer.subdomain.toLowerCase() : null;
}

/** The custom domains attached to the Worker. */
export async function listDomains(cf: CloudflareClient, accountId: string, workerName: string): Promise<WorkerDomain[]> {
  const domains = await cf.list<WorkerDomain>(`${accountPath(accountId)}/workers/domains?service=${segment(workerName)}`);
  return domains.filter((domain) => domain.service === undefined || domain.service === workerName);
}

export async function detachDomain(cf: CloudflareClient, accountId: string, domainId: string): Promise<void> {
  await cf.send("DELETE", `${accountPath(accountId)}/workers/domains/${segment(domainId)}`);
}

/** Delete the Worker itself (all its versions). Only «Αφαίρεση δοκιμαστικού ιστότοπου» calls it, for a test site. */
export async function deleteWorkerScript(cf: CloudflareClient, accountId: string, workerName: string): Promise<void> {
  await cf.send("DELETE", `${accountPath(accountId)}/workers/scripts/${segment(workerName)}`);
}

interface AccountZone {
  readonly id: string;
  readonly name: string;
}

/** The account's zones, in one listing (a site's own account holds a few). */
export async function listZones(cf: CloudflareClient, accountId: string): Promise<AccountZone[]> {
  return cf.list<AccountZone>(`/zones?account.id=${segment(accountId)}`);
}

/** The id of the zone among `zones` that holds `hostname` (the longest matching zone name), or `null`. */
export function zoneIdFor(zones: readonly AccountZone[], hostname: string): string | null {
  const labels = hostname.split(".");
  // `www.dr-a.gr` may live in the zone `www.dr-a.gr` or `dr-a.gr`; a top-level domain alone is never a zone.
  for (let start = 0; start < labels.length - 1; start++) {
    const name = labels.slice(start).join(".");
    const zone = zones.find((entry) => entry.name === name);
    if (zone) return zone.id;
  }
  return null;
}

/** Attach `hostname` to the Worker again (its zone must be in the site's account). */
export async function attachDomain(
  cf: CloudflareClient,
  accountId: string,
  workerName: string,
  hostname: string,
  zoneId: string,
): Promise<void> {
  await cf.send("PUT", `${accountPath(accountId)}/workers/domains`, {
    hostname,
    service: workerName,
    environment: "production",
    zone_id: zoneId,
  });
}

// ---------------------------------------------------------------------------------------------------------
// Worker secrets: the one place that lists and writes them («Κλειδί Brevo…»'s BREVO_API_KEY)

/**
 * The names of the Worker's secrets (never their values: Cloudflare does not return them); none when the Worker
 * does not exist (404).
 */
export async function workerSecretNames(cf: CloudflareClient, accountId: string, workerName: string): Promise<string[]> {
  const secrets = await cf.getOrNull<{ name?: string }[]>(`${scriptPath(accountId, workerName)}/secrets`);
  return (secrets ?? []).flatMap((secret) => (typeof secret.name === "string" ? [secret.name] : []));
}

/**
 * Create or replace the Worker secret `name`. The caller registers `value` as a secret (`registerSecret`) before it
 * calls this, so no log, audit line or error can quote it.
 */
export async function putWorkerSecret(cf: CloudflareClient, accountId: string, workerName: string, name: string, value: string): Promise<void> {
  await cf.send("PUT", `${scriptPath(accountId, workerName)}/secrets`, { name, text: value, type: "secret_text" });
}
