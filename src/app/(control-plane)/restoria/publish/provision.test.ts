import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { SiteError } from "../lib/site-error";
import { saveColleagues } from "../lib/colleagues";
import { createClient, markSiteHandedOver } from "../lib/clients";
import { getControlPlaneDb } from "../lib/db";
import { readHandoverPackFacts } from "../lib/handover-facts";
import { handoverPack } from "../lib/handover-pack";
import { FALLBACK_SERVER_URL_VARIABLE, PUBLIC_ORIGIN_VARIABLE } from "@/lib/build-variables";
import { createSite, readSite, readSiteDeploy, readSiteId, saveSiteContent, updateSiteDeploy } from "../lib/sites";
import { acquireSiteLock } from "./lock";
import { publishInfoOf } from "../lib/publish-overview";
import { requireProvisioned } from "./operation-base";
import { FIRST_BUILD_WARNING, NOT_CHECKED_YET, ONE_PASS_WARNING, parseProvisionRequest, provisionSite, STOPPED_FOR_YOU_WARNING, type ProvisionInput } from "./provision";
import { DEPLOY_COMMAND } from "./builds";
import { BUILD_FAILED_DETAIL, BUILD_NOT_LIVE, BUILD_TOKEN_HINT } from "./provision-steps";
import { RESEND_DETAIL } from "./provision-resend";
import { cloudflarePermissionSentence } from "./http";
import { DOCTOR_KEY_FORM_URL, doctorBuildTokenName } from "./doctor-build-key";
import { setUiLanguage } from "@/lib/ui-text";
import { runCommand, type PublishCommand, type PublishCommandRunner } from "./run-command";
import { writeSecrets } from "./secrets";
import { writeSiteKey } from "./site-keys";
import { OPENS_TO_SEARCH_SENTENCE, TEST_PUBLISH_WARNING, type PrePublishCheckOptions, type PrePublishChecks } from "./site-publish";
import { isProvisioned, type DeployPatch } from "../lib/deploy-settings";
import type { DirectDeployer, DirectTarget } from "./direct-deploy";
import type { FontStore } from "./store-fonts";
import { TEST_IMAGE_REF, TEST_IMAGE_SOURCE } from "./test-images";
import type { OperationResponse, StepReport } from "./types";

/**
 * The provisioning runner (plan 35 WP3) end to end, against a fake Cloudflare + GitHub (an in-memory "world" that
 * answers the recorded envelope shapes and records every request) and **real git on temp folders** for the local
 * commands. Nothing reaches the network: `gh auth token`, `git push`, `git fetch origin` and `git clone` are faked,
 * and the engine is a temp repository.
 */

const ACCOUNT = "c37183c7ff194115979e93e5b6228d1b";
const ORG = "RestoriaTest03Oct";
const LOGIN = "s070s";
const SLUG = "dr-dokimi";
const CF_TOKEN = "cf-control-plane-token-0123456789abcdefXYZ";
const USER_ID = "7c5dae5552338874e5053f2534d2767a";
const GH_TOKEN = "gho_FAKEtoken0123456789abcdefABCDEFGHIJ";
const DEPLOY_TOKEN_VALUE = "deploy-token-value-9876543210zyxwvuTSRQ";
const DOCTOR_KEY = "doctor-build-key-0123456789abcdefghijKLMN";
const DOCTOR_TOKEN_ID = "d0c70000000000000000000000000001";
const NEW_DOCTOR_KEY = "doctor-build-key-new-9876543210zyxwvuTSRQ";
const NEW_DOCTOR_TOKEN_ID = "d0c70000000000000000000000000002";
/** The Doctor's keys the fake Cloudflare knows, by value: their ids. */
const DOCTOR_KEYS = new Map([
  [DOCTOR_KEY, DOCTOR_TOKEN_ID],
  [NEW_DOCTOR_KEY, NEW_DOCTOR_TOKEN_ID],
]);
const ROLLED_TOKEN_VALUE = "rolled-token-value-1357924680acegikMOQS";
const CF = "https://api.cloudflare.com/client/v4";
const GH = "https://api.github.com";
const ENGINE_WRANGLER = readFileSync(join(process.cwd(), "wrangler.jsonc"), "utf8");

// ---------------------------------------------------------------------------------------------------------
// The fake providers

interface World {
  accountName: string | null;
  subdomain: string | null;
  takenSubdomains: Set<string>;
  kv: { id: string; title: string }[];
  /** The key's user's own API tokens (`/user/tokens`). */
  tokens: { id: string; name: string }[];
  /** The policies of the last token created. */
  tokenPolicies: { effect: string; resources: Record<string, unknown>; permission_groups: { id: string }[] }[];
  /** Account-owned tokens an older editor made (`/accounts/{id}/tokens`). */
  accountTokens: { id: string; name: string }[];
  permissionGroups: { id: string; name: string }[];
  /** `GET /user` answers (the key has «User Details: Read»). */
  userReadable: boolean;
  /** `/user/tokens` answers 403 (the key lacks «API Tokens: Edit»). */
  userTokensRefused: boolean;
  buildTokens: { build_token_uuid: string; cloudflare_token_id: string; build_token_name: string }[];
  /** The Doctor's pasted key is still accepted by Cloudflare (plan 66). */
  doctorKeyActive: boolean;
  /** The Doctor's key reaches the site's account (made for it, with «Account Settings: Read»). */
  doctorKeyReachesAccount: boolean;
  scripts: { id: string; tag: string }[];
  /** Workers made without code (the Workers API knows them; the scripts list does not, as on Cloudflare). */
  workersWithoutCode: { id: string; tag: string }[];
  /** Like Cloudflare: a Worker made by P5 stays out of the scripts list until its first build. */
  codelessUnlisted: boolean;
  triggers: ({ tag: string; trigger_uuid: string; branch_includes: string[]; deploy_command: string } & Record<string, unknown>)[];
  /** The settings each `PATCH` of a trigger changed. */
  triggerPatches: string[][];
  /** Each trigger's build variables, and whether `main` was still empty when one was first set. */
  buildVariables: Map<string, Record<string, { value: string; is_secret: boolean }>>;
  variablesBeforeFirstPush: boolean | null;
  refuseConnection: boolean;
  failNext: Map<string, number>;
  /** The custom domains attached to the site's Worker (connected by hand in the dashboard). */
  workerDomains: string[];
  accessOrg: string | null;
  /** Cloudflare refuses to create a Zero Trust team (e.g. its free plan not picked yet). */
  refuseTeam: boolean;
  /** Cloudflare's 403 to every `…/access/organizations` call (Zero Trust not switched on yet), with its one error line. */
  accessForbidden: { code: number; message: string } | null;
  members: { email: string; roles: string[] }[];
  roles: { id: string; name: string }[];
  accessApps: { id: string; name: string; aud: string; policies: unknown }[];
  /** The methods of the writes to an existing app's policies. */
  policyWrites: string[];
  /** The apps whose sessions were ended (`revoke_tokens`, SEC-001), one entry per call. */
  sessionRevokes: string[];
  workerSecrets: { name: string; text: string }[];
  login: string;
  repos: Map<string, { id: number; private: boolean }>;
  main: string | null;
  /** The `siteId` of `site.json` on the repository's `restoria-draft` branch, when it has one. */
  backupSiteId: string | null;
  mainWrangler: string | null;
  contentBlob: string | null;
  /** The text of `content/content.json` on `main`, as the contents API answers it. */
  mainContent: string | null;
  /** The publisher App's installation on the organisation (`appSlug`/`appId` default to today's App). */
  installation: { id: number; selection: string; appSlug?: string; appId?: number } | null;
  /** The Cloudflare app's installation id on the organisation, listed after the publisher's; `null` when not listed. */
  cloudflareAppInstallation: number | null;
  live: string | null;
  manualBuilds: number;
  /** The Worker's builds, newest last, as Workers Builds lists them; each one ends as `buildOutcome` says. */
  builds: Record<string, unknown>[];
  buildOutcome: "success" | "fail";
  /** Cloudflare misses GitHub's notice of a push: a push starts no build (plan 62 item 20). */
  missedPushes: boolean;
  /** Each build's log answer; a build without one answers 404. */
  buildLogs: Map<string, unknown>;
  /** The log a failing build gets; `null` = none (404). */
  failureLog: unknown;
  calls: { method: string; url: string; body: string }[];
  counter: number;
}

function newWorld(): World {
  return {
    accountName: "Dr Dokimi",
    subdomain: null,
    takenSubdomains: new Set(),
    kv: [{ id: "a".repeat(32), title: "other-site-draft" }],
    tokens: [],
    tokenPolicies: [],
    accountTokens: [],
    // As `GET /user/tokens/permission_groups` names them (one more, to show only the wanted ones are taken).
    permissionGroups: [
      "Account Settings Read",
      "Workers Scripts Write",
      "Workers KV Storage Write",
      "Workers R2 Storage Write",
      "Workers Routes Write",
      "User Details Read",
      "Memberships Read",
      "DNS Write",
    ].map((name, index) => ({ id: `pg-${index}`, name })),
    userReadable: true,
    userTokensRefused: false,
    buildTokens: [],
    doctorKeyActive: true,
    doctorKeyReachesAccount: true,
    scripts: [],
    workersWithoutCode: [],
    codelessUnlisted: false,
    triggers: [],
    triggerPatches: [],
    buildVariables: new Map(),
    variablesBeforeFirstPush: null,
    refuseConnection: false,
    failNext: new Map(),
    workerDomains: [],
    accessOrg: "dokimi.cloudflareaccess.com",
    refuseTeam: false,
    accessForbidden: null,
    members: [{ email: "operator@example.gr", roles: ["role-super"] }],
    roles: [
      { id: "role-super", name: "Super Administrator - All Privileges" },
      { id: "role-ro", name: "Administrator Read Only" },
    ],
    accessApps: [],
    policyWrites: [],
    sessionRevokes: [],
    workerSecrets: [],
    login: LOGIN,
    repos: new Map(),
    main: null,
    backupSiteId: null,
    mainWrangler: null,
    contentBlob: null,
    mainContent: null,
    installation: { id: 77, selection: "all" },
    cloudflareAppInstallation: null,
    live: null,
    manualBuilds: 0,
    builds: [],
    buildOutcome: "success",
    missedPushes: false,
    buildLogs: new Map(),
    failureLog: null,
    calls: [],
    counter: 0,
  };
}

