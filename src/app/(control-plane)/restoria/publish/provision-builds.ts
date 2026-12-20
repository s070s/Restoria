/**
 * The Workers Builds calls the provisioning runner (WP3) and the operations (WP4) make (plan 35, DESIGN §7: builds
 * run on Workers Builds in the site's own Cloudflare account): the Worker the builds deploy to, the account's
 * build token, the repository connection, the build trigger for `main` (and bringing it back to Restoria's
 * settings), its build variables («Απόκρυψη από το κοινό…») and a manual build (the first one, «Νέα κατασκευή»).
 *
 * WP2's `builds.ts` is the one source of every Workers Builds request shape and answer reading; this module only
 * sends its described calls through the caller's client. Creating the empty Worker is the one call `builds.ts`
 * does not describe (it is a Workers call, not a Builds call). The exact answer shapes are confirmed in the
 * supervised live run h35-01.
 *
 * Every function takes the caller's client, so a dry run passes a `readOnly` client and can only use the
 * `find…` functions (GET calls).
 */
import { PROVIDER_ID } from "../lib/deploy-settings";
import { isRecord } from "../lib/is-record";
import {
  buildFailureReason,
  buildLogsCall,
  buildTokensCall,
  buildVariableChanges,
  buildVariablesCall,
  buildVariableValue,
  createBuildTokenCall,
  createTriggerCall,
  deleteTriggerCall,
  findBuildToken as findBuildTokenIn,
  findSiteTrigger,
  isBuildRunning,
  newestBuild,
  parseBuilds,
  parseBuildToken,
  parseRepoConnection,
  parseTrigger,
  parseTriggers,
  PRODUCTION_BRANCH,
  recentBuildsCall,
  repoConnectionCall,
  setBuildVariablesCall,
  startBuildCall,
  triggersBuildingBranch,
  triggerChanges,
  triggersCall,
  updateTriggerCall,
  workerScriptsCall,
  workerScriptTag,
  type BuildsApiCall,
  type BuildSummary,
  type BuildTrigger,
} from "./builds";
import type { CloudflareClient } from "./http";
import { deleteWorkerScript } from "./workers-api";

/** Send a described writing call; its `result`. */
function sendCall<T>(cf: CloudflareClient, call: BuildsApiCall): Promise<T> {
  // Only writing calls come here; a GET is read with `get`/`getOrNull`.
  return cf.send<T>(call.method as Exclude<BuildsApiCall["method"], "GET">, call.path, call.body);
}

/** Remove the Worker's build triggers, then the Worker itself (test sites and an old test's leftovers only). */
export async function deleteWorkerWithTriggers(cf: CloudflareClient, accountId: string, workerName: string): Promise<void> {
  for (const trigger of await listWorkerTriggers(cf, accountId, workerName)) await sendCall(cf, deleteTriggerCall(accountId, trigger.uuid));
  await deleteWorkerScript(cf, accountId, workerName);
}

/**
 * A Worker `createWorker` made has no code until its first build, and the scripts list leaves such a Worker out:
 * a run resumed after a stop at the repository connection found none and created it again (Cloudflare: 409, found
 * in the task-7 test handover). The Workers API answers it by name; `null` when there is none.
 */
async function findWorkerWithoutCode(cf: CloudflareClient, accountId: string, workerName: string): Promise<string | null> {
  const worker = await cf.getOrNull<{ id?: string; tag?: string } | null>(
    `/accounts/${accountId}/workers/workers/${encodeURIComponent(workerName)}`,
  );
  return worker?.tag ?? worker?.id ?? null;
}

/** The Worker's id for the Builds API (its script tag), or `null` when the account has no Worker by that name. */
export async function findWorkerTag(cf: CloudflareClient, accountId: string, workerName: string): Promise<string | null> {
  const scripts = await cf.get<unknown[] | null>(workerScriptsCall(accountId).path);
  const tag = workerScriptTag(scripts ?? [], workerName);
  if (tag) return tag;
  return findWorkerWithoutCode(cf, accountId, workerName);
}

