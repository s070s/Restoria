import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { listSites, readSiteDeploy, renameSite, updateSiteDeploy } from "../lib/sites";
import { SiteError } from "../lib/site-error";
import { BACKUP_BRANCH, backupSite } from "./backup";
import { parseGithubRestoreRequest, RESTORE_PLAN_SLUG, RESTORE_SENTENCES, restoreFromGithub } from "./backup-restore";
import { readAudit, WORKSPACE_LOG } from "./audit";
import { backupKit, blankSite, GH_TOKEN, gitSync, ORG, type BackupKit } from "./backup-test-kit";
import type { OperationPlan, OperationResponse, StepReport } from "./types";

/**
 * «Επαναφορά από GitHub…» (plan 35 WP9): sites backed up from one temp "computer" come back on another. GitHub is the
 * fake of `backup-test-kit.ts` (its repositories are temp bare repositories); no real network call is made.
 */

function stepsOf(response: OperationResponse): readonly StepReport[] {
  assert.equal(response.kind, "done");
  return (response as { steps: readonly StepReport[] }).steps;
}

function planOf(response: OperationResponse): OperationPlan {
  assert.equal(response.kind, "plan");
  return (response as { plan: OperationPlan }).plan;
}

/** Two sites backed up, then a new computer whose sites folder is empty. */
async function backedUpThenNewComputer(kit: BackupKit): Promise<{ contentA: string; tipA: string }> {
  blankSite("dr-a");
  blankSite("dr-b");
  renameSite("dr-a", "Δρ. Άλφα");
  const contentA = readFileSync(join(kit.sitesDir, "dr-a", "content", "content.json"), "utf8");
  const tipA = (await backupSite("dr-a", kit.deps)).sha ?? "";
  await backupSite("dr-b", kit.deps);
  kit.newComputer();
  return { contentA, tipA };
}

test("dry run: GET calls only, one step per backed-up site, and nothing written", async (t) => {
  const kit = backupKit(t);
  await backedUpThenNewComputer(kit);
  blankSite("dr-b"); // a site of that name is already on the new computer
  kit.api.length = 0;
  const plan = planOf(await restoreFromGithub({}, kit.deps));
  assert.equal(plan.slug, RESTORE_PLAN_SLUG);
  assert.deepEqual(
    plan.steps.map((step) => [step.id, step.state, step.detail]),
    [["dr-a", "will_create", `Θα ληφθεί από το αντίγραφο ασφαλείας στο ${ORG}/dr-a.`]],
    "a site that is here already is no step (UXF3-P)",
  );
  assert.deepEqual(plan.warnings, [RESTORE_SENTENCES.existsOne]);
  assert.ok(plan.steps.every((step) => step.destructive !== true), "nothing is overwritten, so no type-to-confirm");
  assert.ok(kit.api.every((call) => call.method === "GET"), "a dry run only reads");
  assert.deepEqual(listSites().map((site) => site.slug), ["dr-b"]);
  assert.ok(!kit.ran.some((command) => command.args.includes("fetch")), "nothing fetched");
});

test("sites already here are one line above the steps, naming their count and pointing to «Ιστορικό εκδόσεων…» (UXF2-B5-D B5-25, UXF3-P C3-03)", async (t) => {
  const kit = backupKit(t);
  for (const slug of ["dr-a", "dr-b", "dr-c", "dr-d"]) {
    blankSite(slug);
    await backupSite(slug, kit.deps);
  }
  kit.newComputer();
  for (const slug of ["dr-a", "dr-b", "dr-c"]) blankSite(slug);
  const plan = planOf(await restoreFromGithub({}, kit.deps));
  assert.deepEqual(plan.steps.map((step) => [step.id, step.state]), [["dr-d", "will_create"]], "one step for the one missing site");
  assert.equal(plan.warnings.length, 1);
  assert.match(plan.warnings[0], /^3 ιστότοποι υπάρχουν ήδη σε αυτόν τον υπολογιστή και μένουν όπως είναι\./);
  assert.match(plan.warnings[0], /«Ιστορικό εκδόσεων…»/);
});

test("a site not here keeps its folder name in the plan; one already here is left out of the steps", async (t) => {
  const kit = backupKit(t);
  await backedUpThenNewComputer(kit);
  blankSite("dr-a");
  const plan = planOf(await restoreFromGithub({}, kit.deps));
  assert.deepEqual(plan.steps.map((step) => step.id), ["dr-b"]);
  const fetched = plan.steps.find((step) => step.id === "dr-b");
  assert.equal(fetched?.title, "Ιστότοπος «dr-b»", "a site not here keeps its folder name: its list name is unknown before the fetch");
  assert.doesNotMatch(JSON.stringify(plan), /κλάδ/);
});

