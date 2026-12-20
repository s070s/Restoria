import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import {
  applyOrgSettings,
  ensureBackupRepo,
  GH_REFRESH_ADMIN_ORG,
  MEMBER_PRIVILEGES_DEEP_LINK_ID,
  orgSettingDifferences,
  readOrgSettings,
  WANTED_CLICK_ONLY_SETTINGS,
  WANTED_ORG_SETTINGS,
} from "./github-org";
import { githubClient, type HttpFetch } from "./http";

// Not shaped like a GitHub token, so only the registration with redact() can hide it.
const TOKEN = "fake-github-login-key-for-tests-0987654321";
const ORG = "Restoria-Sites";

interface Call {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
}

type Route = readonly [string, RegExp, () => { status: number; body?: unknown }];

/** A fake GitHub: the first route that matches answers; any other call fails the test. */
function client(routes: readonly Route[]) {
  const calls: Call[] = [];
  const fetch: HttpFetch = async (url, init) => {
    const method = (init.method ?? "GET").toUpperCase();
    const path = new URL(url).pathname;
    calls.push({ method, path, body: typeof init.body === "string" ? JSON.parse(init.body) : null });
    const route = routes.find(([routeMethod, pattern]) => routeMethod === method && pattern.test(path));
    if (!route) throw new Error(`unexpected call ${method} ${path}`);
    const { status, body } = route[2]();
    return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
  return { gh: githubClient({ token: TOKEN, fetch }), calls };
}

const writes = (calls: Call[]): Call[] => calls.filter((call) => call.method !== "GET");

async function thrown(run: () => Promise<unknown>): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof SiteError);
    return err;
  }
  throw new Error("expected a SiteError");
}

const ORG_PATH = /^\/orgs\/Restoria-Sites$/;
const GOOD_ORG = { ...WANTED_ORG_SETTINGS, ...WANTED_CLICK_ONLY_SETTINGS, login: ORG };
const BAD_ORG = {
  default_repository_permission: "read",
  members_can_create_repositories: true,
  members_can_create_public_repositories: true,
  members_can_fork_private_repositories: true,
  members_can_delete_repositories: true,
  members_can_change_repo_visibility: false,
  members_can_invite_outside_collaborators: true,
  login: ORG,
};

test("the wanted values are the Owner manual's table", () => {
  assert.deepEqual(WANTED_ORG_SETTINGS, {
    default_repository_permission: "write",
    members_can_create_repositories: true,
    members_can_create_public_repositories: false,
    members_can_fork_private_repositories: false,
  });
  assert.deepEqual(Object.keys(WANTED_CLICK_ONLY_SETTINGS), ["members_can_delete_repositories", "members_can_change_repo_visibility", "members_can_invite_outside_collaborators"]);
});

test("readOrgSettings keeps only the settings fields, and reads with GET alone", async () => {
  const { gh, calls } = client([["GET", ORG_PATH, () => ({ status: 200, body: BAD_ORG })]]);
  const settings = await readOrgSettings(gh, ORG);
  assert.equal(settings.default_repository_permission, "read");
  assert.equal("login" in settings, false);
  assert.deepEqual(writes(calls), []);
});

test("differences: fixable ones by the API, the click-only ones with the deep link id; a missing answer counts as different", () => {
  const found = orgSettingDifferences(BAD_ORG);
  assert.deepEqual(found.fixable.map((difference) => [difference.field, difference.current, difference.wanted]), [
    ["default_repository_permission", "read", "write"],
    ["members_can_create_public_repositories", true, false],
    ["members_can_fork_private_repositories", true, false],
  ]);
  assert.deepEqual(found.clickOnly.map((difference) => [difference.field, difference.deepLinkId]), [
    ["members_can_delete_repositories", MEMBER_PRIVILEGES_DEEP_LINK_ID],
    ["members_can_invite_outside_collaborators", MEMBER_PRIVILEGES_DEEP_LINK_ID],
  ]);
  assert.equal(MEMBER_PRIVILEGES_DEEP_LINK_ID, "gh-org-member-privileges");
  assert.deepEqual(orgSettingDifferences(GOOD_ORG), { fixable: [], clickOnly: [] });
  assert.equal(orgSettingDifferences({}).fixable[0].current, "unknown");
});

