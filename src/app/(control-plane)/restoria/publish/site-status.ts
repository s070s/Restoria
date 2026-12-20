/**
 * «Κατάσταση δημοσίευσης…» (plan 35, DESIGN §3 «Status», as amended by §7, WP4): one answer merged on the server
 * from what the providers hold — the Worker's Workers Builds builds, its versions and active deployment, its
 * workers.dev address — plus the live site's own `/build-info.json` (asked at its connected domain first, then at
 * workers.dev: `liveAddresses`, so the answer survives workers.dev being turned off) and the local `revision`
 * against the one last published. Read-only: the Cloudflare client refuses any writing call, and nothing is
 * written but the audit log.
 *
 * The editor polls it every `STATUS_POLL_MS` (`lib/publish-copy.ts`) only while `building` is `true`. A push whose
 * build Cloudflare never listed (`BUILD_START_WINDOW_MS`) is «failed» with `build.state` `not_started`; that and a
 * failed build offer «Νέα κατασκευή» (`site-publish.ts` `rebuildSite`). With
 * `report: true`, once the live site runs the published commit, the post-deploy SEO report (injected) is added.
 * Builds are read and classified by `builds.ts`, the one source of every Workers Builds shape. An attached site
 * (`site-attach.ts`) is judged by its live `/build-info.json` against the pushed commit alone (`attachedStatus`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SiteError } from "../lib/site-error";
import type { CloudflareClient } from "./http";
import { readSite, readSiteDeploy, readSiteId, updateSiteDeploy } from "../lib/sites";
import { hasCloudflareAccess, isProvisioned, type SiteDeploy } from "../lib/deploy-settings";
import { nowOf, operationCloudflare, optionalBoolean, requestRecord, type OperationDeps } from "./operation-base";
import { siteRepoDir } from "./publish-checkout";
import { readSecrets, requireSecrets } from "./secrets";
import { DIRECT_DEPLOY_TIMEOUT_MS } from "./direct-deploy";
import { SITE_BUILD_TIMEOUT_MS } from "./site-build";
import { findAttachedWorker, workerNameOf } from "./site-attach";
import type { PublishBadge, PublishBuild, PublishStatus } from "./types";
import { buildForCommit, isBuildRunning, isBuildTokenRefusal, newestBuild, RECENT_BUILDS, sameCommit, type BuildSummary } from "./builds";
import { auditedLiveCommitFrom, liveAddresses, primaryAddress } from "./live-build-info";
import { readBuildFailureReason, recentBuilds } from "./provision-builds";
import { activeDeployment, listDomains, listVersions, readSubdomain, servedVersionId, servesOlderVersion, versionSha } from "./workers-api";
import { ui } from "@/lib/ui-text";

export const BUILD_FAILED_SENTENCE =
  "Η τελευταία κατασκευή του ιστότοπου στο Cloudflare απέτυχε, οπότε ο δημοσιευμένος ιστότοπος δείχνει ακόμη την προηγούμενη έκδοση. Ο λόγος φαίνεται στα αρχεία κατασκευής του Worker στο Cloudflare· διορθώστε τον και πατήστε «Νέα κατασκευή».";
export const BUILD_STOPPED_SENTENCE =
  "Η τελευταία κατασκευή του ιστότοπου στο Cloudflare διακόπηκε πριν τελειώσει, οπότε ο δημοσιευμένος ιστότοπος δείχνει ακόμη την προηγούμενη έκδοση. Πατήστε «Νέα κατασκευή» για να ξεκινήσει πάλι, με την ίδια δημοσίευση.";

/** A site marked «Κρυφός από το κοινό» whose address or a domain still answers (`reachableWhileOffline`). */
export const STILL_REACHABLE_SENTENCE =
  "Ο ιστότοπος σημειώνεται «Κρυφός από το κοινό», αλλά είναι ακόμη προσβάσιμος: η διεύθυνση workers.dev ή ένας τομέας του απαντά ξανά, πιθανόν από μια κατασκευή που τελείωσε αργότερα. Επιλέξτε ξανά «Απόκρυψη από το κοινό…» από το μενού ⋯ του ιστότοπου για να κλείσει.";

/** The SEO report on the live site (`post-deploy-report.ts`, the checklist of `seo-checklist.mjs --base-url=<url>`):
 *  Greek sentences, one saying it passed when nothing was found. */
export type PostDeployReport = (slug: string, url: string) => Promise<readonly string[]>;

