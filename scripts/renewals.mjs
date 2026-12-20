#!/usr/bin/env node
/**
 * The renewals list (RS-SCALE-07): every date that can stop a site, in one list for the Owner, without the editor open.
 *
 *   domain       the domain's expiry date the editor remembers (`<data>/domain-expiry.json`, from «Τομείς»: the public RDAP
 *                answer or the date typed by hand, `.gr` always by hand), for every site with a connected domain, as in «Τομείς»,
 *                with or without a client (a site with no client is listed as «no client linked»)
 *   brevo_key    the expiry date of the client's Brevo API key, written on his «Πελάτες» record (HUMAN-AND-HANDOVER-STEPS,
 *                the newsletter recipe): a line of his notes that has «Brevo», the word «λήξη», «expires» or «expiry», and
 *                the date as YYYY-MM-DD, e.g. `Brevo key expires: 2027-03-15`
 *
 *   node scripts/renewals.mjs [--data <folder>] [--sites <folder>]
 *
 * It prints the dates already past and those in the next 90 days in two sections, «Act now» (past or within 60 days) and
 * «Coming» (61 to 90 days), then names every connected domain with no date and every client whose Brevo line has no readable
 * date, and writes the whole list, one line per client and date,
 * sorted by date, to `<data>/renewals/renewals.csv` (overwritten each run). The Brevo idle reminder needs no date: the
 * site's own Worker sends it on fixed calendar dates (`src/worker/brevo-idle-reminder.ts`). Nothing is sent anywhere and
 * no key file is read; the client list is opened read-only. Schedule it weekly with Windows Task Scheduler
 * (docs/developer/RUNBOOK/, «Renewals list»). Folders are found as in `fleet-health.mjs`. Exit code 0; 2 when the data folder or
 * the client list cannot be read, when the sites folder cannot be read or holds no site, or when --sites or --data has no folder.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { resolveFolders } from "./fleet-health.mjs";

const DATABASE_NAME = "control-plane.db";
const DOMAIN_STORE_NAME = "domain-expiry.json";
const CSV_FOLDER = "renewals";
const CSV_NAME = "renewals.csv";
const LOOK_AHEAD_DAYS = 90;
/** The line of the runbook table and of «Τομείς»: a date this close (or past) is «Act now». */
const ACT_WITHIN_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;
const BREVO_EXPIRY_WORD = /λήξη|λήγει|expires|expiry/i;
/** A date not glued to other digits, so `20270-03-150` is none. */
const ISO_DAY_IN_TEXT = /(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g;
const KIND_LABEL = { domain: "domain", brevo_key: "Brevo key" };

/** The UTC midnight of a real `YYYY-MM-DD` date in milliseconds, else `null` (`2027-02-30` is not real). */
function dayStart(value) {
  const match = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? date.getTime() : null;
}

/** The lines of `notes` that have «Brevo» and an expiry word, each with the text after the first expiry word. */
function brevoExpiryLines(notes) {
  const found = [];
  for (const line of String(notes ?? "").split(/\r?\n/)) {
    const word = BREVO_EXPIRY_WORD.exec(line);
    if (/brevo/i.test(line) && word) found.push(line.slice(word.index + word[0].length));
  }
  return found;
}

/** The Brevo key's expiry date written in a client's notes (see the top of this file): the first real date after the expiry word, or `null`. */
export function brevoKeyExpiryOf(notes) {
  for (const afterWord of brevoExpiryLines(notes)) {
    for (const match of afterWord.matchAll(ISO_DAY_IN_TEXT)) {
      if (dayStart(match[0]) !== null) return match[0];
    }
  }
  return null;
}

/** Whether the notes have a Brevo line with an expiry word, readable date or not (so a mistyped date can be reported). */
export function hasBrevoExpiryLine(notes) {
  return brevoExpiryLines(notes).length > 0;
}

function readDomainDates(dataDir) {
  try {
    const store = JSON.parse(readFileSync(join(dataDir, DOMAIN_STORE_NAME), "utf8"));
    const dates = new Map();
    for (const [domain, record] of Object.entries(store ?? {})) {
      if (dayStart(record?.expires) !== null) dates.set(domain, record.expires);
    }
    return dates;
  } catch {
    return new Map();
  }
}

function readClients(dataDir) {
  const file = join(dataDir, DATABASE_NAME);
  try {
    if (!existsSync(file)) throw new Error(`the client list ${file} does not exist.`);
    const database = new DatabaseSync(file, { readOnly: true });
    try {
      return database.prepare("SELECT id, name, notes, site_slug FROM clients ORDER BY id").all();
    } finally {
      database.close();
    }
  } catch (error) {
    throw new Error(`cannot read the client list in ${dataDir}: ${error.message}`);
  }
}

/**
 * `[{ slug, domain }]` for every site with a connected domain, in name order; a domain two sites share is listed once, with the first slug.
 * Walks the sites, as «Τομείς» does, so a domain whose site has no client is still listed, and a wrong sites folder stops the run
 * instead of hiding every domain (AUD-18-a-003, a-004). A site that is a link to a repository (`link`) has no domain of its own here.
 * Throws when the folder cannot be read or holds no site.
 * @param {string} sitesDir
 */
export function readSiteDomains(sitesDir) {
  let entries;
  try {
    entries = readdirSync(sitesDir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith("."));
  } catch (error) {
    throw new Error(`cannot read the sites in ${sitesDir}: ${error.message}`);
  }
  if (entries.length === 0) throw new Error(`cannot read the sites in ${sitesDir}: it holds no site`);
  const found = new Map();
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    let record;
    try {
      record = JSON.parse(readFileSync(join(sitesDir, entry.name, "site.json"), "utf8"));
    } catch {
      continue;
    }
    const domain = record?.deploy?.domain;
    if (record?.link || typeof domain !== "string" || !domain) continue;
    if (!found.has(domain)) found.set(domain, { slug: entry.name, domain });
  }
  return [...found.values()];
}

