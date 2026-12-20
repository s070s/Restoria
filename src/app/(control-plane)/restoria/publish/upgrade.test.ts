import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { engineReferenceWrangler } from "@/lib/test-fixtures/site-repository";
import doctorExample from "../../../../../content/examples/doctor.content.json";
import { previousVerifiedEngine, type DeployPatch } from "../lib/deploy-settings";
import { buildStepPosition, pendingSteps } from "../lib/publish-copy";
import { SiteError } from "../lib/site-error";
import { createSite, readSiteDeploy, updateSiteDeploy } from "../lib/sites";
import { patchWranglerConfig, readFormDestination } from "../provisioning/wrangler-config";
import { readAudit } from "./audit";
import { compareFolders, differencesHash, readCompare } from "./compare-store";
import type { PageCompareResult } from "./page-compare";
import { publishError } from "./errors";
import type { DirectDeployer } from "./direct-deploy";
import { savePlainSecrets, TOKEN, upgradeSite } from "./operations-fixture";
import { commitAuthor, ensureClone, fetchRemote, openWorkingCopy } from "./publish-checkout";
import { runCommand, type PublishCommand, type PublishCommandRunner } from "./run-command";
import { stripNonSiteFiles } from "./site-files";
import { fontStoreSentences, storeSiteFonts, type DownloadCache } from "./store-fonts";
import { fakeGoogleFonts } from "./store-fonts-test-kit";
import type { OperationResponse } from "./types";
import { retiredSettings } from "./retired-settings";
import { compareWranglerConfigs, parseJsonc } from "./wrangler-compare";
import {
  parseUpgradeRequest,
  readEngineState,
  UPGRADE_BUILD_WARNING,
  compareBuiltTrees,
  defaultUpgradeDeps,
  UPGRADE_COMMIT_PREFIX,
  upgradeSiteWithEngine,
  type UpgradeDeps,
} from "./upgrade";

/**
 * Engine upgrade (plan 35 WP6) with real git in temp folders: a temp engine checkout with its own bare "GitHub",
 * and one bare repository per site standing in for `<org>/<slug>` (`repoUrl` maps the repository to it). No
 * network: every remote is a local folder, so neither git nor `gh` ever reaches GitHub.
 */

const ORG = "RestoriaTest03Oct";
const LOGIN = "s070s";
const ACCOUNT = "c37183c7ff194115979e93e5b6228d1b";
const REFERENCE_WRANGLER = engineReferenceWrangler(readFileSync(join(process.cwd(), "wrangler.jsonc"), "utf8"));
/** The engine's weekly Brevo keep-alive cron as JSON (`"23 5 * * MON"`): the value an upgrade adds to an older site. */
const REFERENCE_CRON = JSON.stringify((parseJsonc(REFERENCE_WRANGLER) as { triggers: { crons: string[] } }).triggers.crons[0]);
/** The engine's `vars.FORM_EMAIL_TO` as JSON: what an upgrade adds to a site made before the variable (AUD-05-a-002). */
const REFERENCE_INBOX = JSON.stringify((parseJsonc(REFERENCE_WRANGLER) as { vars: { FORM_EMAIL_TO: string } }).vars.FORM_EMAIL_TO);
/** dr-deigmatias's own `wrangler.jsonc` as it is today, verbatim: a site made before /admin was retired (plan 62). */
const DR_DEIGMATIAS_WRANGLER = readFileSync(join(import.meta.dirname, "test-fixtures", "dr-deigmatias.wrangler.jsonc"), "utf8");
/** The six values of the retired /admin settings in such a file (`retired-settings.ts`). */
const RETIRED_PATHS = [
  "kv_namespaces[0].binding",
  "kv_namespaces[0].id",
  "vars.CF_ACCESS_TEAM_DOMAIN",
  "vars.CF_ACCESS_AUD",
  "vars.GITHUB_APP_ID",
  "vars.GITHUB_REPO",
];
// The doctor example, not this checkout's content.json: in a site repository that is the site's own document.
const VALID_CONTENT = readFileSync(join(process.cwd(), "content", "examples", "doctor.content.json"), "utf8");
const IMAGE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]);

/** The key the fake `gh` holds for the settings' account; a network command must carry it in `GH_TOKEN`. */
const GH_ACCOUNT_KEY = "gho_FAKEupgradeAccountKey0123456789abcdef";
const GH_HOLDS_ACCOUNT = `auth token --hostname github.com --user ${LOGIN}`;
const GH_CREDENTIAL_HELPER = "credential.helper=!gh auth git-credential";

/** Real git on local folders (every remote is one); `gh auth token` is faked: a test never asks the real `gh`. */
const localRun: PublishCommandRunner = async (command: PublishCommand) => {
  if (command.command !== "gh") return runCommand(command);
  const known = command.args.join(" ") === GH_HOLDS_ACCOUNT;
  return { stdout: known ? `${GH_ACCOUNT_KEY}\n` : "", stderr: known ? "" : "unexpected gh call", exitCode: known ? 0 : 1, timedOut: false };
};

