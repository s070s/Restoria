import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { isFinishedPublish } from "../lib/publish-finished";
import { SiteError } from "../lib/site-error";
import { createSite, listHistory, readHistory, readSite, readSiteDeploy, saveSiteContent, updateSiteDeploy } from "../lib/sites";
import { readAudit } from "./audit";
import { acquireSiteLock } from "./lock";
import {
  ACCOUNT,
  BLOB_NEW,
  BLOB_PUBLISHED,
  deps,
  fakeFetch,
  fakeGit,
  GH_TOKEN,
  gitSubcommand,
  operationsWorkspace,
  provisionedSite,
  recordingDeployDirect,
  REPO,
  SHA_NEW,
  SHA_PUBLISHED,
  SLUG,
  TAG,
  TOKEN,
  TRIGGER,
  URL_OF_SITE,
  VERSION_OLD,
  versionRoutes,
  WORKER,
  type FakeGitOptions,
  type FakeRoute,
} from "./operations-fixture";
import {
  BUILD_STARTS_SENTENCE,
  DIRECT_REBUILT_SENTENCE,
  IMPORT_PLAN_SENTENCE,
  IMPORTED_SENTENCE,
  NEWEST_BACK_SENTENCE,
  NOTHING_TO_PUBLISH,
  OPENS_TO_SEARCH_SENTENCE,
  parsePublishRequest,
  publishSite,
  publishedIsHidden,
  PUSHED_NOT_RECORDED_SENTENCE,
  REBUILD_RUNNING_SENTENCE,
  REBUILD_STARTED_SENTENCE,
  rebuildSite,
  REMOTE_CHANGED_SENTENCE,
  TEST_PUBLISH_WARNING,
  type PrePublishChecks,
  type PublishDeps,
} from "./site-publish";
import { TEST_IMAGE_REF } from "./test-images";
import { wrongLoginSentence } from "./github-login";
import { BRANCH_PROTECTED_HINT, MAIN_MOVED_SENTENCE, mirrorSiteFiles, recordPageDates } from "./publish-checkout";
import { runPrePublishChecks } from "./checks";
import { prePublishInput } from "./site-checks";
import { runCommand, type PublishCommand, type PublishCommandRunner } from "./run-command";
import { fontStoreSentences, type FontStore } from "./store-fonts";
import type { OperationPlan, OperationResponse } from "./types";

/**
 * «Δημοσίευση» (plan 35 WP4) against a fake `git` runner and a fake Cloudflare `fetch`, in a temp workspace: no
 * real repository, network call or program is ever involved.
 */

const PASS: PrePublishChecks = async () => ({ blocking: [], warnings: [] });

function publishDeps(git: FakeGitOptions = {}, routes: readonly FakeRoute[] = [], checks: PrePublishChecks = PASS) {
  const http = fakeFetch(routes);
  const commands = fakeGit(git);
  const all: PublishDeps = { ...deps(http.fetch, commands.run), checks };
  return { deps: all, calls: http.calls, commands: commands.commands };
}

function planOf(answer: OperationResponse): OperationPlan {
  assert.equal(answer.kind, "plan");
  return (answer as { plan: OperationPlan }).plan;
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

function subcommands(commands: readonly { args: readonly string[] }[]): string[] {
  return commands.map((command) => gitSubcommand(command.args).name);
}

test("a dry run fetches, copies the site's files in and answers the plan, with no commit, push or provider call", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = publishDeps({ changed: ["content/content.json", "content/media/_index.json"] });
  const plan = planOf(await publishSite(SLUG, {}, fake.deps));

  assert.deepEqual(
    plan.steps.map((step) => [step.id, step.state]),
    [["U1", "will_create"], ["U2", "will_create"], ["U3", "will_create"]],
  );
  assert.equal(plan.steps[0].detail, "2 αρχεία αλλάζουν (αναθεώρηση 0).");
  assert.match(plan.steps[1].detail ?? "", /Στο αποθετήριο του ιστότοπου \(RestoriaTest03Oct\/dr-dokimi\)/);
  // The first diff asks what changed on GitHub since the last publish (none), the second what this publish changes.
  // `auth` is `gh auth token --user`: the fetch talks to GitHub, so the settings' account's key is read first.
  assert.deepEqual(subcommands(fake.commands), ["remote", "auth", "fetch", "rev-parse", "show", "rev-parse", "diff", "reset", "clean", "add", "diff"]);
  assert.equal(fake.calls.length, 0);
  const copied = join(workspace.repos, SLUG, "content", "content.json");
  assert.equal(readFileSync(copied, "utf8"), readFileSync(join(workspace.sites, SLUG, "content", "content.json"), "utf8"));
  // The fetch signs in as the settings' GitHub account (GH_TOKEN, github-account.ts) for that one command, never
  // with a token in the URL.
  const fetch = fake.commands.find((command) => gitSubcommand(command.args).name === "fetch");
  assert.deepEqual(fetch?.args.slice(0, 4), ["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential"]);
  assert.equal(fetch?.env?.GH_TOKEN, GH_TOKEN, "as the settings' account: its key is in GH_TOKEN, not in an argument");
  assert.ok(!fetch?.args.some((arg) => arg.includes(GH_TOKEN)));
});

test("a confirmed publish writes one audit line with the commit, the GitHub account and what changed since the published copy (UXF-23, R-079)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const local: unknown = JSON.parse(readFileSync(join(workspace.sites, SLUG, "content", "content.json"), "utf8"));
  // GitHub holds the same document with one group different.
  const published = JSON.stringify({ ...(local as Record<string, unknown>), rating: "older" });
  const plan = planOf(await publishSite(SLUG, {}, publishDeps({ remoteContent: published }).deps));
  await publishSite(SLUG, { confirm: true, planHash: plan.planHash }, publishDeps({ remoteContent: published }).deps);
  const line = readAudit(SLUG).find((entry) => entry.action.startsWith("published "));
  assert.equal(line?.sha, SHA_NEW);
  assert.equal(line?.by, "s070s");
  assert.deepEqual(line?.changed?.groups, ["rating"]);
});

test("confirmed, it commits and pushes to main and records the commit, the content blob and the revision", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps().deps));
  const fake = publishDeps();
  const done = await publishSite(SLUG, { confirm: true, planHash: plan.planHash }, fake.deps);

  assert.equal(done.kind, "done");
  assert.deepEqual(
    done.kind === "done" ? done.steps.map((step) => step.state) : [],
    ["done", "done", "running"],
  );
  // `gh auth token` («auth») and GitHub's GET /user: the account is checked before anything is committed.
  assert.deepEqual(subcommands(fake.commands).slice(-6), ["diff", "auth", "commit", "rev-parse", "push", "rev-parse"]);
  assert.ok(fake.calls.some((call) => call.method === "GET" && call.url === "https://api.github.com/user"));
  const push = fake.commands.find((command) => gitSubcommand(command.args).name === "push");
  assert.deepEqual(gitSubcommand(push?.args ?? []).rest, ["--quiet", "origin", "HEAD:main"]);
  const commit = fake.commands.find((command) => gitSubcommand(command.args).name === "commit");
  assert.ok(commit?.args.includes("user.email=s070s@users.noreply.github.com"));
  assert.ok(commit?.args.includes("content: publish revision 0"));
  const github = readSiteDeploy(SLUG)?.github;
  assert.equal(github?.lastPublishedSha, SHA_NEW);
  assert.equal(github?.lastPublishedContentBlob, BLOB_NEW);
  assert.equal(github?.publishedRevision, 0);

  const audit = readAudit(SLUG);
  assert.ok(audit.some((line) => line.action === "confirmed by the operator"));
  assert.ok(audit.some((line) => line.action.includes("push") && line.ok));
  // «Βήμα N από M»: the progress line reads which step started last (plan 62).
  const started = audit.filter((line) => line.action === "step started").map((line) => line.step);
  assert.deepEqual(started, ["U1", "U2"]);
  assert.ok(!JSON.stringify(audit).includes(TOKEN));
});

test("the site's Google fonts are stored in the working copy before it is staged, and the plan says what happened (A4)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = publishDeps({ changed: ["content/fonts/fonts.json"] });
  const stored: { dir: string; documentThere: boolean; commandsBefore: string[] }[] = [];
  const storeFonts: FontStore = async (dir) => {
    stored.push({ dir, documentThere: existsSync(join(dir, "content", "content.json")), commandsBefore: subcommands(fake.commands) });
    return { changed: true, added: ["Manrope"], failed: ["Lora"] };
  };
  const plan = planOf(await publishSite(SLUG, {}, { ...fake.deps, storeFonts }));

  assert.equal(stored.length, 1);
  assert.equal(stored[0].dir, join(workspace.repos, SLUG), "the working copy, never the site's own folder");
  assert.ok(stored[0].documentThere, "after the site's files are copied in");
  assert.deepEqual(stored[0].commandsBefore.slice(-2), ["reset", "clean"], "before they are staged");
  assert.deepEqual(plan.warnings.slice(0, 2), fontStoreSentences({ changed: true, added: ["Manrope"], failed: ["Lora"] }));
  // Without a store (every other test here), nothing is said about fonts.
  assert.ok(!planOf(await publishSite(SLUG, {}, publishDeps().deps)).warnings.some((line) => line.includes("Γραμματοσειρές")));
});