function reply(body: unknown, status = 200): Response {
  return new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function cfOk(result: unknown, info?: Record<string, unknown>): Response {
  return reply({ success: true, errors: [], messages: [], result, ...(info ? { result_info: info } : {}) });
}

function cfList(items: unknown[]): Response {
  return cfOk(items, { page: 1, per_page: 50, count: items.length, total_count: items.length });
}

function cfError(status: number, code: number, message: string): Response {
  return reply({ success: false, errors: [{ code, message }], messages: [], result: null }, status);
}

function nextId(world: World, prefix: string): string {
  world.counter += 1;
  return `${prefix}${String(world.counter).padStart(4, "0")}`;
}

function siteUrl(world: World): string {
  return `https://${SLUG}.${world.subdomain}.workers.dev`;
}

function hasTrigger(world: World): boolean {
  return world.triggers.length > 0;
}

/** Workers Builds builds `sha` at once: it is listed, and on success the site runs it; the build's uuid. */
function runBuild(world: World, sha: string | null): string {
  const uuid = nextId(world, "build-");
  const outcome = world.buildOutcome;
  world.builds.push({
    build_uuid: uuid,
    status: "stopped",
    build_outcome: outcome,
    created_on: new Date().toISOString(),
    build_trigger_metadata: { commit_hash: sha, branch: "main" },
  });
  if (outcome === "success") world.live = sha;
  else if (world.failureLog !== null) world.buildLogs.set(uuid, world.failureLog);
  return uuid;
}

/** Cloudflare's answer to `method path` (path relative to the API base, query kept). */
function cloudflare(world: World, method: string, path: string, body: Record<string, unknown>, key = CF_TOKEN): Response {
  const base = `/accounts/${ACCOUNT}`;
  const [route] = path.split("?");
  const doctorTokenId = DOCTOR_KEYS.get(key);
  if (route === "/user/tokens/verify" && doctorTokenId) {
    return world.doctorKeyActive ? cfOk({ id: doctorTokenId, status: "active" }) : cfError(401, 1000, "Invalid API Token");
  }
  if (doctorTokenId && !world.doctorKeyReachesAccount && route.startsWith(base)) return cfError(403, 9109, "Unauthorized to access requested resource");
  if (route === "/user/tokens/verify") return cfOk({ status: "active" });
  if (route === base) return world.accountName ? cfOk({ id: ACCOUNT, name: world.accountName }) : cfError(404, 7003, "Could not route");
  // An account the key cannot reach refuses every call under it too, as Cloudflare does.
  if (!world.accountName && route.startsWith(`${base}/`)) return cfError(404, 7003, "Could not route");
  if (route === `${base}/workers/subdomain`) {
    if (method === "GET") return world.subdomain ? cfOk({ subdomain: world.subdomain }) : cfError(404, 10007, "no subdomain");
    const wanted = String(body.subdomain);
    if (world.takenSubdomains.has(wanted)) return cfError(409, 10032, "subdomain unavailable");
    world.subdomain = wanted;
    return cfOk({ subdomain: wanted });
  }
  if (route === `${base}/storage/kv/namespaces`) {
    if (method === "GET") return cfList(world.kv);
    const created = { id: nextId(world, "f".repeat(28)), title: String(body.title) };
    world.kv.push(created);
    return cfOk(created);
  }
  if (route === "/user") return world.userReadable ? cfOk({ id: USER_ID, email: "operator@example.gr" }) : cfError(403, 9109, "Unauthorized to access requested resource");
  // The key's user's own API tokens (the deploy keys): refused without the user permission «API Tokens: Edit».
  if (route.startsWith("/user/tokens") && world.userTokensRefused) return cfError(403, 9109, "Unauthorized to access requested resource");
  if (route === "/user/tokens/permission_groups") return cfList(world.permissionGroups);
  if (route === "/user/tokens") {
    if (method === "GET") return cfList(world.tokens);
    const created = { id: nextId(world, "tok-"), name: String(body.name) };
    world.tokens.push(created);
    world.tokenPolicies = body.policies as World["tokenPolicies"];
    return cfOk({ ...created, value: DEPLOY_TOKEN_VALUE });
  }
  const roll = /^\/user\/tokens\/([^/]+)\/value$/.exec(route);
  if (roll && method === "PUT") return cfOk(ROLLED_TOKEN_VALUE);
  // Account-owned tokens: what older editors made. Workers Builds refuses them, so nothing may use this route.
  if (route === `${base}/tokens`) return cfList(world.accountTokens);
  if (route === `${base}/builds/tokens`) {
    if (method === "GET") return cfOk(world.buildTokens);
    const created = { build_token_uuid: nextId(world, "bt-"), cloudflare_token_id: String(body.cloudflare_token_id), build_token_name: String(body.build_token_name) };
    world.buildTokens.push(created);
    return cfOk(created);
  }
  if (route === `${base}/workers/scripts`) return cfOk(world.scripts);
  if (route === `${base}/workers/workers`) {
    const name = String(body.name);
    const known = [...world.scripts, ...world.workersWithoutCode];
    if (known.some((worker) => worker.id === name)) return cfError(409, 10021, "a Worker with this name already exists");
    const created = { id: name, tag: nextId(world, "tag-") };
    if (world.codelessUnlisted) world.workersWithoutCode.push(created);
    else world.scripts.push(created);
    return cfOk({ id: created.tag, name: created.id });
  }
  const workerByName = /^\/accounts\/[0-9a-f]+\/workers\/workers\/([^/]+)$/.exec(route);
  if (workerByName && method === "GET") {
    const found = [...world.scripts, ...world.workersWithoutCode].find((worker) => worker.id === decodeURIComponent(workerByName[1]));
    return found ? cfOk({ id: found.tag, name: found.id }) : cfError(404, 10007, "no such Worker");
  }
  if (route === `${base}/builds/repos/connections`) {
    if (world.refuseConnection) return cfError(400, 12000, "GitHub is not connected to this account");
    return cfOk({ repo_connection_uuid: "conn-1" });
  }
  const triggers = /^\/accounts\/[0-9a-f]+\/builds\/workers\/([^/]+)\/triggers$/.exec(route);
  if (triggers) return cfOk(world.triggers.filter((trigger) => trigger.tag === triggers[1]));
  if (route === `${base}/builds/triggers`) {
    // Every setting the call sent is kept, as Cloudflare does, so a later run can compare them.
    const created = { ...body, tag: String(body.external_script_id), trigger_uuid: nextId(world, "trig-") } as World["triggers"][number];
    world.triggers.push(created);
    return cfOk(created);
  }
  const variables = /^\/accounts\/[0-9a-f]+\/builds\/triggers\/([^/]+)\/environment_variables$/.exec(route);
  if (variables) {
    const current = world.buildVariables.get(variables[1]) ?? {};
    if (method === "PATCH") {
      world.variablesBeforeFirstPush ??= world.main === null;
      world.buildVariables.set(variables[1], { ...current, ...(body as Record<string, { value: string; is_secret: boolean }>) });
    }
    return cfOk(world.buildVariables.get(variables[1]) ?? {});
  }
  const patched = /^\/accounts\/[0-9a-f]+\/builds\/triggers\/([^/]+)$/.exec(route);
  if (patched && method === "PATCH") {
    const trigger = world.triggers.find((entry) => entry.trigger_uuid === patched[1]);
    if (!trigger) return cfError(404, 12001, "no trigger");
    Object.assign(trigger, body);
    world.triggerPatches.push(Object.keys(body));
    return cfOk(trigger);
  }
  if (/^\/accounts\/[0-9a-f]+\/builds\/triggers\/[^/]+\/builds$/.test(route)) {
    world.manualBuilds += 1;
    return cfOk({ build_uuid: runBuild(world, world.main) });
  }
  if (/^\/accounts\/[0-9a-f]+\/builds\/workers\/[^/]+\/builds$/.test(route)) return cfOk(world.builds);
  const logs = /^\/accounts\/[0-9a-f]+\/builds\/builds\/([^/]+)\/logs$/.exec(route);
  if (logs) return world.buildLogs.has(logs[1]) ? cfOk(world.buildLogs.get(logs[1])) : cfError(404, 12404, "no logs");
  if (route === `${base}/workers/domains`) {
    return cfList(world.workerDomains.map((hostname, index) => ({ id: `domain-${index}`, hostname, service: SLUG })));
  }
  if (route === `${base}/access/organizations`) {
    if (world.accessForbidden) return cfError(403, world.accessForbidden.code, world.accessForbidden.message);
    if (method === "GET") return world.accessOrg ? cfOk({ auth_domain: world.accessOrg }) : cfError(404, 12130, "no organization");
    if (world.refuseTeam) return cfError(400, 12131, "choose a Zero Trust plan first");
    world.accessOrg = String(body.auth_domain);
    return cfOk({ name: body.name, auth_domain: world.accessOrg });
  }
  if (route === `${base}/roles`) return cfList(world.roles);
  if (route === `${base}/members`) {
    if (method === "GET") return cfList(world.members.map((member, index) => ({ id: `mem-${index}`, status: "pending", user: { email: member.email } })));
    world.members.push({ email: String(body.email), roles: body.roles as string[] });
    return cfOk({ id: nextId(world, "mem-"), email: body.email, status: "pending" });
  }
  if (route === `${base}/access/apps`) {
    if (method === "GET") return cfList(world.accessApps);
    const created = { id: nextId(world, "app-"), name: String(body.name), aud: "d".repeat(64), policies: body.policies };
    world.accessApps.push(created);
    return cfOk(created);
  }
  const revoke = /^\/accounts\/[0-9a-f]+\/access\/apps\/([^/]+)\/revoke_tokens$/.exec(route);
  if (revoke && method === "POST") {
    world.sessionRevokes.push(revoke[1]);
    return cfOk(null);
  }
  // An app's policies, each with the id `<app id>-pol-<index>`.
  const policies = /^\/accounts\/[0-9a-f]+\/access\/apps\/([^/]+)\/policies(?:\/[^/]+-pol-(\d+))?$/.exec(route);
  if (policies) {
    const app = world.accessApps.find((entry) => entry.id === policies[1]);
    if (!app) return cfError(404, 12130, "no app");
    const list = app.policies as Record<string, unknown>[];
    if (method === "PUT") list[Number(policies[2])] = body;
    if (method === "POST") list.push(body);
    if (method !== "GET") world.policyWrites.push(method);
    return method === "GET" ? cfList(list.map((policy, index) => ({ id: `${app.id}-pol-${index}`, ...policy }))) : cfOk(body);
  }
  if (route === `${base}/workers/scripts/${SLUG}/secrets`) {
    if (method === "GET") return world.scripts.length ? cfOk(world.workerSecrets.map(({ name }) => ({ name }))) : cfError(404, 10007, "no script");
    // A PUT creates or replaces the secret of that name.
    world.workerSecrets = [...world.workerSecrets.filter((secret) => secret.name !== body.name), { name: String(body.name), text: String(body.text) }];
    return cfOk({ name: body.name });
  }
  const secretPath = new RegExp(`^${base}/workers/scripts/${SLUG}/secrets/([^/]+)$`).exec(route);
  if (secretPath && method === "DELETE") {
    world.workerSecrets = world.workerSecrets.filter((secret) => secret.name !== decodeURIComponent(secretPath[1]));
    return cfOk(null);
  }
  return cfError(404, 7000, `unknown route ${method} ${route}`);
}

function github(world: World, method: string, path: string, body: Record<string, unknown>): Response {
  const [route] = path.split("?");
  const full = `${ORG}/${SLUG}`;
  if (route === "/user") return reply({ login: world.login });
  if (route === `/orgs/${ORG}`) return reply({ login: ORG, type: "Organization" });
  if (route === `/repos/${full}`) {
    const repo = world.repos.get(full);
    if (!repo) return reply({ message: "Not Found" }, 404);
    return reply({ id: repo.id, name: SLUG, full_name: full, private: repo.private, default_branch: "main", owner: { login: ORG, id: 9001 } });
  }
  if (route === `/orgs/${ORG}/repos` && method === "POST") {
    if (world.repos.has(full)) return reply({ message: "name already exists on this account" }, 422);
    world.repos.set(full, { id: 4242, private: body.private === true });
    return reply({ id: 4242, name: SLUG, full_name: full, private: body.private === true, default_branch: "main", owner: { login: ORG, id: 9001 } }, 201);
  }
  if (route === `/repos/${full}/branches`) return reply(world.main ? [{ name: "main" }] : []);
  if (route === `/repos/${full}/contents/site.json`) {
    return world.backupSiteId ? reply({ content: Buffer.from(JSON.stringify({ siteId: world.backupSiteId })).toString("base64") }) : reply({ message: "Not Found" }, 404);
  }
  if (route === `/repos/${full}/branches/main`) return world.main ? reply({ name: "main", commit: { sha: world.main } }) : reply({ message: "Branch not found" }, 404);
  if (route === `/repos/${full}/contents/content/content.json`) return world.contentBlob ? reply({ sha: world.contentBlob, ...(world.mainContent === null ? {} : { content: Buffer.from(world.mainContent).toString("base64") }) }) : reply({ message: "Not Found" }, 404);
  if (route === `/repos/${full}/contents/wrangler.jsonc`) {
    return world.mainWrangler ? reply({ content: Buffer.from(world.mainWrangler).toString("base64") }) : reply({ message: "Not Found" }, 404);
  }
  // The organisation's App installations, as an org owner's `gh` token (read:org) reads them. `/user/installations`
  // answers 403 to such a token, as GitHub does: it needs a GitHub App user token.
  if (route === `/orgs/${ORG}/installations` && method === "GET") {
    const installation = world.installation;
    const list: Record<string, unknown>[] = installation
      ? [{ id: installation.id, app_id: installation.appId ?? 4898962, app_slug: installation.appSlug ?? "restoria-publisher", repository_selection: installation.selection, account: { login: ORG } }]
      : [];
    if (world.cloudflareAppInstallation !== null) {
      list.push({ id: world.cloudflareAppInstallation, app_id: 1, app_slug: "cloudflare-workers-and-pages", repository_selection: "selected", account: { login: ORG } });
    }
    return reply({ total_count: list.length, installations: list });
  }
  if (route.startsWith("/user/installations")) {
    return reply({ message: "You must authenticate with an access token authorized to a GitHub App in order to list installations" }, 403);
  }
  return reply({ message: `unknown route ${method} ${route}` }, 404);
}

function fakeFetch(world: World) {
  return async (url: string, init: RequestInit): Promise<Response> => {
    const method = (init.method ?? "GET").toUpperCase();
    const bodyText = typeof init.body === "string" ? init.body : "";
    world.calls.push({ method, url, body: bodyText });
    const body = bodyText ? (JSON.parse(bodyText) as Record<string, unknown>) : {};
    const failKey = `${method} ${url.split("?")[0]}`;
    const failures = world.failNext.get(failKey) ?? 0;
    if (failures > 0) {
      world.failNext.set(failKey, failures - 1);
      return cfError(500, 10013, "internal error");
    }
    const key = new Headers(init.headers).get("authorization")?.replace(/^Bearer /, "");
    if (url.startsWith(CF)) return cloudflare(world, method, url.slice(CF.length), body, key);
    if (url.startsWith(GH)) return github(world, method, url.slice(GH.length), body);
    if (world.subdomain && url === `${siteUrl(world)}/build-info.json`) {
      return world.live ? reply({ commitSha: world.live, builtAt: "2026-10-03T10:00:00.000Z" }) : reply({ error: "not found" }, 404);
    }
    throw new Error(`no network in tests: ${method} ${url}`);
  };
}

/**
 * Real git for everything local; `gh auth token`, push, clone and `fetch origin` are faked (a push records `main`
 * and, once the build trigger exists, "builds" it live — what Workers Builds would do).
 */
function hybridRunner(world: World, ran: PublishCommand[]): PublishCommandRunner {
  return async (command) => {
    ran.push(command);
    const ok = (stdout = "") => ({ stdout, stderr: "", exitCode: 0, timedOut: false });
    if (command.command === "gh") return ok(`${GH_TOKEN}\n`);
    const args = command.args.filter((arg, index, all) => arg !== "-c" && all[index - 1] !== "-c");
    if (args[0] === "push") {
      const head = (await runCommand({ command: "git", args: ["rev-parse", "HEAD"], cwd: command.cwd, purpose: "test" })).stdout.trim();
      const blob = (await runCommand({ command: "git", args: ["rev-parse", "HEAD:content/content.json"], cwd: command.cwd, purpose: "test" })).stdout.trim();
      world.main = head;
      world.contentBlob = blob;
      world.mainContent = readFileSync(join(command.cwd!, "content", "content.json"), "utf8");
      world.mainWrangler = readFileSync(join(command.cwd!, "wrangler.jsonc"), "utf8");
      if (hasTrigger(world) && !world.missedPushes) runBuild(world, head);
      return ok();
    }
    if (args[0] === "fetch" && args.includes("origin")) {
      return runCommand({ command: "git", args: ["update-ref", "refs/remotes/origin/main", world.main ?? "HEAD"], cwd: command.cwd, purpose: "test" });
    }
    if (args[0] === "clone") return { stdout: "", stderr: "fatal: no network in tests", exitCode: 128, timedOut: false };
    // Anything else that could reach GitHub fails the test before it runs.
    if (["fetch", "pull", "ls-remote"].includes(args[0]) && args.some((arg) => /^https?:/i.test(arg) || arg === "origin")) {
      throw new Error(`a test must not reach the network: git ${args.join(" ")}`);
    }
    return runCommand(command);
  };
}

// ---------------------------------------------------------------------------------------------------------
// The workspace

interface Workspace {
  base: string;
  engine: string;
  repos: string;
  audit: string;
  world: World;
  ran: PublishCommand[];
  deps: {
    fetch: ReturnType<typeof fakeFetch>;
    run: PublishCommandRunner;
    checks: PrePublishChecks;
    enginePath: string;
    pollAttempts: number;
    pollIntervalMs: number;
    sleep: () => Promise<void>;
    storeFonts?: FontStore;
  };
}

const ENV_KEYS = [
  "RESTORIA_SITES_DIR",
  "RESTORIA_REPOS_DIR",
  "RESTORIA_AUDIT_DIR",
  "RESTORIA_SECRETS_FILE",
  "GIT_CONFIG_GLOBAL",
  "GIT_CONFIG_NOSYSTEM",
  "GIT_AUTHOR_NAME",
  "GIT_AUTHOR_EMAIL",
  "GIT_COMMITTER_NAME",
  "GIT_COMMITTER_EMAIL",
] as const;

async function git(cwd: string, ...args: string[]): Promise<string> {
  const result = await runCommand({ command: "git", args, cwd, purpose: "test fixture" });
  assert.equal(result.exitCode, 0, `git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}

/** A temp engine repository with the paths the seed keeps and strips. */
async function makeEngine(dir: string): Promise<void> {
  const files: Record<string, string> = {
    "wrangler.jsonc": ENGINE_WRANGLER,
    LICENSE: "Restoria — Proprietary Licence\n",
    "package.json": '{ "name": "restoria" }\n',
    "content/content.json": '{ "engine": true }\n',
    "content/media/engine-only.txt": "engine media\n",
    "public/images/engine.txt": "engine image\n",
    "templates/kit.txt": "template\n",
    "scripts/editor.mjs": "export {};\n",
    ".github/workflows/ci.yml": "name: ci\n",
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  await git(dir, "init", "-q", "-b", "main");
  await git(dir, "add", "-A");
  await git(dir, "commit", "-q", "-m", "engine");
}

async function workspace(t: TestContext, options: { site?: boolean } = {}): Promise<Workspace> {
  const base = mkdtempSync(join(tmpdir(), "restoria-provision-"));
  const previous = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  const gitConfig = join(base, "gitconfig");
  writeFileSync(gitConfig, "");
  Object.assign(process.env, {
    RESTORIA_SITES_DIR: join(base, "sites"),
    RESTORIA_REPOS_DIR: join(base, "repos"),
    RESTORIA_AUDIT_DIR: join(base, "audit"),
    RESTORIA_SECRETS_FILE: join(base, "secrets.json"),
    GIT_CONFIG_GLOBAL: gitConfig,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Restoria Test",
    GIT_AUTHOR_EMAIL: "test@example.invalid",
    GIT_COMMITTER_NAME: "Restoria Test",
    GIT_COMMITTER_EMAIL: "test@example.invalid",
  });
  t.after(() => {
    for (const key of ENV_KEYS) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
    rmSync(base, { recursive: true, force: true, maxRetries: 3 });
  });
  await writeSecrets({ cloudflareApiToken: CF_TOKEN, githubOrg: ORG, expectedGithubLogin: LOGIN });
  if (options.site !== false) {
    createSite({ slug: SLUG, displayName: "Δρ. Δοκιμή", source: { kind: "blank", vertical: "doctor" } });
    mkdirSync(join(base, "sites", SLUG, "public", "images"), { recursive: true });
    writeFileSync(join(base, "sites", SLUG, "public", "images", "site-photo.txt"), "site image\n");
  }
  const engine = join(base, "engine");
  mkdirSync(engine);
  await makeEngine(engine);
  const world = newWorld();
  const ran: PublishCommand[] = [];
  const checks: PrePublishChecks = async () => ({ blocking: [], warnings: [] });
  const deps = { fetch: fakeFetch(world), run: hybridRunner(world, ran), checks, enginePath: engine, pollAttempts: 2, pollIntervalMs: 1, sleep: async () => {} };
  return { base, engine, repos: join(base, "repos"), audit: join(base, "audit"), world, ran, deps };
}

// The Doctor's build key is pasted in every run unless a test leaves it out (plan 66).
const request = (extra: Partial<ProvisionInput> = {}): ProvisionInput => ({ accountId: ACCOUNT, doctorBuildKey: DOCTOR_KEY, ...extra });

function asPlan(response: OperationResponse) {
  assert.equal(response.kind, "plan");
  return response.plan;
}

function asDone(response: OperationResponse) {
  assert.ok(response.kind === "done", `expected done, got ${JSON.stringify(response)}`);
  return response;
}

function states(steps: readonly StepReport[]): Record<string, string> {
  return Object.fromEntries(steps.map((step) => [step.id, step.state]));
}

function writes(world: World): string[] {
  return world.calls.filter((call) => call.method !== "GET").map((call) => `${call.method} ${call.url.split("?")[0]}`);
}

async function refusal(run: () => Promise<unknown>): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof SiteError, `expected a SiteError, got ${String(err)}`);
    return err;
  }
  assert.fail("expected a refusal");
}

/** Dry run, then confirm the plan just shown. */
async function provision(ws: Workspace, extra: Partial<ProvisionInput> = {}): Promise<OperationResponse> {
  const plan = asPlan(await provisionSite(SLUG, request(extra), ws.deps));
  return provisionSite(SLUG, request({ ...extra, confirm: true, planHash: plan.planHash }), ws.deps);
}

// ---------------------------------------------------------------------------------------------------------
// Tests

test("dry run: GET calls only, every step planned, only `gh auth token` run, nothing written", async (t) => {
  const ws = await workspace(t);
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.deepEqual(writes(ws.world), []);
  assert.deepEqual(states(plan.steps), {
    P0: "exists",
    P1: "will_create",
    P3: "will_create",
    P4: "will_create",
    P5: "will_create",
    P6: "will_create",
    P7: "will_create",
    P8: "will_create",
  });
  assert.match(plan.planHash, /^[0-9a-f]{64}$/);
  // Plan 39 task 2b: clean checks make the first publish the real one, said first.
  assert.deepEqual(plan.warnings, [ONE_PASS_WARNING, FIRST_BUILD_WARNING]);
  assert.match(plan.steps[0].detail ?? "", /Dr Dokimi/);
  assert.deepEqual(ws.ran.map((command) => [command.command, ...command.args].join(" ")), [`gh auth token --hostname github.com --user ${LOGIN}`]);
  assert.equal(readSiteDeploy(SLUG), null);
  assert.equal(existsSync(join(ws.repos, SLUG)), false);
});

test("confirm: P1–P8 run, the site is seeded, pushed, built and live; site.json holds ids only", async (t) => {
  const ws = await workspace(t);
  const done = asDone(await provision(ws));
  assert.deepEqual(states(done.steps), {
    P0: "exists",
    P1: "done",
    P3: "done",
    P4: "done",
    P5: "done",
    P6: "done",
    P7: "done",
    P8: "done",
  });
  assert.equal(done.url, `https://${SLUG}.${SLUG}.workers.dev`);
  assert.deepEqual(done.warnings, []);

  // Workers Builds: one trigger for main, deploying with the commit as the version message; the push built it.
  assert.equal(ws.world.triggers.length, 1);
  assert.deepEqual(ws.world.triggers[0].branch_includes, ["main"]);
  assert.equal(ws.world.triggers[0].deploy_command, DEPLOY_COMMAND);
  assert.equal(ws.world.manualBuilds, 0);
  assert.equal(ws.world.live, ws.world.main);
  assert.equal(ws.world.repos.get(`${ORG}/${SLUG}`)?.private, true);

  // The working copy: engine-only paths stripped, the site's content and images in, wrangler.jsonc patched.
  const copy = join(ws.repos, SLUG);
  assert.equal(existsSync(join(copy, "templates")), false);
  assert.equal(existsSync(join(copy, "scripts", "editor.mjs")), false);
  assert.equal(existsSync(join(copy, ".github", "workflows", "ci.yml")), false);
  assert.equal(existsSync(join(copy, "content", "media", "engine-only.txt")), false);
  assert.equal(readFileSync(join(copy, "content", "content.json"), "utf8"), readFileSync(join(ws.base, "sites", SLUG, "content", "content.json"), "utf8"));
  assert.equal(existsSync(join(copy, "public", "images", "site-photo.txt")), true);
  assert.equal(existsSync(join(copy, "public", "images", "engine.txt")), true);
  // The Owner's LICENSE travels with the engine files (plan 39 task 1).
  assert.equal(readFileSync(join(copy, "LICENSE"), "utf8"), "Restoria — Proprietary Licence\n");
  const wrangler = readFileSync(join(copy, "wrangler.jsonc"), "utf8");
  // Plan 62: only the name is the site's own; no drafts namespace or /admin vars, and none is created.
  assert.equal(wrangler, ENGINE_WRANGLER.replace(/"name": "[^"]*"/, `"name": "${SLUG}"`));
  assert.doesNotMatch(wrangler, /DRAFT_KV|CF_ACCESS|GITHUB_REPO|GITHUB_APP_ID/);
  assert.match(wrangler, /"triggers"\s*:\s*\{\s*"crons"\s*:\s*\["[^"]+"\]/, "a new site carries the weekly Brevo keep-alive cron");
  assert.deepEqual(ws.world.kv.map((namespace) => namespace.title), ["other-site-draft"], "no KV namespace is created");
  assert.equal(ws.world.calls.some((call) => call.url.includes("/storage/kv/")), false, "KV is never asked");
  assert.equal(await git(copy, "rev-list", "--count", "HEAD"), "1");

  // Pushes and clones carry the gh credential helper on the command line only.
  const push = ws.ran.find((command) => command.args.includes("push"));
  assert.ok(push?.args.includes("credential.helper=!gh auth git-credential"));
  assert.ok(ws.ran.every((command) => command.command === "git" || command.command === "gh"));

  // Every command that talks to GitHub acts as the settings' account: its key in GH_TOKEN, never in an argument.
  const isTokenRead = (command: PublishCommand) => command.command === "gh" && command.args[0] === "auth" && command.args[1] === "token";
  const talksToGithub = ws.ran.filter((command) => (command.command === "gh" && !isTokenRead(command)) || command.args.includes("credential.helper=!gh auth git-credential"));
  assert.ok(talksToGithub.some((command) => command.args.includes("push")), "the push ran");
  assert.ok(talksToGithub.every((command) => command.env?.GH_TOKEN === GH_TOKEN), "GH_TOKEN of the settings' account on every GitHub command");
  assert.ok(ws.ran.filter(isTokenRead).every((command) => command.args.join(" ") === `auth token --hostname github.com --user ${LOGIN}`), "the key is asked for the settings' account");
  assert.ok(ws.ran.every((command) => !command.args.some((arg) => arg.includes(GH_TOKEN))), "no token in an argument");

  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.mode, "operator");
  assert.equal(deploy?.url, done.url);
  assert.equal(deploy?.github?.repo, `${ORG}/${SLUG}`);
  assert.equal(deploy?.github?.repoId, 4242);
  assert.equal(deploy?.github?.lastPublishedSha, ws.world.main);
  assert.equal(deploy?.github?.lastPublishedContentBlob, ws.world.contentBlob);
  assert.equal(deploy?.github?.engineSha, await git(ws.engine, "rev-parse", "HEAD"));
  assert.equal(deploy?.github?.publishedRevision, 0);
  // The drafts namespace id is still written (round 2 removes the step) but is read as absent since plan 62.
  assert.deepEqual(
    { ...deploy?.cloudflare },
    {
      accountId: ACCOUNT,
      workerName: SLUG,
      subdomain: SLUG,
      deployTokenId: DOCTOR_TOKEN_ID,
      buildsRepoConnectionId: "conn-1",
      buildTriggerId: ws.world.triggers[0].trigger_uuid,
    },
  );
});

test("RS-SCALE-10: a direct-deploy site's first publish skips P3 and P5 without a Cloudflare call, uploads from this PC in P7 and records no build ids", async (t) => {
  const ws = await workspace(t);
  updateSiteDeploy(SLUG, { directDeploy: true });
  const uploads: { dir: string; target: DirectTarget }[] = [];
  const deployDirect: DirectDeployer = async (dir, target) => {
    uploads.push({ dir, target });
    // The upload puts the commit online: the live site answers with it.
    ws.world.live = ws.world.main;
  };
  const deps = { ...ws.deps, deployDirect };
  // No Doctor build key is pasted: a direct-deploy site needs none.
  const input = { accountId: ACCOUNT };
  const plan = asPlan(await provisionSite(SLUG, input, deps));
  assert.equal(states(plan.steps).P3, "skipped");
  assert.equal(states(plan.steps).P5, "skipped");
  assert.match(plan.steps.find((step) => step.id === "P3")?.detail ?? "", /^Δεν χρειάζεται: ο ιστότοπος κατασκευάζεται σε αυτόν τον υπολογιστή\.$/);
  assert.ok(!plan.warnings.includes(FIRST_BUILD_WARNING), "nothing builds on Cloudflare for the status to follow");

  const done = asDone(await provisionSite(SLUG, { ...input, confirm: true, planHash: plan.planHash }, deps));
  assert.deepEqual(states(done.steps), { P0: "exists", P1: "done", P3: "skipped", P4: "done", P5: "skipped", P6: "done", P7: "done", P8: "done" });
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].dir, join(ws.repos, SLUG));
  const address = readSiteDeploy(SLUG)?.url ?? "";
  assert.match(address, /^https:/);
  assert.deepEqual(uploads[0].target, {
    accountId: ACCOUNT, workerName: SLUG, commitSha: ws.world.main, offline: false,
    buildVariables: { RESTORIA_FALLBACK_SERVER_URL: address, RESTORIA_PUBLIC_ORIGIN: address },
  });
  const touched = ws.world.calls.map((call) => call.url.split("?")[0]);
  assert.ok(touched.every((url) => !/\/user\/tokens(?!\/verify)|\/builds\/|\/workers\/domains/.test(url)), "no build key, trigger or repository-connection call");
  assert.equal(ws.world.triggers.length, 0);

  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.directDeploy, true);
  assert.deepEqual({ ...deploy?.cloudflare }, { accountId: ACCOUNT, workerName: SLUG, subdomain: SLUG });
  assert.equal(deploy?.github?.lastPublishedSha, ws.world.main);
  assert.equal(isProvisioned(deploy), true);
});