/** Create an empty Worker (no code yet: the first build deploys it); its id is the tag the Builds API wants. */
export async function createWorker(cf: CloudflareClient, accountId: string, workerName: string): Promise<string> {
  const created = await cf.send<{ id?: string; tag?: string }>("POST", `/accounts/${accountId}/workers/workers`, { name: workerName });
  return created?.tag ?? created?.id ?? workerName;
}

/** The build token registered for the API token `tokenId`, or `null`. */
export async function findBuildToken(cf: CloudflareClient, accountId: string, tokenId: string): Promise<string | null> {
  const tokens = await cf.get<unknown[] | null>(buildTokensCall(accountId).path);
  return findBuildTokenIn(tokens ?? [], tokenId);
}

/** Register an account API token as the account's build token (its value travels once, never stored). */
export async function createBuildToken(
  cf: CloudflareClient,
  accountId: string,
  input: { readonly name: string; readonly tokenId: string; readonly tokenValue: string },
): Promise<string> {
  const call = createBuildTokenCall({ accountId, name: input.name, secret: input.tokenValue, cloudflareTokenId: input.tokenId });
  return parseBuildToken(await sendCall<unknown>(cf, call));
}

/**
 * Connect the GitHub repository to the account's builds (an upsert: calling it again answers the same
 * connection). Needs the Cloudflare GitHub App on the organisation; when it is missing Cloudflare refuses.
 */
export async function connectRepository(
  cf: CloudflareClient,
  accountId: string,
  repo: { readonly ownerId: number; readonly owner: string; readonly id: number; readonly name: string },
): Promise<string> {
  const call = repoConnectionCall({ accountId, repo: `${repo.owner}/${repo.name}`, ownerId: repo.ownerId, repoId: repo.id });
  return parseRepoConnection(await sendCall<unknown>(cf, call));
}

/** The Worker's trigger that builds `main` (Restoria's by name first), or `null`. The only branch that builds and
 *  deploys is `main`: the GitHub backup branch (WP9) never does. */
export async function findBuildTrigger(cf: CloudflareClient, accountId: string, workerTag: string): Promise<BuildTrigger | null> {
  const answer = await cf.getOrNull<unknown[] | null>(triggersCall(accountId, workerTag).path);
  const triggers = parseTriggers(answer ?? []);
  // No connection id here: a trigger by Restoria's name, else any trigger of this Worker that builds `main`.
  return findSiteTrigger(triggers, "") ?? triggersBuildingBranch(triggers, PRODUCTION_BRANCH)[0] ?? null;
}

/** Every build trigger of the Worker `workerName`: none when the account has no Worker by that name. GET only. */
export async function listWorkerTriggers(cf: CloudflareClient, accountId: string, workerName: string): Promise<BuildTrigger[]> {
  const tag = await findWorkerTag(cf, accountId, workerName);
  if (!tag) return [];
  const answer = await cf.getOrNull<unknown[] | null>(triggersCall(accountId, tag).path);
  return parseTriggers(answer ?? []);
}

/**
 * Bring an existing trigger back to Restoria's settings (`TRIGGER_SETTINGS`): one created before a settings change,
 * or edited in the dashboard, keeps its old deploy command until it is patched; one made before the deploy key was
 * rotated keeps the old Builds token until it gets `buildTokenUuid`. `true` when it was patched.
 */
export async function patchBuildTrigger(cf: CloudflareClient, accountId: string, trigger: BuildTrigger, buildTokenUuid: string | null = null): Promise<boolean> {
  const changes = triggerChanges(trigger, buildTokenUuid);
  if (Object.keys(changes).length === 0) return false;
  await sendCall<unknown>(cf, updateTriggerCall(accountId, trigger.uuid, changes));
  return true;
}

/** The trigger that builds and deploys every push to `main`, with the build cache on (WP2's `TRIGGER_SETTINGS`). */
export async function createBuildTrigger(
  cf: CloudflareClient,
  accountId: string,
  input: { readonly workerTag: string; readonly repoConnectionId: string; readonly buildTokenUuid: string },
): Promise<string> {
  const call = createTriggerCall({
    accountId,
    externalScriptId: input.workerTag,
    repoConnectionUuid: input.repoConnectionId,
    buildTokenUuid: input.buildTokenUuid,
  });
  return parseTrigger(await sendCall<unknown>(cf, call)).uuid;
}

