/**
 * «Επαναφορά από GitHub…» (plan 35, DESIGN §7 «GitHub backup», WP9): every site whose repository in the settings'
 * organisation — or in the operator's own GitHub account, where an attached site may live — has a `restoria-draft`
 * branch comes back to this computer — what a new PC needs.
 *
 * The usual dry-run/confirm flow (`plan.ts`): without `confirm` the answer is the plan, built from GET calls only
 * (a `readOnly` GitHub client, one listing of the organisation's repositories; the operator's own repositories are
 * listed too, each asked for the folder name its backed-up `site.json` names): one step per repository named like
 * a site that is not on this computer yet («θα δημιουργηθεί»); the sites already here are one warning line with their
 * count — they are left exactly as they are, never overwritten. Confirmed, each new site's backup branch is checked with git (a repository
 * without one is «παραλείφθηκε»), fetched into a hidden folder of the sites root, checked, and only then moved
 * into place; a site that fails is reported and the others go on. The backup history (`data/repos/<slug>.backup.git`) keeps the fetched
 * branch, so the next backup continues it. Nothing on GitHub is changed.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { readSite, renameWithRetry, siteDir, sitesRoot, updateSiteDeploy, validateSiteSlug } from "../lib/sites";
import { auditCalls, auditedRunner, WORKSPACE_LOG } from "./audit";
import {
  BACKUP_BRANCH,
  BACKUP_SENTENCES,
  backupGitDir,
  checkOutFetchedBackup,
  ensureBackupHistory,
  fetchBackupBranchIfAny,
  fetchedBackupTip,
  resolveBackupDeps,
  type BackupDeps,
} from "./backup";
import { assertGithubLogin } from "./github-login";
import { githubClient, type GithubClient } from "./http";
import { withSiteLock } from "./lock";
import { auditConfirmation, parseOperationRequest, requestRecord } from "./operation-base";
import { isConfirmedExecution, makePlan } from "./plan";
import { redact } from "./redact";
import { requireSecrets, readGithubToken, type PublishSecrets } from "./secrets";
import { backedUpSiteJson } from "./site-repo";
import type { OperationRequest, OperationResponse, PublishOperation, StepReport } from "./types";
import { ui } from "@/lib/ui-text";

/**
 * The restore is not one of the per-site routes of `PUBLISH_OPERATIONS`; the plan helpers only show and hash the
 * operation's name, so it travels under its own name.
 */
const RESTORE_OPERATION = "restore" as unknown as PublishOperation;
/** The plan's `slug`: the restore is about every site, and the dashboard's dialog names it «github». */
export const RESTORE_PLAN_SLUG = "github";

export const RESTORE_SENTENCES = {
  /** One line above the steps for the sites that are here already (UXF3-P): they are not steps, so a long list of them cannot bury the ones that come back. */
  existsOne:
    "1 ιστότοπος υπάρχει ήδη σε αυτόν τον υπολογιστή και μένει όπως είναι. Για παλαιότερη μορφή του, ανοίξτε τον και διαλέξτε «Ιστορικό εκδόσεων…».",
  existsMany:
    "{count} ιστότοποι υπάρχουν ήδη σε αυτόν τον υπολογιστή και μένουν όπως είναι. Για παλαιότερη μορφή ενός, ανοίξτε τον και διαλέξτε «Ιστορικό εκδόσεων…».",
  none: "Δεν βρέθηκε αντίγραφο ασφαλείας στο GitHub για κανέναν ιστότοπο του οργανισμού ή του λογαριασμού σας.",
  invalidBackup:
    "Το αντίγραφο ασφαλείας αυτού του ιστότοπου στο GitHub δεν ανοίγει ως ιστότοπος, οπότε δεν ήρθε σε αυτόν τον υπολογιστή. Τα υπόλοιπα συνεχίζουν κανονικά.",
  takenMeanwhile: "Ένας ιστότοπος με αυτό το όνομα φακέλου δημιουργήθηκε στο μεταξύ σε αυτόν τον υπολογιστή· μένει όπως είναι.",
  noBackup: "Αυτό το αποθετήριο δεν έχει αντίγραφο ασφαλείας, οπότε δεν υπάρχει κάτι να ληφθεί.",
} as const;

function willFetch(repo: string): string {
  return ui("Θα ληφθεί από το αντίγραφο ασφαλείας στο {repo}.", { repo });
}