test("RS-SCALE-10: the direct upload is built from the published main, never from a stale or changed copy, and refused when the copy is not that commit", async (t) => {
  const ws = await workspace(t);
  updateSiteDeploy(SLUG, { directDeploy: true });
  const uploads: string[] = [];
  const deployDirect: DirectDeployer = async (dir, target) => {
    uploads.push(await git(dir, "rev-parse", "HEAD"));
    assert.equal(uploads[0], target.commitSha, "the copy holds the pushed commit when it is uploaded");
    ws.world.live = ws.world.main;
  };
  const done = asDone(await provisionSite(SLUG, { accountId: ACCOUNT, confirm: true, planHash: asPlan(await provisionSite(SLUG, { accountId: ACCOUNT }, { ...ws.deps, deployDirect })).planHash }, { ...ws.deps, deployDirect }));
  assert.equal(states(done.steps).P7, "done");
  assert.equal(uploads.length, 1);

  // Another PC pushed since: the fetch brings a different commit, so the repair uploads nothing.
  const stale = await workspace(t);
  updateSiteDeploy(SLUG, { directDeploy: true });
  let refused = 0;
  const run: PublishCommandRunner = async (command) => {
    const isFetch = command.args.includes("fetch") && command.args.includes("origin");
    if (!isFetch || stale.world.main === null) return stale.deps.run(command);
    const tree = (await runCommand({ command: "git", args: ["rev-parse", "HEAD^{tree}"], cwd: command.cwd, purpose: "test" })).stdout.trim();
    const other = (await runCommand({ command: "git", args: ["commit-tree", tree, "-m", "other pc"], cwd: command.cwd, purpose: "test" })).stdout.trim();
    return runCommand({ command: "git", args: ["update-ref", "refs/remotes/origin/main", other], cwd: command.cwd, purpose: "test" });
  };
  const neverUploaded: DirectDeployer = async () => {
    refused += 1;
  };
  const deps = { ...stale.deps, run, deployDirect: neverUploaded };
  const plan = asPlan(await provisionSite(SLUG, { accountId: ACCOUNT }, deps));
  const err = await refusal(() => provisionSite(SLUG, { accountId: ACCOUNT, confirm: true, planHash: plan.planHash }, deps));
  assert.equal(err.code, "remote_changed");
  assert.match(err.message, /δεν ανέβηκε τίποτα/);
  assert.equal(refused, 0);
});

