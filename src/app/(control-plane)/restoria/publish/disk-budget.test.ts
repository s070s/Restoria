import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test, type TestContext } from "node:test";
import { diskLowSentence, DISK_LOW_SENTENCE, MIN_FREE_DISK_GB } from "../lib/publish-copy";
import { sweepIdleWorkingCopies, sweepWhenDiskLow, readDiskStatus, removeIdleWorkingCopy, MIN_FREE_DISK_BYTES } from "./disk-budget";
import { acquireSiteLock } from "./lock";
import { ensureClone, fetchRemote, openWorkingCopy, remoteChangedPaths } from "./publish-checkout";
import { runCommand } from "./run-command";
import { setUiLanguage } from "@/lib/ui-text";
import { defaultUpgradeQueueDeps } from "./upgrade-queue";
import type { OperationPlan, StepReport } from "./types";
import type { EngineState, SiteUpgradeOutcome } from "./upgrade";

/**
 * RS-SCALE-06 (disk budget): real git on temp folders, a temp bare repository standing in for GitHub; nothing reaches
 * a network. The cleanup removes only what a clone can bring back (AC-003); the dashboard warns under the free-space
 * limit (AC-002).
 */

const SLUG = "dr-a";
const GIB = 1024 ** 3;

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.test", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

interface Kit {
  readonly base: string;
  readonly reposDir: string;
  readonly sitesDir: string;
  readonly remote: string;
  readonly copy: string;
}

