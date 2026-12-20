import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { MANUALS, type ManualId } from "./docs-map";
import { readManual, sectionOf } from "./test-fixtures/docs-check";
import { skipInSiteRepository } from "./test-fixtures/site-repository";

/*
 * Plan 35 WP8: the docs describe publishing as the operator decided it on 2026-10-03 (DESIGN §7):
 * builds on Cloudflare Workers Builds (not GitHub Actions), an owner role that cannot deploy code,
 * the local secrets file, the changing-PC steps and the GitHub backup. These checks catch a later
 * change that brings back a stale statement. Line endings are normalised (the docs are CRLF).
 */

const REPO_ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..");
/** A site repository may keep its own README and docs, which never carry these engine statements. */
const SITE_DOCS_SKIP = skipInSiteRepository("its README and docs may be the site's own, not the engine's");
const SECRETS_PATH = "%USERPROFILE%\\.restoria\\secrets.json";
const PUBLISHING_DOCS = [
  "README.md",
  "CLAUDE.md",
  "developerGuide",
  "runbook",
  "playbook",
  "accessModel",
  "greekGuide",
  "doctorGuide",
  "takeover",
  "editorGuide",
] as const;
// Token shapes GitHub and Cloudflare issue; a doc must only ever name them, never hold one.
const TOKEN_SHAPES = [/\bghp_[A-Za-z0-9]{20,}/, /\bgho_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bghs_[A-Za-z0-9]{30,}/];

function readDoc(path: string): string {
  return readFileSync(join(REPO_ROOT, path), "utf8").replace(/\r\n/g, "\n");
}

/** A root file (README.md, CLAUDE.md) or a manual named by its id in the docs map. */
type Source = "README.md" | "CLAUDE.md" | ManualId;

function isManual(source: Source): source is ManualId {
  return source in MANUALS;
}

function readSource(source: Source): string {
  return isManual(source) ? readManual(REPO_ROOT, source) : readDoc(source);
}

function sourcePath(source: Source): string {
  return isManual(source) ? MANUALS[source] : source;
}

test("the owner gets a Cloudflare role that cannot deploy code, never Administrator", () => {
  const accessModel = readManual(REPO_ROOT, "accessModel");
  assert.doesNotMatch(accessModel, /owner Administrator/);
  assert.doesNotMatch(accessModel, /invite, role Administrator/);
  assert.doesNotMatch(accessModel, /Collaborators → add, role Write/);
  // Plan 39 task 5: §3 now says the Doctor owns his account (§0a) and his extra office people get this role.
  assert.match(accessModel, /extra office people a role that \*\*cannot deploy code\*\*/);
  assert.match(sectionOf(accessModel, "5."), /cannot\s+deploy code/);
  assert.match(readManual(REPO_ROOT, "playbook"), /role that \*\*cannot deploy code\*\*/);
});

test("the playbook invites the owner and never tells to transfer the repo", () => {
  const playbook = readManual(REPO_ROOT, "playbook");
  assert.doesNotMatch(playbook, /Transfer the GitHub repo/);
  assert.doesNotMatch(playbook, /transferred, not just granted access/);
  assert.match(sectionOf(playbook, "8."), /The Doctor is \*\*invited, never handed a transfer\*\*/);
  assert.match(playbook, /^#+ 9\. Attach the domain, flip indexing on/m);
});

test("builds run on Workers Builds in each site's own account, not on GitHub Actions", () => {
  for (const source of ["README.md", "developerGuide", "accessModel", "playbook"] as const) {
    const text = readSource(source);
    assert.match(text, /Workers Builds/, sourcePath(source));
    assert.doesNotMatch(text, /deploy\.yml/, sourcePath(source));
  }
  assert.match(readManual(REPO_ROOT, "developerGuide"), /a trigger for `main` only/);
});

test("README, the developer guide, RUNBOOK and ACCESS-MODEL name the secrets file and its override", () => {
  for (const source of ["README.md", "developerGuide", "runbook", "accessModel"] as const) {
    const text = readSource(source);
    assert.ok(text.includes(SECRETS_PATH), `${sourcePath(source)} names ${SECRETS_PATH}`);
    assert.match(text, /RESTORIA_SECRETS_FILE/, sourcePath(source));
  }
  assert.ok(sectionOf(readDoc("README.md"), "Publishing from the editor").includes(SECRETS_PATH));
});

test("the changing-PC steps name a new key, gh auth login and the sites folder", { skip: SITE_DOCS_SKIP }, () => {
  // RUNBOOK 2f holds the steps; ACCESS-MODEL 10, the developer guide and the README name the same four things in one
  // sentence and link to 2f.
  const steps = [
    sectionOf(readManual(REPO_ROOT, "runbook"), "2f."),
    sectionOf(readManual(REPO_ROOT, "accessModel"), "10."),
    sectionOf(readDoc("README.md"), "Publishing from the editor"),
  ];
  for (const text of steps) {
    assert.match(text, /new (?:Cloudflare )?key/);
    assert.match(text, /delete the old/);
    assert.match(text, /gh auth login/);
    assert.match(text, /data\\sites\\/);
    assert.match(text, /«Επαναφορά από GitHub…»/);
  }
  for (const text of [steps[1], steps[2], readManual(REPO_ROOT, "developerGuide")]) {
    assert.match(text, /RUNBOOK\/[^\s)]*2f-changing-pc-or-a-lost-pc\.md/);
  }
});

test("RUNBOOK covers rollback, the emergency fallback, offline and the refusal codes", { skip: SITE_DOCS_SKIP }, () => {
  const runbook = readManual(REPO_ROOT, "runbook");
  const rollback = sectionOf(runbook, "2a.");
  assert.match(rollback, /«Επαναφορά έκδοσης…»/);
  assert.match(rollback, /\*\*Emergency fallback/);
  assert.match(rollback, /npm run build && npx wrangler deploy/);
  assert.match(rollback, /Git Bash/);
  const offline = sectionOf(runbook, "2e.");
  assert.match(offline, /«Απόκρυψη από το κοινό…»/);
  assert.match(offline, /«Επανεμφάνιση στο κοινό…»/);
  const refusals = sectionOf(runbook, "2g.");
  for (const code of ["not_configured", "provider_auth", "provider_error", "remote_changed", "checks_failed", "busy", "offline", "not_provisioned", "engine_dirty", "plan_changed"]) {
    assert.ok(refusals.includes(`\`${code}\``), code);
  }
});

test("the GitHub backup branch is described and never builds", () => {
  for (const source of ["README.md", "developerGuide", "accessModel", "playbook", "runbook"] as const) {
    assert.match(readSource(source), /restoria-draft/, sourcePath(source));
  }
  assert.match(readManual(REPO_ROOT, "accessModel"), /backup push never builds/);
});

test("the repo's CLAUDE.md forbids agents to read the publishing keys", () => {
  const claude = readDoc("CLAUDE.md");
  assert.match(claude, /Agents never open, read, list, copy or print `%USERPROFILE%\\\.restoria\\`/);
  assert.match(claude, /never run `gh auth token`/);
});

test("no publishing doc holds anything shaped like a real token", () => {
  for (const source of PUBLISHING_DOCS) {
    const text = readSource(source);
    for (const shape of TOKEN_SHAPES) {
      assert.doesNotMatch(text, shape, `${sourcePath(source)} ${shape}`);
    }
  }
});