/** The site's own document with one service that has no photo; its text as written. */
function siteWithServiceWithoutPhoto(sitesDir: string): { file: string; text: string } {
  const file = join(sitesDir, SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8"));
  document.practice.services = [{ slug: "exetasi", name: { el: "Εξέταση", en: "Exam" }, description: { el: "Σύντομα.", en: "Short." } }];
  const text = `${JSON.stringify(document, null, 2)}\n`;
  writeFileSync(file, text);
  return { file, text };
}

test("a test publish: its own plan and hash, test images in the copy sent only, deploy.test and the audit record it", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const local = siteWithServiceWithoutPhoto(workspace.sites);
  const asked: (boolean | undefined)[] = [];
  const checks: PrePublishChecks = async (_slug, options) => {
    asked.push(options?.test);
    return { blocking: [], warnings: ["Ο ιστότοπος έχει ακόμη στοιχεία του ιατρού του παραδείγματος."] };
  };

  const normal = planOf(await publishSite(SLUG, {}, publishDeps({}, [], checks).deps));
  const plan = planOf(await publishSite(SLUG, { test: true }, publishDeps({}, [], checks).deps));
  assert.deepEqual(asked, [false, true], "the checks are told which publish it is");
  assert.equal(plan.test, true);
  assert.equal(normal.test, undefined);
  assert.equal(plan.warnings[0], TEST_PUBLISH_WARNING);
  assert.notEqual(plan.planHash, normal.planHash);
  const mixed = await refusal(() => publishSite(SLUG, { confirm: true, planHash: plan.planHash }, publishDeps({}, [], checks).deps));
  assert.equal(mixed.code, "plan_changed", "a test plan cannot be confirmed as a normal publish");

  const done = await publishSite(SLUG, { test: true, confirm: true, planHash: plan.planHash }, publishDeps({}, [], checks).deps);
  assert.equal(done.kind, "done");
  const sent = JSON.parse(readFileSync(join(workspace.repos, SLUG, "content", "content.json"), "utf8"));
  assert.equal(sent.practice.services[0].image, TEST_IMAGE_REF);
  assert.equal(sent.practice.services[0].imageAlt.el, "Δοκιμαστική εικόνα");
  assert.ok(existsSync(join(workspace.repos, SLUG, TEST_IMAGE_REF)), "the placeholder is sent with it");
  assert.equal(readFileSync(local.file, "utf8"), local.text, "the site's own document is untouched");
  assert.equal(readSiteDeploy(SLUG)?.test, true);
  assert.ok(readAudit(SLUG).some((line) => line.action === "confirmed by the operator" && line.test === true));

  // A normal publish afterwards sends the real document again and clears deploy.test.
  const published = { remoteBlob: BLOB_NEW };
  const again = planOf(await publishSite(SLUG, {}, publishDeps(published).deps));
  await publishSite(SLUG, { confirm: true, planHash: again.planHash }, publishDeps(published).deps);
  const resent = JSON.parse(readFileSync(join(workspace.repos, SLUG, "content", "content.json"), "utf8"));
  assert.equal(resent.practice.services[0].image, undefined);
  assert.equal(readSiteDeploy(SLUG)?.test, false);
});

test("a confirmation of another plan is plan_changed and nothing is committed", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = publishDeps();
  const err = await refusal(() => publishSite(SLUG, { confirm: true, planHash: "0".repeat(64) }, fake.deps));
  assert.equal(err.code, "plan_changed");
  assert.ok(!subcommands(fake.commands).includes("commit"));
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_PUBLISHED);
});

test("content changed by the site's own /admin is remote_changed, before the working copy is reset", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = publishDeps({ remoteBlob: BLOB_NEW });
  const err = await refusal(() => publishSite(SLUG, {}, fake.deps));
  assert.equal(err.code, "remote_changed");
  assert.equal(err.status, 409);
  assert.equal(err.message, REMOTE_CHANGED_SENTENCE);
  assert.ok(!subcommands(fake.commands).includes("reset"));
});

test("AUD-07-a-003: a document missing on GitHub is no reason to refuse, the confirmed publish puts it back", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const missing = { remoteBlob: null, remoteChanged: ["content/content.json"] };
  const plan = planOf(await publishSite(SLUG, {}, publishDeps(missing).deps));
  const fake = publishDeps(missing);
  const done = await publishSite(SLUG, { confirm: true, planHash: plan.planHash }, fake.deps);
  assert.equal(done.kind, "done");
  assert.ok(subcommands(fake.commands).includes("push"), "the document goes back to GitHub");
});

test("AUD-07-a-003: with the document missing on GitHub, an image changed online is still remote_changed", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = publishDeps({ remoteBlob: null, remoteChanged: ["public/images/a.jpg"], localBlobs: { "public/images/a.jpg": "f".repeat(40) } });
  const err = await refusal(() => publishSite(SLUG, {}, fake.deps));
  assert.equal(err.code, "remote_changed");
  assert.deepEqual(err.details.changedOnline, ["public/images/a.jpg"]);
});

test("two people on one site: a colleague's publish since this computer's last publish is refused, and «Λήψη αλλαγών» is the way on (plan 39)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const { content } = readSite(SLUG);
  const theirs = JSON.parse(JSON.stringify(content)) as { identity: { noindex: boolean } };
  theirs.identity.noindex = !theirs.identity.noindex;
  // The colleague's publish moved main to SHA_NEW with another document.
  const github = { remoteBlob: BLOB_NEW, remoteSha: SHA_NEW, remoteContent: `${JSON.stringify(theirs, null, 2)}\n` };
  const refused = publishDeps(github);
  const err = await refusal(() => publishSite(SLUG, {}, refused.deps));
  assert.equal(err.code, "remote_changed");
  assert.match(err.message, /συνεργάτης/);
  assert.ok(err.message.includes("«Λήψη αλλαγών»"), "the sentence names the dialog's own button");
  assert.ok(!subcommands(refused.commands).includes("push") && !subcommands(refused.commands).includes("commit"), "nothing pushed over their work");

  const plan = planOf(await publishSite(SLUG, parsePublishRequest({ importRemote: true }), publishDeps(github).deps));
  await publishSite(SLUG, parsePublishRequest({ importRemote: true, confirm: true, planHash: plan.planHash }), publishDeps(github).deps);
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_NEW);
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedContentBlob, BLOB_NEW);
  // After the pull, this computer publishes on top of the colleague's version.
  assert.equal(planOf(await publishSite(SLUG, {}, publishDeps(github).deps)).operation, "publish");
});

test("an image replaced on GitHub with the document untouched is remote_changed too, and the import brings it", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = publishDeps({ remoteChanged: ["public/images/hero.jpg"] });
  const err = await refusal(() => publishSite(SLUG, {}, fake.deps));
  assert.equal(err.code, "remote_changed");
  assert.deepEqual(err.details.changedOnline, ["public/images/hero.jpg"]);
  assert.ok(!subcommands(fake.commands).includes("reset"), "the local image is never copied over it");
  const diff = fake.commands.find((command) => gitSubcommand(command.args).rest.includes("origin/main"));
  // Neither are the stored fonts (A4): they are made from the document again at every publish.
  assert.deepEqual(
    gitSubcommand(diff?.args ?? []).rest,
    ["--name-only", SHA_PUBLISHED, "origin/main", "--", "content", "public/images", ":(exclude)content/examples", ":(exclude)content/fonts", ":(exclude)content/page-dates.json"],
    "the engine sample sites are never the site's own change",
  );

  // «Λήψη αλλαγών»: the replaced image comes in over the local one; any other local file stays as it is.
  const repoImages = join(workspace.repos, SLUG, "public", "images");
  const siteImages = join(workspace.sites, SLUG, "public", "images");
  mkdirSync(repoImages, { recursive: true });
  mkdirSync(siteImages, { recursive: true });
  writeFileSync(join(repoImages, "hero.jpg"), "replaced on GitHub");
  writeFileSync(join(siteImages, "hero.jpg"), "old local");
  writeFileSync(join(repoImages, "other.jpg"), "older");
  writeFileSync(join(siteImages, "other.jpg"), "mine");
  const git = { remoteSha: SHA_NEW, remoteChanged: ["public/images/hero.jpg"], remoteContent: JSON.stringify(readSite(SLUG).content) };
  const plan = planOf(await publishSite(SLUG, parsePublishRequest({ importRemote: true }), publishDeps(git).deps));
  assert.match(plan.steps[0].detail ?? "", /1 εικόνα που άλλαξε στο GitHub αντικαθιστά την τοπική, η οποία κρατιέται στον φάκελο \.history/);
  await publishSite(SLUG, parsePublishRequest({ importRemote: true, confirm: true, planHash: plan.planHash }), publishDeps(git).deps);
  assert.equal(readFileSync(join(siteImages, "hero.jpg"), "utf8"), "replaced on GitHub");
  assert.equal(readFileSync(join(siteImages, "other.jpg"), "utf8"), "mine");
  // L8: the local image it replaced is kept under the time of the import (the deps' clock), the other is not touched.
  const kept = join(workspace.sites, SLUG, ".history", "media", "2026-10-03T12-00-00-000Z", "public", "images");
  assert.equal(readFileSync(join(kept, "hero.jpg"), "utf8"), "old local");
  assert.equal(existsSync(join(kept, "other.jpg")), false);
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_NEW, "the next publish compares from here");
});

test("DATA-005: «Λήψη αλλαγών» of a document this engine would refuse is refused in its plan, before any image is copied", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const siteImages = join(workspace.sites, SLUG, "public", "images");
  mkdirSync(siteImages, { recursive: true });
  writeFileSync(join(siteImages, "hero.jpg"), "old local");
  const newer = { ...readSite(SLUG).content, somethingNew: { nested: true } };
  const git = { remoteSha: SHA_NEW, remoteChanged: ["public/images/hero.jpg"], remoteContent: JSON.stringify(newer) };
  const fake = publishDeps(git);
  const err = await refusal(() => publishSite(SLUG, parsePublishRequest({ importRemote: true }), fake.deps));
  assert.equal(err.code, "dropped_keys");
  assert.match(err.message, /somethingNew/);
  assert.ok(!subcommands(fake.commands).includes("reset"), "the working copy is not moved");
  assert.equal(readFileSync(join(siteImages, "hero.jpg"), "utf8"), "old local");
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_PUBLISHED);
});