export interface StatusDeps extends OperationDeps {
  readonly postDeployReport?: PostDeployReport;
}

interface StatusRequest {
  /** Add the post-deploy SEO report once the published commit is live. */
  readonly report?: boolean;
}

/** The status, plus the post-deploy report when it was asked for and could run. */
export interface StatusAnswer extends PublishStatus {
  readonly report?: readonly string[];
}

export function parseStatusRequest(body: unknown): StatusRequest {
  return { report: optionalBoolean(requestRecord(body), "report") };
}

/** The sentence for a build that ended without updating the live site (`builds.ts` classifies the outcome). */
function buildFailure(build: BuildSummary | null): string | null {
  if (build?.state === "failed") return BUILD_FAILED_SENTENCE;
  if (build?.state === "cancelled") return BUILD_STOPPED_SENTENCE;
  return null;
}

/** The failure sentence of a status: none while building, «not started», else the newest build's outcome. */
function progressFailure(progress: PublishedBuildProgress, builds: readonly BuildSummary[], direct: boolean): string | null {
  if (progress === "building") return null;
  if (progress === "not_started") return direct ? DIRECT_UPLOAD_FAILED_SENTENCE : BUILD_NOT_STARTED_SENTENCE;
  return buildFailure(newestBuild(builds));
}

interface ProviderState {
  readonly liveSha: string | null;
  /** The address the live site answered at (`liveAddresses`), or `null` when none did. */
  readonly liveAddress: string | null;
  /** The live answer carried `X-Robots-Tag: noindex`; `null` when no address answered. */
  readonly liveHidden: boolean | null;
  readonly builds: BuildSummary[];
  /** The newest build failed because Cloudflare refused the site's build key (its log says so). */
  readonly buildKeyRefused: boolean;
  readonly olderVersionServed: boolean;
  readonly reachable: boolean;
  /** A direct-deploy site has no builds: the commits of the Worker's versions and of the one served, instead (RS-SCALE-10). */
  readonly versions: { readonly servedSha: string | null; readonly shas: readonly string[] } | null;
}

/**
 * Whether the newest build failed because the site's build key was deleted or rolled (RS-SCALE-08): only a failed
 * build's log is read (one GET), and only the verdict is kept, never the log's text.
 */
async function newestBuildKeyRefused(cf: CloudflareClient, accountId: string, builds: readonly BuildSummary[]): Promise<boolean> {
  const newest = newestBuild(builds);
  if (newest?.state !== "failed") return false;
  const reason = await readBuildFailureReason(cf, accountId, newest.uuid);
  return reason !== null && isBuildTokenRefusal(reason);
}

/** Everything the providers and the live site say, read in parallel. */
async function readProviderState(
  slug: string,
  deploy: SiteDeploy,
  worker: { accountId: string; workerName: string },
  deps: OperationDeps,
): Promise<ProviderState> {
  const { accountId, workerName } = worker;
  const cf = operationCloudflare(slug, "status", await requireSecrets(), deps, true);
  if (deploy.directDeploy) return readDirectProviderState(slug, deploy, { accountId, workerName }, cf, deps);
  const [live, builds, olderVersionServed, subdomain] = await Promise.all([
    auditedLiveCommitFrom(slug, "status", deps.fetch, liveAddresses(deploy)),
    recentBuilds(cf, accountId, workerName),
    servesOlderVersion(cf, accountId, workerName),
    readSubdomain(cf, accountId, workerName),
  ]);
  return {
    liveSha: live.sha,
    liveAddress: live.address,
    liveHidden: live.hidden,
    builds,
    buildKeyRefused: await newestBuildKeyRefused(cf, accountId, builds),
    olderVersionServed,
    // Without workers.dev and without a custom domain nobody can reach the site, whatever site.json says.
    reachable: subdomain.enabled || Boolean(deploy.domain),
    versions: null,
  };
}

