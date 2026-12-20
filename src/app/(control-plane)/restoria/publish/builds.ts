/**
 * Workers Builds for one site (plan 35 WP2, DESIGN §7 — it replaces §1's GitHub Actions workflow): the plain
 * description of every Workers Builds REST call the provisioning runner (WP3) and the operations (WP4) make, and
 * the reading of what Cloudflare answers. Nothing here calls the network. A caller sends a `BuildsApiCall` through
 * `cloudflareClient` (`publish/http.ts`): `client.send(call.method, call.path, call.body)` for a writing call,
 * `client.list(call.path)` or `client.get(call.path)` for a reading one, then hands the `result` to a parser here.
 *
 * How a site builds (one trigger per site, in the site's own Cloudflare account):
 * - the repository connection links the account to `<org>/<slug>` (`PUT …/builds/repos/connections`, an upsert);
 * - the trigger runs `npm run build`, then `npx wrangler deploy --message "$WORKERS_CI_COMMIT_SHA"` (skipped while
 *   the build variable `RESTORIA_OFFLINE` is `true`), from the repository root with the build cache on, for pushes
 *   to `main` only. The GitHub backup branch (WP9, `restoria-draft`) and every other branch never build or deploy;
 *   `triggersBuildingBranch` proves it;
 * - the trigger's build variables give the build its canonical address — the workers.dev one until a domain is
 *   connected (`siteBuildVariables`) — and carry `RESTORIA_OFFLINE` while the site is offline;
 * - the deploy message is the commit SHA, which rollback (WP4) matches to pick a version, and
 *   `scripts/emit-build-info.mjs` writes the same SHA to `/build-info.json`;
 * - the first build is started on purpose (`POST …/triggers/{uuid}/builds`): connecting a repository never builds
 *   by itself (docs/developer/DEVELOPER-GUIDE/ §9 item 1).
 *
 * The shapes follow Cloudflare's API reference, not a live answer. The supervised live run (h35-01) confirms:
 * whether a fresh account first needs the one-time "connect GitHub" click (then it joins the per-site human step H);
 * that a trigger needs a `build_token_uuid` (the account's Builds token, registered from the site's deploy token,
 * P3) and an `external_script_id` that is the Worker's script tag, which exists only once the Worker was uploaded;
 * and that the build shell expands `$WORKERS_CI_COMMIT_SHA` in the deploy command.
 */
import { FALLBACK_SERVER_URL_VARIABLE, PUBLIC_ORIGIN_VARIABLE } from "@/lib/build-variables";
import { ACCOUNT_ID, PROVIDER_ID, REPO } from "../lib/deploy-settings";
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { publishError } from "./errors";
import type { HttpMethod } from "./http";
import { redact, registerSecret } from "./redact";

/** The only branch that builds and deploys. */
export const PRODUCTION_BRANCH = "main";
export const BUILD_TRIGGER_NAME = "restoria-main";
export const BUILD_COMMAND = "npm run build";
/** Workers Builds' own variable holding the commit being built. */
const COMMIT_SHA_VARIABLE = "WORKERS_CI_COMMIT_SHA";
/** The build variable «Απόκρυψη από το κοινό…» sets to `true` on the trigger (WP4 `site-offline.ts`). */
export const OFFLINE_VARIABLE = "RESTORIA_OFFLINE";
/**
 * The version message is the commit SHA, so rollback can find the version of a commit. While the site is offline
 * the build still runs but nothing deploys: a push from the site's own `/admin` must not bring workers.dev back.
 */
export const DEPLOY_COMMAND = `[ "$${OFFLINE_VARIABLE}" = "true" ] || npx wrangler deploy --message "$${COMMIT_SHA_VARIABLE}"`;
const ROOT_DIRECTORY = "/";
/** How many builds a status check reads: the newest few always hold the build of the last pushed commit. */
export const RECENT_BUILDS = 10;

/** The trigger settings every site gets; `triggerChanges` compares an existing trigger with them. */
export const TRIGGER_SETTINGS = {
  trigger_name: BUILD_TRIGGER_NAME,
  build_command: BUILD_COMMAND,
  deploy_command: DEPLOY_COMMAND,
  root_directory: ROOT_DIRECTORY,
  branch_includes: [PRODUCTION_BRANCH],
  branch_excludes: [] as string[],
  path_includes: ["*"],
  path_excludes: [] as string[],
  build_caching_enabled: true,
} as const;