test("nothing to publish says so and offers «Νέα κατασκευή»; confirmed, it only records the revision", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  updateSiteDeploy(SLUG, { github: { publishedRevision: null } });
  const plan = planOf(await publishSite(SLUG, {}, publishDeps({ changed: [] }, versionRoutes()).deps));
  assert.deepEqual(
    plan.steps.map((step) => step.state),
    ["exists", "skipped", "skipped"],
  );
  assert.ok(plan.warnings.includes(NOTHING_TO_PUBLISH));
  // The plan has nothing to confirm, so the dry run itself records the revision: the badge stops saying
  // «Μη δημοσιευμένες αλλαγές» for a save that changed nothing publishing copies.
  assert.equal(readSiteDeploy(SLUG)?.github?.publishedRevision, 0);

  const fake = publishDeps({ changed: [] }, versionRoutes());
  const done = await publishSite(SLUG, { confirm: true, planHash: plan.planHash }, fake.deps);
  assert.equal(done.kind, "done");
  assert.ok(!subcommands(fake.commands).includes("commit"));
  // Only Cloudflare's answer to «which version is served?» (the newest one): nothing is written or built.
  assert.deepEqual(fake.calls.map((call) => call.method), ["GET", "GET"]);
  assert.equal(readSiteDeploy(SLUG)?.github?.publishedRevision, 0);
});

test("after «Επαναφορά έκδοσης…», «Δημοσίευση» with nothing to send builds the newest version again", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const routes = [...versionRoutes(VERSION_OLD), ...rebuildRoutes()];
  const plan = planOf(await publishSite(SLUG, {}, publishDeps({ changed: [] }, routes).deps));
  assert.deepEqual(plan.steps.map((step) => [step.id, step.state]), [["U1", "exists"], ["U2", "skipped"], ["U3", "will_create"]]);
  assert.ok(plan.warnings.includes(NEWEST_BACK_SENTENCE));
  assert.ok(!plan.warnings.includes(NOTHING_TO_PUBLISH), "it never says the live site already has this content");

  const fake = publishDeps({ changed: [] }, routes);
  const done = await publishSite(SLUG, { confirm: true, planHash: plan.planHash }, fake.deps);
  assert.ok(done.kind === "done" && done.steps[2].state === "running");
  assert.deepEqual(fake.calls.filter((call) => call.method !== "GET").map((call) => call.path), [
    `/accounts/c37183c7ff194115979e93e5b6228d1b/builds/triggers/${TRIGGER}/builds`,
  ]);
  assert.ok(!subcommands(fake.commands).includes("push"));
});

test("«Νέα κατασκευή» with nothing changed starts a Workers Builds build of main, and pushes nothing", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const routes = rebuildRoutes();
  const plan = planOf(await publishSite(SLUG, { rebuild: true }, publishDeps({ changed: [] }, routes).deps));
  assert.equal(plan.steps[2].state, "will_create");

  const fake = publishDeps({ changed: [] }, routes);
  const done = await publishSite(SLUG, { rebuild: true, confirm: true, planHash: plan.planHash }, fake.deps);
  assert.equal(done.kind, "done");
  const posts = fake.calls.filter((call) => call.method === "POST");
  assert.equal(posts.length, 1);
  assert.equal(posts[0].path, `/accounts/c37183c7ff194115979e93e5b6228d1b/builds/triggers/${TRIGGER}/builds`);
  // The published commit itself is built (plan 62): never an empty commit, never whatever main holds by then.
  assert.deepEqual(posts[0].body, { branch: "main", commit_hash: SHA_PUBLISHED });
  assert.equal(posts[0].authorization, `Bearer ${TOKEN}`);
  assert.ok(!subcommands(fake.commands).includes("push"));
  // The status waits three minutes for this build from now, not from the old push.
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedAt, "2026-10-03T12:00:00.000Z");
});

const DIRECT_SITE = { directDeploy: true, cloudflare: { buildTriggerId: null } } as const;

test("a direct-deploy site: the confirmed publish pushes, then builds and uploads on this PC, and makes no Workers Builds call (RS-SCALE-10)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, DIRECT_SITE);
  const direct = recordingDeployDirect();
  const withDirect = (fake: ReturnType<typeof publishDeps>) => ({ ...fake.deps, deployDirect: direct.deployDirect });
  const plan = planOf(await publishSite(SLUG, {}, withDirect(publishDeps())));
  assert.equal(plan.steps[2].id, "U3");
  assert.equal(plan.steps[2].title, "Κατασκευή και έλεγχος δημοσίευσης");
  assert.ok(!plan.warnings.includes(BUILD_STARTS_SENTENCE), "the 'build starts on Cloudflare' sentence is left out");

  const fake = publishDeps();
  const done = await publishSite(SLUG, { confirm: true, planHash: plan.planHash }, withDirect(fake));
  assert.equal(done.kind, "done");
  assert.deepEqual(done.kind === "done" ? done.steps.map((step) => step.state) : [], ["done", "done", "done"]);
  assert.ok(subcommands(fake.commands).includes("push"));
  assert.equal(direct.calls.length, 1);
  assert.equal(direct.calls[0].dir, join(workspace.repos, SLUG));
  assert.deepEqual(direct.calls[0].target, {
    accountId: ACCOUNT, workerName: WORKER, commitSha: SHA_NEW, offline: false,
    buildVariables: { RESTORIA_FALLBACK_SERVER_URL: URL_OF_SITE, RESTORIA_PUBLIC_ORIGIN: URL_OF_SITE },
  });
  assert.ok(!fake.calls.some((call) => call.path.includes("/builds/")), "no Workers Builds call");
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_NEW);
});

test("a direct-deploy site whose upload fails says so and keeps the push recorded", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, DIRECT_SITE);
  const failing = async () => {
    throw new SiteError("provider_error", 502, "upload failed", { reason: "direct_deploy_failed" });
  };
  const plan = planOf(await publishSite(SLUG, {}, { ...publishDeps().deps, deployDirect: failing }));
  const err = await refusal(() => publishSite(SLUG, { confirm: true, planHash: plan.planHash }, { ...publishDeps().deps, deployDirect: failing }));
  assert.equal(err.code, "provider_error");
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_NEW);
  assert.equal(readSiteDeploy(SLUG)?.github?.directUploadFailedSha, SHA_NEW, "AUD-07-a-002: the failed upload is recorded");
});

test("AUD-07-a-001: «Νέα κατασκευή» on a direct-deploy site builds the published commit here and uploads it, with no Workers Builds call", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, DIRECT_SITE);
  const direct = recordingDeployDirect();
  const fake = publishDeps();
  const done = await rebuildSite(SLUG, { ...fake.deps, deployDirect: direct.deployDirect });
  assert.ok(done.kind === "done");
  assert.deepEqual(done.steps.map((step) => [step.id, step.state]), [["U3", "done"]]);
  assert.deepEqual(done.warnings, [DIRECT_REBUILT_SENTENCE]);
  assert.equal(done.rebuilt, true);
  assert.equal(direct.calls.length, 1);
  assert.equal(direct.calls[0].dir, join(workspace.repos, SLUG));
  assert.equal(direct.calls[0].target.commitSha, SHA_PUBLISHED);
  assert.ok(!fake.calls.some((call) => call.path.includes("/builds/")), "no Workers Builds call");
  const names = subcommands(fake.commands);
  assert.ok(!names.includes("commit") && !names.includes("push"));
  assert.ok(names.includes("reset"), "the working copy is reset to the published commit before the build");
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedAt, "2026-10-03T12:00:00.000Z");
});

test("AUD-07-a-001: a direct-deploy «Νέα κατασκευή» whose upload fails says so and keeps the published commit; main moved uploads nothing", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, DIRECT_SITE);
  const failing = async () => {
    throw new SiteError("provider_error", 502, "upload failed", { reason: "direct_deploy_failed" });
  };
  const err = await refusal(() => rebuildSite(SLUG, { ...publishDeps().deps, deployDirect: failing }));
  assert.equal(err.code, "provider_error");
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_PUBLISHED);

  const direct = recordingDeployDirect();
  const moved = publishDeps({ remoteSha: SHA_NEW });
  const changed = await refusal(() => rebuildSite(SLUG, { ...moved.deps, deployDirect: direct.deployDirect }));
  assert.equal(changed.code, "remote_changed");
  assert.equal(direct.calls.length, 0);
});

test("AUD-07-b-002: after a failed direct upload, «Δημοσίευση» with rebuild plans U3 and uploads the recorded push, with no push", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, DIRECT_SITE);
  const failing = async () => {
    throw new SiteError("provider_error", 502, "upload failed", { reason: "direct_deploy_failed" });
  };
  const firstPlan = planOf(await publishSite(SLUG, {}, { ...publishDeps().deps, deployDirect: failing }));
  await refusal(() => publishSite(SLUG, { confirm: true, planHash: firstPlan.planHash }, { ...publishDeps().deps, deployDirect: failing }));
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_NEW);

  const direct = recordingDeployDirect();
  const withDirect = (fake: ReturnType<typeof publishDeps>) => ({ ...fake.deps, deployDirect: direct.deployDirect });
  const plan = planOf(await publishSite(SLUG, { rebuild: true }, withDirect(publishDeps({ changed: [], remoteSha: SHA_NEW, remoteBlob: BLOB_NEW }))));
  assert.equal(plan.steps[2].id, "U3");
  assert.equal(plan.steps[2].state, "will_create");

  const fake = publishDeps({ changed: [], remoteSha: SHA_NEW, remoteBlob: BLOB_NEW });
  const done = await publishSite(SLUG, { rebuild: true, confirm: true, planHash: plan.planHash }, withDirect(fake));
  assert.equal(done.kind, "done");
  assert.equal(direct.calls.length, 1);
  assert.equal(direct.calls[0].target.commitSha, SHA_NEW);
  assert.ok(!subcommands(fake.commands).includes("push"));
});

test("CP-PUBLISH-07: «Νέα κατασκευή» confirmed while a build of the site runs starts no second one", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await publishSite(SLUG, { rebuild: true }, publishDeps({ changed: [] }, rebuildRoutes()).deps));
  const running = publishDeps({ changed: [] }, rebuildRoutes("running"));
  const busy = await refusal(() => publishSite(SLUG, { rebuild: true, confirm: true, planHash: plan.planHash }, running.deps));
  assert.equal(busy.code, "busy");
  assert.equal(busy.message, REBUILD_RUNNING_SENTENCE);
  assert.ok(!running.calls.some((call) => call.method === "POST"), "no second build is queued");
});

