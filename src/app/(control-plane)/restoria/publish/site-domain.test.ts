import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { PUBLIC_ORIGIN_VARIABLE } from "@/lib/build-variables";
import { SiteError } from "../lib/site-error";
import { readSite, readSiteDeploy, saveSiteContent, updateSiteDeploy } from "../lib/sites";
import { ACCOUNT, deps, fakeFetch, fakeGit, gitSubcommand, operationsWorkspace, provisionedSite, SHA_NEW, SHA_PUBLISHED, SLUG, TAG, WORKER, type FakeRoute, type RecordedCall } from "./operations-fixture";
import { readAudit } from "./audit";
import { rebuildSite } from "./site-publish";
import { GOOGLE_NOT_VISIBLE_YET, GOOGLE_VISIBLE, HTTPS_BY_HAND } from "./domain-finish";
import { GOOGLE_CODE_INVALID } from "../lib/google-verification";
import type { PublishCommandRunner } from "./run-command";
import {
  adoptIdentityDomain,
  connectSiteDomain,
  DOMAIN_ACTIVE_SENTENCE,
  DOMAIN_ERROR_SENTENCE,
  DOMAIN_HAS_EMAIL,
  DOMAIN_PENDING_SENTENCE,
  DOMAIN_WILL_CONNECT_SENTENCE,
  IDENTITY_DOMAIN_CHANGED,
  IDENTITY_DOMAIN_NOT_SAVED,
  normalizeDomain,
  parseDomainRequest,
  PUBLIC_DNS_UNREAD,
  WWW_RECORD_IN_THE_WAY,
  WWW_REDIRECT_WAITS,
} from "./site-domain";
import { ui } from "@/lib/ui-text";
import { WWW_REDIRECT_REF, wwwRedirectRule } from "./www-redirect";
import type { OperationPlan, OperationResponse, StepReport } from "./types";

/** «Σύνδεση τομέα…» (plan 39 task 2b) against a fake Cloudflare that keeps the account's zones and the Worker's domains. */

const DOMAIN = "dr-dokimi.gr";
const ZONE_ID = "zone-0001";
const NAME_SERVERS = ["ana.ns.cloudflare.com", "bob.ns.cloudflare.com"];
/** A Google Search Console code as Google gives it. */
const GOOGLE_CODE = "google-site-verification=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";
/** The engine's reference file, as a new site's repository holds it (no workers_dev line). */
const REFERENCE_WRANGLER = readFileSync(join(process.cwd(), "wrangler.jsonc"), "utf8");

interface FakeAccount {
  zones: Array<{ id: string; name: string; status: string; name_servers: string[] }>;
  domains: Array<{ id: string; hostname: string; service: string }>;
  variables: Record<string, string>;
  builds: number;
  /** `POST /zones` answers this refusal instead of creating the zone. */
  refuseZone?: boolean;
  /** The zone's DNS records. */
  records?: Array<Record<string, unknown>>;
  /** What the public resolver answers, by `"<name> <type>"`; `resolverDown` answers 503 to every query. */
  publicDns?: Record<string, Array<{ type: number; data: string }>>;
  resolverDown?: boolean;
  /** The zone's Single Redirect ruleset; absent = none yet (the entry point answers 404). */
  redirects?: { id: string; rules: Array<Record<string, unknown>> };
  /** The zone's «Always Use HTTPS» (absent = off); `refuseSettings`: the key lacks «Zone Settings: Edit». */
  alwaysHttps?: "on" | "off";
  refuseSettings?: boolean;
  /** The Worker's workers.dev and preview addresses (absent = both on, as a new Worker has them). */
  subdomain?: { enabled: boolean; previews_enabled: boolean };
}

/** Cloudflare's refusal of a call the key has no permission for. */
function notAllowed(): Response {
  const body = { success: false, errors: [{ code: 10000, message: "Authentication error" }], messages: [], result: null };
  return new Response(JSON.stringify(body), { status: 403, headers: { "content-type": "application/json" } });
}

/** Cloudflare's 404 envelope for a phase without an entry point ruleset. */
function notFound(): Response {
  const body = { success: false, errors: [{ code: 7003, message: "Could not find entrypoint ruleset" }], messages: [], result: null };
  return new Response(JSON.stringify(body), { status: 404, headers: { "content-type": "application/json" } });
}

/** The DNS-over-HTTPS JSON answer for the query in `call.url`. */
function resolverAnswer(state: FakeAccount, call: RecordedCall): Response {
  if (state.resolverDown) return new Response("unavailable", { status: 503 });
  const query = new URL(call.url).searchParams;
  const answer = state.publicDns?.[`${query.get("name")} ${query.get("type")}`] ?? [];
  return new Response(JSON.stringify({ Status: 0, Answer: answer }), { headers: { "content-type": "application/dns-json" } });
}