/** `readProviderState` of a direct-deploy site (RS-SCALE-10): the Worker's versions and active deployment; Workers Builds is never asked. */
async function readDirectProviderState(
  slug: string,
  deploy: SiteDeploy,
  worker: { accountId: string; workerName: string },
  cf: CloudflareClient,
  deps: OperationDeps,
): Promise<ProviderState> {
  const { accountId, workerName } = worker;
  const [live, versions, deployment, subdomain] = await Promise.all([
    auditedLiveCommitFrom(slug, "status", deps.fetch, liveAddresses(deploy)),
    listVersions(cf, accountId, workerName),
    activeDeployment(cf, accountId, workerName),
    readSubdomain(cf, accountId, workerName),
  ]);
  const servedId = servedVersionId(deployment);
  const served = versions.find((version) => version.id === servedId) ?? null;
  const newest = versions[0]?.id ?? null;
  return {
    liveSha: live.sha,
    liveAddress: live.address,
    liveHidden: live.hidden,
    builds: [],
    buildKeyRefused: false,
    olderVersionServed: servedId !== null && newest !== null && servedId !== newest,
    reachable: subdomain.enabled || Boolean(deploy.domain),
    versions: { servedSha: served ? versionSha(served) : null, shas: versions.flatMap((version) => versionSha(version) ?? []) },
  };
}

/** How long after a push its build may still be missing from the build list (queued, not listed yet). */
export const BUILD_LISTING_WINDOW_MS = 10 * 60 * 1000;

/**
 * How long after a push (or a «Νέα κατασκευή») Workers Builds normally lists its build: later, a build that is still missing
 * never started — Cloudflare missed GitHub's notice (plan 62 item 20, the practice handoff saw it once).
 */
export const BUILD_START_WINDOW_MS = 3 * 60 * 1000;

/** «Το Cloudflare δεν ξεκίνησε κατασκευή»: the push is in, but no build of it was ever listed. */
export const BUILD_NOT_STARTED_SENTENCE =
  "Το Cloudflare δεν ξεκίνησε κατασκευή για την τελευταία δημοσίευση, οπότε ο δημοσιευμένος ιστότοπος δείχνει ακόμη την προηγούμενη έκδοση. Πατήστε «Νέα κατασκευή» για να ξεκινήσει τώρα, με την ίδια δημοσίευση.";

/** «Δεν κατασκευάστηκε ή δεν ανέβηκε»: a direct-deploy site's local build or upload of the last publish failed. */
export const DIRECT_UPLOAD_FAILED_SENTENCE =
  "Η τελευταία δημοσίευση δεν κατασκευάστηκε ή δεν ανέβηκε στο Cloudflare από αυτόν τον υπολογιστή, οπότε ο δημοσιευμένος ιστότοπος δείχνει ακόμη την προηγούμενη έκδοση. Πατήστε «Νέα κατασκευή» για να κατασκευαστεί και να ανέβει ξανά, με την ίδια δημοσίευση.";

/** The last publish from this editor: its commit and, when known, when it was pushed. */
interface PublishedPush {
  readonly sha: string | null;
  readonly at: string | null;
  /** The commit whose local build or upload failed last (`directUploadFailedSha`), or `null`. */
  readonly uploadFailedSha: string | null;
}

/**
 * Where the published commit's build stands: `building` (still to come or running), `not_started` (missing past
 * `BUILD_START_WINDOW_MS`), or `settled` (built, live, or nothing to wait for).
 */
type PublishedBuildProgress = "building" | "not_started" | "settled";

/**
 * The published commit's build is not listed (and the live site runs another commit). With a push time: still to
 * come while the push is recent (`BUILD_START_WINDOW_MS`); after that, a build listed since the push means other
 * publishes (the owner's own) came later and the list moved on, and none at all means it never started. Without a
 * push time (a record from before it was kept), still to come only while the list is not full: a full page without
 * its build means its build is older than all of them, not still to come.
 */
function missingBuildProgress(state: ProviderState, published: PublishedPush, now: Date): PublishedBuildProgress {
  const pushedAt = Date.parse(published.at ?? "");
  if (Number.isNaN(pushedAt)) return state.builds.length < RECENT_BUILDS ? "building" : "settled";
  if (now.getTime() - pushedAt < BUILD_START_WINDOW_MS) return "building";
  const builtSince = state.builds.some((build) => Date.parse(build.createdOn ?? "") >= pushedAt);
  return builtSince ? "settled" : "not_started";
}

/**
 * Whether a build of the published commit is still to come or running: the newest build has not stopped, or the
 * push is so recent that Workers Builds has not listed its build yet while the live site still runs another commit;
 * or whether that build never started at all.
 */
function publishedBuildProgress(state: ProviderState, published: PublishedPush, now: Date): PublishedBuildProgress {
  if (state.versions) return directProgress(state.versions, published, now);
  const newest = newestBuild(state.builds);
  if (newest && isBuildRunning(newest)) return "building";
  if (!published.sha || state.liveSha === published.sha) return "settled";
  if (buildForCommit(state.builds, published.sha) !== null) return "settled";
  return missingBuildProgress(state, published, now);
}