interface Fixture {
  readonly base: string;
  readonly engine: string;
  readonly deps: UpgradeDeps;
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function writeFiles(dir: string, files: Readonly<Record<string, string | Buffer>>): void {
  for (const [name, body] of Object.entries(files)) {
    const file = join(dir, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
}

function commitAll(dir: string, message: string): string {
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", message);
  return git(dir, "rev-parse", "HEAD");
}

function setEnv(t: TestContext, name: string, value: string): void {
  const previous = process.env[name];
  process.env[name] = value;
  t.after(() => {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  });
}

/** Temp sites, repos and audit folders, and a git configuration of its own (no global or system settings). */
function fixture(t: TestContext): Fixture {
  const base = mkdtempSync(join(tmpdir(), "restoria-upgrade-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const gitConfig = join(base, "gitconfig");
  writeFileSync(gitConfig, "[user]\n\tname = Restoria Test\n\temail = test@example.invalid\n[core]\n\tautocrlf = false\n");
  setEnv(t, "GIT_CONFIG_GLOBAL", gitConfig);
  setEnv(t, "GIT_CONFIG_NOSYSTEM", "1");
  setEnv(t, "RESTORIA_SITES_DIR", join(base, "sites"));
  setEnv(t, "RESTORIA_REPOS_DIR", join(base, "repos"));
  setEnv(t, "RESTORIA_AUDIT_DIR", join(base, "audit"));
  // A command that talks to GitHub runs as the settings' account (github-account.ts), so the settings exist.
  setEnv(t, "RESTORIA_SECRETS_FILE", join(base, "secrets", "secrets.json"));
  savePlainSecrets({ cloudflareApiToken: TOKEN, githubOrg: ORG, expectedGithubLogin: LOGIN });

  const engine = join(base, "engine");
  mkdirSync(engine);
  git(engine, "init", "-q", "-b", "main");
  writeFiles(engine, {
    "wrangler.jsonc": REFERENCE_WRANGLER,
    "src/app.ts": "export const version = 1;\n",
    ".github/workflows/ci.yml": "name: ci\n",
    "templates/kit.txt": "template\n",
    "scripts/editor.mjs": "export {};\n",
    "content/content.json": "{\"engine\": true}\n",
    "content/examples/doctor.content.json": "{}\n",
  });
  commitAll(engine, "engine v1");
  const engineOrigin = join(base, "engine-origin.git");
  git(base, "init", "-q", "--bare", "-b", "main", engineOrigin);
  git(engine, "remote", "add", "origin", engineOrigin);
  git(engine, "push", "-q", "origin", "main");

  const deps: UpgradeDeps = {
    run: localRun,
    enginePath: engine,
    repoUrl: (repo) => join(base, "remotes", `${repo}.git`),
    author: commitAuthor(LOGIN),
    // CI is asked through `gh api` in production (`engine-ci.ts`); here it passed unless a test says otherwise.
    readEngineCi: async () => "green",
    // The real build runs npm in the working copy (`site-build.ts`); these trees are not sites, so it passes here.
    buildSite: async () => {},
    checkLogin: async () => {},
  };
  return { base, engine, deps };
}

/** A new engine commit, pushed to the engine's "GitHub". */
function engineV2(fx: Fixture): string {
  writeFiles(fx.engine, { "src/app.ts": "export const version = 2;\n", "src/new.ts": "export {};\n", "templates/kit2.txt": "more\n" });
  const sha = commitAll(fx.engine, "engine v2");
  git(fx.engine, "push", "-q", "origin", "main");
  return sha;
}

interface SiteOptions {
  readonly content?: string;
  /** The site's own `wrangler.jsonc` (the generated one otherwise). */
  readonly wrangler?: string;
  readonly deploy?: DeployPatch;
  /** A pre-receive hook that refuses every push. */
  readonly refusePush?: boolean;
}

/**
 * A published site: its workspace folder with a deploy block, and its repository seeded from engine v1 — the seed is
 * the last publish from here (`lastPublishedSha`).
 */
function publishedSite(fx: Fixture, slug: string, engineSha: string, options: SiteOptions = {}): string {
  const remote = fx.deps.repoUrl(`${ORG}/${slug}`);
  mkdirSync(dirname(remote), { recursive: true });
  git(fx.base, "init", "-q", "--bare", "-b", "main", remote);
  const seed = join(fx.base, "seed", slug);
  mkdirSync(seed, { recursive: true });
  git(seed, "init", "-q", "-b", "main");
  const wrangler = patchWranglerConfig(REFERENCE_WRANGLER, { slug, sendEmailDestinationAddress: "info@dr-a.gr" });
  writeFiles(seed, {
    "wrangler.jsonc": options.wrangler ?? wrangler,
    "src/app.ts": "export const version = 1;\n",
    "content/content.json": options.content ?? VALID_CONTENT,
    "public/images/photo.png": IMAGE,
  });
  const lastPublish = commitAll(seed, "seed");
  git(seed, "push", "-q", remote, "main");
  if (options.refusePush) {
    writeFiles(remote, { "hooks/pre-receive": "#!/bin/sh\nexit 1\n" });
    // Git runs a hook only when it is executable (Linux CI); Windows ignores the mode bit.
    chmodSync(join(remote, "hooks", "pre-receive"), 0o755);
  }

  createSite({ slug, displayName: slug, source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy(slug, {
    mode: "operator",
    github: { repo: `${ORG}/${slug}`, engineSha, lastPublishedSha: lastPublish },
    cloudflare: { accountId: ACCOUNT, workerName: slug, buildTriggerId: `trigger-${slug}` },
    url: `https://${slug}.${slug}.workers.dev`,
    ...options.deploy,
  });
  return seed;
}

/** A deploy block whose first publish finished (`isProvisioned`), with no repository behind it. */
function provisionedDeploy(slug: string): DeployPatch {
  return {
    mode: "operator",
    github: { repo: `${ORG}/${slug}`, lastPublishedSha: "a".repeat(40) },
    cloudflare: { accountId: ACCOUNT, workerName: slug, buildTriggerId: `trigger-${slug}` },
    url: `https://${slug}.${slug}.workers.dev`,
  };
}

function remoteHead(fx: Fixture, slug: string): string {
  return git(fx.base, "--git-dir", fx.deps.repoUrl(`${ORG}/${slug}`), "rev-parse", "main");
}

function remoteFile(fx: Fixture, slug: string, file: string): string {
  return git(fx.base, "--git-dir", fx.deps.repoUrl(`${ORG}/${slug}`), "show", `main:${file}`);
}

function remoteFiles(fx: Fixture, slug: string): string[] {
  return git(fx.base, "--git-dir", fx.deps.repoUrl(`${ORG}/${slug}`), "ls-tree", "-r", "--name-only", "main").split("\n");
}

function asPlan(answer: OperationResponse) {
  assert.equal(answer.kind, "plan");
  return (answer as Extract<OperationResponse, { kind: "plan" }>).plan;
}

function asDone(answer: OperationResponse) {
  assert.equal(answer.kind, "done");
  return answer as Extract<OperationResponse, { kind: "done" }>;
}

async function refusal(run: () => Promise<unknown>): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof SiteError, String(err));
    return err;
  }
  assert.fail("expected a refusal");
}

/** A runner that fails the test if anything is run. */
const noCommands: PublishCommandRunner = async (command) => assert.fail(`no command expected, got git ${command.args.join(" ")}`);

/** The plan of an upgrade without a page compare (the fixture compares nothing): every step the run takes. */
const UNCOMPARED_PLAN = [
  ["U1", "will_create"],
  ["U2", "will_create"],
  ["U5", "will_create"],
  ["U3", "will_create"],
  ["U7", "will_create"],
];

test("dry run: «N commits πίσω» and diff --stat, nothing pushed, the working copy left as GitHub has it", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  publishedSite(fx, "dr-a", v1);
  const v2 = engineV2(fx);
  const before = remoteHead(fx, "dr-a");

  const plan = asPlan(await upgradeSite("dr-a", {}, fx.deps));
  assert.equal(plan.operation, "upgrade");
  // Changed for E13 (2026-12-01): every step the run takes is in the plan, so its count is the progress's «από N».
  assert.deepEqual(plan.steps.map((step) => [step.id, step.state]), UNCOMPARED_PLAN);
  assert.match(plan.steps[0].detail ?? "", new RegExp(v2.slice(0, 7)));
  assert.match(plan.steps[1].detail ?? "", /είναι 1 αλλαγή πίσω/);
  assert.match(plan.steps[1].detail ?? "", /src\/new\.ts/);
  assert.match(plan.steps[1].detail ?? "", /files? changed/);
  assert.match(plan.steps.find((step) => step.id === "U3")?.detail ?? "", new RegExp(`${UPGRADE_COMMIT_PREFIX.replace(/[()]/g, "\\$&")}${v2.slice(0, 7)}`));
  assert.deepEqual(plan.warnings, [UPGRADE_BUILD_WARNING]);

  assert.equal(remoteHead(fx, "dr-a"), before, "a dry run pushes nothing");
  const workingCopy = join(fx.base, "repos", "dr-a");
  assert.equal(git(workingCopy, "rev-parse", "HEAD"), before);
  assert.equal(git(workingCopy, "status", "--porcelain"), "", "the working copy is clean again");
  assert.equal(readSiteDeploy("dr-a")?.github?.engineSha, v1, "site.json unchanged");
  assert.equal(git(fx.engine, "status", "--porcelain"), "", "the engine checkout is untouched");
});

test("an upgrade on a new PC leaves a working copy that publishing fetches with `origin`", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  engineV2(fx);
  // No data/repos/dr-a yet (a new PC): the dry run alone creates the working copy.
  asPlan(await upgradeSite("dr-a", {}, fx.deps));
  const url = fx.deps.repoUrl(`${ORG}/dr-a`);
  const workingCopy = join(fx.base, "repos", "dr-a");
  assert.equal(git(workingCopy, "remote", "get-url", "origin"), url);
  // What «Δημοσίευση» does first on the same folder.
  const copy = openWorkingCopy("dr-a", runCommand);
  await ensureClone(copy, url);
  await fetchRemote(copy);
  assert.equal(git(workingCopy, "rev-parse", "origin/main"), remoteHead(fx, "dr-a"));
});

test("publishing repairs a working copy an older upgrade left without `origin`", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  const url = fx.deps.repoUrl(`${ORG}/dr-a`);
  const workingCopy = join(fx.base, "repos", "dr-a");
  mkdirSync(workingCopy, { recursive: true });
  git(workingCopy, "init", "-q", "-b", "main");
  git(workingCopy, "fetch", "-q", url, "+refs/heads/main:refs/remotes/origin/main");
  const copy = openWorkingCopy("dr-a", runCommand);
  await ensureClone(copy, url);
  await fetchRemote(copy);
  assert.equal(git(workingCopy, "remote", "get-url", "origin"), url);
});

test("confirmed: engine files replaced, Restoria-only paths stripped, the site's content (with /admin edits) and wrangler ids kept", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  const seed = publishedSite(fx, "dr-a", v1);
  const lastPublish = git(seed, "rev-parse", "HEAD");
  // An edit made in the site's own /admin after the last publish: on GitHub only.
  const edited = VALID_CONTENT.replace('"Ραντεβού"', '"Ραντεβού τώρα"');
  assert.notEqual(edited, VALID_CONTENT);
  // An older engine's examples, as a site made before the engine changed them holds.
  const staleExamples = { "content/examples/doctor.content.json": '{"stale": true}\n', "content/examples/doctor/old.png": IMAGE };
  writeFiles(seed, { "content/content.json": edited, "public/images/admin-upload.png": IMAGE, ...staleExamples });
  commitAll(seed, "content: edit from /admin");
  git(seed, "push", "-q", fx.deps.repoUrl(`${ORG}/dr-a`), "main");
  const v2 = engineV2(fx);

  const plan = asPlan(await upgradeSite("dr-a", {}, fx.deps));
  const done = asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, fx.deps));
  // The site's build (U7) runs on Cloudflare after the answer: the tray follows it (`BUILD_STEP_OF`).
  assert.deepEqual(done.steps.map((step) => [step.id, step.state]), [["U1", "done"], ["U2", "done"], ["U5", "done"], ["U3", "done"], ["U7", "running"]]);
  assert.equal(done.url, "https://dr-a.dr-a.workers.dev");

  const head = remoteHead(fx, "dr-a");
  assert.equal(git(fx.base, "--git-dir", fx.deps.repoUrl(`${ORG}/dr-a`), "log", "-1", "--format=%s", "main"), `${UPGRADE_COMMIT_PREFIX}${v2.slice(0, 7)}`);
  // The commit names the operator on its command line, not whatever global git identity this PC has.
  assert.equal(git(fx.base, "--git-dir", fx.deps.repoUrl(`${ORG}/dr-a`), "log", "-1", "--format=%an <%ae>", "main"), `${LOGIN} <${LOGIN}@users.noreply.github.com>`);
  const files = remoteFiles(fx, "dr-a");
  assert.ok(files.includes("src/new.ts"), "new engine file");
  assert.equal(remoteFile(fx, "dr-a", "src/app.ts"), "export const version = 2;");
  for (const stripped of [".github/workflows/ci.yml", "templates/kit.txt", "templates/kit2.txt", "scripts/editor.mjs"]) {
    assert.ok(!files.includes(stripped), `${stripped} is stripped`);
  }
  assert.equal(remoteFile(fx, "dr-a", "content/examples/doctor.content.json"), "{}", "the engine's examples replace the site's older copy");
  assert.ok(!files.includes("content/examples/doctor/old.png"), "an example file the engine no longer has is gone");
  assert.equal(remoteFile(fx, "dr-a", "content/content.json"), edited.trim(), "the /admin edit is kept");
  assert.ok(files.includes("public/images/photo.png") && files.includes("public/images/admin-upload.png"));

  const wrangler = remoteFile(fx, "dr-a", "wrangler.jsonc");
  assert.match(wrangler, /"name": "dr-a"/);
  assert.match(wrangler, /"destination_address": "info@dr-a\.gr"/, "the address set at «Σύνδεση τομέα…» is kept");
  assert.match(wrangler, /"FORM_EMAIL_TO": "info@dr-a\.gr"/, "AUD-05-a-002: the inbox equals the kept address");

  const deploy = readSiteDeploy("dr-a");
  assert.equal(deploy?.github?.engineSha, v2);
  // Changed on purpose (L2, plan 40): the /admin publish came after the last publish from here, so the record stays
  // where it was and the next «Δημοσίευση» still sees that change («Λήψη αλλαγών»).
  assert.equal(deploy?.github?.lastPublishedSha, lastPublish);
  const actions = readAudit("dr-a").map((entry) => entry.action);
  assert.ok(actions.some((action) => action.includes(" push ")), "the push is in the audit log");
  const confirmed = actions.indexOf("confirmed by the operator");
  assert.ok(confirmed >= 0 && confirmed < actions.findIndex((action) => action.includes(" push ")), "confirmed before the push");
  assert.ok(readAudit("dr-a").every((entry) => entry.operation === "upgrade"));

  // Running again: already up to date, nothing to confirm into a commit.
  const again = asPlan(await upgradeSite("dr-a", {}, fx.deps));
  assert.deepEqual(again.steps.map((step) => [step.id, step.state]), [["U1", "exists"], ["U2", "exists"]]);
  assert.deepEqual(again.warnings, []);
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: again.planHash }, fx.deps));
  assert.equal(remoteHead(fx, "dr-a"), head, "no second commit");
});

