/**
 * The steps of «Πρώτη δημοσίευση…» (plan 35, DESIGN §2 steps P0–P8, with §7's Workers Builds): each step can
 * `inspect` (GET calls only: what exists, what would be created, what needs the operator) and `execute`
 * (list-then-create again, so running it twice never creates anything twice). `provision.ts` runs them in order;
 * re-running the whole operation is how a stopped run resumes.
 *
 * | Step | What | How |
 * |---|---|---|
 * | P0 | checks: GitHub login and organisation, the Cloudflare key, the site's Cloudflare account | GET only |
 * | P1 | the account's workers.dev subdomain (`<slug>`, else `<slug>-site`) | `PUT …/workers/subdomain` |
 * | P3 | the Doctor's own build key, pasted into the dialog, checked and registered as the account's build key (`restoria-build-<slug>`, plan 66); a site made before keeps the Owner's `restoria-deploy-<slug>` | `doctor-build-key.ts`, `POST …/builds/tokens` |
 * | P4 | the private repository `<org>/<slug>` | `ensureSiteRepo` (`site-repo.ts`) |
 * | P5 | the Worker, the repository connection, the build trigger for `main` and its address variables (the workers.dev address until a domain is connected) | `provision-builds.ts` |
 * | P6 | seed + first push while `main` is empty; resumed, the newer files (and engine) on top of its own push; both with the site's Google fonts stored | `seedAndPush` (`working-copy.ts`), `resendSiteFiles` (`provision-resend.ts`), `storeFonts` (`store-fonts.ts`) |
 * | P7 | the first build, until Cloudflare lists it (started by hand when a push started none in ~3 min); a failed build gives its reason, a running one is followed by «Κατάσταση δημοσίευσης…» | `startBuild`, `recentBuilds` |
 * | P8 | the `deploy` block of `site.json` | `updateSiteDeploy` |
 *
 * The ids each step learns are written to `site.json` as soon as they exist (a cache: the providers stay the
 * truth), and no secret ever is: the deploy key's value goes from the request straight to Cloudflare.
 * There is no P2 since plan 62: it made the `DRAFT_KV` namespace of the retired `/admin` editor (the other steps
 * keep their numbers, which the audit logs and the docs name).
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { DeployCloudflare, DeployGithub, SiteDeploy } from "../lib/deploy-settings";
import { KEY_WIDENING_STEPS } from "../lib/key-widening";
import { SiteError } from "../lib/site-error";
import { readSite, updateSiteDeploy } from "../lib/sites";
import { auditAction, type AuditAction } from "./audit-actions";
import { publishError } from "./errors";
import { assertGithubLogin } from "./github-login";
import { isLastingRefusal as isLastingStatus, type CloudflareClient, type GithubClient, type HttpFetch } from "./http";
import { readLiveBuildInfo } from "./live-build-info";
import {
  buildVariablesToSet,
  connectRepository,
  createBuildTrigger,
  createWorker,
  findBuildToken,
  findBuildTrigger,
  findWorkerTag,
  patchBuildTrigger,
  readBuildFailureReason,
  recentBuilds,
  startBuild,
  syncBuildVariables,
} from "./provision-builds";
import {
  buildForCommit,
  buildOfRun,
  buildPageUrl,
  isBuildFailed,
  isBuildRunning,
  isBuildTokenRefusal,
  localBuildVariables,
  siteBuildVariables,
  triggerChanges,
  type BuildSummary,
  type BuildTrigger,
  type RunBuild,
} from "./builds";
import type { PublishCommandRunner } from "./run-command";
import type { PublishSecrets } from "./secrets";
import { assertRepoOfSite, ensureSiteRepo, findSiteRepo, type SiteRepo } from "./site-repo";
import type { ExternalCallRecord, ManualAction } from "./types";
import { checkDoctorKey, doctorBuildTokenName, DOCTOR_KEY_FORM_URL, DOCTOR_KEY_NEEDED, findDoctorBuildToken, registerDoctorBuildToken } from "./doctor-build-key";
import { commitAuthor, commitOf, githubRepoUrl, openWorkingCopy, syncToRemote } from "./publish-checkout";
import type { DirectDeployer } from "./direct-deploy";
import { listDomains } from "./workers-api";
import { readSiteKey } from "./site-keys";
import { engineMoved, needsResend, resendDetail, resendOpensToSearch, resendSiteFiles } from "./provision-resend";
import type { FontStore } from "./store-fonts";
import { stripNonSiteFiles } from "./site-files";
import { seedAndPush, type SeedInput } from "./working-copy";
import { ui } from "@/lib/ui-text";

// ---------------------------------------------------------------------------------------------------------
// The shared context

/** What the steps learn as they go (from the providers, or from `site.json`'s cache). */
interface ProvisionFacts {
  accountName?: string;
  subdomain?: string | null;
  deployTokenId?: string | null;
  buildTokenUuid?: string | null;
  repo?: SiteRepo | null;
  workerTag?: string | null;
  repoConnectionId?: string | null;
  triggerId?: string | null;
  /** The commit at the top of the site repository's `main`, when it has one. */
  mainSha?: string | null;
  engineSha?: string | null;
  contentBlob?: string | null;
  /** This run pushed to `main` (the push itself starts a build). */
  pushedThisRun?: boolean;
}

