import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import {
  BUILD_TRIGGER_NAME,
  TRIGGER_SETTINGS,
  buildVariablesCall,
  buildVariableValue,
  buildFailureReason,
  buildForCommit,
  buildLogsCall,
  buildOfRun,
  buildPageUrl,
  buildTokensCall,
  createBuildTokenCall,
  createTriggerCall,
  findBuildToken,
  findSiteTrigger,
  isBuildFailed,
  isBuildRunning,
  isBuildTokenRefusal,
  newestBuild,
  parseBuild,
  parseBuildToken,
  parseBuilds,
  parseRepoConnection,
  parseTrigger,
  parseTriggers,
  recentBuildsCall,
  repoConnectionCall,
  sameCommit,
  setBuildVariablesCall,
  startBuildCall,
  triggerBuildsBranch,
  triggerChanges,
  triggersBuildingBranch,
  triggersCall,
  updateTriggerCall,
  workerScriptTag,
  workerScriptsCall,
  type BuildsApiCall,
} from "./builds";
import { CLOUDFLARE_API_BASE, cloudflareClient, type HttpFetch } from "./http";
import { redact } from "./redact";

/**
 * Workers Builds requests and answers (plan 35 WP2, DESIGN §7). The calls go through the real `cloudflareClient`
 * against a fake `fetch` that answers with envelopes shaped like Cloudflare's API reference — no real network call
 * is ever made.
 */

const ACCOUNT = "c0ffee00c0ffee00c0ffee00c0ffee00";
const TOKEN = "cf-builds-test-token-0123456789abcdef";
const SCRIPT_TAG = "8ee2a1d9e4b84a3c9f0e1d2c3b4a5f60";
const CONNECTION = "0f6e3c2a-5b7d-4e1f-8a9b-1c2d3e4f5a6b";
const TRIGGER = "7d9a2b1c-3e4f-4a5b-9c8d-0e1f2a3b4c5d";
const BUILD_TOKEN = "3a4b5c6d-7e8f-4a1b-8c2d-9e0f1a2b3c4d";
const SHA_OLD = "1".repeat(40);
const SHA_NEW = "2".repeat(40);
const BACKUP_BRANCH = "restoria-draft";

interface Recorded {
  url: string;
  method: string;
  body: unknown;
}

function envelope(result: unknown): Response {
  const body = { success: true, errors: [], messages: [], result };
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

/** A fake `fetch` answering each call with the next scripted result, recording method, URL and body. */
function scripted(results: unknown[]): { fetch: HttpFetch; calls: Recorded[] } {
  const calls: Recorded[] = [];
  const fetch: HttpFetch = async (url, init) => {
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ url, method: init.method ?? "GET", body });
    if (results.length === 0) throw new Error(`unexpected call ${url}`);
    return envelope(results.shift());
  };
  return { fetch, calls };
}

function refusal(run: () => unknown): SiteError {
  try {
    run();
  } catch (err) {
    assert.ok(err instanceof SiteError, `expected a SiteError, got ${String(err)}`);
    return err;
  }
  assert.fail("expected a refusal");
}

function send<T>(client: ReturnType<typeof cloudflareClient>, call: BuildsApiCall): Promise<T> {
  assert.notEqual(call.method, "GET");
  return client.send<T>(call.method as Exclude<BuildsApiCall["method"], "GET">, call.path, call.body);
}

// Shaped like a trigger of `GET …/builds/workers/{script}/triggers`.
function triggerAnswer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    trigger_uuid: TRIGGER,
    trigger_name: BUILD_TRIGGER_NAME,
    external_script_id: SCRIPT_TAG,
    build_command: "npm run build",
    deploy_command: '[ "$RESTORIA_OFFLINE" = "true" ] || npx wrangler deploy --message "$WORKERS_CI_COMMIT_SHA"',
    root_directory: "/",
    branch_includes: ["main"],
    branch_excludes: [],
    path_includes: ["*"],
    path_excludes: [],
    build_caching_enabled: true,
    build_token_uuid: BUILD_TOKEN,
    repo_connection: { repo_connection_uuid: CONNECTION, repo_name: "dr-dokimi-35", provider_type: "github" },
    created_on: "2026-10-03T09:00:00.000Z",
    modified_on: "2026-10-03T09:00:00.000Z",
    ...overrides,
  };
}

