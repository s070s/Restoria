/**
 * The `deploy` block of a site's `site.json` (plan 35, DESIGN §2 «`site.json` `deploy` block», amended by §7):
 * the ids of where the site is published and backed up — a cache of what Cloudflare and GitHub hold, which stay
 * the truth. **No secret is ever stored here**: `parseDeploy` refuses a block holding anything `redact()` would
 * hide. `lib/sites.ts` reads it (`readSiteDeploy`) and writes it (`updateSiteDeploy`, merging a `DeployPatch`);
 * a site restored from the trash under another slug loses it (the repo and Worker belong to the old slug).
 *
 * Every field but `mode` may be missing or `null` while a site is only partly set up (e.g. a GitHub backup
 * repository before the first publish, DESIGN §7). Keys this engine does not know are kept on write.
 *
 * Retired with `/admin` (plan 62): the owner-editing fields of older blocks — `mode: "owner-editing"`, `access`,
 * `cloudflare.kvNamespaceId` and `github.lastEditorPublishSha` — still load; `parseDeploy` reads such a site as an
 * `operator` one and leaves those fields out, and nothing writes them any more (the types no longer have them).
 */
import { PLAIN_ADDRESS_PATTERN } from "@/lib/form-recipient";
import { ui } from "@/lib/ui-text";
import { DOMAIN_PATTERN, EMAIL_PATTERN } from "@/lib/value-formats";
import { containsSecret } from "../publish/redact";
import { isRecord } from "./is-record";

/**
 * `attached`: an existing site (its own GitHub repository and its own Git-connected Workers Builds) made editable
 * here by «Επεξεργασία εδώ…» (`publish/site-attach.ts`): Restoria created nothing on
 * Cloudflare, and «Δημοσίευση» is a push to its `main`, which that site's own build deploys.
 */
export const DEPLOY_MODES = ["operator", "attached"] as const;
export type DeployMode = (typeof DEPLOY_MODES)[number];

/** The mode an older block's retired one is read as: an owner-editing site is an operator one since plan 62. */
const RETIRED_MODES: Readonly<Record<string, DeployMode>> = { "owner-editing": "operator" };

/** A stored block's `mode` as today's mode (a retired one mapped by `RETIRED_MODES`), or `null` when it is neither. */
function modeOf(stored: unknown): DeployMode | null {
  if (typeof stored !== "string") return null;
  if ((DEPLOY_MODES as readonly string[]).includes(stored)) return stored as DeployMode;
  return Object.hasOwn(RETIRED_MODES, stored) ? RETIRED_MODES[stored] : null;
}

export interface DeployGithub {
  /** `<org>/<slug>`. */
  readonly repo: string;
  /** GitHub's numeric repository id (needed to add it to the publisher App, DESIGN §2 A1). */
  readonly repoId?: number | null;
  /** The engine commit the site repository was seeded or upgraded from. */
  readonly engineSha?: string | null;
  /** The commit the last publish pushed to `main`. */
  readonly lastPublishedSha?: string | null;
  /** When this editor pushed it (an import records none): the status waits for its build only for a while. */
  readonly lastPublishedAt?: string | null;
  /** Git blob id of `content/content.json` as last published (`remote_changed` compares it). */
  readonly lastPublishedContentBlob?: string | null;
  /** The local `revision` that was last published. */
  readonly publishedRevision?: number | null;
  /** The commit whose local build or upload failed last on a direct-deploy site; cleared by the next upload that succeeds. */
  readonly directUploadFailedSha?: string | null;
  /**
   * The contact form's destination this editor last wrote into the site's `wrangler.jsonc` (RS-UX-FIX-06): a destination
   * equal to it may be replaced by the next publish; any other one was set by hand and stays. Absent on an older site.
   */
  readonly formDestination?: string | null;
  /** The GitHub backup (DESIGN §7, WP9): the branch, and the last pushed commit and time. */
  readonly backupBranch?: string | null;
  readonly lastBackupSha?: string | null;
  readonly lastBackupAt?: string | null;
  /**
   * The Worker's name as the repository's own `wrangler.jsonc` says, noted when an attached site is attached: the working
   * copy it was read from is released when idle (RS-SCALE-06). Absent on an older site: the repository's name stands in.
   */
  readonly wranglerWorkerName?: string | null;
  /** The engines the site was upgraded to, newest last (at most `ENGINE_HISTORY_LIMIT`): going back uses the verified ones. */
  readonly engineHistory?: readonly EngineHistoryEntry[] | null;
  /** What the last compare of the live pages after an upgrade found (RS-UPG-SAFE). */
  readonly liveCompare?: LiveCompareRecord | null;
}

