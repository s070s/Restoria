import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import type { Content } from "@/lib/schema";
import { NO_CLOUDFLARE_ACCESS_SENTENCE, ATTACHED_NAME_MISMATCH_SENTENCE } from "../lib/deploy-settings";
import { publishInfoOf } from "../lib/publish-overview";
import { SiteError } from "../lib/site-error";
import { exampleSeed } from "../lib/site-seeds";
import { turnstileNeededHosts } from "../lib/turnstile-hosts";
import { createSite, engineRoot, listTrash, readSite, readSiteDeploy, saveSiteContent, writeSiteMedia } from "../lib/sites";
import { serializeSeededContent } from "../provisioning/content-seed";
import { backupSite, BACKUP_REF, BACKUP_SENTENCES, describeBackupFailure } from "./backup";
import { PUBLIC_REPO_SENTENCE } from "./site-repo";
import { envelope, fakeFetch, GH_TOKEN, GITHUB_LOGIN, operationsWorkspace, upgradeSite, type FakeRoute } from "./operations-fixture";
import { requireProvisioned } from "./operation-base";
import { provisionSite } from "./provision";
import { runCommand, type PublishCommand, type PublishCommandRunner } from "./run-command";
import { writeSecrets } from "./secrets";
import {
  attachedOwnerProblem,
  attachedSiteUrl,
  attachLinkedSite,
  gitBlobId,
  githubRepoOf,
  matchingContentBytes,
  workerNameOf,
  type AttachDeps,
} from "./site-attach";
import { ATTACHED_PUSH_SENTENCE, publishSite, type PublishDeps } from "./site-publish";
import { setSiteOffline } from "./site-offline";
import { rollbackSite } from "./site-rollback";

/**
 * «Επεξεργασία εδώ…» (plan 36) end to end on temp folders: "GitHub" is a temp bare
 * repository (`https://github.com/s070s/dr-test.git` is rewritten to it for every git command but the ones run in
 * the linked folder), the linked folder is a real clone of it, `gh auth token` and `fetch` are fakes. No network.
 */

const SLUG = "dr-test";
const REPO = `${GITHUB_LOGIN}/dr-test`;
const GITHUB_URL = `https://github.com/${REPO}.git`;
const LIVE_URL = "https://dr-test.gsotiro.workers.dev";
const WRANGLER = `// This repo IS Git-connected to the Worker (${LIVE_URL}).\n{\n  "name": "dr-test",\n  "compatibility_date": "2026-07-31",\n  "send_email": [\n    { "name": "FORM_EMAIL", "destination_address": "info@example.gr" }\n  ]\n}\n`;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const IDENTITY = ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false"];
const PASS: PublishDeps["checks"] = async () => ({ blocking: [], warnings: [] });

