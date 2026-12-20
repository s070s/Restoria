import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { buildDigest, checkFleet, exitCodeOf, formatReport, lastReportOf, readFleet, runFleetHealth } from "../../../../../scripts/fleet-health.mjs";

/**
 * The fleet health check (`scripts/fleet-health.mjs`, RS-SCALE-04): reads every site's public `/build-info.json` and
 * home page, compares the commit with the one the editor recorded, and reports. Every test uses a fake `fetch`, a fake
 * certificate reader and temp folders (or a stub server on this computer's own address): no live site is asked.
 */

const RECORDED = "a".repeat(40);
const OTHER = "b".repeat(40);
/** Runs the command without blocking this process, so the stub server in it can answer. */
function runCommand(script: string, args: string[], env: NodeJS.ProcessEnv, cwd: string): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((done) => {
    const child = spawn(process.execPath, [script, ...args], { env, cwd });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("close", (status) => done({ status, stdout, stderr }));
  });
}

const NOW = new Date("2026-11-19T10:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const FAR_EXPIRY = new Date(NOW.getTime() + 90 * DAY_MS);

interface FakeSite {
  slug: string;
  url?: string | null;
  domain?: string | null;
  sha?: string | null;
  lastPublishedAt?: string | null;
  offline?: boolean;
}

function writeSites(root: string, sites: FakeSite[]): void {
  for (const site of sites) {
    const folder = join(root, site.slug);
    mkdirSync(folder, { recursive: true });
    const deploy = {
      mode: "operator",
      github: { repo: `org/${site.slug}`, lastPublishedSha: site.sha === undefined ? RECORDED : site.sha, lastPublishedAt: site.lastPublishedAt ?? null },
      url: site.url === undefined ? `https://${site.slug}.example.workers.dev` : site.url,
      domain: site.domain ?? null,
      offline: site.offline ?? false,
    };
    writeFileSync(join(folder, "site.json"), `${JSON.stringify({ slug: site.slug, deploy }, null, 2)}\n`);
  }
}

interface Answer {
  status?: number;
  sha?: string;
  html?: string;
  headers?: Record<string, string>;
  fail?: boolean;
}

/** A fake `fetch`: `answers` maps `<origin>/build-info.json` and `<origin>/` to what it says. */
function fakeFetch(answers: Record<string, Answer>, delayMs = 0, counter?: { active: number; peak: number; calls: string[] }) {
  return async (input: string | URL | Request): Promise<Response> => {
    const url = String(input);
    if (counter) {
      counter.calls.push(url);
      counter.active += 1;
      counter.peak = Math.max(counter.peak, counter.active);
    }
    try {
      if (delayMs > 0) await new Promise((done) => setTimeout(done, delayMs));
      const answer = answers[url] ?? { status: 200 };
      if (answer.fail) throw new TypeError("fetch failed");
      const status = answer.status ?? 200;
      const body = url.endsWith("/build-info.json") ? JSON.stringify({ commitSha: answer.sha ?? RECORDED, builtAt: "2026-11-18T00:00:00.000Z" }) : (answer.html ?? "<html><head></head><body>hi</body></html>");
      return new Response(body, { status, headers: answer.headers });
    } finally {
      if (counter) counter.active -= 1;
    }
  };
}

const healthyCert = async () => ({ validTo: FAR_EXPIRY });

test("AC-001: the report lists a wrong commit, 4xx and 5xx, a certificate near expiry, an unreachable site and noindex", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeSites(root, [
    { slug: "ok-site" },
    { slug: "wrong-commit" },
    { slug: "home-404" },
    { slug: "home-500" },
    { slug: "cert-soon" },
    { slug: "cert-expired" },
    { slug: "no-answer" },
    { slug: "hidden-meta" },
    { slug: "hidden-header" },
    { slug: "local-only", url: null },
    { slug: "switched-off", offline: true },
  ]);
  const origin = (slug: string) => `https://${slug}.example.workers.dev`;
  const answers: Record<string, Answer> = {
    [`${origin("wrong-commit")}/build-info.json`]: { sha: OTHER },
    [`${origin("home-404")}/`]: { status: 404 },
    [`${origin("home-500")}/`]: { status: 503 },
    [`${origin("no-answer")}/build-info.json`]: { fail: true },
    [`${origin("no-answer")}/`]: { fail: true },
    [`${origin("hidden-meta")}/`]: { html: '<html><head><meta name="robots" content="noindex, nofollow"></head></html>' },
    [`${origin("hidden-header")}/`]: { headers: { "X-Robots-Tag": "noindex, nofollow" } },
  };
  const certificates: Record<string, Date> = {
    "cert-soon.example.workers.dev": new Date(NOW.getTime() + 5 * DAY_MS),
    "cert-expired.example.workers.dev": new Date(NOW.getTime() - DAY_MS),
  };

  const run = await runFleetHealth({
    sitesDir: root,
    fetchFn: fakeFetch(answers),
    certFn: async (host: string) => ({ validTo: certificates[host] ?? FAR_EXPIRY }),
    now: NOW,
  });
  const kindsOf = (slug: string) => run.results.find((result: { slug: string }) => result.slug === slug)?.findings.map((finding: { kind: string }) => finding.kind) ?? [];

  assert.deepEqual(kindsOf("ok-site"), []);
  assert.deepEqual(kindsOf("wrong-commit"), ["wrong_commit"]);
  assert.deepEqual(kindsOf("home-404"), ["http_error"]);
  assert.deepEqual(kindsOf("home-500"), ["http_error"]);
  assert.deepEqual(kindsOf("cert-soon"), ["cert_expiring"]);
  assert.deepEqual(kindsOf("cert-expired"), ["cert_expiring"]);
  assert.deepEqual(kindsOf("no-answer"), ["unreachable"]);
  assert.deepEqual(kindsOf("hidden-meta"), ["noindex"]);
  assert.deepEqual(kindsOf("hidden-header"), ["noindex"]);
  assert.equal(run.checked, 9, "the local-only and the switched-off site are not asked");
  assert.equal(run.skipped, 2);

  const report = formatReport(run, NOW);
  for (const slug of ["wrong-commit", "home-404", "home-500", "cert-soon", "cert-expired", "no-answer", "hidden-meta", "hidden-header"]) {
    assert.ok(report.includes(slug), `${slug} is in the report`);
  }
  assert.ok(!report.includes("ok-site"), "a healthy site is only counted");
  assert.match(report, /wrong commit/i);
  assert.match(report, /HTTP 404/);
  assert.match(report, /HTTP 503/);
  assert.match(report, /certificate/i);
  assert.match(report, /noindex/i);

  assert.equal(exitCodeOf(run), 1, "a problem gives a non-zero exit code");
  assert.equal(exitCodeOf({ ...run, results: run.results.filter((result: { slug: string }) => ["ok-site", "hidden-meta"].includes(result.slug)) }), 0, "noindex alone is a notice");
  assert.equal(exitCodeOf({ ...run, results: run.results.filter((result: { slug: string }) => result.slug === "hidden-meta") }, { failOnNoindex: true }), 1);
});

