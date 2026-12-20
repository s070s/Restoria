import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { SeoChecklistResult } from "@/lib/seo-checklist";
import { ENGLISH } from "@/lib/ui-text/english";
import { ACCOUNT, deps, fakeGit, GH_TOKEN, GITHUB_LOGIN, operationsWorkspace, provisionedSite, savePlainSecrets, SHA_NEW, SHA_PUBLISHED, SLUG, TAG, TRIGGER, URL_OF_SITE, WORKER } from "../publish/operations-fixture";
import { readAudit } from "../publish/audit";
import type { CloudflareClient, GithubClient, HttpFetch } from "../publish/http";
import type { PublishStatus } from "../publish/types";
import { handoverSteps, verificationPasses, VERIFY_STEP_ID, type HandoverChecks, type HandoverFacts, type HandoverVerification } from "./handover";
import { readHandoverVerification, verifyHandover, type VerifyInput, type VerifyLineId } from "./handover-verify";
import { readSiteDeploy } from "./sites";
import { GH_INSTALL, GH_LOGIN } from "./technician-commands";

/**
 * «Έλεγχος παράδοσης» (RS-ONBOARD-01): each line of `docs/developer/ACCESS-MODEL/` §0b that a machine can make passes, fails and
 * cannot be read, over fake Cloudflare and GitHub clients and a fake `fetch`. The fakes record every writing call; the
 * check makes none, and no secret reaches a line.
 */

const DOMAIN = "dr-dokimi.gr";
const OWNER = "owner@example.org";
const DOCTOR = "doctor@example.org";
const COLLEAGUE = "colleague@example.org";
const SECRET = "SECRET-TOKEN-must-never-appear-0123456789";
const SUPER = "Super Administrator - All Privileges";
const BUILD_VARIABLES = {
  RESTORIA_FALLBACK_SERVER_URL: { value: URL_OF_SITE, is_secret: false },
  RESTORIA_PUBLIC_ORIGIN: { value: `https://${DOMAIN}`, is_secret: false },
};

type Answers = Record<string, unknown>;

/** The route of each path the check reads: an answer, an `Error` to throw, or `null` (not found for `getOrNull`). */
function answerOf(answers: Answers, key: string): unknown {
  return answers[key];
}

function pick(answers: Answers, path: string, routes: ReadonlyArray<readonly [RegExp, string]>): { found: boolean; value: unknown } {
  const route = routes.find(([pattern]) => pattern.test(path));
  if (!route) return { found: false, value: undefined };
  return { found: true, value: answerOf(answers, route[1]) };
}

const CLOUDFLARE_ROUTES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\/workers\/scripts$/, "scripts"],
  [/\/builds\/workers\/[^/]+\/builds/, "builds"],
  [/\/builds\/workers\/[^/]+\/triggers$/, "triggers"],
  [/\/environment_variables$/, "variables"],
  [/\/members$/, "members"],
  [/\/workers\/domains/, "domains"],
];

const GITHUB_ROUTES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\/branches\/main$/, "main"],
  [/\/branches\/restoria-draft$/, "draft"],
  [/\/collaborators/, "collaborators"],
  [/^\/repos\/[^/]+\/[^/]+$/, "repo"],
];

function fakeClient(answers: Answers, routes: ReadonlyArray<readonly [RegExp, string]>, writes: string[]) {
  const read = (path: string, missing: "null" | "throw") => {
    const { found, value } = pick(answers, path, routes);
    if (value instanceof Error) throw value;
    if (!found) throw new Error(`unexpected read ${path}`);
    if (value === null && missing === "throw") throw new Error(`not found ${path}`);
    return value;
  };
  return {
    get: async (path: string) => read(path, "throw"),
    getOrNull: async (path: string) => read(path, "null"),
    getText: async () => null,
    list: async (path: string) => read(path, "throw"),
    send: async (method: string, path: string) => {
      writes.push(`${method} ${path}`);
      throw new Error("a read-only check must never write");
    },
  };
}

interface World {
  cf: Answers;
  gh: Answers;
  input: Omit<VerifyInput, "cf" | "gh" | "fetch">;
  /** What `/admin` answers: a status, or `"network"` for a call that fails. */
  admin: number | "network";
  noCloudflare?: boolean;
  noGithub?: boolean;
}