test("RS-SITE-LEAN-FILES: with the stripper an upgrade pushes only the keep set, and the plan lists the removed files", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  const seed = publishedSite(fx, "dr-a", v1);
  // What an older engine put in the site's repository: an editor component that no page imports.
  const engineFiles = {
    "src/app/[locale]/page.tsx": 'import { used } from "@/lib/used";\nexport default used;\n',
    "src/lib/used.ts": "export const used = 1;\n",
    "src/app/admin/old.tsx": "export const old = 1;\n",
    "src/app/admin/x.tsx": "export const x = 1;\n",
  };
  writeFiles(fx.engine, engineFiles);
  commitAll(fx.engine, "engine v2 with an admin");
  git(fx.engine, "push", "-q", "origin", "main");
  writeFiles(seed, { "src/app/admin/old.tsx": "export const old = 1;\n", "src/app/admin/legacy.tsx": "export const legacy = 1;\n" });
  commitAll(seed, "an older engine's admin file");
  git(seed, "push", "-q", fx.deps.repoUrl(`${ORG}/dr-a`), "main");
  const deps: UpgradeDeps = { ...fx.deps, stripSiteFiles: stripNonSiteFiles };

  const plan = asPlan(await upgradeSite("dr-a", {}, deps));
  for (const removed of ["old", "legacy"]) assert.match(plan.steps[1].detail ?? "", new RegExp(`src/app/admin/${removed}\\.tsx`), `${removed} is in the plan's stat`);
  assert.doesNotMatch(plan.steps[1].detail ?? "", /admin\/x\.tsx/, "the engine's own admin file never reaches the diff");
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, deps));

  const files = remoteFiles(fx, "dr-a");
  assert.ok(files.includes("src/app/[locale]/page.tsx") && files.includes("src/lib/used.ts"), "the page and what it imports stay");
  assert.ok(files.includes("wrangler.jsonc") && files.includes("content/content.json"), "config and content stay");
  assert.ok(!files.some((file) => file.startsWith("src/app/admin/")), "no admin file is pushed");
});

test("L2: an upgrade on top of the last publish from here becomes the last publish, with its push time", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  engineV2(fx);
  const plan = asPlan(await upgradeSite("dr-a", {}, fx.deps));
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, fx.deps));
  const github = readSiteDeploy("dr-a")?.github;
  assert.equal(github?.lastPublishedSha, remoteHead(fx, "dr-a"));
  assert.ok(github?.lastPublishedAt, "the status waits for this push's build");
});

test("CP-PUBLISH-11: after a push whose record was lost, the old plan hash is plan_changed and the up-to-date dry run names main's commit to follow", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  engineV2(fx);
  const engine = await readEngineState(fx.deps);
  const first = await upgradeSiteWithEngine("dr-a", {}, engine, fx.deps);
  assert.equal(first.mainSha, remoteHead(fx, "dr-a"), "a dry run names the commit main holds");
  const plan = asPlan(first.answer);

  const pushed = await upgradeSiteWithEngine("dr-a", { confirm: true, planHash: plan.planHash }, engine, fx.deps);
  assert.equal(pushed.pushedSha, remoteHead(fx, "dr-a"));
  // The editor stopped before the queue's row said «building»: its stored hash is the old one.
  const err = await refusal(() => upgradeSiteWithEngine("dr-a", { confirm: true, planHash: plan.planHash }, engine, fx.deps));
  assert.equal(err.code, "plan_changed");
  const after = await upgradeSiteWithEngine("dr-a", {}, engine, fx.deps);
  assert.deepEqual(asPlan(after.answer).steps.map((step) => step.state), ["exists", "exists"], "up to date");
  assert.equal(after.mainSha, pushed.pushedSha, "the commit the queue follows until it is online");
});

test("an upgrade brings the engine's LICENSE into a site repository that was made before it existed (plan 39)", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  assert.ok(!remoteFiles(fx, "dr-a").includes("LICENSE"), "the older site has no LICENSE yet");
  const licence = "Restoria — Proprietary Licence\nAll rights reserved.\n";
  writeFiles(fx.engine, { LICENSE: licence });
  commitAll(fx.engine, "add LICENSE");
  git(fx.engine, "push", "-q", "origin", "main");

  const plan = asPlan(await upgradeSite("dr-a", {}, fx.deps));
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, fx.deps));
  assert.ok(remoteFiles(fx, "dr-a").includes("LICENSE"));
  assert.equal(remoteFile(fx, "dr-a", "LICENSE"), licence.trim());
});

/** An attached site's own file, as dr-deigmatias keeps it: the engine's settings with its name and its own comments. */
function attachedSiteWrangler(slug: string): string {
  const generated = patchWranglerConfig(REFERENCE_WRANGLER, { slug });
  return `// This repo IS Git-connected to its Worker: never overwrite this file, merge by hand.\n${generated.replace("// Worker name", "// The site's own note. Worker name")}`;
}

const ATTACHED_DEPLOY: DeployPatch = { mode: "attached" };

// Plan 62 Phase 2: the /admin editor's settings leave a site's file at its next upgrade, each named in the plan.
test("dr-deigmatias's own wrangler.jsonc: the keep-alive cron added and 6 retired /admin settings named in the plan, nothing dropped, nothing else changes", async (t) => {
  const fx = fixture(t);
  const slug = "dr-deigmatias";
  publishedSite(fx, slug, git(fx.engine, "rev-parse", "HEAD"), { wrangler: DR_DEIGMATIAS_WRANGLER, deploy: ATTACHED_DEPLOY });
  engineV2(fx);
  const plan = asPlan(await upgradeSite(slug, {}, fx.deps));
  const valueLines = (plan.steps[1].detail ?? "").split("\n").filter((line) => line.startsWith("wrangler.jsonc "));
  assert.deepEqual(
    valueLines,
    [
      `wrangler.jsonc vars.FORM_EMAIL_TO: προστίθεται — ${REFERENCE_INBOX}`,
      `wrangler.jsonc triggers.crons[0]: προστίθεται — ${REFERENCE_CRON}`,
      ...RETIRED_PATHS.map((path) => `wrangler.jsonc ${path}: αφαιρείται — ο επεξεργαστής /admin καταργήθηκε`),
    ],
    "the added inbox variable and cron, one line per retired setting and no value that changes",
  );

  asDone(await upgradeSite(slug, { confirm: true, planHash: plan.planHash }, fx.deps));
  const after = remoteFile(fx, slug, "wrangler.jsonc");
  assert.deepEqual(compareWranglerConfigs(DR_DEIGMATIAS_WRANGLER, after), {
    dropped: [],
    changed: [],
    added: [
      { path: "vars.FORM_EMAIL_TO", to: REFERENCE_INBOX },
      { path: "triggers.crons[0]", to: REFERENCE_CRON },
    ],
    retired: RETIRED_PATHS,
  });
  assert.doesNotMatch(after, /DRAFT_KV|CF_ACCESS|GITHUB_APP_ID|GITHUB_REPO/);
  const parsed = parseJsonc(after) as Record<string, unknown>;
  assert.equal(parsed.name, slug);
  assert.deepEqual(parsed.send_email, [{ name: "FORM_EMAIL", destination_address: "info@example-client-domain.gr" }]);
  assert.deepEqual(retiredSettings(parsed), [], "nothing retired is left for the next upgrade to name");
});

test("a site made before plan 62 with its own drafts namespace and Access values: the same six lines, values not carried over", async (t) => {
  const fx = fixture(t);
  // The template every site was seeded with before plan 62 (dr-deigmatias's settings, under this site's name).
  const older = DR_DEIGMATIAS_WRANGLER.replace('"name": "dr-deigmatias"', '"name": "dr-a"');
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"), { wrangler: older });
  engineV2(fx);
  const plan = asPlan(await upgradeSite("dr-a", {}, fx.deps));
  for (const path of RETIRED_PATHS) assert.ok((plan.steps[1].detail ?? "").includes(`wrangler.jsonc ${path}: αφαιρείται`), path);
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, fx.deps));
  const upgraded = remoteFile(fx, "dr-a", "wrangler.jsonc");
  assert.doesNotMatch(upgraded, /kv_namespaces/);
  const vars = (parseJsonc(upgraded) as { vars: Record<string, unknown> }).vars;
  assert.deepEqual(Object.keys(vars), ["FORM_EMAIL_TO"], "no retired variable is left, only the form inbox");
  assert.equal(vars.FORM_EMAIL_TO, readFormDestination(upgraded), "AUD-05-a-002: the inbox equals the destination");
});

