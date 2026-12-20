/**
 * Test fixtures of the GitHub backup (plan 35 WP9), shared by `backup.test.ts`, `backup-queue.test.ts` and
 * `backup-restore.test.ts`. No real network call is ever made:
 * - every folder is a temp folder (`RESTORIA_SITES_DIR`, `RESTORIA_REPOS_DIR`, `RESTORIA_AUDIT_DIR`,
 *   `RESTORIA_SECRETS_FILE`);
 * - "GitHub" is a fake `fetch` answering the few API calls the backup makes, and each repository it "creates" is a
 *   temp bare git repository the backup pushes to (`remoteUrl`);
 * - the command runner answers `gh auth token` with a fake token and runs only real `git` on those temp folders; a
 *   git command naming an `http(s)` address is refused before it runs.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { createSite } from "../lib/sites";
import type { BackupDeps } from "./backup";
import type { HttpFetch } from "./http";
import { savePlainSecrets } from "./operations-fixture";
import { runCommand, type PublishCommand, type PublishCommandResult, type PublishCommandRunner } from "./run-command";

export const ORG = "RestoriaTest03Oct";
export const LOGIN = "s070s";
/** A fake GitHub token, in the shape `redact()` hides only because it is registered. */
export const GH_TOKEN = "backupkit-gh-token-7f3a9c1e5b2d4086";
/** A fake Cloudflare token for the settings file. */
export const CF_TOKEN = "backupkit-cf-token-0123456789abcdef";

const NETWORK_COMMANDS = new Set(["ls-remote", "fetch", "push"]);
const OFFLINE_OUTPUT = "fatal: unable to access 'https://github.com/x/y.git/': Could not resolve host: github.com";

export interface ApiCall {
  readonly method: string;
  readonly path: string;
}

export interface BackupKit {
  readonly base: string;
  readonly sitesDir: string;
  readonly reposDir: string;
  readonly auditDir: string;
  /** Where the fake GitHub keeps its bare repositories (`<org>/<name>.git`). */
  readonly remotes: string;
  readonly ran: PublishCommand[];
  readonly api: ApiCall[];
  readonly deps: BackupDeps;
  /** Fake GitHub: repository name → `{id, private}`. */
  readonly repos: Map<string, { id: number; private: boolean }>;
  /** Fake GitHub: the repositories of the operator's own account (`LOGIN`), by name (`personalRepo` makes one). */
  readonly personal: Map<string, { id: number; private: boolean }>;
  /** A private repository `LOGIN/<name>` (an attached site's), with its bare stand-in; its `owner/name`. */
  personalRepo(name: string): string;
  /** While `true`, network git commands fail as without internet. */
  offline: boolean;
  /** The login `GET /user` answers. */
  login: string;
  /** Point the sites and working folders at fresh empty ones (a new computer); remotes stay. */
  newComputer(): void;
  remoteGitDir(name: string, owner?: string): string;
}