/** One engine upgrade that was pushed: the engine, the site commit that brought it, and whether its live pages passed. */
export interface EngineHistoryEntry {
  readonly engineSha: string;
  readonly siteCommit: string;
  readonly at: string;
  /** `null`: not checked yet. */
  readonly verifiedLive: boolean | null;
  /** The site went back past this upgrade: it is not offered as a way back. Absent on every other entry. */
  readonly rolledBack?: true;
}

export interface LiveCompareRecord {
  /** The site commit whose live pages were compared. */
  readonly sha: string;
  readonly at: string;
  readonly identical: boolean;
  /** How many page views differed. */
  readonly differing: number;
}

export const ENGINE_HISTORY_LIMIT = 10;

/**
 * The newest engine of the history that is not the site's present one, whose live pages were verified and that the
 * site has not gone back past.
 */
export function previousVerifiedEngine(deploy: Pick<SiteDeploy, "github">): EngineHistoryEntry | null {
  const current = deploy.github?.engineSha;
  const history = deploy.github?.engineHistory ?? [];
  return history.findLast((entry) => entry.engineSha !== current && entry.verifiedLive === true && !entry.rolledBack) ?? null;
}

/** `history` after going back to `target`'s engine: every upgrade after `target` is marked as gone back past. */
export function markRolledBack(history: readonly EngineHistoryEntry[] | null | undefined, target: EngineHistoryEntry): EngineHistoryEntry[] {
  const entries = history ?? [];
  // A target that has meanwhile left the cut history leaves only newer entries, which are all marked.
  const targetAt = entries.findLastIndex((entry) => entry.engineSha === target.engineSha && entry.siteCommit === target.siteCommit);
  return entries.map((entry, index): EngineHistoryEntry => (index > targetAt ? { ...entry, rolledBack: true } : entry));
}

/**
 * The history an upgrade's entry is added to. An empty one starts with the engine the site ran until now, at the
 * commit its `main` held: that is what visitors saw, so it counts as verified and the first upgrade can be undone.
 */
export function engineHistoryBeforeUpgrade(github: DeployGithub | null | undefined, mainSha: string, at: string): readonly EngineHistoryEntry[] {
  const history = github?.engineHistory ?? [];
  if (history.length > 0 || !github?.engineSha) return history;
  return [{ engineSha: github.engineSha, siteCommit: mainSha, at, verifiedLive: true }];
}

/** `history` with `entry` at its end, cut to the newest `ENGINE_HISTORY_LIMIT`. */
export function appendEngineHistory(history: readonly EngineHistoryEntry[] | null | undefined, entry: EngineHistoryEntry): EngineHistoryEntry[] {
  return [...(history ?? []), entry].slice(-ENGINE_HISTORY_LIMIT);
}

export interface DeployCloudflare {
  /** The site's own Cloudflare account (32 hex characters). */
  readonly accountId: string;
  readonly workerName?: string | null;
  /** The account's workers.dev subdomain (`<subdomain>.workers.dev`). */
  readonly subdomain?: string | null;
  /** The id (never the value) of the site's deploy token. */
  readonly deployTokenId?: string | null;
  /** Workers Builds (DESIGN §7): the repository connection and the build trigger. */
  readonly buildsRepoConnectionId?: string | null;
  readonly buildTriggerId?: string | null;
}