test("a commit that was pushed minutes ago is «still building», not a wrong commit", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeSites(root, [
    { slug: "fresh", lastPublishedAt: new Date(NOW.getTime() - 3 * 60 * 1000).toISOString() },
    { slug: "stale", lastPublishedAt: new Date(NOW.getTime() - 3 * 60 * 60 * 1000).toISOString() },
  ]);
  const answers = {
    "https://fresh.example.workers.dev/build-info.json": { sha: OTHER },
    "https://stale.example.workers.dev/build-info.json": { sha: OTHER },
  };
  const run = await runFleetHealth({ sitesDir: root, fetchFn: fakeFetch(answers), certFn: healthyCert, now: NOW });
  const fresh = run.results.find((result: { slug: string }) => result.slug === "fresh");
  const stale = run.results.find((result: { slug: string }) => result.slug === "stale");
  assert.deepEqual(fresh.findings.map((finding: { kind: string }) => finding.kind), ["building"]);
  assert.deepEqual(stale.findings.map((finding: { kind: string }) => finding.kind), ["wrong_commit"]);
  assert.equal(exitCodeOf({ ...run, results: [fresh] }), 0);
});

test("a site that answers at its domain is read there; workers.dev is the fallback", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeSites(root, [
    { slug: "with-domain", domain: "clinic.example.gr" },
    { slug: "domain-down", domain: "down.example.gr" },
  ]);
  const counter = { active: 0, peak: 0, calls: [] as string[] };
  const answers = {
    "https://down.example.gr/build-info.json": { fail: true },
    "https://down.example.gr/": { fail: true },
  };
  const run = await runFleetHealth({ sitesDir: root, fetchFn: fakeFetch(answers, 0, counter), certFn: healthyCert, now: NOW });
  assert.ok(counter.calls.includes("https://clinic.example.gr/build-info.json"));
  assert.ok(!counter.calls.includes("https://with-domain.example.workers.dev/build-info.json"), "no second address when the first answers");
  assert.ok(counter.calls.includes("https://domain-down.example.workers.dev/build-info.json"), "the workers.dev address is tried when the domain does not answer");
  const kindsOf = (slug: string) => run.results.find((result: { slug: string }) => result.slug === slug)?.findings.map((finding: { kind: string }) => finding.kind);
  assert.deepEqual(kindsOf("with-domain"), []);
  assert.deepEqual(kindsOf("domain-down"), ["unreachable"], "a domain that does not answer is reported even when workers.dev does");
  const finding = run.results.find((result: { slug: string }) => result.slug === "domain-down")?.findings[0];
  assert.match(finding.detail, /down\.example\.gr did not answer; read at https:\/\/domain-down\.example\.workers\.dev/);
});

