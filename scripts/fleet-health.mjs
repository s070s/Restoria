#!/usr/bin/env node
/**
 * Fleet health check without the editor open (RS-SCALE-04). It reads every site in the Owner's local sites folder,
 * asks each live site for its public `/build-info.json` and its home page (GET only, nothing is ever sent), and prints
 * a short report. Per site it flags:
 *
 *   wrong commit      the live commit is not the one the editor recorded (`deploy.github.lastPublishedSha`)
 *   HTTP 4xx / 5xx    the home page or `/build-info.json` answered with an error
 *   no answer         neither address of the site answered
 *   certificate       the TLS certificate ends in under 14 days (or could not be read)
 *   noindex           the home page tells search engines to stay away (a notice: expected while a site is hidden)
 *   still building    the recorded commit was pushed under 15 minutes ago (a notice, not a problem)
 *
 *   node scripts/fleet-health.mjs [--digest] [--fail-on-noindex] [--concurrency 20] [--sites <folder>] [--data <folder>]
 *
 * The exit code is 0 for a clean report, 1 when any site has a problem, 2 when the sites folder cannot be read or holds no site, or an option is wrong.
 * Each run adds one line to `<data>/fleet-health/runs.jsonl`; `--digest` also writes (and prints) the weekly digest,
 * `<data>/fleet-health/digest-<date>.txt`, built from the runs of the last 7 days. Nothing is sent anywhere: schedule
 * the command with Windows Task Scheduler (docs/developer/RUNBOOK/, «Fleet health check») and read the file.
 * Each run also overwrites `<data>/fleet-health/last-report.json` (`lastReportOf`: per site the commit match and the home
 * page, and the time it was read); the editor's handover guide reads it for its failed-build note (RS-ONBOARD-02).
 * Folders: sites = `--sites`, else `RESTORIA_SITES_DIR`, else `<data>/sites` when `--data` is given (the developer layout),
 * else `%USERPROFILE%\Restoria-data\sites` in a packaged copy, else `<cwd>/data/sites`; data = `--data`, else
 * `RESTORIA_DATA_DIR`, else `%USERPROFILE%\Restoria-data\data` in a packaged copy, else `<cwd>/data`.
 * Only the public site address and the recorded commit are read from `site.json`; no key file is touched.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { connect } from "node:tls";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** How many sites are asked at once; each site does its requests one after the other, so this is the request cap. */
const DEFAULT_CONCURRENCY = 20;
const REQUEST_TIMEOUT_MS = 15_000;
const CERT_WARNING_DAYS = 14;
const BUILDING_GRACE_MS = 15 * 60 * 1000;
const DIGEST_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_BODY_CHARS = 200_000;
const FULL_SHA = /^[0-9a-f]{40}$/;
/** The file `launch-editor.ps1` looks for to know this is a zipped, packaged copy. */
const PACKAGED_MARKER = "restoria-packaged.json";

/** What each finding kind is called in the report; a kind in `NOTICE_KINDS` never fails the exit code. */
const KIND_LABEL = {
  wrong_commit: "wrong commit",
  http_error: "HTTP error",
  unreachable: "no answer",
  no_commit: "no commit named",
  cert_expiring: "certificate",
  cert_error: "certificate",
  noindex: "noindex",
  building: "still building",
};
const NOTICE_KINDS = new Set(["noindex", "building"]);