test("apply sends one PATCH with the fixable fields only and lists a field GitHub did not take", async () => {
  const { gh, calls } = client([["PATCH", ORG_PATH, () => ({ status: 200, body: { ...BAD_ORG, default_repository_permission: "write", members_can_fork_private_repositories: false } })]]);
  const applied = await applyOrgSettings(gh, ORG, orgSettingDifferences(BAD_ORG));
  assert.deepEqual(writes(calls).map((call) => call.body), [
    { default_repository_permission: "write", members_can_create_public_repositories: false, members_can_fork_private_repositories: false },
  ]);
  assert.deepEqual(applied, {
    sent: ["default_repository_permission", "members_can_create_public_repositories", "members_can_fork_private_repositories"],
    notTaken: ["members_can_create_public_repositories"],
  });
});

test("apply with nothing fixable makes no call", async () => {
  const { gh, calls } = client([]);
  assert.deepEqual(await applyOrgSettings(gh, ORG, orgSettingDifferences(GOOD_ORG)), { sent: [], notTaken: [] });
  assert.equal(calls.length, 0);
});

test("403 or 404 on the organization names the missing admin:org scope for the technician, without the token", async () => {
  for (const status of [403, 404]) {
    const { gh } = client([["PATCH", ORG_PATH, () => ({ status, body: { message: "Not Found" } })], ["GET", ORG_PATH, () => ({ status, body: { message: "Forbidden" } })]]);
    for (const run of [() => applyOrgSettings(gh, ORG, orgSettingDifferences({})), () => readOrgSettings(gh, ORG)]) {
      const error = await thrown(run);
      assert.equal(error.code, "provider_auth");
      assert.equal(error.details.technician, GH_REFRESH_ADMIN_ORG);
      assert.equal(GH_REFRESH_ADMIN_ORG, "gh auth refresh -h github.com -s admin:org");
      assert.ok(!`${error.message}${JSON.stringify(error.details)}`.includes(TOKEN));
    }
  }
});

test("another failure (a 500) passes through unchanged and a bad organization name is refused before any call", async () => {
  const { gh, calls } = client([["GET", ORG_PATH, () => ({ status: 500, body: { message: "boom" } })]]);
  assert.equal((await thrown(() => readOrgSettings(gh, ORG))).code, "provider_error");
  const before = calls.length;
  assert.equal((await thrown(() => readOrgSettings(gh, "../users"))).details.reason, "bad_name");
  assert.equal(calls.length, before);
});

test("ensureBackupRepo creates a private repository once", async () => {
  const { gh, calls } = client([
    ["GET", /^\/repos\/Restoria-Sites\/backup$/, () => ({ status: 404, body: { message: "Not Found" } })],
    ["POST", /^\/orgs\/Restoria-Sites\/repos$/, () => ({ status: 201, body: { full_name: "Restoria-Sites/backup", private: true } })],
  ]);
  assert.deepEqual(await ensureBackupRepo(gh, ORG, "backup"), { fullName: "Restoria-Sites/backup", created: true });
  assert.deepEqual(writes(calls).map((call) => call.body), [{ name: "backup", private: true }]);
});

test("an existing private repository is a no-op; an existing public one is refused and never changed", async () => {
  const path = /^\/repos\/Restoria-Sites\/backup$/;
  const priv = client([["GET", path, () => ({ status: 200, body: { full_name: "Restoria-Sites/backup", private: true } })]]);
  assert.deepEqual(await ensureBackupRepo(priv.gh, ORG, "backup"), { fullName: "Restoria-Sites/backup", created: false });
  assert.deepEqual(writes(priv.calls), []);

  const pub = client([["GET", path, () => ({ status: 200, body: { full_name: "Restoria-Sites/backup", private: false } })]]);
  const error = await thrown(() => ensureBackupRepo(pub.gh, ORG, "backup"));
  assert.equal(error.details.reason, "repo_public");
  assert.match(error.message, /Restoria-Sites\/backup/);
  assert.deepEqual(writes(pub.calls), []);
});

test("a created repository that is not private is an error; a bad repository name is refused before any call", async () => {
  const { gh } = client([
    ["GET", /^\/repos\//, () => ({ status: 404 })],
    ["POST", /\/repos$/, () => ({ status: 201, body: { full_name: "Restoria-Sites/backup", private: false } })],
  ]);
  assert.equal((await thrown(() => ensureBackupRepo(gh, ORG, "backup"))).details.reason, "repo_not_private");
  const none = client([]);
  assert.equal((await thrown(() => ensureBackupRepo(none.gh, ORG, "a/b"))).details.reason, "bad_name");
  assert.equal(none.calls.length, 0);
});