test("no secret reaches a plan, an answer, the audit log, site.json or a command line", async (t) => {
  const ws = await workspace(t);
  const done = asDone(await provision(ws));
  const secrets = [CF_TOKEN, GH_TOKEN, DOCTOR_KEY];
  const audit = readFileSync(join(ws.audit, `${SLUG}.jsonl`), "utf8");
  const siteJson = readFileSync(join(ws.base, "sites", SLUG, "site.json"), "utf8");
  const commandLines = ws.ran.map((command) => [command.command, ...command.args].join(" ")).join("\n");
  for (const secret of secrets) {
    assert.equal(JSON.stringify(done).includes(secret), false);
    assert.equal(audit.includes(secret), false);
    assert.equal(siteJson.includes(secret), false);
    assert.equal(commandLines.includes(secret), false);
  }
  // The Doctor's key went to Cloudflare in one body only: the build-token registration.
  const carriers = ws.world.calls.filter((call) => call.body.includes(DOCTOR_KEY)).map((call) => call.url);
  assert.deepEqual(carriers, [`${CF}/accounts/${ACCOUNT}/builds/tokens`]);
  // Every provider call is in the audit log with its step.
  const lines = audit.trim().split("\n").map((line) => JSON.parse(line) as { step?: string; action: string });
  assert.ok(lines.some((line) => line.step === "P3" && line.action.startsWith("cloudflare POST")));
  assert.ok(lines.some((line) => line.step === "P6" && line.action.startsWith("git ") && line.action.includes("push")));
  assert.ok(lines.some((line) => line.action === "confirmed by the operator"));
});

test("a renamed organisation: P4 sees the same repository under its new name and records it", async (t) => {
  const ws = await workspace(t);
  asDone(await provision(ws));
  updateSiteDeploy(SLUG, { github: { repo: `OldOrgName/${SLUG}` } });
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  const p4 = plan.steps.find((step) => step.id === "P4");
  assert.equal(p4?.state, "will_create");
  assert.ok((p4?.detail ?? "").includes(`OldOrgName/${SLUG} → ${ORG}/${SLUG}`), p4?.detail);
  asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  assert.equal(readSiteDeploy(SLUG)?.github?.repo, `${ORG}/${SLUG}`);
});

test("running it again: every step «υπάρχει ήδη», and confirming changes nothing", async (t) => {
  const ws = await workspace(t);
  asDone(await provision(ws));
  ws.world.calls.length = 0;
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.ok(plan.steps.every((step) => step.state === "exists"), JSON.stringify(states(plan.steps)));
  assert.deepEqual(plan.warnings, []);
  const done = asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  assert.ok(done.steps.every((step) => step.state === "exists"));
  assert.deepEqual(writes(ws.world), []);
  assert.equal(ws.world.buildTokens.length, 1);
});

test("a confirmation of another plan is `plan_changed` and nothing runs", async (t) => {
  const ws = await workspace(t);
  const err = await refusal(() => provisionSite(SLUG, request({ confirm: true, planHash: "0".repeat(64) }), ws.deps));
  assert.equal(err.code, "plan_changed");
  assert.equal((err.details.plan as { steps: unknown[] }).steps.length, 8);
  assert.deepEqual(writes(ws.world), []);
});

test("«Βήμα-βήμα» runs only the next step and answers the new plan", async (t) => {
  const ws = await workspace(t);
  const first = asPlan(await provisionSite(SLUG, request(), ws.deps));
  const next = asPlan(await provisionSite(SLUG, request({ confirm: true, planHash: first.planHash, stepByStep: true }), ws.deps));
  assert.equal(states(next.steps).P1, "exists");
  assert.equal(states(next.steps).P3, "will_create");
  assert.deepEqual(writes(ws.world), [`PUT ${CF}/accounts/${ACCOUNT}/workers/subdomain`]);
});

test("«Βήμα-βήμα» to the end: the last step answers «done» with the site's address, like a full run", async (t) => {
  const ws = await workspace(t);
  let answer = await provisionSite(SLUG, request(), ws.deps);
  for (let round = 0; answer.kind === "plan" && round < 20; round++) {
    answer = await provisionSite(SLUG, request({ confirm: true, planHash: answer.plan.planHash, stepByStep: true }), ws.deps);
  }
  const done = asDone(answer);
  assert.ok(done.url);
  assert.ok(done.steps.every((step) => ["exists", "done", "running"].includes(step.state)), JSON.stringify(states(done.steps)));
});

test("the site's Cloudflare account cannot be reached: «χρειάζεται εσάς» (step H), and confirming stops there", async (t) => {
  const ws = await workspace(t);
  ws.world.accountName = null;
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.equal(plan.steps[0].state, "needs_you");
  assert.ok(plan.steps[0].manual?.instructions.includes("Super Administrator"));
  // The later steps are not inspected: their calls would only be refused by the unreachable account.
  assert.ok(plan.steps.slice(1).every((step) => step.state === "skipped" && step.detail === NOT_CHECKED_YET));
  assert.ok(ws.world.calls.every((call) => !call.url.startsWith(`${CF}/accounts/${ACCOUNT}/`)), "no call under the account");
  const done = asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  assert.equal(done.steps[0].state, "needs_you");
  assert.ok(done.steps.slice(1).every((step) => step.state === "skipped"));
  assert.deepEqual(done.warnings, [STOPPED_FOR_YOU_WARNING]);
  assert.deepEqual(writes(ws.world), []);
});

test("a step that fails reports the steps reached; running again resumes after the finished ones", async (t) => {
  const ws = await workspace(t);
  ws.world.failNext.set(`POST ${CF}/accounts/${ACCOUNT}/builds/tokens`, 1);
  const err = await refusal(() => provision(ws));
  assert.equal(err.code, "provider_error");
  const reached = states(err.details.steps as StepReport[]);
  assert.equal(reached.P1, "done");
  assert.equal(reached.P3, "failed");
  assert.equal(reached.P4, "skipped");
  assert.equal(readSiteDeploy(SLUG)?.cloudflare?.subdomain, SLUG);

  const resumed = asDone(await provision(ws));
  assert.equal(states(resumed.steps).P1, "exists");
  assert.equal(states(resumed.steps).P3, "done");
  assert.equal(states(resumed.steps).P8, "done");
});

/** Every secret of a run: none may appear in an error the Owner sees (message and details). */
const RUN_SECRETS = [CF_TOKEN, GH_TOKEN, DOCTOR_KEY] as const;

function assertNoSecret(err: SiteError): void {
  const shown = `${err.message} ${JSON.stringify(err.details)}`;
  for (const secret of RUN_SECRETS) assert.ok(!shown.includes(secret), `a secret is shown in the error: ${secret.slice(0, 8)}…`);
}

/** The provider answers `status` once to `method url` (with `message` in its body); every other call goes on to the fake. */
function answerOnce(ws: Workspace, method: string, url: string, status: number, message: string): void {
  const inner = ws.deps.fetch;
  let pending = true;
  ws.deps.fetch = async (target, init) => {
    if (pending && (init.method ?? "GET").toUpperCase() === method && target.split("?")[0] === url) {
      pending = false;
      ws.world.calls.push({ method, url: target, body: typeof init.body === "string" ? init.body : "" });
      return reply({ success: false, errors: [{ code: 10013, message }], message, messages: [], result: null }, status);
    }
    return inner(target, init);
  };
}

/** How many calls `method url` made in the world's record. */
function callsTo(ws: Workspace, method: string, url: string): number {
  return ws.world.calls.filter((call) => call.method === method && call.url.split("?")[0] === url).length;
}

test("P1 with both workers.dev names taken: the step fails, nothing is saved, and a freed name resumes the run", async (t) => {
  const ws = await workspace(t);
  ws.world.takenSubdomains = new Set([SLUG, `${SLUG}-site`]);
  const err = await refusal(() => provision(ws));
  assert.equal(err.code, "provider_error");
  assert.equal(err.details.status, 409);
  assertNoSecret(err);
  const reached = states(err.details.steps as StepReport[]);
  assert.equal(reached.P0, "exists");
  assert.equal(reached.P1, "failed");
  assert.ok(["P3", "P4", "P5", "P6", "P7", "P8"].every((id) => reached[id] === "skipped"), JSON.stringify(reached));
  assert.equal(ws.world.subdomain, null);
  assert.equal(readSiteDeploy(SLUG)?.cloudflare?.subdomain, undefined);
  assert.equal(ws.world.repos.size, 0);

  // The first name is free again: the run takes it and goes on to the end.
  ws.world.takenSubdomains = new Set([`${SLUG}-site`]);
  const resumed = asDone(await provision(ws));
  assert.equal(states(resumed.steps).P1, "done");
  assert.equal(ws.world.subdomain, SLUG);
  assert.equal(readSiteDeploy(SLUG)?.cloudflare?.subdomain, SLUG);
});

test("P3 registered the key but its record cannot be written: the step fails, and a rerun registers nothing twice", async (t) => {
  const ws = await workspace(t);
  const siteJson = join(ws.base, "sites", SLUG, "site.json");
  const saved = readFileSync(siteJson);
  const inner = ws.deps.fetch;
  let broken = false;
  // Once Cloudflare has registered the key, `site.json` becomes a folder: reading and writing it both fail.
  ws.deps.fetch = async (target, init) => {
    const answer = await inner(target, init);
    if (!broken && (init.method ?? "GET").toUpperCase() === "POST" && target === `${CF}/accounts/${ACCOUNT}/builds/tokens`) {
      broken = true;
      rmSync(siteJson);
      mkdirSync(siteJson);
    }
    return answer;
  };
  const err = await refusal(() => provision(ws));
  assertNoSecret(err);
  assert.equal(broken, true);
  assert.equal(ws.world.buildTokens.length, 1, "the key is registered at Cloudflare");
  const reached = states(err.details.steps as StepReport[]);
  assert.equal(reached.P1, "done");
  assert.equal(reached.P3, "failed");
  assert.equal(reached.P4, "skipped");
  assert.equal(ws.world.repos.size, 0);

  // The disk is fine again: the rerun finds the registered key and does not register it a second time.
  rmSync(siteJson, { recursive: true });
  writeFileSync(siteJson, saved);
  ws.deps.fetch = inner;
  const resumed = asDone(await provision(ws));
  assert.equal(states(resumed.steps).P3, "exists");
  assert.equal(ws.world.buildTokens.length, 1);
  assert.equal(callsTo(ws, "POST", `${CF}/accounts/${ACCOUNT}/builds/tokens`), 1);
});

