/**
 * Test fixtures of the WP4 site operations (plan 35): a temp workspace (sites, repositories, audit log and
 * settings file, all under one temp folder), a provisioned site, a recorded-envelope fake Cloudflare `fetch` and a
 * fake `git` runner. Nothing here makes a network call or runs a program; only the `*.test.ts` files import it.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";
import type { DeployMode, DeployPatch } from "../lib/deploy-settings";
import { createSite, updateSiteDeploy } from "../lib/sites";
import type { DirectDeployer, DirectTarget } from "./direct-deploy";
import type { HttpFetch } from "./http";
import type { OperationDeps } from "./operation-base";
import type { PublishCommand, PublishCommandResult, PublishCommandRunner } from "./run-command";
import type { PublishSecrets } from "./secrets";
import type { OperationResponse, UpgradeRequest } from "./types";
import { upgradeSiteOutcome, type UpgradeDeps } from "./upgrade";

export const TOKEN = "cf-operations-test-token-0123456789abcdefXYZ";
export const ACCOUNT = "c37183c7ff194115979e93e5b6228d1b";
export const SLUG = "dr-dokimi";
export const WORKER = "dr-dokimi";
export const REPO = "RestoriaTest03Oct/dr-dokimi";
export const TRIGGER = "5f1c2d3e-0000-4000-8000-00000000abcd";
export const TAG = "0123456789abcdef0123456789abcdef";
export const URL_OF_SITE = "https://dr-dokimi.dr-dokimi.workers.dev";
export const SHA_PUBLISHED = "1111111111111111111111111111111111111111";
export const SHA_NEW = "2222222222222222222222222222222222222222";
export const BLOB_PUBLISHED = "3333333333333333333333333333333333333333";
export const BLOB_NEW = "4444444444444444444444444444444444444444";
export const VERSION_NEW = "aaaaaaaa-0000-4000-8000-000000000002";
export const VERSION_OLD = "aaaaaaaa-0000-4000-8000-000000000001";
/** The GitHub account the settings name (`operationsWorkspace`), and the fake token `gh auth token` answers. */
export const GITHUB_LOGIN = "s070s";
export const GH_TOKEN = "gho_FAKEoperationsToken0123456789abcdefXYZ";
const ENV_KEYS = ["RESTORIA_SITES_DIR", "RESTORIA_REPOS_DIR", "RESTORIA_AUDIT_DIR", "RESTORIA_SECRETS_FILE"] as const;

export interface Workspace {
  readonly base: string;
  readonly sites: string;
  readonly repos: string;
  readonly audit: string;
}

/**
 * Saves the publishing settings into the temp secrets file (`RESTORIA_SECRETS_FILE`) as plain JSON, which is what
 * `writeSecrets` stores under a test run. A fixture stays synchronous this way: `writeSecrets` is async since the
 * encryption no longer blocks the server.
 */
export function savePlainSecrets(secrets: PublishSecrets): void {
  const file = process.env.RESTORIA_SECRETS_FILE;
  if (!file) throw new Error("RESTORIA_SECRETS_FILE is not set");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(secrets, null, 2)}
