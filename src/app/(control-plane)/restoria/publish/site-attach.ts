/**
 * «Επεξεργασία εδώ…» (plan 36, the operator's wish for dr-deigmatias): a linked, read-only
 * site — an existing repository folder opened with «Προβολή φακέλου…» — becomes an ordinary
 * editable site whose «Δημοσίευση» commits to that site's own GitHub repository. Its existing Git-connected Workers
 * Builds then builds `main` and puts it online (2–3 minutes): Restoria creates nothing on Cloudflare.
 *
 * In order, nothing written before every check passed:
 * 1. the linked folder is only read: its document (it must parse without losing a key), its `origin` remote (a
 *    `github.com` repository, `owner/name`) and its `wrangler.jsonc` (the Worker's name and documented address);
 * 2. the repository's owner must be the settings' organisation or the settings' own GitHub login
 *    (`attachedOwnerProblem`: a user-owned repository is accepted only when it is the operator's), and GitHub
 *    must say it is private (`assertPrivateRepo`: its backup branch holds every draft);
 * 3. the site's working copy (`data/repos/<slug>`) is cloned or fetched: `main`'s head and its `content.json` blob
 *    become `lastPublishedSha` / `lastPublishedContentBlob`, and the linked folder's document must be exactly that
 *    blob (else it is not up to date, and the first publish would undo someone's change);
 * 4. read-only, best effort: whether the settings' Cloudflare key reaches the site's Worker and its build trigger
 *    (`findAttachedWorker`); without it rollback, offline and the engine upgrade stay off (`deploy-settings.ts`);
 * 5. `convertLinkedSite` copies the document, media and public images into a new local site whose `site.json` has
 *    `deploy.mode = "attached"`, and moves the old link stub to the trash.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Content } from "@/lib/schema";
import { ACCOUNT_ID, parseDeploy, REPO } from "../lib/deploy-settings";
import { SiteError } from "../lib/site-error";
import { convertLinkedSite, readLinkedSource, type SiteMeta } from "../lib/sites";
import { appendAudit, auditCalls, auditedRunner } from "./audit";
import { auditAction } from "./audit-actions";
import { cloudflareClient, githubClient, type CloudflareClient, type HttpFetch } from "./http";
import { listDomains, readAccountSubdomain } from "./workers-api";
import { withSiteLock } from "./lock";
import { findBuildTrigger, findWorkerTag } from "./provision-builds";
import { cloneOrFetch, commitOf, contentBlobAt, githubRepoUrl, openWorkingCopy, PUBLISH_BRANCH } from "./publish-checkout";
import type { PublishCommandRunner } from "./run-command";
import { readGithubToken, requireSecrets, type PublishSecrets } from "./secrets";
import { assertPrivateRepo } from "./site-repo";
import { FOLDER_UPDATE } from "../lib/technician-commands";
import { ui } from "@/lib/ui-text";

export interface AttachDeps {
  readonly fetch: HttpFetch;
  readonly run: PublishCommandRunner;
  readonly now?: () => Date;
  /** Where `owner/name` is fetched from (tests point it at a temp bare repository); GitHub over https otherwise. */
  readonly repoUrl?: (repo: string) => string;
}

/** What the dialog says once the site is attached. */
interface AttachResult {
  readonly site: SiteMeta;
  readonly repo: string;
  readonly url: string;
  /** The settings' Cloudflare key reaches the site's Worker and build: rollback, offline and upgrade are on. */
  readonly cloudflareAccess: boolean;
}

