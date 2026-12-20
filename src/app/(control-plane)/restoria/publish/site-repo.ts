/**
 * Each site's private GitHub repository `<org>/<slug>` (plan 35, DESIGN §2 step P4, moved by §7 to site creation
 * for the GitHub backup of WP9). One place finds it and creates it, so the provisioning runner (WP3) and the
 * backup (WP9) can never disagree on its name or on it being private:
 *
 * - `findSiteRepo` only reads (`GET /repos/{org}/{slug}`), so a dry run may call it with a `readOnly` client;
 * - `ensureSiteRepo` creates the repository when it is missing (`POST /orgs/{org}/repos`, `private: true`) and is
 *   safe to call again: an existing repository is answered as it is, and a repository created by another call in
 *   between (GitHub's 422 "name already exists") is read back instead of failing.
 *
 * A repository by that name that is public is refused: a client's site never becomes public by accident.
 * Replaces the old `planGithubRepoCreateCommand` (`gh repo create`): the call goes through `githubClient`, so it
 * is audited and redacted like every other provider call.
 */
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { validateSiteSlug } from "../lib/sites";
import { publishError } from "./errors";
import type { GithubClient } from "./http";
import { ui } from "@/lib/ui-text";

export interface SiteRepo {
  /** `<org>/<slug>`. */
  readonly fullName: string;
  readonly owner: string;
  readonly name: string;
  /** GitHub's numeric ids (the publisher App, A1, and the Workers Builds connection, P5, need them). */
  readonly id: number;
  readonly ownerId: number;
  readonly defaultBranch: string;
}

interface GithubRepoAnswer {
  readonly id?: number;
  readonly name?: string;
  readonly full_name?: string;
  readonly private?: boolean;
  readonly default_branch?: string;
  readonly owner?: { readonly login?: string; readonly id?: number };
}

/** HTTP status GitHub answers when a repository by that name already exists. */
const ALREADY_EXISTS_STATUS = 422;

/** A public repository by the site's name is refused, for publishing and for the GitHub backup alike. */
export const PUBLIC_REPO_SENTENCE =
  "Το αποθετήριο GitHub αυτού του ιστότοπου υπάρχει ήδη, αλλά είναι δημόσιο. Ο επεξεργαστής δεν δημοσιεύει ούτε στέλνει αντίγραφα ασφαλείας σε δημόσιο αποθετήριο. Κάντε το ιδιωτικό στο GitHub (Settings → General → Danger Zone → Change visibility) και δοκιμάστε ξανά.";

function repoPath(org: string, slug: string): string {
  validateSiteSlug(slug);
  return `/repos/${encodeURIComponent(org)}/${slug}`;
}

/** GitHub's answer as a `SiteRepo`; a public repository is refused. */
function toSiteRepo(answer: GithubRepoAnswer, org: string, slug: string): SiteRepo {
  if (answer.private !== true) throw publishError("provider_error", { provider: "github", repo: `${org}/${slug}`, reason: "public" }, PUBLIC_REPO_SENTENCE);
  return {
    fullName: answer.full_name ?? `${org}/${slug}`,
    owner: answer.owner?.login ?? org,
    name: answer.name ?? slug,
    id: Number(answer.id),
    ownerId: Number(answer.owner?.id),
    defaultBranch: answer.default_branch ?? "main",
  };
}

/** The site's repository, or `null` when it does not exist yet. GET only. */
export async function findSiteRepo(gh: GithubClient, org: string, slug: string): Promise<SiteRepo | null> {
  const answer = await gh.getOrNull<GithubRepoAnswer>(repoPath(org, slug));
  return answer ? toSiteRepo(answer, org, slug) : null;
}

function repoNotFoundSentence(repo: string): string {
  return (
    ui("Το αποθετήριο {repo} δεν βρέθηκε στο GitHub με τον λογαριασμό που είναι ενεργός σε αυτόν τον υπολογιστή, οπότε δεν στάλθηκε τίποτα σε αυτό. Ελέγξτε ότι υπάρχει και ότι ο λογαριασμός έχει πρόσβαση σε αυτό, και δοκιμάστε ξανά.", { repo })
  );
}

/**
 * A repository the site already names (an attached site's own, `owner/name`) is private, or refused: the backup
 * branch would put every draft, snapshot and `site.json` in public view. GET only.
 */
export async function assertPrivateRepo(gh: GithubClient, fullName: string): Promise<void> {
  const answer = await gh.getOrNull<GithubRepoAnswer>(`/repos/${fullName}`);
  if (!answer) throw publishError("provider_error", { provider: "github", repo: fullName, reason: "not_found" }, repoNotFoundSentence(fullName));
  if (answer.private !== true) throw publishError("provider_error", { provider: "github", repo: fullName, reason: "public" }, PUBLIC_REPO_SENTENCE);
}

/** The branch the GitHub backup (WP9) pushes the whole site folder to, `site.json` included. */
const BACKUP_BRANCH = "restoria-draft";

function repoTakenSentence(repo: string): string {
  return (
    ui("Το αποθετήριο GitHub {repo} ανήκει σε άλλον ιστότοπο με το ίδιο όνομα φακέλου, για παράδειγμα σε έναν ιστότοπο που διαγράφηκε από αυτόν τον υπολογιστή αλλά είναι ακόμη δημοσιευμένος. Ο επεξεργαστής δεν στέλνει τίποτα σε αυτό. Αν πρόκειται για νέο ιστότοπο, δημιουργήστε τον με άλλο όνομα φακέλου· αν είναι ο ίδιος ιστότοπος, φέρτε τον με «Επαναφορά από GitHub…».", { repo })
  );
}