/** A site that is not on this computer has only its folder name until it is fetched. */
function stepTitle(slug: string): string {
  return ui("Ιστότοπος «{slug}»", { slug });
}

/** A repository that holds a site backup. */
interface BackedUpSite {
  readonly slug: string;
  /** `<org>/<slug>`. */
  readonly repo: string;
}

function isSiteSlug(name: string): boolean {
  try {
    validateSiteSlug(name);
    return true;
  } catch {
    return false;
  }
}

/**
 * Every repository of `org` named like a site folder: one listing (100 a page), never one call per repository —
 * with thousands of sites that would spend GitHub's hourly allowance twice per restore (dry run and confirm).
 * Whether a repository really holds a backup is asked only when it is restored (`remoteBackupTip`). GET only.
 */
async function orgBackedUpSites(gh: GithubClient, org: string): Promise<BackedUpSite[]> {
  const repos = await gh.list<{ name?: string; full_name?: string }>(`/orgs/${encodeURIComponent(org)}/repos?type=all`);
  const sites: BackedUpSite[] = [];
  for (const repo of repos) {
    const slug = repo.name ?? "";
    if (isSiteSlug(slug)) sites.push({ slug, repo: repo.full_name ?? `${org}/${slug}` });
  }
  return sites;
}

/**
 * The operator's own repositories (`login`) that hold a backup: an attached site may live there, under any name.
 * Each is asked for its backed-up `site.json` (one GET each: a personal account holds a few), and the folder name is
 * the one that file names — the repository's name may differ from it. GET only.
 */
async function personalBackedUpSites(gh: GithubClient, login: string): Promise<BackedUpSite[]> {
  const repos = await gh.list<{ full_name?: string; owner?: { login?: string } }>("/user/repos?affiliation=owner");
  const sites: BackedUpSite[] = [];
  for (const repo of repos) {
    if (!repo.full_name || repo.owner?.login?.toLowerCase() !== login.toLowerCase()) continue;
    const meta = await backedUpSiteJson(gh, repo.full_name);
    const slug = typeof meta?.slug === "string" ? meta.slug : "";
    if (isSiteSlug(slug)) sites.push({ slug, repo: repo.full_name });
  }
  return sites;
}

/** Every backed-up site of the organisation and of the operator's own account, one per folder name (the
 *  organisation's first), sorted by folder name. GET only. */
async function findBackedUpSites(gh: GithubClient, secrets: Pick<PublishSecrets, "githubOrg" | "expectedGithubLogin">): Promise<BackedUpSite[]> {
  const all = [...(await orgBackedUpSites(gh, secrets.githubOrg)), ...(await personalBackedUpSites(gh, secrets.expectedGithubLogin))];
  const bySlug = new Map<string, BackedUpSite>();
  for (const site of all) if (!bySlug.has(site.slug)) bySlug.set(site.slug, site);
  return [...bySlug.values()].sort((a, b) => a.slug.localeCompare(b.slug));
}

/** One step per backed-up site that is not on this computer yet; the ones that are here are only counted (`existingSitesLine`). */
function planSteps(sites: readonly BackedUpSite[]): StepReport[] {
  return sites
    .filter((site) => !existsSync(siteDir(site.slug)))
    .map((site) => ({ id: site.slug, title: stepTitle(site.slug), state: "will_create" as const, detail: willFetch(site.repo) }));
}

/** The plan's one warning for the sites that are here already, or none. */
function existingSitesLine(sites: readonly BackedUpSite[]): string[] {
  const count = sites.filter((site) => existsSync(siteDir(site.slug))).length;
  if (count === 0) return [];
  if (count === 1) return [ui(RESTORE_SENTENCES.existsOne)];
  return [ui(RESTORE_SENTENCES.existsMany, { count })];
}

/** The restored folder's `site.json` names a local (not linked) site; else it is not used. */
function looksLikeSite(folder: string): boolean {
  try {
    const meta: unknown = JSON.parse(readFileSync(join(folder, "site.json"), "utf8"));
    return isRecord(meta) && typeof meta.siteId === "string" && (meta.link === undefined || meta.link === null);
  } catch {
    return false;
  }
}