/** `git` on a temp folder, synchronously (fixtures only). */
export function gitSync(args: readonly string[]): string {
  return execFileSync("git", [...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** Set environment variables for this test; each is put back as it was when the test ends. */
function envSetter(t: TestContext): (name: string, value: string) => void {
  const originals = new Map<string, string | undefined>();
  t.after(() => {
    for (const [name, value] of originals) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  return (name, value) => {
    if (!originals.has(name)) originals.set(name, process.env[name]);
    process.env[name] = value;
  };
}

export function blankSite(slug: string): void {
  createSite({ slug, displayName: slug, source: { kind: "blank", vertical: "doctor" } });
}

/** A temp workspace with the publishing settings saved (unless `configured: false`) and a fake GitHub. */
export function backupKit(t: TestContext, options: { configured?: boolean } = {}): BackupKit {
  const base = mkdtempSync(join(tmpdir(), "restoria-backup-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const remotes = join(base, "github");
  let generation = 0;
  const folders = () => ({ sitesDir: join(base, `sites-${generation}`), reposDir: join(base, `repos-${generation}`) });
  const auditDir = join(base, "audit");
  const setEnv = envSetter(t);
  setEnv("RESTORIA_AUDIT_DIR", auditDir);
  setEnv("RESTORIA_SECRETS_FILE", join(base, "secrets.json"));
  const point = () => {
    setEnv("RESTORIA_SITES_DIR", folders().sitesDir);
    setEnv("RESTORIA_REPOS_DIR", folders().reposDir);
  };
  point();
  if (options.configured !== false) savePlainSecrets({ cloudflareApiToken: CF_TOKEN, githubOrg: ORG, expectedGithubLogin: LOGIN });

  const ran: PublishCommand[] = [];
  const api: ApiCall[] = [];
  const repos = new Map<string, { id: number; private: boolean }>();
  const personal = new Map<string, { id: number; private: boolean }>();
  const remoteGitDir = (name: string, owner: string = ORG) => join(remotes, owner, `${name}.git`);
  /** The fake repositories of `owner` (the organisation's or the operator's own). */
  const reposOf = (owner: string) => (owner.toLowerCase() === LOGIN.toLowerCase() ? personal : repos);

  const kit: BackupKit = {
    base,
    get sitesDir() {
      return folders().sitesDir;
    },
    get reposDir() {
      return folders().reposDir;
    },
    auditDir,
    remotes,
    ran,
    api,
    repos,
    personal,
    personalRepo(name) {
      personal.set(name, { id: 6000 + personal.size, private: true });
      mkdirSync(join(remotes, LOGIN), { recursive: true });
      gitSync(["init", "--quiet", "--bare", "--initial-branch=main", remoteGitDir(name, LOGIN)]);
      return `${LOGIN}/${name}`;
    },
    offline: false,
    login: LOGIN,
    deps: {} as BackupDeps,
    newComputer() {
      generation += 1;
      point();
    },
    remoteGitDir,
  };

  /** Fake GitHub: a repository it creates is a bare repository whose default branch is `main`, as on GitHub. */
  const createRemote = (name: string, isPrivate: boolean) => {
    repos.set(name, { id: 4000 + repos.size, private: isPrivate });
    mkdirSync(join(remotes, ORG), { recursive: true });
    gitSync(["init", "--quiet", "--bare", "--initial-branch=main", remoteGitDir(name)]);
  };
  const repoAnswer = (name: string, owner: string = ORG) => {
    const repo = reposOf(owner).get(name);
    return { id: repo?.id, name, full_name: `${owner}/${name}`, private: repo?.private, owner: { login: owner } };
  };
  const hasBackupBranch = (name: string, owner: string = ORG) => {
    try {
      gitSync(["--git-dir", remoteGitDir(name, owner), "rev-parse", "--verify", "--quiet", "refs/heads/restoria-draft"]);
      return true;
    } catch {
      return false;
    }
  };

  const fetch: HttpFetch = async (url, init) => {
    const method = init.method ?? "GET";
    const path = url.replace("https://api.github.com", "");
    api.push({ method, path });
    if (kit.offline) throw new TypeError("fetch failed");
    if (method === "GET" && path === "/user") return json({ login: kit.login });
    const repoMatch = /^\/repos\/([^/]+)\/([^/?]+)$/.exec(path);
    if (method === "GET" && repoMatch) {
      const [, owner, name] = repoMatch;
      return reposOf(owner).has(name) ? json(repoAnswer(name, owner)) : json({ message: "Not Found" }, 404);
    }
    if (method === "GET" && path.startsWith("/user/repos?")) return json([...personal.keys()].map((name) => repoAnswer(name, LOGIN)));
    if (method === "POST" && path === `/orgs/${ORG}/repos`) {
      const body = JSON.parse(String(init.body)) as { name: string; private: boolean };
      createRemote(body.name, body.private);
      return json(repoAnswer(body.name), 201);
    }
    if (method === "GET" && path.startsWith(`/orgs/${ORG}/repos?`)) return json([...repos.keys()].map((name) => repoAnswer(name)));
    // A new repository's security alerts (`ensureSiteRepo`): GitHub answers 204 without a body.
    if (method === "PUT" && /^\/repos\/[^/]+\/[^/]+\/(vulnerability-alerts|automated-security-fixes)$/.test(path)) return new Response(null, { status: 204 });
    const siteJsonMatch = /^\/repos\/([^/]+)\/([^/]+)\/contents\/site\.json\?ref=restoria-draft$/.exec(path);
    if (method === "GET" && siteJsonMatch) {
      const [, owner, name] = siteJsonMatch;
      if (!reposOf(owner).has(name) || !hasBackupBranch(name, owner)) return json({ message: "Not Found" }, 404);
      try {
        const text = gitSync(["--git-dir", remoteGitDir(name, owner), "show", "restoria-draft:site.json"]);
        return json({ content: Buffer.from(text).toString("base64") });
      } catch {
        // A backup branch without `site.json` (the component library's): GitHub answers 404, as for no branch.
        return json({ message: "Not Found" }, 404);
      }
    }
    const branchesMatch = /^\/repos\/[^/]+\/([^/]+)\/branches\?per_page=1$/.exec(path);
    if (method === "GET" && branchesMatch) {
      if (!repos.has(branchesMatch[1])) return json({ message: "Not Found" }, 404);
      const refs = gitSync(["--git-dir", remoteGitDir(branchesMatch[1]), "for-each-ref", "--format=%(refname:short)", "refs/heads"]);
      return json(refs.split("\n").filter(Boolean).map((name) => ({ name })));
    }
    const branchMatch = /^\/repos\/[^/]+\/([^/]+)\/branches\/restoria-draft$/.exec(path);
    if (method === "GET" && branchMatch) {
      return hasBackupBranch(branchMatch[1]) ? json({ name: "restoria-draft" }) : json({ message: "Branch not found" }, 404);
    }
    return json({ message: `unexpected ${method} ${path}` }, 500);
  };

  const run: PublishCommandRunner = async (command): Promise<PublishCommandResult> => {
    ran.push(command);
    if (command.command === "gh") {
      // gh's key for the settings' account (`--user`), whichever account is gh's default.
      const ok = command.args.join(" ") === `auth token --hostname github.com --user ${LOGIN}`;
      return { stdout: ok ? `${GH_TOKEN}\n` : "", stderr: ok ? "" : "unexpected gh call", exitCode: ok ? 0 : 1, timedOut: false };
    }
    if (command.command !== "git") throw new Error(`unexpected program ${command.command}`);
    if (command.args.some((arg) => /^https?:/i.test(arg))) throw new Error(`a test must not reach the network: ${command.args.join(" ")}`);
    if (kit.offline && command.args.some((arg) => NETWORK_COMMANDS.has(arg))) return { stdout: "", stderr: OFFLINE_OUTPUT, exitCode: 128, timedOut: false };
    return runCommand(command);
  };

  (kit as { deps: BackupDeps }).deps = { run, fetch, remoteUrl: (repo) => join(remotes, `${repo}.git`) };
  return kit;
}