export interface ProvisionContext {
  readonly slug: string;
  /** The site's own Cloudflare account. */
  readonly accountId: string;
  readonly secrets: PublishSecrets;
  readonly cf: CloudflareClient;
  readonly gh: GithubClient;
  readonly run: PublishCommandRunner;
  /** For the live site's `/build-info.json` only (never with a key). */
  readonly fetch: HttpFetch;
  /** The local site folder (`data/sites/<slug>`) and its revision. */
  readonly siteFolder: string;
  readonly revision: number;
  /** The site's own id (`site.json`): a repository found by its name must belong to it (`assertRepoOfSite`). */
  readonly siteId: string;
  /** The `deploy` block as it was when the operation started. */
  readonly deploy: SiteDeploy | null;
  /** The engine checkout the seed fetches `main` from. */
  readonly enginePath: string;
  /**
   * The engine's `main` commit, read only for a first publish that may resume on its own earlier push
   * (`engineMainForResume`): P6 brings it when it moved since that push. `null` otherwise.
   */
  readonly engineMain: string | null;
  /** «Συνεργάτες» (`lib/colleagues.ts`): step C1 invites them into the site's Cloudflare account (plan 39). */
  readonly colleagueEmails: readonly string[];
  /** «Δοκιμαστική δημοσίευση»: P6 pushes a copy with test images and records `deploy.test`. */
  readonly test: boolean;
  /** Stores the site's Google fonts in P6's push, as «Δημοσίευση» does (`store-fonts.ts`); left out, none. */
  readonly storeFonts?: FontStore;
  /** P7 of a direct-deploy site builds the pushed copy and uploads it (`direct-deploy.ts`); left out, P7 refuses. */
  readonly deployDirect?: DirectDeployer;
  readonly poll: { readonly maxAttempts: number; readonly intervalMs: number; readonly sleep?: (ms: number) => Promise<void> };
  /** Told about a call that is not to Cloudflare's or GitHub's API (the live site's `/build-info.json`). */
  readonly note: (action: AuditAction, ok: boolean, detail?: string) => void;
  /** Writes a provider call to the audit log: the calls made with the Doctor's pasted key go there too. */
  readonly onCall: (record: ExternalCallRecord) => void;
  /** The Doctor's build key pasted into the dialog (plan 66): P3 checks and registers it; never stored. */
  readonly doctorBuildKey?: string;
  readonly facts: ProvisionFacts;
}

/** What `inspect` found, in the plan's three states; `skipped` = not inspected (after a step that needs you). */
export interface StepCheck {
  readonly state: "exists" | "will_create" | "needs_you" | "skipped";
  readonly detail: string;
  readonly manual?: ManualAction;
}

/** How `execute` ended (a refusal is thrown instead). */
interface StepOutcome {
  readonly state: "done" | "running" | "needs_you";
  readonly detail: string;
  readonly manual?: ManualAction;
}

export interface ProvisionStep {
  readonly id: string;
  /** Greek, as the editor lists it. */
  readonly title: string;
  inspect(ctx: ProvisionContext): Promise<StepCheck>;
  execute(ctx: ProvisionContext): Promise<StepOutcome>;
}

/** `https://<slug>.<subdomain>.workers.dev`, once the subdomain is known. */
export function siteUrl(ctx: ProvisionContext): string | null {
  return ctx.facts.subdomain ? `https://${ctx.slug}.${ctx.facts.subdomain}.workers.dev` : null;
}

/** Write Cloudflare ids to `site.json` (the account id always with them, so the block stays valid). */
function saveCloudflare(ctx: ProvisionContext, fields: Partial<DeployCloudflare>): void {
  updateSiteDeploy(ctx.slug, { cloudflare: { ...fields, accountId: ctx.accountId } });
}

/** Write GitHub ids to `site.json` (the repository name always with them). */
function saveGithub(ctx: ProvisionContext, fields: Partial<DeployGithub>): void {
  const repo = ctx.facts.repo?.fullName ?? `${ctx.secrets.githubOrg}/${ctx.slug}`;
  updateSiteDeploy(ctx.slug, { github: { ...fields, repo } });
}

const EARLIER_STEP_MISSING =
  "Ένα προηγούμενο βήμα δεν είχε ολοκληρωθεί, οπότε η ενέργεια σταμάτησε. Τα βήματα που ολοκληρώθηκαν κρατιούνται· πατήστε ξανά την ίδια εντολή και θα συνεχίσει από εκεί που σταμάτησε.";

/** A step found that one it depends on has not left its result (it should never happen: steps run in order). */
function earlierStepMissing(step: string, missing: string): SiteError {
  return publishError("provider_error", { step, missing }, EARLIER_STEP_MISSING);
}

/** A lasting refusal (4xx that is not about the key): the request itself is wrong for this account. */
function isLastingProviderRefusal(err: unknown): err is SiteError {
  if (!(err instanceof SiteError) || err.code !== "provider_error") return false;
  return isLastingStatus(Number(err.details.status));
}

// ---------------------------------------------------------------------------------------------------------
// P0 — checks

/** Step H of DESIGN §2: what the operator does once per site before the editor can reach its account. */
function accountManual(accountId: string): ManualAction {
  return {
    instructions:
      ui("Ο επεξεργαστής δεν βρίσκει τον λογαριασμό Cloudflare {accountId}. Δημιουργήστε τον λογαριασμό Cloudflare του ιστότοπου (εγγραφή και επιβεβαίωση email) και προσθέστε τον επαγγελματικό σας χρήστη ως Super Administrator. Αν το κλειδί του επεξεργαστή δεν έχει «All accounts»: {keyWideningSteps} Μετά επιλέξτε τον λογαριασμό στον «Λογαριασμό Cloudflare» και πατήστε ξανά «Πρώτη δημοσίευση…».", { accountId, keyWideningSteps: ui(KEY_WIDENING_STEPS) }),
    url: "https://dash.cloudflare.com/",
  };
}

function missingOrgSentence(org: string): string {
  return ui("Ο οργανισμός GitHub «{org}» δεν βρέθηκε ή ο λογαριασμός GitHub αυτού του υπολογιστή δεν είναι μέλος του. Ελέγξτε το όνομα στις «Ρυθμίσεις δημοσίευσης…».", { org });
}

const preflight: ProvisionStep = {
  id: "P0",
  title: "Έλεγχοι πριν από τη δημοσίευση",
  async inspect(ctx) {
    const { githubOrg, expectedGithubLogin } = ctx.secrets;
    const login = await assertGithubLogin(ctx.gh, expectedGithubLogin);
    const org = await ctx.gh.getOrNull<{ login?: string; type?: string }>(`/orgs/${encodeURIComponent(githubOrg)}`);
    if (!org) throw publishError("not_configured", { field: "githubOrg" }, missingOrgSentence(githubOrg));
    await ctx.cf.get("/user/tokens/verify");
    const account = await ctx.cf.getOrNull<{ name?: string }>(`/accounts/${ctx.accountId}`);
    if (!account) return { state: "needs_you", detail: ui("Λογαριασμός Cloudflare {accountId}: δεν βρέθηκε.", { accountId: ctx.accountId }), manual: accountManual(ctx.accountId) };
    ctx.facts.accountName = account.name ?? ctx.accountId;
    return {
      state: "exists",
      detail: ui("GitHub: {login} · οργανισμός {githubOrg} · λογαριασμός Cloudflare «{accountName}».", { login, githubOrg, accountName: ctx.facts.accountName }),
    };
  },
  async execute(ctx) {
    // Only reached when inspect asked for the operator; checking again is all it can do.
    const check = await preflight.inspect(ctx);
    return check.state === "exists" ? { state: "done", detail: check.detail } : { state: "needs_you", detail: check.detail, manual: check.manual };
  },
};