/** Fetch one site's backup and move it into place; throws a `SiteError` with a Greek sentence when it cannot. */
async function restoreOneSite(site: BackedUpSite, deps: ReturnType<typeof resolveBackupDeps>): Promise<"done" | "exists" | "none"> {
  const { slug } = site;
  return withSiteLock(slug, "backup", async () => {
    const target = siteDir(slug);
    if (existsSync(target)) return "exists";
    const network = auditedRunner(slug, "backup", deps.run);
    const gitDir = backupGitDir(slug);
    await ensureBackupHistory(deps.run, gitDir);
    const url = deps.remoteUrl(site.repo);
    // One git call (no GitHub API call); a repository named like a site that never received a backup has no branch.
    if (!(await fetchBackupBranchIfAny(network, gitDir, url))) return "none";

    // A hidden folder (listSites skips names starting with "."), moved into place only once it checks out.
    mkdirSync(sitesRoot(), { recursive: true });
    const staging = join(sitesRoot(), `.restore-${slug}-${randomBytes(4).toString("hex")}`);
    mkdirSync(staging);
    try {
      await checkOutFetchedBackup(deps.run, gitDir, staging);
      if (!looksLikeSite(staging)) throw new SiteError("invalid_content", 400, RESTORE_SENTENCES.invalidBackup);
      renameWithRetry(staging, target);
    } catch (err) {
      rmSync(staging, { recursive: true, force: true });
      throw err;
    }
    try {
      readSite(slug);
    } catch {
      // It does not open: taken out again (GitHub still has it), so no broken site appears. A scanner holding a
      // file of it for a moment must not leave it in place.
      renameWithRetry(target, staging);
      rmSync(staging, { recursive: true, force: true });
      throw new SiteError("invalid_content", 400, RESTORE_SENTENCES.invalidBackup);
    }
    // The card then shows when this backup was made; the backed-up site.json leaves these out (`siteJsonForBackup`).
    const tip = await fetchedBackupTip(deps.run, gitDir);
    updateSiteDeploy(slug, { github: { repo: site.repo, backupBranch: BACKUP_BRANCH, lastBackupSha: tip.sha, lastBackupAt: tip.at } });
    return "done";
  });
}

/** A failure's Greek sentence for its step. */
function failureDetail(err: unknown): string {
  return err instanceof SiteError ? err.message : BACKUP_SENTENCES.failed;
}

/** The confirmation fields of the request body, checked as every operation checks them (`parseOperationRequest`). */
export function parseGithubRestoreRequest(body: unknown): OperationRequest {
  return parseOperationRequest(requestRecord(body));
}

/** «Επαναφορά από GitHub…»: the plan, or — confirmed — the restore itself (see the module comment). */
export async function restoreFromGithub(request: OperationRequest, deps: BackupDeps = {}): Promise<OperationResponse> {
  const resolved = resolveBackupDeps(deps);
  const secrets = await requireSecrets();
  const token = await readGithubToken(resolved.run, secrets.expectedGithubLogin);
  // Its GitHub calls belong to no one site yet: they go to the workspace log.
  const gh = githubClient({ token, fetch: resolved.fetch, readOnly: true, onCall: auditCalls(WORKSPACE_LOG, "backup", "restore") });
  await assertGithubLogin(gh, secrets.expectedGithubLogin);
  const sites = await findBackedUpSites(gh, secrets);
  const warnings = sites.length === 0 ? [RESTORE_SENTENCES.none] : existingSitesLine(sites);
  const plan = makePlan(RESTORE_OPERATION, RESTORE_PLAN_SLUG, planSteps(sites), warnings);
  if (!isConfirmedExecution(request, plan)) return { kind: "plan", plan };

  const bySlug = new Map(sites.map((site) => [site.slug, site]));
  const steps: StepReport[] = [];
  for (const step of plan.steps) {
    const site = bySlug.get(step.id);
    if (step.state !== "will_create" || !site) {
      steps.push(step);
      continue;
    }
    // Each restored site's own audit log: the restore is a backup operation (its lock is the backup's).
    auditConfirmation(site.slug, "backup", plan.planHash);
    try {
      const outcome = await restoreOneSite(site, resolved);
      if (outcome === "done") steps.push({ ...step, state: "done" });
      else steps.push({ ...step, state: "skipped", detail: outcome === "none" ? RESTORE_SENTENCES.noBackup : RESTORE_SENTENCES.takenMeanwhile });
    } catch (err) {
      steps.push({ ...step, state: "failed", detail: failureDetail(err) });
    }
  }
  return { kind: "done", operation: RESTORE_OPERATION, slug: RESTORE_PLAN_SLUG, steps: redact(steps), warnings: plan.warnings, url: null };
}