// Shaped like a build of `GET …/builds/workers/{script}/builds`.
function buildAnswer(uuid: string, status: string, outcome: string | null, sha: string, createdOn: string): Record<string, unknown> {
  return {
    build_uuid: uuid,
    status,
    build_outcome: outcome,
    created_on: createdOn,
    stopped_on: status === "stopped" ? createdOn : null,
    trigger: { trigger_uuid: TRIGGER, trigger_name: BUILD_TRIGGER_NAME },
    build_trigger_metadata: {
      build_trigger_source: "push_event",
      branch: "main",
      commit_hash: sha,
      commit_message: "content: publish",
      provider_type: "github",
      repo_name: "dr-dokimi-35",
    },
  };
}

test("first-time setup: connection upsert, empty trigger list, trigger create — one request each, the right shape", async () => {
  const { fetch, calls } = scripted([
    { repo_connection_uuid: CONNECTION, provider_type: "github", repo_name: "dr-dokimi-35" },
    [],
    triggerAnswer(),
  ]);
  const client = cloudflareClient({ token: TOKEN, fetch });

  const connectionCall = repoConnectionCall({ accountId: ACCOUNT, repo: "RestoriaTest03Oct/dr-dokimi-35", ownerId: 190001, repoId: 880001 });
  const connection = parseRepoConnection(await send(client, connectionCall));
  assert.equal(connection, CONNECTION);

  const triggers = parseTriggers(await client.list(triggersCall(ACCOUNT, SCRIPT_TAG).path));
  assert.equal(findSiteTrigger(triggers, connection), null);

  const created = parseTrigger(
    await send(client, createTriggerCall({ accountId: ACCOUNT, externalScriptId: SCRIPT_TAG, repoConnectionUuid: connection, buildTokenUuid: BUILD_TOKEN })),
  );
  assert.equal(created.uuid, TRIGGER);
  assert.deepEqual(triggerChanges(created), {});

  assert.deepEqual(
    calls.map((call) => `${call.method} ${call.url.replace(CLOUDFLARE_API_BASE, "").split("?")[0]}`),
    [
      `PUT /accounts/${ACCOUNT}/builds/repos/connections`,
      `GET /accounts/${ACCOUNT}/builds/workers/${SCRIPT_TAG}/triggers`,
      `POST /accounts/${ACCOUNT}/builds/triggers`,
    ],
  );
  assert.deepEqual(calls[0].body, {
    provider_type: "github",
    provider_account_id: "190001",
    provider_account_name: "RestoriaTest03Oct",
    repo_id: "880001",
    repo_name: "dr-dokimi-35",
  });
  assert.deepEqual(calls[2].body, {
    ...TRIGGER_SETTINGS,
    external_script_id: SCRIPT_TAG,
    repo_connection_uuid: CONNECTION,
    build_token_uuid: BUILD_TOKEN,
  });
});

test("the trigger builds main with the SHA as the deploy message, from the root, with the build cache on", () => {
  assert.equal(TRIGGER_SETTINGS.build_command, "npm run build");
  assert.equal(TRIGGER_SETTINGS.deploy_command, '[ "$RESTORIA_OFFLINE" = "true" ] || npx wrangler deploy --message "$WORKERS_CI_COMMIT_SHA"');
  assert.equal(TRIGGER_SETTINGS.root_directory, "/");
  assert.deepEqual(TRIGGER_SETTINGS.branch_includes, ["main"]);
  assert.equal(TRIGGER_SETTINGS.build_caching_enabled, true);
});