test("an attached site's own wrangler.jsonc with the engine's settings: upgraded, every value kept, none listed", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"), { wrangler: attachedSiteWrangler("dr-a"), deploy: ATTACHED_DEPLOY });
  engineV2(fx);
  const plan = asPlan(await upgradeSite("dr-a", {}, fx.deps));
  // Its comments differ (the stat counts the file), but no value changes, so no value line is listed.
  assert.doesNotMatch(plan.steps[1].detail ?? "", /^wrangler\.jsonc \S+: /m);
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, fx.deps));
  const after = remoteFile(fx, "dr-a", "wrangler.jsonc");
  const comparison = compareWranglerConfigs(attachedSiteWrangler("dr-a"), after);
  assert.deepEqual(comparison, { dropped: [], changed: [], added: [], retired: [] }, "every setting of the site's file is as it was");
});

test("a site made before the Brevo keep-alive gets its weekly cron: listed in the plan as an added value, not dropped, not a refusal", async (t) => {
  const fx = fixture(t);
  const withoutCron = patchWranglerConfig(REFERENCE_WRANGLER, { slug: "dr-a" }).replace(/,\r?\n\s*\/\/ Weekly[\s\S]*?"triggers":[^\n]*/, "");
  assert.doesNotMatch(withoutCron, /triggers/, "the fixture is a file from before the cron");
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"), { wrangler: withoutCron });
  engineV2(fx);

  const plan = asPlan(await upgradeSite("dr-a", {}, fx.deps));
  const valueLines = (plan.steps[1].detail ?? "").split("\n").filter((line) => line.startsWith("wrangler.jsonc "));
  assert.deepEqual(valueLines, [`wrangler.jsonc triggers.crons[0]: προστίθεται — ${REFERENCE_CRON}`]);

  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, fx.deps));
  const after = remoteFile(fx, "dr-a", "wrangler.jsonc");
  assert.deepEqual((parseJsonc(after) as { triggers: unknown }).triggers, { crons: [JSON.parse(REFERENCE_CRON)] });
  assert.deepEqual(compareWranglerConfigs(withoutCron, after), { dropped: [], changed: [], added: [{ path: "triggers.crons[0]", to: REFERENCE_CRON }], retired: [] });
});

test("compareWranglerConfigs lists a value only the new file has as added, and never as changed or dropped", () => {
  const comparison = compareWranglerConfigs('{ "name": "a" }', '{ "name": "a", "triggers": { "crons": ["1 2 * * 3", "4 5 * * 6"] } }');
  assert.deepEqual(comparison, {
    dropped: [],
    changed: [],
    added: [
      { path: "triggers.crons[0]", to: '"1 2 * * 3"' },
      { path: "triggers.crons[1]", to: '"4 5 * * 6"' },
    ],
    retired: [],
  });
});

test("a site setting the engine's template lacks refuses the upgrade; a value that changes is listed in the plan", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  const own = attachedSiteWrangler("dr-a")
    .replace(
      '"main": "src/worker/index.ts",',
      '"main": "src/worker/index.ts",\n  "workers_dev": true,\n  "routes": [{ "pattern": "dr-a.gr/*", "zone_name": "dr-a.gr" }],',
    )
    // The engine's file has `vars` already: the site's own setting goes into it.
    .replace('"vars": {', '"vars": { "EXTRA_SETTING": "kept",');
  publishedSite(fx, "dr-a", v1, { wrangler: own, deploy: ATTACHED_DEPLOY });
  engineV2(fx);
  const before = remoteHead(fx, "dr-a");
  const refused = await refusal(() => upgradeSite("dr-a", {}, fx.deps));
  assert.equal(refused.code, "checks_failed");
  assert.deepEqual(refused.details.dropped, ["workers_dev", "routes[0].pattern", "routes[0].zone_name", "vars.EXTRA_SETTING"]);
  assert.match(refused.message, /workers_dev, routes\[0\]\.pattern/);
  assert.equal(remoteHead(fx, "dr-a"), before, "nothing pushed");

  // Its own rate-limit id: no setting is dropped, but the plan names the value that changes.
  const fx2 = fixture(t);
  publishedSite(fx2, "dr-b", git(fx2.engine, "rev-parse", "HEAD"), { wrangler: attachedSiteWrangler("dr-b").replace('"namespace_id": "1001"', '"namespace_id": "2002"') });
  engineV2(fx2);
  const plan = asPlan(await upgradeSite("dr-b", {}, fx2.deps));
  assert.match(plan.steps[1].detail ?? "", /wrangler\.jsonc ratelimits\[0\]\.namespace_id: "2002" → "1001"/);

  // Plan 62: a site whose «Σύνδεση τομέα…» turned workers.dev off keeps it off; nothing is dropped.
  const fx3 = fixture(t);
  const domainOff = attachedSiteWrangler("dr-c").replace('"main": "src/worker/index.ts",', '"main": "src/worker/index.ts",\n  "workers_dev": false,\n  "preview_urls": false,');
  publishedSite(fx3, "dr-c", git(fx3.engine, "rev-parse", "HEAD"), { wrangler: domainOff });
  engineV2(fx3);
  const kept = asPlan(await upgradeSite("dr-c", {}, fx3.deps));
  assert.doesNotMatch(kept.steps[1].detail ?? "", /workers_dev|preview_urls/, "neither is dropped nor changed");
});

test("parseJsonc reads comments and trailing commas and leaves a // inside a string alone", () => {
  assert.deepEqual(parseJsonc('// a\n{ /* b */ "url": "https://x.gr/y", "list": [1, 2,], }\n'), { url: "https://x.gr/y", list: [1, 2] });
  assert.equal(compareWranglerConfigs("{ not json", "{}"), null);
});

test("a confirmation of another plan is plan_changed, and nothing is pushed", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  engineV2(fx);
  const before = remoteHead(fx, "dr-a");
  const err = await refusal(() => upgradeSite("dr-a", { confirm: true, planHash: "0".repeat(64) }, fx.deps));
  assert.equal(err.code, "plan_changed");
  assert.ok(err.details.plan, "the new plan comes with the refusal");
  assert.equal(remoteHead(fx, "dr-a"), before);
});

test("the engine checkout must be clean, on main and equal to origin/main (engine_dirty)", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  engineV2(fx);

  writeFiles(fx.engine, { "notes.txt": "work in progress\n" });
  let err = await refusal(() => upgradeSite("dr-a", {}, fx.deps));
  assert.equal(err.code, "engine_dirty");
  assert.equal(err.details.reason, "dirty");
  rmSync(join(fx.engine, "notes.txt"));

  writeFiles(fx.engine, { "src/local.ts": "export {};\n" });
  commitAll(fx.engine, "not pushed yet");
  err = await refusal(() => upgradeSite("dr-a", {}, fx.deps));
  assert.equal(err.details.reason, "not_synced");
  git(fx.engine, "reset", "-q", "--hard", "origin/main");

  git(fx.engine, "checkout", "-q", "-b", "feature");
  err = await refusal(() => upgradeSite("dr-a", {}, fx.deps));
  assert.equal(err.details.reason, "branch");
  assert.equal(err.status, 409);
});

test("an unpublished, offline or linked site is refused before any git command", async (t) => {
  const fx = fixture(t);
  const deps = { ...fx.deps, run: noCommands };
  createSite({ slug: "dr-local", displayName: "dr-local", source: { kind: "blank", vertical: "doctor" } });
  assert.equal((await refusal(() => upgradeSite("dr-local", {}, deps))).code, "not_provisioned");

  createSite({ slug: "dr-off", displayName: "dr-off", source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy("dr-off", { ...provisionedDeploy("dr-off"), offline: true });
  assert.equal((await refusal(() => upgradeSite("dr-off", {}, deps))).code, "offline");

  const linked = join(fx.base, "linked-repo");
  writeFiles(linked, { "content/content.json": VALID_CONTENT });
  createSite({ slug: "dr-linked", displayName: "dr-linked", source: { kind: "link", path: linked } });
  assert.equal((await refusal(() => upgradeSite("dr-linked", {}, deps))).code, "read_only");
});

test("content that the new engine cannot parse stops the upgrade (checks_failed), nothing pushed", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"), { content: "{\"bad\": true}\n" });
  engineV2(fx);
  const before = remoteHead(fx, "dr-a");
  const err = await refusal(() => upgradeSite("dr-a", {}, fx.deps));
  assert.equal(err.code, "checks_failed");
  assert.equal(typeof err.details.field, "string");
  assert.match(err.message, /νέα έκδοση της μηχανής/);
  assert.equal(remoteHead(fx, "dr-a"), before);
  assert.equal(git(join(fx.base, "repos", "dr-a"), "status", "--porcelain"), "", "the working copy is clean again");
});