type TriggerSettingKey = keyof typeof TRIGGER_SETTINGS;

/** One Workers Builds call, described and not made. */
export interface BuildsApiCall {
  readonly method: HttpMethod;
  /** Relative to the Cloudflare API base, as `cloudflareClient` takes it. */
  readonly path: string;
  readonly body?: Readonly<Record<string, unknown>>;
  /** What the call is for, in English, for a plan's detail or a log. */
  readonly purpose: string;
}

const INVALID_ID_SENTENCE =
  "Ένα αναγνωριστικό του Cloudflare ή του GitHub δεν έχει τη σωστή μορφή, οπότε δεν στάλθηκε τίποτα. Ελέγξτε τα στοιχεία δημοσίευσης του ιστότοπου.";
const COMMIT_SHA = /^[0-9a-f]{7,40}$/i;

/** A commit id in its full or short form (at least 7 characters): a version's message, a build's commit. */
export function isCommitSha(value: string): boolean {
  return COMMIT_SHA.test(value);
}

/** `value` when it follows `rule`; `invalid_request` naming `field` otherwise (nothing is sent). */
function checked(value: unknown, rule: RegExp, field: string): string {
  if (typeof value === "string" && rule.test(value)) return value;
  throw new SiteError("invalid_request", 400, INVALID_ID_SENTENCE, { field });
}

function githubId(value: unknown, field: string): string {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value);
  throw new SiteError("invalid_request", 400, INVALID_ID_SENTENCE, { field });
}

function accountBase(accountId: string): string {
  return `/accounts/${checked(accountId, ACCOUNT_ID, "accountId")}`;
}

/** Cloudflare answered something this module cannot read: `provider_error`, never a guess. */
function unexpectedAnswer(what: string): SiteError {
  return publishError("provider_error", { provider: "cloudflare", reason: `unexpected ${what}` });
}

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

// ——— Repository connection ———

interface RepoConnectionParams {
  readonly accountId: string;
  /** `<org>/<slug>`. */
  readonly repo: string;
  /** GitHub's numeric ids of the organisation and of the repository (`id` of `GET /orgs/{org}`, `GET /repos/{repo}`). */
  readonly ownerId: number;
  readonly repoId: number;
}

export function repoConnectionCall(params: RepoConnectionParams): BuildsApiCall {
  const [owner, name] = checked(params.repo, REPO, "repo").split("/");
  return {
    method: "PUT",
    path: `${accountBase(params.accountId)}/builds/repos/connections`,
    body: {
      provider_type: "github",
      provider_account_id: githubId(params.ownerId, "ownerId"),
      provider_account_name: owner,
      repo_id: githubId(params.repoId, "repoId"),
      repo_name: name,
    },
    purpose: `connect ${params.repo} to Workers Builds (an upsert: re-running returns the same connection)`,
  };
}

/** The connection's uuid from the upsert's `result`. */
export function parseRepoConnection(result: unknown): string {
  const uuid = isRecord(result) ? text(result.repo_connection_uuid) : null;
  if (uuid === null || !PROVIDER_ID.test(uuid)) throw unexpectedAnswer("repository connection");
  return uuid;
}

// ——— Builds token ———

export function buildTokensCall(accountId: string): BuildsApiCall {
  return { method: "GET", path: `${accountBase(accountId)}/builds/tokens`, purpose: "list the account's Builds tokens" };
}

interface BuildTokenParams {
  readonly accountId: string;
  readonly name: string;
  /** The deploy token's value: it travels in the body only, never in `purpose`, and is registered for redaction. */
  readonly secret: string;
  /** The deploy token's id (`deployTokenId`). */
  readonly cloudflareTokenId: string;
}

export function createBuildTokenCall(params: BuildTokenParams): BuildsApiCall {
  registerSecret(params.secret);
  return {
    method: "POST",
    path: `${accountBase(params.accountId)}/builds/tokens`,
    body: {
      build_token_name: params.name,
      build_token_secret: params.secret,
      cloudflare_token_id: checked(params.cloudflareTokenId, PROVIDER_ID, "cloudflareTokenId"),
    },
    purpose: `register the deploy token "${params.name}" as the account's Builds token`,
  };
}