/**
 * A direct-deploy site is uploaded by the publish itself: its commit is live when the active deployment serves the
 * version made from it, still to come while no version holds it (the upload did not finish), and settled when a
 * version holds it that is not the served one (after «Επαναφορά έκδοσης…»). A commit no version holds once the local
 * build and the upload could both have timed out never got its upload (wrangler failed): `not_started`.
 */
function directProgress(versions: { readonly servedSha: string | null; readonly shas: readonly string[] }, published: PublishedPush, now: Date): PublishedBuildProgress {
  const publishedSha = published.sha;
  if (!publishedSha) return "settled";
  if (sameCommit(versions.servedSha, publishedSha)) return "settled";
  if (versions.shas.some((sha) => sameCommit(sha, publishedSha))) return "settled";
  // The upload of this very commit failed here (recorded by `uploadAndRecord`): no need to wait out the window.
  if (published.uploadFailedSha && sameCommit(published.uploadFailedSha, publishedSha)) return "not_started";
  const pushedAt = Date.parse(published.at ?? "");
  const uploadWindowMs = SITE_BUILD_TIMEOUT_MS + DIRECT_DEPLOY_TIMEOUT_MS;
  return !Number.isNaN(pushedAt) && now.getTime() - pushedAt > uploadWindowMs ? "not_started" : "building";
}

/** The build the status names: the running one, else the published commit's, else the newest; or «not started». */
function statusBuild(builds: readonly BuildSummary[], publishedSha: string, progress: PublishedBuildProgress): PublishBuild | null {
  if (progress === "not_started") return { id: null, state: "not_started", startedAt: null };
  const newest = newestBuild(builds);
  const running = newest && isBuildRunning(newest) ? newest : null;
  const build = running ?? buildForCommit(builds, publishedSha) ?? newest;
  return build ? { id: build.uuid, state: build.state, startedAt: build.createdOn } : null;
}

/** A status, and the address the live site answered at (`null` when none did): the post-deploy report reads its pages there. */
interface LiveStatus {
  readonly status: PublishStatus;
  readonly liveAddress: string | null;
}

/** The status' address: the site's connected domain, else its workers.dev address (`primaryAddress`). */
function addressOf(deploy: SiteDeploy | null): string | null {
  return deploy ? primaryAddress(deploy) : null;
}

function localStatus(slug: string, badge: PublishBadge, deploy: SiteDeploy | null, revision: number, checkedAt: string): PublishStatus {
  return {
    slug,
    badge,
    url: addressOf(deploy),
    liveSha: null,
    publishedSha: deploy?.github?.lastPublishedSha ?? null,
    revision,
    publishedRevision: deploy?.github?.publishedRevision ?? null,
    building: false,
    failure: null,
    build: null,
    checkedAt,
    test: deploy?.test === true,
  };
}

/** An attached site whose live version is not the one pushed, once the push is no longer recent. */
export function attachedNotLiveSentence(liveSha: string, publishedSha: string): string {
  return (
    ui("Ο δημοσιευμένος ιστότοπος δείχνει την έκδοση {slice}, όχι την τελευταία δημοσίευση από εδώ ({publishedSlice}). Αν στο αποθετήριο στάλθηκε στο μεταξύ άλλη αλλαγή, αυτό είναι αναμενόμενο και διορθώνεται με την επόμενη «Δημοσίευση»· αλλιώς η κατασκευή στο Cloudflare απέτυχε — ο λόγος φαίνεται στις κατασκευές (Builds) του Worker στον πίνακα του Cloudflare.", { slice: liveSha.slice(0, 7), publishedSlice: publishedSha.slice(0, 7) })
  );
}

/** An attached site whose `/build-info.json` did not name a version. */
export const ATTACHED_NO_ANSWER_SENTENCE =
  "Ο δημοσιευμένος ιστότοπος δεν απάντησε με την έκδοσή του (/build-info.json), οπότε δεν είναι γνωστό αν δείχνει την τελευταία δημοσίευση. Ελέγξτε ότι ανοίγει και δοκιμάστε ξανά σε λίγο.";

/**
 * An attached site's status, from its live `/build-info.json` alone (no Cloudflare API): the pushed commit live ⇒
 * online; another one while the push is recent (`BUILD_LISTING_WINDOW_MS`) ⇒ building; later ⇒ failed, with a
 * sentence that names both commits. Without access to its Cloudflare account it first looks again (GET only) whether
 * the settings' key reaches it now, so the operations it unlocks come on.
 */