// UXF-41 review L4: the place the sentence names is the field's label in the editor, never a schema path with «practice».
test("content the new engine cannot parse is named by the editor's label, not by its schema path (R-099)", async (t) => {
  const fx = fixture(t);
  const raw = JSON.parse(JSON.stringify(doctorExample));
  raw.practice.services[0].seo.title.el = 5;
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"), { content: `${JSON.stringify(raw)}
` });
  engineV2(fx);
  const err = await refusal(() => upgradeSite("dr-a", {}, fx.deps));
  assert.equal(err.code, "checks_failed");
  assert.match(String(err.details.field), /^practice\.services\.0\.seo\.title/, "the stored path stays in the details");
  assert.doesNotMatch(err.message, /practice/i, err.message);
  assert.doesNotMatch(err.message, /\.seo\./, err.message);
});

test("an empty site repository is not_provisioned", async (t) => {
  const fx = fixture(t);
  createSite({ slug: "dr-empty", displayName: "dr-empty", source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy("dr-empty", provisionedDeploy("dr-empty"));
  const remote = fx.deps.repoUrl(`${ORG}/dr-empty`);
  mkdirSync(dirname(remote), { recursive: true });
  git(fx.base, "init", "-q", "--bare", "-b", "main", remote);
  const err = await refusal(() => upgradeSite("dr-empty", {}, fx.deps));
  assert.equal(err.code, "not_provisioned");
});

test("UXF2-B5-E review: a refused login on the site's fetch asks the technician with gh auth login; another failure names no account", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  engineV2(fx);
  // Only the site repository's fetch (the one with `--depth`) fails, with the output git prints.
  const failingFetch = (stderr: string): UpgradeDeps => ({
    ...fx.deps,
    run: async (command) => (command.args.includes("--depth") ? { stdout: "", stderr, exitCode: 128, timedOut: false } : fx.deps.run(command)),
  });
  const refused = await refusal(() => upgradeSite("dr-a", {}, failingFetch("fatal: Authentication failed for 'https://github.com/org/dr-a.git/'")));
  assert.equal(refused.code, "provider_auth");
  assert.equal(refused.details.technician, "gh auth login");
  assert.match(refused.message, /Ζητήστε από τον τεχνικό σας/);
  const offline = await refusal(() => upgradeSite("dr-a", {}, failingFetch("fatal: unable to access 'https://github.com/org/dr-a.git/': Could not resolve host: github.com")));
  assert.equal(offline.code, "provider_error");
  assert.match(offline.message, /Ελέγξτε την πρόσβαση στο internet/);
  assert.doesNotMatch(offline.message, /λογαριασμός GitHub/);
});

test("a push GitHub refuses changes nothing: provider_error, and site.json keeps the old engine", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  publishedSite(fx, "dr-refuses", v1, { refusePush: true });
  engineV2(fx);
  const plan = asPlan(await upgradeSite("dr-refuses", {}, fx.deps));
  const err = await refusal(() => upgradeSite("dr-refuses", { confirm: true, planHash: plan.planHash }, fx.deps));
  assert.equal(err.code, "provider_error");
  assert.match(remoteFile(fx, "dr-refuses", "src/app.ts"), /version = 1/, "the refused push changed nothing");
  assert.equal(readSiteDeploy("dr-refuses")?.github?.engineSha, v1);
});

test("gh signed in as another account stops the upgrade before its push (DESIGN §2)", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  publishedSite(fx, "dr-a", v1);
  engineV2(fx);
  const checked: string[] = [];
  const wrongAccount: UpgradeDeps = {
    ...fx.deps,
    checkLogin: async (slug) => {
      checked.push(slug);
      throw publishError("provider_auth");
    },
  };
  const plan = asPlan(await upgradeSite("dr-a", {}, wrongAccount));
  assert.deepEqual(checked, [], "a dry run pushes nothing, so it checks nothing");
  const err = await refusal(() => upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, wrongAccount));
  assert.equal(err.code, "provider_auth");
  assert.deepEqual(checked, ["dr-a"]);
  assert.match(remoteFile(fx, "dr-a", "src/app.ts"), /version = 1/, "nothing was pushed");
  assert.equal(readSiteDeploy("dr-a")?.github?.engineSha, v1);
});

test("an upgrade stores the site's Google fonts in content/fonts, so its build never asks Google (A4)", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  const google = fakeGoogleFonts();
  const cache: DownloadCache = new Map();
  const deps: UpgradeDeps = { ...fx.deps, storeFonts: (dir) => storeSiteFonts(dir, { fetch: google.fetch, cache }) };

  // The engine is current: storing the fonts is the whole upgrade.
  const plan = asPlan(await upgradeSite("dr-a", {}, deps));
  assert.deepEqual(plan.steps.map((step) => [step.id, step.state]), UNCOMPARED_PLAN);
  assert.match(plan.steps[1].detail ?? "", /content\/fonts\/fonts\.json/);
  assert.deepEqual(plan.warnings, [UPGRADE_BUILD_WARNING, ...fontStoreSentences({ changed: true, added: ["Manrope"], failed: [] })]);
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, deps));

  const fontFiles = remoteFiles(fx, "dr-a").filter((file) => file.startsWith("content/fonts/"));
  assert.equal(fontFiles.length, 3, `the list, Manrope's one file and its license: ${fontFiles.join(", ")}`);
  assert.ok(fontFiles.includes("content/fonts/manrope-ofl.txt"));
  assert.match(remoteFile(fx, "dr-a", "content/fonts/fonts.json"), /"family": "Manrope"/);
  assert.equal(google.calls.length, 2, "the plan's download serves the confirmed run");

  // Stored now: the next upgrade has nothing to do and asks Google nothing.
  const again = asPlan(await upgradeSite("dr-a", {}, deps));
  assert.deepEqual(again.steps.map((step) => [step.id, step.state]), [["U1", "exists"], ["U2", "exists"]]);
  assert.deepEqual(again.warnings, []);
  assert.equal(google.calls.length, 2);
});

test("parseUpgradeRequest accepts only the documented fields", () => {
  const hash = "a".repeat(64);
  // The fields every operation takes (`parseOperationRequest`), nothing else.
  const empty = { confirm: undefined, planHash: undefined, stepByStep: undefined, typedConfirmation: undefined };
  assert.deepEqual(parseUpgradeRequest({}), empty);
  assert.deepEqual(parseUpgradeRequest({ confirm: true, planHash: hash, slugs: ["dr-a"] }), { ...empty, confirm: true, planHash: hash });
  assert.deepEqual(parseUpgradeRequest({ confirm: true, planHash: "h", acceptDifferences: hash }), { ...empty, confirm: true, planHash: "h", acceptDifferences: hash });
  const refused = (body: unknown) => {
    assert.throws(() => parseUpgradeRequest(body), (err: unknown) => err instanceof SiteError && err.status === 400);
  };
  refused(null);
  refused({ confirm: "yes" });
  for (const acceptDifferences of ["x".repeat(64), `${hash}a`, hash.slice(1), 7]) refused({ confirm: true, acceptDifferences });
  // Changed on purpose (final review round 2): the one operation parser checks the hash's type; a wrong hash of
  // the right type is refused by the confirmation itself (`plan_changed`), as for every other operation.
  refused({ planHash: 3 });
});

test("E9: an up-to-date site gets the engine commit recorded, without any push", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  const v2 = engineV2(fx);
  const plan = asPlan(await upgradeSite("dr-a", {}, fx.deps));
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, fx.deps));
  const head = remoteHead(fx, "dr-a");
  // A record lost or never made (a site upgraded by hand): the next look puts it right.
  updateSiteDeploy("dr-a", { github: { engineSha: "b".repeat(40) } });
  asPlan(await upgradeSite("dr-a", {}, fx.deps));
  assert.equal(readSiteDeploy("dr-a")?.github?.engineSha, v2);
  assert.equal(remoteHead(fx, "dr-a"), head, "nothing pushed");
});

test("E9: a push whose answer timed out but that reached GitHub counts as pushed", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  const v2 = engineV2(fx);
  const lostAnswer: PublishCommandRunner = async (command) => {
    const result = await localRun(command);
    if (!command.args.includes("push")) return result;
    return { ...result, exitCode: 124, timedOut: true };
  };
  const deps: UpgradeDeps = { ...fx.deps, run: lostAnswer };
  const plan = asPlan(await upgradeSite("dr-a", {}, deps));
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, deps));
  assert.match(remoteFile(fx, "dr-a", "src/app.ts"), /version = 2/);
  assert.equal(readSiteDeploy("dr-a")?.github?.engineSha, v2);
});

test("E9: every git command in the site's working copy allows long paths", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  engineV2(fx);
  const workingCopy = join(fx.base, "repos", "dr-a");
  const seen: string[][] = [];
  const networkKeys: Array<string | undefined> = [];
  const engineFetches: PublishCommand[] = [];
  const recording: PublishCommandRunner = async (command) => {
    if (command.cwd === workingCopy) seen.push([...command.args]);
    if (command.args.includes(GH_CREDENTIAL_HELPER)) networkKeys.push(command.env?.GH_TOKEN);
    if (command.cwd === fx.engine && command.args.includes("fetch")) engineFetches.push(command);
    return localRun(command);
  };
  const deps: UpgradeDeps = { ...fx.deps, run: recording };
  const plan = asPlan(await upgradeSite("dr-a", {}, deps));
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, deps));
  assert.ok(seen.length > 10, `working-copy commands seen: ${seen.length}`);
  for (const args of seen) assert.ok(args.includes("core.longpaths=true"), `git ${args.join(" ")}`);
  // Every command that talks to GitHub acts as the settings' account, with no token in an argument.
  assert.ok(networkKeys.length >= 2, `network commands seen: ${networkKeys.length}`);
  assert.ok(networkKeys.every((key) => key === GH_ACCOUNT_KEY), "GH_TOKEN of the settings' account on every network command");
  assert.ok(seen.every((args) => !args.some((arg) => arg.includes(GH_ACCOUNT_KEY))), "no token in an argument");
  // The engine checkout's own fetch (is main in sync with GitHub?) signs in the same way.
  assert.ok(engineFetches.length >= 1, "the engine fetch was seen");
  for (const command of engineFetches) {
    assert.ok(command.args.includes(GH_CREDENTIAL_HELPER), `git ${command.args.join(" ")}`);
    assert.equal(command.env?.GH_TOKEN, GH_ACCOUNT_KEY);
  }
});