/** Temp sites and repositories folders, a bare "GitHub" with one commit on main, and the site's working copy cloned from it. */
async function kit(t: TestContext, slug = SLUG): Promise<Kit> {
  const base = mkdtempSync(join(tmpdir(), "restoria-disk-"));
  const reposDir = join(base, "repos");
  const sitesDir = join(base, "sites");
  const remote = join(base, "github", `${slug}.git`);
  const previous = { repos: process.env.RESTORIA_REPOS_DIR, sites: process.env.RESTORIA_SITES_DIR };
  process.env.RESTORIA_REPOS_DIR = reposDir;
  process.env.RESTORIA_SITES_DIR = sitesDir;
  t.after(() => {
    if (previous.repos === undefined) delete process.env.RESTORIA_REPOS_DIR;
    else process.env.RESTORIA_REPOS_DIR = previous.repos;
    if (previous.sites === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous.sites;
    rmSync(base, { recursive: true, force: true });
  });
  mkdirSync(join(sitesDir, slug, "content"), { recursive: true });
  writeFileSync(join(sitesDir, slug, "content", "content.json"), "{}\n");
  mkdirSync(join(base, "seed"), { recursive: true });
  git(base, "init", "--quiet", "--bare", "--initial-branch=main", remote);
  const seed = join(base, "seed");
  git(seed, "init", "--quiet", "--initial-branch=main");
  writeFileSync(join(seed, "a.txt"), "one\n");
  git(seed, "add", "-A");
  git(seed, "commit", "--quiet", "-m", "first");
  git(seed, "push", "--quiet", remote, "main");
  await ensureClone(openWorkingCopy(slug, runCommand), pathToFileURL(remote).href);
  return { base, reposDir, sitesDir, remote, copy: join(reposDir, slug) };
}

test("RS-SCALE-06: a new working copy is a shallow clone (one commit of history)", async (t) => {
  const site = await kit(t);
  assert.equal(git(site.copy, "rev-parse", "--is-shallow-repository"), "true");
  assert.equal(git(site.copy, "rev-list", "--count", "HEAD"), "1");
});

test("RS-SCALE-06: a shallow copy still lists what changed on GitHub since the last publish (the missing commit is fetched alone)", async (t) => {
  const site = await kit(t);
  const seed = join(site.base, "seed");
  mkdirSync(join(seed, "content"), { recursive: true });
  writeFileSync(join(seed, "content", "content.json"), "{}\n");
  git(seed, "add", "-A");
  git(seed, "commit", "--quiet", "-m", "document");
  const since = git(seed, "rev-parse", "HEAD");
  writeFileSync(join(seed, "content", "content.json"), "{\"changed\":1}\n");
  git(seed, "commit", "--quiet", "-am", "changed on GitHub");
  writeFileSync(join(seed, "a.txt"), "elsewhere\n");
  git(seed, "commit", "--quiet", "-am", "other file");
  git(seed, "push", "--quiet", site.remote, "main");
  rmSync(site.copy, { recursive: true, force: true });
  const copy = openWorkingCopy(SLUG, runCommand);
  await ensureClone(copy, pathToFileURL(site.remote).href);
  await fetchRemote(copy);
  assert.equal(git(site.copy, "rev-list", "--count", "HEAD"), "1", "only the newest commit is in the copy");
  assert.deepEqual(await remoteChangedPaths(copy, since), ["content/content.json"]);
  assert.equal(await remoteChangedPaths(copy, "0".repeat(40)), null, "a commit GitHub does not know is unknown, as before");
});

test("RS-SIZE-SLIM: a fetch keeps the working copy at one commit of history, however many commits GitHub gains", async (t) => {
  const site = await kit(t);
  const seed = join(site.base, "seed");
  for (const name of ["second", "third"]) {
    writeFileSync(join(seed, "a.txt"), `${name}
`);
    git(seed, "commit", "--quiet", "-am", name);
  }
  git(seed, "push", "--quiet", site.remote, "main");
  await fetchRemote(openWorkingCopy(SLUG, runCommand));
  assert.equal(git(site.copy, "rev-list", "--count", "origin/main"), "1");
  assert.equal(git(site.copy, "rev-parse", "--is-shallow-repository"), "true");
});

test("RS-SCALE-06 AC-003: an idle, pushed, unchanged working copy is removed; the site folder and its document stay", async (t) => {
  const site = await kit(t);
  const result = await removeIdleWorkingCopy(runCommand, SLUG);
  assert.deepEqual(result, { removed: true });
  assert.equal(existsSync(site.copy), false);
  assert.equal(readFileSync(join(site.sitesDir, SLUG, "content", "content.json"), "utf8"), "{}\n", "the site folder is never touched");
  assert.equal(existsSync(join(site.reposDir, `${SLUG}.lock`)), false, "the cleanup's own lock is released");
});

test("RS-SCALE-06 AC-003: a removed copy is cloned again by the next publish step", async (t) => {
  const site = await kit(t);
  await removeIdleWorkingCopy(runCommand, SLUG);
  await ensureClone(openWorkingCopy(SLUG, runCommand), pathToFileURL(site.remote).href);
  assert.equal(readFileSync(join(site.copy, "a.txt"), "utf8").replace(/\r\n/g, "\n"), "one\n");
});

test("RS-SCALE-06 AC-003: a working copy with a changed or a new file is kept", async (t) => {
  const site = await kit(t);
  writeFileSync(join(site.copy, "a.txt"), "edited\n");
  assert.deepEqual(await removeIdleWorkingCopy(runCommand, SLUG), { removed: false, kept: "local_changes" });
  git(site.copy, "checkout", "--", "a.txt");
  writeFileSync(join(site.copy, "new.txt"), "new\n");
  assert.deepEqual(await removeIdleWorkingCopy(runCommand, SLUG), { removed: false, kept: "local_changes" });
  assert.equal(existsSync(join(site.copy, "new.txt")), true);
});

test("RS-SCALE-06 AC-003: a working copy with a commit GitHub does not have is kept", async (t) => {
  const site = await kit(t);
  writeFileSync(join(site.copy, "a.txt"), "second\n");
  git(site.copy, "commit", "--quiet", "-am", "unpushed");
  assert.deepEqual(await removeIdleWorkingCopy(runCommand, SLUG), { removed: false, kept: "unpushed" });
  assert.equal(existsSync(join(site.copy, ".git")), true);
});

test("RS-SIZE-SLIM: a copy whose commit GitHub moved past (shallow fetch, no reset) is still removed; a real local commit after that fetch is kept", async (t) => {
  const site = await kit(t);
  const seed = join(site.base, "seed");
  writeFileSync(join(seed, "a.txt"), "second\n");
  git(seed, "commit", "--quiet", "-am", "second");
  git(seed, "push", "--quiet", site.remote, "main");
  await fetchRemote(openWorkingCopy(SLUG, runCommand));
  assert.notEqual(git(site.copy, "rev-parse", "HEAD"), git(site.copy, "rev-parse", "origin/main"), "the copy is behind GitHub");
  assert.deepEqual(await removeIdleWorkingCopy(runCommand, SLUG), { removed: true });
});

test("RS-SIZE-SLIM: a real local commit made after a shallow fetch is still kept", async (t) => {
  const site = await kit(t);
  const seed = join(site.base, "seed");
  writeFileSync(join(seed, "a.txt"), "second\n");
  git(seed, "commit", "--quiet", "-am", "second");
  git(seed, "push", "--quiet", site.remote, "main");
  await fetchRemote(openWorkingCopy(SLUG, runCommand));
  writeFileSync(join(site.copy, "b.txt"), "local\n");
  git(site.copy, "add", "-A");
  git(site.copy, "commit", "--quiet", "-m", "local only");
  assert.deepEqual(await removeIdleWorkingCopy(runCommand, SLUG), { removed: false, kept: "unpushed" });
});

test("RS-SCALE-06 AC-003: a commit on another local branch, or a stash, also keeps the copy", async (t) => {
  const site = await kit(t);
  git(site.copy, "checkout", "--quiet", "-b", "side");
  writeFileSync(join(site.copy, "side.txt"), "side\n");
  git(site.copy, "add", "-A");
  git(site.copy, "commit", "--quiet", "-m", "side");
  git(site.copy, "checkout", "--quiet", "main");
  assert.deepEqual(await removeIdleWorkingCopy(runCommand, SLUG), { removed: false, kept: "unpushed" });
  git(site.copy, "branch", "--quiet", "-D", "side");
  writeFileSync(join(site.copy, "a.txt"), "stashed\n");
  git(site.copy, "stash", "--quiet");
  assert.deepEqual(await removeIdleWorkingCopy(runCommand, SLUG), { removed: false, kept: "local_changes" });
});

test("RS-SCALE-06 AC-003: nothing is removed while a publish or an upgrade holds the site's lock", async (t) => {
  const site = await kit(t);
  for (const operation of ["publish", "upgrade"] as const) {
    const release = acquireSiteLock(SLUG, operation);
    try {
      assert.deepEqual(await removeIdleWorkingCopy(runCommand, SLUG), { removed: false, kept: "busy" });
      assert.equal(existsSync(join(site.copy, ".git")), true, `kept during ${operation}`);
    } finally {
      release();
    }
  }
  assert.deepEqual(await removeIdleWorkingCopy(runCommand, SLUG), { removed: true });
});

test("RS-SCALE-06 AC-003: a folder that is not a git repository, or no folder at all, is left alone", async (t) => {
  const site = await kit(t);
  rmSync(join(site.copy, ".git"), { recursive: true, force: true });
  assert.deepEqual(await removeIdleWorkingCopy(runCommand, SLUG), { removed: false, kept: "not_a_repository" });
  assert.equal(readFileSync(join(site.copy, "a.txt"), "utf8").replace(/\r\n/g, "\n"), "one\n");
  rmSync(site.copy, { recursive: true, force: true });
  assert.deepEqual(await removeIdleWorkingCopy(runCommand, SLUG), { removed: false, kept: "no_copy" });
  assert.equal(existsSync(join(site.sitesDir, SLUG, "content", "content.json")), true);
});

test("RS-SCALE-06 AC-003: the sweep removes the idle copies only; locks, backup histories and the site folders stay", async (t) => {
  const site = await kit(t);
  await ensureClone(openWorkingCopy("dr-b", runCommand), pathToFileURL(site.remote).href);
  writeFileSync(join(site.reposDir, "dr-b", "a.txt"), "unsaved\n");
  mkdirSync(join(site.reposDir, `${SLUG}.backup.git`), { recursive: true });
  writeFileSync(join(site.reposDir, `${SLUG}.backup.git`, "HEAD"), "ref: refs/heads/restoria-draft\n");
  const outcome = await sweepIdleWorkingCopies(runCommand);
  assert.deepEqual(outcome.removed, [SLUG]);
  assert.deepEqual(outcome.kept, { "dr-b": "local_changes" });
  assert.equal(existsSync(join(site.reposDir, "dr-b", ".git")), true);
  assert.equal(existsSync(join(site.reposDir, `${SLUG}.backup.git`, "HEAD")), true, "the backup history is not a working copy");
  assert.equal(existsSync(join(site.sitesDir, SLUG, "content", "content.json")), true);
});

test("RS-SCALE-06: a low disk sweeps the idle working copies; a roomy one does nothing", async (t) => {
  const site = await kit(t);
  const roomy = { freeBytes: MIN_FREE_DISK_BYTES, limitBytes: MIN_FREE_DISK_BYTES };
  assert.equal(await sweepWhenDiskLow(roomy, runCommand), null);
  assert.equal(await sweepWhenDiskLow(null, runCommand), null);
  assert.equal(existsSync(join(site.copy, ".git")), true, "nothing removed while there is room");
  const low = { freeBytes: MIN_FREE_DISK_BYTES - 1, limitBytes: MIN_FREE_DISK_BYTES };
  const outcome = await sweepWhenDiskLow(low, runCommand);
  assert.deepEqual(outcome?.removed, [SLUG]);
  assert.equal(existsSync(site.copy), false);
});

test("RS-SCALE-06 AC-002: the dashboard warns under the free-space limit and not at or above it", async () => {
  await setUiLanguage("el");
  assert.equal(MIN_FREE_DISK_BYTES, MIN_FREE_DISK_GB * GIB);
  const low = { freeBytes: MIN_FREE_DISK_BYTES - 1, limitBytes: MIN_FREE_DISK_BYTES };
  assert.ok(diskLowSentence(low)?.includes(String(MIN_FREE_DISK_GB)), "the sentence names the limit");
  assert.equal(diskLowSentence({ freeBytes: MIN_FREE_DISK_BYTES, limitBytes: MIN_FREE_DISK_BYTES }), null);
  assert.equal(diskLowSentence({ freeBytes: 500 * GIB, limitBytes: MIN_FREE_DISK_BYTES }), null);
  assert.equal(diskLowSentence(null), null, "an unreadable disk gives no warning");
  assert.equal(diskLowSentence(undefined), null);
  assert.ok(DISK_LOW_SENTENCE.includes("{free}") && DISK_LOW_SENTENCE.includes("{limit}"));
});

test("RS-SCALE-06 AC-002: the free space is read from the emptiest of the folders the editor writes to", async (t) => {
  await kit(t);
  const asked: string[] = [];
  const fakeFree = (folder: string) => {
    asked.push(folder);
    return { bavail: folder.endsWith("repos") ? 5 : 900, bsize: GIB };
  };
  const status = readDiskStatus(fakeFree);
  assert.deepEqual(status, { freeBytes: 5 * GIB, limitBytes: MIN_FREE_DISK_BYTES });
  assert.ok(asked.length >= 2, "the sites folder and the repositories folder");
  const broken = readDiskStatus(() => {
    throw new Error("no such drive");
  });
  assert.equal(broken, null, "a drive that cannot be read is no warning");
});

test("RS-SCALE-06 AC-002: the dashboard shows the warning from the publish overview, in English too, and nothing when the disk is fine", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { SitesDashboard } = await import("../components/sites-dashboard");
  const overview = (freeGb: number) => ({
    settings: { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null },
    sites: {},
    disk: { freeBytes: freeGb * GIB, limitBytes: MIN_FREE_DISK_BYTES },
  });
  const render = (freeGb: number) => renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [], initialTrash: [], initialOverview: overview(freeGb), now: Date.now() }));
  try {
    await setUiLanguage("el");
    assert.ok(render(7).includes("7 GB"), "Greek warning names the free space");
    assert.ok(!render(300).includes("GB"), "no warning on a roomy disk");
    await setUiLanguage("en");
    const english = render(7);
    assert.ok(english.includes("7 GB") && /free/i.test(english), "English warning");
    assert.ok(!/[Ͱ-Ͽ]{4,}[^<]*GB/.test(english), "no Greek in the English warning");
  } finally {
    await setUiLanguage("el");
  }
});