const shortSha = (sha) => (sha ? sha.slice(0, 7) : "none");
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** `https://<domain>` first, then the workers.dev `url`, no closing slash, no repeats (the editor's `liveAddresses`). */
function addressesOf(deploy) {
  const addresses = [];
  for (const candidate of [typeof deploy.domain === "string" && deploy.domain ? `https://${deploy.domain}` : null, deploy.url]) {
    if (typeof candidate !== "string" || !candidate) continue;
    const address = candidate.replace(/\/+$/, "");
    if (!addresses.includes(address)) addresses.push(address);
  }
  return addresses;
}

/**
 * The sites to ask: every folder of `sitesDir` whose `site.json` has a published address. A site that was never
 * published, is switched off («Κρυφός από το κοινό») or has no readable `site.json` is counted in `skipped`, not asked.
 * Throws when the folder itself cannot be read.
 * @param {string} sitesDir
 */
export function readFleet(sitesDir) {
  const sites = [];
  let skipped = 0;
  for (const entry of readdirSync(sitesDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const site = readSiteRecord(join(sitesDir, entry.name, "site.json"), entry.name);
    if (site) sites.push(site);
    else skipped += 1;
  }
  return { sites, skipped };
}

function readSiteRecord(file, slug) {
  let deploy;
  try {
    deploy = JSON.parse(readFileSync(file, "utf8"))?.deploy;
  } catch {
    return null;
  }
  if (!deploy || typeof deploy !== "object" || deploy.offline === true) return null;
  const addresses = addressesOf(deploy);
  if (addresses.length === 0) return null;
  const github = deploy.github ?? {};
  return {
    slug,
    addresses,
    recordedSha: typeof github.lastPublishedSha === "string" ? github.lastPublishedSha : null,
    publishedAt: typeof github.lastPublishedAt === "string" ? github.lastPublishedAt : null,
  };
}

/** One GET; `status` 0 when nothing answered. The body is read for the home page only. */
async function get(fetchFn, url, wantBody) {
  try {
    const response = await fetchFn(url, {
      method: "GET",
      // The editor's build-info reader refuses redirects, so a redirect there is a finding; the home page may redirect.
      redirect: wantBody ? "follow" : "manual",
      headers: { Accept: wantBody ? "text/html" : "application/json", "Cache-Control": "no-cache" },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await response.text().catch(() => "");
    return { status: response.status, headers: response.headers, text: text.slice(0, MAX_BODY_CHARS) };
  } catch {
    return { status: 0, headers: null, text: "" };
  }
}

function commitOf(text) {
  try {
    const sha = JSON.parse(text)?.commitSha;
    return typeof sha === "string" && FULL_SHA.test(sha) ? sha : null;
  } catch {
    return null;
  }
}

/** Whether the home page asks search engines to stay away: an `X-Robots-Tag` header or a robots meta tag. */
function isNoindex(headers, html) {
  if (/noindex/i.test(headers?.get("x-robots-tag") ?? "")) return true;
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (/name\s*=\s*["']robots["']/i.test(tag) && /content\s*=\s*["'][^"']*noindex/i.test(tag)) return true;
  }
  return false;
}

/** The certificate a host presents (`{ validTo }`), or `null` when none could be read. Reads nothing but the handshake. */
function readCertificate(host) {
  return new Promise((done) => {
    const socket = connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout: REQUEST_TIMEOUT_MS }, () => {
      const validTo = new Date(socket.getPeerCertificate().valid_to);
      socket.end();
      done(Number.isNaN(validTo.getTime()) ? null : { validTo });
    });
    socket.on("error", () => done(null));
    socket.on("timeout", () => {
      socket.destroy();
      done(null);
    });
  });
}

async function certificateFinding(address, certFn, now) {
  if (!address.startsWith("https://")) return null;
  const host = new URL(address).hostname;
  const certificate = await certFn(host).catch(() => null);
  if (!certificate) return { kind: "cert_error", detail: `certificate of ${host} could not be read` };
  const daysLeft = Math.floor((certificate.validTo.getTime() - now.getTime()) / DAY_MS);
  if (daysLeft >= CERT_WARNING_DAYS) return null;
  return { kind: "cert_expiring", detail: daysLeft < 0 ? `certificate of ${host} expired ${-daysLeft} days ago` : `certificate of ${host} ends in ${plural(daysLeft, "day")}` };
}

/** The answer of the first address that answers at all (the domain, then workers.dev), and the addresses that did not. */
async function askSite(site, fetchFn) {
  const silent = [];
  let last = null;
  for (const address of site.addresses) {
    const buildInfo = await get(fetchFn, `${address}/build-info.json`, false);
    const home = await get(fetchFn, `${address}/`, true);
    last = { address, buildInfo, home, silent };
    if (buildInfo.status !== 0 || home.status !== 0) break;
    silent.push(address);
  }
  return last;
}

async function checkSite(site, { fetchFn, certFn, now }) {
  const { address, buildInfo, home, silent } = await askSite(site, fetchFn);
  const findings = [];
  if (buildInfo.status === 0 && home.status === 0) {
    return { slug: site.slug, address, findings: [{ kind: "unreachable", detail: "no reply within 15 seconds, or the connection failed" }], commit: "unknown", home: "none", recordedSha: site.recordedSha };
  }
  for (const earlier of silent) findings.push({ kind: "unreachable", detail: `${earlier} did not answer; read at ${address}` });
  if (home.status >= 400 || home.status === 0) findings.push({ kind: "http_error", detail: home.status === 0 ? "home page: no answer" : `HTTP ${home.status} on the home page` });
  if (buildInfo.status >= 300) findings.push({ kind: "http_error", detail: `HTTP ${buildInfo.status} on /build-info.json` });
  else if (buildInfo.status === 0) findings.push({ kind: "http_error", detail: "/build-info.json: no answer" });
  else findings.push(...commitFinding(site, commitOf(buildInfo.text), now));
  if (home.status > 0 && home.status < 400 && isNoindex(home.headers, home.text)) findings.push({ kind: "noindex", detail: "the home page asks search engines to stay away" });
  // Every https address is checked: the certificate read does not need the site to answer, and an expired one on the domain matters.
  for (const certificateAddress of site.addresses) {
    const certificate = await certificateFinding(certificateAddress, certFn, now);
    // A dead address already has its «unreachable» finding: only an expiring certificate is worth adding to it.
    const alreadyReported = silent.includes(certificateAddress) && certificate?.kind === "cert_error";
    if (certificate && !alreadyReported) findings.push(certificate);
  }
  return { slug: site.slug, address, findings, commit: commitState(site, buildInfo, now), home: homeState(home.status), recordedSha: site.recordedSha };
}

/** The live commit against the recorded one: `unknown` when either is missing or `/build-info.json` was not read; `building` is a recent mismatch. */
function commitState(site, buildInfo, now) {
  if (buildInfo.status === 0 || buildInfo.status >= 300) return "unknown";
  const liveSha = commitOf(buildInfo.text);
  if (!liveSha || !site.recordedSha) return "unknown";
  if (liveSha === site.recordedSha) return "match";
  return commitFinding(site, liveSha, now)[0]?.kind === "building" ? "building" : "mismatch";
}

const homeState = (status) => (status === 0 ? "none" : status >= 400 ? "error" : "ok");

function commitFinding(site, liveSha, now) {
  if (!liveSha) return [{ kind: "no_commit", detail: "/build-info.json names no commit" }];
  if (!site.recordedSha || liveSha === site.recordedSha) return [];
  const pushedAt = site.publishedAt ? Date.parse(site.publishedAt) : Number.NaN;
  const detail = `live ${shortSha(liveSha)}, editor recorded ${shortSha(site.recordedSha)}`;
  if (now.getTime() - pushedAt < BUILDING_GRACE_MS) return [{ kind: "building", detail: `${detail} (pushed minutes ago)` }];
  return [{ kind: "wrong_commit", detail }];
}

/**
 * Check every site, at most `concurrency` at a time (each site's requests run one after the other).
 * @param {ReturnType<typeof readFleet>["sites"]} sites
 * @param {{ fetchFn?: typeof fetch, certFn?: (host: string) => Promise<{ validTo: Date } | null>, now?: Date, concurrency?: number }} [options]
 */
export async function checkFleet(sites, { fetchFn = fetch, certFn = readCertificate, now = new Date(), concurrency = DEFAULT_CONCURRENCY } = {}) {
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error(`concurrency must be a whole number of 1 or more, got ${concurrency}`);
  const results = new Array(sites.length);
  let next = 0;
  async function worker() {
    while (next < sites.length) {
      const index = next++;
      results[index] = await checkSite(sites[index], { fetchFn, certFn, now });
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, sites.length) }, worker));
  return results;
}

/**
 * Read the sites folder and check every site: `{ at, checked, skipped, results }`.
 * @param {{ sitesDir: string, fetchFn?: typeof fetch, certFn?: (host: string) => Promise<{ validTo: Date } | null>, now?: Date, concurrency?: number }} options
 */
export async function runFleetHealth({ sitesDir, fetchFn, certFn, now = new Date(), concurrency }) {
  const { sites, skipped } = readFleet(sitesDir);
  const results = await checkFleet(sites, { fetchFn, certFn, now, concurrency });
  return { at: now.toISOString(), checked: sites.length, skipped, results };
}

const problemsOf = (result) => result.findings.filter((finding) => !NOTICE_KINDS.has(finding.kind));

/** 0 when no site has a problem; 1 otherwise. A noindex notice counts only with `failOnNoindex`. */
export function exitCodeOf(run, { failOnNoindex = false } = {}) {
  const failing = run.results.some((result) => problemsOf(result).length > 0 || (failOnNoindex && result.findings.some((finding) => finding.kind === "noindex")));
  return failing ? 1 : 0;
}

/** The short report: one summary line, then the sites with a problem, then the notices. Healthy sites are only counted. */
export function formatReport(run, now = new Date(run.at)) {
  const withProblem = run.results.filter((result) => problemsOf(result).length > 0);
  const withNotice = run.results.filter((result) => problemsOf(result).length === 0 && result.findings.length > 0);
  const lines = [`Fleet health ${now.toISOString().slice(0, 16).replace("T", " ")} UTC: ${plural(run.checked, "site")} checked, ${withProblem.length} with a problem, ${withNotice.length} with a notice (${run.skipped} not asked: never published, offline or unreadable).`];
  const describe = (result) => `- ${result.slug} (${result.address}): ${result.findings.map((finding) => `${KIND_LABEL[finding.kind]}: ${finding.detail}`).join("; ")}`;
  if (withProblem.length > 0) lines.push("", "Problems:", ...withProblem.map(describe));
  if (withNotice.length > 0) lines.push("", "Notices (not failures):", ...withNotice.map(describe));
  if (withProblem.length === 0) lines.push("", "No problems.");
  return `${lines.join("\n")}\n`;
}

/** One site of the last report: `checkSite`'s own `commit` and `home` (not read back from the finding texts). */
const lastReportSite = (result) => ({ slug: result.slug, address: result.address, commit: result.commit, home: result.home, recordedSha: result.recordedSha ?? null });

/**
 * The last report as the editor reads it (`src/app/(control-plane)/restoria/lib/fleet-last-report.ts` has the type):
 * `{ at, checked, skipped, sites: [{ slug, address, commit, home, recordedSha }] }`.
 */
export function lastReportOf(run) {
  return { at: run.at, checked: run.checked, skipped: run.skipped, sites: run.results.map(lastReportSite) };
}

const LAST_REPORT_FILE = "last-report.json";

/** The line one run adds to the run log. */
function runLogEntry(run) {
  const problems = run.results.map((result) => ({ slug: result.slug, kinds: problemsOf(result).map((finding) => finding.kind) })).filter((problem) => problem.kinds.length > 0);
  return { at: run.at, checked: run.checked, problems };
}

const kindsText = (kinds) => [...new Set(kinds)].map((kind) => KIND_LABEL[kind]).join(", ");

/**
 * The weekly digest from the run log: the runs of the 7 days up to `now`, the sites still failing in the newest run,
 * and those that had a problem earlier in the week and are fine now.
 * @param {{ at: string, checked: number, problems: { slug: string, kinds: string[] }[] }[]} runs
 */
export function buildDigest(runs, now = new Date()) {
  const since = now.getTime() - DIGEST_DAYS * DAY_MS;
  const week = runs.filter((run) => Date.parse(run.at) > since && Date.parse(run.at) <= now.getTime()).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const title = `Fleet health, week to ${now.toISOString().slice(0, 10)}`;
  if (week.length === 0) return `${title}\n\nNo checks ran in the last ${DIGEST_DAYS} days. Check the scheduled task.\n`;
  const latest = week[week.length - 1];
  const failingNow = new Map(latest.problems.map((problem) => [problem.slug, problem.kinds]));
  const earlier = new Map();
  for (const run of week.slice(0, -1)) {
    for (const problem of run.problems) if (!failingNow.has(problem.slug)) earlier.set(problem.slug, [...(earlier.get(problem.slug) ?? []), ...problem.kinds]);
  }
  const lines = [title, "", `${plural(week.length, "check")} in the last ${DIGEST_DAYS} days; the latest looked at ${plural(latest.checked, "site")}.`, ""];
  lines.push(`Still failing now (${failingNow.size})`, ...[...failingNow].map(([slug, kinds]) => `- ${slug}: ${kindsText(kinds)}`), "");
  lines.push(`Had a problem this week, fine now (${earlier.size})`, ...[...earlier].map(([slug, kinds]) => `- ${slug}: ${kindsText(kinds)}`));
  return `${lines.join("\n")}\n`;
}

function readRunLog(file) {
  if (!existsSync(file)) return [];
  const runs = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    try {
      if (line.trim()) runs.push(JSON.parse(line));
    } catch {
      // A half-written line is skipped; the digest only needs the rest.
    }
  }
  return runs;
}