test("an expired certificate on the domain is reported even when the domain's requests fail", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeSites(root, [{ slug: "cert-domain", domain: "old.example.gr" }]);
  const answers = {
    "https://old.example.gr/build-info.json": { fail: true },
    "https://old.example.gr/": { fail: true },
  };
  const certFn = async (host: string) => ({ validTo: host === "old.example.gr" ? new Date(NOW.getTime() - 2 * DAY_MS) : FAR_EXPIRY });
  const run = await runFleetHealth({ sitesDir: root, fetchFn: fakeFetch(answers), certFn, now: NOW });
  const kinds = run.results[0].findings.map((finding: { kind: string }) => finding.kind);
  assert.ok(kinds.includes("cert_expiring"), kinds.join());
  assert.match(formatReport(run, NOW), /old\.example\.gr expired 2 days ago/);
  assert.equal(exitCodeOf(run), 1);
});

test("/build-info.json: no answer and a redirect are problems; the home page follows redirects", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeSites(root, [{ slug: "info-silent" }, { slug: "info-moved" }, { slug: "home-moved" }]);
  const origin = (slug: string) => `https://${slug}.example.workers.dev`;
  const answers: Record<string, Answer> = {
    [`${origin("info-silent")}/build-info.json`]: { fail: true },
    [`${origin("info-moved")}/build-info.json`]: { status: 301 },
  };
  const redirectModes: Record<string, unknown> = {};
  const baseFetch = fakeFetch(answers);
  const fetchFn = async (input: string | URL | Request, init?: RequestInit) => {
    redirectModes[String(input)] = init?.redirect;
    return baseFetch(input);
  };
  const run = await runFleetHealth({ sitesDir: root, fetchFn, certFn: healthyCert, now: NOW });
  const detailsOf = (slug: string) => run.results.find((result: { slug: string }) => result.slug === slug)?.findings.map((finding: { kind: string; detail: string }) => `${finding.kind}: ${finding.detail}`);
  assert.deepEqual(detailsOf("info-silent"), ["http_error: /build-info.json: no answer"]);
  assert.deepEqual(detailsOf("info-moved"), ["http_error: HTTP 301 on /build-info.json"]);
  assert.deepEqual(detailsOf("home-moved"), []);
  assert.equal(redirectModes[`${origin("home-moved")}/build-info.json`], "manual");
  assert.equal(redirectModes[`${origin("home-moved")}/`], "follow");
});

