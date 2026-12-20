/**
 * `scripts/emit-build-info.mjs`'s commit choice (plan 35 WP2): the live `/build-info.json` must name the commit the
 * build came from, so `pollBuildLive` and the publish status can match it against the pushed commit.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CI_COMMIT_VARIABLES, resolveCommitSha } from "../../scripts/emit-build-info.mjs";

const WORKERS_SHA = "a".repeat(40);
const GITHUB_SHA = "b".repeat(40);
const GIT_SHA = "c".repeat(40);
const noGit = () => null;

test("Workers Builds' commit variable wins over GitHub Actions' and over git", () => {
  assert.deepEqual(CI_COMMIT_VARIABLES, ["WORKERS_CI_COMMIT_SHA", "GITHUB_SHA"]);
  const env = { WORKERS_CI: "1", WORKERS_CI_COMMIT_SHA: WORKERS_SHA, GITHUB_SHA };
  assert.equal(resolveCommitSha(env, () => GIT_SHA), WORKERS_SHA);
});

test("GITHUB_SHA is used when Workers Builds' variable is missing", () => {
  assert.equal(resolveCommitSha({ GITHUB_SHA: ` ${GITHUB_SHA}\n` }, () => GIT_SHA), GITHUB_SHA);
});

test("a CI value that is not a commit id is skipped: the next variable, then git, then local", () => {
  assert.equal(resolveCommitSha({ WORKERS_CI_COMMIT_SHA: "$WORKERS_CI_COMMIT_SHA", GITHUB_SHA }, noGit), GITHUB_SHA);
  assert.equal(resolveCommitSha({ WORKERS_CI_COMMIT_SHA: "" }, () => GIT_SHA), GIT_SHA);
  assert.equal(resolveCommitSha({}, noGit), "local");
});