test("the backup branch never builds: Restoria's trigger skips it, a dashboard preview trigger is caught", () => {
  const ours = parseTrigger(triggerAnswer());
  assert.equal(triggerBuildsBranch(ours, "main"), true);
  assert.equal(triggerBuildsBranch(ours, BACKUP_BRANCH), false);
  assert.equal(triggerBuildsBranch(ours, "main-old"), false);

  // The dashboard's "non-production branch builds" trigger: every branch but main.
  const preview = parseTrigger(
    triggerAnswer({ trigger_uuid: "preview-1", trigger_name: "Preview", branch_includes: ["*"], branch_excludes: ["main"] }),
  );
  assert.deepEqual(triggersBuildingBranch([ours, preview], BACKUP_BRANCH).map((t) => t.uuid), ["preview-1"]);
  assert.deepEqual(triggersBuildingBranch([ours, preview], "main").map((t) => t.uuid), [TRIGGER]);

  const draftOnly = parseTrigger(triggerAnswer({ branch_includes: ["restoria-*"], branch_excludes: [] }));
  assert.equal(triggerBuildsBranch(draftOnly, BACKUP_BRANCH), true);
  // A dot in a pattern is literal, not "any character".
  const literal = parseTrigger(triggerAnswer({ branch_includes: ["v1.0"] }));
  assert.equal(triggerBuildsBranch(literal, "v1x0"), false);
});

test("a re-run finds the existing trigger (by name, else by connection on main) and patches only what drifted", async () => {
  const drifted = parseTrigger(
    triggerAnswer({
      trigger_name: "Deploy default branch",
      deploy_command: "npx wrangler deploy",
      branch_includes: ["main", "restoria-draft"],
      build_caching_enabled: false,
      path_includes: ["*"],
    }),
  );
  assert.equal(findSiteTrigger([drifted], CONNECTION), drifted);
  assert.equal(findSiteTrigger([drifted], "another-connection"), null);
  const named = parseTrigger(triggerAnswer({ trigger_uuid: "named-1", repo_connection: null }));
  assert.equal(findSiteTrigger([drifted, named], "another-connection"), named);

  const changes = triggerChanges(drifted);
  assert.deepEqual(changes, {
    trigger_name: BUILD_TRIGGER_NAME,
    deploy_command: TRIGGER_SETTINGS.deploy_command,
    branch_includes: ["main"],
    build_caching_enabled: true,
  });
  // An up-to-date trigger needs no change, and a list in another order is the same list.
  assert.deepEqual(triggerChanges(parseTrigger(triggerAnswer())), {});
  const reordered = parseTrigger(triggerAnswer({ branch_excludes: ["b", "a"] }));
  assert.deepEqual(triggerChanges(reordered), { branch_excludes: [] });

  const { fetch, calls } = scripted([triggerAnswer()]);
  const client = cloudflareClient({ token: TOKEN, fetch });
  const patched = parseTrigger(await send(client, updateTriggerCall(ACCOUNT, drifted.uuid, changes)));
  assert.deepEqual(triggerChanges(patched), {});
  assert.equal(calls[0].method, "PATCH");
  assert.equal(calls[0].url, `${CLOUDFLARE_API_BASE}/accounts/${ACCOUNT}/builds/triggers/${TRIGGER}`);
  assert.deepEqual(calls[0].body, changes);
});

test("the first build starts main (optionally one commit) and answers a queued build", async () => {
  const { fetch, calls } = scripted([buildAnswer("b-1", "queued", null, SHA_NEW, "2026-10-03T09:01:00.000Z")]);
  const client = cloudflareClient({ token: TOKEN, fetch });
  const build = parseBuild(await send(client, startBuildCall(ACCOUNT, TRIGGER, SHA_NEW)));
  assert.equal(calls[0].url, `${CLOUDFLARE_API_BASE}/accounts/${ACCOUNT}/builds/triggers/${TRIGGER}/builds`);
  assert.deepEqual(calls[0].body, { branch: "main", commit_hash: SHA_NEW });
  assert.equal(build.state, "queued");
  assert.equal(isBuildRunning(build), true);
  assert.deepEqual(startBuildCall(ACCOUNT, TRIGGER).body, { branch: "main" });
});