export interface SiteDeploy {
  readonly mode: DeployMode;
  readonly github: DeployGithub | null;
  readonly cloudflare: DeployCloudflare | null;
  /** The address the site answers at (`https://…`). */
  readonly url: string | null;
  /** The custom domain, once attached. */
  readonly domain: string | null;
  /** «Κρυφός από το κοινό». */
  readonly offline: boolean;
  /** The custom domains detached when the site went offline, attached again when it comes back. */
  readonly detachedDomains: readonly string[];
  /** The last publish that sent content was a test publish («Δοκιμαστική δημοσίευση»); a normal one clears it. */
  readonly test: boolean;
  /**
   * The site is built on this PC and uploaded with the publishing settings' Cloudflare key (RS-SCALE-10): no Doctor build
   * key and no Workers Builds trigger. Absent on every other site.
   */
  readonly directDeploy?: true;
  /**
   * The hostnames the Owner confirmed (the handover guide's Turnstile step) are on the site's Turnstile widget while the
   * Worker holds `TURNSTILE_SECRET_KEY`. Cloudflare is never asked: the editor cannot read a secret, so this tick is its
   * only record. Absent until confirmed; an address the site gains later is not in it, which the publish check warns about.
   */
  readonly turnstileHosts?: readonly string[];
  /**
   * When the block last changed (`updateSiteDeploy`), except for the backup's own record of itself: the GitHub
   * backup compares it with `lastBackupAt`, since a deploy change leaves the site's `updatedAt` alone.
   */
  readonly changedAt: string | null;
}

/**
 * Whether «Πρώτη δημοσίευση…» finished for this block: the Worker, its build trigger (P5), a commit on `main` (P6)
 * and the site's address (P8). The backup (WP9) writes the repository and P1 the Worker name long before that, so
 * those alone never count. The one rule for the dashboard, the editor and every operation (`requireProvisioned`).
 */
export function isProvisioned(deploy: SiteDeploy | null): boolean {
  if (!deploy?.github) return false;
  // An attached site already had its Worker and its build: its repository, main's commit and its address suffice.
  if (deploy.mode === "attached") return Boolean(deploy.github.lastPublishedSha && deploy.url);
  if (!deploy.cloudflare) return false;
  const { workerName, buildTriggerId } = deploy.cloudflare;
  if (deploy.directDeploy) return Boolean(workerName && deploy.github.lastPublishedSha && deploy.url);
  return Boolean(workerName && buildTriggerId && deploy.github.lastPublishedSha && deploy.url);
}

/**
 * Why «Επαναφορά έκδοσης…», «Απόκρυψη από το κοινό…» and «Αναβάθμιση μηχανής…» are off for an attached site: they call the
 * Cloudflare API of the site's own account, and the publishing settings' key could not reach its Worker and build.
 */
export const NO_CLOUDFLARE_ACCESS_SENTENCE =
  "Το κλειδί Cloudflare των «Ρυθμίσεων δημοσίευσης…» δεν έχει πρόσβαση στον λογαριασμό Cloudflare αυτού του ιστότοπου, οπότε η «Επαναφορά έκδοσης…», η «Απόκρυψη από το κοινό…», η «Αναβάθμιση μηχανής…», το «Κλειδί Brevo…» και η «Σύνδεση τομέα…» δεν είναι διαθέσιμα. Η «Δημοσίευση» και η «Κατάσταση δημοσίευσης…» λειτουργούν κανονικά. Αν δώσετε πρόσβαση στο κλειδί, επιλέξτε «Κατάσταση δημοσίευσης…» για νέο έλεγχο.";

/** An attached site whose Worker is named unlike its repository: the engine upgrade would rename one of them. */
export const ATTACHED_NAME_MISMATCH_SENTENCE =
  "Η «Αναβάθμιση μηχανής…» χρειάζεται το όνομα του Worker να είναι ίδιο με το όνομα του αποθετηρίου GitHub του ιστότοπου, οπότε δεν είναι διαθέσιμη γι' αυτόν τον ιστότοπο.";

/** Whether the block names the site's Worker and its build trigger (every non-attached set-up site does; a direct-deploy one has no trigger). */
export function hasCloudflareAccess(deploy: SiteDeploy): boolean {
  const cloudflare = deploy.cloudflare;
  return Boolean(cloudflare?.accountId && cloudflare.workerName && (cloudflare.buildTriggerId || deploy.directDeploy));
}

/** The Cloudflare operations an attached site may lack: rollback, offline and the engine upgrade. */
type CloudflareOperation = "rollback" | "offline" | "upgrade";