function routes(state: FakeAccount): FakeRoute[] {
  return [
    ["GET", /^\/dns-query$/, (call: RecordedCall) => resolverAnswer(state, call)],
    ["GET", /^\/zones\/[^/]+\/settings\/always_use_https$/, () => (state.refuseSettings ? notAllowed() : { id: "always_use_https", value: state.alwaysHttps ?? "off" })],
    [
      "PATCH",
      /^\/zones\/[^/]+\/settings\/always_use_https$/,
      (call: RecordedCall) => {
        state.alwaysHttps = (call.body as { value: "on" | "off" }).value;
        return { id: "always_use_https", value: state.alwaysHttps };
      },
    ],
    ["GET", /\/workers\/scripts\/[^/]+\/subdomain$/, () => state.subdomain ?? { enabled: true, previews_enabled: true }],
    [
      "POST",
      /\/workers\/scripts\/[^/]+\/subdomain$/,
      (call: RecordedCall) => {
        state.subdomain = call.body as { enabled: boolean; previews_enabled: boolean };
        return state.subdomain;
      },
    ],
    ["GET", /^\/zones\/[^/]+\/dns_records$/, () => state.records ?? []],
    [
      "POST",
      /^\/zones\/[^/]+\/dns_records$/,
      (call: RecordedCall) => {
        const record = { id: `rec-${(state.records ?? []).length + 1}`, ...(call.body as Record<string, unknown>) };
        state.records = [...(state.records ?? []), record];
        return record;
      },
    ],
    ["GET", /^\/zones$/, () => state.zones],
    [
      "POST",
      /^\/zones$/,
      (call: RecordedCall) => {
        if (state.refuseZone) {
          const refusal = { success: false, errors: [{ code: 1061, message: "This zone is already registered." }], messages: [], result: null };
          return new Response(JSON.stringify(refusal), { status: 400, headers: { "content-type": "application/json" } });
        }
        const zone = { id: ZONE_ID, name: (call.body as { name: string }).name, status: "pending", name_servers: NAME_SERVERS };
        state.zones.push(zone);
        return zone;
      },
    ],
    ["GET", /\/workers\/domains$/, () => state.domains],
    [
      "PUT",
      /\/workers\/domains$/,
      (call: RecordedCall) => {
        const body = call.body as { hostname: string; service: string };
        state.domains.push({ id: `dom-${state.domains.length + 1}`, hostname: body.hostname, service: body.service });
        return body;
      },
    ],
    ["GET", /^\/zones\/[^/]+\/rulesets\/phases\/http_request_dynamic_redirect\/entrypoint$/, () => state.redirects ?? notFound()],
    [
      "POST",
      /^\/zones\/[^/]+\/rulesets$/,
      (call: RecordedCall) => {
        state.redirects = { id: "ruleset-1", rules: (call.body as { rules: Array<Record<string, unknown>> }).rules };
        return state.redirects;
      },
    ],
    [
      "POST",
      /^\/zones\/[^/]+\/rulesets\/[^/]+\/rules$/,
      (call: RecordedCall) => {
        state.redirects?.rules.push(call.body as Record<string, unknown>);
        return state.redirects;
      },
    ],
    [
      "GET",
      /\/builds\/triggers\/[^/]+\/environment_variables$/,
      () => Object.fromEntries(Object.entries(state.variables).map(([key, value]) => [key, { value, is_secret: false }])),
    ],
    [
      "PATCH",
      /\/builds\/triggers\/[^/]+\/environment_variables$/,
      (call: RecordedCall) => {
        for (const [key, value] of Object.entries(call.body as Record<string, { value: string }>)) state.variables[key] = value.value;
        return {};
      },
    ],
    [
      "POST",
      /\/builds\/triggers\/[^/]+\/builds$/,
      () => {
        state.builds += 1;
        return { build_uuid: "build-new" };
      },
    ],
  ];
}

function activeZone() {
  return { id: ZONE_ID, name: DOMAIN, status: "active", name_servers: NAME_SERVERS };
}

function setUp(state: FakeAccount, run: PublishCommandRunner = fakeGit().run, githubLogin?: string) {
  const http = fakeFetch(routes(state), null, githubLogin);
  return { deps: deps(http.fetch, run), calls: http.calls };
}

/** The site's working copy with the engine's reference `wrangler.jsonc` (or `text`); its path. */
function siteWrangler(workspace: { repos: string }, text: string = REFERENCE_WRANGLER): string {
  const file = join(workspace.repos, SLUG, "wrangler.jsonc");
  writeFileSync(file, text);
  return file;
}

/** `fakeGit`, but `git status --porcelain` names `wrangler.jsonc` as changed, so the commit is pushed. */
function gitWithChange(): { run: PublishCommandRunner; pushes: () => number } {
  const git = fakeGit();
  const run: PublishCommandRunner = async (command) => {
    const { name } = gitSubcommand(command.args);
    if (command.command === "git" && name === "status") return { stdout: " M wrangler.jsonc\n", stderr: "", exitCode: 0, timedOut: false };
    return git.run(command);
  };
  return { run, pushes: () => git.commands.filter((command) => gitSubcommand(command.args).name === "push").length };
}

function planOf(answer: OperationResponse): OperationPlan {
  assert.equal(answer.kind, "plan");
  return (answer as { plan: OperationPlan }).plan;
}

function states(steps: readonly StepReport[]): Record<string, string> {
  return Object.fromEntries(steps.map((step) => [step.id, step.state]));
}

function writes(calls: readonly RecordedCall[]): string[] {
  return calls.filter((call) => call.method !== "GET").map((call) => `${call.method} ${call.path}`);
}

test("normalizeDomain: an address as typed becomes the bare domain; anything else is refused by the request", () => {
  assert.equal(normalizeDomain(" https://www.Dr-Dokimi.GR/el "), DOMAIN);
  assert.equal(normalizeDomain("dr-dokimi.gr"), DOMAIN);
  assert.match(normalizeDomain("γιατρός.ελ") ?? "", /^xn--.+\.xn--qxam$/);
  assert.equal(normalizeDomain("dokimi"), null);
  assert.equal(normalizeDomain("dr dokimi.gr"), null);
  assert.deepEqual(parseDomainRequest({ domain: "www.dr-dokimi.gr" }).domain, DOMAIN);
  assert.equal(parseDomainRequest({}).domain, undefined);
  assert.throws(() => parseDomainRequest({ domain: "dokimi" }), (err: unknown) => err instanceof SiteError && err.details.field === "domain");
});

