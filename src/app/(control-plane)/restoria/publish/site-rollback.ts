/**
 * «Επαναφορά έκδοσης…» (plan 35, DESIGN §3 «Rollback», WP4): the site's Worker serves an earlier version to every
 * visitor at once — a Cloudflare deployment switch, no build, no commit. The local content is untouched, so the
 * status says «Δημοσιευμένη παλαιότερη έκδοση» until the next «Δημοσίευση» deploys the newest version again.
 *
 * `listRollbackVersions` gives the dialog its choices (each with the commit it was built from, when its message
 * names one); `rollbackSite` plans and, confirmed, switches.
 */
import type { ChangeSummary } from "@/lib/history";
import { assertWritableSite } from "../lib/sites";
import { readAuditLinesWith, type AuditEntry } from "./audit";
import { auditActionKind } from "./audit-actions";
import { SiteError } from "../lib/site-error";
import { publishError } from "./errors";
import { withSiteLock } from "./lock";
import { buildForCommit, isBuildRunning, newestBuild, sameCommit, type BuildSummary } from "./builds";
import {
  auditConfirmation,
  operatorDateTime,
  nowOf,
  operationCloudflare,
  parseOperationRequest,
  requestRecord,
  requiredText,
  requireProvisioned,
  runSteps,
  type OperationDeps,
  type ProvisionedSite,
} from "./operation-base";
import { isConfirmedExecution, makePlan } from "./plan";
import { recentBuilds } from "./provision-builds";
import { BUILD_LISTING_WINDOW_MS } from "./site-status";
import { requireSecrets, type PublishSecrets } from "./secrets";
import type { OperationResponse, RollbackRequest, StepReport } from "./types";
import { activeDeployment, deployVersion, listVersions, servedVersionId, versionSha, type WorkerVersion } from "./workers-api";
import { primaryAddress } from "./live-build-info";
import { ui } from "@/lib/ui-text";

/** Cloudflare's version ids are UUIDs. */
const VERSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHORT_SHA_LENGTH = 7;

export const ROLLBACK_WARNING =
  "Το περιεχόμενο σε αυτόν τον υπολογιστή δεν αλλάζει. Ο δημοσιευμένος ιστότοπος θα δείχνει την παλαιότερη έκδοση μέχρι την επόμενη «Δημοσίευση». Η παλαιότερη έκδοση επανέρχεται όπως ήταν, μαζί με τη ρύθμιση «Εκτός μηχανών αναζήτησης» που είχε τότε.";
export const ROLLBACK_BUILD_RUNNING_SENTENCE =
  "Μια κατασκευή του ιστότοπου τρέχει αυτή τη στιγμή στο Cloudflare και, όταν τελειώσει, θα αντικαθιστούσε την έκδοση που θα επιλέγατε. Τίποτα δεν άλλαξε· επιλέξτε ξανά «Επαναφορά έκδοσης…» σε λίγα λεπτά, όταν τελειώσει.";
const UNKNOWN_VERSION =
  "Η έκδοση που επιλέξατε δεν υπάρχει πια στο Cloudflare. Ανοίξτε ξανά την «Επαναφορά έκδοσης…» και διαλέξτε από τη λίστα.";

/** One version the dialog offers. */
export interface RollbackVersion {
  readonly id: string;
  readonly number: number | null;
  readonly createdOn: string | null;
  /** The commit it was built from, when its message names one. */
  readonly sha: string | null;
  /** The version visitors see now. */
  readonly current: boolean;
  /** The GitHub account that published it from here, `null` for a version this editor has no publish line for (UXF-23). */
  readonly publishedBy: string | null;
  /** What that publish changed compared with the one before; `null` when unknown or nothing differed. */
  readonly changed: ChangeSummary | null;
}

/** Only a publish line holds a commit field: the whole log is searched for it, every other line left unparsed. */
const PUBLISH_LINE_MARKER = '"sha":';

/**
 * The site's own «published» audit lines, newest first (`site-publish.ts` writes one per push), from the whole log:
 * every call is a line, so an old version's line is soon beyond `readAudit`'s tail.
 */
function publishLines(slug: string): AuditEntry[] {
  return readAuditLinesWith(slug, PUBLISH_LINE_MARKER)
    .filter((entry) => entry.operation === "publish" && entry.ok && entry.sha !== undefined && auditActionKind(entry.action) === "published")
    .reverse();
}

export function parseRollbackRequest(body: unknown): RollbackRequest {
  const record = requestRecord(body);
  return { ...parseOperationRequest(record), versionId: requiredText(record, "versionId", VERSION_ID).toLowerCase() };
}

/** The site is set up and online (rolling back an offline site would change nothing anyone sees). */
function rollbackTarget(slug: string): ProvisionedSite {
  assertWritableSite(slug);
  const site = requireProvisioned(slug);
  if (site.deploy.offline) throw publishError("offline");
  return site;
}