/** The value of one plain build variable of the trigger (`RESTORIA_OFFLINE`), or `null` when it is not set. */
export async function readBuildVariable(cf: CloudflareClient, accountId: string, triggerId: string, name: string): Promise<string | null> {
  return buildVariableValue(await cf.get<unknown>(buildVariablesCall(accountId, triggerId).path), name);
}

/** The variables of `wanted` the trigger lacks or holds with another value (GET only, so a dry run may ask). */
export async function buildVariablesToSet(
  cf: CloudflareClient,
  accountId: string,
  triggerId: string,
  wanted: Readonly<Record<string, string>>,
): Promise<Record<string, string>> {
  return buildVariableChanges(await cf.get<unknown>(buildVariablesCall(accountId, triggerId).path), wanted);
}

/** Give the trigger every variable of `wanted` (only the ones that differ are sent, in one call); the names set. */
export async function syncBuildVariables(
  cf: CloudflareClient,
  accountId: string,
  triggerId: string,
  wanted: Readonly<Record<string, string>>,
): Promise<string[]> {
  const changes = await buildVariablesToSet(cf, accountId, triggerId, wanted);
  const names = Object.keys(changes);
  if (names.length > 0) await sendCall<unknown>(cf, setBuildVariablesCall(accountId, triggerId, changes));
  return names;
}

/** Worker tags already looked up, by `<account>/<worker>`: a Worker's tag never changes, so a status check does not
 *  list every Worker of the account each time. A deleted and re-created Worker answers 404 and is looked up again. */
const knownWorkerTags = new Map<string, string>();

/** The Worker's newest builds (none when Workers Builds does not know the Worker yet). GET only. */
export async function recentBuilds(cf: CloudflareClient, accountId: string, workerName: string): Promise<BuildSummary[]> {
  const key = `${accountId}/${workerName}`;
  const knownTag = knownWorkerTags.get(key);
  if (knownTag) {
    const answer = await cf.getOrNull<unknown[] | null>(recentBuildsCall(accountId, knownTag).path);
    if (answer !== null) return parseBuilds(answer);
    knownWorkerTags.delete(key);
  }
  const tag = await findWorkerTag(cf, accountId, workerName);
  if (!tag) return [];
  knownWorkerTags.set(key, tag);
  return parseBuilds((await cf.get<unknown[] | null>(recentBuildsCall(accountId, tag).path)) ?? []);
}

/** Whether the Worker's newest build is queued or running: it will deploy when it ends. GET only. */
export async function isBuildInProgress(cf: CloudflareClient, accountId: string, workerName: string): Promise<boolean> {
  const newest = newestBuild(await recentBuilds(cf, accountId, workerName));
  return newest !== null && isBuildRunning(newest);
}

/**
 * Start a build of `main` now (the first build, a resumed run's, the row's retry («Νέα κατασκευή») or the publish window's «Νέα κατασκευή»): of `commitSha` when given
 * (the published commit, so a retry builds exactly what was published and needs no empty commit), else of `main`'s
 * newest commit. The new build's uuid, or `null` when the answer does not name it (only the early news of its failure
 * is lost then).
 */
export async function startBuild(cf: CloudflareClient, accountId: string, triggerId: string, commitSha?: string): Promise<string | null> {
  const answer = await sendCall<unknown>(cf, startBuildCall(accountId, triggerId, commitSha));
  const uuid = isRecord(answer) ? answer.build_uuid : null;
  return typeof uuid === "string" && PROVIDER_ID.test(uuid) ? uuid : null;
}

/** Cloudflare's reason a build failed, from its log; `null` when the log has none or cannot be read. GET only. */
export async function readBuildFailureReason(cf: CloudflareClient, accountId: string, buildUuid: string): Promise<string | null> {
  try {
    return buildFailureReason(await cf.getOrNull<unknown>(buildLogsCall(accountId, buildUuid).path));
  } catch {
    // The reason only helps: the link to the build's page says it too.
    return null;
  }
}