test("parseDomainRequest: the Google code as Google gives it, the code alone, or nothing; anything else names its field", () => {
  const code = GOOGLE_CODE.slice("google-site-verification=".length);
  assert.equal(parseDomainRequest({ googleVerification: ` ${GOOGLE_CODE} ` }).googleVerification, GOOGLE_CODE);
  assert.equal(parseDomainRequest({ googleVerification: `"${GOOGLE_CODE}"` }).googleVerification, GOOGLE_CODE);
  assert.equal(parseDomainRequest({ googleVerification: code }).googleVerification, GOOGLE_CODE);
  assert.equal(parseDomainRequest({ googleVerification: "" }).googleVerification, undefined);
  const refused = (value: unknown) => () => parseDomainRequest({ googleVerification: value });
  for (const value of ["abc", "google-site-verification=has space in it", 42]) {
    assert.throws(refused(value), (err: unknown) => err instanceof SiteError && err.details.field === "googleVerification" && err.message === GOOGLE_CODE_INVALID);
  }
});

/** Every step of an active zone's plan, in order, all to do. */
const ALL_TO_DO = { D1: "exists", D2: "exists", D3: "will_create", W1: "will_create", W2: "will_create", D4: "will_create", D6: "will_create", D7: "will_create", D8: "will_create", D5: "will_create" };

test("a domain bought in the site's account: attach, addresses, HTTPS, workers.dev off and a new build after one confirmation", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const wrangler = siteWrangler(workspace);
  const state: FakeAccount = { zones: [activeZone()], domains: [], variables: {}, builds: 0 };
  const fake = setUp(state);
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.deepEqual(states(plan.steps), ALL_TO_DO);
  assert.deepEqual(Object.keys(states(plan.steps)), Object.keys(ALL_TO_DO), "HTTPS and workers.dev before the build");
  assert.deepEqual(plan.warnings, [DOMAIN_WILL_CONNECT_SENTENCE], "the plan says «θα συνδεθεί», not «είναι συνδεδεμένος»");
  assert.deepEqual(writes(fake.calls), [], "the plan is GET calls only");

  const done = await connectSiteDomain(SLUG, { domain: DOMAIN, confirm: true, planHash: plan.planHash }, fake.deps);
  assert.equal(done.kind, "done");
  assert.deepEqual(state.domains, [
    { id: "dom-1", hostname: DOMAIN, service: WORKER },
    { id: "dom-2", hostname: `www.${DOMAIN}`, service: WORKER },
  ]);
  const attach = fake.calls.find((call) => call.method === "PUT");
  assert.deepEqual(attach?.body, { hostname: DOMAIN, zone_id: ZONE_ID, service: WORKER, environment: "production" });
  assert.equal(attach?.path, `/accounts/${ACCOUNT}/workers/domains`);
  // www: a new redirect ruleset with one permanent rule to the same path on the bare domain.
  const ruleset = fake.calls.find((call) => call.method === "POST" && call.path === `/zones/${ZONE_ID}/rulesets`);
  assert.deepEqual(ruleset?.body, { name: "Restoria redirects", kind: "zone", phase: "http_request_dynamic_redirect", rules: [wwwRedirectRule(DOMAIN)] });
  assert.deepEqual(wwwRedirectRule(DOMAIN).action_parameters.from_value, {
    status_code: 301,
    target_url: { expression: `concat("https://${DOMAIN}", http.request.uri.path)` },
    preserve_query_string: true,
  });
  assert.equal(wwwRedirectRule(DOMAIN).expression, `(http.host eq "www.${DOMAIN}")`);
  assert.equal(state.variables[PUBLIC_ORIGIN_VARIABLE], `https://${DOMAIN}`);
  assert.equal(state.builds, 1, "nothing was pushed (the fake copy had no change to commit), so D5 builds");
  assert.equal(readSiteDeploy(SLUG)?.domain, DOMAIN);
  assert.ok(done.kind === "done");
  assert.deepEqual(done.warnings, [DOMAIN_ACTIVE_SENTENCE]);
  // Plan 62 (item 17): Always Use HTTPS on, workers.dev and previews off now and in every later deploy.
  assert.equal(state.alwaysHttps, "on");
  assert.deepEqual(state.subdomain, { enabled: false, previews_enabled: false });
  const written = readFileSync(wrangler, "utf8");
  assert.match(written, /"workers_dev": false,/);
  assert.match(written, /"preview_urls": false,/);
  assert.equal(written.replace(/^[^\n]*(workers_dev|preview_urls|plan 62\))[^\n]*\n/gm, ""), REFERENCE_WRANGLER, "only those lines are added");

  // Again: nothing left to do.
  const again = planOf(await connectSiteDomain(SLUG, {}, fake.deps));
  assert.deepEqual(states(again.steps), Object.fromEntries(Object.keys(ALL_TO_DO).map((id) => [id, "exists"])));
  assert.deepEqual(again.warnings, [DOMAIN_ACTIVE_SENTENCE]);
});

test("D8 pushes the wrangler.jsonc change; that push builds, so D5 starts no second build", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  siteWrangler(workspace);
  const git = gitWithChange();
  const state: FakeAccount = { zones: [activeZone()], domains: [], variables: {}, builds: 0, alwaysHttps: "on", subdomain: { enabled: false, previews_enabled: false } };
  const fake = setUp(state, git.run);
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.deepEqual([states(plan.steps).D6, states(plan.steps).D7, states(plan.steps).D8], ["exists", "exists", "will_create"]);
  await connectSiteDomain(SLUG, { domain: DOMAIN, confirm: true, planHash: plan.planHash }, fake.deps);
  assert.equal(git.pushes(), 1);
  assert.equal(state.builds, 0);
});

