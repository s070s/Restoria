import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { engineReferenceWrangler } from "@/lib/test-fixtures/site-repository";
import type { EngineHistoryEntry, SiteDeploy } from "../lib/deploy-settings";
import { SiteError } from "../lib/site-error";
import { createSite, readSiteDeploy, updateSiteDeploy } from "../lib/sites";
import { patchWranglerConfig } from "../provisioning/wrangler-config";
import { POST as engineRollbackRoute } from "../api/sites/[slug]/engine-rollback/route";
import { engineRollbackSite, previousVerifiedEngine, rollbackEngine } from "./engine-rollback";
import { holdCompare } from "./compare-store";
import { savePlainSecrets, TOKEN, upgradeSite } from "./operations-fixture";
import { commitAuthor } from "./publish-checkout";
import { runCommand, type PublishCommand, type PublishCommandRunner } from "./run-command";
import type { OperationResponse } from "./types";
import { UPGRADE_BUILD_WARNING, type UpgradeDeps } from "./upgrade";

/**
 * «Επαναφορά προηγούμενης μηχανής…» (RS-UPG-SAFE) with real git in temp folders, as `upgrade.test.ts`: a temp
 * engine checkout and a bare repository standing in for the site's. No network and no real `gh`.
 */

const ORG = "RestoriaTest03Oct";
const LOGIN = "s070s";
const ACCOUNT = "c37183c7ff194115979e93e5b6228d1b";
const REFERENCE_WRANGLER = engineReferenceWrangler(readFileSync(join(process.cwd(), "wrangler.jsonc"), "utf8"));
const VALID_CONTENT = readFileSync(join(process.cwd(), "content", "examples", "doctor.content.json"), "utf8");
const NO_PREVIOUS = "Δεν υπάρχει προηγούμενη έκδοση της μηχανής που να ελέγχθηκε δημοσιευμένη.";

