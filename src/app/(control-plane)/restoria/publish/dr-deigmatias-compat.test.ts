import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { collectMediaRefs } from "@/lib/media-refs";
import { createSite, readSite } from "../lib/sites";
import { fakeFetch, GH_TOKEN, GITHUB_LOGIN, operationsWorkspace, envelope } from "./operations-fixture";
import { runCommand, type PublishCommandRunner } from "./run-command";
import { attachLinkedSite } from "./site-attach";
import { sitePrePublishChecks } from "./site-checks";
import { publishSite, type PublishDeps } from "./site-publish";
import type { OperationPlan } from "./types";

/**
 * The Doctor's own site through the Owner's editor (plan 56): his document (the trimmed copy of
 * `src/lib/test-fixtures/dr-deigmatias/content.json`, see `src/lib/dr-deigmatias-compat.test.ts`) is attached with
 * «Επεξεργασία εδώ…», checked and planned for a publish. "GitHub" is a temp bare repository, `gh` and `fetch` are
 * fakes, the settings are test values in a temp file: no network, no real account.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "..", "..", "..", "..", "lib", "test-fixtures", "dr-deigmatias", "content.json");
const SLUG = "dr-deigmatias";
const REPO = `${GITHUB_LOGIN}/dr-deigmatias`;
const GITHUB_URL = `https://github.com/${REPO}.git`;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const IDENTITY = ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false"];
/** The one blocking finding his site has today: his newsletter column is on, his Brevo list not set yet (his data). */
const NEWSLETTER_NOT_SET = /φόρμα newsletter, αλλά δεν έχουν οριστεί «Λίστα παραληπτών ενημερωτικού»/;

function git(args: readonly string[]): string {
  return execFileSync("git", [...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

/** "GitHub" holding his document and a stand-in file for every media path it names; its clone as the linked folder. */
function linkedHisSite(t: TestContext): { linked: string; run: PublishCommandRunner; deps: PublishDeps } {
  const workspace = operationsWorkspace(t);
  const bare = join(workspace.base, "github", "dr-deigmatias.git");
  const seed = join(workspace.base, "seed");
  const linked = join(workspace.base, "folders", SLUG);
  const document = readFileSync(FIXTURE);
  git(["init", "--quiet", "--bare", "--initial-branch=main", bare]);
  git(["init", "--quiet", "--initial-branch=main", seed]);
  mkdirSync(join(seed, "content"), { recursive: true });
  writeFileSync(join(seed, "content", "content.json"), document);
  for (const path of collectMediaRefs(JSON.parse(document.toString("utf8")))) {
    mkdirSync(dirname(join(seed, path)), { recursive: true });
    writeFileSync(join(seed, path), PNG);
  }
  writeFileSync(join(seed, "content", "media", "_index.json"), "{}\n");
  writeFileSync(join(seed, "wrangler.jsonc"), '{\n  "name": "dr-deigmatias"\n}\n');
  git(["-C", seed, "add", "-A"]);
  git(["-C", seed, ...IDENTITY, "commit", "--quiet", "-m", "seed"]);
  git(["-C", seed, "push", "--quiet", bare, "main"]);
  git(["clone", "--quiet", bare, linked]);
  git(["-C", linked, "remote", "set-url", "origin", GITHUB_URL]);
  createSite({ slug: SLUG, displayName: "Δρ Δειγματιάς", source: { kind: "link", path: linked } });

  // Every git command but the linked folder's own reads "GitHub" from the bare repository.
  const run: PublishCommandRunner = async (command) => {
    if (command.command === "gh") return { stdout: `${GH_TOKEN}\n`, stderr: "", exitCode: 0, timedOut: false };
    const rewrite: Record<string, string> =
      command.cwd === linked ? {} : { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: `url.${bare}.insteadOf`, GIT_CONFIG_VALUE_0: GITHUB_URL };
    return runCommand({ ...command, env: { ...command.env, ...rewrite } });
  };
  const noAccounts = () => new Response(JSON.stringify(envelope([], { page: 1, per_page: 50, count: 0, total_count: 0, total_pages: 1 })), { status: 200 });
  const http = fakeFetch([
    ["GET", new RegExp(`^/repos/${REPO}$`), () => new Response(JSON.stringify({ full_name: REPO, private: true }), { status: 200 })],
    ["GET", /^\/accounts$/, noAccounts],
  ]);
  const checks: PublishDeps["checks"] = (slug, options) => sitePrePublishChecks(slug, options, run);
  return { linked, run, deps: { fetch: http.fetch, run, checks } };
}

test("his site attaches with «Επεξεργασία εδώ…», byte for byte, and opens for editing", async (t) => {
  const kit = linkedHisSite(t);
  const attached = await attachLinkedSite(SLUG, kit.deps);
  assert.equal(attached.repo, REPO);
  assert.equal(attached.url, "https://dr-deigmatias.gsotiro.workers.dev", "his document's domain");
  const site = readSite(SLUG);
  assert.equal(site.readOnly, false);
  // As git holds it (a Windows checkout may show it with CRLF line endings; attaching takes git's own bytes).
  const copied = readFileSync(join(site.mediaDir, "..", "content.json"), "utf8");
  assert.equal(copied, readFileSync(FIXTURE, "utf8").replace(/\r\n/g, "\n"), "his document as his repository holds it");
});

test("his site's checks block nothing (his newsletter gap is a warning since plan 62), and both a normal and a test publish plan the push", async (t) => {
  const kit = linkedHisSite(t);
  await attachLinkedSite(SLUG, kit.deps);
  const checks = await kit.deps.checks(SLUG, {});
  assert.equal(checks.blocking.length, 0, checks.blocking.join("\n"));
  assert.ok(checks.warnings.some((line) => NEWSLETTER_NOT_SET.test(line)), "his newsletter gap is shown");

  const normal = await publishSite(SLUG, {}, kit.deps);
  assert.equal(normal.kind, "plan");
  assert.ok((normal as { plan: OperationPlan }).plan.warnings.some((line) => NEWSLETTER_NOT_SET.test(line)));
  const answer = await publishSite(SLUG, { test: true }, kit.deps);
  assert.equal(answer.kind, "plan");
  const plan = (answer as { plan: OperationPlan }).plan;
  assert.ok(plan.warnings.some((line) => NEWSLETTER_NOT_SET.test(line)), "his newsletter gap is a warning of the test publish");
  assert.deepEqual(plan.steps.map((step) => step.id), ["U1", "U2", "U3"]);
});