test("AC-002: 2,000 fake sites are read with at most 20 requests at a time, well under 5 minutes", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const SITE_COUNT = 2000;
  const sites: FakeSite[] = Array.from({ length: SITE_COUNT }, (_, index) => ({ slug: `dr-fake-${index}` }));
  writeSites(root, sites);
  const counter = { active: 0, peak: 0, calls: [] as string[] };
  let certificateReads = 0;

  const started = Date.now();
  const run = await runFleetHealth({
    sitesDir: root,
    fetchFn: fakeFetch({}, 5, counter),
    certFn: async () => {
      certificateReads += 1;
      return { validTo: FAR_EXPIRY };
    },
    now: NOW,
  });
  const elapsedMs = Date.now() - started;

  assert.equal(run.checked, SITE_COUNT);
  assert.equal(counter.calls.length, SITE_COUNT * 2, "a build-info and a home page read per site");
  assert.equal(certificateReads, SITE_COUNT);
  assert.ok(counter.peak <= 20, `at most 20 requests at once (peak ${counter.peak})`);
  assert.ok(counter.peak >= 10, `the work is really parallel (peak ${counter.peak})`);
  assert.ok(elapsedMs < 5 * 60 * 1000, `finished in ${elapsedMs} ms`);
  assert.equal(exitCodeOf(run), 0);
});

test("the number of requests at a time can be lowered, and an unusable number is refused", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeSites(root, Array.from({ length: 30 }, (_, index) => ({ slug: `s-${index}` })));
  const counter = { active: 0, peak: 0, calls: [] as string[] };
  const sites = readFleet(root).sites;
  await checkFleet(sites, { fetchFn: fakeFetch({}, 3, counter), certFn: healthyCert, now: NOW, concurrency: 4 });
  assert.ok(counter.peak <= 4);
  await assert.rejects(() => checkFleet(sites, { fetchFn: fakeFetch({}), certFn: healthyCert, now: NOW, concurrency: 0 }), /concurrency/i);
});

test("AC-003: the weekly digest sums up the runs of the last 7 days and the sites still failing", async () => {
  const day = (offset: number) => new Date(NOW.getTime() - offset * DAY_MS).toISOString();
  const runs = [
    { at: day(10), checked: 100, problems: [{ slug: "very-old", kinds: ["http_error"] }] },
    { at: day(6), checked: 100, problems: [{ slug: "flaky", kinds: ["unreachable"] }, { slug: "stuck", kinds: ["wrong_commit"] }] },
    { at: day(3), checked: 100, problems: [{ slug: "stuck", kinds: ["wrong_commit"] }, { slug: "cert-soon", kinds: ["cert_expiring"] }] },
    { at: day(0), checked: 101, problems: [{ slug: "stuck", kinds: ["wrong_commit"] }] },
  ];
  const digest = buildDigest(runs, NOW);
  assert.match(digest, /Fleet health, week to 2026-11-19/);
  assert.match(digest, /3 checks/);
  assert.match(digest, /101 sites/);
  assert.match(digest, /Still failing now \(1\)/);
  assert.match(digest, /stuck.*wrong commit/);
  assert.match(digest, /Had a problem this week, fine now \(2\)/);
  assert.match(digest, /flaky/);
  assert.match(digest, /cert-soon/);
  assert.ok(!digest.includes("very-old"), "a run older than 7 days is left out");
  assert.match(buildDigest([], NOW), /No checks/);
});