// ---------------------------------------------------------------------------------------------------------
// P1 — workers.dev subdomain

function subdomainCandidates(slug: string): string[] {
  return [slug, `${slug}-site`];
}

const subdomain: ProvisionStep = {
  id: "P1",
  title: "Διεύθυνση workers.dev του λογαριασμού",
  async inspect(ctx) {
    const current = await ctx.cf.getOrNull<{ subdomain?: string }>(`/accounts/${ctx.accountId}/workers/subdomain`);
    if (current?.subdomain) {
      ctx.facts.subdomain = current.subdomain;
      return { state: "exists", detail: `${current.subdomain}.workers.dev` };
    }
    return { state: "will_create", detail: ui("{slug}.workers.dev (ή {slug}-site.workers.dev, αν το πρώτο είναι πιασμένο)", { slug: ctx.slug }) };
  },
  async execute(ctx) {
    const current = await ctx.cf.getOrNull<{ subdomain?: string }>(`/accounts/${ctx.accountId}/workers/subdomain`);
    let chosen = current?.subdomain ?? null;
    let lastRefusal: unknown = null;
    for (const candidate of chosen ? [] : subdomainCandidates(ctx.slug)) {
      try {
        const answer = await ctx.cf.send<{ subdomain?: string }>("PUT", `/accounts/${ctx.accountId}/workers/subdomain`, { subdomain: candidate });
        chosen = answer?.subdomain ?? candidate;
        break;
      } catch (err) {
        // Taken by another account: try the next name.
        if (!isLastingProviderRefusal(err)) throw err;
        lastRefusal = err;
      }
    }
    if (!chosen) throw lastRefusal;
    ctx.facts.subdomain = chosen;
    saveCloudflare(ctx, { subdomain: chosen, workerName: ctx.slug });
    return { state: "done", detail: `${chosen}.workers.dev` };
  },
};

// ---------------------------------------------------------------------------------------------------------
// P3 — the site's build key: the Doctor's own (plan 66), or the Owner's older deploy key a site already has

/** The Owner's user tokens: where the deploy keys of sites made before plan 66 live. */
const USER_TOKENS = "/user/tokens";

interface UserToken {
  readonly id: string;
  readonly name: string;
}

/** The Owner's deploy key of a site made before plan 66 (dr-deigmatias keeps it until its handover). */
function deployTokenName(slug: string): string {
  return `restoria-deploy-${slug}`;
}

/**
 * A site made before plan 66 builds with the Owner's `restoria-deploy-<slug>`, registered in its account: it keeps
 * it. Only looked for when `site.json` names a key (a new site never reads the Owner's tokens). GET only.
 */
async function ownerBuildToken(ctx: ProvisionContext): Promise<{ tokenId: string; uuid: string } | null> {
  if (!ctx.deploy?.cloudflare?.deployTokenId) return null;
  const tokens = await ctx.cf.list<UserToken>(USER_TOKENS);
  const tokenId = tokens.find((token) => token.name === deployTokenName(ctx.slug))?.id ?? null;
  const uuid = tokenId ? await findBuildToken(ctx.cf, ctx.accountId, tokenId) : null;
  return tokenId && uuid ? { tokenId, uuid } : null;
}

/** P3 and P5 of a direct-deploy site: the plan says they are not needed, not that a key or a build setup exists. */
const DIRECT_NOT_NEEDED_DETAIL = "Δεν χρειάζεται: ο ιστότοπος κατασκευάζεται σε αυτόν τον υπολογιστή.";

const DIRECT_COPY_MISMATCH = "Η τοπική κατασκευή δεν ταιριάζει με τη δημοσιευμένη έκδοση του ιστότοπου: δεν ανέβηκε τίποτα. Δοκιμάστε ξανά.";

function adoptBuildToken(ctx: ProvisionContext, token: { tokenId: string; uuid: string }): void {
  ctx.facts.deployTokenId = token.tokenId;
  ctx.facts.buildTokenUuid = token.uuid;
}

/**
 * The Doctor's build key the editor stored for the site (RS-AUTO-06-c) when Cloudflare still accepts it for the site's
 * account, so a repair needs no new paste; `null` when there is none or it is refused (the Owner is asked for a new one).
 * GET only.
 */
async function acceptedStoredKey(ctx: ProvisionContext): Promise<string | null> {
  const key = await readSiteKey(ctx.slug, "build");
  if (!key) return null;
  try {
    await checkDoctorKey(key, ctx.accountId, ctx.fetch, ctx.onCall);
    return key;
  } catch (err) {
    if (err instanceof SiteError && err.code === "invalid_request") return null;
    throw err;
  }
}