/**
 * The `site.json` the repository's backup holds (on `restoria-draft`): `undefined` when there is no such file,
 * `null` when there is one this editor cannot read. GET only.
 */
export async function backedUpSiteJson(gh: GithubClient, fullName: string): Promise<Record<string, unknown> | null | undefined> {
  const file = await gh.getOrNull<{ content?: string }>(`/repos/${fullName}/contents/site.json?ref=${BACKUP_BRANCH}`);
  if (!file) return undefined;
  try {
    const meta: unknown = JSON.parse(Buffer.from(file.content ?? "", "base64").toString("utf8"));
    return isRecord(meta) ? meta : null;
  } catch {
    return null;
  }
}

/** The `siteId` the repository's backup names: `undefined` without a backed-up `site.json`, `null` when unreadable. */
async function backedUpSiteId(gh: GithubClient, fullName: string): Promise<string | null | undefined> {
  const meta = await backedUpSiteJson(gh, fullName);
  if (!meta) return meta;
  return typeof meta.siteId === "string" && meta.siteId !== "" ? meta.siteId : null;
}

/** Whether the repository has no branch at all (nothing was ever pushed to it). GET only. */
async function isEmptyRepo(gh: GithubClient, fullName: string): Promise<boolean> {
  const branches = await gh.getOrNull<unknown[]>(`/repos/${fullName}/branches?per_page=1`);
  return !Array.isArray(branches) || branches.length === 0;
}

/**
 * A repository found by the site's name belongs to this site: its backup names the same `siteId`, or nothing was
 * ever pushed to it. Anything else is refused (`exists`), so a new site that reuses a folder name never takes over
 * another site's repository, backup or live `main`. Called only when `site.json` does not already name the
 * repository (once it does, the site has used it before). GET only.
 */
export async function assertRepoOfSite(gh: GithubClient, repo: SiteRepo, siteId: string): Promise<void> {
  const owner = await backedUpSiteId(gh, repo.fullName);
  if (siteId !== "" && owner === siteId) return;
  if (owner === undefined && (await isEmptyRepo(gh, repo.fullName))) return;
  throw new SiteError("exists", 409, repoTakenSentence(repo.fullName), { repo: repo.fullName });
}

/** Said (never thrown) when GitHub did not switch on the security alerts of a new repository. */
export const SECURITY_ALERTS_WARNING =
  "Οι ειδοποιήσεις ασφαλείας του GitHub δεν ενεργοποιήθηκαν για το νέο αποθετήριο. Ενεργοποιήστε τις στο GitHub: το αποθετήριο → Settings → Advanced Security → «Dependabot alerts» → Enable.";

/**
 * GitHub's vulnerability (Dependabot) alerts for a new site repository: a library with a known hole is then reported
 * without anyone checking by hand. Alerts only, no security-update pull requests (Owner, 2026-10-10): a site repository
 * gets its libraries from the engine, so the fix is made once there and rolled out with «Αναβάθμιση όλων…». `null` when
 * they are on, else the sentence to show; a refusal never stops the run (the repository works without them).
 */
export async function enableSecurityAlerts(gh: GithubClient, fullName: string): Promise<string | null> {
  try {
    await gh.send("PUT", `/repos/${fullName}/vulnerability-alerts`);
    return null;
  } catch {
    return ui(SECURITY_ALERTS_WARNING);
  }
}

/** What `ensureSiteRepo` answers: the repository, whether this call created it, and a warning about its alerts. */
interface EnsuredSiteRepo {
  readonly repo: SiteRepo;
  readonly created: boolean;
  /** Set only when this call created the repository and its security alerts could not be switched on. */
  readonly securityWarning?: string;
}

/**
 * The site's private repository, created when it is missing (with GitHub's security alerts on); `created` says
 * whether this call created it. Nothing is pushed: an empty repository is what the seed (P6) and the backup (WP9)
 * expect.
 */
export async function ensureSiteRepo(gh: GithubClient, org: string, slug: string): Promise<EnsuredSiteRepo> {
  const existing = await findSiteRepo(gh, org, slug);
  if (existing) return { repo: existing, created: false };
  const body = {
    name: slug,
    private: true,
    description: `Restoria site ${slug}`,
    has_issues: false,
    has_projects: false,
    has_wiki: false,
    auto_init: false,
  };
  try {
    const created = await gh.send<GithubRepoAnswer>("POST", `/orgs/${encodeURIComponent(org)}/repos`, body);
    const repo = toSiteRepo(created, org, slug);
    const securityWarning = await enableSecurityAlerts(gh, repo.fullName);
    return securityWarning ? { repo, created: true, securityWarning } : { repo, created: true };
  } catch (err) {
    if (!(err instanceof SiteError) || err.details.status !== ALREADY_EXISTS_STATUS) throw err;
    // Created meanwhile (another editor window, a backup): read it back instead of failing.
    const raced = await findSiteRepo(gh, org, slug);
    if (!raced) throw err;
    return { repo: raced, created: false };
  }
}