/**
 * The editor's data and sites folders (also used by `client-backup.mjs`). A packaged copy (`restoria-packaged.json` in the
 * working folder) keeps both under `%USERPROFILE%\Restoria-data\`, as `launch-editor.ps1` sets them for the editor;
 * an option or a variable set by hand wins.
 */
export function resolveFolders(options, env = process.env, cwd = process.cwd()) {
  const packagedRoot = env.USERPROFILE && existsSync(join(cwd, PACKAGED_MARKER)) ? join(env.USERPROFILE, "Restoria-data") : null;
  const dataDefault = packagedRoot ? join(packagedRoot, "data") : join(cwd, "data");
  const dataDir = resolve(options.data ?? (env.RESTORIA_DATA_DIR || dataDefault));
  // Without `--data` as the editor's `sitesRoot`; with `--data` and no `--sites`: `<data>/sites` (the developer layout).
  const sitesDefault = options.data ? join(dataDir, "sites") : packagedRoot ? join(packagedRoot, "sites") : join(cwd, "data", "sites");
  const sitesDir = resolve(options.sites ?? (env.RESTORIA_SITES_DIR || sitesDefault));
  return { dataDir, sitesDir };
}

function parseArguments(argv) {
  const options = { digest: false, failOnNoindex: false, concurrency: DEFAULT_CONCURRENCY, sites: null, data: null };
  for (let index = 0; index < argv.length; index++) {
    const flag = argv[index];
    if (flag === "--digest") options.digest = true;
    else if (flag === "--fail-on-noindex") options.failOnNoindex = true;
    else if (flag === "--concurrency") {
      const value = argv[++index];
      if (!/^\d+$/.test(value ?? "") || Number(value) < 1) throw new Error("--concurrency needs a whole number of 1 or more");
      options.concurrency = Number(value);
    }
    else if (flag === "--sites" || flag === "--data") {
      const value = argv[++index];
      if (value === undefined || value.startsWith("--")) throw new Error(`${flag} needs a folder`);
      options[flag === "--sites" ? "sites" : "data"] = value;
    }
    else throw new Error(`Unknown option ${flag}`);
  }
  return options;
}