/**
 * Every dated renewal: `{ clients, withoutDomainDate, rows }`, rows `{ date, kind, client, slug, domain }` sorted by date.
 * A domain row is one per connected domain, with the clients linked to its site joined by « + » (empty when none);
 * `withoutDomainDate` lists `{ domain, slug, client }` for the connected domains with no known date; `brevoWithoutDate` the
 * names of the clients whose notes have a Brevo expiry line with no readable date.
 * Throws when the client list or the sites folder cannot be read.
 * @param {{ dataDir: string, sitesDir: string }} folders
 */
export function runRenewals({ dataDir, sitesDir }) {
  const clients = readClients(dataDir);
  const siteDomains = readSiteDomains(sitesDir);
  const domainDates = readDomainDates(dataDir);
  const domainOfSlug = new Map(siteDomains.map((site) => [site.slug, site.domain]));
  const clientNamesOfSlug = new Map();
  for (const client of clients) {
    const slug = String(client.site_slug ?? "");
    if (slug) clientNamesOfSlug.set(slug, [...(clientNamesOfSlug.get(slug) ?? []), String(client.name)]);
  }
  const rows = [];
  const withoutDomainDate = [];
  const brevoWithoutDate = [];
  for (const { slug, domain } of siteDomains) {
    const domainDate = domainDates.get(domain);
    if (domainDate) rows.push({ date: domainDate, kind: "domain", client: (clientNamesOfSlug.get(slug) ?? []).join(" + "), slug, domain });
    else withoutDomainDate.push({ domain, slug, client: (clientNamesOfSlug.get(slug) ?? []).join(" + ") });
  }
  for (const client of clients) {
    const slug = String(client.site_slug ?? "");
    const keyDate = brevoKeyExpiryOf(client.notes);
    if (keyDate) rows.push({ date: keyDate, kind: "brevo_key", client: String(client.name), slug, domain: domainOfSlug.get(slug) ?? "" });
    else if (hasBrevoExpiryLine(client.notes)) brevoWithoutDate.push(String(client.name));
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.client.localeCompare(b.client) || a.kind.localeCompare(b.kind));
  return { clients: clients.length, withoutDomainDate, brevoWithoutDate, rows };
}