// The queue's production wiring (RS-SCALE-06 review M1, L7): the answer of one site's upgrade step decides about its copy.
const ENGINE = {} as EngineState;
const planStep = (id: string, state: "exists" | "will_create" | "needs_you"): StepReport => ({ id, title: id, state });
const planOutcome = (...steps: StepReport[]): SiteUpgradeOutcome => ({ answer: { kind: "plan", plan: { operation: "upgrade", slug: SLUG, planHash: "b".repeat(64), steps, warnings: [] } satisfies OperationPlan }, pushedSha: null });

test("RS-SCALE-06 L7: a confirmed upgrade that finished releases the site's working copy through the queue's wiring", async (t) => {
  const site = await kit(t);
  const outcome: SiteUpgradeOutcome = { answer: { kind: "done" } as SiteUpgradeOutcome["answer"], pushedSha: "a".repeat(40) };
  const deps = defaultUpgradeQueueDeps({ upgrade: async () => outcome, run: runCommand });
  assert.equal(await deps.upgradeSite(SLUG, { confirm: true }, ENGINE), outcome);
  assert.equal(existsSync(site.copy), false);
});

test("RS-SCALE-06 M1: a dry run that finds the site up to date leaves no working copy", async (t) => {
  const site = await kit(t);
  const deps = defaultUpgradeQueueDeps({ upgrade: async () => planOutcome(planStep("U1", "exists"), planStep("U2", "exists")), run: runCommand });
  await deps.upgradeSite(SLUG, {}, ENGINE);
  assert.equal(existsSync(site.copy), false);
});

test("RS-SCALE-06 M1: a dry run that needs the operator leaves no working copy; one that will be upgraded keeps it for the upgrade", async (t) => {
  const site = await kit(t);
  const ready = defaultUpgradeQueueDeps({ upgrade: async () => planOutcome(planStep("U1", "exists"), planStep("U2", "will_create")), run: runCommand });
  await ready.upgradeSite(SLUG, {}, ENGINE);
  assert.equal(existsSync(site.copy), true, "ready: the confirmed upgrade needs the copy next");
  const needsYou = defaultUpgradeQueueDeps({ upgrade: async () => planOutcome(planStep("U1", "needs_you")), run: runCommand });
  await needsYou.upgradeSite(SLUG, {}, ENGINE);
  assert.equal(existsSync(site.copy), false);
});