async function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const { dataDir, sitesDir } = resolveFolders(options);
  const now = new Date();
  let run;
  try {
    run = await runFleetHealth({ sitesDir, now, concurrency: options.concurrency });
  } catch (error) {
    console.error(`Fleet health: cannot check the sites in ${sitesDir}: ${error.message}`);
    process.exit(2);
  }
  // An empty folder is almost always a wrong path; a clean report would hide every site (AUD-18-a-002).
  if (run.checked === 0 && run.skipped === 0) {
    console.error(`Fleet health: the sites folder ${sitesDir} holds no site: check the folder.`);
    process.exit(2);
  }
  process.stdout.write(formatReport(run, now));

  const outDir = join(dataDir, "fleet-health");
  const logFile = join(outDir, "runs.jsonl");
  mkdirSync(outDir, { recursive: true });
  appendFileSync(logFile, `${JSON.stringify(runLogEntry(run))}\n`);
  // Written beside and renamed over, so the editor never reads a half-written report.
  const reportFile = join(outDir, LAST_REPORT_FILE);
  writeFileSync(`${reportFile}.tmp`, `${JSON.stringify(lastReportOf(run), null, 2)}\n`);
  renameSync(`${reportFile}.tmp`, reportFile);
  if (options.digest) {
    const digest = buildDigest(readRunLog(logFile), now);
    writeFileSync(join(outDir, `digest-${now.toISOString().slice(0, 10)}.txt`), digest);
    process.stdout.write(`\n${digest}`);
  }
  process.exitCode = exitCodeOf(run, { failOnNoindex: options.failOnNoindex });
}

// Only when run as a script: a test imports the functions without checking anything.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