const WRANGLER_FILE = "wrangler.jsonc";
/** The Worker's own `"name"`: the first key of that name at the start of a line (a binding's sits after a `{`). */
const WORKER_NAME = /^\s*"name"\s*:\s*"([A-Za-z0-9][A-Za-z0-9-]{0,62})"/m;
const WORKERS_DEV = ".workers.dev";
/** `https://github.com/<owner>/<name>(.git)`, `git@github.com:<owner>/<name>(.git)` or `ssh://git@github.com/…`. */
const GITHUB_REMOTE = /^(?:https:\/\/(?:[^@/]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([^/]+\/[^/]+?)(?:\.git)?\/?$/i;

export const SENTENCES = {
  noRemote:
    "Ο φάκελος δεν είναι αποθετήριο git με απομακρυσμένο αποθετήριο «origin», οπότε δεν μπορεί να συνδεθεί για δημοσίευση.",
  notGithub:
    "Το απομακρυσμένο αποθετήριο «origin» του φακέλου δεν είναι στο GitHub (github.com), οπότε η Restoria δεν μπορεί να δημοσιεύει σε αυτό.",
  noUrl:
    "Δεν βρέθηκε η διεύθυνση του ιστότοπου: συμπληρώστε τον τομέα του (Ρυθμίσεις ιστότοπου → Τομέας) στο αρχείο περιεχομένου του φακέλου, ή το όνομα του Worker στο wrangler.jsonc, και δοκιμάστε ξανά.",
  noMain:
    "Το αποθετήριο στο GitHub δεν έχει αρχείο περιεχομένου (content/content.json), οπότε ο ιστότοπος δεν μπορεί να συνδεθεί.",
  notCurrent:
    "Το περιεχόμενο του φακέλου δεν είναι ίδιο με αυτό που είναι δημοσιευμένο (στο GitHub). Ζητήστε από τον τεχνικό σας να ενημερώσει πρώτα τον φάκελο από το GitHub ή να στείλει τις αλλαγές του, και δοκιμάστε ξανά· έτσι η πρώτη δημοσίευση δεν θα αναιρέσει καμία αλλαγή.",
};

/** The repository «owner/name» `remote` names on github.com, or `null` (another host, or not a repository address). */
export function githubRepoOf(remote: string): string | null {
  const match = GITHUB_REMOTE.exec(remote.trim());
  if (!match) return null;
  return REPO.test(match[1]) ? match[1] : null;
}

/**
 * Why Restoria may not publish to `repo`, in Greek, or `null`: its owner must be the settings' organisation or the
 * settings' own GitHub login (an attached site may live in the operator's personal account; nobody else's).
 */
export function attachedOwnerProblem(repo: string, secrets: Pick<PublishSecrets, "githubOrg" | "expectedGithubLogin">): string | null {
  const owner = repo.split("/")[0] ?? "";
  const allowed = [secrets.githubOrg, secrets.expectedGithubLogin].map((name) => name.toLowerCase());
  if (allowed.includes(owner.toLowerCase())) return null;
  return (
    ui("Το αποθετήριο {repo} ανήκει στον λογαριασμό GitHub «{owner}». Η Restoria δημοσιεύει μόνο σε αποθετήρια του οργανισμού «{githubOrg}» ή του λογαριασμού «{expectedGithubLogin}» των «Ρυθμίσεων δημοσίευσης…». Μεταφέρετε το αποθετήριο σε έναν από αυτούς ή διορθώστε τις ρυθμίσεις, και δοκιμάστε ξανά.", { repo, owner, githubOrg: secrets.githubOrg, expectedGithubLogin: secrets.expectedGithubLogin })
  );
}

/** `attachedOwnerProblem` as a refusal. */
export function assertAttachedOwner(repo: string, secrets: PublishSecrets): void {
  const problem = attachedOwnerProblem(repo, secrets);
  if (problem) throw new SiteError("invalid_request", 400, problem, { reason: "repo_owner", repo });
}

/** The Worker's name in a `wrangler.jsonc` text, or `null`. */
export function workerNameOf(wrangler: string | null): string | null {
  return wrangler ? (WORKER_NAME.exec(wrangler)?.[1] ?? null) : null;
}

/**
 * The site's address: its document's domain (Ρυθμίσεις ιστότοπου → Τομέας), else the `workers.dev` address its
 * `wrangler.jsonc` documents for its Worker (`https://<name>.<subdomain>.workers.dev`); `null` when neither says.
 */
export function attachedSiteUrl(content: Pick<Content, "identity">, wrangler: string | null): string | null {
  const domain = content.identity.domain?.trim();
  if (domain) return `https://${domain.toLowerCase()}`;
  const name = workerNameOf(wrangler);
  if (!name || !wrangler) return null;
  const documented = new RegExp(`https://${name}\\.[a-z0-9-]+\\.workers\\.dev`, "i").exec(wrangler);
  return documented ? documented[0].toLowerCase() : null;
}

/** git's blob id of `bytes` (`git hash-object`, without writing anything). */
export function gitBlobId(bytes: Buffer): string {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

/**
 * The document bytes that are exactly the blob `remoteBlob`: as the folder holds them, or with Windows line endings
 * turned back into git's (a checkout with `core.autocrlf`); `null` when neither is — the folder is not up to date.
 */
export function matchingContentBytes(bytes: Buffer, remoteBlob: string): Buffer | null {
  if (gitBlobId(bytes) === remoteBlob) return bytes;
  const unixLines = Buffer.from(bytes.toString("utf8").replace(/\r\n/g, "\n"), "utf8");
  return gitBlobId(unixLines) === remoteBlob ? unixLines : null;
}

/** The `<subdomain>` of `https://<worker>.<subdomain>.workers.dev`, or `null`. */
function workersDevSubdomain(url: string, workerName: string): string | null {
  const host = new URL(url).hostname;
  const prefix = `${workerName}.`;
  if (!host.startsWith(prefix) || !host.endsWith(WORKERS_DEV)) return null;
  const subdomain = host.slice(prefix.length, -WORKERS_DEV.length);
  return /^[a-z0-9-]+$/.test(subdomain) ? subdomain : null;
}

/** The site's Cloudflare ids, found by the settings' key (GET only), for `deploy.cloudflare`. */
interface AttachedWorker {
  readonly accountId: string;
  readonly workerName: string;
  readonly subdomain: string | null;
  readonly buildTriggerId: string | null;
}

/**
 * Whether the site's address belongs to this account's Worker: its workers.dev address names the account's own
 * subdomain, or its custom domain is attached to that Worker. Two clients' accounts may hold a Worker of one name.
 */
async function addressInAccount(cf: CloudflareClient, accountId: string, site: { readonly workerName: string; readonly url: string }): Promise<boolean> {
  const host = new URL(site.url).hostname.toLowerCase();
  if (host.endsWith(WORKERS_DEV)) {
    const subdomain = workersDevSubdomain(site.url, site.workerName);
    return subdomain !== null && (await readAccountSubdomain(cf, accountId)) === subdomain;
  }
  const domains = await listDomains(cf, accountId, site.workerName);
  return domains.some((domain) => domain.hostname.toLowerCase() === host);
}

/** The account's workers.dev subdomain, or `null` when Cloudflare has none, refuses or does not answer (never fails the attach). */
async function accountSubdomainOrNull(cf: CloudflareClient, accountId: string): Promise<string | null> {
  try {
    return await readAccountSubdomain(cf, accountId);
  } catch {
    return null;
  }
}

/**
 * The account among those the settings' key reaches that holds the Worker `workerName` serving the site's address
 * (`addressInAccount`), with its `main` build trigger — or `null` when none does, or Cloudflare refuses or does not
 * answer (the site is attached all the same; only rollback, offline and the engine upgrade stay off). Read-only:
 * every call is a GET.
 */
export async function findAttachedWorker(
  slug: string,
  secrets: PublishSecrets,
  site: { readonly workerName: string; readonly url: string },
  fetch: HttpFetch,
): Promise<AttachedWorker | null> {
  const cf = cloudflareClient({ token: secrets.cloudflareApiToken, fetch, readOnly: true, onCall: auditCalls(slug, "attach") });
  let accounts: { id?: unknown }[];
  try {
    accounts = await cf.list<{ id?: unknown }>("/accounts");
  } catch {
    return null;
  }
  for (const account of accounts) {
    const accountId = typeof account.id === "string" && ACCOUNT_ID.test(account.id) ? account.id : null;
    if (!accountId) continue;
    try {
      const tag = await findWorkerTag(cf, accountId, site.workerName);
      if (!tag || !(await addressInAccount(cf, accountId, site))) continue;
      const trigger = await findBuildTrigger(cf, accountId, tag);
      const subdomain = workersDevSubdomain(site.url, site.workerName) ?? (await accountSubdomainOrNull(cf, accountId));
      return { accountId, workerName: site.workerName, subdomain, buildTriggerId: trigger?.uuid ?? null };
    } catch {
      // An account whose Workers this key may not read: the next one.
    }
  }
  return null;
}

/** The `origin` repository of the linked folder `path` (read: `git remote get-url origin`). */
async function linkedRepo(path: string, run: PublishCommandRunner): Promise<string> {
  const result = await run({ command: "git", args: ["remote", "get-url", "origin"], cwd: path, purpose: "read the linked folder's GitHub repository" });
  if (result.exitCode !== 0 || !result.stdout.trim()) throw new SiteError("invalid_request", 400, SENTENCES.noRemote);
  const repo = githubRepoOf(result.stdout);
  if (!repo) throw new SiteError("invalid_request", 400, SENTENCES.notGithub);
  return repo;
}

function readTextOrNull(path: string): string | null {
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

/** The `deploy` block of the attached site (validated by the one parser before anything is written). */
function attachedDeploy(input: {
  repo: string;
  sha: string;
  blob: string;
  url: string;
  worker: AttachedWorker | null;
  /** The Worker's name in the repository's `wrangler.jsonc` (kept: the working copy is released when idle). */
  wranglerWorkerName: string | null;
  now: Date;
}): Record<string, unknown> {
  const host = new URL(input.url).hostname;
  const worker = input.worker;
  const block: Record<string, unknown> = {
    mode: "attached",
    github: { repo: input.repo, lastPublishedSha: input.sha, lastPublishedContentBlob: input.blob, publishedRevision: 0, wranglerWorkerName: input.wranglerWorkerName },
    cloudflare: worker
      ? { accountId: worker.accountId, workerName: worker.workerName, subdomain: worker.subdomain, buildTriggerId: worker.buildTriggerId }
      : null,
    url: input.url,
    // A custom domain only; the workers.dev address is not one.
    domain: host.endsWith(WORKERS_DEV) ? null : host,
    offline: false,
    detachedDomains: [],
    test: false,
    changedAt: input.now.toISOString(),
  };
  if (!parseDeploy(block)) throw new SiteError("invalid_request", 400, SENTENCES.noUrl);
  return block;
}

/** «Επεξεργασία εδώ…» of the linked site `slug` (see the module comment). */
export async function attachLinkedSite(slug: string, deps: AttachDeps): Promise<AttachResult> {
  const source = readLinkedSource(slug);
  const secrets = await requireSecrets();
  const run = auditedRunner(slug, "attach", deps.run);
  const repo = await linkedRepo(source.path, run);
  assertAttachedOwner(repo, secrets);
  // Its first backup follows at once, to this same repository: a public one is refused before anything is written.
  const gh = githubClient({ token: await readGithubToken(run, secrets.expectedGithubLogin), fetch: deps.fetch, readOnly: true, onCall: auditCalls(slug, "attach") });
  await assertPrivateRepo(gh, repo);
  const wrangler = readTextOrNull(join(source.path, WRANGLER_FILE));
  const url = attachedSiteUrl(source.content, wrangler);
  if (!url) throw new SiteError("invalid_request", 400, SENTENCES.noUrl);

  return withSiteLock(slug, "attach", async () => {
    const copy = openWorkingCopy(slug, run);
    await cloneOrFetch(copy, (deps.repoUrl ?? githubRepoUrl)(repo));
    const remote = `origin/${PUBLISH_BRANCH}`;
    const sha = await commitOf(copy, remote);
    const blob = await contentBlobAt(copy, remote);
    if (!sha || !blob) throw new SiteError("not_found", 404, SENTENCES.noMain);
    const bytes = matchingContentBytes(source.contentBytes, blob);
    if (!bytes) throw new SiteError("invalid_request", 400, SENTENCES.notCurrent, { reason: "linked_folder_not_current", technician: FOLDER_UPDATE });

    const workerName = workerNameOf(wrangler);
    const worker = workerName ? await findAttachedWorker(slug, secrets, { workerName, url }, deps.fetch) : null;
    // The repository's own file, read now: the copy is released when idle, and the status looks the Worker up by this name.
    const wranglerWorkerName = workerNameOf(readTextOrNull(join(copy.dir, WRANGLER_FILE))) ?? workerName;
    const deploy = attachedDeploy({ repo, sha, blob, url, worker, wranglerWorkerName, now: (deps.now ?? (() => new Date()))() });
    const site = convertLinkedSite(slug, bytes, deploy);
    const cloudflareAccess = Boolean(worker?.buildTriggerId);
    appendAudit(slug, { operation: "attach", action: auditAction.siteAttached(), ok: true, detail: `${repo} @ ${sha.slice(0, 7)}` });
    return { site, repo, url, cloudflareAccess };
  });
}