test("the command: a stub site gives the report, an exit code, a run log and the weekly digest file; nothing real is asked", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-cli-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const requests: string[] = [];
  const server = createServer((request, response) => {
    requests.push(`${request.method} ${request.url}`);
    if (request.url?.startsWith("/good/build-info.json")) response.end(JSON.stringify({ commitSha: RECORDED, builtAt: "x" }));
    else if (request.url?.startsWith("/bad/build-info.json")) response.end(JSON.stringify({ commitSha: OTHER, builtAt: "x" }));
    else response.end("<html></html>");
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const port = (server.address() as AddressInfo).port;
  const sitesDir = join(root, "sites");
  writeSites(sitesDir, [
    { slug: "good", url: `http://127.0.0.1:${port}/good` },
    { slug: "bad", url: `http://127.0.0.1:${port}/bad`, sha: RECORDED },
  ]);
  const dataDir = join(root, "data");
  const script = resolve("scripts", "fleet-health.mjs");
  const env = { ...process.env, RESTORIA_SITES_DIR: sitesDir, RESTORIA_DATA_DIR: dataDir, RESTORIA_SECRETS_FILE: join(root, "no-secrets.json") };

  const first = await runCommand(script, ["--digest"], env, root);
  assert.equal(first.status, 1, first.stderr);
  assert.match(first.stdout, /bad/);
  assert.match(first.stdout, /wrong commit/i);
  assert.ok(requests.every((line) => line.startsWith("GET ")), "GET only");
  const logLines = readFileSync(join(dataDir, "fleet-health", "runs.jsonl"), "utf8").trim().split("\n");
  assert.equal(logLines.length, 1);
  const digestFile = readFileSync(join(dataDir, "fleet-health", `digest-${new Date().toISOString().slice(0, 10)}.txt`), "utf8");
  assert.match(digestFile, /Fleet health, week to/);
  const lastReport = JSON.parse(readFileSync(join(dataDir, "fleet-health", "last-report.json"), "utf8"));
  assert.equal(lastReport.checked, 2);
  assert.deepEqual(lastReport.sites.map((site: { slug: string; commit: string }) => [site.slug, site.commit]).sort(), [["bad", "mismatch"], ["good", "match"]]);

  rmSync(join(sitesDir, "bad"), { recursive: true });
  const second = await runCommand(script, [], env, root);
  assert.equal(second.status, 0, second.stdout + second.stderr);
  assert.match(second.stdout, /1 site/);

  const missing = await runCommand(script, [], { ...env, RESTORIA_SITES_DIR: join(root, "nope") }, root);
  assert.equal(missing.status, 2, "an unreadable sites folder is not a clean report");

  for (const bad of ["0", "-3", "1.5", "abc", ""]) {
    const refused = await runCommand(script, ["--concurrency", bad], env, root);
    assert.equal(refused.status, 2, `--concurrency "${bad}"`);
    assert.match(refused.stderr, /--concurrency needs a whole number of 1 or more/);
  }

  // A folder option with no folder is refused, not read as the default folder (AUD-18-a-001).
  for (const flag of ["--sites", "--data"]) {
    const last = await runCommand(script, [flag], env, root);
    assert.equal(last.status, 2, `${flag} as the last word`);
    assert.match(last.stderr, new RegExp(`${flag} needs a folder`));
    const beforeFlag = await runCommand(script, [flag, "--digest"], env, root);
    assert.equal(beforeFlag.status, 2, `${flag} followed by another option`);
    assert.match(beforeFlag.stderr, new RegExp(`${flag} needs a folder`));
  }
});

test("the command: a sites folder with no site exits 2 and writes nothing; a folder of offline sites stays clean", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-cli-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const emptySites = join(root, "empty");
  mkdirSync(emptySites, { recursive: true });
  const dataDir = join(root, "data");
  const env: NodeJS.ProcessEnv = { ...process.env, RESTORIA_SECRETS_FILE: join(root, "no-secrets.json") };
  delete env.RESTORIA_SITES_DIR;
  delete env.RESTORIA_DATA_DIR;
  const script = resolve("scripts", "fleet-health.mjs");

  const empty = await runCommand(script, ["--sites", emptySites, "--data", dataDir], env, root);
  assert.equal(empty.status, 2, empty.stdout + empty.stderr);
  assert.match(empty.stderr, /holds no site/);
  assert.ok(!existsSync(join(dataDir, "fleet-health", "runs.jsonl")), "nothing is logged for an empty folder");

  const offlineSites = join(root, "offline");
  writeSites(offlineSites, [{ slug: "off-site", offline: true }]);
  const offline = await runCommand(script, ["--sites", offlineSites, "--data", dataDir], env, root);
  assert.equal(offline.status, 0, offline.stdout + offline.stderr);
});