test("confirmed: every missing site comes back as it was; a site already here is left exactly as it is", async (t) => {
  const kit = backupKit(t);
  const { contentA, tipA } = await backedUpThenNewComputer(kit);
  blankSite("dr-b");
  const localB = readFileSync(join(kit.sitesDir, "dr-b", "site.json"), "utf8");
  const plan = planOf(await restoreFromGithub({}, kit.deps));

  const ranBefore = kit.ran.length;
  const done = await restoreFromGithub({ confirm: true, planHash: plan.planHash }, kit.deps);
  assert.deepEqual(
    stepsOf(done).map((step) => [step.id, step.state]),
    [["dr-a", "done"]],
    "a site that was here is no step",
  );
  // One git call to GitHub per restored site: the fetch alone (`ls-remote` only asks why a fetch failed).
  const network = kit.ran.slice(ranBefore).filter((command) => command.args.some((arg) => arg === "fetch" || arg === "ls-remote"));
  assert.equal(network.length, 1, JSON.stringify(network.map((command) => command.args)));
  assert.equal(readFileSync(join(kit.sitesDir, "dr-a", "content", "content.json"), "utf8"), contentA);
  assert.equal(listSites().find((site) => site.slug === "dr-a")?.displayName, "Δρ. Άλφα");
  assert.equal(readFileSync(join(kit.sitesDir, "dr-b", "site.json"), "utf8"), localB, "never overwritten");
  assert.ok(!readdirSync(kit.sitesDir).some((name) => name.startsWith(".restore-")), "no staging folder left");
  assert.ok(readAudit("dr-a").some((entry) => entry.operation === "backup" && entry.action === "confirmed by the operator"));
  assert.ok(!readAudit("dr-b").some((entry) => entry.action === "confirmed by the operator"), "a site left as it is was not restored");

  const deploy = readSiteDeploy("dr-a");
  assert.equal(deploy?.github?.repo, `${ORG}/dr-a`);
  assert.equal(deploy?.github?.lastBackupSha, tipA);
  assert.ok(!Number.isNaN(Date.parse(deploy?.github?.lastBackupAt ?? "")));

  // The restored site continues the same history: unchanged first, then a fast-forward on the restored backup.
  assert.equal((await backupSite("dr-a", kit.deps)).outcome, "unchanged");
  renameSite("dr-a", "Δρ. Άλφα 2");
  const next = await backupSite("dr-a", kit.deps);
  assert.equal(gitSync(["--git-dir", kit.remoteGitDir("dr-a"), "rev-parse", `${next.sha}^`]), tipA);
});

test("a confirmation of another plan is plan_changed; a backup that is not a site fails alone, the others go on", async (t) => {
  const kit = backupKit(t);
  await backedUpThenNewComputer(kit);
  const err = await restoreFromGithub({ confirm: true, planHash: "0".repeat(64) }, kit.deps).catch((caught: unknown) => caught);
  assert.ok(err instanceof SiteError);
  assert.equal(err.code, "plan_changed");
  assert.equal(listSites().length, 0);

  // dr-b's backup branch now holds something that is not a site.
  const remote = kit.remoteGitDir("dr-b");
  const emptyTree = gitSync(["--git-dir", remote, "hash-object", "-t", "tree", "--stdin", "-w"]);
  const commit = gitSync(["--git-dir", remote, "-c", "user.name=x", "-c", "user.email=x@invalid", "commit-tree", emptyTree, "-m", "not a site"]);
  gitSync(["--git-dir", remote, "update-ref", `refs/heads/${BACKUP_BRANCH}`, commit]);

  const plan = planOf(await restoreFromGithub({}, kit.deps));
  const done = await restoreFromGithub({ confirm: true, planHash: plan.planHash }, kit.deps);
  const steps = stepsOf(done);
  assert.deepEqual(steps.map((step) => [step.id, step.state]), [
    ["dr-a", "done"],
    ["dr-b", "failed"],
  ]);
  assert.equal(steps[1].detail, RESTORE_SENTENCES.invalidBackup);
  assert.equal(existsSync(join(kit.sitesDir, "dr-b")), false, "no broken site appears");
  assert.ok(!readdirSync(kit.sitesDir).some((name) => name.startsWith(".restore-")));
});