test("P4 answered 502: the step fails with no secret in the error, and a rerun creates the repository once", async (t) => {
  const ws = await workspace(t);
  answerOnce(ws, "POST", `${GH}/orgs/${ORG}/repos`, 502, `Bad Gateway for ${GH_TOKEN}`);
  const err = await refusal(() => provision(ws));
  assert.equal(err.code, "provider_error");
  assert.equal(err.details.status, 502);
  assertNoSecret(err);
  const reached = states(err.details.steps as StepReport[]);
  assert.equal(reached.P1, "done");
  assert.equal(reached.P3, "done");
  assert.equal(reached.P4, "failed");
  assert.ok(["P5", "P6", "P7", "P8"].every((id) => reached[id] === "skipped"), JSON.stringify(reached));
  assert.equal(ws.world.repos.size, 0);
  assert.equal(ws.world.main, null);

  ws.world.calls.length = 0;
  const resumed = asDone(await provision(ws));
  assert.equal(states(resumed.steps).P1, "exists");
  assert.equal(states(resumed.steps).P3, "exists");
  assert.equal(states(resumed.steps).P4, "done");
  assert.equal(ws.world.repos.size, 1);
  assert.equal(ws.world.buildTokens.length, 1);
  assert.equal(callsTo(ws, "POST", `${CF}/accounts/${ACCOUNT}/builds/tokens`), 0);
  assert.equal(callsTo(ws, "PUT", `${CF}/accounts/${ACCOUNT}/workers/subdomain`), 0);
  assert.equal(callsTo(ws, "POST", `${GH}/orgs/${ORG}/repos`), 1);
});

test("P5 answered 502: the step fails with no secret in the error, and a rerun makes no second Worker, key or repository", async (t) => {
  const ws = await workspace(t);
  answerOnce(ws, "POST", `${CF}/accounts/${ACCOUNT}/builds/triggers`, 502, `Bad Gateway for ${CF_TOKEN} and ${DOCTOR_KEY}`);
  const err = await refusal(() => provision(ws));
  assert.equal(err.code, "provider_error");
  assert.equal(err.details.status, 502);
  assertNoSecret(err);
  const reached = states(err.details.steps as StepReport[]);
  assert.equal(reached.P4, "done");
  assert.equal(reached.P5, "failed");
  assert.ok(["P6", "P7", "P8"].every((id) => reached[id] === "skipped"), JSON.stringify(reached));
  assert.equal(ws.world.triggers.length, 0);
  assert.equal(ws.world.main, null);

  ws.world.calls.length = 0;
  const resumed = asDone(await provision(ws));
  assert.equal(states(resumed.steps).P4, "exists");
  assert.equal(states(resumed.steps).P5, "done");
  assert.equal(ws.world.scripts.length + ws.world.workersWithoutCode.length, 1);
  assert.equal(ws.world.triggers.length, 1);
  assert.equal(ws.world.repos.size, 1);
  assert.equal(ws.world.buildTokens.length, 1);
  assert.equal(callsTo(ws, "POST", `${GH}/orgs/${ORG}/repos`), 0);
  assert.equal(callsTo(ws, "POST", `${CF}/accounts/${ACCOUNT}/builds/tokens`), 0);
  assert.equal(callsTo(ws, "POST", `${CF}/accounts/${ACCOUNT}/workers/workers`), 0);
});

test("the first push runs the pre-publish checks: a blocking finding stops it before any write", async (t) => {
  const ws = await workspace(t);
  const asked: string[] = [];
  ws.deps.checks = async (slug) => {
    asked.push(slug);
    const fields = [{ label: "Επικοινωνία → Τηλέφωνο", path: ["contact", "phone"] }];
    return { blocking: ["Το περιεχόμενο έχει ακόμη τα στοιχεία του ιατρού του παραδείγματος."], warnings: ["Λείπει ο τομέας."], fields };
  };
  const err = await refusal(() => provisionSite(SLUG, request(), ws.deps));
  assert.equal(err.code, "checks_failed");
  assert.deepEqual(err.details.blocking, ["Το περιεχόμενο έχει ακόμη τα στοιχεία του ιατρού του παραδείγματος."]);
  // The dialog's «Μετάβαση» list.
  assert.deepEqual(err.details.fields, [{ label: "Επικοινωνία → Τηλέφωνο", path: ["contact", "phone"] }]);
  assert.deepEqual(asked, [SLUG]);
  assert.deepEqual(writes(ws.world), []);
  assert.equal(ws.world.main, null);

  // Only warnings: shown above the plan, and the run goes ahead.
  ws.deps.checks = async () => ({ blocking: [], warnings: ["Λείπει ο τομέας."] });
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.deepEqual(plan.warnings, [ONE_PASS_WARNING, "Λείπει ο τομέας.", FIRST_BUILD_WARNING]);
  asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  assert.notEqual(ws.world.main, null);

  // Once main has content, provisioning pushes nothing more, and the checks are «Δημοσίευση»'s again.
  asked.length = 0;
  ws.deps.checks = async (slug) => {
    asked.push(slug);
    return { blocking: ["x"], warnings: [] };
  };
  asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.deepEqual(asked, []);
});

test("a repository by the site's name that belongs to another site is refused, never adopted", async (t) => {
  const ws = await workspace(t);
  // The org already has dr-dokimi from a site deleted here that is still live: content on main, its own backup.
  ws.world.repos.set(`${ORG}/${SLUG}`, { id: 4242, private: true });
  ws.world.main = "e".repeat(40);
  ws.world.contentBlob = "f".repeat(40);
  ws.world.backupSiteId = "another-site-id";
  const err = await refusal(() => provisionSite(SLUG, request(), ws.deps));
  assert.equal(err.code, "exists");
  assert.match(err.message, /ανήκει σε άλλον ιστότοπο/);
  assert.deepEqual(writes(ws.world), []);
  assert.equal(readSiteDeploy(SLUG)?.github ?? null, null);

  // Its own backup names this site: it is this site's repository after all.
  ws.world.backupSiteId = readSiteId(SLUG);
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.equal(states(plan.steps).P4, "exists");
});

test("P8 never records as published a content blob this editor did not push", async (t) => {
  const ws = await workspace(t);
  ws.world.repos.set(`${ORG}/${SLUG}`, { id: 4242, private: true });
  ws.world.backupSiteId = readSiteId(SLUG);
  ws.world.main = "e".repeat(40);
  ws.world.contentBlob = "f".repeat(40);
  asDone(await provision(ws));
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedContentBlob ?? null, null);
});

test("a build trigger that drifted from Restoria's settings is patched back, only what differs", async (t) => {
  const ws = await workspace(t);
  asDone(await provision(ws));
  // Edited in the dashboard (or made before the offline guard joined the deploy command).
  ws.world.triggers[0].deploy_command = "npx wrangler deploy";
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.equal(states(plan.steps).P5, "will_create");
  assert.match(plan.steps.find((step) => step.id === "P5")?.detail ?? "", /deploy_command/);
  asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  assert.deepEqual(ws.world.triggerPatches, [["deploy_command"]]);
  assert.equal(ws.world.triggers[0].deploy_command, DEPLOY_COMMAND);
  assert.equal(ws.world.triggers.length, 1, "never a second trigger");
});

test("a new Doctor's key pasted into the repair run: the trigger builds with the new Builds token", async (t) => {
  const ws = await workspace(t);
  asDone(await provision(ws));
  const oldBuildToken = ws.world.triggers[0].build_token_uuid;
  // RUNBOOK §2c: the old key stopped working; the Doctor logs in and a new one is made and pasted.
  ws.world.triggerPatches.length = 0;
  const plan = asPlan(await provisionSite(SLUG, request({ doctorBuildKey: NEW_DOCTOR_KEY }), ws.deps));
  assert.equal(states(plan.steps).P3, "will_create");
  assert.equal(states(plan.steps).P5, "will_create", "the trigger must follow the new key, not stay «υπάρχει ήδη»");
  assert.match(plan.steps.find((step) => step.id === "P5")?.detail ?? "", /νέο κλειδί κατασκευής/);

  asDone(await provisionSite(SLUG, request({ doctorBuildKey: NEW_DOCTOR_KEY, confirm: true, planHash: plan.planHash }), ws.deps));
  const newBuildToken = ws.world.buildTokens.at(-1)?.build_token_uuid;
  assert.equal(readSiteDeploy(SLUG)?.cloudflare?.deployTokenId, NEW_DOCTOR_TOKEN_ID);
  assert.notEqual(newBuildToken, oldBuildToken);
  assert.equal(ws.world.triggers[0].build_token_uuid, newBuildToken);
  assert.deepEqual(ws.world.triggerPatches, [["build_token_uuid"]], "only the token is patched");
  assert.equal(ws.world.triggers.length, 1, "never a second trigger");
  // And then it is settled: without a key, site.json names the new one.
  assert.equal(states(asPlan(await provisionSite(SLUG, request({ doctorBuildKey: undefined }), ws.deps)).steps).P5, "exists");
});

test("a site without a domain builds with its workers.dev address as the canonical URL, set before the first push", async (t) => {
  const ws = await workspace(t);
  assert.equal(readSite(SLUG).content.identity.domain, null, "a blank site has no domain");
  const done = asDone(await provision(ws));
  const trigger = ws.world.triggers[0].trigger_uuid;
  assert.deepEqual(ws.world.buildVariables.get(trigger)?.[FALLBACK_SERVER_URL_VARIABLE], { value: done.url, is_secret: false });
  assert.equal(ws.world.variablesBeforeFirstPush, true);

  // Removed on Cloudflare: the next run names it and sets it again, and nothing else.
  ws.world.buildVariables.set(trigger, {});
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.equal(states(plan.steps).P5, "will_create");
  assert.match(plan.steps.find((step) => step.id === "P5")?.detail ?? "", /διεύθυνση του ιστότοπου/);
  asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  assert.equal(ws.world.buildVariables.get(trigger)?.[FALLBACK_SERVER_URL_VARIABLE]?.value, done.url);
  assert.deepEqual(ws.world.triggerPatches, [], "the trigger itself is untouched");
});

/** The site's document with `identity.domain` = `domain` (the client file's planned domain). */
function planDomain(ws: Workspace, domain: string): void {
  const siteFile = join(ws.base, "sites", SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(siteFile, "utf8"));
  document.identity.domain = domain;
  writeFileSync(siteFile, `${JSON.stringify(document, null, 2)}\n`);
}

test("P5: a planned domain not connected yet builds with the workers.dev address as RESTORIA_PUBLIC_ORIGIN", async (t) => {
  // Test handover finding 18: the planned domain in the content is not an address yet.
  const ws = await workspace(t);
  planDomain(ws, "dr-dokimi.example");
  const done = asDone(await provision(ws));
  const trigger = ws.world.triggers[0].trigger_uuid;
  assert.deepEqual(ws.world.buildVariables.get(trigger)?.[PUBLIC_ORIGIN_VARIABLE], { value: done.url, is_secret: false });
  assert.equal(ws.world.variablesBeforeFirstPush, true, "the first build already uses it");
  assert.equal(readSiteDeploy(SLUG)?.domain, null);
});

test("P5: once the planned domain is connected to the Worker, the next check records it and the build uses it", async (t) => {
  const ws = await workspace(t);
  planDomain(ws, "Dr-Dokimi.example");
  asDone(await provision(ws));
  const trigger = ws.world.triggers[0].trigger_uuid;

  // Connected by hand in the Cloudflare dashboard: «Επισκευή δημοσίευσης…» notices it.
  ws.world.workerDomains = ["dr-dokimi.example"];
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.equal(states(plan.steps).P5, "will_create");
  assert.match(plan.steps.find((step) => step.id === "P5")?.detail ?? "", /διεύθυνση του ιστότοπου/);
  asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  assert.equal(ws.world.buildVariables.get(trigger)?.[PUBLIC_ORIGIN_VARIABLE]?.value, "https://dr-dokimi.example");
  assert.equal(readSiteDeploy(SLUG)?.domain, "dr-dokimi.example");
  assert.equal(states(asPlan(await provisionSite(SLUG, request(), ws.deps)).steps).P5, "exists");
});

test("P5: a site without a planned domain never asks for the Worker's domains", async (t) => {
  const ws = await workspace(t);
  asDone(await provision(ws));
  asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.equal(ws.world.calls.some((call) => call.url.includes("/workers/domains")), false);
});

test("a taken workers.dev name falls back to <slug>-site", async (t) => {
  const ws = await workspace(t);
  ws.world.takenSubdomains.add(SLUG);
  const done = asDone(await provision(ws));
  assert.equal(ws.world.subdomain, `${SLUG}-site`);
  assert.equal(done.url, `https://${SLUG}.${SLUG}-site.workers.dev`);
});