const deployToken: ProvisionStep = {
  id: "P3",
  title: "Κλειδί κατασκευής του ιστότοπου",
  async inspect(ctx) {
    // A direct-deploy site (RS-SCALE-10) is built here and uploaded with the settings' key: no Doctor build key.
    if (ctx.deploy?.directDeploy) return { state: "skipped", detail: ui(DIRECT_NOT_NEEDED_DETAIL) };
    const doctorName = doctorBuildTokenName(ctx.slug);
    // A pasted key is checked here already, so a wrong one is refused before anything runs.
    if (ctx.doctorBuildKey) {
      const tokenId = await checkDoctorKey(ctx.doctorBuildKey, ctx.accountId, ctx.fetch, ctx.onCall);
      const registered = await findDoctorBuildToken(ctx.cf, ctx.accountId, ctx.slug, tokenId);
      if (registered?.tokenId === tokenId) {
        adoptBuildToken(ctx, registered);
        return { state: "exists", detail: doctorName };
      }
      return { state: "will_create", detail: ui("{name} (κλειδί του ιατρού)", { name: doctorName }) };
    }
    const doctor = await findDoctorBuildToken(ctx.cf, ctx.accountId, ctx.slug, ctx.deploy?.cloudflare?.deployTokenId ?? null);
    if (doctor) {
      adoptBuildToken(ctx, doctor);
      return { state: "exists", detail: doctorName };
    }
    const owner = await ownerBuildToken(ctx);
    if (owner) {
      adoptBuildToken(ctx, owner);
      return { state: "exists", detail: deployTokenName(ctx.slug) };
    }
    if (await acceptedStoredKey(ctx)) {
      return { state: "will_create", detail: ui("{name} (κλειδί του ιατρού, αποθηκευμένο στον επεξεργαστή)", { name: doctorName }) };
    }
    return {
      state: "needs_you",
      detail: ui("{name} (κλειδί του ιατρού)", { name: doctorName }),
      manual: { instructions: ui(DOCTOR_KEY_NEEDED), url: DOCTOR_KEY_FORM_URL },
    };
  },
  async execute(ctx) {
    const key = ctx.doctorBuildKey ?? (await readSiteKey(ctx.slug, "build"));
    if (!key) throw earlierStepMissing("P3", "the Doctor's build key");
    const tokenId = await checkDoctorKey(key, ctx.accountId, ctx.fetch, ctx.onCall);
    const registered = await findDoctorBuildToken(ctx.cf, ctx.accountId, ctx.slug, tokenId);
    const uuid = registered?.tokenId === tokenId ? registered.uuid : await registerDoctorBuildToken(ctx.cf, ctx.accountId, ctx.slug, key, tokenId);
    adoptBuildToken(ctx, { tokenId, uuid });
    saveCloudflare(ctx, { deployTokenId: tokenId });
    return { state: "done", detail: doctorBuildTokenName(ctx.slug) };
  },
};

// ---------------------------------------------------------------------------------------------------------
// P4 — private repository

/** `site.json` already names this repository: the site has used it before (its backup, or an earlier run). */
function knownRepo(ctx: ProvisionContext, repo: SiteRepo): boolean {
  return ctx.deploy?.github?.repo === repo.fullName;
}

/**
 * `site.json` names this repository by its old name: the same repository id, renamed on GitHub (an organisation
 * rename, e.g. the test org «RestoriaTest03Oct» → «Restoria-Sites» on 2026-10-06). GitHub redirects the old name
 * only until someone takes it, so P4 records the new one.
 */
function renamedRepo(ctx: ProvisionContext, repo: SiteRepo): boolean {
  const github = ctx.deploy?.github;
  return !!github?.repo && github.repoId === repo.id && github.repo !== repo.fullName;
}

const repository: ProvisionStep = {
  id: "P4",
  title: "Ιδιωτικό αποθετήριο GitHub",
  async inspect(ctx) {
    const repo = await findSiteRepo(ctx.gh, ctx.secrets.githubOrg, ctx.slug);
    ctx.facts.repo = repo;
    if (repo && renamedRepo(ctx, repo)) {
      return { state: "will_create", detail: ui("{repo} → {fullName}: το όνομα ενημερώνεται (ιδιωτικό)", { repo: ctx.deploy?.github?.repo ?? "", fullName: repo.fullName }) };
    }
    if (repo && !knownRepo(ctx, repo)) await assertRepoOfSite(ctx.gh, repo, ctx.siteId);
    const name = repo?.fullName ?? `${ctx.secrets.githubOrg}/${ctx.slug}`;
    return { state: repo ? "exists" : "will_create", detail: ui("{name} (ιδιωτικό)", { name }) };
  },
  async execute(ctx) {
    const { repo, created, securityWarning } = await ensureSiteRepo(ctx.gh, ctx.secrets.githubOrg, ctx.slug);
    // The same repository id under a new name is this site's own repository (renamedRepo), so no ownership check.
    if (!created && !knownRepo(ctx, repo) && !renamedRepo(ctx, repo)) await assertRepoOfSite(ctx.gh, repo, ctx.siteId);
    ctx.facts.repo = repo;
    saveGithub(ctx, { repoId: repo.id });
    const detail = ui("{fullName} (ιδιωτικό)", { fullName: repo.fullName });
    return { state: "done", detail: securityWarning ? `${detail} ${securityWarning}` : detail };
  },
};

// ---------------------------------------------------------------------------------------------------------
// P5 — Workers Builds: Worker, repository connection, trigger

/** The GitHub App Cloudflare connects repositories with (its slug in `GET /orgs/{org}/installations`). */
const CLOUDFLARE_APP_SLUG = "cloudflare-workers-and-pages";

/**
 * The settings page of the Cloudflare app's installation on the organization, where its repository list is (live run
 * 2026-12-10: GitHub has no API that adds a repository to it, so the Owner picks it there); the organization's list of
 * installed apps when the installation cannot be read. GET only.
 */
async function cloudflareAppPage(ctx: ProvisionContext): Promise<string> {
  const org = encodeURIComponent(ctx.secrets.githubOrg);
  const listPage = `https://github.com/organizations/${org}/settings/installations`;
  try {
    const answer = await ctx.gh.getOrNull<{ installations?: { id?: unknown; app_slug?: unknown }[] }>(`/orgs/${org}/installations`);
    const id = answer?.installations?.find((installation) => installation.app_slug === CLOUDFLARE_APP_SLUG)?.id;
    return typeof id === "number" ? `${listPage}/${id}` : listPage;
  } catch {
    return listPage;
  }
}

async function connectGithubManual(ctx: ProvisionContext): Promise<ManualAction> {
  return {
    instructions: ui("Το Cloudflare δεν έχει ακόμη πρόσβαση στο αποθετήριο {slug}. Ανοίξτε τη σελίδα του βήματος (οι ρυθμίσεις της εφαρμογής Cloudflare Workers and Pages στον οργανισμό {githubOrg}), στο «Select repositories» διαλέξτε το {slug} και πατήστε Save. Μετά πατήστε ξανά «Πρώτη δημοσίευση…».", { githubOrg: ctx.secrets.githubOrg, slug: ctx.slug }),
    url: await cloudflareAppPage(ctx),
  };
}