test("E1: an engine commit whose CI is not green refuses the upgrade before any site change", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  publishedSite(fx, "dr-a", v1);
  const v2 = engineV2(fx);
  const before = remoteHead(fx, "dr-a");
  const asked: string[] = [];
  for (const [state, reason] of [["pending", "ci_pending"], ["failed", "ci_failed"], ["missing", "ci_missing"]] as const) {
    const deps: UpgradeDeps = {
      ...fx.deps,
      readEngineCi: async (_path, sha) => {
        asked.push(sha);
        return state;
      },
    };
    const err = await refusal(() => upgradeSite("dr-a", {}, deps));
    assert.equal(err.code, "engine_dirty");
    assert.equal(err.details.reason, reason);
    assert.match(err.message, new RegExp(v2.slice(0, 7)));
  }
  assert.deepEqual(asked, [v2, v2, v2], "CI is asked about the engine commit the site would get");
  assert.equal(remoteHead(fx, "dr-a"), before, "nothing pushed");
  assert.equal(readSiteDeploy("dr-a")?.github?.engineSha, v1);
});

test("E2: a confirmed upgrade is built on this computer before its push; a failed build pushes nothing", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  publishedSite(fx, "dr-a", v1);
  engineV2(fx);
  const before = remoteHead(fx, "dr-a");
  const built: string[] = [];
  const failingBuild: UpgradeDeps = {
    ...fx.deps,
    buildSite: async (dir) => {
      // The builder sees the upgraded tree, before anything is committed or pushed.
      built.push(readFileSync(join(dir, "src", "app.ts"), "utf8"));
      assert.equal(remoteHead(fx, "dr-a"), before);
      throw publishError("checks_failed", { reason: "build_failed" }, "build failed");
    },
  };
  const plan = asPlan(await upgradeSite("dr-a", {}, failingBuild));
  assert.equal(built.length, 0, "a dry run builds nothing");
  assert.match(plan.warnings[0] ?? "", /κατασκευάζεται πρώτα σε αυτόν τον υπολογιστή/);
  const err = await refusal(() => upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, failingBuild));
  assert.equal(err.code, "checks_failed");
  assert.equal(err.details.reason, "build_failed");
  assert.equal(built.length, 1);
  assert.equal(built[0], "export const version = 2;\n");
  assert.equal(remoteHead(fx, "dr-a"), before, "nothing pushed");
  assert.equal(readSiteDeploy("dr-a")?.github?.engineSha, v1, "site.json keeps the old engine");
  const workingCopy = join(fx.base, "repos", "dr-a");
  assert.equal(git(workingCopy, "rev-parse", "HEAD"), before, "no upgrade commit is left behind");
  assert.equal(git(workingCopy, "status", "--porcelain"), "", "the working copy is clean again");

  // The same plan with a build that passes goes out.
  const variables: unknown[] = [];
  const passingBuild: UpgradeDeps = {
    ...fx.deps,
    buildSite: async (dir, options) => {
      variables.push(options?.variables);
      built.push(dir);
    },
  };
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, passingBuild));
  assert.match(remoteFile(fx, "dr-a", "src/app.ts"), /version = 2/);
  assert.equal(built.at(-1), workingCopy);
  assert.deepEqual(variables, [siteVariables(addressOfSite())]);
});

test("RS-SCALE-03: a confirmed upgrade with localBuild false (a site outside the bulk upgrade's sample) is pushed without the build on this computer", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  publishedSite(fx, "dr-a", v1);
  engineV2(fx);
  const engine = await readEngineState(fx.deps);
  const plan = asPlan((await upgradeSiteWithEngine("dr-a", {}, engine, fx.deps)).answer);
  const built: string[] = [];
  const noBuildExpected: UpgradeDeps = { ...fx.deps, buildSite: async (dir) => void built.push(dir) };
  const pushed = await upgradeSiteWithEngine("dr-a", { confirm: true, planHash: plan.planHash }, engine, noBuildExpected, { localBuild: false });
  assert.deepEqual(built, [], "no build on this computer");
  assert.ok(pushed.pushedSha, "the commit is pushed; its own Cloudflare build checks it");
  assert.match(remoteFile(fx, "dr-a", "src/app.ts"), /version = 2/);
});

const DIRECT_DEPLOY = { directDeploy: true, cloudflare: { accountId: ACCOUNT, workerName: "dr-a", buildTriggerId: null } } as const;

test("RS-SCALE-10: a direct-deploy site outside the sample is still built before its push; a failed build pushes and uploads nothing", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"), { deploy: DIRECT_DEPLOY });
  engineV2(fx);
  const before = remoteHead(fx, "dr-a");
  const deps: UpgradeDeps = {
    ...fx.deps,
    buildSite: async () => {
      throw publishError("checks_failed", { reason: "build_failed" }, "build failed");
    },
    deployDirect: async () => assert.fail("nothing is uploaded"),
  };
  const engine = await readEngineState(deps);
  const plan = asPlan((await upgradeSiteWithEngine("dr-a", {}, engine, deps)).answer);
  const err = await refusal(() => upgradeSiteWithEngine("dr-a", { confirm: true, planHash: plan.planHash }, engine, deps, { localBuild: false }));
  assert.equal(err.details.reason, "build_failed");
  assert.equal(remoteHead(fx, "dr-a"), before, "nothing pushed");
});

test("a site found already on the engine gets it recorded unchecked, so a lost record is never taken as verified live", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  publishedSite(fx, "dr-a", v1);
  const v2 = engineV2(fx);
  const plan = asPlan(await upgradeSite("dr-a", {}, fx.deps));
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, fx.deps));
  // As after an editor that stopped between the push and its site.json write.
  updateSiteDeploy("dr-a", { github: { engineSha: v1, engineHistory: null } });
  asPlan(await upgradeSite("dr-a", {}, fx.deps));
  const github = readSiteDeploy("dr-a")?.github;
  assert.equal(github?.engineSha, v2);
  assert.deepEqual(github?.engineHistory?.map(({ at, ...entry }) => [entry, Number.isNaN(Date.parse(at))]), [
    [{ engineSha: v2, siteCommit: remoteHead(fx, "dr-a"), verifiedLive: null }, false],
  ]);
});

test("RS-SCALE-10: a direct-deploy site's upgrade pushes, then builds and uploads the pushed commit on this PC; a refused push uploads nothing", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  publishedSite(fx, "dr-a", v1, { deploy: DIRECT_DEPLOY });
  engineV2(fx);
  const uploads: { dir: string; sha: string; workerName: string; offline: boolean }[] = [];
  const uploadVariables: unknown[] = [];
  const deployDirect: DirectDeployer = async (dir, target) => {
    uploadVariables.push(target.buildVariables);
    uploads.push({ dir, sha: target.commitSha, workerName: target.workerName, offline: target.offline });
  };
  const deps: UpgradeDeps = { ...fx.deps, deployDirect };
  const plan = asPlan(await upgradeSite("dr-a", {}, deps));
  assert.equal(uploads.length, 0, "a dry run uploads nothing");
  const pushed = await upgradeSiteWithEngine("dr-a", { confirm: true, planHash: plan.planHash }, await readEngineState(deps), deps);
  assert.ok(pushed.pushedSha);
  assert.deepEqual(uploads, [{ dir: join(fx.base, "repos", "dr-a"), sha: pushed.pushedSha, workerName: "dr-a", offline: false }]);
  assert.equal(readSiteDeploy("dr-a")?.github?.engineSha !== v1, true, "the push is recorded");
  assert.deepEqual(uploadVariables, [siteVariables(addressOfSite())]);

  const refused = fixture(t);
  publishedSite(refused, "dr-b", git(refused.engine, "rev-parse", "HEAD"), {
    refusePush: true,
    deploy: { directDeploy: true, cloudflare: { accountId: ACCOUNT, workerName: "dr-b", buildTriggerId: null } },
  });
  engineV2(refused);
  const refusedDeps: UpgradeDeps = { ...refused.deps, deployDirect };
  const refusedPlan = asPlan(await upgradeSite("dr-b", {}, refusedDeps));
  await refusal(() => upgradeSite("dr-b", { confirm: true, planHash: refusedPlan.planHash }, refusedDeps));
  assert.equal(uploads.length, 1, "a failed push calls nothing");
});

test("RS-SCALE-10: a site without the flag upgrades as before and never calls deployDirect", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  engineV2(fx);
  const deployDirect: DirectDeployer = async () => assert.fail("a Workers Builds site is built on Cloudflare");
  const deps: UpgradeDeps = { ...fx.deps, deployDirect };
  const plan = asPlan(await upgradeSite("dr-a", {}, deps));
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, deps));
});

