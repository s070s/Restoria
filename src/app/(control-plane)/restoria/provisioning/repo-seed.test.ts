import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  RESTORIA_ONLY_PATHS,
  planCommitCommands,
  planEngineTreeCommands,
  planPushCommands,
  planRepoSeedCommands,
} from "./repo-seed";

/** Engine files every client repo must carry (plan 39 task 1): the Owner's proprietary `LICENSE`. It must never be
 * added to `RESTORIA_ONLY_PATHS`. */
const CLIENT_REPO_REQUIRED_PATHS: readonly string[] = ["LICENSE"];

const PARAMS = {
  slug: "dr-example",
  githubOrg: "restoria-business",
  engineRepoPath: "C:/Users/GS/Desktop/Restoria CMS and Businesses/Restoria",
  engineBranch: "main",
  targetPath: "C:/Users/GS/Desktop/Restoria CMS and Businesses/dr-example",
};

test("planRepoSeedCommands: init, fetch (no permanent remote), read-tree, then strip each Restoria-only path — never `git archive`", () => {
  const commands = planRepoSeedCommands(PARAMS);

  assert.deepEqual(
    commands.map((c) => c.command),
    Array(commands.length).fill("git"),
  );
  assert.deepEqual(commands[0].args, ["init", "-b", "main"]);
  assert.deepEqual(commands[1].args, ["fetch", PARAMS.engineRepoPath, "main"]);
  assert.deepEqual(commands[2].args, ["read-tree", "-u", "--reset", "FETCH_HEAD"]);
  // No permanent remote is ever added by the fetch step — "origin" only shows up later, in planPushCommands.
  assert.equal(commands[1].args.includes("origin"), false);

  const stripArgs = commands.slice(3).map((c) => c.args);
  assert.deepEqual(
    stripArgs,
    RESTORIA_ONLY_PATHS.map((path) => ["rm", "-r", "-q", "-f", "--ignore-unmatch", path]),
  );

  for (const c of commands) {
    assert.equal(c.cwd, PARAMS.targetPath);
    assert.ok(c.purpose.length > 0);
  }

  // Never `git archive` anywhere in the plan (the whole point of this module).
  assert.equal(
    commands.some((c) => c.args.includes("archive")),
    false,
  );
});

test("RESTORIA_ONLY_PATHS strips the engine's CI and Dependabot config, so a client repo gets neither (plan 35 WP2)", () => {
  assert.ok(RESTORIA_ONLY_PATHS.includes(".github/workflows/ci.yml"));
  assert.ok(RESTORIA_ONLY_PATHS.includes(".github/dependabot.yml"));
  const stripped = planRepoSeedCommands(PARAMS).map((c) => c.args.at(-1));
  assert.ok(stripped.includes(".github/dependabot.yml"));
});

test("the Owner's LICENSE is a tracked engine file that no strip removes, so every client repo carries it (plan 39)", () => {
  for (const required of CLIENT_REPO_REQUIRED_PATHS) {
    assert.ok(existsSync(join(process.cwd(), required)), `${required} exists at the engine root`);
    const tracked = execFileSync("git", ["ls-files", "--", required], { cwd: process.cwd(), encoding: "utf8" }).trim();
    assert.equal(tracked, required, `${required} is tracked, so read-tree brings it`);
    const strippedBy = RESTORIA_ONLY_PATHS.filter((path) => required === path || required.startsWith(`${path}/`));
    assert.deepEqual(strippedBy, [], `${required} is never stripped`);
  }
  assert.match(readFileSync(join(process.cwd(), "LICENSE"), "utf8"), /All rights reserved/);
});

test("planEngineTreeCommands: the seed's commands after `git init`, for a repository that already has history (plan 40)", () => {
  assert.deepEqual(planEngineTreeCommands(PARAMS), planRepoSeedCommands(PARAMS).slice(1));
  assert.throws(() => planEngineTreeCommands({ ...PARAMS, slug: "Not Valid" }), /lowercase, hyphenated ASCII/);
});

test("planRepoSeedCommands rejects an invalid slug before planning anything", () => {
  assert.throws(() => planRepoSeedCommands({ ...PARAMS, slug: "Not Valid" }), /lowercase, hyphenated ASCII/);
});

test("planCommitCommands: add -A then one commit, in that order", () => {
  const commands = planCommitCommands({ targetPath: PARAMS.targetPath, message: "chore: seed dr-example" });
  assert.deepEqual(commands[0].args, ["add", "-A"]);
  assert.deepEqual(commands[1].args, ["commit", "-m", "chore: seed dr-example"]);
  for (const c of commands) assert.equal(c.cwd, PARAMS.targetPath);
});

test("planPushCommands: remote add origin (https, no embedded token) then push -u origin main", () => {
  const commands = planPushCommands(PARAMS);
  assert.deepEqual(commands[0].args, ["remote", "add", "origin", "https://github.com/restoria-business/dr-example.git"]);
  assert.deepEqual(commands[1].args, ["push", "-u", "origin", "main"]);
  assert.equal(commands[0].args.some((a) => a.includes("@")), false, "no PAT/credentials embedded in the remote URL");
});