const BUILDS_DETAIL = "κατασκευή και δημοσίευση σε κάθε αποστολή στο GitHub";
/** How a step names the site's Worker: «Worker» is Cloudflare's word, so the Owner reads the site's own name (B5-09). */
function siteOnCloudflare(slug: string): string {
  return ui("Ιστότοπος «{slug}» στο Cloudflare", { slug });
}
const DRIFT_DETAIL = "οι ρυθμίσεις κατασκευής θα επανέλθουν σε αυτές της Restoria";
const ADDRESS_DETAIL = "η διεύθυνση του ιστότοπου θα δοθεί στην κατασκευή";
const TOKEN_DETAIL = "η κατασκευή θα πάρει το νέο κλειδί κατασκευής";

/**
 * The trigger must get another Builds token: P3 registers a new one (the deploy key was deleted or never
 * registered, so its plan found none), or the trigger names another than the one P3 found.
 */
function buildTokenRenewed(ctx: ProvisionContext, trigger: BuildTrigger): boolean {
  const current = ctx.facts.buildTokenUuid ?? null;
  if (current === null) return true;
  return trigger.buildTokenUuid !== null && trigger.buildTokenUuid !== current;
}

/** The planned domain (`identity.domain` of the local document) in its ASCII form, or `null`. */
function plannedDomain(slug: string): string | null {
  const domain = readSite(slug).content.identity.domain;
  if (!domain) return null;
  try {
    return new URL(`https://${domain}`).hostname;
  } catch {
    return null;
  }
}

/**
 * The site's connected domain: `deploy.domain`, else the planned domain once the Worker answers on it (connected by
 * hand in the Cloudflare dashboard) — `null` while it is only planned (test handover finding 18). GET only.
 */
async function connectedDomain(ctx: ProvisionContext): Promise<string | null> {
  if (ctx.deploy?.domain) return ctx.deploy.domain;
  const planned = plannedDomain(ctx.slug);
  if (!planned) return null;
  const domains = await listDomains(ctx.cf, ctx.accountId, ctx.slug);
  return domains.some((domain) => domain.hostname === planned) ? planned : null;
}

/** The build variables the trigger lacks (the site's addresses, `siteBuildVariables`); none before P1 knows them. */
async function missingBuildVariables(ctx: ProvisionContext, triggerId: string): Promise<string[]> {
  const url = siteUrl(ctx);
  if (!url) return [];
  const wanted = siteBuildVariables(url, await connectedDomain(ctx));
  return Object.keys(await buildVariablesToSet(ctx.cf, ctx.accountId, triggerId, wanted));
}

const builds: ProvisionStep = {
  id: "P5",
  title: "Αυτόματη κατασκευή στο Cloudflare",
  async inspect(ctx) {
    // A direct-deploy site has no Workers Builds trigger and no repository connection (RS-SCALE-10): nothing is asked of Cloudflare.
    if (ctx.deploy?.directDeploy) return { state: "skipped", detail: ui(DIRECT_NOT_NEEDED_DETAIL) };
    const tag = await findWorkerTag(ctx.cf, ctx.accountId, ctx.slug);
    const trigger = tag ? await findBuildTrigger(ctx.cf, ctx.accountId, tag) : null;
    ctx.facts.workerTag = tag;
    ctx.facts.triggerId = trigger?.uuid ?? null;
    ctx.facts.repoConnectionId = ctx.deploy?.cloudflare?.buildsRepoConnectionId ?? null;
    if (!trigger) return { state: "will_create", detail: `${siteOnCloudflare(ctx.slug)} · ${ui(BUILDS_DETAIL)}` };
    // A trigger made before a change of Restoria's settings, or edited in the dashboard, is brought back to them.
    const drift = Object.keys(triggerChanges(trigger));
    const variables = await missingBuildVariables(ctx, trigger.uuid);
    const repairs = [
      ...(drift.length > 0 ? [`${ui(DRIFT_DETAIL)} (${drift.join(", ")})`] : []),
      ...(variables.length > 0 ? [ui(ADDRESS_DETAIL)] : []),
      ...(buildTokenRenewed(ctx, trigger) ? [ui(TOKEN_DETAIL)] : []),
    ];
    if (repairs.length > 0) return { state: "will_create", detail: [siteOnCloudflare(ctx.slug), ui(BUILDS_DETAIL), ...repairs].join(" · ") };
    return { state: "exists", detail: `${siteOnCloudflare(ctx.slug)} · ${ui(BUILDS_DETAIL)}` };
  },
  async execute(ctx) {
    const tag = (await findWorkerTag(ctx.cf, ctx.accountId, ctx.slug)) ?? (await createWorker(ctx.cf, ctx.accountId, ctx.slug));
    ctx.facts.workerTag = tag;
    const repo = ctx.facts.repo ?? (await findSiteRepo(ctx.gh, ctx.secrets.githubOrg, ctx.slug));
    if (!repo || !ctx.facts.buildTokenUuid) throw earlierStepMissing("P5", repo ? "build token" : "repository");
    let connection: string;
    try {
      connection = await connectRepository(ctx.cf, ctx.accountId, repo);
    } catch (err) {
      if (!isLastingProviderRefusal(err)) throw err;
      return { state: "needs_you", detail: ui("Σύνδεση του {fullName} με το Cloudflare", { fullName: repo.fullName }), manual: await connectGithubManual(ctx) };
    }
    const url = siteUrl(ctx);
    if (!url) throw earlierStepMissing("P5", "subdomain");
    const existing = await findBuildTrigger(ctx.cf, ctx.accountId, tag);
    if (existing) await patchBuildTrigger(ctx.cf, ctx.accountId, existing, ctx.facts.buildTokenUuid ?? null);
    const trigger =
      existing?.uuid ??
      (await createBuildTrigger(ctx.cf, ctx.accountId, { workerTag: tag, repoConnectionId: connection, buildTokenUuid: ctx.facts.buildTokenUuid }));
    // Before the first push (P6), so the first build already knows the site's address.
    const domain = await connectedDomain(ctx);
    await syncBuildVariables(ctx.cf, ctx.accountId, trigger, siteBuildVariables(url, domain));
    // A domain connected by hand is recorded: the publish checks and the post-deploy report then expect it.
    if (domain && !ctx.deploy?.domain) updateSiteDeploy(ctx.slug, { domain });
    ctx.facts.repoConnectionId = connection;
    ctx.facts.triggerId = trigger;
    saveCloudflare(ctx, { workerName: ctx.slug, buildsRepoConnectionId: connection, buildTriggerId: trigger });
    return { state: "done", detail: `${siteOnCloudflare(ctx.slug)} · ${ui(BUILDS_DETAIL)}` };
  },
};