/** The Worker's versions, newest first, the served one marked. */
export async function listRollbackVersions(slug: string, deps: OperationDeps): Promise<RollbackVersion[]> {
  const site = rollbackTarget(slug);
  const cf = operationCloudflare(slug, "rollback", await requireSecrets(), deps, true);
  const [versions, deployment] = await Promise.all([
    listVersions(cf, site.accountId, site.workerName),
    activeDeployment(cf, site.accountId, site.workerName),
  ]);
  const served = servedVersionId(deployment);
  const published = publishLines(slug);
  return versions.map((version) => {
    const sha = versionSha(version);
    const line = published.find((entry) => sameCommit(entry.sha ?? null, sha));
    return {
      id: version.id,
      number: version.number ?? null,
      createdOn: version.metadata?.created_on ?? null,
      sha,
      current: version.id === served,
      publishedBy: line?.by ?? null,
      changed: line?.changed ?? null,
    };
  });
}

/** «Έκδοση 12 της 03/10/26 14:05, commit abc1234.» */
function versionDetail(version: WorkerVersion): string {
  const parts = [version.number !== undefined ? ui("Έκδοση {number}", { number: version.number }) : ui("Έκδοση")];
  const date = operatorDateTime(version.metadata?.created_on);
  if (date) parts.push(ui("της {date}", { date }));
  const sha = versionSha(version);
  const commit = sha ? `, commit ${sha.slice(0, SHORT_SHA_LENGTH)}` : "";
  return `${parts.join(" ")}${commit}.`;
}

/**
 * Whether a build will still deploy: the newest one is queued or running, or the last publish from here was pushed
 * so recently (`BUILD_LISTING_WINDOW_MS`, the status's own window) that its build may not be listed yet — no
 * version and no build of that commit exists. A publish without a recorded push time never counts.
 */
export function buildWillDeploy(site: ProvisionedSite, versions: readonly WorkerVersion[], builds: readonly BuildSummary[], now: Date): boolean {
  // A direct-deploy site (RS-SCALE-10) is uploaded by its publish: no build is ever still to come.
  if (site.deploy.directDeploy) return false;
  const newest = newestBuild(builds);
  if (newest && isBuildRunning(newest)) return true;
  const sha = site.github.lastPublishedSha ?? null;
  const pushedAt = Date.parse(site.github.lastPublishedAt ?? "");
  if (!sha || Number.isNaN(pushedAt) || now.getTime() - pushedAt >= BUILD_LISTING_WINDOW_MS) return false;
  if (versions.some((version) => sameCommit(versionSha(version), sha))) return false;
  return buildForCommit(builds, sha) === null;
}

/** Plan (and, confirmed, run) the switch to `request.versionId`. */
export async function rollbackSite(slug: string, request: RollbackRequest, deps: OperationDeps): Promise<OperationResponse> {
  const site = rollbackTarget(slug);
  const secrets = await requireSecrets();
  // Planned and run under the lock: what runs is exactly the plan the operator confirmed.
  return withSiteLock(slug, "rollback", () => planAndRollback(slug, site, request, secrets, deps));
}

async function planAndRollback(
  slug: string,
  site: ProvisionedSite,
  request: RollbackRequest,
  secrets: PublishSecrets,
  deps: OperationDeps,
): Promise<OperationResponse> {
  const reader = operationCloudflare(slug, "rollback", secrets, deps, true);
  const [versions, deployment, builds] = await Promise.all([
    listVersions(reader, site.accountId, site.workerName),
    activeDeployment(reader, site.accountId, site.workerName),
    site.deploy.directDeploy ? [] : recentBuilds(reader, site.accountId, site.workerName),
  ]);
  // A build still to deploy ends with a deploy of its newer version, which would undo the rollback.
  if (buildWillDeploy(site, versions, builds, nowOf(deps))) throw publishError("busy", { reason: "build_running" }, ROLLBACK_BUILD_RUNNING_SENTENCE);
  const version = versions.find((entry) => entry.id === request.versionId);
  if (!version) throw new SiteError("invalid_request", 400, UNKNOWN_VERSION, { field: "versionId" });
  const alreadyServed = servedVersionId(deployment) === version.id;
  const step: StepReport = {
    id: "R1",
    title: ui("Επαναφορά έκδοσης"),
    state: alreadyServed ? "exists" : "will_create",
    detail: versionDetail(version),
  };
  const plan = makePlan("rollback", slug, [step], alreadyServed ? [] : [ROLLBACK_WARNING]);
  if (!isConfirmedExecution(request, plan)) return { kind: "plan", plan };
  auditConfirmation(slug, "rollback", plan.planHash);
  const writer = operationCloudflare(slug, "rollback", secrets, deps, false);
  const sha = versionSha(version);
  const message = `restoria rollback to ${sha ? sha.slice(0, SHORT_SHA_LENGTH) : `version ${version.number ?? version.id}`}`;
  const run = alreadyServed ? undefined : () => deployVersion(writer, site.accountId, site.workerName, version.id, message);
  const outcome = await runSteps([{ report: plan.steps[0], run }], false);
  return { kind: "done", operation: "rollback", slug, steps: outcome.steps, warnings: plan.warnings, url: primaryAddress(site.deploy) };
}