/**
 * Why `operation` cannot run on this site, in Greek, or `null` when it can. Only an attached site is ever refused
 * here: without access to its Cloudflare account, or — for the engine upgrade, which writes the Worker's name and
 * the repository into `wrangler.jsonc` from one name — when the Worker and the repository are named differently.
 */
export function attachedOperationProblem(deploy: SiteDeploy | null, operation: CloudflareOperation): string | null {
  if (deploy?.mode !== "attached") return null;
  if (!hasCloudflareAccess(deploy)) return NO_CLOUDFLARE_ACCESS_SENTENCE;
  const repoName = deploy.github?.repo.split("/")[1] ?? "";
  if (operation === "upgrade" && deploy.cloudflare?.workerName !== repoName) return ATTACHED_NAME_MISMATCH_SENTENCE;
  return null;
}

/** A change to the block: a top-level key replaces, `github`/`cloudflare` merge field by field, `null` clears
 *  one of those two, an absent key is left alone. */
export interface DeployPatch {
  readonly mode?: DeployMode;
  readonly github?: Partial<DeployGithub> | null;
  readonly cloudflare?: Partial<DeployCloudflare> | null;
  readonly url?: string | null;
  readonly domain?: string | null;
  readonly offline?: boolean;
  readonly detachedDomains?: readonly string[];
  readonly test?: boolean;
  /** `true` switches the site to the direct road; `false` removes the key (the absence is the default). */
  readonly directDeploy?: boolean;
  /** An empty list clears the confirmation. */
  readonly turnstileHosts?: readonly string[];
}

/**
 * The `github` fields the backup rewrites after every push: a change of these alone is no change worth a backup,
 * and the backed-up `site.json` leaves them out (`siteJsonForBackup`). The one list for both; `backupBranch` is
 * set once, with the repository, and is backed up like any other field.
 */
export const BACKUP_RECORD_FIELDS: readonly string[] = ["lastBackupSha", "lastBackupAt"];

/** A stored block as JSON without `changedAt` and the backup's own fields: what a backup cares about. */
function backedUpPart(block: unknown): string {
  if (!isRecord(block)) return JSON.stringify(block ?? null);
  const copy: Record<string, unknown> = { ...block };
  delete copy.changedAt;
  if (isRecord(copy.github)) {
    const github: Record<string, unknown> = { ...copy.github };
    for (const field of BACKUP_RECORD_FIELDS) delete github[field];
    copy.github = github;
  }
  return JSON.stringify(copy);
}

/** `merged` with `changedAt` set to `now` when it differs from `current` in more than the backup's own record. */
export function stampDeployChange(current: unknown, merged: Record<string, unknown>, now: Date): Record<string, unknown> {
  if (backedUpPart(current) === backedUpPart(merged)) return merged;
  return { ...merged, changedAt: now.toISOString() };
}

/**
 * GitHub's rule for a user or organisation name: letters, digits and single inner hyphens, at most 39. The one rule
 * for a stored repository's owner and for the settings' organisation and login (`publish/secrets.ts`).
 */