test("a new site without the Doctor's key stops at P3 «χρειάζεται εσάς» with the steps; the Owner's keys are never read", async (t) => {
  const ws = await workspace(t);
  const plan = asPlan(await provisionSite(SLUG, request({ doctorBuildKey: undefined }), ws.deps));
  const p3 = plan.steps.find((step) => step.id === "P3");
  assert.equal(p3?.state, "needs_you");
  // The step's page is Cloudflare's form with every permission ticked; the printed guide stays for a Doctor on his own.
  assert.equal(p3?.manual?.url, DOCTOR_KEY_FORM_URL);
  assert.match(DOCTOR_KEY_FORM_URL, /^https:\/\/dash\.cloudflare\.com\/profile\/api-tokens\?permissionGroupKeys=.+&name=restoria-build$/);
  assert.match(p3?.manual?.instructions ?? "", /«Εκτύπωση οδηγίας κλειδιού κατασκευής…»/);
  assert.doesNotMatch(p3?.manual?.instructions ?? "", /Start from scratch/);
  assert.ok(["P4", "P5", "P6", "P7", "P8"].every((id) => states(plan.steps)[id] === "skipped"));
  const done = asDone(await provisionSite(SLUG, request({ doctorBuildKey: undefined, confirm: true, planHash: plan.planHash }), ws.deps));
  assert.equal(states(done.steps).P1, "done");
  assert.equal(states(done.steps).P3, "needs_you");
  // P0's check of the editor's own key (`/user/tokens/verify`) is the only call under `/user/tokens`.
  const ownerKeyCalls = ws.world.calls.filter((call) => call.url.startsWith(`${CF}/user/tokens`) && call.url !== `${CF}/user/tokens/verify`);
  assert.deepEqual(ownerKeyCalls, [], "no call to the Owner's keys");
  assert.deepEqual(ws.world.tokens, [], "no key under the Owner's login");
  assert.deepEqual(ws.world.buildTokens, []);
});

test("the Doctor's key is registered as the account's build key under the site's name; nothing is made under the Owner", async (t) => {
  const ws = await workspace(t);
  const done = asDone(await provision(ws));
  assert.equal(states(done.steps).P3, "done");
  assert.deepEqual(
    ws.world.buildTokens.map((token) => [token.build_token_name, token.cloudflare_token_id]),
    [[doctorBuildTokenName(SLUG), DOCTOR_TOKEN_ID]],
  );
  assert.equal(ws.world.triggers[0].build_token_uuid, ws.world.buildTokens[0].build_token_uuid);
  assert.deepEqual(ws.world.tokens, []);
  assert.equal(ws.world.calls.some((call) => call.method === "POST" && call.url === `${CF}/user/tokens`), false);
  // Later runs find it without the key.
  assert.equal(states(asPlan(await provisionSite(SLUG, request({ doctorBuildKey: undefined }), ws.deps)).steps).P3, "exists");
});

test("a repair with no pasted key uses the Doctor's key the editor stored for the site (RS-AUTO-06-c)", async (t) => {
  const ws = await workspace(t);
  await writeSiteKey(SLUG, "build", DOCTOR_KEY, new Date("2026-12-09T10:00:00.000Z"));
  const plan = asPlan(await provisionSite(SLUG, request({ doctorBuildKey: undefined }), ws.deps));
  assert.equal(states(plan.steps).P3, "will_create");
  assert.match(plan.steps.find((step) => step.id === "P3")?.detail ?? "", /αποθηκευμένο στον επεξεργαστή/);
  const done = asDone(await provisionSite(SLUG, request({ doctorBuildKey: undefined, confirm: true, planHash: plan.planHash }), ws.deps));
  assert.equal(states(done.steps).P3, "done");
  assert.deepEqual(
    ws.world.buildTokens.map((token) => [token.build_token_name, token.cloudflare_token_id]),
    [[doctorBuildTokenName(SLUG), DOCTOR_TOKEN_ID]],
  );
  assert.equal(readSiteDeploy(SLUG)?.cloudflare?.deployTokenId, DOCTOR_TOKEN_ID);
});

test("a stored key Cloudflare no longer accepts is not used: the repair still asks for a new one", async (t) => {
  const ws = await workspace(t);
  await writeSiteKey(SLUG, "build", "stale-stored-build-key-0123456789abc", new Date("2026-12-09T10:00:00.000Z"));
  const plan = asPlan(await provisionSite(SLUG, request({ doctorBuildKey: undefined }), ws.deps));
  assert.equal(states(plan.steps).P3, "needs_you");
  assert.deepEqual(ws.world.buildTokens, []);
});

test("a key Cloudflare does not accept is refused in the dry run, on the key's field, before anything runs", async (t) => {
  const ws = await workspace(t);
  ws.world.doctorKeyActive = false;
  const err = await refusal(() => provisionSite(SLUG, request(), ws.deps));
  assert.equal(err.code, "invalid_request");
  assert.equal(err.details.field, "doctorBuildKey");
  assert.match(err.message, /δεν δέχεται αυτό το κλειδί/);
  assert.equal(err.message.includes(DOCTOR_KEY), false);
  assert.deepEqual(writes(ws.world), []);
});

test("a key that does not reach the site's account is refused with what to fix", async (t) => {
  const ws = await workspace(t);
  ws.world.doctorKeyReachesAccount = false;
  const err = await refusal(() => provisionSite(SLUG, request(), ws.deps));
  assert.equal(err.details.field, "doctorBuildKey");
  assert.match(err.message, /«Account Settings: Read»/);
  assert.deepEqual(writes(ws.world), []);
});

test("a pasted value not shaped like a key is refused before any call; a padded key is trimmed", async () => {
  const err = await refusal(async () => parseProvisionRequest({ accountId: ACCOUNT, doctorBuildKey: "not a key" }));
  assert.equal(err.details.field, "doctorBuildKey");
  assert.equal(parseProvisionRequest({ accountId: ACCOUNT, doctorBuildKey: ` ${DOCTOR_KEY} ` }).doctorBuildKey, DOCTOR_KEY);
  assert.equal(parseProvisionRequest({ accountId: ACCOUNT }).doctorBuildKey, undefined);
});

test("a site set up with the Owner's deploy key before plan 66 keeps it: P3 «υπάρχει ήδη» without a key", async (t) => {
  const ws = await workspace(t);
  asDone(await provision(ws));
  // As dr-deigmatias: the Owner's restoria-deploy-<slug>, registered in the account, named by site.json.
  ws.world.buildTokens.length = 0;
  ws.world.tokens.push({ id: "tok-old", name: `restoria-deploy-${SLUG}` });
  ws.world.buildTokens.push({ build_token_uuid: "bt-old", cloudflare_token_id: "tok-old", build_token_name: `restoria-deploy-${SLUG}` });
  updateSiteDeploy(SLUG, { cloudflare: { accountId: ACCOUNT, deployTokenId: "tok-old" } });
  const plan = asPlan(await provisionSite(SLUG, request({ doctorBuildKey: undefined }), ws.deps));
  assert.equal(states(plan.steps).P3, "exists");
  assert.equal(plan.steps.find((step) => step.id === "P3")?.detail, `restoria-deploy-${SLUG}`);
});

test("Cloudflare not yet allowed into GitHub: P5 «χρειάζεται εσάς» with the GitHub apps link, later steps skipped", async (t) => {
  const ws = await workspace(t);
  ws.world.refuseConnection = true;
  const done = asDone(await provision(ws));
  const p5 = done.steps.find((step) => step.id === "P5");
  assert.equal(p5?.state, "needs_you");
  // The Cloudflare app's installation is not listed: the link falls back to the organization's installed apps.
  assert.equal(p5?.manual?.url, `https://github.com/organizations/${ORG}/settings/installations`);
  assert.ok(["P6", "P7", "P8"].every((id) => states(done.steps)[id] === "skipped"));
  assert.equal(ws.world.main, null);
  // P1 already wrote the Worker name, and the backup the repository: the site is still not set up, so the card
  // and the editor keep offering «Πρώτη δημοσίευση…» and every other operation refuses.
  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.cloudflare?.workerName, SLUG);
  assert.equal(publishInfoOf(deploy).provisioned, false);
  assert.throws(() => requireProvisioned(SLUG), (err: unknown) => err instanceof SiteError && err.code === "not_provisioned");
  // Running it again resumes at P5.
  ws.world.refuseConnection = false;
  const resumed = asDone(await provision(ws));
  assert.equal(states(resumed.steps).P8, "done");
  assert.equal(publishInfoOf(readSiteDeploy(SLUG)).provisioned, true);
});


test("in the English editor the plan's step lines are English: no Greek fixed detail is left (live run 2026-12-10)", async (t) => {
  const ws = await workspace(t);
  await setUiLanguage("en");
  try {
    const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
    const details = plan.steps.map((step) => step.detail ?? "");
    for (const id of ["P5", "P7", "P8"]) {
      const detail = plan.steps.find((step) => step.id === id)?.detail ?? "";
      assert.doesNotMatch(detail, /[Ͱ-Ͽ]/, `${id}: ${detail}`);
    }
    assert.ok(details.some((detail) => detail.includes("build and publish on every send to GitHub")));
  } finally {
    await setUiLanguage("el");
  }
});

test("P5 «χρειάζεται εσάς» links straight to the Cloudflare app's settings on the organization, where its repository list is", async (t) => {
  const ws = await workspace(t);
  ws.world.refuseConnection = true;
  ws.world.cloudflareAppInstallation = 168284014;
  const done = asDone(await provision(ws));
  const p5 = done.steps.find((step) => step.id === "P5");
  assert.equal(p5?.state, "needs_you");
  assert.equal(p5?.manual?.url, `https://github.com/organizations/${ORG}/settings/installations/168284014`);
  assert.match(p5?.manual?.instructions ?? "", new RegExp(`διαλέξτε το ${SLUG} και πατήστε Save`));
});
test("a run resumed after the GitHub connection stop reuses the Worker it made, which the scripts list does not show (task 7)", async (t) => {
  const ws = await workspace(t);
  ws.world.codelessUnlisted = true;
  ws.world.refuseConnection = true;
  const stopped = asDone(await provision(ws));
  assert.equal(states(stopped.steps).P5, "needs_you");
  assert.equal(ws.world.workersWithoutCode.length, 1, "P5 made the Worker before the connection was refused");
  ws.world.refuseConnection = false;
  const resumed = asDone(await provision(ws));
  assert.equal(states(resumed.steps).P5, "done", "no second Worker, no 409");
  assert.equal(ws.world.workersWithoutCode.length, 1);
  assert.ok(ws.world.triggers.every((trigger) => trigger.tag === ws.world.workersWithoutCode[0].tag), "the trigger builds the Worker made first");
});

test("a resumed run whose main was pushed earlier starts the first build itself", async (t) => {
  const ws = await workspace(t);
  ws.world.refuseConnection = true;
  asDone(await provision(ws));
  // The operator connected GitHub; meanwhile main had been pushed by an earlier run (no trigger then, no build).
  ws.world.refuseConnection = false;
  const copy = join(ws.repos, "seeded-before");
  mkdirSync(copy, { recursive: true });
  await git(copy, "init", "-q", "-b", "main");
  writeFileSync(join(copy, "README.md"), "x\n");
  await git(copy, "add", "-A");
  await git(copy, "commit", "-q", "-m", "earlier");
  ws.world.main = await git(copy, "rev-parse", "HEAD");
  const done = asDone(await provision(ws));
  assert.equal(states(done.steps).P6, "exists");
  assert.equal(states(done.steps).P7, "done");
  assert.equal(ws.world.manualBuilds, 1);
});

test("a build still running when the wait ends is «σε εξέλιξη», not a failure", async (t) => {
  const ws = await workspace(t);
  const fetch = ws.deps.fetch;
  ws.deps.fetch = async (url, init) => (url.endsWith("/build-info.json") ? reply({ error: "not yet" }, 404) : fetch(url, init));
  const done = asDone(await provision(ws));
  assert.equal(states(done.steps).P7, "running");
  assert.equal(states(done.steps).P8, "done");
});

/** The GETs of the live site's `/build-info.json` and of the Worker's build list, in `world.calls`. */
function waitCalls(world: World): { buildInfo: number; buildList: number } {
  const gets = world.calls.filter((call) => call.method === "GET");
  return {
    buildInfo: gets.filter((call) => call.url.endsWith("/build-info.json")).length,
    buildList: gets.filter((call) => /\/builds\/workers\/[^/]+\/builds\?/.test(call.url)).length,
  };
}

const TOKEN_FAILURE = "Failed: The build token selected for this build has been deleted or rolled. Select another build token.";

test("a failed first build stops P7 on the first look that sees it, with Cloudflare's reason and the build's page", async (t) => {
  const ws = await workspace(t);
  ws.deps.pollAttempts = 10;
  ws.world.buildOutcome = "fail";
  ws.world.failureLog = { lines: [[1, "Initializing build environment..."], [2, TOKEN_FAILURE]], cursor: "", truncated: false };
  const done = asDone(await provision(ws));
  const p7 = done.steps.find((step) => step.id === "P7");
  assert.equal(p7?.state, "needs_you");
  assert.equal(p7?.detail, BUILD_FAILED_DETAIL);
  const build = String(ws.world.builds[0].build_uuid);
  assert.equal(p7?.manual?.url, `https://dash.cloudflare.com/${ACCOUNT}/workers/services/view/${SLUG}/production/builds/${build}`);
  assert.ok(p7?.manual?.instructions.includes(`«${TOKEN_FAILURE}»`), p7?.manual?.instructions);
  assert.ok(p7?.manual?.instructions.includes(BUILD_TOKEN_HINT));
  assert.ok(p7?.manual?.instructions.includes(BUILD_NOT_LIVE), "the failed build is the safety step: nothing went online");
  assert.equal(states(done.steps).P8, "skipped");
  assert.deepEqual(done.warnings, [STOPPED_FOR_YOU_WARNING]);
  assert.deepEqual(waitCalls(ws.world), { buildInfo: 0, buildList: 1 }, "no five-minute wait");
  // The new GETs are in the audit log with their step.
  const audit = readFileSync(join(ws.audit, `${SLUG}.jsonl`), "utf8");
  assert.ok(audit.includes(`"step":"P7","action":"cloudflare GET /accounts/${ACCOUNT}/builds/builds/${build}/logs"`), "the log GET is audited under P7");
});