/** «Νέα κατασκευή»'s Cloudflare: the Worker, its recent builds (`buildStatus` for the newest) and the build start. */
function rebuildRoutes(buildStatus = "stopped"): FakeRoute[] {
  const build = { build_uuid: "build-1", status: buildStatus, build_outcome: buildStatus === "stopped" ? "fail" : null, created_on: "2026-10-03T10:00:00Z" };
  return [
    ["GET", /\/workers\/scripts$/, () => [{ id: WORKER, tag: TAG }]],
    ["GET", new RegExp(`/builds/workers/${TAG}/builds$`), () => [build]],
    ["POST", /\/builds\/triggers\/[^/]+\/builds$/, () => ({ build_uuid: "build-2", status: "queued", build_outcome: null, created_on: "2026-10-03T12:00:00Z" })],
  ];
}

test("«Νέα κατασκευή» builds the published commit again at once: no plan, no commit, no push (plan 62 item 14)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = publishDeps({}, rebuildRoutes());
  const done = await rebuildSite(SLUG, fake.deps);
  assert.ok(done.kind === "done");
  assert.deepEqual(done.steps.map((step) => [step.id, step.state]), [["U3", "running"]]);
  assert.deepEqual(done.warnings, [REBUILD_STARTED_SENTENCE]);
  assert.equal(done.rebuilt, true, "REGRESSION2-03: the open editor must not take a rebuild for a publish");
  assert.equal(isFinishedPublish(done, SLUG), false);
  assert.equal(done.url, "https://dr-dokimi.dr-dokimi.workers.dev");
  const posts = fake.calls.filter((call) => call.method === "POST");
  assert.equal(posts.length, 1);
  assert.deepEqual(posts[0].body, { branch: "main", commit_hash: SHA_PUBLISHED });
  const names = subcommands(fake.commands);
  assert.ok(!names.includes("commit") && !names.includes("push"));
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedAt, "2026-10-03T12:00:00.000Z");
  assert.ok(readAudit(SLUG).some((line) => line.action === "build started again by the operator"));

  // With a domain attached, the answer names the domain, as every done answer does.
  updateSiteDeploy(SLUG, { domain: "dr-dokimi.gr" });
  const withDomain = await rebuildSite(SLUG, publishDeps({}, rebuildRoutes()).deps);
  assert.ok(withDomain.kind === "done" && withDomain.url === "https://dr-dokimi.gr");
});

test("«Νέα κατασκευή» refuses while a build runs, when main moved on GitHub, and on an offline site", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const running = publishDeps({}, rebuildRoutes("running"));
  const busy = await refusal(() => rebuildSite(SLUG, running.deps));
  assert.equal(busy.code, "busy");
  assert.equal(busy.message, REBUILD_RUNNING_SENTENCE);
  assert.ok(!running.calls.some((call) => call.method === "POST"));

  // Building main now would deploy someone else's commit, not this editor's publish.
  const moved = publishDeps({ remoteSha: SHA_NEW }, rebuildRoutes());
  const changed = await refusal(() => rebuildSite(SLUG, moved.deps));
  assert.equal(changed.code, "remote_changed");
  assert.equal(changed.message, REMOTE_CHANGED_SENTENCE);
  assert.ok(!moved.calls.some((call) => call.method === "POST"));

  updateSiteDeploy(SLUG, { offline: true });
  const offline = publishDeps({}, rebuildRoutes());
  assert.equal((await refusal(() => rebuildSite(SLUG, offline.deps))).code, "offline");
  assert.equal(offline.calls.length, 0);
});

test("refusals before anything runs: offline, not provisioned, not configured, blocking checks", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);

  updateSiteDeploy(SLUG, { offline: true });
  let fake = publishDeps();
  assert.equal((await refusal(() => publishSite(SLUG, {}, fake.deps))).code, "offline");
  updateSiteDeploy(SLUG, { offline: false, cloudflare: null });
  assert.equal((await refusal(() => publishSite(SLUG, {}, fake.deps))).code, "not_provisioned");
  assert.equal(fake.commands.length, 0);

  updateSiteDeploy(SLUG, { cloudflare: { accountId: "c37183c7ff194115979e93e5b6228d1b", workerName: SLUG, buildTriggerId: TRIGGER } });
  const blocking: PrePublishChecks = async () => ({ blocking: ["Η αντίθεση του κουμπιού είναι χαμηλή."], warnings: ["Λείπει ο τομέας."] });
  fake = publishDeps({}, [], blocking);
  const failed = await refusal(() => publishSite(SLUG, {}, fake.deps));
  assert.equal(failed.code, "checks_failed");
  assert.equal(failed.status, 422);
  assert.deepEqual(failed.details.blocking, ["Η αντίθεση του κουμπιού είναι χαμηλή."]);
  assert.equal(fake.commands.length, 0);
});

test("without publishing settings it is not_configured", async (t) => {
  const workspace = operationsWorkspace(t, false);
  provisionedSite(workspace);
  const err = await refusal(() => publishSite(SLUG, {}, publishDeps().deps));
  assert.equal(err.code, "not_configured");
});

test("the checks' warnings are shown above the plan", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const warn: PrePublishChecks = async () => ({ blocking: [], warnings: ["Ο ιστότοπος θα εμφανίζεται στις μηχανές αναζήτησης χωρίς δικό του τομέα."] });
  const plan = planOf(await publishSite(SLUG, {}, publishDeps({}, [], warn).deps));
  assert.equal(plan.warnings[0], "Ο ιστότοπος θα εμφανίζεται στις μηχανές αναζήτησης χωρίς δικό του τομέα.");
});

test("the fields the warnings name reach the plan, outside its hash (sale audit C3, C5)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const link = { label: "Αρχική → 2. Βίντεο εισαγωγής → Υπότιτλοι", path: ["pages", 0, "sections", 1, "props", "captions"] };
  const warn: PrePublishChecks = async () => ({ blocking: [], warnings: ["Αυτά τα βίντεο δεν έχουν υπότιτλους."], warningFields: [link] });
  const plan = planOf(await publishSite(SLUG, {}, publishDeps({}, [], warn).deps));
  assert.deepEqual(plan.warningFields, [link]);
  const withoutLinks: PrePublishChecks = async () => ({ blocking: [], warnings: ["Αυτά τα βίντεο δεν έχουν υπότιτλους."] });
  const plain = planOf(await publishSite(SLUG, {}, publishDeps({}, [], withoutLinks).deps));
  assert.equal(plain.warningFields, undefined, "no links, no key");
  assert.equal(plan.planHash, plain.planHash, "the links do not change what is confirmed");
});

test("a refused push is provider_auth with the steps reached, and site.json keeps the last publish", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps().deps));
  const fake = publishDeps({ pushExit: 128, pushError: "remote: Permission to RestoriaTest03Oct/dr-dokimi.git denied to s070s." });
  const err = await refusal(() => publishSite(SLUG, { confirm: true, planHash: plan.planHash }, fake.deps));
  assert.equal(err.code, "provider_auth");
  const steps = err.details.steps as Array<{ id: string; state: string }>;
  assert.deepEqual(
    steps.map((step) => step.state),
    ["done", "failed", "will_create"],
  );
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_PUBLISHED);
});

test("gh signed in as another account stops the publish before anything is committed or pushed", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps().deps));
  const http = fakeFetch([], null, "personal-account");
  const git = fakeGit();
  const err = await refusal(() => publishSite(SLUG, { confirm: true, planHash: plan.planHash }, { ...deps(http.fetch, git.run), checks: PASS }));
  assert.equal(err.code, "provider_auth");
  assert.equal(err.message, wrongLoginSentence("personal-account", "s070s"));
  assert.ok(!subcommands(git.commands).includes("commit") && !subcommands(git.commands).includes("push"));
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_PUBLISHED);
});

test("a push that fails for another reason is provider_error (try again), and a token in git's output never leaves", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps().deps));
  const pushError = `fatal: unable to access 'https://x-access-token:${TOKEN}@github.com/RestoriaTest03Oct/dr-dokimi.git/': Could not resolve host: github.com`;
  const fake = publishDeps({ pushExit: 1, pushError });
  const err = await refusal(() => publishSite(SLUG, { confirm: true, planHash: plan.planHash }, fake.deps));
  assert.equal(err.code, "provider_error");
  assert.match(String(err.details.output), /Could not resolve host/);
  assert.ok(!JSON.stringify({ message: err.message, details: err.details }).includes(TOKEN));
  assert.ok(!JSON.stringify(readAudit(SLUG)).includes(TOKEN));
});

test("a push whose answer was lost but that reached GitHub is recorded as published, so the next publish goes ahead", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps().deps));
  const fake = publishDeps({ pushExit: 1, pushError: "fatal: the remote end hung up unexpectedly", pushLands: true });
  const done = await publishSite(SLUG, { confirm: true, planHash: plan.planHash }, fake.deps);
  assert.equal(done.kind, "done");
  assert.deepEqual(subcommands(fake.commands).slice(-4), ["push", "fetch", "rev-parse", "rev-parse"], "fetched again to see where main is");
  const github = readSiteDeploy(SLUG)?.github;
  assert.equal(github?.lastPublishedSha, SHA_NEW);
  assert.equal(github?.lastPublishedContentBlob, BLOB_NEW);
  // GitHub now holds this editor's own push: the next publish is not remote_changed.
  assert.equal(planOf(await publishSite(SLUG, {}, publishDeps({ remoteBlob: BLOB_NEW }).deps)).operation, "publish");
});