const GITHUB_NAME_RULE = "[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}";
export const GITHUB_NAME = new RegExp(`^${GITHUB_NAME_RULE}$`);
/** `<owner>/<name>`; GitHub refuses a repository named "." or "..". */
export const REPO = new RegExp(String.raw`^${GITHUB_NAME_RULE}/(?!\.\.?$)[A-Za-z0-9._-]{1,100}$`);
/** A full git object id (commit or blob), as git prints it: the one pattern for every stored or read commit. */
export const FULL_SHA = /^[0-9a-f]{40}$/;
export const ACCOUNT_ID = /^[0-9a-f]{32}$/;
/** A Worker's name as a `wrangler.jsonc` `name` holds it. */
const WORKER_NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,62}$/;
/** A plain address: the one rule of `@/lib/form-recipient` (the publish and the editor's status line use it too). */
const FORM_DESTINATION = PLAIN_ADDRESS_PATTERN;
/** An e-mail address, as every control-plane form checks one (the shared rule of `value-formats.ts`). */
export const OWNER_EMAIL = EMAIL_PATTERN;
/** An id or name Cloudflare gave; it starts with a letter or digit, so it is never "." or ".." inside an API path. */
export const PROVIDER_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
/** Characters that make a typed value more than a host name (a port, a path, an address, an escape). */
const NOT_IN_HOSTNAME = /[\s/\\:@?#%]/;
const BRANCH_CHARACTERS = /^[A-Za-z0-9._/-]{1,100}$/;
const NESTED_KEYS = ["github", "cloudflare"] as const;

/**
 * `value` as an ASCII host name — the form browsers and Cloudflare use — or `null` when it is not one. Capitals and
 * Greek (IDN) names are accepted: `Γιατρός.ελ` becomes `xn--…`, `Dr-A.gr` becomes `dr-a.gr`.
 */
export function asciiHostname(value: unknown): string | null {
  if (typeof value !== "string" || NOT_IN_HOSTNAME.test(value)) return null;
  try {
    const host = new URL(`https://${value}`).hostname;
    // The shared domain rule (`value-formats.ts`) takes the ASCII form; a Greek top-level domain is `xn--…`.
    return DOMAIN_PATTERN.test(host) ? host : null;
  } catch {
    return null;
  }
}

/**
 * A branch name the backup push may use: git's own rules (no "..", "//", a part starting with ".", an ending "/",
 * "." or ".lock"), and no leading "-", which a command would read as an option.
 */
function isBranchName(value: string): boolean {
  if (!BRANCH_CHARACTERS.test(value)) return false;
  if (value.startsWith("-") || value.startsWith("/") || value.endsWith("/") || value.endsWith(".") || value.endsWith(".lock")) {
    return false;
  }
  return !value.includes("..") && !value.includes("//") && !value.split("/").some((part) => part.startsWith("."));
}

function optionalBranch(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === "string" && isBranchName(value));
}

/** `undefined`/`null` pass; otherwise the value must be a string matching `pattern`. */
function optionalString(value: unknown, pattern: RegExp): boolean {
  return value === undefined || value === null || (typeof value === "string" && pattern.test(value));
}

function optionalCount(value: unknown): boolean {
  return value === undefined || value === null || (Number.isInteger(value) && (value as number) >= 0);
}

function optionalIso(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === "string" && !Number.isNaN(Date.parse(value)));
}

function isFullSha(value: unknown): boolean {
  return typeof value === "string" && FULL_SHA.test(value);
}

function isIso(value: unknown): boolean {
  return typeof value === "string" && optionalIso(value);
}

function validEngineHistoryEntry(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const verified = value.verifiedLive === true || value.verifiedLive === false || value.verifiedLive === null;
  const rolledBack = value.rolledBack === undefined || value.rolledBack === true;
  return isFullSha(value.engineSha) && isFullSha(value.siteCommit) && isIso(value.at) && verified && rolledBack;
}

function optionalEngineHistory(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  return Array.isArray(value) && value.length <= ENGINE_HISTORY_LIMIT && value.every(validEngineHistoryEntry);
}

function optionalLiveCompare(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (!isRecord(value) || typeof value.identical !== "boolean") return false;
  return isFullSha(value.sha) && isIso(value.at) && typeof value.differing === "number" && optionalCount(value.differing);
}

function validGithub(value: unknown): boolean {
  if (value === null) return true;
  if (!isRecord(value) || typeof value.repo !== "string" || !REPO.test(value.repo)) return false;
  return (
    optionalCount(value.repoId) &&
    optionalString(value.engineSha, FULL_SHA) &&
    optionalString(value.lastPublishedSha, FULL_SHA) &&
    optionalIso(value.lastPublishedAt) &&
    optionalString(value.lastPublishedContentBlob, FULL_SHA) &&
    optionalCount(value.publishedRevision) &&
    optionalString(value.directUploadFailedSha, FULL_SHA) &&
    optionalString(value.formDestination, FORM_DESTINATION) &&
    optionalBranch(value.backupBranch) &&
    optionalString(value.lastBackupSha, FULL_SHA) &&
    optionalIso(value.lastBackupAt) &&
    optionalString(value.wranglerWorkerName, WORKER_NAME) &&
    optionalEngineHistory(value.engineHistory) &&
    optionalLiveCompare(value.liveCompare)
  );
}

function validCloudflare(value: unknown): boolean {
  if (value === null) return true;
  if (!isRecord(value) || typeof value.accountId !== "string" || !ACCOUNT_ID.test(value.accountId)) return false;
  const ids = ["workerName", "subdomain", "deployTokenId", "buildsRepoConnectionId", "buildTriggerId"];
  return ids.every((key) => optionalString(value[key], PROVIDER_ID));
}