`);
}

/** Every folder the operations write to, under one temp folder; the settings saved unless `configured` is false. */
export function operationsWorkspace(t: TestContext, configured = true): Workspace {
  const base = mkdtempSync(join(tmpdir(), "restoria-ops-"));
  const workspace = { base, sites: join(base, "sites"), repos: join(base, "repos"), audit: join(base, "audit") };
  const previous = ENV_KEYS.map((key) => process.env[key]);
  process.env.RESTORIA_SITES_DIR = workspace.sites;
  process.env.RESTORIA_REPOS_DIR = workspace.repos;
  process.env.RESTORIA_AUDIT_DIR = workspace.audit;
  process.env.RESTORIA_SECRETS_FILE = join(base, "secrets", "secrets.json");
  t.after(() => {
    ENV_KEYS.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
    rmSync(base, { recursive: true, force: true });
  });
  if (configured) savePlainSecrets({ cloudflareApiToken: TOKEN, githubOrg: "RestoriaTest03Oct", expectedGithubLogin: GITHUB_LOGIN });
  return workspace;
}

/**
 * A deploy patch that may also carry the owner-editing fields an older `site.json` still holds (plan 62): written as
 * they are, so a test shows how such a block is read (`parseDeploy` reads it as an operator site).
 */
export type LegacyDeployPatch = Omit<DeployPatch, "mode" | "cloudflare"> & {
  readonly mode?: DeployMode | "owner-editing";
  readonly cloudflare?: DeployPatch["cloudflare"] & { readonly kvNamespaceId?: string };
};

/**
 * A blank local site with a full deploy block (published once at revision 0), then `patch` merged in, and its
 * repository's working copy.
 */
export function provisionedSite(workspace: Workspace, patch: LegacyDeployPatch = {}): void {
  createSite({ slug: SLUG, displayName: "Δρ Δοκιμή", source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy(SLUG, {
    mode: "operator",
    github: { repo: REPO, lastPublishedSha: SHA_PUBLISHED, lastPublishedContentBlob: BLOB_PUBLISHED, publishedRevision: 0 },
    cloudflare: { accountId: ACCOUNT, workerName: WORKER, buildTriggerId: TRIGGER },
    url: URL_OF_SITE,
  });
  // A second write, so a patch of `github` or `cloudflare` merges field by field into the block above. The merge
  // keeps any key as it is, so the legacy fields reach `site.json` exactly as an older editor wrote them.
  updateSiteDeploy(SLUG, patch as DeployPatch);
  mkdirSync(join(workspace.repos, SLUG, ".git"), { recursive: true });
}

// ---------------------------------------------------------------------------------------------------------
// Cloudflare

export interface RecordedCall {
  readonly method: string;
  readonly url: string;
  /** The URL without the API base and without its query. */
  readonly path: string;
  readonly body: unknown;
  readonly authorization: string | null;
}

export function envelope(result: unknown, resultInfo?: Record<string, unknown>): Record<string, unknown> {
  return { success: true, errors: [], messages: [], result, ...(resultInfo ? { result_info: resultInfo } : {}) };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** A route of the fake: method, a pattern on the path, and the answer (a body for `envelope`, or a `Response`). */
export type FakeRoute = readonly [string, RegExp, (call: RecordedCall) => unknown];

/**
 * A fake `fetch` answering Cloudflare API paths by route (the first that matches), the live site's
 * `/build-info.json` with `liveSha` (404 when `null`) and GitHub's `GET /user` with `githubLogin` (the login
 * check before a push); any other call is an error, so a test sees it.
 */
export function fakeFetch(
  routes: readonly FakeRoute[],
  liveSha: string | null = null,
  githubLogin: string = GITHUB_LOGIN,
): { fetch: HttpFetch; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const fetch: HttpFetch = async (url, init) => {
    const method = (init.method ?? "GET").toUpperCase();
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/^\/client\/v4/, "");
    const headers = new Headers(init.headers);
    const body = typeof init.body === "string" ? (JSON.parse(init.body) as unknown) : null;
    const call: RecordedCall = { method, url, path, body, authorization: headers.get("authorization") };
    calls.push(call);
    if (url === "https://api.github.com/user") return jsonResponse({ login: githubLogin });
    if (url.startsWith(URL_OF_SITE)) {
      return liveSha ? jsonResponse({ commitSha: liveSha, builtAt: "2026-10-03T10:00:00.000Z" }) : new Response("not found", { status: 404 });
    }
    const route = routes.find(([routeMethod, pattern]) => routeMethod === method && pattern.test(path));
    if (!route) throw new Error(`unexpected call ${method} ${path}`);
    const answer = route[2](call);
    return answer instanceof Response ? answer : jsonResponse(envelope(answer));
  };
  return { fetch, calls };
}

/** The Worker's two versions (`VERSION_NEW` the newest) and its deployment serving `served`. */
export function versionRoutes(served: string = VERSION_NEW): FakeRoute[] {
  return [
    [
      "GET",
      /\/workers\/scripts\/[^/]+\/versions$/,
      () => ({
        items: [
          { id: VERSION_OLD, number: 1, metadata: { created_on: "2026-10-01T10:00:00Z" }, annotations: { "workers/message": "0000000" } },
          { id: VERSION_NEW, number: 2, metadata: { created_on: "2026-10-03T10:00:00Z" }, annotations: { "workers/message": SHA_PUBLISHED } },
        ],
      }),
    ],
    [
      "GET",
      /\/workers\/scripts\/[^/]+\/deployments$/,
      () => ({ deployments: [{ id: "d-1", created_on: "2026-10-03T10:01:00Z", versions: [{ version_id: served, percentage: 100 }] }] }),
    ],
  ];
}

// ---------------------------------------------------------------------------------------------------------
// git

export interface FakeGitOptions {
  /** The blob of `content/content.json` on `origin/main`. */
  remoteBlob?: string | null;
  remoteSha?: string;
  /** What `git diff --cached --name-only` lists. */
  changed?: readonly string[];
  /** What `git diff --name-only <last publish> origin/main` lists: the site's files changed on GitHub (none). */
  remoteChanged?: readonly string[];
  /** The remote document `git show` prints. */
  remoteContent?: string;
  /** Exit code and error text of `git push`. */
  pushExit?: number;
  pushError?: string;
  /** A failed push reached GitHub anyway: `origin/main` is the new commit once fetched again. */
  pushLands?: boolean;
  /** What `git hash-object --path=<path>` prints for the site's own copy of a path (none: no answer). */
  localBlobs?: Readonly<Record<string, string>>;
  /** Runs when `git push` does, before it answers. */
  onPush?: () => void;
  /** Exit code of `git fetch`, `git clone` and `git commit` (default 0): a failure before the push (AUD-07-b-003). */
  fetchExit?: number;
  cloneExit?: number;
  commitExit?: number;
  /** `main` was rewritten on GitHub: git does not know the last publish (`SHA_PUBLISHED`), here or after a fetch of it (AUD-07-b-007). */
  rewrittenMain?: boolean;
}

/** The subcommand of a git call: the first argument that is not a `-c name=value` pair. */
export function gitSubcommand(args: readonly string[]): { name: string; rest: readonly string[] } {
  let index = 0;
  while (args[index] === "-c") index += 2;
  return { name: args[index] ?? "", rest: args.slice(index + 1) };
}

/** A fake `git` runner that answers like a working copy published once at `SHA_PUBLISHED`. */
export function fakeGit(options: FakeGitOptions = {}): { run: PublishCommandRunner; commands: PublishCommand[] } {
  const commands: PublishCommand[] = [];
  let committed = false;
  let landed = false;
  const answer = (stdout: string, exitCode = 0, stderr = ""): PublishCommandResult => ({ stdout, stderr, exitCode, timedOut: false });
  const run: PublishCommandRunner = async (command) => {
    commands.push(command);
    if (command.command === "gh") return answer(`${GH_TOKEN}\n`);
    const { name, rest } = gitSubcommand(command.args);
    if (name === "rev-parse") {
      const ref = rest[rest.length - 1];
      if (ref === "origin/main:content/content.json") {
        const blob = options.remoteBlob === undefined ? BLOB_PUBLISHED : options.remoteBlob;
        return blob ? answer(`${blob}\n`) : answer("", 1);
      }
      if (ref === "origin/main^{commit}") return answer(`${landed ? SHA_NEW : (options.remoteSha ?? SHA_PUBLISHED)}\n`);
      if (ref === "HEAD^{commit}") return answer(`${committed ? SHA_NEW : SHA_PUBLISHED}\n`);
      // The last publish is in the copy (a shallow clone would fetch it alone: `haveCommit`, RS-SCALE-06).
      if (ref === `${SHA_PUBLISHED}^{commit}`) return options.rewrittenMain ? answer("", 1) : answer(`${SHA_PUBLISHED}\n`);
      if (ref === "HEAD:content/content.json") return answer(`${committed ? BLOB_NEW : BLOB_PUBLISHED}\n`);
      return answer("", 1);
    }
    if (name === "diff" && rest.includes("origin/main")) return answer((options.remoteChanged ?? []).join("\n"));
    if (name === "diff") return answer((options.changed ?? ["content/content.json"]).join("\n"));
    if (name === "show") return answer(options.remoteContent ?? "{}");
    if (name === "hash-object") {
      const path = rest.find((arg) => arg.startsWith("--path="))?.slice("--path=".length) ?? "";
      return answer(options.localBlobs?.[path] ?? "");
    }
    // The working copy's `origin` is already the site repository.
    if (name === "remote" && rest[0] === "get-url") return answer(`https://github.com/${REPO}.git`);
    if (name === "fetch" && options.fetchExit) return answer("", options.fetchExit, "fatal: unable to access the repository");
    if (name === "clone" && options.cloneExit) return answer("", options.cloneExit, "fatal: unable to access the repository");
    if (name === "commit" && options.commitExit) return answer("", options.commitExit, "error: could not write the commit");
    if (name === "commit") committed = true;
    if (name === "push") options.onPush?.();
    if (name === "push" && options.pushExit) {
      landed = options.pushLands === true;
      return answer("", options.pushExit, options.pushError ?? "");
    }
    return answer("");
  };
  return { run, commands };
}

/** The deps of an operation over the two fakes. */
export function deps(fetch: HttpFetch, run: PublishCommandRunner): OperationDeps {
  return { fetch, run, now: () => new Date("2026-10-03T12:00:00.000Z") };
}

/** A direct-deploy site's `deployDirect` (RS-SCALE-10): records what it was asked to build and upload; nothing is built or sent. */
export function recordingDeployDirect(): { deployDirect: DirectDeployer; calls: { dir: string; target: DirectTarget }[] } {
  const calls: { dir: string; target: DirectTarget }[] = [];
  return {
    calls,
    deployDirect: async (dir, target) => {
      calls.push({ dir, target });
    },
  };
}

/** An engine upgrade's answer alone (a plan or the finished upgrade), as `upgradeSiteOutcome` gives it without the pushed commit. */
export async function upgradeSite(slug: string, request: UpgradeRequest, given?: UpgradeDeps): Promise<OperationResponse> {
  return (await upgradeSiteOutcome(slug, request, given)).answer;
}