test("the newest builds: read with one GET, the build of a commit found, states mapped", async () => {
  const { fetch, calls } = scripted([
    [
      buildAnswer("b-3", "running", null, SHA_NEW, "2026-10-03T10:00:00.000Z"),
      buildAnswer("b-1", "stopped", "success", SHA_OLD, "2026-10-02T10:00:00.000Z"),
      buildAnswer("b-2", "stopped", "fail", SHA_NEW, "2026-10-03T09:00:00.000Z"),
    ],
  ]);
  const client = cloudflareClient({ token: TOKEN, fetch, readOnly: true });
  const builds = parseBuilds(await client.get(recentBuildsCall(ACCOUNT, SCRIPT_TAG).path));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${CLOUDFLARE_API_BASE}/accounts/${ACCOUNT}/builds/workers/${SCRIPT_TAG}/builds?page=1&per_page=10`);

  assert.equal(newestBuild(builds)?.uuid, "b-3");
  assert.equal(buildForCommit(builds, SHA_NEW)?.uuid, "b-3");
  assert.equal(buildForCommit(builds, SHA_OLD.slice(0, 7))?.state, "succeeded");
  assert.equal(buildForCommit(builds, "3".repeat(40)), null);
  assert.equal(builds.find((b) => b.uuid === "b-2")?.state, "failed");
  assert.equal(newestBuild([]), null);
});

test("build variables: one path for reading and setting, read as a map or a list, a secret never read", () => {
  assert.equal(buildVariablesCall(ACCOUNT, TRIGGER).path, `/accounts/${ACCOUNT}/builds/triggers/${TRIGGER}/environment_variables`);
  assert.equal(buildVariableValue({ RESTORIA_OFFLINE: { value: "true", is_secret: false } }, "RESTORIA_OFFLINE"), "true");
  assert.equal(buildVariableValue([{ key: "RESTORIA_OFFLINE", value: "false" }], "RESTORIA_OFFLINE"), "false");
  assert.equal(buildVariableValue({ RESTORIA_OFFLINE: { is_secret: true } }, "RESTORIA_OFFLINE"), null);
  assert.equal(buildVariableValue({ toString: { value: "x" } }, "constructor"), null);
  assert.equal(buildVariableValue(null, "RESTORIA_OFFLINE"), null);
  // Several variables go in one PATCH, never one call each.
  const several = setBuildVariablesCall(ACCOUNT, TRIGGER, { RESTORIA_FALLBACK_SERVER_URL: "https://dr-a.x.workers.dev", RESTORIA_OFFLINE: "false" });
  assert.equal(several.method, "PATCH");
  assert.equal(several.path, buildVariablesCall(ACCOUNT, TRIGGER).path);
  assert.deepEqual(several.body, {
    RESTORIA_FALLBACK_SERVER_URL: { value: "https://dr-a.x.workers.dev", is_secret: false },
    RESTORIA_OFFLINE: { value: "false", is_secret: false },
  });
});

test("every build status and outcome maps to one state; an unknown one is 'unknown', never a guess", () => {
  const state = (status: string, outcome: string | null) => parseBuild(buildAnswer("b", status, outcome, SHA_NEW, "x")).state;
  assert.equal(state("queued", null), "queued");
  assert.equal(state("initializing", null), "building");
  assert.equal(state("running", null), "building");
  assert.equal(state("stopped", "success"), "succeeded");
  assert.equal(state("stopped", "fail"), "failed");
  assert.equal(state("stopped", "terminated"), "failed");
  assert.equal(state("stopped", "cancelled"), "cancelled");
  assert.equal(state("stopped", "skipped"), "cancelled");
  assert.equal(state("stopped", null), "unknown");
  assert.equal(state("stopped", "constructor"), "unknown");
  assert.equal(state("paused", null), "unknown");
  assert.equal(isBuildRunning(parseBuild(buildAnswer("b", "stopped", "success", SHA_NEW, "x"))), false);
});

test("sameCommit: equal or a 7+ character prefix, case-insensitive; anything else is no match", () => {
  assert.equal(sameCommit(SHA_NEW, SHA_NEW.slice(0, 7)), true);
  assert.equal(sameCommit(SHA_NEW.toUpperCase(), SHA_NEW), true);
  assert.equal(sameCommit(SHA_NEW, SHA_NEW.slice(0, 6)), false);
  assert.equal(sameCommit(SHA_NEW, SHA_OLD), false);
  assert.equal(sameCommit(null, SHA_NEW), false);
  assert.equal(sameCommit("local", "local"), false);
});

test("a malformed id is refused before any request is made", () => {
  const cases: Array<[() => unknown, string]> = [
    [() => repoConnectionCall({ accountId: "../x", repo: "RestoriaTest03Oct/dr-a", ownerId: 1, repoId: 2 }), "accountId"],
    [() => repoConnectionCall({ accountId: ACCOUNT, repo: "RestoriaTest03Oct/..", ownerId: 1, repoId: 2 }), "repo"],
    [() => repoConnectionCall({ accountId: ACCOUNT, repo: "RestoriaTest03Oct/dr-a", ownerId: 0, repoId: 2 }), "ownerId"],
    [() => repoConnectionCall({ accountId: ACCOUNT, repo: "RestoriaTest03Oct/dr-a", ownerId: 1, repoId: 1.5 }), "repoId"],
    [() => triggersCall(ACCOUNT, "a/b"), "externalScriptId"],
    [() => updateTriggerCall(ACCOUNT, "..", {}), "triggerUuid"],
    [() => startBuildCall(ACCOUNT, TRIGGER, "$WORKERS_CI_COMMIT_SHA"), "commitSha"],
    [() => buildVariablesCall(ACCOUNT, "b?x=1"), "triggerUuid"],
    [() => createTriggerCall({ accountId: ACCOUNT, externalScriptId: SCRIPT_TAG, repoConnectionUuid: "", buildTokenUuid: BUILD_TOKEN }), "repoConnectionUuid"],
  ];
  for (const [run, field] of cases) {
    const err = refusal(run);
    assert.equal(err.code, "invalid_request");
    assert.equal(err.details?.field, field);
    assert.match(err.message, /δεν στάλθηκε τίποτα/);
  }
});

test("an answer this module cannot read is provider_error, never a guess", () => {
  for (const run of [
    () => parseRepoConnection({}),
    () => parseTriggers({ trigger_uuid: TRIGGER }),
    () => parseTrigger({ trigger_name: BUILD_TRIGGER_NAME }),
    () => parseBuilds(null),
    () => parseBuild({ status: "queued" }),
    () => parseBuildToken({ build_token_uuid: "" }),
  ]) {
    const err = refusal(run);
    assert.equal(err.code, "provider_error");
    assert.equal(err.details?.provider, "cloudflare");
  }
});

test("the Builds token: found by its deploy token id; its value is in the body only and is redacted everywhere", () => {
  const secret = "deploy-token-value-9f8e7d6c5b4a3210";
  const call = createBuildTokenCall({ accountId: ACCOUNT, name: "restoria-deploy-dr-dokimi-35", secret, cloudflareTokenId: "tok-1" });
  assert.equal(call.body?.build_token_secret, secret);
  assert.equal(call.purpose.includes(secret), false);
  assert.equal(JSON.stringify(redact(call)).includes(secret), false);
  assert.equal(redact(`failed with ${secret}`).includes(secret), false);

  const tokens = [
    { build_token_uuid: "other", cloudflare_token_id: "tok-2" },
    { build_token_uuid: BUILD_TOKEN, cloudflare_token_id: "tok-1", build_token_name: "restoria-deploy-dr-dokimi-35" },
  ];
  assert.equal(findBuildToken(tokens, "tok-1"), BUILD_TOKEN);
  assert.equal(findBuildToken(tokens, "tok-3"), null);
  assert.equal(parseBuildToken({ build_token_uuid: BUILD_TOKEN }), BUILD_TOKEN);
  assert.equal(buildTokensCall(ACCOUNT).path, `/accounts/${ACCOUNT}/builds/tokens`);
});

test("the Worker's script tag (external_script_id) is read from the account's Worker list by name", () => {
  const scripts = [
    { id: "other-site", tag: "1111aaaa" },
    { id: "dr-dokimi-35", tag: SCRIPT_TAG, created_on: "2026-10-03T08:00:00.000Z" },
  ];
  assert.equal(workerScriptTag(scripts, "dr-dokimi-35"), SCRIPT_TAG);
  assert.equal(workerScriptTag(scripts, "dr-missing"), null);
  assert.equal(workerScriptsCall(ACCOUNT).path, `/accounts/${ACCOUNT}/workers/scripts`);
});

test("buildOfRun: the run's own build by uuid, else its commit's newest since the wait began, never an older run's", () => {
  const since = Date.parse("2026-10-06T10:00:00.000Z");
  const oldFailure = parseBuild(buildAnswer("b-old", "stopped", "failure", SHA_NEW, "2026-10-06T09:50:00.000Z"));
  const started = parseBuild(buildAnswer("b-new", "running", null, SHA_NEW, "2026-10-06T10:00:05.000Z"));
  assert.equal(buildOfRun([oldFailure], { buildUuid: "b-new", commitSha: SHA_NEW, since }), null, "not listed yet");
  assert.equal(buildOfRun([oldFailure, started], { buildUuid: "b-new", commitSha: SHA_NEW, since })?.uuid, "b-new");
  assert.equal(buildOfRun([oldFailure], { buildUuid: null, commitSha: SHA_NEW, since }), null, "an earlier run's failure is not this run's");
  assert.equal(buildOfRun([oldFailure, started], { buildUuid: null, commitSha: SHA_NEW, since })?.uuid, "b-new");
  const noCommit = parseBuild({ ...buildAnswer("b-anon", "stopped", "failure", SHA_NEW, "2026-10-06T10:00:09.000Z"), build_trigger_metadata: {} });
  assert.equal(buildOfRun([noCommit], { buildUuid: null, commitSha: SHA_NEW, since })?.uuid, "b-anon");
  assert.equal(isBuildFailed(noCommit), true);
  assert.equal(isBuildFailed(started), false);
  assert.equal(isBuildFailed(parseBuild(buildAnswer("b-stop", "stopped", "cancelled", SHA_NEW, "2026-10-06T10:00:09.000Z"))), true);
});

test("a failed build's reason: the last «Failed: …» line of its log, shortened and redacted; none without one", () => {
  const reason = "Failed: The build token selected for this build has been deleted or rolled.";
  const answer = { lines: [[1, "Initializing build environment..."], [2, `12:00:01 ${reason}`]], cursor: "c", truncated: false };
  assert.equal(buildFailureReason(answer), reason);
  assert.equal(isBuildTokenRefusal(reason), true);
  assert.equal(isBuildTokenRefusal("Failed: npm run build exited with code 1"), false);
  assert.equal(buildFailureReason({ lines: ["Failed: plain text line"] }), "Failed: plain text line");
  assert.equal(buildFailureReason({ lines: [{ message: "Failed: object line" }] }), "Failed: object line");
  assert.equal(buildFailureReason({ lines: [[1, "all good"]] }), null);
  assert.equal(buildFailureReason(null), null);
  const long = buildFailureReason({ lines: [[1, `Failed: ${"x".repeat(400)}`]] }) ?? "";
  assert.equal(long.length, 300);
  assert.ok(long.endsWith("…"));
  const leaked = buildFailureReason({ lines: [[1, "Failed: auth Bearer abcdefghijklmnop refused"]] }) ?? "";
  assert.equal(leaked.includes("abcdefghijklmnop"), false);
  assert.equal(buildLogsCall(ACCOUNT, "b-1").path, `/accounts/${ACCOUNT}/builds/builds/b-1/logs`);
  assert.equal(buildLogsCall(ACCOUNT, "b-1").method, "GET");
  assert.equal(
    buildPageUrl(ACCOUNT, "dr-dokimi-35", "b-1"),
    `https://dash.cloudflare.com/${ACCOUNT}/workers/services/view/dr-dokimi-35/production/builds/b-1`,
  );
});