/** `value` without the retired `fields` (a copy); `null` when it is not an object. */
function withoutFields(value: unknown, fields: readonly string[]): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  const copy: Record<string, unknown> = { ...value };
  for (const field of fields) delete copy[field];
  return copy;
}

/** A nested block (`github`, `cloudflare`) without its retired fields; `undefined` when it is not an object. */
function nestedWithout(value: unknown, fields: readonly string[]): Record<string, unknown> | null | undefined {
  if (value === undefined || value === null) return null;
  return withoutFields(value, fields) ?? undefined;
}

function validUrl(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value !== "string") return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** The confirmed Turnstile hostnames in their ASCII form (none when absent); `null` when the value is not a list of host names. */
function parseTurnstileHosts(value: unknown): string[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return null;
  const hosts = value.map(asciiHostname);
  return hosts.includes(null) ? null : (hosts as string[]);
}

/**
 * `raw` (a `site.json`'s `deploy` value) as `SiteDeploy`: `null` when absent, and `null` too when it is not a
 * valid block or holds a secret — the caller decides whether that is an error (`readSiteDeploy` says so).
 * `domain` and `detachedDomains` come back in their ASCII form (`asciiHostname`), whatever form was stored.
 */
export function parseDeploy(raw: unknown): SiteDeploy | null {
  if (!isRecord(raw)) return null;
  const mode = modeOf(raw.mode);
  if (mode === null) return null;
  // The retired owner-editing fields are left out before anything is checked: an older block always loads.
  const github = nestedWithout(raw.github, ["lastEditorPublishSha"]);
  const cloudflare = nestedWithout(raw.cloudflare, ["kvNamespaceId"]);
  const typedDomain = raw.domain ?? null;
  const detached = raw.detachedDomains ?? [];
  if (github === undefined || cloudflare === undefined) return null;
  if (!validGithub(github) || !validCloudflare(cloudflare) || !validUrl(raw.url)) return null;
  const domain = typedDomain === null ? null : asciiHostname(typedDomain);
  if (typedDomain !== null && domain === null) return null;
  if (raw.offline !== undefined && typeof raw.offline !== "boolean") return null;
  if (raw.test !== undefined && typeof raw.test !== "boolean") return null;
  if (!optionalIso(raw.changedAt)) return null;
  if (!Array.isArray(detached)) return null;
  const detachedDomains = detached.map(asciiHostname);
  if (detachedDomains.includes(null)) return null;
  const turnstileHosts = parseTurnstileHosts(raw.turnstileHosts);
  if (turnstileHosts === null) return null;
  if (containsSecret(raw)) return null;
  return {
    mode,
    github: github as DeployGithub | null,
    cloudflare: cloudflare as DeployCloudflare | null,
    url: (raw.url as string | undefined) ?? null,
    domain,
    offline: raw.offline === true,
    detachedDomains: detachedDomains as string[],
    test: raw.test === true,
    ...(raw.directDeploy === true ? { directDeploy: true as const } : {}),
    ...(turnstileHosts.length > 0 ? { turnstileHosts } : {}),
    changedAt: typeof raw.changedAt === "string" ? raw.changedAt : null,
  };
}

/** `patch` applied to the stored block `current` (any shape; its unknown keys are kept). */
export function mergeDeploy(current: unknown, patch: DeployPatch): Record<string, unknown> {
  const base: Record<string, unknown> = isRecord(current) ? { ...current } : { mode: "operator" };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (key === "directDeploy" && value !== true) {
      delete base[key];
      continue;
    }
    const nested = (NESTED_KEYS as readonly string[]).includes(key);
    if (nested && value !== null && isRecord(base[key])) base[key] = { ...(base[key] as Record<string, unknown>), ...definedOnly(value) };
    else if (nested && value !== null) base[key] = definedOnly(value);
    else base[key] = Array.isArray(value) ? [...value] : value;
  }
  return base;
}

/** `value`'s fields that are not `undefined` (an absent field in a patch leaves the stored one alone). */
function definedOnly(value: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined));
}
