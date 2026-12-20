#!/usr/bin/env node
/**
 * Switches one site that has no Workers Builds trigger yet to the direct road, or back (RS-SCALE-10): the site is built on
 * this PC and uploaded with the publishing settings' Cloudflare key, so it needs no Doctor build key and no Cloudflare
 * GitHub connection (docs/developer/RUNBOOK/, «Direct deploy from this PC»).
 *
 *   npx tsx scripts/site-direct-deploy.mjs <slug> on|off [--sites <folder>] [--data <folder>]
 *
 * It changes only `deploy.directDeploy` of the site's `site.json` (`on` sets it to true, `off` removes the key) and
 * stamps the change (`stampDeployChange`), so the GitHub backup sees it. It refuses, exit code 1 with one sentence, a site
 * that is unknown, whose site.json is not a site record (JSON with a siteId) (or whose deploy block is not an object), or that already
 * has a build trigger (`deploy.cloudflare.buildTriggerId`: switch such a site by setting it up
 * again, never here). It reads no key. Exit code 2: the command line is wrong. Folders as `fleet-health.mjs` resolves them.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mergeDeploy, parseDeploy, stampDeployChange } from "../src/app/(control-plane)/restoria/lib/deploy-settings.ts";
import { resolveFolders } from "./fleet-health.mjs";

const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;

const isPlainObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/** `<slug> on|off` and the folder options, or an error naming what is wrong. */
export function parseArguments(argv) {
  const options = { slug: null, on: null, sites: null, data: null };
  const positional = [];
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === "--sites") options.sites = argv[++index];
    else if (argument === "--data") options.data = argv[++index];
    else if (argument.startsWith("--")) throw new Error(`Unknown option ${argument}`);
    else positional.push(argument);
  }
  const [slug, mode] = positional;
  if (positional.length !== 2 || !SLUG.test(slug) || (mode !== "on" && mode !== "off")) {
    throw new Error("Use: site-direct-deploy.mjs <slug> on|off [--sites <folder>]");
  }
  return { ...options, slug, on: mode === "on" };
}

/**
 * Sets or clears `deploy.directDeploy` in `<sitesDir>/<slug>/site.json`; the sentence to print. Throws an `Error` with
 * the reason when the site is unknown, its site.json is not JSON or not a site record with a siteId (AUD-07-c-001), its deploy
 * block is not an object (AUD-07-c-002) or it has a build trigger.
 */
export function switchDirectDeploy({ sitesDir, slug, on, now = new Date() }) {
  const file = join(sitesDir, slug, "site.json");
  if (!existsSync(file)) throw new Error(`No site "${slug}" in ${sitesDir}`);
  let record;
  try {
    record = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new Error(`The site.json of "${slug}" cannot be read as JSON (${file}): nothing was changed`);
  }
  // The editor takes the slug from the folder name and needs a siteId (`parseMeta` in lib/sites.ts), so those decide what a site record is.
  if (!isPlainObject(record) || typeof record.siteId !== "string" || !record.siteId) {
    throw new Error(`The site.json of "${slug}" is not a site record (${file}): nothing was changed`);
  }
  if (record.deploy !== undefined && !isPlainObject(record.deploy)) {
    throw new Error(`The deploy block of "${slug}" is not an object (${file}): nothing was changed`);
  }
  if (record.deploy?.cloudflare?.buildTriggerId) {
    throw new Error(`Site "${slug}" already builds on Cloudflare (it has a build trigger): it cannot be switched here`);
  }
  const merged = stampDeployChange(record.deploy, mergeDeploy(record.deploy, { directDeploy: on }), now);
  if (!parseDeploy(merged)) throw new Error(`The deploy settings of "${slug}" would not be valid: nothing was changed`);
  // Written beside and renamed over, so a stopped run never leaves half a file.
  writeFileSync(`${file}.tmp`, `${JSON.stringify({ ...record, deploy: merged }, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
  return on ? `Site "${slug}" now builds on this PC and uploads with the publishing settings' key.` : `Site "${slug}" is back on the Workers Builds road.`;
}

function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const { sitesDir } = resolveFolders(options);
  try {
    console.log(switchDirectDeploy({ sitesDir, slug: options.slug, on: options.on }));
  } catch (error) {
    console.error(`Direct deploy: ${error.message}`);
    process.exit(1);
  }
}

// Only when run as a script: a test imports the functions without changing a site.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