async function attachedStatus(slug: string, deploy: SiteDeploy, revision: number, deps: StatusDeps): Promise<LiveStatus> {
  const checkedAt = nowOf(deps).toISOString();
  const published = deploy.github?.lastPublishedSha ?? null;
  // Its own build may have deployed since it went offline: judged by Cloudflare like every other site.
  if (deploy.offline) return { status: await offlineStatus(slug, deploy, revision, checkedAt, deps), liveAddress: null };
  if (!hasCloudflareAccess(deploy)) await refreshAttachedWorker(slug, deploy, deps);
  const live = await auditedLiveCommitFrom(slug, "status", deps.fetch, liveAddresses(deploy));
  const liveSha = live.sha;
  const pushedAt = Date.parse(deploy.github?.lastPublishedAt ?? "");
  const recent = !Number.isNaN(pushedAt) && nowOf(deps).getTime() - pushedAt < BUILD_LISTING_WINDOW_MS;
  const building = liveSha !== published && recent;
  let failure: string | null = null;
  if (!building && liveSha === null) failure = ATTACHED_NO_ANSWER_SENTENCE;
  else if (!building && published && liveSha !== published) failure = attachedNotLiveSentence(liveSha as string, published);
  const changed = revision !== (deploy.github?.publishedRevision ?? null);
  const badge = chooseBadge({ reachable: true, building, failure, older: false, changed });
  return { status: { ...localStatus(slug, badge, deploy, revision, checkedAt), liveSha, building, failure }, liveAddress: live.address };
}

/** The Worker's name in the working copy's `wrangler.jsonc`; `null` when there is no copy or it cannot be read (it may go meanwhile). */
function workerNameInWorkingCopy(slug: string): string | null {
  try {
    return workerNameOf(readFileSync(join(siteRepoDir(slug), "wrangler.jsonc"), "utf8"));
  } catch {
    return null;
  }
}

/** Records the site's Worker and build trigger once the settings' key reaches them (`findAttachedWorker`). */
async function refreshAttachedWorker(slug: string, deploy: SiteDeploy, deps: OperationDeps): Promise<void> {
  const secrets = await readSecrets();
  // The Worker's name as noted when the site was attached (its working copy is released when idle), else as the
  // working copy's `wrangler.jsonc` says (an older site), else the repository's name.
  const named = deploy.github?.wranglerWorkerName ?? workerNameInWorkingCopy(slug);
  const workerName = named ?? deploy.github?.repo.split("/")[1] ?? null;
  if (!secrets || !workerName || !deploy.url) return;
  // Read before the network call: a site trashed and made again under this name meanwhile is not this one.
  const siteId = readSiteId(slug);
  const worker = await findAttachedWorker(slug, secrets, { workerName, url: deploy.url }, deps.fetch);
  if (!worker) return;
  try {
    updateSiteDeploy(slug, { cloudflare: worker }, siteId);
  } catch (err) {
    if (!(err instanceof SiteError && err.code === "stale")) throw err;
  }
}

/** The site's publish status (see the module comment). A site never published needs no network call. */
export async function readPublishStatus(slug: string, request: StatusRequest, deps: StatusDeps): Promise<StatusAnswer> {
  const { meta, content } = readSite(slug);
  const deploy = meta.link ? null : readSiteDeploy(slug);
  if (deploy?.mode === "attached" && isProvisioned(deploy)) {
    return withReport(slug, await attachedStatus(slug, deploy, meta.revision, deps), request, deps);
  }
  const checkedAt = nowOf(deps).toISOString();
  const publishedSha = deploy?.github?.lastPublishedSha ?? null;
  const accountId = deploy?.cloudflare?.accountId ?? null;
  const workerName = deploy?.cloudflare?.workerName ?? null;
  if (!deploy || !deploy.github || !accountId || !workerName || !publishedSha) {
    return localStatus(slug, "local_only", deploy, meta.revision, checkedAt);
  }
  if (deploy.offline) return offlineStatus(slug, deploy, meta.revision, checkedAt, deps);

  const state = await readProviderState(slug, deploy, { accountId, workerName }, deps);
  const progress = publishedBuildProgress(state, { sha: publishedSha, at: deploy.github.lastPublishedAt ?? null, uploadFailedSha: deploy.github.directUploadFailedSha ?? null }, nowOf(deps));
  const building = progress === "building";
  const failure = progressFailure(progress, state.builds, state.versions !== null);
  const publishedRevision = deploy.github.publishedRevision ?? null;
  const badge = chooseBadge({ reachable: state.reachable, building, failure, older: state.olderVersionServed, changed: meta.revision !== publishedRevision });
  // Only a header that is present proves anything (a missing one is also what an old build sends), so the reverse case,
  // an older version that is open while the local setting is hidden, is covered by the rollback warning alone.
  const olderVersionHidden = badge === "older_version_online" && state.liveHidden === true && content.identity.noindex !== true;
  const status: PublishStatus = {
    ...localStatus(slug, badge, deploy, meta.revision, checkedAt),
    liveSha: state.liveSha,
    building,
    failure,
    build: statusBuild(state.builds, publishedSha, progress),
    buildKeyRefused: state.buildKeyRefused,
    ...(olderVersionHidden ? { olderVersionHidden } : {}),
  };
  return withReport(slug, { status, liveAddress: state.liveAddress }, request, deps);
}