test("a push refused because main moved is plan_changed; one GitHub declined (protected branch) says what to change", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps().deps));
  const behind = " ! [rejected]        HEAD -> main (fetch first)\nerror: failed to push some refs to 'https://github.com/RestoriaTest03Oct/dr-dokimi.git'";
  const moved = await refusal(() => publishSite(SLUG, { confirm: true, planHash: plan.planHash }, publishDeps({ pushExit: 1, pushError: behind }).deps));
  assert.equal(moved.code, "plan_changed");
  assert.equal(moved.message, MAIN_MOVED_SENTENCE);
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_PUBLISHED);

  const protectedBranch =
    "remote: error: GH006: Protected branch update failed for refs/heads/main.\n ! [remote rejected] HEAD -> main (protected branch hook declined)";
  const declined = await refusal(() => publishSite(SLUG, { confirm: true, planHash: plan.planHash }, publishDeps({ pushExit: 1, pushError: protectedBranch }).deps));
  assert.equal(declined.code, "provider_error");
  assert.equal(declined.details.reason, "push_declined");
  assert.ok(declined.message.endsWith(BRANCH_PROTECTED_HINT), declined.message);
  assert.match(declined.message, /μια νέα προσπάθεια δεν θα βοηθήσει/);
});

test("an unexpected error while preparing is answered as a stopped step and written to «Αρχείο ενεργειών…»", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = publishDeps();
  const broken: PublishDeps = {
    ...fake.deps,
    run: async (command) => {
      if (gitSubcommand(command.args).name === "reset") throw new TypeError("an editor bug");
      return fake.deps.run(command);
    },
  };
  const err = await refusal(() => publishSite(SLUG, {}, broken));
  assert.equal(err.code, "io_error");
  assert.match(err.message, /δεν μπόρεσε να ολοκληρώσει το βήμα/);
  assert.ok(readAudit(SLUG).some((line) => line.action === "stopped by an unexpected error" && line.detail === "an editor bug"));
});

test("another operation holding the site's lock makes publish busy", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const release = acquireSiteLock(SLUG, "offline");
  t.after(release);
  const fake = publishDeps();
  assert.equal((await refusal(() => publishSite(SLUG, {}, fake.deps))).code, "busy");
  assert.equal(fake.commands.length, 0);
});

test("a missing working copy is cloned from the site's repository first", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = publishDeps();
  const cloning: PublishDeps = {
    ...fake.deps,
    run: async (command) => {
      if (gitSubcommand(command.args).name === "clone") mkdirSync(join(command.cwd ?? "", SLUG, ".git"), { recursive: true });
      return fake.deps.run(command);
    },
  };
  // No working copy yet (a new PC): publish has to clone it.
  rmSync(join(workspace.repos, SLUG), { recursive: true, force: true });
  await publishSite(SLUG, {}, cloning);
  const clone = fake.commands.find((command) => gitSubcommand(command.args).name === "clone")!;
  assert.equal(gitSubcommand(clone.args).name, "clone");
  assert.equal(clone.env?.GH_TOKEN, GH_TOKEN, "the clone acts as the settings' account");
  assert.ok(!clone.args.some((arg) => arg.includes(GH_TOKEN)), "no token in an argument");
  assert.ok(clone.args.includes("https://github.com/RestoriaTest03Oct/dr-dokimi.git"));
  assert.equal(clone.cwd, workspace.repos);
  // The only fetch left is the one commit of the last publish that a shallow clone lacks (`haveCommit`, RS-SCALE-06).
  const fetches = fake.commands.filter((command) => gitSubcommand(command.args).name === "fetch");
  assert.ok(fetches.every((command) => command.args.includes("--depth") && !command.args.includes("main")), "a fresh clone is not fetched again");
});

test("mirrorSiteFiles adds and updates the site's files, never deletes one, and skips unchanged ones", (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const site = join(workspace.sites, SLUG);
  const repo = join(workspace.repos, SLUG);
  mkdirSync(join(site, "public", "images"), { recursive: true });
  writeFileSync(join(site, "public", "images", "new.jpg"), "new");
  mkdirSync(join(repo, "public", "images"), { recursive: true });
  writeFileSync(join(repo, "public", "images", "uploaded-by-owner.jpg"), "owner");

  const first = mirrorSiteFiles(site, repo);
  assert.ok(first >= 2);
  assert.ok(existsSync(join(repo, "public", "images", "new.jpg")));
  assert.ok(existsSync(join(repo, "public", "images", "uploaded-by-owner.jpg")));
  assert.equal(mirrorSiteFiles(site, repo), 0);
  writeFileSync(join(site, "public", "images", "new.jpg"), "changed");
  assert.equal(mirrorSiteFiles(site, repo), 1);
  assert.equal(readFileSync(join(repo, "public", "images", "new.jpg"), "utf8"), "changed");
});

test("mirrorSiteFiles skips the temp files of a stopped write and does not count them (AUD-17-a-003)", (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const site = join(workspace.sites, SLUG);
  const repo = join(workspace.repos, SLUG);
  mkdirSync(join(site, "content", "media"), { recursive: true });
  mkdirSync(join(site, "public", "images"), { recursive: true });
  writeFileSync(join(site, "content", "media", "a.png"), "png");
  writeFileSync(join(site, "public", "images", "b.jpg"), "jpg");
  const baseline = mirrorSiteFiles(site, repo);
  writeFileSync(join(site, "content", "media", "a.png.tmp-1-abcdef03"), "half");
  writeFileSync(join(site, "public", "images", "b.jpg.tmp-1-abcdef04"), "half");

  assert.equal(mirrorSiteFiles(site, repo), 0, `${baseline} files were copied before; the temp files add none`);
  assert.equal(existsSync(join(repo, "content", "media", "a.png.tmp-1-abcdef03")), false);
  assert.equal(existsSync(join(repo, "public", "images", "b.jpg.tmp-1-abcdef04")), false);
});

test("recordPageDates (SEO-15): the first publish records every page with no date, an unchanged document rewrites nothing, a changed page gets the day", (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const site = join(workspace.sites, SLUG);
  const repo = join(workspace.repos, SLUG);
  mirrorSiteFiles(site, repo);
  const ledgerFile = join(repo, "content", "page-dates.json");
  const readLedger = () => JSON.parse(readFileSync(ledgerFile, "utf8")) as { pages: Record<string, { hash: string; date: string | null }> };

  assert.equal(recordPageDates(repo, new Date("2026-11-01T10:00:00Z")), true);
  const first = readLedger();
  assert.ok(Object.keys(first.pages).length > 0 && Object.values(first.pages).every((page) => page.date === null), "nothing is known about the old pages");
  assert.equal(recordPageDates(repo, new Date("2026-11-02T10:00:00Z")), false, "unchanged: the file is not written again");

  // Edit the home page's own text in the working copy, as a publish of a changed document would find it.
  const documentFile = join(repo, "content", "content.json");
  const document = JSON.parse(readFileSync(documentFile, "utf8")) as { pages: { slug: string; sections: { props: Record<string, unknown> }[] }[] };
  document.pages.find((page) => page.slug === "home")!.sections[0].props.seoDatesProbe = "changed";
  writeFileSync(documentFile, JSON.stringify(document, null, 2));
  assert.equal(recordPageDates(repo, new Date("2026-11-16T23:30:00Z")), true);
  const second = readLedger();
  assert.equal(second.pages.home.date, "2026-11-16", "the page that changed has the publish day (UTC)");
  assert.notEqual(second.pages.home.hash, first.pages.home.hash);
  for (const [key, page] of Object.entries(second.pages)) if (key !== "home") assert.deepEqual(page, first.pages[key], `${key} did not change`);
});

test("«Λήψη αλλαγών» makes the published document local, keeps the old one in the history, and records it", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const { content, meta } = readSite(SLUG);
  const remote = JSON.parse(JSON.stringify(content)) as { identity: { noindex: boolean } };
  // Someone changed the document online (on GitHub), so the published document differs from the local one.
  remote.identity.noindex = !remote.identity.noindex;
  const fake = publishDeps({ remoteBlob: BLOB_NEW, remoteSha: SHA_NEW, remoteContent: `${JSON.stringify(remote, null, 2)}\n` });
  // First the plan: the local document is not touched until it is confirmed.
  const plan = planOf(await publishSite(SLUG, parsePublishRequest({ importRemote: true }), fake.deps));
  assert.deepEqual(plan.steps.map((step) => [step.id, step.state]), [["I1", "will_create"], ["I2", "will_create"]]);
  assert.ok(plan.warnings.includes(IMPORT_PLAN_SENTENCE));
  assert.equal(readSite(SLUG).meta.revision, meta.revision, "nothing imported by the plan");
  const done = await publishSite(SLUG, parsePublishRequest({ importRemote: true, confirm: true, planHash: plan.planHash }), fake.deps);

  assert.equal(done.kind, "done");
  assert.ok(done.kind === "done" && done.warnings.includes(IMPORTED_SENTENCE));
  const after = readSite(SLUG).meta;
  assert.equal(after.revision, meta.revision + 1);
  const kept = listHistory(SLUG).some((entry) => JSON.stringify(readHistory(SLUG, entry.sha)) === JSON.stringify(content));
  assert.ok(kept, "the local document it replaced is in the history");
  const github = readSiteDeploy(SLUG)?.github;
  assert.equal(github?.lastPublishedContentBlob, BLOB_NEW);
  assert.equal(github?.lastPublishedSha, SHA_NEW);
  assert.equal(github?.publishedRevision, after.revision);
  assert.ok(!subcommands(fake.commands).includes("push"));
  assert.equal(readSite(SLUG).content.identity.noindex, remote.identity.noindex);
});

