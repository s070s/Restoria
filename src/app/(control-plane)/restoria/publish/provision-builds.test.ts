import assert from "node:assert/strict";
import { test } from "node:test";
import type { CloudflareClient } from "./http";
import { isBuildInProgress, recentBuilds } from "./provision-builds";

/** The Workers Builds reads of the operations (plan 35 WP4), against a fake client: no network. */

const ACCOUNT = "a".repeat(32);
const TAG_FIRST = "1".repeat(32);
const TAG_SECOND = "2".repeat(32);

function fakeClient(state: { tag: string; status: string }): { cf: CloudflareClient; paths: string[] } {
  const paths: string[] = [];
  const answer = (path: string): unknown => {
    paths.push(path);
    if (path.endsWith("/workers/scripts")) return [{ id: "dr-a", tag: state.tag }];
    if (!path.includes(`/builds/workers/${state.tag}/builds`)) return null;
    return [{ build_uuid: "b-1", status: state.status, build_outcome: null, created_on: "2026-10-03T10:00:00Z" }];
  };
  const cf: CloudflareClient = {
    get: async <T,>(path: string) => answer(path) as T,
    getOrNull: async <T,>(path: string) => answer(path) as T | null,
    getText: async () => null,
    list: async () => [],
    send: async () => {
      throw new Error("no writing call expected");
    },
  };
  return { cf, paths };
}

test("recentBuilds lists the account's Workers once, and again only after the Worker was re-created", async () => {
  const state = { tag: TAG_FIRST, status: "stopped" };
  const fake = fakeClient(state);
  const listings = () => fake.paths.filter((path) => path.endsWith("/workers/scripts")).length;
  await recentBuilds(fake.cf, ACCOUNT, "dr-a");
  await recentBuilds(fake.cf, ACCOUNT, "dr-a");
  assert.equal(listings(), 1);
  assert.equal(await isBuildInProgress(fake.cf, ACCOUNT, "dr-a"), false);

  // A deleted and re-created Worker has a new tag: the old one answers 404 and the tag is looked up again.
  state.tag = TAG_SECOND;
  state.status = "running";
  assert.equal(await isBuildInProgress(fake.cf, ACCOUNT, "dr-a"), true);
  assert.equal(listings(), 2);
});