/** The Builds token made from the deploy token `cloudflareTokenId`, among the listed ones, or `null`. */
export function findBuildToken(tokens: readonly unknown[], cloudflareTokenId: string): string | null {
  for (const token of tokens) {
    if (!isRecord(token) || token.cloudflare_token_id !== cloudflareTokenId) continue;
    const uuid = text(token.build_token_uuid);
    if (uuid !== null && PROVIDER_ID.test(uuid)) return uuid;
  }
  return null;
}

/** The new Builds token's uuid from the create call's `result`. */
export function parseBuildToken(result: unknown): string {
  const uuid = isRecord(result) ? text(result.build_token_uuid) : null;
  if (uuid === null || !PROVIDER_ID.test(uuid)) throw unexpectedAnswer("Builds token");
  return uuid;
}

// ——— Worker script tag ———

export function workerScriptsCall(accountId: string): BuildsApiCall {
  return { method: "GET", path: `${accountBase(accountId)}/workers/scripts`, purpose: "list the account's Workers" };
}

/** The script tag Workers Builds calls `external_script_id`, of the Worker named `workerName`, or `null`. */
export function workerScriptTag(scripts: readonly unknown[], workerName: string): string | null {
  for (const script of scripts) {
    if (!isRecord(script) || script.id !== workerName) continue;
    const tag = text(script.tag);
    if (tag !== null && PROVIDER_ID.test(tag)) return tag;
  }
  return null;
}

// ——— Trigger ———

export interface BuildTrigger {
  readonly uuid: string;
  readonly name: string | null;
  readonly buildCommand: string | null;
  readonly deployCommand: string | null;
  readonly rootDirectory: string | null;
  readonly branchIncludes: readonly string[];
  readonly branchExcludes: readonly string[];
  readonly pathIncludes: readonly string[];
  readonly pathExcludes: readonly string[];
  readonly buildCachingEnabled: boolean;
  readonly repoConnectionUuid: string | null;
  readonly buildTokenUuid: string | null;
}

export function triggersCall(accountId: string, externalScriptId: string): BuildsApiCall {
  const scriptId = checked(externalScriptId, PROVIDER_ID, "externalScriptId");
  return {
    method: "GET",
    path: `${accountBase(accountId)}/builds/workers/${scriptId}/triggers`,
    purpose: "list the Worker's build triggers",
  };
}

interface TriggerParams {
  readonly accountId: string;
  readonly externalScriptId: string;
  readonly repoConnectionUuid: string;
  readonly buildTokenUuid: string;
}

export function createTriggerCall(params: TriggerParams): BuildsApiCall {
  return {
    method: "POST",
    path: `${accountBase(params.accountId)}/builds/triggers`,
    body: {
      ...TRIGGER_SETTINGS,
      external_script_id: checked(params.externalScriptId, PROVIDER_ID, "externalScriptId"),
      repo_connection_uuid: checked(params.repoConnectionUuid, PROVIDER_ID, "repoConnectionUuid"),
      build_token_uuid: checked(params.buildTokenUuid, PROVIDER_ID, "buildTokenUuid"),
    },
    purpose: `create the build trigger "${BUILD_TRIGGER_NAME}" (builds and deploys pushes to ${PRODUCTION_BRANCH} only)`,
  };
}

/** `PATCH` only the settings `triggerChanges` found different. */
export function updateTriggerCall(accountId: string, triggerUuid: string, changes: Readonly<Record<string, unknown>>): BuildsApiCall {
  const uuid = checked(triggerUuid, PROVIDER_ID, "triggerUuid");
  return {
    method: "PATCH",
    path: `${accountBase(accountId)}/builds/triggers/${uuid}`,
    body: changes,
    purpose: `bring the build trigger back to Restoria's settings (${Object.keys(changes).join(", ")})`,
  };
}

/** Remove a build trigger (the Worker's build connection); «Αφαίρεση δοκιμαστικού ιστότοπου» does it before the Worker goes. */
export function deleteTriggerCall(accountId: string, triggerUuid: string): BuildsApiCall {
  const uuid = checked(triggerUuid, PROVIDER_ID, "triggerUuid");
  return { method: "DELETE", path: `${accountBase(accountId)}/builds/triggers/${uuid}`, purpose: "remove the Worker's build trigger" };
}

/** Remove a Builds token registration (the user key behind it stays); «Υπολείμματα δοκιμαστικού λογαριασμού» does it. */
export function deleteBuildTokenCall(accountId: string, buildTokenUuid: string): BuildsApiCall {
  const uuid = checked(buildTokenUuid, PROVIDER_ID, "buildTokenUuid");
  return { method: "DELETE", path: `${accountBase(accountId)}/builds/tokens/${uuid}`, purpose: "remove a Builds token registration" };
}