test("«Λήψη αλλαγών» brings the owner's uploaded photos (never replacing a local one), so the next publish passes the checks", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const remote = JSON.parse(JSON.stringify(readSite(SLUG).content)) as { identity: { logo: string | null } };
  remote.identity.logo = "content/media/owner/logo.jpg";
  // The working copy at origin/main: the owner's upload is there, and so is an older copy of a local photo.
  const repoMedia = join(workspace.repos, SLUG, "content", "media");
  const siteMedia = join(workspace.sites, SLUG, "content", "media");
  mkdirSync(join(repoMedia, "owner"), { recursive: true });
  mkdirSync(siteMedia, { recursive: true });
  writeFileSync(join(repoMedia, "owner", "logo.jpg"), "the owner's logo");
  writeFileSync(join(repoMedia, "local.jpg"), "older");
  writeFileSync(join(siteMedia, "local.jpg"), "mine");
  const fake = publishDeps({ remoteBlob: BLOB_NEW, remoteSha: SHA_NEW, remoteContent: JSON.stringify(remote) });
  const plan = planOf(await publishSite(SLUG, parsePublishRequest({ importRemote: true }), fake.deps));
  assert.ok(!existsSync(join(siteMedia, "owner")), "the plan copies no photo");
  const done = await publishSite(SLUG, parsePublishRequest({ importRemote: true, confirm: true, planHash: plan.planHash }), fake.deps);

  assert.equal(readFileSync(join(siteMedia, "owner", "logo.jpg"), "utf8"), "the owner's logo");
  assert.equal(readFileSync(join(siteMedia, "local.jpg"), "utf8"), "mine");
  assert.ok(done.kind === "done" && /1 νέο αρχείο εικόνας/.test(done.steps[0].detail ?? ""));
  // The imported document names the photo, and the site folder has it: «Δημοσίευση» is not refused for it.
  assert.deepEqual(readSite(SLUG).content.identity.logo, "content/media/owner/logo.jpg");
  assert.ok(!runPrePublishChecks(prePublishInput(SLUG)).blocking.some((finding) => finding.id === "missing_media"));
  rmSync(join(siteMedia, "owner"), { recursive: true });
  assert.ok(runPrePublishChecks(prePublishInput(SLUG)).blocking.some((finding) => finding.id === "missing_media"), "without the copy it would block");
});

test("parsePublishRequest refuses fields of the wrong type", () => {
  assert.deepEqual(parsePublishRequest({ rebuild: true, confirm: false }), {
    confirm: false,
    planHash: undefined,
    stepByStep: undefined,
    typedConfirmation: undefined,
    rebuild: true,
    importRemote: undefined,
    test: undefined,
  });
  assert.equal(parsePublishRequest({ test: true }).test, true);
  assert.equal(parsePublishRequest({ test: false }).test, false);
  for (const body of [null, [], { rebuild: "yes" }, { confirm: 1 }, { planHash: 5 }, { planHash: "x".repeat(500) }, { test: "true" }, { test: 1 }]) {
    assert.throws(() => parsePublishRequest(body), (err: unknown) => err instanceof SiteError && err.code === "invalid_request");
  }
});

test("a site set up for owner editing before plan 62 publishes as an operator site: no lock, no draft store, no U4", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { mode: "owner-editing", cloudflare: { kvNamespaceId: "0f2ac74b498b48028cb68387c421e279" } });
  // A test publish is a normal one too (the owner-editing refusal went with /admin).
  assert.equal(planOf(await publishSite(SLUG, { test: true }, publishDeps().deps)).test, true);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps().deps));
  assert.ok(!plan.steps.some((step) => step.id === "U4"));
  const fake = publishDeps();
  await publishSite(SLUG, { confirm: true, planHash: plan.planHash }, fake.deps);
  // The one call is GitHub's login check before the push.
  assert.deepEqual(fake.calls.map((call) => call.url), ["https://api.github.com/user"]);
});

test("the blob compared is the one this editor published last (a never-recorded blob does not block)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  // Recorded: a different blob on main means someone else published (remote_changed).
  const refused = await refusal(() => publishSite(SLUG, {}, publishDeps({ remoteBlob: BLOB_NEW }).deps));
  assert.equal(refused.code, "remote_changed");
  // Never recorded (a site set up before blobs were kept): the same main goes ahead to the plan.
  updateSiteDeploy(SLUG, { github: { lastPublishedContentBlob: null } });
  const plan = planOf(await publishSite(SLUG, {}, publishDeps({ remoteBlob: BLOB_NEW }).deps));
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "will_create", "will_create"]);
});

test("a push whose record could not be written is said to be sent, and the next publish records it instead of «άλλαξε online» (M4)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps().deps));
  // Another editor process holds the site's save lock while the push runs: site.json cannot be written.
  const lockFolder = join(workspace.sites, ".save-locks");
  const holdSaveLock = () => {
    mkdirSync(lockFolder, { recursive: true });
    writeFileSync(join(lockFolder, `${SLUG}.lock`), "");
  };
  const err = await refusal(() => publishSite(SLUG, { confirm: true, planHash: plan.planHash }, publishDeps({ onPush: holdSaveLock }).deps));
  assert.equal(err.message, PUSHED_NOT_RECORDED_SENTENCE);
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_PUBLISHED, "not recorded");
  rmSync(lockFolder, { recursive: true, force: true });

  // GitHub holds exactly this PC's document: nothing to send, and the push is recorded now.
  const pushed = { remoteBlob: BLOB_NEW, remoteSha: SHA_NEW, changed: [], localBlobs: { "content/content.json": BLOB_NEW } };
  const next = planOf(await publishSite(SLUG, {}, publishDeps(pushed, versionRoutes()).deps));
  assert.equal(next.operation, "publish");
  const github = readSiteDeploy(SLUG)?.github;
  assert.equal(github?.lastPublishedSha, SHA_NEW);
  assert.equal(github?.lastPublishedContentBlob, BLOB_NEW);
});

test("a document changed online that is not this PC's own is still remote_changed", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = publishDeps({ remoteBlob: BLOB_NEW, localBlobs: { "content/content.json": "f".repeat(40) } });
  assert.equal((await refusal(() => publishSite(SLUG, {}, fake.deps))).code, "remote_changed");
});

/** The site's document saved with «Εκτός μηχανών αναζήτησης» `noindex`; the published one is `remoteContent`. */
function setNoindex(noindex: boolean): void {
  const { content, meta } = readSite(SLUG);
  const changed = { ...content, identity: { ...content.identity, noindex } };
  saveSiteContent(SLUG, changed, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
}

function documentWith(noindex: boolean): string {
  return `${JSON.stringify({ identity: { noindex } })}\n`;
}

test("a plan that turns «Εκτός μηχανών αναζήτησης» off compared with what GitHub holds says it opens the site to Google", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setNoindex(false);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps({ remoteContent: documentWith(true) }).deps));
  assert.ok(plan.warnings.includes(OPENS_TO_SEARCH_SENTENCE));
});

test("a plan that keeps «Εκτός μηχανών αναζήτησης» as GitHub has it says nothing of Google", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  // Already open online and still open: an ordinary publish of a launched site.
  setNoindex(false);
  const open = planOf(await publishSite(SLUG, {}, publishDeps({ remoteContent: documentWith(false) }).deps));
  assert.ok(!open.warnings.includes(OPENS_TO_SEARCH_SENTENCE));
  // Hidden before and after: nothing opens.
  setNoindex(true);
  const hidden = planOf(await publishSite(SLUG, {}, publishDeps({ remoteContent: documentWith(true) }).deps));
  assert.ok(!hidden.warnings.includes(OPENS_TO_SEARCH_SENTENCE));
});

test("a published document that cannot be read or is not an object is taken as hidden, so an open plan still says it opens the site", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setNoindex(false);
  for (const remoteContent of ["not json", "[]", "null"]) {
    const plan = planOf(await publishSite(SLUG, {}, publishDeps({ remoteContent }).deps));
    assert.ok(plan.warnings.includes(OPENS_TO_SEARCH_SENTENCE), remoteContent);
  }
  // No document on GitHub at all (`null`) is hidden too, without asking git for it.
  assert.equal(publishedIsHidden(null), true);
  assert.equal(publishedIsHidden(documentWith(false)), false);
});

// AUD-07-z1-004: with no document on GitHub, the last published one (read from the working copy's own blob) decides.
test("with no document on GitHub, a known open published document gives no opening line; an unknown blob still gives it", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setNoindex(false);
  const planWith = async (blobText: string | null) => {
    const fake = publishDeps({ remoteBlob: null, remoteChanged: ["content/content.json"] });
    const inner = fake.deps.run;
    const asked: PublishCommand[] = [];
    const run: PublishCommandRunner = async (command) => {
      if (gitSubcommand(command.args).name !== "cat-file") return inner(command);
      asked.push(command);
      const found = blobText !== null;
      return { stdout: blobText ?? "", stderr: "", exitCode: found ? 0 : 128, timedOut: false };
    };
    const plan = planOf(await publishSite(SLUG, {}, { ...fake.deps, run }));
    return { plan, asked };
  };
  const open = await planWith(documentWith(false));
  assert.ok(!open.plan.warnings.includes(OPENS_TO_SEARCH_SENTENCE));
  assert.deepEqual(open.asked[0]?.args.slice(-3), ["cat-file", "blob", BLOB_PUBLISHED], "the last published blob, in the working copy");
  const unknown = await planWith(null);
  assert.ok(unknown.plan.warnings.includes(OPENS_TO_SEARCH_SENTENCE));
});

// AUD-07-d-002: the build hides only on `identity.noindex === true`, so the plan reads a missing key the same way.
test("a published document without the noindex key is open, as the build reads it", async (t) => {
  assert.equal(publishedIsHidden('{"identity":{}}'), false);
  assert.equal(publishedIsHidden("{}"), false);
  assert.equal(publishedIsHidden('{"identity":{"noindex":true}}'), true);
  assert.equal(publishedIsHidden("not json"), true);
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setNoindex(false);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps({ remoteContent: '{"identity":{}}' }).deps));
  assert.ok(!plan.warnings.includes(OPENS_TO_SEARCH_SENTENCE));
});

test("a save between the read and the copy: the plan judges the document that is sent, so an open switch still says it opens the site", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setNoindex(true);
  const fake = publishDeps({ remoteContent: documentWith(true) });
  const run: typeof fake.deps.run = async (command) => {
    // The working copy is reset right before the site's files are copied: the Owner's save lands in between.
    if (gitSubcommand(command.args).name === "reset") setNoindex(false);
    return fake.deps.run(command);
  };
  const plan = planOf(await publishSite(SLUG, {}, { ...fake.deps, run }));
  assert.ok(plan.warnings.includes(OPENS_TO_SEARCH_SENTENCE));
});