const GOOD_STATUS: PublishStatus = {
  slug: SLUG,
  badge: "online",
  url: `https://${DOMAIN}`,
  liveSha: SHA_PUBLISHED,
  publishedSha: SHA_PUBLISHED,
  revision: 0,
  publishedRevision: 0,
  building: false,
  failure: null,
  build: null,
  checkedAt: "2026-11-19T10:00:00.000Z",
  test: false,
};
const GOOD_SEO: SeoChecklistResult = { failures: [], warnings: [], pagesChecked: 5 };
const GOOD_CHECKS: HandoverChecks = { https: true, workersDevOff: true, googleTxt: null };

function world(t: TestContext): World {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN, test: false });
  const deploy = readSiteDeploy(SLUG);
  assert.ok(deploy, "the fixture publishes the site once");
  return {
    cf: {
      scripts: [{ id: WORKER, tag: TAG }],
      builds: [{ build_uuid: "build-0", status: "stopped", build_outcome: "success", created_on: "2026-10-03T10:00:00Z", build_trigger_metadata: { commit_hash: SHA_PUBLISHED, branch: "main" } }],
      triggers: [{ trigger_uuid: TRIGGER, trigger_name: "restoria-main", branch_includes: ["main"], repo_connection_uuid: "conn-1", build_token_uuid: "token-1" }],
      variables: BUILD_VARIABLES,
      members: [
        { user: { email: OWNER }, roles: [{ name: SUPER }] },
        { user: { email: DOCTOR }, roles: [{ name: SUPER }] },
        { user: { email: COLLEAGUE }, roles: [{ name: "Administrator" }] },
        { user: { email: "viewer@example.org" }, roles: [{ name: "Administrator Read Only" }] },
      ],
      domains: [{ id: "d-1", hostname: DOMAIN, service: WORKER }],
    },
    gh: {
      repo: { private: true },
      main: { name: "main" },
      draft: { name: "restoria-draft" },
      collaborators: [{ login: "doctor-gh", permissions: { admin: false, maintain: false, push: false, pull: true } }],
    },
    input: {
      slug: SLUG,
      deploy,
      clientFileAccountId: ACCOUNT,
      blockingMissing: 0,
      ownerEmail: OWNER,
      doctorEmail: DOCTOR,
      colleagues: [COLLEAGUE],
      status: GOOD_STATUS,
      checks: GOOD_CHECKS,
      seo: GOOD_SEO,
      checkedAt: "2026-11-19T10:00:00.000Z",
    },
    admin: 404,
  };
}

interface Outcome {
  readonly result: HandoverVerification;
  readonly writes: string[];
  readonly requests: string[];
}

async function check(w: World): Promise<Outcome> {
  const writes: string[] = [];
  const requests: string[] = [];
  const fetchFn: HttpFetch = async (url, init) => {
    requests.push(`${(init.method ?? "GET").toUpperCase()} ${url}`);
    if (w.admin === "network") throw new Error(`network down ${SECRET}`);
    return new Response("", { status: w.admin });
  };
  const cf = w.noCloudflare ? null : (fakeClient(w.cf, CLOUDFLARE_ROUTES, writes) as unknown as CloudflareClient);
  const gh = w.noGithub ? null : (fakeClient(w.gh, GITHUB_ROUTES, writes) as unknown as GithubClient);
  const result = await verifyHandover({ ...w.input, cf, gh, fetch: fetchFn });
  return { result, writes, requests };
}

function stateOf(outcome: Outcome, id: VerifyLineId): string {
  const line = outcome.result.lines.find((candidate) => candidate.id === id);
  assert.ok(line, `the line ${id} exists`);
  return line.state;
}

/** Every line's id, in the order the lines are shown. */
const VERIFY_LINE_IDS: readonly VerifyLineId[] = [
  "online", "seo", "notTest", "missing", "account", "members", "builds", "build", "domain", "workersDev", "https", "repo", "collaborators", "pages", "noindex", "canonical", "admin",
];

function statesOf(outcome: Outcome, ids: readonly VerifyLineId[]): string[] {
  return ids.map((id) => stateOf(outcome, id));
}