/** One trigger of a trigger list or of the create call's `result`. */
export function parseTrigger(raw: unknown): BuildTrigger {
  const uuid = isRecord(raw) ? text(raw.trigger_uuid) : null;
  if (!isRecord(raw) || uuid === null || !PROVIDER_ID.test(uuid)) throw unexpectedAnswer("build trigger");
  // The list nests the connection; the create answer may carry the uuid at the top.
  const connection = isRecord(raw.repo_connection) ? raw.repo_connection : {};
  return {
    uuid,
    name: text(raw.trigger_name),
    buildCommand: text(raw.build_command),
    deployCommand: text(raw.deploy_command),
    rootDirectory: text(raw.root_directory),
    branchIncludes: textList(raw.branch_includes),
    branchExcludes: textList(raw.branch_excludes),
    pathIncludes: textList(raw.path_includes),
    pathExcludes: textList(raw.path_excludes),
    buildCachingEnabled: raw.build_caching_enabled === true,
    repoConnectionUuid: text(raw.repo_connection_uuid) ?? text(connection.repo_connection_uuid),
    buildTokenUuid: text(raw.build_token_uuid),
  };
}

export function parseTriggers(result: unknown): BuildTrigger[] {
  if (!Array.isArray(result)) throw unexpectedAnswer("build trigger list");
  return result.map(parseTrigger);
}