// RS-UX-FIX-06: the form's recipient reaches the site repository's `wrangler.jsonc` through «Δημοσίευση» itself.
const WRANGLER_AS_ENGINE_MADE = readFileSync(join(import.meta.dirname, "test-fixtures", "dr-deigmatias.wrangler.jsonc"), "utf8");
const FORM_DESTINATION_LINE = /"destination_address"\s*:\s*"([^"]*)"/;

function realGit(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.test", ...args], { cwd, encoding: "utf8" }).trim();
}

/**
 * The real `git` against a bare repository that stands for the site's GitHub repository (its https address is
 * answered by the local one); `gh` answers the token as the other tests' fake does.
 */
function localGithubRunner(bare: string): PublishCommandRunner {
  const url = pathToFileURL(bare).href;
  return async (command) => {
    if (command.command === "gh") return { stdout: `${GH_TOKEN}\n`, stderr: "", exitCode: 0, timedOut: false };
    return runCommand({ ...command, args: command.args.map((arg) => (arg === `https://github.com/${REPO}.git` ? url : arg)) });
  };
}

/** The site's repository on a local "GitHub" holding the site's own document and an engine-made `wrangler.jsonc`. */
function localSiteRepository(workspace: { base: string; repos: string; sites: string }): { bare: string; run: PublishCommandRunner } {
  const bare = join(workspace.base, "github.git");
  mkdirSync(bare, { recursive: true });
  realGit(bare, "init", "-q", "--bare", "-b", "main");
  const seed = join(workspace.base, "seed");
  mkdirSync(join(seed, "content"), { recursive: true });
  realGit(seed, "init", "-q", "-b", "main");
  writeFileSync(join(seed, "wrangler.jsonc"), WRANGLER_AS_ENGINE_MADE);
  writeFileSync(join(seed, "content", "content.json"), readFileSync(join(workspace.sites, SLUG, "content", "content.json"), "utf8"));
  realGit(seed, "add", "-A");
  realGit(seed, "commit", "-q", "-m", "seed");
  realGit(seed, "push", "-q", bare, "main");
  const sha = realGit(seed, "rev-parse", "HEAD");
  const blob = realGit(seed, "rev-parse", "HEAD:content/content.json");
  // The working copy is cloned from the repository on the first publish.
  rmSync(join(workspace.repos, SLUG), { recursive: true, force: true });
  updateSiteDeploy(SLUG, { github: { lastPublishedSha: sha, lastPublishedContentBlob: blob, publishedRevision: null } });
  return { bare, run: localGithubRunner(bare) };
}

function setFormAddresses(addresses: { recipient?: string; contactEmail?: string }): void {
  const file = join(process.env.RESTORIA_SITES_DIR ?? "", SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8"));
  document.contact.email = addresses.contactEmail ?? null;
  document.integrations = { ...document.integrations, formDelivery: { enabled: false, ...(addresses.recipient ? { recipient: addresses.recipient } : {}) } };
  writeFileSync(file, `${JSON.stringify(document, null, 2)}\n`);
}

async function publishOnce(run: PublishCommandRunner): Promise<{ plan: OperationPlan; done: OperationResponse | null }> {
  const http = fakeFetch(versionRoutes());
  const all: PublishDeps = { ...deps(http.fetch, run), checks: PASS };
  const plan = planOf(await publishSite(SLUG, {}, all));
  if (plan.steps[1].state !== "will_create") return { plan, done: null };
  return { plan, done: await publishSite(SLUG, { confirm: true, planHash: plan.planHash }, all) };
}

function remoteDestination(bare: string): string | undefined {
  return FORM_DESTINATION_LINE.exec(realGit(bare, "show", "main:wrangler.jsonc"))?.[1];
}

test("the form recipient: a publish writes it into the repository's wrangler.jsonc and records it; clearing it or changing «Email επικοινωνίας» moves the destination; a second publish has nothing to send", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setFormAddresses({ recipient: "forms@iatreio.gr", contactEmail: "info@iatreio.gr" });
  const { bare, run } = localSiteRepository(workspace);
  assert.equal(remoteDestination(bare), "info@example-client-domain.gr");

  const first = await publishOnce(run);
  assert.ok(first.plan.warnings.includes("Ο παραλήπτης της φόρμας γίνεται forms@iatreio.gr."), "the plan says what the recipient becomes");
  assert.equal(first.done?.kind, "done");
  assert.equal(remoteDestination(bare), "forms@iatreio.gr", "the pushed wrangler.jsonc holds the recipient");
  assert.equal(readSiteDeploy(SLUG)?.github?.formDestination, "forms@iatreio.gr", "recorded as the one this editor wrote");

  const second = await publishOnce(run);
  assert.deepEqual(second.plan.steps.map((step) => step.state), ["exists", "skipped", "skipped"], "nothing new: nothing to send");
  assert.ok(second.plan.warnings.includes(NOTHING_TO_PUBLISH));

  // Cleared: the destination this editor wrote is replaceable, so «Email επικοινωνίας» takes over.
  setFormAddresses({ contactEmail: "info@iatreio.gr" });
  const cleared = await publishOnce(run);
  assert.ok(cleared.plan.warnings.includes("Ο παραλήπτης της φόρμας γίνεται info@iatreio.gr."));
  assert.equal(remoteDestination(bare), "info@iatreio.gr");
  assert.equal(readSiteDeploy(SLUG)?.github?.formDestination, "info@iatreio.gr");

  // «Email επικοινωνίας» changed: the new one is written.
  setFormAddresses({ contactEmail: "new@iatreio.gr" });
  await publishOnce(run);
  assert.equal(remoteDestination(bare), "new@iatreio.gr");
  assert.equal(readSiteDeploy(SLUG)?.github?.formDestination, "new@iatreio.gr");
});

test("the form destination set by hand (a record that names another address) is never replaced by the contact e-mail", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setFormAddresses({ contactEmail: "info@iatreio.gr" });
  const { bare, run } = localSiteRepository(workspace);
  // The repository's own file names an address nobody here wrote; the record has a different one.
  const seed = join(workspace.base, "hand");
  realGit(workspace.base, "clone", "-q", bare, seed);
  writeFileSync(join(seed, "wrangler.jsonc"), WRANGLER_AS_ENGINE_MADE.replace("info@example-client-domain.gr", "by-hand@iatreio.gr"));
  realGit(seed, "commit", "-q", "-am", "set by hand");
  realGit(seed, "push", "-q", "origin", "main");
  updateSiteDeploy(SLUG, { github: { lastPublishedSha: realGit(seed, "rev-parse", "HEAD"), formDestination: "old-record@iatreio.gr" } });

  await publishOnce(run);
  assert.equal(remoteDestination(bare), "by-hand@iatreio.gr");
  assert.equal(readSiteDeploy(SLUG)?.github?.formDestination, "old-record@iatreio.gr", "nothing written, so the record stays");
});

test("a push whose record was lost: the next publish records the form destination it wrote",async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const { bare, run } = localSiteRepository(workspace);
  // Typed after GitHub got its copy, so the push moves the document too (the lost record is found by that blob).
  setFormAddresses({ recipient: "forms@iatreio.gr", contactEmail: "info@iatreio.gr" });
  // Another editor process holds the site's save lock while the push runs: site.json cannot be written.
  const lockFolder = join(workspace.sites, ".save-locks");
  const lossy: PublishCommandRunner = async (command) => {
    if (command.args.includes("push")) {
      mkdirSync(lockFolder, { recursive: true });
      writeFileSync(join(lockFolder, `${SLUG}.lock`), "");
    }
    return run(command);
  };
  const lost = await refusal(() => publishOnce(lossy));
  assert.equal(lost.message, PUSHED_NOT_RECORDED_SENTENCE);
  assert.equal(remoteDestination(bare), "forms@iatreio.gr", "the push carried the recipient");
  assert.equal(readSiteDeploy(SLUG)?.github?.formDestination, undefined, "not recorded");
  rmSync(lockFolder, { recursive: true, force: true });

  await publishOnce(run);
  assert.equal(readSiteDeploy(SLUG)?.github?.formDestination, "forms@iatreio.gr", "recorded by the next publish");

  // Cleared: the recovered record lets «Email επικοινωνίας» take over, as after a recorded push.
  setFormAddresses({ contactEmail: "info@iatreio.gr" });
  await publishOnce(run);
  assert.equal(remoteDestination(bare), "info@iatreio.gr");
});

// ---------------------------------------------------------------------------------------------------------
// AUD-07-b-003, -b-004, -b-005, -c-004: refusals before anything is pushed

/** The bytes of the site's `site.json`, which a refused publish must leave as they were. */
function siteJsonBytes(workspace: { sites: string }): Buffer {
  return readFileSync(join(workspace.sites, SLUG, "site.json"));
}

/** A confirmed publish that is refused: the error, with no push recorded and `site.json` as it was. */
async function refusedConfirmedPublish(workspace: { sites: string }, fake: ReturnType<typeof publishDeps>, plan: OperationPlan): Promise<SiteError> {
  const before = siteJsonBytes(workspace);
  const err = await refusal(() => publishSite(SLUG, { confirm: true, planHash: plan.planHash }, fake.deps));
  assert.ok(!subcommands(fake.commands).includes("push"), "nothing is pushed");
  assert.deepEqual(siteJsonBytes(workspace), before, "site.json is as it was");
  return err;
}

test("AUD-07-b-003: GitHub unreachable at the fetch refuses the publish with no push", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps().deps));
  const err = await refusedConfirmedPublish(workspace, publishDeps({ fetchExit: 128 }), plan);
  assert.equal(err.code, "provider_error");
});