/** Shown instead of the post-deploy report while the local document differs from the published one (`withReport`). */
export const REPORT_AFTER_NEXT_PUBLISH_SENTENCE =
  "Ο έλεγχος των σελίδων μετά τη δημοσίευση θα γίνει μετά την επόμενη «Δημοσίευση», γιατί υπάρχουν αλλαγές που δεν έχουν δημοσιευτεί ακόμη.";

/**
 * `status`, plus the post-deploy SEO report when it was asked for and the published commit is live: its pages are read
 * at the address that answered (the domain, or workers.dev while the domain's certificate is on its way).
 */
async function withReport(slug: string, read: LiveStatus, request: StatusRequest, deps: StatusDeps): Promise<StatusAnswer> {
  const { status, liveAddress } = read;
  const publishedIsLive = status.liveSha !== null && status.liveSha === status.publishedSha;
  if (!request.report || !deps.postDeployReport || !publishedIsLive || !liveAddress) return status;
  // The report reads the LOCAL document's pages and noindex, so it describes the live site only when the live site was
  // published from that document; with unpublished changes it would report on pages that are not live.
  if (status.badge === "unpublished_changes") return { ...status, report: [REPORT_AFTER_NEXT_PUBLISH_SENTENCE] };
  if (status.badge !== "online") return status;
  return { ...status, report: await deps.postDeployReport(slug, liveAddress) };
}

/**
 * A site marked offline: «Κρυφός από το κοινό» while nothing answers, else failed with `STILL_REACHABLE_SENTENCE`. A site
 * whose Worker this editor does not know (an attached one without access) cannot be checked and stays as marked.
 */
async function offlineStatus(slug: string, deploy: SiteDeploy, revision: number, checkedAt: string, deps: OperationDeps): Promise<PublishStatus> {
  const accountId = deploy.cloudflare?.accountId ?? null;
  const workerName = deploy.cloudflare?.workerName ?? null;
  if (!accountId || !workerName) return localStatus(slug, "offline", deploy, revision, checkedAt);
  const stillReachable = await reachableWhileOffline(slug, { accountId, workerName }, deps);
  if (!stillReachable) return localStatus(slug, "offline", deploy, revision, checkedAt);
  return { ...localStatus(slug, "failed", deploy, revision, checkedAt), failure: STILL_REACHABLE_SENTENCE };
}

/**
 * Whether a site marked offline still answers: its workers.dev address is on, or a custom domain is attached —
 * e.g. a build that was already running when it went offline deployed afterwards (wrangler turns workers.dev on).
 */
async function reachableWhileOffline(slug: string, worker: { accountId: string; workerName: string }, deps: OperationDeps): Promise<boolean> {
  const cf = operationCloudflare(slug, "status", await requireSecrets(), deps, true);
  const [subdomain, domains] = await Promise.all([
    readSubdomain(cf, worker.accountId, worker.workerName),
    listDomains(cf, worker.accountId, worker.workerName),
  ]);
  return subdomain.enabled || domains.length > 0;
}

/** The badge, most urgent first: unreachable, building, failed, an older version, unpublished local changes. */
function chooseBadge(facts: { reachable: boolean; building: boolean; failure: string | null; older: boolean; changed: boolean }): PublishBadge {
  if (!facts.reachable) return "offline";
  if (facts.building) return "building";
  if (facts.failure) return "failed";
  if (facts.older) return "older_version_online";
  if (facts.changed) return "unpublished_changes";
  return "online";
}