test("a colleague's packaged copy upgrades from its zip's bundle, without asking the private engine repository (OPS-001)", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"));
  // The engine's npm scripts include one that runs a stripped file (OPS-011): the site gets them without it.
  const scripts = { build: "node scripts/build-client.mjs", editor: "node scripts/editor.mjs" };
  writeFiles(fx.engine, { "package.json": `${JSON.stringify({ name: "restoria", scripts }, null, 2)}\n` });
  const v2 = engineV2(fx);
  // The unzipped program folder: no .git, only the bundle `npm run package-editor` adds.
  const packaged = join(fx.base, "packaged");
  mkdirSync(packaged);
  git(fx.engine, "bundle", "create", "-q", join(packaged, "restoria-engine.bundle"), "main");
  setEnv(t, "RESTORIA_DATA_DIR", join(fx.base, "colleague-data"));
  const deps: UpgradeDeps = {
    ...fx.deps,
    enginePath: packaged,
    // CI was checked when the zip was made; the colleague cannot ask GitHub about the engine.
    readEngineCi: async () => assert.fail("a packaged copy never asks CI"),
  };

  const plan = asPlan(await upgradeSite("dr-a", {}, deps));
  assert.match(plan.steps[0].detail ?? "", new RegExp(v2.slice(0, 7)));
  assert.match(plan.steps[1].detail ?? "", /είναι 1 αλλαγή πίσω/);
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, deps));
  assert.equal(remoteFile(fx, "dr-a", "src/app.ts"), "export const version = 2;");
  assert.equal(readSiteDeploy("dr-a")?.github?.engineSha, v2);
  assert.deepEqual(JSON.parse(remoteFile(fx, "dr-a", "package.json")).scripts, { build: "node scripts/build-client.mjs" });
});

// RS-UX-FIX-06: «Παραλήπτης φόρμας» in an upgrade.
test("upgrade: the site's «Παραλήπτης φόρμας» wins over a destination the file kept; without one the kept destination stays", async (t) => {
  const fx = fixture(t);
  const withRecipient = JSON.parse(VALID_CONTENT) as { integrations: { formDelivery: Record<string, unknown> } };
  withRecipient.integrations.formDelivery.recipient = "forms@dr-a.gr";
  const typed = publishedSite(fx, "dr-typed", git(fx.engine, "rev-parse", "HEAD"), { content: JSON.stringify(withRecipient) });
  assert.ok(typed);
  publishedSite(fx, "dr-kept", git(fx.engine, "rev-parse", "HEAD"));
  engineV2(fx);

  for (const slug of ["dr-typed", "dr-kept"]) {
    const plan = asPlan(await upgradeSite(slug, {}, fx.deps));
    asDone(await upgradeSite(slug, { confirm: true, planHash: plan.planHash }, fx.deps));
  }
  assert.match(remoteFile(fx, "dr-typed", "wrangler.jsonc"), /"destination_address": "forms@dr-a.gr"/, "the recipient wins over info@dr-a.gr");
  assert.match(remoteFile(fx, "dr-typed", "wrangler.jsonc"), /"FORM_EMAIL_TO": "forms@dr-a.gr"/, "AUD-05-a-002: the inbox equals the destination");
  assert.equal(readSiteDeploy("dr-typed")?.github?.formDestination, "forms@dr-a.gr", "recorded as written by this editor");
  assert.equal(readSiteDeploy("dr-kept")?.github?.formDestination, undefined, "a kept address is not recorded");
  assert.match(remoteFile(fx, "dr-kept", "wrangler.jsonc"), /"destination_address": "info@dr-a.gr"/, "no recipient: the kept address stays as before");
  assert.match(remoteFile(fx, "dr-kept", "wrangler.jsonc"), /"FORM_EMAIL_TO": "info@dr-a.gr"/, "AUD-05-a-002: the inbox equals the kept address");
});

/** Two built trees whose sitemaps name `/el`, and the upgraded one `/en` too. */
function builtTrees(base: string) {
  const sitemap = (...paths: string[]) => `<urlset>${paths.map((path) => `<url><loc>https://dr-a.gr${path}</loc></url>`).join("")}</urlset>`;
  const trees = { beforeOut: join(base, "before-out"), afterOut: join(base, "after-out"), pictureDir: join(base, "pictures") };
  writeFiles(trees.beforeOut, { "sitemap.xml": sitemap("/el") });
  writeFiles(trees.afterOut, { "sitemap.xml": sitemap("/en", "/el") });
  return trees;
}

test("RS-UPG-SAFE-h-a: without Chrome or Edge the compare is refused before anything is served; production has a compare", async (t) => {
  const fx = fixture(t);
  const err = await refusal(() => compareBuiltTrees({ beforeOut: "missing", afterOut: "missing", pictureDir: "missing" }, null));
  assert.equal(err.code, "checks_failed");
  assert.deepEqual(err.details, { reason: "no_browser" });
  assert.equal(err.message, "Η σύγκριση σελίδων χρειάζεται Chrome ή Edge σε αυτόν τον υπολογιστή. Δεν στάλθηκε τίποτα.");
  assert.ok(fx.deps.comparePages === undefined, "the fixture compares nothing");
  assert.equal(typeof (await defaultUpgradeDeps()).comparePages, "function");
});

test("RS-UPG-SAFE-h-a: both builds are served and compared over both sitemaps' paths; the servers close, also after an error", async (t) => {
  const trees = builtTrees(fixture(t).base);
  const shown: string[] = [];
  let failing = false;
  const session = {
    show: async (url: string) => {
      if (failing) throw new Error("the browser stopped");
      shown.push(url);
      return true;
    },
    screenshot: async () => new Uint8Array(),
    html: async () => "",
    evaluate: async () => JSON.stringify({ title: "", lines: [], elements: [], height: 1 }),
    allowOnly: async () => {},
    close: async () => {},
  };
  const browser = { executable: "chrome.exe", profileDir: "profile", launch: async () => session };
  const result = await compareBuiltTrees(trees, browser, async () => {});
  assert.deepEqual([result.views, result.identical], [8, 8]);
  assert.deepEqual([...new Set(shown.map((url) => new URL(url).pathname))], ["/el", "/en"]);
  const origins = [...new Set(shown.map((url) => new URL(url).origin))];
  assert.equal(origins.length, 2);
  for (const origin of origins) await assert.rejects(fetch(origin), "closed");

  failing = true;
  await assert.rejects(compareBuiltTrees(trees, browser, async () => {}), /the browser stopped/);
});

const SAME_PAGES: PageCompareResult = { views: 8, identical: 8, differences: [], allowed: [], unloaded: [] };
const ONE_DIFFERENCE: PageCompareResult = {
  views: 8,
  identical: 7,
  differences: [{ path: "/el", width: 390, scheme: "dark", before: "001-390-dark-before.png", after: "001-390-dark-after.png", lines: ["- a", "+ b"] }],
  allowed: ["copyright-year"],
  unloaded: [],
};

/** What the fixtures' site (`url`, no connected domain) gives every build on this computer. */
const siteVariables = (url: string) => ({ RESTORIA_FALLBACK_SERVER_URL: url, RESTORIA_PUBLIC_ORIGIN: url });
const addressOfSite = () => readSiteDeploy("dr-a")?.url ?? "";

/** A published site behind engine v2, its compare in a temp data folder; each build records what it built. */
function comparedUpgrade(t: TestContext, result: PageCompareResult) {
  const fx = fixture(t);
  setEnv(t, "RESTORIA_DATA_DIR", join(fx.base, "data"));
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  publishedSite(fx, "dr-a", v1);
  const v2 = engineV2(fx);
  const built: string[] = [];
  const variables: (Readonly<Record<string, string>> | undefined)[] = [];
  const deps: UpgradeDeps = {
    ...fx.deps,
    buildSite: async (dir, options) => {
      variables.push(options?.variables);
      built.push(readFileSync(join(dir, "src", "app.ts"), "utf8").trim());
      writeFiles(options?.keepOutputIn ?? join(dir, "out"), { "sitemap.xml": "<urlset><url><loc>https://dr-a.gr/el</loc></url></urlset>" });
    },
    comparePages: async (trees) => {
      assert.ok(existsSync(join(trees.beforeOut, "sitemap.xml")) && existsSync(join(trees.afterOut, "sitemap.xml")));
      return result;
    },
  };
  const lines = () => readAudit("dr-a").map((entry) => entry.action);
  return { fx, v1, v2, deps, built, variables, lines, folders: compareFolders("dr-a") };
}

async function confirmedUpgrade(deps: UpgradeDeps, extra: Record<string, string> = {}) {
  const plan = asPlan(await upgradeSite("dr-a", {}, deps));
  return { plan, answer: await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash, ...extra }, deps) };
}

test("RS-UPG-SAFE-h: a differing view sends nothing and answers what differs", async (t) => {
  const run = comparedUpgrade(t, ONE_DIFFERENCE);
  const before = remoteHead(run.fx, "dr-a");
  const { plan, answer } = await confirmedUpgrade(run.deps);
  assert.equal(answer.kind, "differences");
  const { differences } = answer as Extract<OperationResponse, { kind: "differences" }>;
  assert.deepEqual(differences, {
    operation: "upgrade",
    slug: "dr-a",
    planHash: plan.planHash,
    differencesHash: differencesHash(run.v2, ONE_DIFFERENCE.differences),
    views: 8,
    pages: [{ path: "/el", width: 390, scheme: "dark", before: "001-390-dark-before.png", after: "001-390-dark-after.png" }],
    allowed: ["Το έτος του © στο υποσέλιδο"],
  });
  assert.equal(remoteHead(run.fx, "dr-a"), before, "nothing pushed");
  assert.equal(readSiteDeploy("dr-a")?.github?.engineSha, run.v1);
  assert.deepEqual(run.built, ["export const version = 1;", "export const version = 2;"], "the present tree, then the upgraded one");
  assert.match(addressOfSite(), /^https:/);
  assert.deepEqual(run.variables, [siteVariables(addressOfSite()), siteVariables(addressOfSite())], "both builds get the site's variables");
  assert.ok(run.lines().includes("page differences found: 1, nothing sent"));
  assert.equal(readCompare("dr-a")?.kind, "before_push");
  assert.ok(!existsSync(run.folders.afterOut) && !existsSync(run.folders.beforeOut) && !existsSync(run.folders.beforeTree));
});