test("AUD-07-b-003: a clone that fails (no working copy yet) refuses the publish with no push", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const before = siteJsonBytes(workspace);
  rmSync(join(workspace.repos, SLUG), { recursive: true, force: true });
  const fake = publishDeps({ cloneExit: 128 });
  const err = await refusal(() => publishSite(SLUG, {}, fake.deps));
  assert.equal(err.code, "provider_error");
  assert.ok(subcommands(fake.commands).includes("clone"));
  assert.ok(!subcommands(fake.commands).includes("push"), "nothing is pushed");
  assert.deepEqual(siteJsonBytes(workspace), before, "site.json is as it was");
});

test("AUD-07-b-003: a working-copy folder that is not a git repository refuses the publish before any clone or push", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const before = siteJsonBytes(workspace);
  rmSync(join(workspace.repos, SLUG, ".git"), { recursive: true, force: true });
  writeFileSync(join(workspace.repos, SLUG, "stray.txt"), "not a repository");
  const fake = publishDeps();
  const err = await refusal(() => publishSite(SLUG, {}, fake.deps));
  assert.equal(err.code, "io_error");
  assert.match(err.message, /δεν είναι αποθετήριο git/);
  assert.ok(!subcommands(fake.commands).some((name) => name === "push" || name === "clone"));
  assert.deepEqual(siteJsonBytes(workspace), before, "site.json is as it was");
});

test("AUD-07-b-003: a git commit that fails refuses the publish with no push", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps().deps));
  const fake = publishDeps({ commitExit: 1 });
  const err = await refusedConfirmedPublish(workspace, fake, plan);
  assert.equal(err.code, "io_error");
  assert.ok(subcommands(fake.commands).includes("commit"));
});

test("AUD-07-b-003: «Λήψη αλλαγών» with no document on GitHub is not_found and keeps the local document", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const document = join(workspace.sites, SLUG, "content", "content.json");
  const before = readFileSync(document);
  const siteBefore = siteJsonBytes(workspace);
  const fake = publishDeps({ remoteBlob: null });
  const err = await refusal(() => publishSite(SLUG, { importRemote: true }, fake.deps));
  assert.equal(err.code, "not_found");
  assert.match(err.message, /δεν έχει αρχείο περιεχομένου \(content\/content\.json\)/);
  assert.deepEqual(readFileSync(document), before, "the local document is unchanged");
  assert.deepEqual(siteJsonBytes(workspace), siteBefore);
});

test("AUD-07-b-004: an attached site whose repository owner is not the settings' account is refused with no command", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { mode: "attached", github: { repo: "someone-else/dr-dokimi" } });
  const before = siteJsonBytes(workspace);
  const fake = publishDeps();
  const err = await refusal(() => publishSite(SLUG, {}, fake.deps));
  assert.equal(err.code, "invalid_request");
  assert.equal(err.details.reason, "repo_owner");
  assert.equal(fake.commands.length, 0);
  assert.equal(fake.calls.length, 0);
  assert.deepEqual(siteJsonBytes(workspace), before, "site.json is as it was");
});

test("AUD-07-b-005: a linked site is refused by «Δημοσίευση», «Λήψη αλλαγών» and «Νέα κατασκευή», with no command", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const linkedRepo = join(workspace.base, "linked-repo");
  mkdirSync(join(linkedRepo, "content"), { recursive: true });
  writeFileSync(join(linkedRepo, "content", "content.json"), readFileSync(join(workspace.sites, SLUG, "content", "content.json")));
  createSite({ slug: "linked", displayName: "Linked", source: { kind: "link", path: linkedRepo } });
  const fake = publishDeps();
  const published = await refusal(() => publishSite("linked", {}, fake.deps));
  const imported = await refusal(() => publishSite("linked", { importRemote: true }, fake.deps));
  const rebuilt = await refusal(() => rebuildSite("linked", fake.deps));
  assert.deepEqual([published.code, imported.code, rebuilt.code], ["read_only", "read_only", "read_only"]);
  assert.equal(fake.commands.length, 0);
  assert.equal(fake.calls.length, 0);
});

test("AUD-07-c-004: a direct-deploy site with no settings is not_configured, with no command and no upload", async (t) => {
  const workspace = operationsWorkspace(t, false);
  provisionedSite(workspace, DIRECT_SITE);
  const direct = recordingDeployDirect();
  const fake = publishDeps();
  const err = await refusal(() => publishSite(SLUG, {}, { ...fake.deps, deployDirect: direct.deployDirect }));
  assert.equal(err.code, "not_configured");
  assert.equal(fake.commands.length, 0);
  assert.equal(direct.calls.length, 0);
});

/** A Cloudflare answer of 500 for the route, as the provider's own refusal after the plan was confirmed. */
function refusedWith500(method: string, path: RegExp): FakeRoute {
  return [method, path, () => new Response(JSON.stringify({ success: false, errors: [{ code: 1000, message: "boom" }] }), { status: 500, headers: { "content-type": "application/json" } })];
}

test("AUD-07-b-006: a direct-deploy site with no deployDirect is not_provisioned (no_direct_deploy), and the push stays recorded", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, DIRECT_SITE);
  const plan = planOf(await publishSite(SLUG, {}, publishDeps().deps));
  const fake = publishDeps();
  const err = await refusal(() => publishSite(SLUG, { confirm: true, planHash: plan.planHash }, fake.deps));
  assert.equal(err.code, "not_provisioned");
  assert.equal(err.details.reason, "no_direct_deploy");
  assert.ok(subcommands(fake.commands).includes("push"), "the push was made");
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_NEW, "and is recorded");
  assert.ok(!fake.calls.some((call) => call.path.includes("/builds/")), "no Workers Builds call");
});

test("AUD-07-b-006: «Νέα κατασκευή» whose build call Cloudflare refuses (500) is provider_error and the last publish time stays", async (t) => {
  const workspace = operationsWorkspace(t);
  const lastPublishedAt = "2026-10-03T10:00:00.000Z";
  provisionedSite(workspace, { github: { lastPublishedAt } });
  const refused = refusedWith500("POST", /\/builds\/triggers\/[^/]+\/builds$/);

  // The row's retry.
  const retry = publishDeps({}, [refused, ...rebuildRoutes()]);
  assert.equal((await refusal(() => rebuildSite(SLUG, retry.deps))).code, "provider_error");
  assert.equal(retry.calls.filter((call) => call.method === "POST").length, 1, "the build was asked for once");
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedAt, lastPublishedAt);

  // The publish window's «Νέα κατασκευή», confirmed.
  const plan = planOf(await publishSite(SLUG, { rebuild: true }, publishDeps({ changed: [] }, rebuildRoutes()).deps));
  const window = publishDeps({ changed: [] }, [refused, ...rebuildRoutes()]);
  const err = await refusal(() => publishSite(SLUG, { rebuild: true, confirm: true, planHash: plan.planHash }, window.deps));
  assert.equal(err.code, "provider_error");
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedAt, lastPublishedAt);
  assert.ok(!subcommands(window.commands).includes("push"));
});

test("AUD-07-b-007: a rewritten main (the last publish unknown to git) with the document moved is still remote_changed", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = publishDeps({ remoteBlob: BLOB_NEW, rewrittenMain: true });
  const err = await refusal(() => publishSite(SLUG, {}, fake.deps));
  assert.equal(err.code, "remote_changed");
  assert.equal(err.message, REMOTE_CHANGED_SENTENCE);
  assert.deepEqual(err.details.changedOnline, [], "only the document's blob guards: no file list is known");
  assert.ok(fake.commands.some((command) => gitSubcommand(command.args).rest.includes(SHA_PUBLISHED)), "the last publish was looked for");
  assert.ok(!subcommands(fake.commands).includes("reset"), "the local files are never copied over it");

  // The document as published: nothing guards but the blob, which is the same, so the plan goes ahead.
  assert.equal((await publishSite(SLUG, {}, publishDeps({ rewrittenMain: true }).deps)).kind, "plan");
});

test("AUD-07-b-007: mirrorSiteFiles with the local document missing is io_error and copies nothing", (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const site = join(workspace.sites, SLUG);
  const repo = join(workspace.repos, SLUG);
  rmSync(join(site, "content", "content.json"));
  assert.throws(() => mirrorSiteFiles(site, repo), (err: unknown) => err instanceof SiteError && err.code === "io_error");
  assert.equal(existsSync(join(repo, "content", "content.json")), false);
});

test("AUD-07-b-007: «Λήψη αλλαγών» whose save fails after the media were copied keeps the local document, the replaced images and the publish record", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const repoImages = join(workspace.repos, SLUG, "public", "images");
  const siteImages = join(workspace.sites, SLUG, "public", "images");
  mkdirSync(repoImages, { recursive: true });
  mkdirSync(siteImages, { recursive: true });
  writeFileSync(join(repoImages, "hero.jpg"), "replaced on GitHub");
  writeFileSync(join(siteImages, "hero.jpg"), "old local");
  const git = { remoteSha: SHA_NEW, remoteBlob: BLOB_NEW, remoteChanged: ["public/images/hero.jpg"], remoteContent: JSON.stringify(readSite(SLUG).content) };
  const plan = planOf(await publishSite(SLUG, { importRemote: true }, publishDeps(git).deps));

  // The save writes `site.json` last, after keeping the old one as `site.json.bak`: a folder of that name makes it fail.
  const document = join(workspace.sites, SLUG, "content", "content.json");
  const before = readFileSync(document);
  const siteBefore = siteJsonBytes(workspace);
  const backup = join(workspace.sites, SLUG, "site.json.bak");
  rmSync(backup, { force: true });
  mkdirSync(backup);
  await assert.rejects(publishSite(SLUG, { importRemote: true, confirm: true, planHash: plan.planHash }, publishDeps(git).deps));

  assert.deepEqual(readFileSync(document), before, "the local document is unchanged");
  assert.deepEqual(siteJsonBytes(workspace), siteBefore, "site.json is as it was");
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_PUBLISHED, "nothing is recorded as imported");
  const kept = join(workspace.sites, SLUG, ".history", "media", "2026-10-03T12-00-00-000Z", "public", "images");
  assert.equal(readFileSync(join(kept, "hero.jpg"), "utf8"), "old local", "the replaced image is in the history");
});