test("RS-SCALE-06: with the working copy released after a finished publish, D8 is read from GitHub (the copy is cloned), not shown as still to do", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const copy = join(workspace.repos, SLUG);
  rmSync(copy, { recursive: true, force: true });
  const git = fakeGit();
  const cloned: string[] = [];
  const run: PublishCommandRunner = async (command) => {
    if (command.command === "git" && gitSubcommand(command.args).name === "clone") {
      cloned.push(command.args.join(" "));
      mkdirSync(join(copy, ".git"), { recursive: true });
      writeFileSync(join(copy, "wrangler.jsonc"), '{ "workers_dev": false, "preview_urls": false }\n');
      return { stdout: "", stderr: "", exitCode: 0, timedOut: false };
    }
    return git.run(command);
  };
  const state: FakeAccount = { zones: [activeZone()], domains: [], variables: {}, builds: 0, alwaysHttps: "on", subdomain: { enabled: false, previews_enabled: false } };
  const fake = setUp(state, run);
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.equal(states(plan.steps).D8, "exists");
  assert.equal(cloned.length, 1, "one clone of the site repository");
  assert.deepEqual(writes(fake.calls), [], "the plan is still GET calls only");
});

/** A site whose zone is active with HTTPS and workers.dev done, so D8 (the push) is the finishing step that has work. */
async function planD8Run(workspace: { repos: string }, options: { login?: string; lastPublished?: string } = {}) {
  siteWrangler(workspace);
  if (options.lastPublished) updateSiteDeploy(SLUG, { github: { lastPublishedSha: options.lastPublished } });
  const git = gitWithChange();
  const state: FakeAccount = { zones: [activeZone()], domains: [], variables: {}, builds: 0, alwaysHttps: "on", subdomain: { enabled: false, previews_enabled: false } };
  const fake = setUp(state, git.run, options.login);
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  return { state, git, fake, confirm: () => connectSiteDomain(SLUG, { domain: DOMAIN, confirm: true, planHash: plan.planHash }, fake.deps) };
}

/** «Νέα κατασκευή»'s Cloudflare (the Worker, its last build finished) and a `git` whose `main` is `remoteSha`. */
function rebuildAt(remoteSha: string) {
  const build = { build_uuid: "build-1", status: "stopped", build_outcome: "success", created_on: "2026-10-03T10:00:00Z" };
  const rebuildRoutes: FakeRoute[] = [
    ["GET", /\/workers\/scripts$/, () => [{ id: WORKER, tag: TAG }]],
    ["GET", new RegExp(`/builds/workers/${TAG}/builds$`), () => [build]],
    ["POST", /\/builds\/triggers\/[^/]+\/builds$/, () => ({ build_uuid: "build-2", status: "queued", build_outcome: null, created_on: "2026-10-03T12:00:00Z" })],
  ];
  const http = fakeFetch(rebuildRoutes);
  return { deps: deps(http.fetch, fakeGit({ remoteSha }).run), calls: http.calls };
}

test("CP-PUBLISH-01: D8's push is recorded as the last publish, so the row's retry and the publish window's «Νέα κατασκευή» use it, not the commit before it", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const run = await planD8Run(workspace);
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_PUBLISHED);
  await run.confirm();
  assert.equal(run.git.pushes(), 1);
  const github = readSiteDeploy(SLUG)?.github;
  assert.equal(github?.lastPublishedSha, SHA_NEW, "the pushed commit is now the last publish");
  assert.equal(github?.lastPublishedAt, "2026-10-03T12:00:00.000Z");

  // The consumer: main is the pushed commit now. «Νέα κατασκευή» accepts it and builds it, not the older one.
  const again = rebuildAt(SHA_NEW);
  const done = await rebuildSite(SLUG, again.deps);
  assert.equal(done.kind, "done");
  assert.deepEqual(again.calls.find((call) => call.method === "POST")?.body, { branch: "main", commit_hash: SHA_NEW });
});

test("CP-PUBLISH-01: D8 leaves the record alone when main was not the last publish from here (someone else published)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const elsewhere = "9999999999999999999999999999999999999999";
  const run = await planD8Run(workspace, { lastPublished: elsewhere });
  await run.confirm();
  assert.equal(run.git.pushes(), 1);
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, elsewhere, "«Λήψη αλλαγών» must still be offered");
});

test("CP-PUBLISH-02: D8 pushes only as the settings' GitHub login, and its git commands are in the audit log", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const wrong = await planD8Run(workspace, { login: "a-personal-account" });
  await assert.rejects(wrong.confirm(), (err: unknown) => err instanceof SiteError && err.code === "provider_auth");
  assert.equal(wrong.git.pushes(), 0, "nothing was pushed under another account");
  assert.equal(readSiteDeploy(SLUG)?.github?.lastPublishedSha, SHA_PUBLISHED);
  assert.ok(readAudit(SLUG, 100).some((line) => line.operation === "domain" && line.action.startsWith("git ")), "D8's git commands are logged");

  const right = await planD8Run(workspace);
  await right.confirm();
  assert.equal(right.git.pushes(), 1);
  assert.ok(readAudit(SLUG, 200).some((line) => line.operation === "domain" && line.action.includes(" push ")), "the push is in the audit log");
});

