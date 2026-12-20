import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test, type TestContext } from "node:test";
import { SiteError } from "../lib/site-error";
import type { PublishCommand, PublishCommandRunner } from "./run-command";
import { isBuildFailure, NO_NPM_SENTENCE, sharedFolder, siteBuilder } from "./site-build";

/** E2 (plan 45): the upgraded tree is built before its push. The runner is a fake: no npm, no network. */

interface Folders {
  readonly engine: string;
  readonly site: string;
}

function folders(t: TestContext, withPackages = true): Folders {
  const base = mkdtempSync(join(tmpdir(), "restoria-site-build-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const engine = join(base, "engine");
  const site = join(base, "site");
  mkdirSync(site, { recursive: true });
  if (withPackages) mkdirSync(join(engine, "node_modules", "next"), { recursive: true });
  // npm's own script, as `npm run editor` names it to the editor.
  const npmCli = join(base, "npm", "npm-cli.js");
  mkdirSync(dirname(npmCli), { recursive: true });
  writeFileSync(npmCli, "");
  const previous = process.env.npm_execpath;
  process.env.npm_execpath = npmCli;
  t.after(() => {
    if (previous === undefined) delete process.env.npm_execpath;
    else process.env.npm_execpath = previous;
  });
  return { engine, site };
}

test("the site build runs postinstall then build through this Node, with the engine's packages linked in only meanwhile", async (t) => {
  const { engine, site } = folders(t);
  const calls: PublishCommand[] = [];
  const run: PublishCommandRunner = async (command) => {
    calls.push(command);
    // The packages are there while npm runs, as a link to the engine's (never a copy).
    assert.ok(lstatSync(join(site, "node_modules")).isSymbolicLink());
    assert.ok(existsSync(join(site, "node_modules", "next")));
    mkdirSync(join(site, "out"), { recursive: true });
    mkdirSync(join(site, ".next", "cache", "restoria-media"), { recursive: true });
    mkdirSync(join(site, ".next", "server"), { recursive: true });
    return { stdout: "", stderr: "", exitCode: 0, timedOut: false };
  };
  await siteBuilder(run, engine)(site);

  assert.deepEqual(calls.map((call) => call.args.slice(1)), [["run", "postinstall"], ["run", "build"]]);
  for (const call of calls) {
    assert.equal(call.command, process.execPath, "npm through this Node, never a .cmd or a shell");
    assert.equal(call.cwd, site);
    assert.equal(call.env?.RESTORIA_EDITOR_BUILD, "", "the editor's own build mode never reaches the site build");
    // Turbopack reads only below its root: the folder holding the site and the engine's linked packages.
    assert.equal(call.env?.RESTORIA_SITE_BUILD_ROOT, sharedFolder(site, engine));
  }
  assert.ok(!existsSync(join(site, "node_modules")), "the link is gone again");
  assert.ok(existsSync(join(engine, "node_modules", "next")), "the engine's packages are untouched");
  assert.ok(!existsSync(join(site, "out")) && !existsSync(join(site, ".next", "server")), "the build output is removed");
  assert.ok(existsSync(join(site, ".next", "cache", "restoria-media")), "the image cache stays for the next build");
});

test("the site's build variables reach both npm scripts; the editor's own modes stay off", async (t) => {
  const { engine, site } = folders(t);
  const environments: Readonly<Record<string, string>>[] = [];
  const run: PublishCommandRunner = async (command) => {
    environments.push(command.env ?? {});
    return { stdout: "", stderr: "", exitCode: 0, timedOut: false };
  };
  const variables = { RESTORIA_PUBLIC_ORIGIN: "https://dr-a.x.workers.dev", RESTORIA_FALLBACK_SERVER_URL: "https://dr-a.x.workers.dev" };
  await siteBuilder(run, engine)(site, { variables });
  assert.equal(environments.length, 2);
  for (const env of environments) {
    assert.equal(env.RESTORIA_PUBLIC_ORIGIN, variables.RESTORIA_PUBLIC_ORIGIN);
    assert.equal(env.RESTORIA_FALLBACK_SERVER_URL, variables.RESTORIA_FALLBACK_SERVER_URL);
    assert.equal(env.RESTORIA_EDITOR_BUILD, "");
  }
});

test("afterBuild runs once after postinstall and build, with the packages linked and the output still there", async (t) => {
  const { engine, site } = folders(t);
  const events: string[] = [];
  const run: PublishCommandRunner = async (command) => {
    events.push(command.args[2]);
    mkdirSync(join(site, "out"), { recursive: true });
    return { stdout: "", stderr: "", exitCode: 0, timedOut: false };
  };
  await siteBuilder(run, engine, async (dir) => {
    events.push("afterBuild");
    assert.equal(dir, site);
    assert.ok(lstatSync(join(site, "node_modules")).isSymbolicLink());
    assert.ok(existsSync(join(site, "out")));
  })(site);
  assert.deepEqual(events, ["postinstall", "build", "afterBuild"]);
  assert.ok(!existsSync(join(site, "node_modules")) && !existsSync(join(site, "out")), "the link and the output are removed after it");
});

test("when afterBuild throws, the link and the output are still removed and its error propagates", async (t) => {
  const { engine, site } = folders(t);
  const run: PublishCommandRunner = async () => {
    mkdirSync(join(site, "out"), { recursive: true });
    return { stdout: "", stderr: "", exitCode: 0, timedOut: false };
  };
  const failure = new Error("upload refused");
  const err = await siteBuilder(run, engine, async () => {
    throw failure;
  })(site).catch((caught: unknown) => caught);
  assert.equal(err, failure);
  assert.ok(!existsSync(join(site, "node_modules")) && !existsSync(join(site, "out")));
});

test("a failed build is checks_failed (build_failed) naming its last lines, and stops before build", async (t) => {
  const { engine, site } = folders(t);
  const scripts: string[] = [];
  const run: PublishCommandRunner = async (command) => {
    scripts.push(command.args[2]);
    return { stdout: "step 1\nstep 2", stderr: "Type error: x is not assignable\n", exitCode: 1, timedOut: false };
  };
  const err = await siteBuilder(run, engine)(site).catch((caught: unknown) => caught);
  assert.ok(err instanceof SiteError, String(err));
  assert.equal(err.code, "checks_failed");
  assert.ok(isBuildFailure(err));
  assert.match(err.message, /δεν στάλθηκε τίποτα/);
  assert.match(err.message, /Type error: x is not assignable/);
  assert.deepEqual(scripts, ["postinstall"], "a failed postinstall stops the build");
  assert.ok(!existsSync(join(site, "node_modules")), "the link is gone after a failure too");
});

test("AUD-07-b-006: an npm that is missing is checks_failed (no_npm) with nothing run and nothing linked", async (t) => {
  const { engine, site } = folders(t);
  // Neither the script npm named, nor the one beside this Node, exists.
  const missingFolder = join(dirname(site), "no-node");
  process.env.npm_execpath = join(missingFolder, "npm-cli.js");
  const previousExecPath = process.execPath;
  process.execPath = join(missingFolder, "node.exe");
  t.after(() => {
    process.execPath = previousExecPath;
  });
  const noRun: PublishCommandRunner = async () => assert.fail("nothing may run");
  const err = await siteBuilder(noRun, engine)(site).catch((caught: unknown) => caught);
  assert.ok(err instanceof SiteError, String(err));
  assert.equal(err.code, "checks_failed");
  assert.equal(err.details.reason, "no_npm");
  assert.equal(err.message, NO_NPM_SENTENCE);
  assert.ok(!existsSync(join(site, "node_modules")), "nothing is linked");
});

test("without the engine's packages nothing runs, and a real node_modules folder is never removed", async (t) => {
  const missing = folders(t, false);
  const noRun: PublishCommandRunner = async () => assert.fail("nothing may run");
  const err = await siteBuilder(noRun, missing.engine)(missing.site).catch((caught: unknown) => caught);
  assert.ok(err instanceof SiteError && err.code === "checks_failed" && !isBuildFailure(err));

  const own = folders(t);
  mkdirSync(join(own.site, "node_modules", "kept"), { recursive: true });
  const ok: PublishCommandRunner = async () => ({ stdout: "", stderr: "", exitCode: 0, timedOut: false });
  await siteBuilder(ok, own.engine)(own.site);
  assert.ok(existsSync(join(own.site, "node_modules", "kept")), "a folder this module did not link is left alone");
});

test("sharedFolder: the deepest folder holding both, ignoring case, at least the drive's root", () => {
  const root = resolve("/");
  const base = join(root, "Users", "GS", "Restoria");
  assert.equal(sharedFolder(join(base, "data", "repos", "dr-a"), base), base);
  assert.equal(sharedFolder(join(root, "Users", "GS", "e2e", "repos", "dr-a"), base.toUpperCase()), join(root, "Users", "GS"));
  assert.equal(sharedFolder(join(root, "one"), join(root, "two")), root);
});

test("keepOutputIn: the built out/ replaces what that folder held; a failed build keeps nothing", async (t) => {
  const { engine, site } = folders(t);
  const kept = join(dirname(site), "compare", "after-out");
  mkdirSync(kept, { recursive: true });
  writeFileSync(join(kept, "old.html"), "old");
  let exitCode = 0;
  const run: PublishCommandRunner = async () => {
    mkdirSync(join(site, "out"), { recursive: true });
    writeFileSync(join(site, "out", "index.html"), "new");
    return { stdout: "", stderr: "", exitCode, timedOut: false };
  };
  await siteBuilder(run, engine)(site, { keepOutputIn: kept });
  assert.ok(!existsSync(join(site, "out")));
  assert.ok(existsSync(join(kept, "index.html")) && !existsSync(join(kept, "old.html")));

  rmSync(kept, { recursive: true });
  exitCode = 1;
  await assert.rejects(siteBuilder(run, engine)(site, { keepOutputIn: kept }));
  assert.ok(!existsSync(kept) && !existsSync(join(site, "out")));
});