test("a failed build whose log answers 404 still stops P7, with the build's page and no reason", async (t) => {
  const ws = await workspace(t);
  ws.deps.pollAttempts = 10;
  ws.world.buildOutcome = "fail";
  const done = asDone(await provision(ws));
  const p7 = done.steps.find((step) => step.id === "P7");
  assert.equal(p7?.state, "needs_you");
  assert.match(p7?.manual?.url ?? "", /\/production\/builds\/build-\d+$/);
  assert.equal(p7?.manual?.instructions.includes("Το Cloudflare γράφει"), false);
  assert.equal(p7?.manual?.instructions.includes(BUILD_TOKEN_HINT), false);
});

test("a resumed run after a failed build starts a new one and does not stop on the old failure", async (t) => {
  const ws = await workspace(t);
  ws.world.buildOutcome = "fail";
  assert.equal(states(asDone(await provision(ws)).steps).P7, "needs_you");
  ws.world.buildOutcome = "success";
  const done = asDone(await provision(ws));
  assert.equal(states(done.steps).P7, "done");
  assert.equal(ws.world.manualBuilds, 1);
});

/** Save the site's document with one service more: a new local revision, as the editor would. */
function saveNewRevision(ws: Workspace): void {
  const site = readSite(SLUG);
  const document = JSON.parse(readFileSync(join(ws.base, "sites", SLUG, "content", "content.json"), "utf8"));
  document.practice.services = [{ slug: "exetasi", name: { el: "Εξέταση", en: "Exam" }, description: { el: "Σύντομα.", en: "Short." } }];
  saveSiteContent(SLUG, document, { ifMatch: { siteId: site.meta.siteId, revision: site.meta.revision }, reason: "manual" });
}

test("one pass: a first publish resumed after a failed build sends the newer files in P6, then builds and records them", async (t) => {
  const ws = await workspace(t);
  ws.world.buildOutcome = "fail";
  assert.equal(states(asDone(await provision(ws)).steps).P7, "needs_you");
  const firstPush = ws.world.main;
  saveNewRevision(ws);
  ws.world.buildOutcome = "success";
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  const p6 = plan.steps.find((step) => step.id === "P6");
  assert.equal(p6?.state, "will_create");
  assert.equal(p6?.detail, RESEND_DETAIL);
  assert.equal(states(plan.steps).P7, "will_create");
  const done = asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  assert.equal(states(done.steps).P6, "done");
  assert.equal(states(done.steps).P7, "done");
  assert.notEqual(ws.world.main, firstPush, "the newer files were pushed on top");
  assert.equal(ws.world.live, ws.world.main);
  const sent = JSON.parse(readFileSync(join(ws.repos, SLUG, "content", "content.json"), "utf8"));
  assert.equal(sent.practice.services[0].slug, "exetasi");
  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.github?.lastPublishedSha, ws.world.main);
  assert.equal(deploy?.github?.publishedRevision, readSite(SLUG).meta.revision);
});

/** The site's contact e-mail saved (a new local revision). */
function saveContactEmail(email: string): void {
  const site = readSite(SLUG);
  saveSiteContent(SLUG, { ...site.content, contact: { ...site.content.contact, email } }, { ifMatch: { siteId: site.meta.siteId, revision: site.meta.revision }, reason: "manual" });
}

test("the first push writes the contact e-mail over the placeholder and records it as the form destination (RS-UX-FIX-06)", async (t) => {
  const ws = await workspace(t);
  saveContactEmail("info@iatreio.gr");
  asDone(await provision(ws));
  assert.match(readFileSync(join(ws.repos, SLUG, "wrangler.jsonc"), "utf8"), /"destination_address"\s*:\s*"info@iatreio\.gr"/);
  assert.equal(readSiteDeploy(SLUG)?.github?.formDestination, "info@iatreio.gr");
});

test("a resend that writes a new contact e-mail records it as the form destination", async (t) => {
  const ws = await workspace(t);
  saveContactEmail("info@iatreio.gr");
  ws.world.buildOutcome = "fail";
  assert.equal(states(asDone(await provision(ws)).steps).P7, "needs_you");
  saveContactEmail("new@iatreio.gr");
  ws.world.buildOutcome = "success";
  asDone(await provision(ws));
  assert.match(readFileSync(join(ws.repos, SLUG, "wrangler.jsonc"), "utf8"), /"destination_address"\s*:\s*"new@iatreio\.gr"/);
  assert.equal(readSiteDeploy(SLUG)?.github?.formDestination, "new@iatreio.gr");
});

/** The site's switch «Εκτός μηχανών αναζήτησης» saved as `noindex` (a new local revision). */
function saveNoindex(noindex: boolean): void {
  const site = readSite(SLUG);
  saveSiteContent(SLUG, { ...site.content, identity: { ...site.content.identity, noindex } }, { ifMatch: { siteId: site.meta.siteId, revision: site.meta.revision }, reason: "manual" });
}

test("a resend that opens the site to Google says so in P6; one that keeps the switch as GitHub has it, does not", async (t) => {
  const ws = await workspace(t);
  ws.world.buildOutcome = "fail";
  assert.equal(states(asDone(await provision(ws)).steps).P7, "needs_you");
  const published = JSON.parse(ws.world.mainContent ?? "null");
  assert.equal(published.identity.noindex, true, "the first push was hidden from search engines");

  // Hidden online, the local switch off: the resend opens the site.
  saveNoindex(false);
  const opens = asPlan(await provisionSite(SLUG, request(), ws.deps)).steps.find((step) => step.id === "P6");
  assert.equal(opens?.state, "will_create");
  assert.ok(opens?.detail?.includes(OPENS_TO_SEARCH_SENTENCE), opens?.detail);

  // The published document cannot be read: counted as hidden, so it still says so.
  const readable = ws.world.mainContent;
  ws.world.mainContent = null;
  const unreadable = asPlan(await provisionSite(SLUG, request(), ws.deps)).steps.find((step) => step.id === "P6");
  assert.ok(unreadable?.detail?.includes(OPENS_TO_SEARCH_SENTENCE), unreadable?.detail);

  // Already open online: nothing opens.
  ws.world.mainContent = JSON.stringify({ ...published, identity: { ...published.identity, noindex: false } });
  const open = asPlan(await provisionSite(SLUG, request(), ws.deps)).steps.find((step) => step.id === "P6");
  assert.ok(!open?.detail?.includes(OPENS_TO_SEARCH_SENTENCE), open?.detail);

  // Still hidden locally: nothing opens either.
  ws.world.mainContent = readable;
  saveNoindex(true);
  const hidden = asPlan(await provisionSite(SLUG, request(), ws.deps)).steps.find((step) => step.id === "P6");
  assert.ok(!hidden?.detail?.includes(OPENS_TO_SEARCH_SENTENCE), hidden?.detail);
});

/** A new commit on the engine's main after the site's first push (e.g. the fix its failed build needed); its id. */
async function engineFix(ws: Workspace): Promise<string> {
  writeFileSync(join(ws.engine, "engine-fix.txt"), "fixed\n");
  await git(ws.engine, "add", "-A");
  await git(ws.engine, "commit", "-q", "-m", "fix the build");
  return git(ws.engine, "rev-parse", "HEAD");
}

test("one pass: a first publish resumed after a failed build brings the engine's newer main in P6, on top of its first push (plan 40)", async (t) => {
  const ws = await workspace(t);
  ws.world.buildOutcome = "fail";
  assert.equal(states(asDone(await provision(ws)).steps).P7, "needs_you");
  const firstPush = ws.world.main;
  const fixed = await engineFix(ws);
  ws.world.buildOutcome = "success";
  const asked: PrePublishCheckOptions[] = [];
  ws.deps.checks = async (_slug, options = {}) => {
    asked.push(options);
    return { blocking: [], warnings: [] };
  };
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  const p6 = plan.steps.find((step) => step.id === "P6");
  assert.equal(p6?.state, "will_create");
  assert.ok(p6?.detail?.includes(fixed.slice(0, 7)), p6?.detail);
  assert.equal(asked[0]?.bringsEngine, true, "no «older engine» warning for the push that brings it");

  const done = asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  assert.equal(states(done.steps).P6, "done");
  assert.equal(states(done.steps).P7, "done");
  const copy = join(ws.repos, SLUG);
  assert.equal(readFileSync(join(copy, "engine-fix.txt"), "utf8"), "fixed\n", "the engine's fix is in the pushed copy");
  assert.equal(await git(copy, "rev-parse", "HEAD~1"), firstPush, "on top of the first push, never over it");
  assert.equal(await git(copy, "log", "-1", "--format=%s"), `chore(site): seed ${SLUG} again from restoria ${fixed.slice(0, 7)}`);
  assert.equal(ws.world.live, ws.world.main);
  // The site's own files and ids, as the first seed made them.
  assert.equal(readFileSync(join(copy, "content", "content.json"), "utf8"), readFileSync(join(ws.base, "sites", SLUG, "content", "content.json"), "utf8"));
  assert.equal(existsSync(join(copy, "public", "images", "site-photo.txt")), true);
  assert.equal(existsSync(join(copy, "templates")), false, "Restoria-only paths stay stripped");
  assert.match(readFileSync(join(copy, "wrangler.jsonc"), "utf8"), new RegExp(`"name": "${SLUG}"`));
  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.github?.engineSha, fixed);
  assert.equal(deploy?.github?.lastPublishedSha, ws.world.main);
});

/**
 * A font store that writes `content/fonts/fonts.json` with `state.list` into the working copy it is given, as the
 * real one (`store-fonts.ts`) writes the downloaded fonts; `state.calls` counts the copies it stored into.
 */
function fakeFontStore(state: { list: string; calls: number }): FontStore {
  return async (repoDir) => {
    state.calls += 1;
    mkdirSync(join(repoDir, "content", "fonts"), { recursive: true });
    writeFileSync(join(repoDir, "content", "fonts", "fonts.json"), `${state.list}\n`);
    return { changed: true, added: ["Manrope"], failed: [] };
  };
}

test("the first push (P6) stores the site's Google fonts in its one commit, so the first build never asks Google (plan 40)", async (t) => {
  const ws = await workspace(t);
  const fonts = { list: '{"fonts":"first"}', calls: 0 };
  ws.deps.storeFonts = fakeFontStore(fonts);
  asDone(await provision(ws));
  assert.equal(fonts.calls, 1, "stored once, in the confirmed run only (the dry run writes nothing)");
  const copy = join(ws.repos, SLUG);
  assert.equal(await git(copy, "show", "HEAD:content/fonts/fonts.json"), fonts.list);
  assert.equal(await git(copy, "rev-list", "--count", "HEAD"), "1", "in the seed commit itself");
});

test("a resumed first publish stores the fonts again: with the newer files, and over the engine's newer main (plan 40)", async (t) => {
  const ws = await workspace(t);
  const fonts = { list: '{"fonts":"first"}', calls: 0 };
  ws.deps.storeFonts = fakeFontStore(fonts);
  ws.world.buildOutcome = "fail";
  asDone(await provision(ws));
  const copy = join(ws.repos, SLUG);

  // The newer files on top of the first push (`stageSiteFiles`).
  saveNewRevision(ws);
  fonts.list = '{"fonts":"second"}';
  assert.equal(states(asDone(await provision(ws)).steps).P6, "done");
  assert.equal(await git(copy, "log", "-1", "--format=%s"), `content: publish revision ${readSite(SLUG).meta.revision}`);
  assert.equal(await git(copy, "show", "HEAD:content/fonts/fonts.json"), fonts.list);

  // The engine's newer main: the seed empties `content/`, so the fonts are stored again before the commit.
  await engineFix(ws);
  ws.world.buildOutcome = "success";
  fonts.list = '{"fonts":"third"}';
  asDone(await provision(ws));
  assert.match(await git(copy, "log", "-1", "--format=%s"), /^chore\(site\): seed dr-dokimi again from restoria /);
  assert.equal(await git(copy, "show", "HEAD:content/fonts/fonts.json"), fonts.list);
  assert.equal(fonts.calls, 3);
});

test("RS-SITE-LEAN-FILES: a resend that brings the engine's newer main still pushes only the keep set", async (t) => {
  const ws = await workspace(t);
  ws.world.buildOutcome = "fail";
  assert.equal(states(asDone(await provision(ws)).steps).P7, "needs_you");
  // The engine's fix also adds an editor component no page imports.
  mkdirSync(join(ws.engine, "src", "app", "admin"), { recursive: true });
  writeFileSync(join(ws.engine, "src", "app", "admin", "panel.tsx"), "export const panel = 1;\n");
  await engineFix(ws);
  ws.world.buildOutcome = "success";
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  const copy = join(ws.repos, SLUG);
  assert.equal(readFileSync(join(copy, "engine-fix.txt"), "utf8"), "fixed\n", "the engine's fix is in the pushed copy");
  assert.equal(existsSync(join(copy, "src", "app", "admin", "panel.tsx")), false, "no editor file is pushed");
  assert.equal((await git(copy, "ls-files", "src/app/admin")).trim(), "");
});