test("CP-PUBLISH-03: «Σύνδεση τομέα…» on a site taken offline is refused before any call; it would attach the domain again", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  updateSiteDeploy(SLUG, { offline: true });
  const fake = setUp({ zones: [activeZone()], domains: [], variables: {}, builds: 0 });
  await assert.rejects(connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps), (err: unknown) => err instanceof SiteError && err.code === "offline");
  assert.equal(fake.calls.length, 0);
});

test("CP-PUBLISH-12: the resolver's answers are not in the plan's hash: Google becoming visible between the dry run and «Σύνδεση» does not answer plan_changed", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  siteWrangler(workspace);
  const records = [{ id: "rec-1", type: "TXT", name: DOMAIN, content: GOOGLE_CODE }];
  const state: FakeAccount = { zones: [activeZone()], domains: [], variables: {}, builds: 0, records };
  const fake = setUp(state);
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN, googleVerification: GOOGLE_CODE }, fake.deps));
  assert.ok(plan.warnings.includes(GOOGLE_NOT_VISIBLE_YET), "the dry run still says it");

  // The TXT reaches the public resolver before «Σύνδεση».
  state.publicDns = { [`${DOMAIN} TXT`]: [{ type: 16, data: `"${GOOGLE_CODE}"` }] };
  const done = await connectSiteDomain(SLUG, { domain: DOMAIN, googleVerification: GOOGLE_CODE, confirm: true, planHash: plan.planHash }, fake.deps);
  assert.ok(done.kind === "done");
  assert.ok(done.warnings.includes(GOOGLE_VISIBLE), "the result says what the resolver answers now");
});

test("CP-PUBLISH-12: a pending zone's resolver flake (records unread) is shown but not hashed", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const state: FakeAccount = { zones: [], domains: [], variables: {}, builds: 0, resolverDown: true };
  const fake = setUp(state);
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.ok(plan.warnings.includes(PUBLIC_DNS_UNREAD));
  state.resolverDown = false;
  const done = await connectSiteDomain(SLUG, { domain: DOMAIN, confirm: true, planHash: plan.planHash }, fake.deps);
  assert.equal(done.kind, "done");
});

test("a key without «Zone Settings: Edit» does not block the domain: D6 asks for the permission or the switch by hand", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  siteWrangler(workspace);
  const fake = setUp({ zones: [activeZone()], domains: [], variables: {}, builds: 0, refuseSettings: true });
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  const https = plan.steps.find((step) => step.id === "D6");
  assert.equal(https?.state, "needs_you");
  assert.ok(https?.manual?.instructions.includes("«Zone Settings: Edit»"));
  assert.ok(https?.manual?.instructions.endsWith(HTTPS_BY_HAND));
  assert.equal(states(plan.steps).D3, "will_create", "the rest still runs");
});

test("Google verification: the TXT record goes into the zone (pending too), then the public resolver confirms it", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const state: FakeAccount = { zones: [], domains: [], variables: {}, builds: 0 };
  const fake = setUp(state);
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN, googleVerification: GOOGLE_CODE }, fake.deps));
  assert.deepEqual(plan.steps.slice(0, 2).map((step) => `${step.id} ${step.state}`), ["D1 will_create", "G1 will_create"]);
  assert.equal(plan.steps[1].detail, `TXT ${DOMAIN} → ${GOOGLE_CODE}`);

  const done = await connectSiteDomain(SLUG, { domain: DOMAIN, googleVerification: GOOGLE_CODE, confirm: true, planHash: plan.planHash }, fake.deps);
  assert.ok(done.kind === "done");
  const txt = fake.calls.find((call) => call.method === "POST" && (call.body as { type?: string }).type === "TXT");
  assert.deepEqual(txt?.body, { type: "TXT", name: DOMAIN, content: GOOGLE_CODE, ttl: 1, proxied: false });
  assert.ok(done.warnings.includes(GOOGLE_NOT_VISIBLE_YET), "the resolver does not answer it yet");

  // Later the zone is active and the world sees the record: the plan says to press «Verify».
  state.zones[0].status = "active";
  state.publicDns = { [`${DOMAIN} TXT`]: [{ type: 16, data: `"${GOOGLE_CODE}"` }] };
  siteWrangler(workspace);
  const later = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN, googleVerification: GOOGLE_CODE }, fake.deps));
  assert.equal(states(later.steps).G1, "exists");
  assert.ok(later.warnings.includes(GOOGLE_VISIBLE));
});

test("a domain bought elsewhere: the zone is added, then the run stops at «DNS σε αναμονή» with the nameservers", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const state: FakeAccount = { zones: [], domains: [], variables: {}, builds: 0 };
  const fake = setUp(state);
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.deepEqual(states(plan.steps), { D1: "will_create", D2: "skipped", D3: "skipped", W1: "skipped", W2: "skipped", D4: "skipped", D6: "skipped", D7: "skipped", D8: "skipped", D5: "skipped" });

  const done = await connectSiteDomain(SLUG, { domain: DOMAIN, confirm: true, planHash: plan.planHash }, fake.deps);
  assert.ok(done.kind === "done");
  const zoneCall = fake.calls.find((call) => call.method === "POST" && call.path === "/zones");
  assert.deepEqual(zoneCall?.body, { name: DOMAIN, account: { id: ACCOUNT }, type: "full" });
  const dns = done.steps.find((step) => step.id === "D2");
  assert.equal(dns?.state, "needs_you");
  assert.ok(dns?.manual?.instructions.includes("ana.ns.cloudflare.com και bob.ns.cloudflare.com"));
  assert.deepEqual(done.warnings, [DOMAIN_PENDING_SENTENCE]);
  assert.equal(state.domains.length, 0, "nothing attached before the zone is active");
  assert.equal(readSiteDeploy(SLUG)?.domain, null);

  // Still pending later: the plan says what to do and has nothing to run.
  const waiting = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.equal(states(waiting.steps).D2, "needs_you");
  assert.deepEqual(waiting.warnings, [DOMAIN_PENDING_SENTENCE]);
  assert.equal(waiting.steps.filter((step) => step.state === "will_create").length, 0);
});

