import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { auditedRunner, readAudit } from "./audit";
import { githubAccountRunner, needsGithubAccount } from "./github-account";
import { GITHUB_LOGIN, operationsWorkspace } from "./operations-fixture";
import { redact } from "./redact";
import { GH_CREDENTIAL_ARGS, type PublishCommand, type PublishCommandResult, type PublishCommandRunner } from "./run-command";

/**
 * The editor acts as the GitHub account of the publish settings, whichever account `gh` has as its default: every
 * command that talks to GitHub carries `GH_TOKEN` of that account, and the token is nowhere else. No `gh` runs: the
 * runner is a fake that answers `gh auth token --user <login>` like gh 2.103 does.
 */

// Not shaped like a GitHub token, so only the registration with redact() can hide it.
const ACCOUNT_TOKEN = "fake-account-key-for-tests-only-0987654321";
const SIGNED_IN: readonly string[] = [GITHUB_LOGIN];

const ok = (stdout = ""): PublishCommandResult => ({ stdout, stderr: "", exitCode: 0, timedOut: false });

/** Records every command; `gh auth token --user <login>` answers only for the logins in `signedIn`. */
function fakeRunner(signedIn: readonly string[] = SIGNED_IN): { run: PublishCommandRunner; calls: PublishCommand[] } {
  const calls: PublishCommand[] = [];
  const run: PublishCommandRunner = async (command) => {
    calls.push(command);
    if (command.command === "gh" && command.args[0] === "auth" && command.args[1] === "token") {
      const login = command.args[command.args.indexOf("--user") + 1];
      if (signedIn.includes(login)) return ok(`${ACCOUNT_TOKEN}\n`);
      return { stdout: "", stderr: `no oauth token found for github.com account ${login}`, exitCode: 1, timedOut: false };
    }
    return ok();
  };
  return { run, calls };
}

const pushCommand = (): PublishCommand => ({ command: "git", args: [...GH_CREDENTIAL_ARGS, "push", "origin", "main"], purpose: "push" });
const repoCreate = (): PublishCommand => ({ command: "gh", args: ["repo", "create", "org/site", "--private"], purpose: "create the repo" });

test("needsGithubAccount: gh calls and git with the gh credential helper, not gh auth token or local git", () => {
  assert.equal(needsGithubAccount(pushCommand()), true);
  assert.equal(needsGithubAccount(repoCreate()), true);
  assert.equal(needsGithubAccount({ command: "gh", args: ["api", "repos/o/r/commits/x/check-runs"], purpose: "ci" }), true);
  assert.equal(needsGithubAccount({ command: "gh", args: ["auth", "token", "--user", "x"], purpose: "token" }), false);
  assert.equal(needsGithubAccount({ command: "git", args: ["status"], purpose: "local" }), false);
});

test("git network commands and gh calls carry GH_TOKEN of the settings' account, never an argument", async (t) => {
  operationsWorkspace(t);
  const fake = fakeRunner();
  const run = githubAccountRunner(fake.run);
  await run(pushCommand());
  await run(repoCreate());
  await run({ command: "git", args: ["status"], purpose: "local" });

  const [tokenRead, push, create, local] = fake.calls;
  assert.deepEqual(tokenRead.args, ["auth", "token", "--hostname", "github.com", "--user", GITHUB_LOGIN]);
  assert.equal(tokenRead.env?.GH_TOKEN, undefined, "the token read carries no other account's key");
  assert.equal(push.env?.GH_TOKEN, ACCOUNT_TOKEN);
  assert.equal(create.env?.GH_TOKEN, ACCOUNT_TOKEN);
  assert.equal(local.env, undefined, "a local git command carries no environment");
  assert.equal(fake.calls.length, 4, "the key is read once for the runner");
  assert.ok(fake.calls.every((call) => !call.args.some((arg) => arg.includes(ACCOUNT_TOKEN))), "no token in an argument");
  assert.equal(redact(`error: ${ACCOUNT_TOKEN}`), "error: ***", "registered with redact()");
});

test("a command's own environment is kept next to GH_TOKEN", async (t) => {
  operationsWorkspace(t);
  const fake = fakeRunner();
  await githubAccountRunner(fake.run)({ ...repoCreate(), env: { GH_HOST: "github.com" } });
  assert.deepEqual(fake.calls[1].env, { GH_HOST: "github.com", GH_TOKEN: ACCOUNT_TOKEN });
});

test("an account gh holds no key for is provider_auth and the command is not run; the next command asks again", async (t) => {
  operationsWorkspace(t);
  const fake = fakeRunner([]);
  const run = githubAccountRunner(fake.run);
  const failure = await run(pushCommand()).catch((err: unknown) => err);
  assert.ok(failure instanceof SiteError && failure.code === "provider_auth");
  assert.ok(failure.message.includes(`«${GITHUB_LOGIN}»`) && failure.message.includes("τεχνικό σας"));
  assert.equal(fake.calls.filter((call) => call.command === "git").length, 0, "nothing was pushed");

  const signedInNow = fakeRunner();
  const retry = githubAccountRunner(signedInNow.run);
  await retry(pushCommand());
  assert.equal(signedInNow.calls[1].env?.GH_TOKEN, ACCOUNT_TOKEN);
});

test("the audit log writes arguments and exit codes, never the environment or the token", async (t) => {
  operationsWorkspace(t);
  const fake = fakeRunner();
  const run = auditedRunner("dr-c", "publish", fake.run, "P6");
  await run(pushCommand());
  await run(repoCreate());
  assert.equal(fake.calls.find((call) => call.args.includes("push"))?.env?.GH_TOKEN, ACCOUNT_TOKEN, "the audited runner acts as the settings' account");
  const entries = readAudit("dr-c");
  assert.equal(entries.length, 2);
  assert.ok(!JSON.stringify(entries).includes(ACCOUNT_TOKEN));
});