function git(args: readonly string[]): string {
  return execFileSync("git", [...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function listEnvelope(items: readonly unknown[]): Response {
  const info = { page: 1, per_page: 50, count: items.length, total_count: items.length, total_pages: 1 };
  return new Response(JSON.stringify(envelope(items, info)), { status: 200, headers: { "content-type": "application/json" } });
}

/** The doctor example as the site's document, its address left to `wrangler.jsonc`. */
function document(brandLine = "Ουρολόγος", domain: string | null = null): string {
  const content = exampleSeed("doctor", engineRoot()).content as Content & { identity: Record<string, unknown> };
  const identity = { ...content.identity, domain, brandLine: { el: brandLine, en: "Urologist" } };
  return serializeSeededContent({ ...content, identity } as Content);
}

interface Kit {
  readonly bare: string;
  readonly seed: string;
  readonly linked: string;
  readonly commands: PublishCommand[];
  readonly deps: AttachDeps & PublishDeps;
}

/** What GitHub answers for `GET /repos/s070s/dr-test` (a GitHub answer, not a Cloudflare envelope). */
const github = { private: true };

function repoRoute(): FakeRoute {
  return ["GET", new RegExp(`^/repos/${REPO}$`), () => new Response(JSON.stringify({ full_name: REPO, private: github.private }), { status: 200 })];
}

/** A temp workspace, "GitHub" with one site on `main`, its clone as the linked folder, and the linked site. */
function attachKit(
  t: TestContext,
  cloudflareRoutes: readonly FakeRoute[] = [["GET", /^\/accounts$/, () => listEnvelope([])]],
  domain: string | null = null,
): Kit {
  github.private = true;
  const workspace = operationsWorkspace(t);
  const bare = join(workspace.base, "github", "dr-test.git");
  const seed = join(workspace.base, "seed");
  const linked = join(workspace.base, "folders", "dr-test");
  git(["init", "--quiet", "--bare", "--initial-branch=main", bare]);
  git(["init", "--quiet", "--initial-branch=main", seed]);
  mkdirSync(join(seed, "content", "media"), { recursive: true });
  mkdirSync(join(seed, "public", "images"), { recursive: true });
  writeFileSync(join(seed, "content", "content.json"), document("Ουρολόγος", domain));
  writeFileSync(join(seed, "content", "media", "_index.json"), "{}\n");
  writeFileSync(join(seed, "content", "media", "logo.png"), PNG);
  writeFileSync(join(seed, "public", "images", "hero.jpg"), PNG);
  writeFileSync(join(seed, "wrangler.jsonc"), WRANGLER);
  writeFileSync(join(seed, "package.json"), "{}\n");
  git(["-C", seed, "add", "-A"]);
  git(["-C", seed, ...IDENTITY, "commit", "--quiet", "-m", "seed"]);
  git(["-C", seed, "push", "--quiet", bare, "main"]);
  git(["clone", "--quiet", bare, linked]);
  git(["-C", linked, "remote", "set-url", "origin", GITHUB_URL]);
  createSite({ slug: SLUG, displayName: "Δρ Δοκιμή", source: { kind: "link", path: linked } });

  const commands: PublishCommand[] = [];
  // Every git command but the linked folder's own reads "GitHub" from the bare repository.
  const run: PublishCommandRunner = async (command) => {
    commands.push(command);
    if (command.command === "gh") return { stdout: `${GH_TOKEN}\n`, stderr: "", exitCode: 0, timedOut: false };
    const rewrite: Record<string, string> =
      command.cwd === linked ? {} : { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: `url.${bare}.insteadOf`, GIT_CONFIG_VALUE_0: GITHUB_URL };
    return runCommand({ ...command, env: { ...command.env, ...rewrite } });
  };
  const http = fakeFetch([repoRoute(), ...cloudflareRoutes]);
  return { bare, seed, linked, commands, deps: { fetch: http.fetch, run, checks: PASS, now: () => new Date("2026-10-04T12:00:00.000Z") } };
}

/** Every file below `dir` with its size, write time and content hash. */
function snapshot(dir: string): Map<string, string> {
  const files = new Map<string, string>();
  for (const name of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    const path = join(dir, name);
    const stat = statSync(path);
    if (!stat.isFile()) continue;
    files.set(name, `${stat.size}:${stat.mtimeMs}:${createHash("sha1").update(readFileSync(path)).digest("hex")}`);
  }
  return files;
}

async function refusal(work: Promise<unknown>): Promise<SiteError> {
  try {
    await work;
  } catch (err) {
    assert.ok(err instanceof SiteError, String(err));
    return err;
  }
  assert.fail("expected a refusal");
}

// ---------------------------------------------------------------------------------------------------------
// Pure rules

test("the repository is read from github.com remotes only, in every form git prints", () => {
  assert.equal(githubRepoOf("https://github.com/s070s/dr-deigmatias.git\n"), "s070s/dr-deigmatias");
  assert.equal(githubRepoOf("https://github.com/s070s/dr-deigmatias"), "s070s/dr-deigmatias");
  assert.equal(githubRepoOf("git@github.com:s070s/dr-deigmatias.git"), "s070s/dr-deigmatias");
  assert.equal(githubRepoOf("ssh://git@github.com/Org-1/site.name.git"), "Org-1/site.name");
  assert.equal(githubRepoOf("https://gitlab.com/s070s/dr-deigmatias.git"), null);
  assert.equal(githubRepoOf("C:\\repos\\dr-deigmatias"), null);
});

test("owner check: the settings' organisation or the gh login (any case), nobody else's", () => {
  const settings = { githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" };
  assert.equal(attachedOwnerProblem("s070s/dr-deigmatias", settings), null);
  assert.equal(attachedOwnerProblem("S070S/dr-deigmatias", settings), null);
  assert.equal(attachedOwnerProblem("restoriatest03oct/dr-a", settings), null);
  const refused = attachedOwnerProblem("someone/dr-deigmatias", settings);
  assert.match(refused ?? "", /ανήκει στον λογαριασμό GitHub «someone»/);
  assert.match(refused ?? "", /«RestoriaTest03Oct»/);
  assert.match(refused ?? "", /«s070s»/);
});

test("the address: the document's domain, else the workers.dev address wrangler.jsonc documents", () => {
  const withDomain = { identity: { domain: "www.Dr-A.gr" } } as unknown as Content;
  const withoutDomain = { identity: { domain: null } } as unknown as Content;
  assert.equal(attachedSiteUrl(withDomain, null), "https://www.dr-a.gr");
  assert.equal(attachedSiteUrl(withoutDomain, WRANGLER), LIVE_URL);
  assert.equal(attachedSiteUrl(withoutDomain, '{\n  "name": "dr-test"\n}\n'), null);
  assert.equal(workerNameOf(WRANGLER), "dr-test", "the Worker's own name, not the FORM_EMAIL binding's");
});

test("the linked document matches main's blob as it is, or with Windows line endings undone", () => {
  const lf = Buffer.from('{\n  "a": 1\n}\n');
  const crlf = Buffer.from('{\r\n  "a": 1\r\n}\r\n');
  const blob = gitBlobId(lf);
  assert.equal(blob, execFileSync("git", ["hash-object", "--stdin", "--no-filters"], { input: lf, encoding: "utf8" }).trim());
  assert.deepEqual(matchingContentBytes(lf, blob), lf);
  assert.deepEqual(matchingContentBytes(crlf, blob), lf);
  assert.equal(matchingContentBytes(Buffer.from('{"a":2}'), blob), null);
});

// ---------------------------------------------------------------------------------------------------------
// Attach

test("attach: an editable copy with an attached deploy block; the linked folder is never written", async (t) => {
  const kit = attachKit(t);
  const before = snapshot(kit.linked);
  const head = git(["--git-dir", kit.bare, "rev-parse", "main"]);
  const blob = git(["--git-dir", kit.bare, "rev-parse", "main:content/content.json"]);

  const result = await attachLinkedSite(SLUG, kit.deps);

  assert.equal(result.repo, REPO);
  assert.equal(result.url, LIVE_URL);
  assert.equal(result.cloudflareAccess, false);
  const site = readSite(SLUG);
  assert.equal(site.readOnly, false);
  assert.equal(site.meta.link, null);
  assert.equal(site.meta.revision, 0);
  assert.deepEqual(site.meta.source, { kind: "attached", ref: kit.linked });
  const local = join(site.mediaDir, "..", "..");
  assert.equal(git(["hash-object", "--no-filters", join(local, "content", "content.json")]), blob, "the document is main's, byte for byte");
  assert.deepEqual(readFileSync(join(local, "content", "media", "logo.png")), PNG);
  assert.deepEqual(readFileSync(join(local, "public", "images", "hero.jpg")), PNG);

  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.mode, "attached");
  assert.equal(deploy?.github?.repo, REPO);
  assert.equal(deploy?.github?.lastPublishedSha, head);
  assert.equal(deploy?.github?.lastPublishedContentBlob, blob);
  assert.equal(deploy?.github?.publishedRevision, 0);
  assert.equal(deploy?.url, LIVE_URL);
  assert.equal(deploy?.domain, null, "a workers.dev address is not a custom domain");
  assert.equal(deploy?.cloudflare, null);

  assert.deepEqual(snapshot(kit.linked), before, "every file of the linked folder (its .git too) is as it was");
  assert.deepEqual(listTrash().map((entry) => entry.slug), [SLUG], "the old link stub is in the trash, not deleted");
  const linkedCommands = kit.commands.filter((command) => command.cwd === kit.linked);
  assert.deepEqual(linkedCommands.map((command) => command.args.join(" ")), ["remote get-url origin"], "the only command run in the linked folder reads");
});

test("attach refuses a repository of another owner, and a linked folder behind GitHub; nothing changes", async (t) => {
  const kit = attachKit(t);
  await writeSecrets({ cloudflareApiToken: "cf-attach-test-token-0123456789abcdef", githubOrg: "OtherOrg", expectedGithubLogin: "someone" });
  const owner = await refusal(attachLinkedSite(SLUG, kit.deps));
  assert.equal(owner.code, "invalid_request");
  assert.equal(owner.details.reason, "repo_owner");
  assert.equal(readSite(SLUG).readOnly, true);

  await writeSecrets({ cloudflareApiToken: "cf-attach-test-token-0123456789abcdef", githubOrg: "RestoriaTest03Oct", expectedGithubLogin: GITHUB_LOGIN });
  writeFileSync(join(kit.linked, "content", "content.json"), document("Αλλαγμένο τοπικά"));
  const stale = await refusal(attachLinkedSite(SLUG, kit.deps));
  assert.equal(stale.details.reason, "linked_folder_not_current");
  assert.equal(readSite(SLUG).readOnly, true);
  assert.deepEqual(listTrash(), []);
});

test("attach finds the site's Worker and main trigger when the key reaches its account (GET only)", async (t) => {
  const account = "c37183c7ff194115979e93e5b6228d1b";
  const kit = attachKit(t, [
    ["GET", /^\/accounts$/, () => listEnvelope([{ id: account, name: "gsotiro" }])],
    ["GET", /\/workers\/scripts$/, () => [{ id: "dr-test", tag: "0123456789abcdef0123456789abcdef" }]],
    ["GET", /^\/accounts\/[^/]+\/workers\/subdomain$/, () => ({ subdomain: "gsotiro" })],
    ["GET", /\/builds\/workers\/[^/]+\/triggers$/, () => [{ trigger_uuid: "5f1c2d3e-0000-4000-8000-00000000abcd", trigger_name: "dr-test", branch_includes: ["main"], branch_excludes: [] }]],
  ]);
  const result = await attachLinkedSite(SLUG, kit.deps);
  assert.equal(result.cloudflareAccess, true);
  const deploy = readSiteDeploy(SLUG);
  assert.deepEqual(deploy?.cloudflare, {
    accountId: account,
    workerName: "dr-test",
    subdomain: "gsotiro",
    buildTriggerId: "5f1c2d3e-0000-4000-8000-00000000abcd",
  });
  const info = publishInfoOf(deploy ?? null);
  assert.equal(info.attached, true);
  assert.equal(info.cloudflareProblem, null);
  assert.equal(info.upgradeProblem, null);
});

test("RS-SCALE-06: attach notes the Worker's name from the repository's wrangler.jsonc, kept after the working copy is released", async (t) => {
  const kit = attachKit(t);
  await attachLinkedSite(SLUG, kit.deps);
  assert.equal(readSiteDeploy(SLUG)?.github?.wranglerWorkerName, "dr-test");
});

test("attach takes the account whose workers.dev subdomain is the site's, not the first with a Worker of that name", async (t) => {
  const other = "0000000000000000000000000000000a";
  const own = "c37183c7ff194115979e93e5b6228d1b";
  const kit = attachKit(t, [
    ["GET", /^\/accounts$/, () => listEnvelope([{ id: other }, { id: own }])],
    ["GET", /\/workers\/scripts$/, () => [{ id: "dr-test", tag: "0123456789abcdef0123456789abcdef" }]],
    ["GET", /^\/accounts\/[^/]+\/workers\/subdomain$/, (call) => ({ subdomain: call.path.includes(own) ? "gsotiro" : "another-client" })],
    ["GET", /\/builds\/workers\/[^/]+\/triggers$/, () => [{ trigger_uuid: "5f1c2d3e-0000-4000-8000-00000000abcd", branch_includes: ["main"], branch_excludes: [] }]],
  ]);
  await attachLinkedSite(SLUG, kit.deps);
  assert.equal(readSiteDeploy(SLUG)?.cloudflare?.accountId, own);
});

/** An attached site whose document has a domain; its Worker is found by the domain attached to it. */
function domainRoutes(account: string, domain: string, subdomainRoute: FakeRoute): FakeRoute[] {
  return [
    ["GET", /^\/accounts$/, () => listEnvelope([{ id: account }])],
    ["GET", /\/workers\/scripts$/, () => [{ id: "dr-test", tag: "0123456789abcdef0123456789abcdef" }]],
    ["GET", /\/workers\/domains$/, () => listEnvelope([{ id: "d1", hostname: domain, service: "dr-test" }])],
    subdomainRoute,
    ["GET", /\/builds\/workers\/[^/]+\/triggers$/, () => [{ trigger_uuid: "5f1c2d3e-0000-4000-8000-00000000abcd", branch_includes: ["main"], branch_excludes: [] }]],
  ];
}

test("attach of a site with a domain records the account's workers.dev subdomain, so Turnstile needs both hosts", async (t) => {
  const account = "c37183c7ff194115979e93e5b6228d1b";
  const domain = "example-clinic.gr";
  const kit = attachKit(t, domainRoutes(account, domain, ["GET", /^\/accounts\/[^/]+\/workers\/subdomain$/, () => ({ subdomain: "gsotiro" })]), domain);
  await attachLinkedSite(SLUG, kit.deps);
  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.cloudflare?.subdomain, "gsotiro");
  assert.deepEqual(turnstileNeededHosts(deploy ?? null), ["dr-test.gsotiro.workers.dev", domain]);
});

test("attach of a site with a domain still succeeds when the subdomain lookup fails: subdomain stays null", async (t) => {
  const account = "c37183c7ff194115979e93e5b6228d1b";
  const domain = "example-clinic.gr";
  const failing: FakeRoute = ["GET", /^\/accounts\/[^/]+\/workers\/subdomain$/, () => new Response("{}", { status: 500 })];
  const kit = attachKit(t, domainRoutes(account, domain, failing), domain);
  const result = await attachLinkedSite(SLUG, kit.deps);
  assert.equal(result.cloudflareAccess, true);
  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.cloudflare?.accountId, account);
  assert.equal(deploy?.cloudflare?.subdomain, null);
});

// ---------------------------------------------------------------------------------------------------------
// Publish, import and backup on the bare repository

test("publish: the commit lands on main with only the content and media changes, and is recorded", async (t) => {
  const kit = attachKit(t);
  await attachLinkedSite(SLUG, kit.deps);
  const before = git(["--git-dir", kit.bare, "rev-parse", "main"]);
  const { meta } = readSite(SLUG);
  saveSiteContent(SLUG, JSON.parse(document("Ουρολόγος – Ανδρολόγος")), { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  writeSiteMedia(SLUG, [{ path: "content/media/new.png", dataUrl: `data:image/png;base64,${PNG.toString("base64")}` }]);

  const planned = await publishSite(SLUG, {}, kit.deps);
  assert.equal(planned.kind, "plan");
  if (planned.kind !== "plan") return;
  assert.ok(planned.plan.warnings.includes(ATTACHED_PUSH_SENTENCE), "the plan says the push to main is the production deploy");
  assert.match(planned.plan.steps.find((step) => step.id === "U2")?.detail ?? "", new RegExp(`Στο αποθετήριο του ιστότοπου \\(${REPO}\\)`));
  assert.equal(git(["--git-dir", kit.bare, "rev-parse", "main"]), before, "planning pushes nothing");

  const done = await publishSite(SLUG, { confirm: true, planHash: planned.plan.planHash }, kit.deps);
  assert.equal(done.kind, "done");
  const after = git(["--git-dir", kit.bare, "rev-parse", "main"]);
  assert.notEqual(after, before);
  assert.equal(git(["--git-dir", kit.bare, "rev-parse", "main~1"]), before, "one commit on top of what was online");
  const changed = git(["--git-dir", kit.bare, "diff", "--name-only", "main~1", "main"]).split("\n").sort();
  // The sitemap's page-date ledger (SEO-15) is the first publish's third file.
  assert.deepEqual(changed, ["content/content.json", "content/media/new.png", "content/page-dates.json"]);
  assert.equal(git(["--git-dir", kit.bare, "log", "-1", "--format=%an", "main"]), GITHUB_LOGIN);
  const deploy = readSiteDeploy(SLUG);
  assert.equal(deploy?.github?.lastPublishedSha, after);
  assert.equal(deploy?.github?.lastPublishedContentBlob, git(["--git-dir", kit.bare, "rev-parse", "main:content/content.json"]));
  assert.equal(deploy?.github?.publishedRevision, readSite(SLUG).meta.revision);
  assert.ok(!kit.commands.some((command) => command.args.includes("--force") || command.args.some((arg) => arg.startsWith("+"))), "never a forced push");
});

test("publish: a push that carried the page-date ledger but was never recorded is not remote_changed (SEO-15)", async (t) => {
  const kit = attachKit(t);
  await attachLinkedSite(SLUG, kit.deps);
  const first = await publishSite(SLUG, {}, kit.deps);
  assert.equal(first.kind, "plan");
  if (first.kind !== "plan") return;
  await publishSite(SLUG, { confirm: true, planHash: first.plan.planHash }, kit.deps);

  // A push of this editor's own (or a manual one) whose answer was never recorded: main moved, only the ledger differs.
  git(["-C", kit.seed, "pull", "--quiet", kit.bare, "main"]);
  const ledger = join(kit.seed, "content", "page-dates.json");
  writeFileSync(ledger, `${readFileSync(ledger, "utf8").trimEnd()}\n\n`);
  git(["-C", kit.seed, ...IDENTITY, "commit", "--quiet", "-am", "content: ledger only"]);
  git(["-C", kit.seed, "push", "--quiet", kit.bare, "main"]);

  const next = await publishSite(SLUG, {}, kit.deps);
  assert.equal(next.kind, "plan", "the ledger lives on main only, so it is never a change made on GitHub");
});

test("publish: a change made on GitHub first is remote_changed, and «Λήψη αλλαγών» brings it here", async (t) => {
  const kit = attachKit(t);
  await attachLinkedSite(SLUG, kit.deps);
  // Someone (the site's own /admin) changes the document on main.
  git(["-C", kit.seed, "pull", "--quiet", kit.bare, "main"]);
  writeFileSync(join(kit.seed, "content", "content.json"), document("Αλλαγή από το /admin"));
  git(["-C", kit.seed, ...IDENTITY, "commit", "--quiet", "-am", "content: owner edit"]);
  git(["-C", kit.seed, "push", "--quiet", kit.bare, "main"]);
  const remoteHead = git(["--git-dir", kit.bare, "rev-parse", "main"]);

  const refused = await refusal(publishSite(SLUG, {}, kit.deps));
  assert.equal(refused.code, "remote_changed");
  assert.equal(git(["--git-dir", kit.bare, "rev-parse", "main"]), remoteHead, "nothing was pushed over it");

  const planned = await publishSite(SLUG, { importRemote: true }, kit.deps);
  assert.equal(planned.kind, "plan");
  if (planned.kind !== "plan") return;
  const done = await publishSite(SLUG, { importRemote: true, confirm: true, planHash: planned.plan.planHash }, kit.deps);
  assert.equal(done.kind === "done" && done.imported, true);
  assert.equal((readSite(SLUG).content.identity.brandLine as { el: string }).el, "Αλλαγή από το /admin");
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, remoteHead);

  const next = await publishSite(SLUG, {}, kit.deps);
  assert.equal(next.kind, "plan", "after the import the next publish goes ahead");
});

test("the GitHub backup of an attached site goes to restoria-draft of the same repository, never main", async (t) => {
  const kit = attachKit(t);
  await attachLinkedSite(SLUG, kit.deps);
  const main = git(["--git-dir", kit.bare, "rev-parse", "main"]);
  const result = await backupSite(SLUG, { run: kit.deps.run, fetch: kit.deps.fetch, remoteUrl: () => kit.bare, now: kit.deps.now });
  assert.equal(result.outcome, "pushed");
  assert.equal(result.repo, REPO);
  assert.equal(git(["--git-dir", kit.bare, "rev-parse", BACKUP_REF]), result.sha);
  assert.equal(git(["--git-dir", kit.bare, "rev-parse", "main"]), main, "main is untouched");
});

test("a public repository: attach is refused before anything is written, and a backup to it is never pushed", async (t) => {
  const kit = attachKit(t);
  github.private = false;
  const refused = await refusal(attachLinkedSite(SLUG, kit.deps));
  assert.equal(refused.message, PUBLIC_REPO_SENTENCE);
  assert.equal(readSite(SLUG).readOnly, true, "still the linked, read-only site");
  assert.ok(!kit.commands.some((command) => command.args.includes("clone")), "not even cloned");

  // Made public after it was attached: the next backup checks again and pushes nothing.
  github.private = true;
  await attachLinkedSite(SLUG, kit.deps);
  github.private = false;
  const backup = await refusal(backupSite(SLUG, { run: kit.deps.run, fetch: kit.deps.fetch, remoteUrl: () => kit.bare, now: kit.deps.now }));
  assert.equal(describeBackupFailure(backup), PUBLIC_REPO_SENTENCE);
  assert.throws(() => git(["--git-dir", kit.bare, "rev-parse", "--verify", "--quiet", BACKUP_REF]), "restoria-draft never reached GitHub");
});

test("a site whose own Cloudflare build also builds other branches gets no backup push, with what to switch off", async (t) => {
  const triggers: { trigger_uuid: string; branch_includes: string[]; branch_excludes: string[] }[] = [
    { trigger_uuid: "5f1c2d3e-0000-4000-8000-00000000abcd", branch_includes: ["main"], branch_excludes: [] },
  ];
  const kit = attachKit(t, [
    ["GET", /^\/accounts$/, () => listEnvelope([{ id: "c37183c7ff194115979e93e5b6228d1b" }])],
    ["GET", /\/workers\/scripts$/, () => [{ id: "dr-test", tag: "0123456789abcdef0123456789abcdef" }]],
    ["GET", /^\/accounts\/[^/]+\/workers\/subdomain$/, () => ({ subdomain: "gsotiro" })],
    ["GET", /\/builds\/workers\/[^/]+\/triggers$/, () => triggers],
  ]);
  await attachLinkedSite(SLUG, kit.deps);
  // Cloudflare's "non-production branch builds": a second trigger for every branch but main.
  triggers.push({ trigger_uuid: "5f1c2d3e-0000-4000-8000-00000000abce", branch_includes: ["*"], branch_excludes: ["main"] });
  const backupDeps = { run: kit.deps.run, fetch: kit.deps.fetch, remoteUrl: () => kit.bare, now: kit.deps.now };
  const refused = await refusal(backupSite(SLUG, backupDeps));
  assert.equal(describeBackupFailure(refused), BACKUP_SENTENCES.branchBuilds);
  assert.throws(() => git(["--git-dir", kit.bare, "rev-parse", "--verify", "--quiet", BACKUP_REF]), "nothing pushed");

  triggers.pop();
  assert.equal((await backupSite(SLUG, backupDeps)).outcome, "pushed", "with main-only builds the backup goes out");
});

// ---------------------------------------------------------------------------------------------------------
// Operations that need the site's Cloudflare account

test("without Cloudflare access: rollback, offline and upgrade are refused with the reason; provisioning too", async (t) => {
  const kit = attachKit(t);
  await attachLinkedSite(SLUG, kit.deps);
  assert.throws(() => requireProvisioned(SLUG), (err: unknown) => err instanceof SiteError && err.message === NO_CLOUDFLARE_ACCESS_SENTENCE);
  const rollback = await refusal(rollbackSite(SLUG, { versionId: "aaaaaaaa-0000-4000-8000-000000000001" }, kit.deps));
  assert.equal(rollback.message, NO_CLOUDFLARE_ACCESS_SENTENCE);
  const offline = await refusal(setSiteOffline(SLUG, { offline: true }, kit.deps));
  assert.equal(offline.message, NO_CLOUDFLARE_ACCESS_SENTENCE);
  const upgrade = await refusal(
    upgradeSite(SLUG, {}, { run: kit.deps.run, enginePath: engineRoot(), repoUrl: () => kit.bare, author: { name: "t", email: "t@t" }, readEngineCi: async () => "green", buildSite: async () => {}, checkLogin: async () => {} }),
  );
  assert.equal(upgrade.message, NO_CLOUDFLARE_ACCESS_SENTENCE);
  const info = publishInfoOf(readSiteDeploy(SLUG));
  assert.equal(info.provisioned, true);
  assert.equal(info.cloudflareProblem, NO_CLOUDFLARE_ACCESS_SENTENCE);
  // The first publish from here also sends the sitemap's page-date ledger (SEO-15): send it, so that nothing is left to
  // send and «Νέα κατασκευή» is what is asked for.
  const first = await publishSite(SLUG, {}, kit.deps);
  assert.equal(first.kind, "plan");
  if (first.kind === "plan") assert.equal((await publishSite(SLUG, { confirm: true, planHash: first.plan.planHash }, kit.deps)).kind, "done");
  const rebuild = await refusal(publishSite(SLUG, { rebuild: true }, kit.deps));
  assert.match(rebuild.message, /«Νέα κατασκευή» χρειάζεται πρόσβαση/);
  const provision = await refusal(provisionSite(SLUG, { accountId: "c37183c7ff194115979e93e5b6228d1b" }, kit.deps));
  assert.equal(provision.details.reason, "attached", "no second Worker or build is set up for it");
});

test("with Cloudflare access the upgrade still needs the Worker named as the repository", () => {
  const deploy = {
    mode: "attached" as const,
    github: { repo: "s070s/dr-deigmatias", lastPublishedSha: "1".repeat(40) },
    cloudflare: { accountId: "c37183c7ff194115979e93e5b6228d1b", workerName: "another-name", buildTriggerId: "t-1" },
    url: LIVE_URL,
    access: null,
    domain: null,
    offline: false,
    detachedDomains: [],
    test: false,
    changedAt: null,
  };
  const info = publishInfoOf(deploy);
  assert.equal(info.cloudflareProblem, null);
  assert.equal(info.upgradeProblem, ATTACHED_NAME_MISMATCH_SENTENCE);
});