test("a site as it is now that does not build is said as that, not as the upgraded version failing; nothing is sent", async (t) => {
  const run = comparedUpgrade(t, SAME_PAGES);
  const before = remoteHead(run.fx, "dr-a");
  const built: string[] = [];
  const failing: UpgradeDeps = {
    ...run.deps,
    buildSite: async (dir) => {
      built.push(dir);
      throw publishError("checks_failed", { reason: "build_failed", output: "Module not found: x" }, "the upgraded version did not build");
    },
  };
  const err = await refusal(() => confirmedUpgrade(failing));
  assert.deepEqual([err.code, err.details.reason], ["checks_failed", "present_build_failed"]);
  assert.match(err.message, /^Ο σημερινός ιστότοπος δεν μπόρεσε να κατασκευαστεί εδώ/);
  assert.match(err.message, /Module not found: x$/);
  assert.equal(built.length, 1, "the upgraded tree is not built");
  assert.equal(remoteHead(run.fx, "dr-a"), before);
});

test("RS-UPG-SAFE-h: identical pages are pushed with no question and the upgraded build is kept", async (t) => {
  const run = comparedUpgrade(t, SAME_PAGES);
  const { answer } = await confirmedUpgrade(run.deps);
  asDone(answer);
  assert.match(remoteFile(run.fx, "dr-a", "src/app.ts"), /version = 2/);
  assert.ok(run.lines().includes("pages compared: 8/8 identical"));
  assert.ok(existsSync(run.folders.afterOut));
  assert.ok(!existsSync(run.folders.beforeOut) && !existsSync(run.folders.beforeTree));
});

test("E13 (2026-12-01): the plan lists the real phases, and the confirmed run names each as it starts, in the plan's order", async (t) => {
  const run = comparedUpgrade(t, SAME_PAGES);
  const { plan, answer } = await confirmedUpgrade(run.deps);
  const ids = ["U1", "U2", "U4", "U5", "U6", "U3", "U7"];
  assert.deepEqual(
    plan.steps.map((step) => [step.id, step.state]),
    ids.map((id) => [id, "will_create"]),
  );
  // «Με την «Αναβάθμιση» θα γίνουν 7 βήματα»: the progress's «από 7».
  assert.equal(pendingSteps(plan).length, plan.steps.length);
  const named = readAudit("dr-a")
    .filter((entry) => entry.step !== undefined)
    .map((entry) => entry.step);
  // The dry run names none; U1 is under way from the click (the progress's first step), U7 runs after the answer.
  assert.deepEqual(named, ["U2", "U4", "U5", "U6", "U3"]);
  assert.deepEqual(
    asDone(answer).steps.map((step) => [step.id, step.state]),
    [["U1", "done"], ["U2", "done"], ["U4", "done"], ["U5", "done"], ["U6", "done"], ["U3", "done"], ["U7", "running"]],
  );
  assert.equal(buildStepPosition(plan)?.number, 7, "the tray's build line: «Βήμα 7 από 7 · Κατασκευή Cloudflare»");
});

const namedSteps = (slug: string) => readAudit(slug).flatMap((entry) => (entry.step === undefined ? [] : [entry.step]));

test("E13 review: a confirmed request whose plan changed is answered with the new plan and names no step", async (t) => {
  const run = comparedUpgrade(t, SAME_PAGES);
  const err = await refusal(() => upgradeSite("dr-a", { confirm: true, planHash: "0".repeat(64) }, run.deps));
  assert.equal(err.code, "plan_changed");
  assert.deepEqual(namedSteps("dr-a"), [], "no «ξεκίνησε ένα βήμα» line for a run that did not start");
});

test("E13 review: a direct-deploy site's build and upload here is named as the build step, after the sending", async (t) => {
  const fx = fixture(t);
  publishedSite(fx, "dr-a", git(fx.engine, "rev-parse", "HEAD"), { deploy: DIRECT_DEPLOY });
  engineV2(fx);
  const stepsAtUpload: string[][] = [];
  const deps: UpgradeDeps = { ...fx.deps, deployDirect: async () => void stepsAtUpload.push(namedSteps("dr-a")) };
  const plan = asPlan(await upgradeSite("dr-a", {}, deps));
  asDone(await upgradeSite("dr-a", { confirm: true, planHash: plan.planHash }, deps));
  assert.deepEqual(stepsAtUpload, [["U2", "U5", "U3", "U7"]], "while it uploads, the progress says «Κατασκευή και έλεγχος δημοσίευσης»");
});

test("a push or an upload that fails after the compare removes the build kept for the live compare", async (t) => {
  const run = comparedUpgrade(t, SAME_PAGES);
  updateSiteDeploy("dr-a", DIRECT_DEPLOY);
  const failing: UpgradeDeps = {
    ...run.deps,
    deployDirect: async () => {
      throw publishError("provider_error", { reason: "direct_deploy_failed" }, "upload failed");
    },
  };
  await refusal(() => confirmedUpgrade(failing));
  assert.match(remoteFile(run.fx, "dr-a", "src/app.ts"), /version = 2/, "the push went out before the upload");
  assert.equal(readSiteDeploy("dr-a")?.github?.directUploadFailedSha, remoteHead(run.fx, "dr-a"), "AUD-07-z1-002: the failure is recorded on the pushed commit");
  assert.ok(!existsSync(run.folders.afterOut));
});

test("a compare that throws removes the upgraded build it kept", async (t) => {
  const run = comparedUpgrade(t, SAME_PAGES);
  const throwing: UpgradeDeps = {
    ...run.deps,
    comparePages: async (trees) => {
      assert.ok(existsSync(join(trees.afterOut, "sitemap.xml")), "the upgraded build is on disk while it compares");
      throw new Error("the browser closed");
    },
  };
  await assert.rejects(() => confirmedUpgrade(throwing), /the browser closed/);
  assert.ok(!existsSync(run.folders.afterOut));
});

test("RS-UPG-SAFE-m: a site outside the sample is sent with no build and no compare, and its engine is never a way back", async (t) => {
  const run = comparedUpgrade(t, ONE_DIFFERENCE);
  const engine = await readEngineState(run.deps);
  const plan = asPlan((await upgradeSiteWithEngine("dr-a", {}, engine, run.deps)).answer);
  const outcome = await upgradeSiteWithEngine("dr-a", { confirm: true, planHash: plan.planHash }, engine, run.deps, { localBuild: false });
  asDone(outcome.answer);
  assert.match(remoteFile(run.fx, "dr-a", "src/app.ts"), /version = 2/);
  assert.deepEqual(run.built, [], "nothing built here");
  assert.equal(readCompare("dr-a"), null, "nothing compared");
  assert.ok(!existsSync(run.folders.afterOut), "no build kept for a live compare");
  const deploy = readSiteDeploy("dr-a");
  assert.ok(deploy);
  assert.deepEqual(deploy.github?.engineHistory?.map((entry) => [entry.engineSha, entry.verifiedLive]), [[run.v1, true], [run.v2, null]]);
  assert.equal(previousVerifiedEngine(deploy)?.engineSha, run.v1);
  // A later engine on top of it still goes back past the unchecked one.
  assert.equal(previousVerifiedEngine({ github: { ...deploy.github, engineSha: "f".repeat(40) } })?.engineSha, run.v1);
});

test("RS-UPG-SAFE-h: accepted differences are pushed and logged; another hash asks again", async (t) => {
  const run = comparedUpgrade(t, ONE_DIFFERENCE);
  const before = remoteHead(run.fx, "dr-a");
  const other = await confirmedUpgrade(run.deps, { acceptDifferences: "0".repeat(64) });
  assert.equal(other.answer.kind, "differences");
  assert.equal(remoteHead(run.fx, "dr-a"), before);
  const accepted = differencesHash(run.v2, ONE_DIFFERENCE.differences);
  const engine = await readEngineState(run.deps);
  const outcome = await upgradeSiteWithEngine("dr-a", { confirm: true, planHash: other.plan.planHash, acceptDifferences: accepted }, engine, run.deps);
  asDone(outcome.answer);
  assert.match(remoteFile(run.fx, "dr-a", "src/app.ts"), /version = 2/);
  assert.equal(run.built.length, 4, "both trees are built each time");
  assert.ok(run.lines().includes("page differences accepted by the operator: /el 390 dark"));
});

test("RS-UPG-SAFE-k-a: a pushed upgrade appends its engine to the history, not yet checked; one that pushes nothing appends nothing", async (t) => {
  const fx = fixture(t);
  const v1 = git(fx.engine, "rev-parse", "HEAD");
  publishedSite(fx, "dr-a", v1);
  const v1Commit = remoteHead(fx, "dr-a");
  const v2 = engineV2(fx);
  const { answer } = await confirmedUpgrade(fx.deps);
  asDone(answer);
  const history = readSiteDeploy("dr-a")?.github?.engineHistory ?? [];
  assert.deepEqual(history.map(({ at, ...entry }) => [entry, Number.isNaN(Date.parse(at))]), [
    // A first recorded upgrade starts the history with the engine the site ran, so it can be undone.
    [{ engineSha: v1, siteCommit: v1Commit, verifiedLive: true }, false],
    [{ engineSha: v2, siteCommit: remoteHead(fx, "dr-a"), verifiedLive: null }, false],
  ]);
  // The site holds this engine now: a second run has nothing to push.
  asDone((await confirmedUpgrade(fx.deps)).answer);
  assert.deepEqual(readSiteDeploy("dr-a")?.github?.engineHistory, history);
});