/** One CSV field: a leading = + - @ gets a `'` so a spreadsheet shows text, never runs a formula; quotes doubled where needed. */
function csvField(value) {
  const text = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The whole list as CSV, one line per client and date (the file Excel opens). */
export function renewalsCsv(run) {
  const lines = ["date,kind,client,site,domain", ...run.rows.map((row) => [row.date, row.kind, row.client, row.slug, row.domain].map(csvField).join(","))];
  return `${lines.join("\r\n")}\r\n`;
}

function daysText(days) {
  if (days < 0) return `expired ${-days} day${days === -1 ? "" : "s"} ago`;
  if (days === 0) return "today";
  return `in ${days} day${days === 1 ? "" : "s"}`;
}

/** What a report line is about: the client and domain, or the site when a domain has no client. */
function rowSubject(row) {
  if (!row.client) return `site ${row.slug} (${row.domain}), no client linked`;
  return `${row.client}${row.domain ? ` (${row.domain})` : ""}`;
}

/** The short report: «Act now» (past or within 60 days), «Coming» (61 to 90 days), then what has no date, by name; the rest is only counted. */
export function formatRenewals(run, now = new Date()) {
  const today = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  const daysLeft = (row) => Math.round((dayStart(row.date) - today) / DAY_MS);
  const due = run.rows.filter((row) => daysLeft(row) <= LOOK_AHEAD_DAYS);
  const actNow = due.filter((row) => daysLeft(row) <= ACT_WITHIN_DAYS);
  const coming = due.filter((row) => daysLeft(row) > ACT_WITHIN_DAYS);
  const lines = [`Renewals ${now.toISOString().slice(0, 10)}: ${run.rows.length} dates for ${run.clients} clients, ${due.length} past or within ${LOOK_AHEAD_DAYS} days.`];
  const addSection = (heading, rows) => {
    if (rows.length > 0) lines.push("", heading, ...rows.map((row) => `- ${row.date} ${KIND_LABEL[row.kind]}: ${rowSubject(row)}, ${daysText(daysLeft(row))}`));
  };
  addSection(`Act now: past or within ${ACT_WITHIN_DAYS} days (${actNow.length})`, actNow);
  addSection(`Coming: ${ACT_WITHIN_DAYS + 1} to ${LOOK_AHEAD_DAYS} days (${coming.length})`, coming);
  if (run.withoutDomainDate.length > 0) {
    lines.push("", "Domains with no date yet (open «Τομείς» on the dashboard and press «Έλεγχος τώρα», or «Αλλαγή…» for a .gr):");
    lines.push(...run.withoutDomainDate.map((site) => `- ${site.domain} (site ${site.slug}, ${site.client || "no client linked"})`));
  }
  if (run.brevoWithoutDate.length > 0) {
    lines.push("", "Brevo lines without a readable date (write the date as YYYY-MM-DD in the client's notes):");
    lines.push(...run.brevoWithoutDate.map((name) => `- ${name}`));
  }
  return `${lines.join("\n")}\n`;
}

function parseArguments(argv) {
  const options = { sites: null, data: null };
  for (let index = 0; index < argv.length; index++) {
    const flag = argv[index];
    if (flag === "--sites") options.sites = folderValue(argv[++index], flag);
    else if (flag === "--data") options.data = folderValue(argv[++index], flag);
    else throw new Error(`Unknown option ${flag}`);
  }
  return options;
}

/** The folder after a flag; a missing value (or the next flag) would silently fall back to the default folders. */
function folderValue(value, flag) {
  if (!value || value.startsWith("--")) throw new Error(`${flag} needs a folder`);
  return value;
}

function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const folders = resolveFolders(options);
  let run;
  try {
    run = runRenewals(folders);
  } catch (error) {
    console.error(`Renewals: ${error.message}`);
    process.exit(2);
  }
  process.stdout.write(formatRenewals(run));
  const outDir = join(folders.dataDir, CSV_FOLDER);
  mkdirSync(outDir, { recursive: true });
  // The BOM makes Excel read the file as UTF-8, so Greek names show right.
  writeFileSync(join(outDir, CSV_NAME), `\uFEFF${renewalsCsv(run)}`);
  console.log(`The whole list: ${join(outDir, CSV_NAME)}`);
}

// Only when run as a script: a test imports the functions.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