test("a zone Cloudflare refuses (another account) is said in Greek; no domain is given and the site has none", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = setUp({ zones: [], domains: [], variables: {}, builds: 0, refuseZone: true });
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  await assert.rejects(
    connectSiteDomain(SLUG, { domain: DOMAIN, confirm: true, planHash: plan.planHash }, fake.deps),
    (err: unknown) => err instanceof SiteError && err.message === DOMAIN_ERROR_SENTENCE,
  );
  await assert.rejects(connectSiteDomain(SLUG, {}, fake.deps), (err: unknown) => err instanceof SiteError && err.details.field === "domain");
});

test("without a typed domain the site's own is used: the attached one first", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  updateSiteDeploy(SLUG, { domain: DOMAIN });
  const fake = setUp({ zones: [activeZone()], domains: [], variables: {}, builds: 0 });
  const plan = planOf(await connectSiteDomain(SLUG, {}, fake.deps));
  assert.equal(plan.steps.find((step) => step.id === "D3")?.detail, `${DOMAIN} → ο ιστότοπος «${WORKER}» στο Cloudflare`);
  assert.deepEqual(plan.warnings, [DOMAIN_WILL_CONNECT_SENTENCE]);
});

// Plan 62: a site set up for owner editing reads as an operator one: no /admin sentence any more.
test("a site set up for owner editing before plan 62 gets the operator plan, with no /admin sentence", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { mode: "owner-editing" });
  const fake = setUp({ zones: [activeZone()], domains: [], variables: {}, builds: 0 });
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.deepEqual(plan.warnings, [DOMAIN_WILL_CONNECT_SENTENCE]);
});

/** A domain with email at another provider: MX, SPF, DMARC (split in two strings), a CNAME, and www at the old host. */
function domainWithEmail(): FakeAccount["publicDns"] {
  return {
    [`${DOMAIN} MX`]: [{ type: 15, data: "10 mx1.papaki.gr." }],
    [`${DOMAIN} TXT`]: [{ type: 16, data: '"v=spf1 include:_spf.papaki.gr ~all"' }],
    [`_dmarc.${DOMAIN} TXT`]: [{ type: 16, data: '"v=DMARC1; p=none; " "rua=mailto:info@dr-dokimi.gr"' }],
    // A CNAME query may also list the chain's A record: only the CNAME is copied.
    [`www.${DOMAIN} CNAME`]: [{ type: 5, data: "parking.papaki.gr." }, { type: 1, data: "192.0.2.1" }],
    [`autodiscover.${DOMAIN} CNAME`]: [{ type: 5, data: "autodiscover.outlook.com." }],
  };
}

test("a domain with email elsewhere: its records are shown in the plan and copied into the new zone, once", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const state: FakeAccount = { zones: [], domains: [], variables: {}, builds: 0, publicDns: domainWithEmail() };
  const fake = setUp(state);
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.deepEqual(
    plan.steps.map((step) => `${step.id} ${step.state} ${step.detail ?? ""}`),
    [
      `D1 will_create ${DOMAIN}`,
      `R1 will_create MX ${DOMAIN} → mx1.papaki.gr (10)`,
      `R2 will_create TXT ${DOMAIN} → v=spf1 include:_spf.papaki.gr ~all`,
      `R3 will_create TXT _dmarc.${DOMAIN} → v=DMARC1; p=none; rua=mailto:info@dr-dokimi.gr`,
      `R4 will_create CNAME autodiscover.${DOMAIN} → autodiscover.outlook.com`,
      "D2 skipped Θα γίνει όταν ο τομέας είναι ενεργός στο Cloudflare.",
      "D3 skipped Θα γίνει όταν ο τομέας είναι ενεργός στο Cloudflare.",
      "W1 skipped Θα γίνει όταν ο τομέας είναι ενεργός στο Cloudflare.",
      "W2 skipped Θα γίνει όταν ο τομέας είναι ενεργός στο Cloudflare.",
      "D4 skipped Θα γίνει όταν ο τομέας είναι ενεργός στο Cloudflare.",
      "D6 skipped Θα γίνει όταν ο τομέας είναι ενεργός στο Cloudflare.",
      "D7 skipped Θα γίνει όταν ο τομέας είναι ενεργός στο Cloudflare.",
      "D8 skipped Θα γίνει όταν ο τομέας είναι ενεργός στο Cloudflare.",
      "D5 skipped Θα γίνει όταν ο τομέας είναι ενεργός στο Cloudflare.",
    ],
  );
  assert.ok(plan.warnings.includes(DOMAIN_HAS_EMAIL));
  assert.ok(DOMAIN_HAS_EMAIL.startsWith("Υπάρχει email σε αυτόν τον τομέα"));
  assert.ok(!fake.calls.some((call) => call.path === "/dns-query" && call.url.includes("name=www.")), "www (the old web host) is never read or copied");
  assert.deepEqual(writes(fake.calls), [], "the plan is GET calls only");

  const done = await connectSiteDomain(SLUG, { domain: DOMAIN, confirm: true, planHash: plan.planHash }, fake.deps);
  assert.ok(done.kind === "done");
  assert.deepEqual(writes(fake.calls), ["POST /zones", ...Array(4).fill(`POST /zones/${ZONE_ID}/dns_records`)], "the zone first, then the records in it");
  const mx = fake.calls.find((call) => call.method === "POST" && (call.body as { type?: string }).type === "MX");
  assert.deepEqual(mx?.body, { type: "MX", name: DOMAIN, content: "mx1.papaki.gr", ttl: 1, proxied: false, priority: 10 });
  assert.deepEqual(done.warnings, [DOMAIN_PENDING_SENTENCE, DOMAIN_HAS_EMAIL]);

  // Again (the zone still pending): every record is already there; Cloudflare's quoted TXT counts as the same.
  state.records = state.records?.map((record) => (record.type === "TXT" ? { ...record, content: `"${String(record.content)}"` } : record));
  const again = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.deepEqual(
    again.steps.filter((step) => step.id.startsWith("R")).map((step) => step.state),
    ["exists", "exists", "exists", "exists"],
  );
});

