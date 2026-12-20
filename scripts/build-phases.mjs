#!/usr/bin/env node
/**
 * The Owner's command that saves the phase times of a site's recent Workers Builds (RS-P62-BUILDSPEED-b).
 *
 *   npx tsx scripts/build-phases.mjs <slug> --label <variant> --last <n> [--sites <folder>] [--data <folder>]
 *
 * It reads the site's Cloudflare account and Worker from its `site.json`, asks Cloudflare for the Worker's newest builds
 * and the first page of each build's log (GET only), and writes `<data>/build-phases/<slug>-<label>-<date>.json`:
 * `[{buildUuid, commitSha, startedAt, phases}]`, where `phases` is `buildPhases`'s seconds per phase. It prints one line per
 * build and the median of each phase over the builds (a phase a build's log does not show is left out of its median).
 * `<variant>` names what was measured (for example `baseline` or `no-install`). `--last` is 5 by default, at most 10.
 * Only the Owner runs it against a real account: it reads the publishing settings' key in this process. The key is never
 * printed or written; the file and the output hold only build ids, commits, times and seconds.
 * Folders as `fleet-health.mjs` resolves them.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildPhases } from "../src/app/(control-plane)/restoria/publish/build-phases.ts";
import { buildLogsCall, RECENT_BUILDS } from "../src/app/(control-plane)/restoria/publish/builds.ts";
import { recentBuilds } from "../src/app/(control-plane)/restoria/publish/provision-builds.ts";
import { resolveFolders } from "./fleet-health.mjs";

const DEFAULT_LAST = 5;
/** Slug and label become part of a file name. */
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const PHASE_NAMES = ["initializing", "cloning", "installing", "building", "deploying", "total"];

/** `--last` and the rest of the command line, or an error naming what is wrong. */
export function parseArguments(argv) {
  const options = { slug: null, label: null, last: DEFAULT_LAST, sites: null, data: null };
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === "--label") options.label = argv[++index];
    else if (argument === "--last") options.last = argv[++index];
    else if (argument === "--sites") options.sites = argv[++index];
    else if (argument === "--data") options.data = argv[++index];
    else if (argument.startsWith("--") || options.slug !== null) throw new Error(`Unknown option ${argument}`);
    else options.slug = argument;
  }
  if (!SAFE_NAME.test(options.slug ?? "")) throw new Error("Name the site: build-phases.mjs <slug> --label <variant> --last <n>");
  if (!SAFE_NAME.test(options.label ?? "")) throw new Error("--label needs a short name made of letters, digits, dots, dashes and underscores");
  const last = Number(options.last);
  if (!Number.isInteger(last) || last < 1 || last > RECENT_BUILDS) throw new Error(`--last needs a whole number from 1 to ${RECENT_BUILDS}`);
  return { ...options, last };
}

/** The Cloudflare account and Worker of the site, from its `site.json`. */
function readCloudflareTarget(sitesDir, slug) {
  const file = join(sitesDir, slug, "site.json");
  if (!existsSync(file)) throw new Error(`No site "${slug}" in ${sitesDir}`);
  const cloudflare = JSON.parse(readFileSync(file, "utf8"))?.deploy?.cloudflare;
  if (!cloudflare?.accountId || !cloudflare.workerName) throw new Error(`Site "${slug}" has no Cloudflare Worker recorded: it was not published yet`);
  return { accountId: cloudflare.accountId, workerName: cloudflare.workerName };
}

/** The median of the numbers, or `null` for none; an even count gives the middle pair's mean. */
export function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return Math.round(value * 1000) / 1000;
}

/** The median of each phase over `measured` (`{phases}` entries); a null phase is left out. */
function medianPhases(measured) {
  return Object.fromEntries(
    PHASE_NAMES.map((name) => [name, median(measured.map((entry) => entry.phases[name]).filter((seconds) => seconds !== null))]),
  );
}

const shown = (seconds) => (seconds === null ? "-" : `${seconds}s`);

/** One table line: the build, its commit and the phase seconds. */
function formatLine(entry) {
  const phases = PHASE_NAMES.map((name) => `${name} ${shown(entry.phases[name])}`).join("  ");
  return `${(entry.buildUuid ?? "").slice(0, 8)}  ${(entry.commitSha ?? "no commit").slice(0, 7)}  ${entry.startedAt ?? "no time"}  ${phases}`;
}

/** The newest `last` builds, newest first (a build without a time goes last). */
function newestFirst(builds, last) {
  const time = (build) => Date.parse(build.createdOn ?? "") || 0;
  return [...builds].sort((left, right) => time(right) - time(left)).slice(0, last);
}

/**
 * Measure and save. `cf` is the Cloudflare client (`get`, `getOrNull`); the test gives a fake one. Returns the file
 * written, its entries and the medians; `print` receives the output lines.
 */
export async function main({ cf, options, sitesDir, dataDir, now = new Date(), print = console.log }) {
  const { accountId, workerName } = readCloudflareTarget(sitesDir, options.slug);
  const builds = newestFirst(await recentBuilds(cf, accountId, workerName), options.last);
  if (builds.length === 0) throw new Error(`Cloudflare lists no builds for "${options.slug}"`);
  const entries = [];
  for (const build of builds) {
    const answer = await cf.getOrNull(buildLogsCall(accountId, build.uuid).path);
    const lines = answer && Array.isArray(answer.lines) ? answer.lines : [];
    entries.push({ buildUuid: build.uuid, commitSha: build.commitSha, startedAt: build.createdOn, phases: buildPhases(lines) });
  }
  const outDir = join(dataDir, "build-phases");
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, `${options.slug}-${options.label}-${now.toISOString().slice(0, 10)}.json`);
  // Written beside and renamed over, so a stopped run never leaves half a file.
  writeFileSync(`${file}.tmp`, `${JSON.stringify(entries, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
  for (const entry of entries) print(formatLine(entry));
  const medians = medianPhases(entries);
  print(`median of ${entries.length}  ${PHASE_NAMES.map((name) => `${name} ${shown(medians[name])}`).join("  ")}`);
  print(`saved ${file}`);
  return { file, entries, medians };
}

/** The real client: the publishing settings' key, read in this process only. */
async function realClient() {
  const publish = new URL("../src/app/(control-plane)/restoria/publish/", import.meta.url);
  const { requireSecrets } = await import(new URL("secrets.ts", publish).href);
  const { cloudflareClient } = await import(new URL("http.ts", publish).href);
  const secrets = await requireSecrets();
  return cloudflareClient({ token: secrets.cloudflareApiToken, fetch: globalThis.fetch, readOnly: true });
}

async function run() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const { dataDir, sitesDir } = resolveFolders(options);
  try {
    await main({ cf: await realClient(), options, sitesDir, dataDir });
  } catch (error) {
    console.error(`Build phases: ${error.message}`);
    process.exit(1);
  }
}

// Only when run as a script: a test imports the functions without measuring anything.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await run();