test("one pass: a test first publish run again normally sends the real copy; a set-up site never resends", async (t) => {
  const ws = await workspace(t);
  ws.world.buildOutcome = "fail";
  asDone(await provision(ws, { test: true }));
  assert.equal(readSiteDeploy(SLUG)?.test, true);
  ws.world.buildOutcome = "success";
  const done = asDone(await provision(ws));
  assert.equal(states(done.steps).P6, "done");
  assert.equal(readSiteDeploy(SLUG)?.test, false);
  // Set up now: «Έλεγχος και επισκευή» sends nothing, even with a newer local revision or a newer engine.
  saveNewRevision(ws);
  await engineFix(ws);
  const repair = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.equal(states(repair.steps).P6, "exists");
});

test("a build that succeeded but is not live yet hands over «σε εξέλιξη» at once: the status follows it (plan 62 H1)", async (t) => {
  const ws = await workspace(t);
  ws.deps.pollAttempts = 3;
  const fetch = ws.deps.fetch;
  ws.deps.fetch = async (url, init) => (url.endsWith("/build-info.json") ? reply({ error: "not yet" }, 404) : fetch(url, init));
  const done = asDone(await provision(ws));
  assert.equal(states(done.steps).P7, "running");
  assert.equal(waitCalls(ws.world).buildList, 1, "one look: the build is listed, so P7 does not wait for the live site");
});

test("a push whose build Cloudflare never lists gets one started by hand after the wait, once (plan 62 item 20)", async (t) => {
  const ws = await workspace(t);
  ws.deps.pollAttempts = 3;
  ws.world.missedPushes = true;
  const done = asDone(await provision(ws));
  assert.equal(states(done.steps).P7, "done", "the build started by hand deployed");
  assert.equal(ws.world.manualBuilds, 1);
  assert.equal(waitCalls(ws.world).buildList, 4, "three looks while waiting, one after the start");
  const started = ws.world.calls.find((call) => call.method === "POST" && /\/builds\/triggers\/[^/]+\/builds$/.test(call.url));
  assert.deepEqual(JSON.parse(started?.body ?? "{}"), { branch: "main", commit_hash: ws.world.main }, "the pushed commit, never an empty one");
  const audit = readFileSync(join(ws.audit, `${SLUG}.jsonl`), "utf8");
  assert.ok(audit.includes('"step":"P7","action":"no build listed after the push: started by hand"'));
});

test("a resumed run while its build is still running waits for that one and starts no second build", async (t) => {
  const ws = await workspace(t);
  ws.world.buildOutcome = "fail";
  assert.equal(states(asDone(await provision(ws)).steps).P7, "needs_you");
  // Meanwhile the operator retried on Cloudflare: a build of main is running.
  ws.world.builds.push({
    build_uuid: "build-running",
    status: "running",
    build_outcome: null,
    created_on: new Date().toISOString(),
    build_trigger_metadata: { commit_hash: ws.world.main, branch: "main" },
  });
  const done = asDone(await provision(ws));
  assert.equal(states(done.steps).P7, "running");
  assert.equal(ws.world.manualBuilds, 0);
});

test("every step that runs writes «step started» to the audit log, for the progress line (plan 62 item 14)", async (t) => {
  const ws = await workspace(t);
  asDone(await provision(ws));
  const lines = readFileSync(join(ws.audit, `${SLUG}.jsonl`), "utf8").trim().split("\n").map((line) => JSON.parse(line) as { step?: string; action: string });
  const started = lines.filter((line) => line.action === "step started").map((line) => line.step);
  assert.deepEqual(started, ["P1", "P3", "P4", "P5", "P6", "P7", "P8"]);
});

test("refusals: a linked site, another Cloudflare account, the wrong GitHub login, a busy site", async (t) => {
  const ws = await workspace(t);
  const linkedRepo = join(ws.base, "linked-repo");
  mkdirSync(join(linkedRepo, "content"), { recursive: true });
  writeFileSync(join(linkedRepo, "content", "content.json"), readFileSync(join(ws.base, "sites", SLUG, "content", "content.json")));
  createSite({ slug: "linked", displayName: "Linked", source: { kind: "link", path: linkedRepo } });
  assert.equal((await refusal(() => provisionSite("linked", request(), ws.deps))).code, "read_only");

  asDone(await provision(ws));
  const other = await refusal(() => provisionSite(SLUG, request({ accountId: "b".repeat(32) }), ws.deps));
  assert.equal(other.code, "invalid_request");
  assert.equal(other.details.field, "accountId");

  ws.world.login = "someone-else";
  const login = await refusal(() => provisionSite(SLUG, request(), ws.deps));
  assert.equal(login.code, "provider_auth");
  assert.match(login.message, /τεχνικό σας/);
  assert.doesNotMatch(login.message, /gh auth switch/);
  assert.ok(login.message.includes(`«${LOGIN}»`) && login.message.includes("«someone-else»"), "names the expected login and the one the key belongs to");
  ws.world.login = LOGIN;

  const release = acquireSiteLock(SLUG, "publish");
  t.after(release);
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.equal((await refusal(() => provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps))).code, "busy");
});

test("«Έλεγχος και επισκευή» of an offline site starts no build and waits for none", async (t) => {
  const ws = await workspace(t);
  asDone(await provision(ws));
  const buildsBefore = ws.world.manualBuilds;
  updateSiteDeploy(SLUG, { offline: true });
  // Offline: the address no longer answers with the published commit.
  ws.world.live = null;
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  const p7 = plan.steps.find((step) => step.id === "P7");
  assert.equal(p7?.state, "exists");
  assert.match(p7?.detail ?? "", /κρυφός από το κοινό/);
  if (plan.steps.some((step) => step.state === "will_create")) {
    asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  }
  assert.equal(ws.world.manualBuilds, buildsBefore, "no build started");
});

function filesText(folder: string, skip: ReadonlySet<string>): string {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !skip.has(entry.name))
    .filter((entry) => !join(entry.parentPath, entry.name).slice(folder.length).split(/[\\/]/).some((part) => skip.has(part)))
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
    .join("\n");
}

/** Every row of every table of the editor's database (in memory under test), as JSON. */
function databaseText(): string {
  const db = getControlPlaneDb();
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
  return tables.map(({ name }) => JSON.stringify(db.prepare(`SELECT * FROM "${name}"`).all())).join("\n");
}

test("todo p27-07: a handed-over site keeps no secret in any record left on this computer, only in the provider's secrets", async (t) => {
  const ws = await workspace(t);
  asDone(await provision(ws));
  createClient({ name: "Δρ. Δοκιμή", status: "client", specialtyId: "", city: "", email: "", phone: "", notes: "", siteSlug: SLUG });
  // «Πακέτο παράδοσης» as its route makes it (the guide's own text does not matter here).
  const pack = handoverPack(readHandoverPackFacts(SLUG, "2026-10-10"), "# Οδηγός");
  assert.equal(markSiteHandedOver(SLUG), 1);

  // Every secret the set-up touched: the settings' key, the GitHub login's token and the deploy key made for the
  // builds. Each really went to its one place, the provider.
  const secrets = [CF_TOKEN, GH_TOKEN, DOCTOR_KEY];

  // The persisted records: site.json, the document and the client file (sites), the audit log, the working copies
  // the editor pushes from, the database (clients, tasks, …) and the pack. The settings file is the one place the
  // editor's own keys live, and the engine and git's object store are not records of the site.
  const records: Record<string, string> = {
    sites: filesText(join(ws.base, "sites"), new Set()),
    audit: filesText(ws.audit, new Set()),
    repos: filesText(ws.repos, new Set([".git"])),
    database: databaseText(),
    pack,
  };
  assert.ok(records.sites.includes('"accountId"') && records.database.includes("handedOver"), "the records were read");
  for (const [name, record] of Object.entries(records)) {
    for (const secret of secrets) {
      assert.ok(!record.includes(secret), `a secret is stored in ${name}`);
      assert.ok(!record.includes(secret.slice(0, 16)), `the start of a secret is stored in ${name}`);
    }
  }
  // Plan 28 rule 3: the pack describes shared access (the Owner is a member of the Doctor's account), never a transfer.
  assert.match(pack, /Εμείς είμαστε μέλος του/);
  assert.doesNotMatch(pack, /μεταβίβα|transfer/i);
});

test("parseProvisionRequest: the account id and the flags; an older form's owner addresses are ignored", () => {
  assert.deepEqual(parseProvisionRequest({ accountId: ` ${ACCOUNT.toUpperCase()} ` }), {
    accountId: ACCOUNT,
    confirm: undefined,
    planHash: undefined,
    stepByStep: undefined,
    typedConfirmation: undefined,
  });
  const older = parseProvisionRequest({ accountId: ACCOUNT, confirm: true, planHash: "h", ownerEditing: { emails: ["owner@example.gr"] } });
  assert.equal("ownerEditing" in older, false);
  const field = (body: unknown) => {
    try {
      parseProvisionRequest(body);
    } catch (err) {
      assert.ok(err instanceof SiteError);
      assert.equal(err.code, "invalid_request");
      return err.details.field;
    }
    assert.fail("expected a refusal");
  };
  assert.equal(field(null), "body");
  assert.equal(field({ accountId: "not-an-account" }), "accountId");
  assert.equal(field({ accountId: ACCOUNT, confirm: "yes" }), "confirm");
  assert.equal(parseProvisionRequest({ accountId: ACCOUNT, test: true }).test, true);
  assert.equal(field({ accountId: ACCOUNT, test: "yes" }), "test");
});

test("a test first publish: client data only warns, the first push carries test images, deploy.test and the audit say so", async (t) => {
  const ws = await workspace(t);
  // The engine's neutral placeholder, where the test images come from; the site has a service with no photo.
  const placeholder = join(ws.engine, ...TEST_IMAGE_SOURCE);
  mkdirSync(join(placeholder, ".."), { recursive: true });
  writeFileSync(placeholder, "<svg/>\n");
  const siteFile = join(ws.base, "sites", SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(siteFile, "utf8"));
  document.practice.services = [{ slug: "exetasi", name: { el: "Εξέταση", en: "Exam" }, description: { el: "Σύντομα.", en: "Short." } }];
  const localText = `${JSON.stringify(document, null, 2)}\n`;
  writeFileSync(siteFile, localText);
  const asked: (boolean | undefined)[] = [];
  ws.deps.checks = async (_slug, options) => {
    asked.push(options?.test);
    return { blocking: [], warnings: [] };
  };

  const normal = asPlan(await provisionSite(SLUG, request(), ws.deps));
  const plan = asPlan(await provisionSite(SLUG, request({ test: true }), ws.deps));
  assert.deepEqual(asked, [false, true]);
  assert.equal(plan.test, true);
  assert.deepEqual(plan.warnings, [TEST_PUBLISH_WARNING, FIRST_BUILD_WARNING]);
  assert.notEqual(plan.planHash, normal.planHash);

  asDone(await provisionSite(SLUG, request({ test: true, confirm: true, planHash: plan.planHash }), ws.deps));
  const sent = JSON.parse(readFileSync(join(ws.repos, SLUG, "content", "content.json"), "utf8"));
  assert.equal(sent.practice.services[0].image, TEST_IMAGE_REF);
  assert.equal(readFileSync(join(ws.repos, SLUG, TEST_IMAGE_REF), "utf8"), "<svg/>\n");
  assert.equal(readFileSync(siteFile, "utf8"), localText, "the site's own document is untouched");
  assert.equal(readSiteDeploy(SLUG)?.test, true);
  const audit = readFileSync(join(ws.audit, `${SLUG}.jsonl`), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  assert.ok(audit.some((line) => line.action === "confirmed by the operator" && line.test === true));
});

test("with «Συνεργάτες» saved, the first publish ends with C1: each colleague not yet a member invited as Administrator", async (t) => {
  const ws = await workspace(t);
  saveColleagues([{ name: "Μαρία", email: "maria@example.gr", githubLogin: "maria-p" }]);
  t.after(() => void saveColleagues([]));
  ws.world.roles.push({ id: "role-admin", name: "Administrator" });
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.deepEqual(plan.steps.map((step) => step.id), ["P0", "P1", "P3", "P4", "P5", "P6", "P7", "P8", "C1"]);
  assert.equal(states(plan.steps).C1, "will_create");
  const done = asDone(await provisionSite(SLUG, request({ confirm: true, planHash: plan.planHash }), ws.deps));
  assert.equal(states(done.steps).C1, "done");
  assert.deepEqual(ws.world.members.slice(1), [{ email: "maria@example.gr", roles: ["role-admin"] }]);
  // Running it again invites no one twice.
  const again = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.equal(states(again.steps).C1, "exists");
});

test("attached site: a set-up run is refused before any call (its Worker and build already exist)", async (t) => {
  const ws = await workspace(t);
  asDone(await provision(ws));
  updateSiteDeploy(SLUG, { mode: "attached" });
  const callsBefore = ws.world.calls.length;
  const setUp = await refusal(() => provisionSite(SLUG, request(), ws.deps));
  assert.equal(setUp.details.reason, "attached");
  assert.equal(ws.world.calls.length, callsBefore, "nothing was asked of Cloudflare or GitHub");
});

test("a site set up for owner editing before plan 62 is repaired as an operator site: P0–P8 only", async (t) => {
  const ws = await workspace(t);
  asDone(await provision(ws));
  // An older site record still says "owner-editing", a mode the types no longer know.
  updateSiteDeploy(SLUG, { mode: "owner-editing" } as unknown as DeployPatch);
  assert.equal(readSiteDeploy(SLUG)?.mode, "operator", "the retired mode reads as operator");
  const plan = asPlan(await provisionSite(SLUG, request(), ws.deps));
  assert.deepEqual(plan.steps.map((step) => step.id), ["P0", "P1", "P3", "P4", "P5", "P6", "P7", "P8"]);
});