/** Workers Builds' branch filter: `*` stands for any run of characters, everything else is literal. */
function matchesPattern(branch: string, pattern: string): boolean {
  const escaped = pattern.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${escaped.join(".*")}$`).test(branch);
}

/** Whether a push to `branch` would start `trigger`. */
export function triggerBuildsBranch(trigger: BuildTrigger, branch: string): boolean {
  const included = trigger.branchIncludes.some((pattern) => matchesPattern(branch, pattern));
  const excluded = trigger.branchExcludes.some((pattern) => matchesPattern(branch, pattern));
  return included && !excluded;
}

/** The triggers a push to `branch` would start — for the backup branch this must be none. */
export function triggersBuildingBranch(triggers: readonly BuildTrigger[], branch: string): BuildTrigger[] {
  return triggers.filter((trigger) => triggerBuildsBranch(trigger, branch));
}

/**
 * Whether the trigger's deploy command reads `RESTORIA_OFFLINE` (Restoria's own `DEPLOY_COMMAND` does). An attached
 * site keeps the trigger it had before Restoria, often a plain `npx wrangler deploy`, which deploys while offline.
 */
export function honoursOfflineVariable(trigger: BuildTrigger): boolean {
  return trigger.deployCommand?.includes(OFFLINE_VARIABLE) === true;
}

/** The site's trigger: Restoria's by name, else one on this connection that builds `main`; `null` = create it. */
export function findSiteTrigger(triggers: readonly BuildTrigger[], repoConnectionUuid: string): BuildTrigger | null {
  const named = triggers.find((trigger) => trigger.name === BUILD_TRIGGER_NAME);
  if (named) return named;
  const onConnection = triggers.find(
    (trigger) => trigger.repoConnectionUuid === repoConnectionUuid && triggerBuildsBranch(trigger, PRODUCTION_BRANCH),
  );
  return onConnection ?? null;
}

function sameList(left: readonly string[], right: readonly string[]): boolean {
  const sortedLeft = [...left].sort();
  const sortedRight = [...right].sort();
  return sortedLeft.length === sortedRight.length && sortedLeft.every((item, index) => item === sortedRight[index]);
}

/** The trigger's current value of each Restoria setting, keyed like the API. */
function currentSettings(trigger: BuildTrigger): Record<TriggerSettingKey, unknown> {
  return {
    trigger_name: trigger.name,
    build_command: trigger.buildCommand,
    deploy_command: trigger.deployCommand,
    root_directory: trigger.rootDirectory,
    branch_includes: trigger.branchIncludes,
    branch_excludes: trigger.branchExcludes,
    path_includes: trigger.pathIncludes,
    path_excludes: trigger.pathExcludes,
    build_caching_enabled: trigger.buildCachingEnabled,
  };
}

/**
 * The settings of `trigger` that differ from `TRIGGER_SETTINGS`, with Restoria's values; `{}` = up to date. With
 * `buildTokenUuid` (the site's Builds token now), a trigger still holding another one — the deploy key was rotated,
 * so P3 registered a new token — gets it too (`build_token_uuid`), else its builds keep failing on the old one.
 */
export function triggerChanges(trigger: BuildTrigger, buildTokenUuid: string | null = null): Record<string, unknown> {
  const current = currentSettings(trigger);
  const changes: Record<string, unknown> = {};
  for (const key of Object.keys(TRIGGER_SETTINGS) as TriggerSettingKey[]) {
    const wanted = TRIGGER_SETTINGS[key];
    const have = current[key];
    const same = Array.isArray(wanted) ? sameList(have as string[], wanted) : have === wanted;
    if (!same) changes[key] = wanted;
  }
  if (buildTokenUuid !== null && trigger.buildTokenUuid !== buildTokenUuid) {
    changes.build_token_uuid = checked(buildTokenUuid, PROVIDER_ID, "buildTokenUuid");
  }
  return changes;
}

// ——— Build variables ———

/** The trigger's build variables (`RESTORIA_OFFLINE` among them). */
export function buildVariablesCall(accountId: string, triggerUuid: string): BuildsApiCall {
  const uuid = checked(triggerUuid, PROVIDER_ID, "triggerUuid");
  return { method: "GET", path: `${accountBase(accountId)}/builds/triggers/${uuid}/environment_variables`, purpose: "read the trigger's build variables" };
}

/** Set plain (not secret) build variables of the trigger, all in one call; the others are left as they are. */
export function setBuildVariablesCall(accountId: string, triggerUuid: string, variables: Readonly<Record<string, string>>): BuildsApiCall {
  const names = Object.keys(variables);
  const body = Object.fromEntries(names.map((name) => [name, { value: variables[name], is_secret: false }]));
  return {
    method: "PATCH",
    path: buildVariablesCall(accountId, triggerUuid).path,
    body,
    purpose: `set the build variable${names.length === 1 ? "" : "s"} ${names.join(", ")}`,
  };
}

/**
 * The value of one plain build variable in `buildVariablesCall`'s answer, or `null` when it is not set (or is a
 * secret, whose value Cloudflare never returns). Read as a map `{NAME: {value, is_secret}}` or a list `[{key, value}]`.
 */
export function buildVariableValue(answer: unknown, name: string): string | null {
  const entry = Array.isArray(answer)
    ? answer.find((item) => isRecord(item) && item.key === name)
    : isRecord(answer) && Object.hasOwn(answer, name) ? answer[name] : undefined;
  return isRecord(entry) && typeof entry.value === "string" ? entry.value : null;
}

/**
 * The address a provisioned site's build names in its canonicals, og:url, JSON-LD and sitemap: its connected domain
 * (`deploy.domain`), else its workers.dev address — never a domain that is only planned (test handover finding 18).
 * The one rule for the build trigger (`siteBuildVariables`) and the post-deploy SEO report.
 */
export function sitePublicOrigin(connectedDomain: string | null, siteUrl: string): string {
  return connectedDomain ? `https://${connectedDomain}` : siteUrl.replace(/\/+$/, "");
}

/**
 * The plain build variables every site's trigger carries besides `RESTORIA_OFFLINE`: the canonical address its
 * build falls back to while the site has no `identity.domain` (`src/lib/env.ts`), its workers.dev address — without
 * it the first build of a blank or starter site stops at "no identity.domain set" — and the address its build uses
 * over `identity.domain` (`sitePublicOrigin`).
 */
export function siteBuildVariables(siteUrl: string, connectedDomain: string | null): Record<string, string> {
  return { [FALLBACK_SERVER_URL_VARIABLE]: siteUrl, [PUBLIC_ORIGIN_VARIABLE]: sitePublicOrigin(connectedDomain, siteUrl) };
}

/**
 * `siteBuildVariables` for a build on this computer (the direct road, an upgrade's builds): the same two a trigger
 * gets, from the site's record; none while the site has no address yet.
 */
export function localBuildVariables(deploy: { readonly url: string | null; readonly domain: string | null }): Record<string, string> {
  return deploy.url ? siteBuildVariables(deploy.url, deploy.domain) : {};
}

