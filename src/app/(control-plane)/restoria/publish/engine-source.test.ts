import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { ENGINE_BUNDLE_NAME } from "../../../../../scripts/package-editor-files.mjs";
import { engineGitPath, engineMirrorPath, packagedEngineBundle } from "./engine-source";
import { runCommand, type PublishCommandRunner } from "./run-command";
import { engineMainSha } from "./working-copy";

/**
 * A colleague's zipped copy reads the engine from the zip's git bundle (plan 53, OPS-001), with real git in temp
 * folders: an engine checkout, a "packaged" folder with only the bundle, and a temp data folder.
 */

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function setEnv(t: TestContext, name: string, value: string): void {
  const previous = process.env[name];
  process.env[name] = value;
  t.after(() => {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  });
}

interface Fixture {
  readonly engine: string;
  readonly packaged: string;
}

function fixture(t: TestContext): Fixture {
  const base = mkdtempSync(join(tmpdir(), "restoria-engine-source-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const gitConfig = join(base, "gitconfig");
  writeFileSync(gitConfig, "[user]\n\tname = Restoria Test\n\temail = test@example.invalid\n");
  setEnv(t, "GIT_CONFIG_GLOBAL", gitConfig);
  setEnv(t, "GIT_CONFIG_NOSYSTEM", "1");
  setEnv(t, "RESTORIA_DATA_DIR", join(base, "data"));
  const engine = join(base, "engine");
  const packaged = join(base, "packaged");
  mkdirSync(engine);
  mkdirSync(packaged);
  git(engine, "init", "-q", "-b", "main");
  return { engine, packaged };
}

function commit(fx: Fixture, text: string): string {
  writeFileSync(join(fx.engine, "app.txt"), text);
  git(fx.engine, "add", "-A");
  git(fx.engine, "commit", "-q", "-m", text);
  return git(fx.engine, "rev-parse", "HEAD");
}

/** What `npm run package-editor` puts in the zip. */
function bundle(fx: Fixture): void {
  git(fx.engine, "bundle", "create", "-q", join(fx.packaged, ENGINE_BUNDLE_NAME), "main");
}

const noCommands: PublishCommandRunner = async (command) => assert.fail(`no command expected, got ${command.args.join(" ")}`);

test("a checkout is its own engine history: nothing is run", async (t) => {
  const fx = fixture(t);
  commit(fx, "v1");
  bundle({ ...fx, packaged: fx.engine });
  assert.equal(packagedEngineBundle(fx.engine), null, "a folder with .git never uses a bundle");
  assert.equal(await engineGitPath(noCommands, fx.engine), fx.engine);
});

test("a packaged copy reads main from its bundle, and a newer zip's bundle moves it", async (t) => {
  const fx = fixture(t);
  const v1 = commit(fx, "v1");
  bundle(fx);
  assert.equal(packagedEngineBundle(fx.packaged), join(fx.packaged, ENGINE_BUNDLE_NAME));

  assert.equal(await engineMainSha(runCommand, fx.packaged), v1);
  const mirror = engineMirrorPath();
  assert.equal(await engineGitPath(runCommand, fx.packaged), mirror);
  assert.ok(existsSync(mirror) && !existsSync(join(fx.packaged, ".git")), "the history lives in the data folder, not the program folder");

  const v2 = commit(fx, "v2");
  bundle(fx);
  assert.equal(await engineMainSha(runCommand, fx.packaged), v2);
  // The seed's fetch (`repo-seed.ts`) works on that history.
  const site = join(fx.packaged, "..", "site");
  mkdirSync(site);
  git(site, "init", "-q", "-b", "main");
  git(site, "fetch", "-q", mirror, "main");
  assert.equal(git(site, "rev-parse", "FETCH_HEAD"), v2);
});

test("a packaged copy without its bundle keeps the old path, so the failure names git as before", async (t) => {
  const fx = fixture(t);
  assert.equal(packagedEngineBundle(fx.packaged), null);
  assert.equal(await engineGitPath(noCommands, fx.packaged), fx.packaged);
});