test("the plan costs one listing, never a call per repository; a repository without a backup is skipped", async (t) => {
  const kit = backupKit(t);
  await backedUpThenNewComputer(kit);
  // A repository named like a site that never received a backup (made by hand, or a failed first backup).
  kit.repos.set("dr-c", { id: 4999, private: true });
  gitSync(["init", "--quiet", "--bare", "--initial-branch=main", kit.remoteGitDir("dr-c")]);
  kit.api.length = 0;
  const plan = planOf(await restoreFromGithub({}, kit.deps));
  // Plus the listing of the operator's own repositories (none here), where an attached site may live.
  assert.deepEqual(kit.api.map((call) => call.path.split("?")[0]), ["/user", `/orgs/${ORG}/repos`, "/user/repos"]);
  // Those calls belong to no one site: the workspace log has them, like every other external call, token-free.
  const logged = readAudit(WORKSPACE_LOG).map((line) => line.action);
  assert.ok(logged.includes("github GET /user"), logged.join("\n"));
  assert.ok(logged.some((action) => action.startsWith(`github GET /orgs/${ORG}/repos`)), logged.join("\n"));
  assert.ok(!JSON.stringify(readAudit(WORKSPACE_LOG)).includes(GH_TOKEN));
  const done = await restoreFromGithub({ confirm: true, planHash: plan.planHash }, kit.deps);
  assert.deepEqual(stepsOf(done).map((step) => [step.id, step.state]), [
    ["dr-a", "done"],
    ["dr-b", "done"],
    ["dr-c", "skipped"],
  ]);
  assert.equal(stepsOf(done)[2].detail, RESTORE_SENTENCES.noBackup);
  assert.equal(existsSync(join(kit.sitesDir, "dr-c")), false);
});

test("a site backed up to the operator's own repository comes back, under the folder name its site.json names", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-k");
  // An attached site's repository: the operator's own account, named unlike the folder.
  const repo = kit.personalRepo("deigmatias-site");
  updateSiteDeploy("dr-k", { github: { repo } });
  const tip = (await backupSite("dr-k", kit.deps)).sha;
  // A repository of the same account without a backup is not offered.
  kit.personalRepo("notes");
  kit.newComputer();

  const plan = planOf(await restoreFromGithub({}, kit.deps));
  assert.deepEqual(plan.steps.map((step) => [step.id, step.state, step.detail]), [
    ["dr-k", "will_create", `Θα ληφθεί από το αντίγραφο ασφαλείας στο ${repo}.`],
  ]);
  await restoreFromGithub({ confirm: true, planHash: plan.planHash }, kit.deps);
  assert.ok(existsSync(join(kit.sitesDir, "dr-k", "site.json")), "the folder is the site's own name, not the repository's");
  assert.equal(readSiteDeploy("dr-k")?.github?.repo, repo);
  assert.equal(readSiteDeploy("dr-k")?.github?.lastBackupSha, tip);
});

test("no backup on GitHub: an empty plan with its Greek warning", async (t) => {
  const kit = backupKit(t);
  const plan = planOf(await restoreFromGithub({}, kit.deps));
  assert.deepEqual(plan.steps, []);
  assert.deepEqual(plan.warnings, [RESTORE_SENTENCES.none]);
});

test("without the publishing settings the restore is not_configured", async (t) => {
  const bare = backupKit(t, { configured: false });
  const err = await restoreFromGithub({}, bare.deps).catch((caught: unknown) => caught);
  assert.ok(err instanceof SiteError);
  assert.equal(err.code, "not_configured");
});

test("parseGithubRestoreRequest keeps only the confirmation fields, checked as every operation's", () => {
  // Changed on purpose (final review round 2): the one operation parser refuses a malformed field, naming it,
  // where this one used to drop it silently.
  const refusedField = (body: unknown) => {
    try {
      parseGithubRestoreRequest(body);
    } catch (err) {
      return err instanceof SiteError && err.code === "invalid_request" ? err.details.field : "other";
    }
    return null;
  };
  assert.equal(refusedField(null), "body");
  assert.equal(refusedField({ confirm: "yes" }), "confirm");
  assert.equal(refusedField({ planHash: 3 }), "planHash");
  assert.deepEqual(parseGithubRestoreRequest({ confirm: true, planHash: "h", typedConfirmation: "github", extra: 1 }), {
    confirm: true,
    planHash: "h",
    stepByStep: undefined,
    typedConfirmation: "github",
  });
});