test("the command reads <data>/sites when --data is given and RESTORIA_SITES_DIR is not set, as the editor does", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-cli-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dataDir = join(root, "packaged-data");
  writeSites(join(dataDir, "sites"), [{ slug: "off-site", offline: true }]);
  writeSites(join(root, "data", "sites"), [{ slug: "off-a", offline: true }, { slug: "off-b", offline: true }]);
  const env: NodeJS.ProcessEnv = { ...process.env, RESTORIA_SECRETS_FILE: join(root, "no-secrets.json") };
  delete env.RESTORIA_SITES_DIR;
  delete env.RESTORIA_DATA_DIR;
  const withData = await runCommand(resolve("scripts", "fleet-health.mjs"), ["--data", dataDir], env, root);
  assert.equal(withData.status, 0, withData.stdout + withData.stderr);
  assert.match(withData.stdout, /\(1 not asked/, "--data: the sites are in <data>/sites");
  // RESTORIA_DATA_DIR alone does not move the sites: the editor's sites folder is then <cwd>/data/sites.
  const dataEnvOnly = await runCommand(resolve("scripts", "fleet-health.mjs"), [], { ...env, RESTORIA_DATA_DIR: dataDir }, root);
  assert.equal(dataEnvOnly.status, 0, dataEnvOnly.stdout + dataEnvOnly.stderr);
  assert.match(dataEnvOnly.stdout, /\(2 not asked/, "no --data and no RESTORIA_SITES_DIR: <cwd>/data/sites");
});

test("a packaged copy with no option or variable uses %USERPROFILE%\\Restoria-data\\sites and \\data, as the launcher does", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-cli-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const profile = join(root, "profile");
  const program = join(root, "program");
  mkdirSync(program, { recursive: true });
  writeFileSync(join(program, "restoria-packaged.json"), "{}\n");
  writeSites(join(profile, "Restoria-data", "sites"), [{ slug: "off-site", offline: true }]);
  const env: NodeJS.ProcessEnv = { ...process.env, USERPROFILE: profile, RESTORIA_SECRETS_FILE: join(root, "no-secrets.json") };
  delete env.RESTORIA_SITES_DIR;
  delete env.RESTORIA_DATA_DIR;

  const packaged = await runCommand(resolve("scripts", "fleet-health.mjs"), [], env, program);
  assert.equal(packaged.status, 0, packaged.stdout + packaged.stderr);
  assert.match(packaged.stdout, /\(1 not asked/);
  assert.equal(readFileSync(join(profile, "Restoria-data", "data", "fleet-health", "runs.jsonl"), "utf8").trim().split("\n").length, 1, "the log goes to the user's data folder");
  assert.ok(!existsSync(join(program, "data")), "nothing is written into the program folder");

  // A variable set by hand wins, as in the launcher.
  const elsewhere = join(root, "elsewhere");
  writeSites(elsewhere, [{ slug: "a", offline: true }, { slug: "b", offline: true }]);
  const byHand = await runCommand(resolve("scripts", "fleet-health.mjs"), [], { ...env, RESTORIA_SITES_DIR: elsewhere }, program);
  assert.match(byHand.stdout, /\(2 not asked/);
});

test("RS-ONBOARD-02: the last report names, per site, the commit match and the home page, and the time it was read", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-last-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeSites(root, [
    { slug: "ok-site" },
    { slug: "wrong-commit" },
    { slug: "home-404" },
    { slug: "no-answer" },
    { slug: "building", lastPublishedAt: new Date(NOW.getTime() - 60_000).toISOString() },
    { slug: "hidden", url: "https://hidden.example.workers.dev" },
    { slug: "local-only", url: null },
  ]);
  const origin = (slug: string) => `https://${slug}.example.workers.dev`;
  const answers: Record<string, Answer> = {
    [`${origin("wrong-commit")}/build-info.json`]: { sha: OTHER },
    [`${origin("home-404")}/`]: { status: 404 },
    [`${origin("no-answer")}/build-info.json`]: { fail: true },
    [`${origin("no-answer")}/`]: { fail: true },
    [`${origin("building")}/build-info.json`]: { sha: OTHER },
    [`${origin("hidden")}/`]: { headers: { "X-Robots-Tag": "noindex" } },
  };
  const run = await runFleetHealth({ sitesDir: root, fetchFn: fakeFetch(answers), certFn: healthyCert, now: NOW });
  const report = lastReportOf(run);
  assert.equal(report.at, NOW.toISOString());
  assert.equal(report.checked, 6);
  assert.equal(report.skipped, 1);
  const stateOf = (slug: string) => report.sites.find((site: { slug: string }) => site.slug === slug);
  assert.deepEqual([stateOf("ok-site").commit, stateOf("ok-site").home], ["match", "ok"]);
  assert.equal(stateOf("wrong-commit").commit, "mismatch");
  assert.equal(stateOf("home-404").home, "error");
  assert.deepEqual([stateOf("no-answer").commit, stateOf("no-answer").home], ["unknown", "none"]);
  assert.equal(stateOf("building").commit, "building");
  assert.deepEqual([stateOf("hidden").commit, stateOf("hidden").home], ["match", "ok"], "a noindex notice is not a failed build");
  assert.equal(stateOf("ok-site").address, origin("ok-site"));
});

test("M1: checkSite names the commit and the home page itself; a site with no recorded commit is `unknown`, not a match", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-fleet-health-struct-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeSites(root, [{ slug: "recorded" }, { slug: "never-recorded", sha: null }, { slug: "different" }, { slug: "buildinfo-404" }, { slug: "silent" }, { slug: "home-500" }]);
  const origin = (slug: string) => `https://${slug}.example.workers.dev`;
  const answers: Record<string, Answer> = {
    [`${origin("different")}/build-info.json`]: { sha: OTHER },
    [`${origin("buildinfo-404")}/build-info.json`]: { status: 404 },
    [`${origin("silent")}/build-info.json`]: { fail: true },
    [`${origin("silent")}/`]: { fail: true },
    [`${origin("home-500")}/`]: { status: 500 },
  };
  const run = await runFleetHealth({ sitesDir: root, fetchFn: fakeFetch(answers), certFn: healthyCert, now: NOW });
  const pairOf = (slug: string) => {
    const result = run.results.find((entry: { slug: string }) => entry.slug === slug);
    return [result.commit, result.home];
  };
  assert.deepEqual(pairOf("recorded"), ["match", "ok"]);
  assert.deepEqual(pairOf("never-recorded"), ["unknown", "ok"]);
  assert.deepEqual(pairOf("different"), ["mismatch", "ok"]);
  assert.deepEqual(pairOf("buildinfo-404"), ["unknown", "ok"]);
  assert.deepEqual(pairOf("silent"), ["unknown", "none"]);
  assert.deepEqual(pairOf("home-500"), ["match", "error"]);
  assert.equal(lastReportOf(run).sites.find((site: { slug: string }) => site.slug === "never-recorded").commit, "unknown");
});