test("www: an existing redirect ruleset gets one more rule, and an old www record stops W1 with what to delete", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  siteWrangler(workspace);
  const ownRule = { ref: "owner_rule", expression: "true" };
  const state: FakeAccount = {
    zones: [activeZone()],
    domains: [{ id: "dom-1", hostname: DOMAIN, service: WORKER }],
    variables: {},
    builds: 0,
    records: [{ id: "rec-1", type: "CNAME", name: `www.${DOMAIN}`, content: "parking.papaki.gr" }],
    redirects: { id: "ruleset-9", rules: [ownRule] },
  };
  const fake = setUp(state);
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  const www = plan.steps.find((step) => step.id === "W1");
  assert.equal(www?.state, "needs_you");
  assert.equal(www?.manual?.instructions, WWW_RECORD_IN_THE_WAY.replace("{domain}", DOMAIN));
  assert.equal(states(plan.steps).W2, "skipped", "CP-PUBLISH-13: the redirect waits for www, so the plan does not claim it");
  assert.equal(plan.steps.find((step) => step.id === "W2")?.detail, ui(WWW_REDIRECT_WAITS));

  const done = await connectSiteDomain(SLUG, { domain: DOMAIN, confirm: true, planHash: plan.planHash }, fake.deps);
  assert.ok(done.kind === "done");
  assert.equal(done.steps.find((step) => step.id === "W2")?.state, "skipped");
  assert.ok(!writes(fake.calls).some((call) => call.includes("/rulesets")), "no redirect is made for a www that cannot answer yet");
  assert.ok(!state.domains.some((domain) => domain.hostname === `www.${DOMAIN}`), "www is not attached over the old record");

  // The Owner deleted the old record: W1 attaches www, and the redirect is added to the ruleset, not replacing it.
  state.records = [];
  const later = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.equal(states(later.steps).W1, "will_create");
  assert.equal(states(later.steps).W2, "will_create");
  await connectSiteDomain(SLUG, { domain: DOMAIN, confirm: true, planHash: later.planHash }, fake.deps);
  assert.ok(writes(fake.calls).includes(`POST /zones/${ZONE_ID}/rulesets/ruleset-9/rules`), "added to the ruleset, not replacing it");
  assert.deepEqual(state.redirects?.rules.map((rule) => rule.ref), ["owner_rule", WWW_REDIRECT_REF]);
});

test("www: a sub-domain of a zone gets no www steps and no redirect", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = setUp({ zones: [activeZone()], domains: [], variables: {}, builds: 0 });
  const plan = planOf(await connectSiteDomain(SLUG, { domain: `site.${DOMAIN}` }, fake.deps));
  assert.deepEqual(Object.keys(states(plan.steps)), ["D1", "D2", "D3", "D4", "D6", "D7", "D8", "D5"]);
  assert.ok(!fake.calls.some((call) => call.path.includes("/rulesets")));
});

test("an unreachable public resolver does not block the domain: the plan says to compare the records by hand", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = setUp({ zones: [], domains: [], variables: {}, builds: 0, resolverDown: true });
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.equal(plan.steps.filter((step) => step.id.startsWith("R")).length, 0);
  assert.ok(plan.warnings.includes(PUBLIC_DNS_UNREAD));
  assert.equal(states(plan.steps).D1, "will_create");
});

test("an active zone answers DNS itself: the public resolver is not asked", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const fake = setUp({ zones: [activeZone()], domains: [], variables: {}, builds: 0, publicDns: domainWithEmail() });
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  assert.equal(fake.calls.filter((call) => call.path === "/dns-query").length, 0);
  assert.deepEqual(plan.warnings, [DOMAIN_WILL_CONNECT_SENTENCE]);
});

/** The site's `identity.domain`, set through a normal save (`null` clears it). */
function setIdentityDomain(domain: string | null): void {
  const { meta, content } = readSite(SLUG);
  saveSiteContent(SLUG, { ...content, identity: { ...content.identity, domain } }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
}

/** One confirmed run for `domain` against an account whose zones are `zones`; the answer and what the site's document says after it. */
async function connectAndRead(zones: FakeAccount["zones"]) {
  const fake = setUp({ zones, domains: [], variables: {}, builds: 0 });
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps));
  const done = await connectSiteDomain(SLUG, { domain: DOMAIN, confirm: true, planHash: plan.planHash }, fake.deps);
  assert.ok(done.kind === "done");
  return { done, after: readSite(SLUG), calls: fake.calls };
}