// ---------------------------------------------------------------------------------------------------------
// P6 — seed and first push

async function mainSha(ctx: ProvisionContext): Promise<string | null> {
  if (!ctx.facts.repo) return null;
  const branch = await ctx.gh.getOrNull<{ commit?: { sha?: string } }>(`/repos/${ctx.facts.repo.fullName}/branches/main`);
  return branch?.commit?.sha ?? null;
}

/** What P6 seeds the site repository with: the first push, or a resumed one that brings the engine's newer `main`. */
function seedInputOf(ctx: ProvisionContext): SeedInput {
  return {
    slug: ctx.slug,
    org: ctx.secrets.githubOrg,
    // A site that already has its domain keeps workers.dev off when it is seeded again (plan 62, item 17).
    workersDevOff: Boolean(ctx.deploy?.domain),
    siteFolder: ctx.siteFolder,
    enginePath: ctx.enginePath,
    author: commitAuthor(ctx.secrets.expectedGithubLogin),
    test: ctx.test,
  };
}

/**
 * P6 of a resumed one-pass first publish: the site's latest files on top of this editor's earlier push, over the
 * engine's newer `main` when it moved since then (plan 40).
 */
async function resend(ctx: ProvisionContext, existing: string): Promise<StepOutcome> {
  const repo = ctx.facts.repo?.fullName ?? `${ctx.secrets.githubOrg}/${ctx.slug}`;
  const engine = engineMoved(ctx) ? seedInputOf(ctx) : null;
  const input = { slug: ctx.slug, repo, siteFolder: ctx.siteFolder, enginePath: ctx.enginePath, revision: ctx.revision, test: ctx.test, githubLogin: ctx.secrets.expectedGithubLogin, run: ctx.run, engine, storeFonts: ctx.storeFonts, stripSiteFiles: stripNonSiteFiles };
  const pushed = await resendSiteFiles(input, { sha: existing, contentBlob: ctx.deploy?.github?.lastPublishedContentBlob ?? null });
  ctx.facts.mainSha = pushed.sha;
  ctx.facts.contentBlob = pushed.contentBlob;
  ctx.facts.pushedThisRun = pushed.sha !== existing;
  return { state: "done", detail: onGithub(pushed.sha) };
}

/** The site on GitHub, by its commit's short code: the branch name stays in code and the audit log (B5-09). */
function onGithub(sha: string): string {
  return ui("Στο GitHub ({sha7}).", { sha7: sha.slice(0, 7) });
}

const seed: ProvisionStep = {
  id: "P6",
  title: "Πρώτο ανέβασμα του ιστότοπου στο GitHub",
  async inspect(ctx) {
    const sha = await mainSha(ctx);
    ctx.facts.mainSha = sha;
    if (sha && needsResend(ctx, sha)) return { state: "will_create", detail: resendDetail(ctx, await resendOpensToSearch(ctx.gh, ctx.facts.repo?.fullName ?? `${ctx.secrets.githubOrg}/${ctx.slug}`, ctx.siteFolder)) };
    if (sha) return { state: "exists", detail: onGithub(sha) };
    return { state: "will_create", detail: ui("Η μηχανή Restoria με το περιεχόμενο και τις εικόνες του ιστότοπου, στο GitHub.") };
  },
  async execute(ctx) {
    const existing = await mainSha(ctx);
    if (existing && needsResend(ctx, existing)) return resend(ctx, existing);
    if (existing) {
      // Another run pushed meanwhile: never push over a `main` that has history.
      ctx.facts.mainSha = existing;
      return { state: "done", detail: onGithub(existing) };
    }
    const result = await seedAndPush(ctx.run, seedInputOf(ctx), ctx.storeFonts, stripNonSiteFiles);
    ctx.facts.mainSha = result.headSha;
    ctx.facts.engineSha = result.engineSha;
    ctx.facts.contentBlob = result.contentBlob;
    ctx.facts.pushedThisRun = true;
    saveGithub(ctx, {
      engineSha: result.engineSha,
      lastPublishedSha: result.headSha,
      lastPublishedAt: new Date().toISOString(),
      lastPublishedContentBlob: result.contentBlob,
      publishedRevision: ctx.revision,
      ...(result.formDestination ? { formDestination: result.formDestination } : {}),
    });
    // The first content push: a test one is remembered for the card and the next dialog, a normal one is not.
    updateSiteDeploy(ctx.slug, { test: ctx.test });
    return { state: "done", detail: onGithub(result.headSha) };
  },
};

// ---------------------------------------------------------------------------------------------------------
// P7 — first build, live check

const FIRST_BUILD_DETAIL = "Πρώτη κατασκευή στο Cloudflare· η «Κατάσταση δημοσίευσης…» δείχνει πότε ο ιστότοπος είναι δημοσιευμένος.";
/** An offline site's builds do not deploy and its address does not answer: there is nothing to build or wait for. */
const OFFLINE_BUILD_DETAIL = "Ο ιστότοπος είναι κρυφός από το κοινό, οπότε δεν κατασκευάζεται ούτε ελέγχεται τώρα· θα κατασκευαστεί με την «Επανεμφάνιση στο κοινό…» και τη «Δημοσίευση».";
export const BUILD_FAILED_DETAIL = "Η κατασκευή στο Cloudflare απέτυχε.";
const BUILD_CANCELLED_DETAIL = "Η κατασκευή στο Cloudflare διακόπηκε πριν τελειώσει.";
export const BUILD_TOKEN_HINT =
  "Το κλειδί κατασκευής δεν γίνεται δεκτό από το Cloudflare. Ο ιατρός συνδέεται στο Cloudflare στη δική σας οθόνη, φτιάχνετε νέο κλειδί και το επικολλάτε στην «Επισκευή δημοσίευσης…».";