test("every line passes on a site that is online, set up and private; the check reads only", async (t) => {
  const outcome = await check(world(t));
  assert.deepEqual(outcome.result.lines.map((line) => line.id), [...VERIFY_LINE_IDS]);
  for (const line of outcome.result.lines) {
    assert.equal(line.state, "pass", `${line.id}: ${line.note}`);
    assert.equal(line.todo, null, line.id);
    assert.ok(line.note.length > 0, line.id);
  }
  assert.equal(verificationPasses(outcome.result), true);
  assert.deepEqual(outcome.writes, [], "no writing call to Cloudflare or GitHub");
  assert.deepEqual(outcome.requests, [`GET https://${DOMAIN}/admin`], "the live site is only asked for /admin, with GET");
  // The lines cover every §0b line a machine can make: 2 to 10.
  assert.deepEqual([...new Set(outcome.result.lines.map((line) => line.item))], [2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

interface FailCase {
  readonly name: string;
  readonly change: (w: World) => void;
  readonly fails: readonly VerifyLineId[];
}

const FAIL_CASES: readonly FailCase[] = [
  { name: "the live site runs another commit than the last publish", change: (w) => (w.input = { ...w.input, status: { ...GOOD_STATUS, liveSha: SHA_NEW } }), fails: ["online"] },
  { name: "the last build failed (badge «Απέτυχε»)", change: (w) => (w.input = { ...w.input, status: { ...GOOD_STATUS, badge: "failed" } }), fails: ["online"] },
  { name: "the SEO checklist found a canonical problem", change: (w) => (w.input = { ...w.input, seo: { ...GOOD_SEO, failures: [{ page: "/el", check: "canonical", detail: "x" }] } }), fails: ["seo", "canonical"] },
  { name: "the last publish was a test publish", change: (w) => (w.input = { ...w.input, deploy: { ...(w.input.deploy as NonNullable<VerifyInput["deploy"]>), test: true } }), fails: ["notTest"] },
  { name: "a publish would stop on red rows", change: (w) => (w.input = { ...w.input, blockingMissing: 3 }), fails: ["missing"] },
  { name: "the card's account is not the client file's", change: (w) => (w.input = { ...w.input, clientFileAccountId: "ffffffffffffffffffffffffffffffff" }), fails: ["account"] },
  { name: "the Owner is only an Administrator", change: (w) => (w.cf.members = [{ user: { email: OWNER }, roles: [{ name: "Administrator" }] }, { user: { email: DOCTOR }, roles: [{ name: SUPER }] }, { user: { email: COLLEAGUE }, roles: [{ name: "Administrator" }] }]), fails: ["members"] },
  { name: "someone unknown is a member", change: (w) => (w.cf.members = [...(w.cf.members as unknown[]), { user: { email: "stranger@example.org" }, roles: [{ name: "Administrator" }] }]), fails: ["members"] },
  { name: "the Worker has no build trigger", change: (w) => (w.cf.triggers = []), fails: ["builds"] },
  { name: "the trigger builds another branch", change: (w) => (w.cf.triggers = [{ trigger_uuid: TRIGGER, trigger_name: "restoria-main", branch_includes: ["other"], repo_connection_uuid: "c", build_token_uuid: "t" }]), fails: ["builds"] },
  { name: "a build variable has the wrong value", change: (w) => (w.cf.variables = { ...BUILD_VARIABLES, RESTORIA_PUBLIC_ORIGIN: { value: "https://old.example", is_secret: false } }), fails: ["builds"] },
  { name: "the newest build failed", change: (w) => (w.cf.builds = [{ build_uuid: "build-0", status: "stopped", build_outcome: "fail", created_on: "2026-10-03T10:00:00Z", build_trigger_metadata: { commit_hash: SHA_PUBLISHED, branch: "main" } }]), fails: ["build"] },
  { name: "the newest build is of another commit", change: (w) => (w.cf.builds = [{ build_uuid: "build-0", status: "stopped", build_outcome: "success", created_on: "2026-10-03T10:00:00Z", build_trigger_metadata: { commit_hash: SHA_NEW, branch: "main" } }]), fails: ["build"] },
  { name: "the domain is not attached to the Worker", change: (w) => (w.cf.domains = []), fails: ["domain"] },
  {
    name: "the site has no domain at all",
    change: (w) => {
      w.input = { ...w.input, deploy: { ...(w.input.deploy as NonNullable<VerifyInput["deploy"]>), domain: null } };
      // The build then names the workers.dev address as its public address.
      w.cf.variables = { ...BUILD_VARIABLES, RESTORIA_PUBLIC_ORIGIN: { value: URL_OF_SITE, is_secret: false } };
    },
    fails: ["domain", "workersDev", "https"],
  },
  { name: "workers.dev is still on", change: (w) => (w.input = { ...w.input, checks: { ...GOOD_CHECKS, workersDevOff: false } }), fails: ["workersDev"] },
  { name: "Always Use HTTPS is off", change: (w) => (w.input = { ...w.input, checks: { ...GOOD_CHECKS, https: false } }), fails: ["https"] },
  { name: "the repository is public", change: (w) => (w.gh.repo = { private: false }), fails: ["repo"] },
  { name: "the repository is gone", change: (w) => (w.gh.repo = null), fails: ["repo"] },
  { name: "the backup branch is missing", change: (w) => (w.gh.draft = null), fails: ["repo"] },
  { name: "a collaborator can write", change: (w) => (w.gh.collaborators = [{ login: "someone", permissions: { push: true, pull: true } }]), fails: ["collaborators"] },
  { name: "a page does not answer", change: (w) => (w.input = { ...w.input, seo: { ...GOOD_SEO, failures: [{ page: "/el/services", check: "fetch", detail: "x" }] } }), fails: ["seo", "pages"] },
  { name: "noindex does not match the setting", change: (w) => (w.input = { ...w.input, seo: { ...GOOD_SEO, failures: [{ page: "/el", check: "noindex-consistency", detail: "x" }] } }), fails: ["seo", "noindex"] },
  { name: "the sitemap uses another host", change: (w) => (w.input = { ...w.input, seo: { ...GOOD_SEO, failures: [{ page: "/el", check: "sitemap", detail: "x" }] } }), fails: ["seo", "canonical"] },
  { name: "/admin answers 200", change: (w) => (w.admin = 200), fails: ["admin"] },
];

for (const scenario of FAIL_CASES) {
  test(`a line fails, with what to do: ${scenario.name}`, async (t) => {
    const w = world(t);
    scenario.change(w);
    const outcome = await check(w);
    for (const line of outcome.result.lines) {
      if (scenario.fails.includes(line.id as VerifyLineId)) {
        assert.equal(line.state, "fail", line.id);
        assert.ok(line.todo && line.todo.length > 0, `${line.id} says what to do`);
      } else {
        assert.notEqual(line.state, "fail", `${line.id} stays as it was`);
      }
    }
    assert.equal(verificationPasses(outcome.result), false);
    assert.deepEqual(outcome.writes, []);
  });
}

test("a missing branch is named by what it holds, with GitHub's name in brackets (UXF2-B5-D review)", async (t) => {
  const w = world(t);
  w.gh.draft = null;
  const line = (await check(w)).result.lines.find((candidate) => candidate.id === "repo");
  assert.equal(line?.note, "Λείπει από το αποθετήριο: το αντίγραφο ασφαλείας (restoria-draft).");
  w.gh.main = null;
  const both = (await check(w)).result.lines.find((candidate) => candidate.id === "repo");
  assert.equal(both?.note, "Λείπει από το αποθετήριο: ο ιστότοπος (main), το αντίγραφο ασφαλείας (restoria-draft).");
});

interface UnreadableCase {
  readonly name: string;
  readonly change: (w: World) => void;
  readonly unreadable: readonly VerifyLineId[];
}

const CLOUDFLARE_LINES: readonly VerifyLineId[] = ["members", "builds", "build", "domain"];
const SITE_LINES: readonly VerifyLineId[] = ["seo", "pages", "noindex", "canonical"];

const UNREADABLE_CASES: readonly UnreadableCase[] = [
  { name: "no key: every Cloudflare line", change: (w) => (w.noCloudflare = true), unreadable: CLOUDFLARE_LINES },
  { name: "no GitHub login: the repository lines", change: (w) => (w.noGithub = true), unreadable: ["repo", "collaborators"] },
  { name: "the status could not be read", change: (w) => (w.input = { ...w.input, status: null }), unreadable: ["online"] },
  { name: "the live site gave no commit", change: (w) => (w.input = { ...w.input, status: { ...GOOD_STATUS, liveSha: null } }), unreadable: ["online"] },
  { name: "the SEO checklist could not run", change: (w) => (w.input = { ...w.input, seo: null }), unreadable: SITE_LINES },
  { name: "the domain checks could not be read", change: (w) => (w.input = { ...w.input, checks: null }), unreadable: ["workersDev", "https"] },
  { name: "the client file has no Account ID", change: (w) => (w.input = { ...w.input, clientFileAccountId: null }), unreadable: ["account"] },
  { name: "the red rows could not be read", change: (w) => (w.input = { ...w.input, blockingMissing: null }), unreadable: ["missing"] },
  { name: "the Doctor's e-mail is not written down", change: (w) => (w.input = { ...w.input, doctorEmail: null }), unreadable: ["members"] },
  { name: "Cloudflare refuses the members (the key lacks the permission)", change: (w) => (w.cf.members = new Error(`403 ${SECRET}`)), unreadable: ["members"] },
  { name: "Cloudflare does not answer the builds", change: (w) => ((w.cf.builds = new Error(`500 ${SECRET}`)), (w.cf.triggers = new Error("500"))), unreadable: ["builds", "build"] },
  { name: "GitHub refuses the collaborators (403)", change: (w) => (w.gh.collaborators = new Error(`403 ${SECRET}`)), unreadable: ["collaborators"] },
  { name: "the live site's /admin cannot be reached", change: (w) => (w.admin = "network"), unreadable: ["admin"] },
];

for (const scenario of UNREADABLE_CASES) {
  test(`a line that cannot be read says so and is never a pass: ${scenario.name}`, async (t) => {
    const w = world(t);
    scenario.change(w);
    const outcome = await check(w);
    for (const id of scenario.unreadable) {
      const line = outcome.result.lines.find((candidate) => candidate.id === id);
      assert.equal(line?.state, "unreadable", id);
      assert.ok(line?.todo && line.todo.length > 0, `${id} says what to do`);
    }
    assert.equal(verificationPasses(outcome.result), false, "one unread line keeps the step open");
    assert.deepEqual(outcome.writes, []);
    assert.equal(JSON.stringify(outcome.result).includes(SECRET), false, "no provider text or secret in a line");
  });
}

test("a site that was never published: every line but the local ones cannot be read, none passes", async (t) => {
  const w = world(t);
  w.input = { ...w.input, deploy: null, status: null, checks: null, seo: null };
  const outcome = await check(w);
  assert.equal(stateOf(outcome, "missing"), "pass");
  for (const line of outcome.result.lines.filter((candidate) => candidate.id !== "missing")) assert.equal(line.state, "unreadable", line.id);
  assert.deepEqual(statesOf(outcome, ["online", "repo", "admin"]), ["unreadable", "unreadable", "unreadable"]);
  assert.equal(verificationPasses(outcome.result), false);
  assert.deepEqual(outcome.requests, [], "nothing is asked of a site that has no address");
});

test("the result holds no key or token even when the clients' own errors name one", async (t) => {
  const w = world(t);
  w.cf = { ...w.cf, members: new Error(`token ${SECRET}`), domains: new Error(`token ${SECRET}`), builds: new Error(SECRET), triggers: new Error(SECRET) };
  w.gh = { ...w.gh, repo: new Error(`Bearer ${SECRET}`), collaborators: new Error(SECRET) };
  w.admin = "network";
  const outcome = await check(w);
  assert.equal(JSON.stringify(outcome.result).includes(SECRET), false);
  assert.equal(verificationPasses(outcome.result), false);
});

test("on a colleague's editor the key holder is judged as the Administrator he is, not as Super Administrator", async (t) => {
  const w = world(t);
  w.input = { ...w.input, ownerEmail: COLLEAGUE };
  w.cf.members = [
    { user: { email: DOCTOR }, roles: [{ name: SUPER }] },
    { user: { email: COLLEAGUE }, roles: [{ name: "Administrator" }] },
    { user: { email: "viewer@example.org" }, roles: [{ name: "Administrator Read Only" }] },
  ];
  assert.equal(stateOf(await check(w), "members"), "pass");
});

test("with unpublished changes a finding of the live pages tells to publish first; otherwise it does not", async (t) => {
  const publishFirst = "δημοσιεύστε πρώτα";
  const failing: SeoChecklistResult = {
    ...GOOD_SEO,
    failures: [
      { page: "/el", check: "canonical", detail: "x" },
      { page: "/el", check: "noindex-consistency", detail: "x" },
      { page: "/el/a", check: "fetch", detail: "x" },
    ],
  };
  const todosOf = (outcome: Outcome) => (["seo", "pages", "noindex", "canonical"] as const).map((id) => outcome.result.lines.find((line) => line.id === id)?.todo ?? "");
  const base = world(t);
  const unpublished = await check({ ...base, input: { ...base.input, seo: failing, status: { ...GOOD_STATUS, badge: "unpublished_changes" } } });
  assert.deepEqual(statesOf(unpublished, ["seo", "pages", "noindex", "canonical"]), ["fail", "fail", "fail", "fail"]);
  for (const todo of todosOf(unpublished)) assert.ok(todo.includes(publishFirst), todo);
  const online = await check({ ...base, input: { ...base.input, seo: failing } });
  for (const todo of todosOf(online)) assert.equal(todo.includes(publishFirst), false, todo);
});

test("readHandoverVerification sends only GET calls and puts no key or token in its result", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN });
  const fakeKey = "cf-FAKE-handover-key-0123456789abcdefXYZ";
  savePlainSecrets({ cloudflareApiToken: fakeKey, githubOrg: "RestoriaTest03Oct", expectedGithubLogin: GITHUB_LOGIN, cloudflareEmail: OWNER });
  const methods: string[] = [];
  const recordingFetch: HttpFetch = async (_url, init) => {
    methods.push((init.method ?? "GET").toUpperCase());
    return new Response(JSON.stringify({ success: true, result: [], errors: [], messages: [] }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const result = await readHandoverVerification(SLUG, deps(recordingFetch, fakeGit().run));
  assert.ok(methods.length > 0, "the check asked the providers and the site");
  assert.deepEqual([...new Set(methods)], ["GET"]);
  const text = JSON.stringify(result);
  for (const secret of [fakeKey, GH_TOKEN]) assert.equal(text.includes(secret), false);
  const actions = readAudit(SLUG).map((entry) => entry.action);
  assert.ok(actions.includes("site GET /admin for «Έλεγχος παράδοσης»"), "the /admin read is logged");
  assert.ok(actions.includes("site GET pages for «Έλεγχος παράδοσης»"), "the page reads are logged under the check's own name");
});

test("the guide step «Έλεγχος παράδοσης» ticks only when every line passes", async (t) => {
  const facts: HandoverFacts = {
    provisioned: true,
    accountId: ACCOUNT,
    url: URL_OF_SITE,
    test: false,
    attachedDomain: DOMAIN,
    plannedDomain: DOMAIN,
    fromPreset: false,
    unfilled: [],
    noindex: false,
    legalDetails: true,
  };
  const stepOf = (verification: HandoverVerification | null) => handoverSteps(facts, "online", GOOD_CHECKS, verification).find((step) => step.id === VERIFY_STEP_ID);
  const base = world(t);
  const good = await check(base);
  assert.equal(stepOf(null)?.state, "automatic", "not run yet: it waits");
  assert.equal(stepOf(good.result)?.state, "done");
  const publicRepo = await check({ ...base, gh: { ...base.gh, repo: { private: false } } });
  assert.equal(stepOf(publicRepo.result)?.state, "needs_you", "a failed line needs the Owner");
  const noKey = await check({ ...base, noCloudflare: true });
  assert.equal(stepOf(noKey.result)?.state, "automatic", "an unreadable line waits and never ticks");
  assert.equal(stepOf(good.result)?.checked, true);
});

test("UXF-18 re-review F3: the GitHub lines keep the token failure's own command, on the first line only", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN });
  savePlainSecrets({ cloudflareApiToken: "cf-FAKE-handover-key-0123456789abcdefXYZ", githubOrg: "RestoriaTest03Oct", expectedGithubLogin: GITHUB_LOGIN, cloudflareEmail: OWNER });
  const noAnswer: HttpFetch = async () => new Response(JSON.stringify({ success: true, result: [], errors: [], messages: [] }), { status: 200, headers: { "content-type": "application/json" } });
  const ghAnswering = (exitCode: number) => async (command: Parameters<ReturnType<typeof fakeGit>["run"]>[0]) =>
    command.command === "gh" ? { stdout: "", stderr: exitCode === 127 ? "spawn gh ENOENT" : "no oauth token found", exitCode, timedOut: false } : fakeGit().run(command);
  for (const [exitCode, command] of [[127, GH_INSTALL], [1, GH_LOGIN]] as const) {
    const result = await readHandoverVerification(SLUG, deps(noAnswer, ghAnswering(exitCode)));
    const lines = result.lines.filter((line) => line.id === "repo" || line.id === "collaborators");
    assert.deepEqual(
      lines.map((line) => line.technician),
      [command, undefined],
      `exit ${exitCode}`,
    );
  }
});

// ——— UXF2-B8-C: states in words, no raw word, no code in an Owner line (B8-10, B8-15, B8-28) ———

function buildOf(status: string, outcome?: string): Answers["builds"] {
  return [{ build_uuid: "build-0", status, build_outcome: outcome ?? null, created_on: "2026-10-03T10:00:00Z", build_trigger_metadata: { commit_hash: SHA_PUBLISHED, branch: "main" } }];
}

const BUILD_STATE_CASES: ReadonlyArray<{ readonly name: string; readonly builds: Answers["builds"]; readonly state: "unreadable" | "fail"; readonly note: string; readonly waits: boolean }> = [
  { name: "queued", builds: buildOf("queued"), state: "unreadable", note: "Η τελευταία κατασκευή είναι ακόμη σε αναμονή.", waits: true },
  { name: "running", builds: buildOf("running"), state: "unreadable", note: "Η τελευταία κατασκευή δεν έχει τελειώσει ακόμη.", waits: true },
  { name: "failed", builds: buildOf("stopped", "fail"), state: "fail", note: "Η τελευταία κατασκευή απέτυχε.", waits: false },
  { name: "cancelled", builds: buildOf("stopped", "cancelled"), state: "fail", note: "Η τελευταία κατασκευή ακυρώθηκε.", waits: false },
  { name: "unknown", builds: buildOf("something-new"), state: "fail", note: "Η κατάσταση της τελευταίας κατασκευής δεν είναι γνωστή.", waits: false },
];

for (const scenario of BUILD_STATE_CASES) {
  test(`UXF2-B8-C B8-10: a ${scenario.name} build is told in words, and a running one waits instead of asking for a new build`, async (t) => {
    const w = world(t);
    w.cf.builds = scenario.builds;
    const line = (await check(w)).result.lines.find((candidate) => candidate.id === "build");
    assert.equal(line?.state, scenario.state);
    assert.equal(line?.note, scenario.note);
    assert.equal(line?.note.includes("κατάσταση:"), false, "no raw state word");
    assert.equal(line?.todo?.includes("Νέα κατασκευή") ?? false, !scenario.waits, "only a build that is over asks for a new one");
    if (scenario.waits) assert.equal(line?.todo, "Περιμένετε λίγα λεπτά και ξανατρέξτε τον έλεγχο.");
  });
}

test("UXF2-B8-C B8-28 and B8-15: no Owner line holds a 7-character version code or the file name /build-info.json, and the Google check has its plain name", async (t) => {
  const SHORT_SHA = /\b[0-9a-f]{7}\b/;
  const passing = await check(world(t));
  const noAnswer = world(t);
  noAnswer.input = { ...noAnswer.input, status: { ...GOOD_STATUS, liveSha: null } };
  const failing = world(t);
  failing.input = { ...failing.input, seo: { ...GOOD_SEO, failures: [{ page: "/el", check: "canonical", detail: "x" }] } };
  const failingOutcome = await check(failing);
  const lines = [...passing.result.lines, ...(await check(noAnswer)).result.lines, ...failingOutcome.result.lines];
  for (const line of lines) {
    for (const text of [line.label, line.note, line.todo ?? ""]) {
      assert.equal(SHORT_SHA.test(text), false, `${line.id}: ${text}`);
      assert.equal(text.includes("build-info"), false, `${line.id}: ${text}`);
      assert.equal(text.includes("SEO"), false, `${line.id}: ${text}`);
      // Review R1: the English twin says the same (texts without placeholders are their own key).
      const english = ENGLISH[text] ?? "";
      assert.equal(SHORT_SHA.test(english) || english.includes("build-info"), false, `${line.id}: ${english}`);
    }
  }
  assert.equal(ENGLISH["Ο ιστότοπος δεν απάντησε με την έκδοσή του."], "The site did not answer with its version.");
  assert.equal(passing.result.lines.find((line) => line.id === "online")?.note, "Δημοσιευμένος· οι επισκέπτες βλέπουν την τελευταία δημοσίευση.");
  assert.equal(passing.result.lines.find((line) => line.id === "build")?.note, "Η τελευταία κατασκευή πέτυχε για την τελευταία δημοσίευση.");
  assert.equal(passing.result.lines.find((line) => line.id === "seo")?.label, "Ο έλεγχος για το Google της τελευταίας δημοσίευσης πέρασε");
  assert.equal(failingOutcome.result.lines.find((line) => line.id === "seo")?.note, "1 ευρήματα στον έλεγχο για το Google.");
});