test("RS-UX-FIX-05: «Σύνδεση τομέα…» writes the site's «Τομέας» once the domain is attached, while it is empty", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  siteWrangler(workspace);
  setIdentityDomain(null);
  const before = readSite(SLUG).meta.revision;
  const { done, after } = await connectAndRead([activeZone()]);
  assert.equal(after.content.identity.domain, DOMAIN);
  assert.equal(after.meta.revision, before + 1, "a normal save, kept in the history");
  assert.deepEqual(done.warnings, [DOMAIN_ACTIVE_SENTENCE], "nothing to decide: no extra sentence");
  assert.ok(done.steps.some((step) => step.id === "D3" && step.state === "done"));
});

test("UXF-25 (UX-005): a different «Τομέας» is overwritten with the connected domain; the result says «Ο «Τομέας» άλλαξε από {old} σε {new}.»", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  siteWrangler(workspace);
  setIdentityDomain("allo-domain.gr");
  const before = readSite(SLUG).meta.revision;
  const { done, after } = await connectAndRead([activeZone()]);
  assert.equal(after.content.identity.domain, DOMAIN);
  assert.equal(after.meta.revision, before + 1, "a normal save, kept in the history");
  assert.deepEqual(done.warnings, [DOMAIN_ACTIVE_SENTENCE, ui(IDENTITY_DOMAIN_CHANGED, { old: "allo-domain.gr", new: DOMAIN })]);
  assert.equal(ui(IDENTITY_DOMAIN_CHANGED, { old: "allo-domain.gr", new: DOMAIN }), `Ο «Τομέας» άλλαξε από allo-domain.gr σε ${DOMAIN}.`);
  assert.equal(readSiteDeploy(SLUG)?.domain, DOMAIN, "the connection itself still happened");
});

test("RS-UX-FIX-05: a save the site refuses leaves its document as it was and answers one sentence instead of throwing, so the connection still finishes", (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setIdentityDomain(null);
  const before = readSite(SLUG);
  // A value the schema refuses makes `saveSiteContent` throw a `SiteError`, as a conflict or a linked site would.
  assert.deepEqual(adoptIdentityDomain(SLUG, "http:// bad domain"), [ui(IDENTITY_DOMAIN_NOT_SAVED)]);
  const after = readSite(SLUG);
  assert.equal(after.content.identity.domain ?? null, null);
  assert.equal(after.meta.revision, before.meta.revision, "nothing is saved");
});

test("RS-UX-FIX-05: the same domain typed another way (www, capitals) is left as it is, with no sentence", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  siteWrangler(workspace);
  setIdentityDomain(`WWW.${DOMAIN}`);
  const { done, after } = await connectAndRead([activeZone()]);
  assert.equal(after.content.identity.domain, `WWW.${DOMAIN}`);
  assert.deepEqual(done.warnings, [DOMAIN_ACTIVE_SENTENCE]);
});

test("RS-UX-FIX-05: while the zone is pending nothing is attached, so the site's «Τομέας» stays empty (the form sender would use a domain that does not answer yet)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setIdentityDomain(null);
  const { done, after } = await connectAndRead([]);
  assert.equal(done.steps.find((step) => step.id === "D2")?.state, "needs_you");
  assert.equal(after.content.identity.domain ?? null, null);
});

const ZONE_STATE_CASES: ReadonlyArray<readonly [string, string]> = [
  ["moved", "μεταφέρθηκε σε άλλον λογαριασμό"],
  ["deactivated", "απενεργοποιήθηκε"],
  ["something-new", ""],
];

for (const [zoneState, reason] of ZONE_STATE_CASES) {
  test(`UXF2-B8-C B8-10: a zone that is ${zoneState} on Cloudflare is named in words, not with the raw status`, async (t) => {
    const workspace = operationsWorkspace(t);
    provisionedSite(workspace);
    const state: FakeAccount = { zones: [{ id: ZONE_ID, name: DOMAIN, status: zoneState, name_servers: NAME_SERVERS }], domains: [], variables: {}, builds: 0 };
    const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, setUp(state).deps));
    const detail = plan.steps.find((step) => step.id === "D2")?.detail ?? "";
    assert.equal(detail.includes("σφάλμα ("), false, detail);
    assert.equal(detail.includes(zoneState), false, "the raw status is not shown");
    assert.ok(detail.startsWith(`${DOMAIN}: ο τομέας δεν είναι ενεργός στο Cloudflare`), detail);
    assert.equal(detail.includes(reason), true, detail);
    if (reason === "") assert.equal(detail, `${DOMAIN}: ο τομέας δεν είναι ενεργός στο Cloudflare.`);
  });
}

test("UXF2-B8-C review R2: a zone that Cloudflare is still setting up waits for the DNS, with the nameservers to set", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const state: FakeAccount = { zones: [{ id: ZONE_ID, name: DOMAIN, status: "initializing", name_servers: NAME_SERVERS }], domains: [], variables: {}, builds: 0 };
  const plan = planOf(await connectSiteDomain(SLUG, { domain: DOMAIN }, setUp(state).deps));
  const step = plan.steps.find((candidate) => candidate.id === "D2");
  assert.equal(step?.detail, `${DOMAIN}: DNS σε αναμονή`);
  assert.ok(step?.manual?.instructions.includes(NAME_SERVERS[0]), step?.manual?.instructions);
});

test("a site never published is refused before any call", async (t) => {
  operationsWorkspace(t);
  const fake = setUp({ zones: [], domains: [], variables: {}, builds: 0 });
  await assert.rejects(connectSiteDomain(SLUG, { domain: DOMAIN }, fake.deps), (err: unknown) => err instanceof SiteError);
  assert.equal(fake.calls.length, 0);
});