export const BUILD_NOT_LIVE = "Αυτή η έκδοση δεν δημοσιεύτηκε.";
const BUILD_PAGE_HINT ="Ο λόγος φαίνεται στη σελίδα της κατασκευής στο Cloudflare.";
const BUILD_AGAIN_HINT = "Διορθώστε τον και πατήστε ξανά την ίδια εντολή· θα ξεκινήσει νέα κατασκευή.";
/** Cloudflare's clock and this computer's may differ: a build listed this much before the wait began is still this run's. */
const CLOCK_MARGIN_MS = 2 * 60_000;

/** The run's build as Cloudflare lists it now, or `null` (not listed yet, or the list cannot be read). GET only. */
async function listedBuildOfRun(ctx: ProvisionContext, run: RunBuild): Promise<BuildSummary | null> {
  try {
    return buildOfRun(await recentBuilds(ctx.cf, ctx.accountId, ctx.slug), run);
  } catch {
    // A list that cannot be read now is looked at again on the next round.
    return null;
  }
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Wait until Cloudflare lists the run's build (`ctx.poll`: about 3 minutes), then hand over: P7 never waits for the
 * whole build (plan 62 H1), «Κατάσταση δημοσίευσης…» follows it while the operator goes on working. `null` when it
 * was never listed.
 */
async function waitForListedBuild(ctx: ProvisionContext, run: RunBuild): Promise<BuildSummary | null> {
  const sleep = ctx.poll.sleep ?? defaultSleep;
  for (let attempt = 1; attempt <= ctx.poll.maxAttempts; attempt++) {
    const build = await listedBuildOfRun(ctx, run);
    if (build !== null) return build;
    if (attempt < ctx.poll.maxAttempts) await sleep(ctx.poll.intervalMs);
  }
  return null;
}

/** A build of `commitSha` that is queued or running already (a resumed run while it builds), or `null`. GET only. */
async function runningBuildOf(ctx: ProvisionContext, commitSha: string): Promise<BuildSummary | null> {
  try {
    const build = buildForCommit(await recentBuilds(ctx.cf, ctx.accountId, ctx.slug), commitSha);
    return build !== null && isBuildRunning(build) ? build : null;
  } catch {
    return null;
  }
}

/**
 * Start a build of `commitSha` by hand; its time is recorded as the push time, so the status waits for this build
 * before it says «Το Cloudflare δεν ξεκίνησε κατασκευή» (`BUILD_START_WINDOW_MS`).
 */
async function startBuildOf(ctx: ProvisionContext, triggerId: string, commitSha: string): Promise<string | null> {
  const buildUuid = await startBuild(ctx.cf, ctx.accountId, triggerId, commitSha);
  saveGithub(ctx, { lastPublishedAt: new Date().toISOString() });
  return buildUuid;
}

/** P7's build: a resumed run's that is running already, else the one the push started (`null`: none of this run's yet). */
async function buildToWaitFor(ctx: ProvisionContext, triggerId: string, commitSha: string): Promise<string | null> {
  // A push of this run started a build by itself.
  if (ctx.facts.pushedThisRun) return null;
  const running = await runningBuildOf(ctx, commitSha);
  if (running) return running.uuid;
  return startBuildOf(ctx, triggerId, commitSha);
}

/** P7 once its build is listed: failed ⇒ the reason; succeeded and live ⇒ online; else it builds on (status follows). */
async function listedBuildOutcome(ctx: ProvisionContext, url: string, build: BuildSummary, target: string): Promise<StepOutcome> {
  if (isBuildFailed(build)) return failedBuildOutcome(ctx, build);
  if (build.state === "succeeded") {
    const live = await readLiveBuildInfo(ctx.fetch, url);
    ctx.note(auditAction.liveVersionRead(url, target), live?.commitSha === target);
    if (live?.commitSha === target) return { state: "done", detail: `${ui("Δημοσιευμένος")}: ${url}` };
  }
  return { state: "running", detail: buildingDetail(url) };
}

function buildingDetail(url: string): string {
  return ui("Κατασκευάζεται… Η κατασκευή συνεχίζεται στο Cloudflare (συνήθως 4–5 λεπτά)· η «Κατάσταση δημοσίευσης…» δείχνει πότε τελειώνει ({url}).", { url });
}

/** P7 «χρειάζεται εσάς» for a failed build: Cloudflare's reason when its log gives one, and the build's page. */
async function failedBuildOutcome(ctx: ProvisionContext, build: BuildSummary): Promise<StepOutcome> {
  const detail = build.state === "cancelled" ? BUILD_CANCELLED_DETAIL : BUILD_FAILED_DETAIL;
  const reason = await readBuildFailureReason(ctx.cf, ctx.accountId, build.uuid);
  // Workers Builds deploys only a build that succeeded: the build is the one-pass first publish's safety step.
  const sentences = [detail, BUILD_NOT_LIVE];
  if (reason !== null) sentences.push(ui("Το Cloudflare γράφει: «{reason}».", { reason }));
  sentences.push(reason !== null && isBuildTokenRefusal(reason) ? BUILD_TOKEN_HINT : BUILD_PAGE_HINT, BUILD_AGAIN_HINT);
  return { state: "needs_you", detail, manual: { instructions: sentences.join(" "), url: buildPageUrl(ctx.accountId, ctx.slug, build.uuid) } };
}

/**
 * P7 of a direct-deploy site (RS-SCALE-10): the working copy holding `main` (cloned when this PC has none) is built
 * here and uploaded; no Workers Builds trigger is involved. Done once the address answers with the commit.
 */
async function directFirstBuild(ctx: ProvisionContext, url: string | null, target: string | null | undefined): Promise<StepOutcome> {
  if (!url || !target) throw earlierStepMissing("P7", "subdomain or main");
  if (!ctx.deployDirect) throw publishError("not_provisioned", { reason: "no_direct_deploy" });
  const repo = ctx.facts.repo?.fullName ?? `${ctx.secrets.githubOrg}/${ctx.slug}`;
  const copy = openWorkingCopy(ctx.slug, ctx.run);
  // Always the published `main`: a cancelled dry run may have left unpublished files here, and another PC may have pushed since.
  await syncToRemote(copy, githubRepoUrl(repo));
  if ((await commitOf(copy, "HEAD")) !== target) throw publishError("remote_changed", { step: "P7" }, DIRECT_COPY_MISMATCH);
  await ctx.deployDirect(copy.dir, { accountId: ctx.accountId, workerName: ctx.slug, commitSha: target, offline: false, buildVariables: localBuildVariables({ url, domain: ctx.deploy?.domain ?? null }) });
  const live = await readLiveBuildInfo(ctx.fetch, url);
  const isLive = live?.commitSha === target;
  ctx.note(auditAction.liveVersionRead(url, target), isLive);
  return { state: isLive ? "done" : "running", detail: isLive ? `${ui("Δημοσιευμένος")}: ${url}` : url };
}

const firstBuild: ProvisionStep = {
  id: "P7",
  title: "Κατασκευή και έλεγχος δημοσίευσης",
  async inspect(ctx) {
    if (ctx.deploy?.offline) return { state: "exists", detail: OFFLINE_BUILD_DETAIL };
    const url = siteUrl(ctx);
    const planned = ctx.deploy?.directDeploy ? (url ?? ctx.slug) : ui(FIRST_BUILD_DETAIL);
    if (!url || !ctx.facts.mainSha) return { state: "will_create", detail: planned };
    // P6 sends newer files (or a newer engine) in this run: their build is the one to wait for.
    if (needsResend(ctx, ctx.facts.mainSha)) return { state: "will_create", detail: ui(FIRST_BUILD_DETAIL) };
    const live = await readLiveBuildInfo(ctx.fetch, url);
    ctx.note(auditAction.liveVersionRead(url), live !== null);
    if (live?.commitSha === ctx.facts.mainSha) return { state: "exists", detail: `${ui("Δημοσιευμένος")}: ${url}` };
    return { state: "will_create", detail: planned };
  },
  async execute(ctx) {
    const url = siteUrl(ctx);
    const target = ctx.facts.mainSha;
    if (ctx.deploy?.directDeploy) return directFirstBuild(ctx, url, target);
    const triggerId = ctx.facts.triggerId;
    if (!url || !target || !triggerId) throw earlierStepMissing("P7", "subdomain, main or trigger");
    const since = Date.now() - CLOCK_MARGIN_MS;
    const run: RunBuild = { buildUuid: await buildToWaitFor(ctx, triggerId, target), commitSha: target, since };
    let build = await waitForListedBuild(ctx, run);
    if (build === null && run.buildUuid === null) {
      // Cloudflare missed GitHub's notice of the push (plan 62 item 20): the build is started once, by hand.
      ctx.note(auditAction.buildStartedByHand(), true);
      // One look only: the build it started is listed at once, and the status follows it from here.
      build = await listedBuildOfRun(ctx, { ...run, buildUuid: await startBuildOf(ctx, triggerId, target) });
    }
    ctx.note(auditAction.buildListed(target), build !== null, build?.state ?? "not listed");
    if (build === null) return { state: "running", detail: buildingDetail(url) };
    return listedBuildOutcome(ctx, url, build, target);
  },
};

// ---------------------------------------------------------------------------------------------------------
// P8 — site.json

const SITE_JSON_DETAIL = "Τα στοιχεία δημοσίευσης (χωρίς κανένα κλειδί) στο site.json του ιστότοπου.";

/**
 * The `main` P8 records as the last publish: this run's push, or `main` when nothing was recorded yet. A `main`
 * someone else moved (a colleague's or the owner's publish) is never recorded, so the next «Δημοσίευση» reports it.
 */
function mainToRecord(ctx: ProvisionContext): string | null {
  const mainSha = ctx.facts.mainSha ?? null;
  if (ctx.facts.pushedThisRun) return mainSha;
  const recorded = ctx.deploy?.github?.lastPublishedSha ?? null;
  return recorded === null ? mainSha : null;
}

const siteJson: ProvisionStep = {
  id: "P8",
  title: "Αποθήκευση στοιχείων δημοσίευσης",
  async inspect(ctx) {
    const url = siteUrl(ctx);
    const saved = ctx.deploy;
    // A recorded push other than `main` is kept (`mainToRecord`), so it counts as current too.
    const current = url !== null && saved?.url === url && !!ctx.facts.mainSha && !!saved.github?.lastPublishedSha;
    return { state: current ? "exists" : "will_create", detail: ui(SITE_JSON_DETAIL) };
  },
  async execute(ctx) {
    const url = siteUrl(ctx);
    // Only a blob this editor pushed (P6 now or in an earlier run, A3): what is on main otherwise was never
    // published from here, so it is never recorded as if it had been.
    const blob = ctx.facts.contentBlob ?? ctx.deploy?.github?.lastPublishedContentBlob ?? null;
    const mainSha = mainToRecord(ctx);
    const github: Partial<DeployGithub> = {
      repoId: ctx.facts.repo?.id ?? null,
      ...(mainSha ? { lastPublishedSha: mainSha } : {}),
      ...(blob ? { lastPublishedContentBlob: blob } : {}),
    };
    saveGithub(ctx, github);
    updateSiteDeploy(ctx.slug, {
      mode: ctx.deploy?.mode ?? "operator",
      url,
      cloudflare: {
        accountId: ctx.accountId,
        workerName: ctx.slug,
        subdomain: ctx.facts.subdomain ?? null,
        // A direct-deploy site has none of the three (absent, never null: its record stays as small as an attached one's).
        ...(ctx.deploy?.directDeploy
          ? {}
          : {
              deployTokenId: ctx.facts.deployTokenId ?? null,
              buildsRepoConnectionId: ctx.facts.repoConnectionId ?? null,
              buildTriggerId: ctx.facts.triggerId ?? null,
            }),
      },
    });
    return { state: "done", detail: ui(SITE_JSON_DETAIL) };
  },
};

/** P0, P1 and P3–P8, in order (no P2 since plan 62). */
export const PROVISION_STEPS: readonly ProvisionStep[] = [preflight, subdomain, deployToken, repository, builds, seed, firstBuild, siteJson];