/** Real git on local folders; `gh auth token` is faked. */
const localRun: PublishCommandRunner = async (command: PublishCommand) => {
  if (command.command !== "gh") return runCommand(command);
  return { stdout: "gho_FAKErollbackAccountKey0123456789abcdef\n", stderr: "", exitCode: 0, timedOut: false };
};

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function writeFiles(dir: string, files: Readonly<Record<string, string>>): void {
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

/**
 * A site published on engine v1 whose live pages were verified then, upgraded to v2 (`app.ts` changed, `new.ts`
 * added), with its content edited on GitHub afterwards. With `seededHistory: false` it has no recorded upgrade yet.
 */
async function upgradedSite(t: TestContext, { seededHistory } = { seededHistory: true }) {
  const base = mkdtempSync(join(tmpdir(), "restoria-engine-rollback-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  writeFileSync(join(base, "gitconfig"), "[user]\n\tname = Restoria Test\n\temail = test@example.invalid\n[core]\n\tautocrlf = false\n");
  setEnv(t, "GIT_CONFIG_GLOBAL", join(base, "gitconfig"));
  setEnv(t, "GIT_CONFIG_NOSYSTEM", "1");
  for (const [name, folder] of [["RESTORIA_SITES_DIR", "sites"], ["RESTORIA_REPOS_DIR", "repos"], ["RESTORIA_AUDIT_DIR", "audit"], ["RESTORIA_DATA_DIR", "data"]]) {
    setEnv(t, name, join(base, folder));
  }
  setEnv(t, "RESTORIA_SECRETS_FILE", join(base, "secrets", "secrets.json"));
  savePlainSecrets({ cloudflareApiToken: TOKEN, githubOrg: ORG, expectedGithubLogin: LOGIN });

  const engine = join(base, "engine");
  mkdirSync(engine);
  git(engine, "init", "-q", "-b", "main");
  writeFiles(engine, { "wrangler.jsonc": REFERENCE_WRANGLER, "src/app.ts": "export const version = 1;\n", "content/content.json": "{}\n" });
  const v1 = commitAll(engine, "engine v1");
  git(base, "init", "-q", "--bare", "-b", "main", join(base, "engine-origin.git"));
  git(engine, "remote", "add", "origin", join(base, "engine-origin.git"));
  git(engine, "push", "-q", "origin", "main");

  const remote = join(base, "remotes", `${ORG}/dr-a.git`);
  mkdirSync(dirname(remote), { recursive: true });
  git(base, "init", "-q", "--bare", "-b", "main", remote);
  const seed = join(base, "seed");
  mkdirSync(seed);
  git(seed, "init", "-q", "-b", "main");
  writeFiles(seed, {
    "wrangler.jsonc": patchWranglerConfig(REFERENCE_WRANGLER, { slug: "dr-a", sendEmailDestinationAddress: "info@dr-a.gr" }),
    "src/app.ts": "export const version = 1;\n",
    "content/content.json": VALID_CONTENT,
  });
  const seeded = commitAll(seed, "seed");
  git(seed, "push", "-q", remote, "main");
  createSite({ slug: "dr-a", displayName: "dr-a", source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy("dr-a", {
    mode: "operator",
    github: {
      repo: `${ORG}/dr-a`,
      engineSha: v1,
      lastPublishedSha: seeded,
      ...(seededHistory ? { engineHistory: [{ engineSha: v1, siteCommit: seeded, at: "2026-11-20T10:00:00.000Z", verifiedLive: true }] } : {}),
    },
    cloudflare: { accountId: ACCOUNT, workerName: "dr-a", buildTriggerId: "trigger-dr-a" },
    url: "https://dr-a.dr-a.workers.dev",
  });

  const built: string[] = [];
  const variables: unknown[] = [];
  const deps: UpgradeDeps = {
    run: localRun,
    enginePath: engine,
    repoUrl: (repo) => join(base, "remotes", `${repo}.git`),
    author: commitAuthor(LOGIN),
    readEngineCi: async () => "green",
    buildSite: async (dir, options) => {
      variables.push(options?.variables);
      built.push(readFileSync(join(dir, "src", "app.ts"), "utf8").trim());
    },
    checkLogin: async () => {},
  };
  writeFiles(engine, { "src/app.ts": "export const version = 2;\n", "src/new.ts": "export {};\n" });
  const v2 = commitAll(engine, "engine v2");
  git(engine, "push", "-q", "origin", "main");
  const upgrade = await upgradeSite("dr-a", {}, deps);
  assert.ok(upgrade.kind === "plan");
  await upgradeSite("dr-a", { confirm: true, planHash: upgrade.plan.planHash }, deps);
  // An edit made on GitHub after the upgrade: the way back must keep it.
  const edited = VALID_CONTENT.replace('"Ραντεβού"', '"Ραντεβού τώρα"');
  git(seed, "pull", "-q", remote, "main");
  writeFiles(seed, { "content/content.json": edited });
  commitAll(seed, "content: edit");
  git(seed, "push", "-q", remote, "main");
  built.length = 0;
  variables.length = 0;

  const remoteGit = (...args: string[]) => git(base, "--git-dir", remote, ...args);
  return { v1, v2, seeded, engine, deps, built, variables, remoteGit, edited };
}

function planOf(answer: OperationResponse) {
  assert.ok(answer.kind === "plan");
  return answer.plan;
}

test("going back commits the earlier engine with the present content on top of the upgrade, never forced", async (t) => {
  const site = await upgradedSite(t);
  const before = site.remoteGit("rev-parse", "main");
  const plan = planOf(await rollbackEngine("dr-a", {}, site.deps));
  assert.equal(plan.operation, "engine_rollback");
  assert.deepEqual(plan.steps.map((step) => [step.id, step.title]), [["R1", "Έκδοση μηχανής"], ["R2", "Αποστολή των αλλαγών στο GitHub"]]);
  assert.match(plan.steps[0].detail ?? "", new RegExp(`^Από ${site.v2.slice(0, 7)} πίσω στην ${site.v1.slice(0, 7)}, που ελέγχθηκε δημοσιευμένη στις `));
  assert.equal(plan.steps[1].detail, `Καταχώριση «chore(engine): back to restoria ${site.v1.slice(0, 7)}» στο ${ORG}/dr-a.`);
  assert.deepEqual(site.built, [], "a plan builds nothing");
  assert.equal(site.remoteGit("rev-parse", "main"), before);

  // The route's own call with the fixture's dependencies: its production ones reach GitHub, so a test cannot.
  const done = await engineRollbackSite("dr-a", { confirm: true, planHash: plan.planHash }, site.deps);
  assert.ok(done.kind === "done");
  assert.deepEqual(done.warnings, [UPGRADE_BUILD_WARNING]);
  assert.deepEqual(site.built, ["export const version = 1;"], "built on this computer before the push");
  const address = "https://dr-a.dr-a.workers.dev";
  assert.deepEqual(site.variables, [{ RESTORIA_FALLBACK_SERVER_URL: address, RESTORIA_PUBLIC_ORIGIN: address }], "with the site's build variables");
  assert.equal(site.remoteGit("log", "-1", "--format=%s", "main"), `chore(engine): back to restoria ${site.v1.slice(0, 7)}`);
  assert.equal(site.remoteGit("rev-parse", "main~1"), before, "a new commit on top of main");
  assert.equal(site.remoteGit("show", "main:src/app.ts"), "export const version = 1;");
  assert.ok(!site.remoteGit("ls-tree", "-r", "--name-only", "main").includes("src/new.ts"), "v2's file is gone");
  assert.equal(site.remoteGit("show", "main:content/content.json"), site.edited.trim());
  const github = readSiteDeploy("dr-a")?.github;
  assert.equal(github?.engineSha, site.v1);
  const last = github?.engineHistory?.at(-1);
  assert.deepEqual([last?.engineSha, last?.siteCommit, last?.verifiedLive], [site.v1, site.remoteGit("rev-parse", "main"), null]);
});

test("AUD-07-z1-002: going back on a direct-deploy site whose upload fails records the failed commit", async (t) => {
  const site = await upgradedSite(t);
  updateSiteDeploy("dr-a", { directDeploy: true, cloudflare: { accountId: ACCOUNT, workerName: "dr-a", buildTriggerId: null } });
  const failing: UpgradeDeps = {
    ...site.deps,
    deployDirect: async () => {
      throw new SiteError("provider_error", 502, "upload failed", { reason: "direct_deploy_failed" });
    },
  };
  const plan = planOf(await rollbackEngine("dr-a", {}, failing));
  const error = await rollbackEngine("dr-a", { confirm: true, planHash: plan.planHash }, failing).catch((caught: unknown) => caught);
  assert.ok(error instanceof SiteError, String(error));
  assert.equal(error.code, "provider_error");
  assert.equal(readSiteDeploy("dr-a")?.github?.directUploadFailedSha, site.remoteGit("rev-parse", "main"), "the pushed commit");
});

test("a site's first recorded upgrade can be undone: the engine it ran before starts the history", async (t) => {
  const site = await upgradedSite(t, { seededHistory: false });
  const history = readSiteDeploy("dr-a")?.github?.engineHistory ?? [];
  assert.deepEqual(history.map((entry) => [entry.engineSha, entry.verifiedLive]), [[site.v1, true], [site.v2, null]]);
  assert.equal(history[0].siteCommit, site.seeded, "the commit main held before the upgrade");
  const plan = planOf(await rollbackEngine("dr-a", {}, site.deps));
  await rollbackEngine("dr-a", { confirm: true, planHash: plan.planHash }, site.deps);
  assert.equal(readSiteDeploy("dr-a")?.github?.engineSha, site.v1);
});

test("after going back, the engine left is not offered again, also after the next upgrade", async (t) => {
  const site = await upgradedSite(t);
  // v2's live pages passed too, so only the going back keeps it from being offered.
  const upgraded = readSiteDeploy("dr-a")?.github?.engineHistory ?? [];
  updateSiteDeploy("dr-a", { github: { engineHistory: upgraded.map((entry) => ({ ...entry, verifiedLive: true })) } });
  const plan = planOf(await rollbackEngine("dr-a", {}, site.deps));
  await rollbackEngine("dr-a", { confirm: true, planHash: plan.planHash }, site.deps);
  assert.deepEqual(readSiteDeploy("dr-a")?.github?.engineHistory?.map((entry) => entry.rolledBack ?? false), [false, true, false]);
  await assert.rejects(rollbackEngine("dr-a", {}, site.deps), (err: unknown) => err instanceof SiteError && err.message === NO_PREVIOUS);

  writeFiles(site.engine, { "src/app.ts": "export const version = 3;\n" });
  commitAll(site.engine, "engine v3");
  git(site.engine, "push", "-q", "origin", "main");
  const next = planOf(await upgradeSite("dr-a", {}, site.deps));
  await upgradeSite("dr-a", { confirm: true, planHash: next.planHash }, site.deps);
  assert.equal(previousVerifiedEngine(readSiteDeploy("dr-a") as SiteDeploy)?.engineSha, site.v1);
});

test("going back works with a broken newest engine: dirty, on another branch, not on GitHub and failing CI", async (t) => {
  const site = await upgradedSite(t);
  const broken: UpgradeDeps = { ...site.deps, readEngineCi: async () => assert.fail("a way back asks nothing of CI") };
  git(site.engine, "checkout", "-q", "-b", "fix-in-progress");
  writeFiles(site.engine, { "src/app.ts": "this does not build\n" });
  commitAll(site.engine, "not pushed");
  writeFiles(site.engine, { "src/uncommitted.ts": "export {};\n" });
  rmSync(join(site.engine, "..", "engine-origin.git"), { recursive: true, force: true });
  const plan = planOf(await rollbackEngine("dr-a", {}, broken));
  const done = await rollbackEngine("dr-a", { confirm: true, planHash: plan.planHash }, broken);
  assert.equal(done.kind, "done");
  assert.deepEqual(site.built, ["export const version = 1;"], "the build on this computer stays the check");
  assert.equal(site.remoteGit("show", "main:src/app.ts"), "export const version = 1;");
});

test("going back is refused when the engine checkout does not hold the earlier commit", async (t) => {
  const site = await upgradedSite(t);
  const history = readSiteDeploy("dr-a")?.github?.engineHistory ?? [];
  const unknown = "1".repeat(40);
  updateSiteDeploy("dr-a", { github: { engineHistory: history.map((entry) => (entry.engineSha === site.v1 ? { ...entry, engineSha: unknown } : entry)) } });
  const before = site.remoteGit("rev-parse", "main");
  await assert.rejects(rollbackEngine("dr-a", {}, site.deps), (err: unknown) => err instanceof SiteError && (err.details as { reason?: string }).reason === "no_engine_commit");
  assert.equal(site.remoteGit("rev-parse", "main"), before);
});

test("going back clears the live compare's result, and waits while a live compare holds the site", async (t) => {
  const site = await upgradedSite(t);
  updateSiteDeploy("dr-a", { github: { liveCompare: { sha: site.v2, at: "2026-11-28T10:00:00.000Z", identical: false, differing: 2 } } });
  const release = holdCompare("dr-a");
  try {
    await assert.rejects(rollbackEngine("dr-a", {}, site.deps), (err: unknown) => err instanceof SiteError && err.code === "busy");
  } finally {
    release();
  }
  const plan = planOf(await rollbackEngine("dr-a", {}, site.deps));
  const done = await rollbackEngine("dr-a", { confirm: true, planHash: plan.planHash }, site.deps);
  assert.ok(done.kind === "done");
  assert.equal(readSiteDeploy("dr-a")?.github?.liveCompare ?? null, null);
});

test("without a verified earlier engine the way back is refused", async (t) => {
  const site = await upgradedSite(t);
  const history = readSiteDeploy("dr-a")?.github?.engineHistory ?? [];
  updateSiteDeploy("dr-a", { github: { engineHistory: history.map((entry) => ({ ...entry, verifiedLive: false })) } });
  await assert.rejects(rollbackEngine("dr-a", {}, site.deps), (err: unknown) => err instanceof SiteError && err.message === NO_PREVIOUS);
});

test("AUD-08-b-001: with no publishing settings, going back names the site's own problem", async (t) => {
  const base = mkdtempSync(join(tmpdir(), "restoria-rollback-unset-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  for (const [name, folder] of [["RESTORIA_SITES_DIR", "sites"], ["RESTORIA_AUDIT_DIR", "audit"], ["RESTORIA_DATA_DIR", "data"], ["RESTORIA_SECRETS_FILE", "secrets.json"]]) {
    setEnv(t, name, join(base, folder));
  }
  createSite({ slug: "dr-local", displayName: "dr-local", source: { kind: "blank", vertical: "doctor" } });
  await assert.rejects(engineRollbackSite("dr-local", {}), (err: unknown) => err instanceof SiteError && err.code === "not_provisioned");
  await assert.rejects(engineRollbackSite("no-such-site", {}), (err: unknown) => err instanceof SiteError && err.code === "not_found");
});

test("previousVerifiedEngine: the newest verified engine other than the present one", () => {
  const entry = (engineSha: string, verifiedLive: boolean | null): EngineHistoryEntry => ({ engineSha, siteCommit: "c", at: "", verifiedLive });
  const deploy = (engineHistory: EngineHistoryEntry[]) => ({ github: { repo: "o/r", engineSha: "now", engineHistory } }) as unknown as SiteDeploy;
  assert.equal(previousVerifiedEngine(deploy([entry("a", true), entry("b", true), entry("c", false), entry("d", null), entry("now", true)]))?.engineSha, "b");
  assert.equal(previousVerifiedEngine(deploy([entry("a", null), entry("now", true)])), null);
  assert.equal(previousVerifiedEngine(deploy([])), null);
  assert.equal(previousVerifiedEngine(deploy([entry("a", true), { ...entry("b", true), rolledBack: true }, entry("now", null)]))?.engineSha, "a");
});

/**
 * Through the route only refusals can run: a plan reads the site's repository from GitHub with the production
 * dependencies. The slug names no site, so nothing is queued for a backup.
 */
test("the engine-rollback route: the write guard, a refused body and an unknown site's refusal", async (t) => {
  const base = mkdtempSync(join(tmpdir(), "restoria-rollback-route-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  for (const [name, folder] of [["RESTORIA_SITES_DIR", "sites"], ["RESTORIA_AUDIT_DIR", "audit"], ["RESTORIA_DATA_DIR", "data"], ["RESTORIA_SECRETS_FILE", "secrets.json"]]) {
    setEnv(t, name, join(base, folder));
  }
  savePlainSecrets({ cloudflareApiToken: TOKEN, githubOrg: ORG, expectedGithubLogin: LOGIN });
  const local = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };
  const post = (body: unknown, headers: Record<string, string> = local) => {
    const request = new Request("http://127.0.0.1:3200/restoria/api/sites/no-such-site/engine-rollback", { method: "POST", headers, body: JSON.stringify(body) });
    return engineRollbackRoute(request, { params: Promise.resolve({ slug: "no-such-site" }) } as never);
  };
  assert.equal((await post({}, { ...local, Origin: "http://evil.example" })).status, 403);
  assert.equal((await post({ confirm: "yes" })).status, 400);
  const refused = await post({});
  assert.equal(refused.status, 404);
});