/** The variables of `wanted` that `buildVariablesCall`'s answer does not hold with that value; `{}` = up to date. */
export function buildVariableChanges(answer: unknown, wanted: Readonly<Record<string, string>>): Record<string, string> {
  const changes: Record<string, string> = {};
  for (const [name, value] of Object.entries(wanted)) {
    if (buildVariableValue(answer, name) !== value) changes[name] = value;
  }
  return changes;
}

// ——— Builds ———

/** queued → building → succeeded | failed | cancelled; `unknown` for a status this engine does not know. */
export type BuildState = "queued" | "building" | "succeeded" | "failed" | "cancelled" | "unknown";

export interface BuildSummary {
  readonly uuid: string;
  readonly state: BuildState;
  /** The commit built, as Cloudflare reports it. */
  readonly commitSha: string | null;
  readonly branch: string | null;
  readonly createdOn: string | null;
  readonly stoppedOn: string | null;
}

/** Start a build of `main` (its newest commit, or `commitSha`): the first build after the trigger exists. */
export function startBuildCall(accountId: string, triggerUuid: string, commitSha?: string): BuildsApiCall {
  const uuid = checked(triggerUuid, PROVIDER_ID, "triggerUuid");
  const body: Record<string, unknown> = { branch: PRODUCTION_BRANCH };
  if (commitSha !== undefined) body.commit_hash = checked(commitSha, COMMIT_SHA, "commitSha");
  return {
    method: "POST",
    path: `${accountBase(accountId)}/builds/triggers/${uuid}/builds`,
    body,
    purpose: `build and deploy ${PRODUCTION_BRANCH} now`,
  };
}

/** The newest `RECENT_BUILDS` builds of the Worker (read with `client.get`, not `list`: older pages are history). */
export function recentBuildsCall(accountId: string, externalScriptId: string): BuildsApiCall {
  const scriptId = checked(externalScriptId, PROVIDER_ID, "externalScriptId");
  return {
    method: "GET",
    path: `${accountBase(accountId)}/builds/workers/${scriptId}/builds?page=1&per_page=${RECENT_BUILDS}`,
    purpose: "read the Worker's newest builds",
  };
}

// Maps, not object literals: a status such as "constructor" must not find an inherited property.
const RUNNING_STATES: ReadonlyMap<string, BuildState> = new Map<string, BuildState>([
  ["queued", "queued"],
  ["initializing", "building"],
  ["running", "building"],
]);

const OUTCOME_STATES: ReadonlyMap<string, BuildState> = new Map<string, BuildState>([
  ["success", "succeeded"],
  ["fail", "failed"],
  ["failure", "failed"],
  ["terminated", "failed"],
  ["cancelled", "cancelled"],
  ["canceled", "cancelled"],
  ["skipped", "cancelled"],
]);

function buildState(status: string | null, outcome: string | null): BuildState {
  if (status === "stopped") return OUTCOME_STATES.get(outcome ?? "") ?? "unknown";
  return RUNNING_STATES.get(status ?? "") ?? "unknown";
}

/** One build of a build list, of a single-build read or of the start call's `result`. */
export function parseBuild(raw: unknown): BuildSummary {
  const uuid = isRecord(raw) ? text(raw.build_uuid) : null;
  if (!isRecord(raw) || uuid === null || !PROVIDER_ID.test(uuid)) throw unexpectedAnswer("build");
  const metadata = isRecord(raw.build_trigger_metadata) ? raw.build_trigger_metadata : {};
  return {
    uuid,
    state: buildState(text(raw.status), text(raw.build_outcome)),
    commitSha: text(metadata.commit_hash),
    branch: text(metadata.branch),
    createdOn: text(raw.created_on),
    stoppedOn: text(raw.stopped_on),
  };
}

export function parseBuilds(result: unknown): BuildSummary[] {
  if (!Array.isArray(result)) throw unexpectedAnswer("build list");
  return result.map(parseBuild);
}

/** Whether two commit ids name the same commit: equal, or one is a prefix (at least 7 characters) of the other. */
export function sameCommit(left: string | null, right: string | null): boolean {
  if (left === null || right === null || !COMMIT_SHA.test(left) || !COMMIT_SHA.test(right)) return false;
  const a = left.toLowerCase();
  const b = right.toLowerCase();
  return a.startsWith(b) || b.startsWith(a);
}

function newestFirst(builds: readonly BuildSummary[]): BuildSummary[] {
  // ISO times sort as text; a build without a time goes last.
  return [...builds].sort((a, b) => (b.createdOn ?? "").localeCompare(a.createdOn ?? ""));
}

export function newestBuild(builds: readonly BuildSummary[]): BuildSummary | null {
  return newestFirst(builds)[0] ?? null;
}

/** The newest build of `commitSha`, or `null` when none of `builds` built it (yet). */
export function buildForCommit(builds: readonly BuildSummary[], commitSha: string): BuildSummary | null {
  return newestFirst(builds).find((build) => sameCommit(build.commitSha, commitSha)) ?? null;
}

/** Whether the build is still going (status checks poll only then). */
export function isBuildRunning(build: BuildSummary): boolean {
  return build.state === "queued" || build.state === "building";
}

/** Whether the build ended without deploying (failed or stopped). */
export function isBuildFailed(build: BuildSummary): boolean {
  return build.state === "failed" || build.state === "cancelled";
}

/** What a run that waits for a build knows about it: the build it started, the commit, when the wait began. */
export interface RunBuild {
  /** The build the run started itself, when Cloudflare named it; `null` when a push started it. */
  readonly buildUuid: string | null;
  readonly commitSha: string;
  /** Builds created before this time (ms) belong to earlier runs. */
  readonly since: number;
}

/**
 * The build `run` waits for, or `null` while it is not listed: the one it started; else the newest build of its
 * commit created since `run.since`; else, when Cloudflare does not report the commit, the newest created since then.
 */
export function buildOfRun(builds: readonly BuildSummary[], run: RunBuild): BuildSummary | null {
  if (run.buildUuid !== null) return builds.find((build) => build.uuid === run.buildUuid) ?? null;
  // A build without a time is never taken: it could be an older run's failure.
  const recent = builds.filter((build) => Date.parse(build.createdOn ?? "") >= run.since);
  return buildForCommit(recent, run.commitSha) ?? newestBuild(recent.filter((build) => build.commitSha === null));
}

// ——— Why a build failed ———

/** The marker Cloudflare puts before its reason in a failed build's log. */
const FAILED_MARK = "Failed:";
/** The reason is shown in a step's text: a long log line is cut. */
const MAX_REASON_LENGTH = 300;
/** Cloudflare's reason when the trigger's Builds token no longer works (the deploy key was deleted or rolled). */
const BUILD_TOKEN_REFUSED = /build token.*(deleted|rolled)/i;

/** The first page of a build's log: it holds the reason of a build that fails early, such as a refused build token. */
export function buildLogsCall(accountId: string, buildUuid: string): BuildsApiCall {
  const uuid = checked(buildUuid, PROVIDER_ID, "buildUuid");
  return { method: "GET", path: `${accountBase(accountId)}/builds/builds/${uuid}/logs`, purpose: "read a build's log" };
}

/** The text of one log line: `[time, text]`, or a plain string or `{message}` (an answer this engine did not expect). */
export function logLineText(line: unknown): string | null {
  if (typeof line === "string") return line;
  if (Array.isArray(line)) return text(line[1]);
  return isRecord(line) ? text(line.message) : null;
}

/** Cloudflare's reason in `buildLogsCall`'s answer: its last «Failed: …» line, shortened and redacted; `null` if none. */
export function buildFailureReason(answer: unknown): string | null {
  const lines = isRecord(answer) && Array.isArray(answer.lines) ? answer.lines : [];
  const texts = lines.map(logLineText).filter((line): line is string => line !== null);
  const failedLine = texts.reverse().find((line) => line.includes(FAILED_MARK));
  if (failedLine === undefined) return null;
  const reason = failedLine.slice(failedLine.indexOf(FAILED_MARK)).trim();
  const shortened = reason.length > MAX_REASON_LENGTH ? `${reason.slice(0, MAX_REASON_LENGTH - 1)}…` : reason;
  return redact(shortened);
}

/** Whether Cloudflare's reason says the trigger's Builds token was refused. */
export function isBuildTokenRefusal(reason: string): boolean {
  return BUILD_TOKEN_REFUSED.test(reason);
}

/** The build's page in the Cloudflare dashboard, with its whole log. */
export function buildPageUrl(accountId: string, workerName: string, buildUuid: string): string {
  const worker = encodeURIComponent(workerName);
  return `https://dash.cloudflare.com/${accountId}/workers/services/view/${worker}/production/builds/${encodeURIComponent(buildUuid)}`;
}
