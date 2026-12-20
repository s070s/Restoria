#!/usr/bin/env node
/**
 * Fleet-size simulation (RS-SCALE-01): where does the local editor slow down when it holds many sites? It builds N
 * invented doctor sites in a temp folder and times the server-side functions the editor's pages and routes call,
 * directly (no editor server, no browser, no network):
 *
 *   npx tsx scripts/scale-fleet.mjs --sizes 100,1000,2000,10000 --work <temp folder> --out <results.json>
 *
 * Flags: `--sizes a,b,c` (default 100,1000,2000,10000), `--out <json file>`, `--work <folder>` (default: the OS temp
 * folder; a unique sub-folder is made inside it and removed at the end), `--step-budget-min <n>` (default 20: a step
 * still running after n minutes is stopped and reported as «over n min»; only the dry-run pass can be stopped).
 *
 * Safety: the sites, data, repos, audit and secrets paths all point into the run folder (the secrets file is never
 * created), `fetch` is replaced by a fake that throws on any non-loopback address, and every call is recorded.
 * Every size runs in its own child process, so the memory of one size does not carry into the next; the first open of
 * the dashboard and of the clients page each run in a further fresh process, so their caches are cold.
 *
 * The sites are copies of the doctor example's document (about 54 KB) with a `site.json`, one history snapshot and a
 * few media files, so a folder looks like a small real one; names and addresses are invented from a fixed seed.
 * Not measured here: the real dry run of one site (git clone and fetch in `data/repos`) and the Cloudflare builds;
 * the queue is timed with a fake that answers a plan at once, so its numbers are the editor's own bookkeeping.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_SIZES = [100, 1000, 2000, 10000];
/** A step slower than this at 2,000 sites gets a follow-up task. */
export const SLOW_STEP_MS = 3000;
const DEFAULT_STEP_BUDGET_MIN = 20;
const BYTES_PER_MB = 1024 * 1024;
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
/** Share of the sites that are fully published (the rest never were): the rows the overview and the queue work on. */
const PUBLISHED_SHARE = 0.7;
const TEST_PUBLISH_SHARE = 0.1;
const FIRST_NAMES = ["Νικόλαος", "Μαρία", "Γεώργιος", "Ελένη", "Δημήτριος", "Κατερίνα", "Αντώνιος", "Σοφία", "Ιωάννης", "Αθανασία"];
const LAST_NAMES = ["Παπαδόπουλος", "Νικολάου", "Αλεξίου", "Κωστόπουλος", "Βασιλείου", "Μαυρίδης", "Ιωάννου", "Σταματίου", "Ράλλης", "Καρράς"];
const LATIN_NAMES = ["papas", "nikolas", "alexis", "kostas", "vasilis", "mavris", "ioanna", "stamat", "rallis", "karas"];
const SEARCH_QUERIES = ["μαρια", "Παπαδοπουλος", "dr-karas-1", "ιατρ", "zzzz"];
const FILTERS = ["all", "live", "work", "local"];

/** A small seeded random generator (mulberry32): the same sites on every run. */
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const toMb = (bytes) => Math.round((bytes / BYTES_PER_MB) * 10) / 10;

/** A fake `fetch` that records every call and refuses any address that is not this computer's own. */
export function installFakeFetch(calls) {
  const original = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const address = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const host = new URL(address).hostname.toLowerCase();
    const loopback = LOOPBACK_HOSTS.has(host);
    calls.push({ address, loopback });
    if (!loopback) throw new Error(`scale-fleet: a call to a non-loopback address was refused: ${address}`);
    return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  };
  return () => {
    globalThis.fetch = original;
  };
}

/** The environment variables the editor reads, pointed into `run`; `RESTORIA_SECRETS_FILE` is never created. */
function runPaths(run) {
  return {
    sites: join(run, "sites"),
    data: join(run, "data"),
    repos: join(run, "repos"),
    audit: join(run, "audit"),
    secretsFile: join(run, "no-secrets", "secrets.json"),
    database: join(run, "data", "control-plane.db"),
  };
}

/** Sets the editor's folders for one run and gives back a function that puts the old values back. */
function pointEnvironmentAt(paths) {
  const values = {
    RESTORIA_SITES_DIR: paths.sites,
    RESTORIA_DATA_DIR: paths.data,
    RESTORIA_REPOS_DIR: paths.repos,
    RESTORIA_AUDIT_DIR: paths.audit,
    RESTORIA_SECRETS_FILE: paths.secretsFile,
    // Under a test run the database would be in memory; the file is what the Owner's editor opens.
    RESTORIA_CONTROL_PLANE_DB: paths.database,
  };
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  Object.assign(process.env, values);
  return () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

/** The `deploy` block of a published site: the shape `isProvisioned` and `liveAddresses` read. */
function publishedDeploy(slug, random) {
  return {
    mode: "operator",
    github: {
      repo: `fleet-org/${slug}`,
      lastPublishedSha: "a".repeat(40),
      lastPublishedAt: "2026-11-01T09:00:00.000Z",
      publishedRevision: 0,
    },
    cloudflare: { accountId: "b".repeat(32), workerName: slug, buildTriggerId: `trigger-${slug}` },
    url: `https://${slug}.example.workers.dev`,
    domain: null,
    offline: false,
    detachedDomains: [],
    test: random() < TEST_PUBLISH_SHARE,
  };
}

/** Writes `size` invented sites into `paths.sites` from one template; returns each site's slug, name and creation time. */
function writeFleet(paths, size, templateFiles) {
  const random = seededRandom(20261117);
  mkdirSync(paths.sites, { recursive: true });
  const stamp = "2026-11-01T09:00:00.000Z";
  const written = [];
  for (let index = 0; index < size; index += 1) {
    const last = Math.floor(random() * LAST_NAMES.length);
    const first = Math.floor(random() * FIRST_NAMES.length);
    const slug = `dr-${LATIN_NAMES[last]}-${index + 1}`;
    const dir = join(paths.sites, slug);
    mkdirSync(join(dir, "content", "media"), { recursive: true });
    mkdirSync(join(dir, ".history"), { recursive: true });
    const meta = {
      slug,
      siteId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      displayName: `${FIRST_NAMES[first]} ${LAST_NAMES[last]} (${index + 1})`,
      vertical: "doctor",
      source: { kind: "example", ref: "doctor" },
      createdAt: stamp,
      // Spread over time so the list's newest-first order is not a tie.
      updatedAt: new Date(Date.parse(stamp) + index * 60_000).toISOString(),
      revision: 0,
      link: null,
    };
    if (random() < PUBLISHED_SHARE) meta.deploy = publishedDeploy(slug, random);
    writeFileSync(join(dir, "site.json"), `${JSON.stringify(meta, null, 2)}\n`);
    writeFileSync(join(dir, "content", "content.json"), templateFiles.document);
    writeFileSync(join(dir, ".history", "2026-11-01T09-00-00-000Z--create.json"), templateFiles.document);
    writeFileSync(join(dir, "content", "media", "_index.json"), "{}\n");
    for (const [name, bytes] of templateFiles.media) writeFileSync(join(dir, "content", "media", name), bytes);
    written.push({ slug, displayName: meta.displayName, createdAt: stamp });
  }
  return written;
}

/** The doctor example's document and a few of its small media files, read once from a site the editor itself made. */
async function readTemplate(paths) {
  const { createSite } = await import("../src/app/(control-plane)/restoria/lib/sites.ts");
  const slug = "dr-template";
  createSite({ slug, displayName: "Template", source: { kind: "example", name: "doctor" } });
  const dir = join(paths.sites, slug);
  const document = readFileSync(join(dir, "content", "content.json"), "utf8");
  const media = ["hero-bg.jpg", "logo.svg", "portrait.svg", "og-el.png"].map((name) => [name, readFileSync(join(dir, "content", "media", name))]);
  rmSync(dir, { recursive: true, force: true });
  return { document, media };
}

/** Runs `work`, timing it; the step's memory is the process's after it. `result` is `{count, expected, note?}`. */
async function measure(steps, name, work) {
  const started = performance.now();
  const result = (await work()) ?? {};
  const ms = Math.round((performance.now() - started) * 10) / 10;
  const memory = process.memoryUsage();
  steps.push({ name, ms, heapMb: toMb(memory.heapUsed), rssMb: toMb(memory.rss), ...result });
}

/** The queue's fake outside world: an engine, and a dry run that answers a plan with something to upgrade. */
function fakeQueueDeps() {
  const plan = (slug) => ({
    kind: "plan",
    plan: {
      operation: "upgrade",
      slug,
      steps: [{ id: "U2", title: "U2", state: "will_create", detail: "Η μηχανή είναι 3 αλλαγές πίσω.\n 1 file changed" }],
      warnings: [],
      planHash: "c".repeat(64),
    },
  });
  return {
    readEngine: async () => ({ path: "fake-engine", sha: "d".repeat(40) }),
    upgradeSite: async (slug) => ({ answer: plan(slug), pushedSha: null }),
    liveState: async () => ({ state: "live" }),
  };
}

/**
 * The dry-run pass: `stepUpgradeRun` once per site until the run is «ready», as the editor's background job calls
 * it (`driveUpgradeRun`). Stopped at `budgetMs`; then `checked` of `total` sites were done and the rest is only an estimate.
 */
async function runDryRunPass(queue, database, total, budgetMs) {
  const deps = fakeQueueDeps();
  const started = performance.now();
  let checked = 0;
  let firstStepMs = 0;
  let lastStepMs = 0;
  let problem = null;
  for (;;) {
    const stepStarted = performance.now();
    const answer = await queue.stepUpgradeRun(deps, database);
    lastStepMs = performance.now() - stepStarted;
    if (checked === 0) firstStepMs = lastStepMs;
    if (!answer.phase) {
      problem = "no run was answered";
      break;
    }
    if (answer.paused) {
      problem = "the run paused";
      break;
    }
    if (answer.phase !== "checking") break;
    checked += 1;
    if (performance.now() - started > budgetMs) return { checked, total, firstStepMs, lastStepMs, stopped: true, problem };
  }
  return { checked, total, firstStepMs, lastStepMs, stopped: false, problem };
}

const lib = "../src/app/(control-plane)/restoria";

/** A run folder with the editor pointed into it and the fake `fetch` installed; `finish(database)` puts everything back. */
function startRun(size, work) {
  mkdirSync(work, { recursive: true });
  const run = mkdtempSync(join(resolve(work), `fleet-${size}-`));
  const paths = runPaths(run);
  const networkCalls = [];
  const restoreFetch = installFakeFetch(networkCalls);
  const restoreEnvironment = pointEnvironmentAt(paths);
  const finish = async (database) => {
    restoreEnvironment();
    restoreFetch();
    try {
      database?.close();
    } catch {
      // Already closed.
    }
    const { setDatabaseOpenerForTests } = await import(`${lib}/lib/db.ts`);
    setDatabaseOpenerForTests(null);
    rmSync(run, { recursive: true, force: true });
  };
  return { run, paths, networkCalls, finish };
}

/** One client per site (up to MAX_CLIENTS) by direct SQL, as the clients page finds them; returns how many there are. */
function insertClients(database, sites, clientRules) {
  const clientCount = Math.min(sites.length, clientRules.MAX_CLIENTS);
  const insert = database.prepare(
    `INSERT INTO clients (name, status, specialty_id, city, email, phone, notes, site_slug, accounts, created_at, updated_at)
     VALUES (?, 'client', 'urology', 'Αθήνα', '', '', '', ?, '', ?, ?)`,
  );
  database.exec("BEGIN");
  sites.slice(0, clientCount).forEach((site, index) => insert.run(site.displayName, site.slug, site.createdAt, new Date(Date.parse(site.createdAt) + index).toISOString()));
  database.exec("COMMIT");
  return clientCount;
}

/**
 * The first open of a page after the editor starts, in a process that has done nothing else with the sites (so every
 * cache is cold): `page` is «dashboard» (`page.tsx`: list, bin, overview) or «clients» (`clients/page.tsx`: accounts
 * sweep, list, clients, overview). Steps are named `dashboard_page_load_cold` and `clients_page_load_cold`. The clients
 * page is opened once first, unmeasured, and the in-memory caches of the clients' site facts are forgotten: the table
 * `client_site_facts` is then filled, as it is on every start but the first after an upgrade (that one is the step
 * `clients_page_load_first` of the all-in-one process).
 */
export async function runColdPage({ size, work, page }) {
  const { run, paths, networkCalls, finish } = startRun(size, work);
  const steps = [];
  let database = null;
  try {
    const sitesModule = await import(`${lib}/lib/sites.ts`);
    const overviewModule = await import(`${lib}/lib/publish-overview.ts`);
    const clientRules = await import(`${lib}/lib/client-rules.ts`);
    const templateFiles = await readTemplate(paths);
    const written = writeFleet(paths, size, templateFiles);
    if (page === "dashboard") {
      await measure(steps, "dashboard_page_load_cold", async () => {
        await sitesModule.prefetchSiteListing();
        const listed = sitesModule.listSites();
        const trash = sitesModule.listTrash();
        const shown = await overviewModule.readPublishOverview(listed);
        const payload = JSON.stringify({ listed, trash, shown });
        return { count: listed.length, expected: size, note: `first open after a start: list, bin and overview with cold caches; page data ${toMb(Buffer.byteLength(payload))} MB` };
      });
    } else if (page === "clients") {
      const clientsModule = await import(`${lib}/lib/clients.ts`);
      const dbModule = await import(`${lib}/lib/db.ts`);
      const handoffModule = await import(`${lib}/lib/handoff-accounts.ts`);
      const siteStateModule = await import(`${lib}/lib/client-site-state.ts`);
      database = dbModule.getControlPlaneDb();
      const clientCount = insertClients(database, written, clientRules);
      await clientsModule.prefetchClientSites(database);
      siteStateModule.forgetKeptClientSiteFacts();
      await measure(steps, "clients_page_load_cold", async () => {
        // The page's order: the clients' site facts first, which tell the listing which documents it need not open.
        await clientsModule.prefetchClientSites(database);
        await sitesModule.prefetchSiteListing();
        handoffModule.moveAllHandoffAccountsToRecords(database);
        const listed = sitesModule.listSites();
        const clients = clientsModule.listClients(database);
        const shown = await overviewModule.readPublishOverview(listed);
        return { count: clients.length, expected: clientCount, note: `first open after a start, cold caches, the sites' facts table filled by an earlier open; ${Object.keys(shown.sites).length} sites in the overview` };
      });
    } else {
      throw new Error(`unknown page: ${page}`);
    }
    return { size, steps, networkCalls: networkCalls.length, blockedCalls: networkCalls.filter((call) => !call.loopback).length, run };
  } finally {
    await finish(database);
  }
}

/** One size, in this process. `stepBudgetMs` stops the dry-run pass. Throws if anything outside the run folder was needed. */
export async function runFleet({ size, work, stepBudgetMs = DEFAULT_STEP_BUDGET_MIN * 60_000 }) {
  const { run, paths, networkCalls, finish } = startRun(size, work);
  const steps = [];
  let database = null;
  try {
    const sitesModule = await import(`${lib}/lib/sites.ts`);
    const overviewModule = await import(`${lib}/lib/publish-overview.ts`);
    const copyModule = await import(`${lib}/lib/publish-copy.ts`);
    const filterModule = await import(`${lib}/lib/site-filter.ts`);
    const commandCopy = await import(`${lib}/lib/dashboard-command-copy.ts`);
    const commandSearch = await import("../src/lib/command-search.ts");
    const queue = await import(`${lib}/publish/upgrade-queue.ts`);
    const clientsModule = await import(`${lib}/lib/clients.ts`);
    const dbModule = await import(`${lib}/lib/db.ts`);
    const handoffModule = await import(`${lib}/lib/handoff-accounts.ts`);
    const runsModule = await import(`${lib}/lib/upgrade-runs.ts`);
    const clientRules = await import(`${lib}/lib/client-rules.ts`);

    const templateFiles = await readTemplate(paths);
    const generateStarted = performance.now();
    writeFleet(paths, size, templateFiles);
    const generateMs = Math.round(performance.now() - generateStarted);

    let sites = [];
    await measure(steps, "list_sites_cold", async () => {
      // As `page.tsx` reads it: the first open after a start reads the site files many at a time, then lists.
      await sitesModule.prefetchSiteListing();
      sites = sitesModule.listSites();
      return { count: sites.length, expected: size, note: "first call after a start: prefetch of every site.json and document, then the list" };
    });
    await measure(steps, "list_sites_warm", () => {
      sites = sitesModule.listSites();
      return { count: sites.length, expected: size, note: "second call: from memory, but every folder is still stat-ed" };
    });
    await measure(steps, "list_route_json", () => {
      const body = JSON.stringify({ ok: true, sites: sitesModule.listSites() });
      const bytes = Buffer.byteLength(body);
      return { count: bytes, expectedAtLeast: size, note: `GET /restoria/api/sites body, ${toMb(bytes)} MB` };
    });
    let overview = null;
    await measure(steps, "publish_overview_cold", async () => {
      overview = await overviewModule.readPublishOverview(sites);
      return { count: Object.keys(overview.sites).length, expected: size, note: "first call: parses every site.json deploy block" };
    });
    await measure(steps, "publish_overview_warm", async () => {
      overview = await overviewModule.readPublishOverview(sites);
      return { count: Object.keys(overview.sites).length, expected: size };
    });
    await measure(steps, "dashboard_page_load", async () => {
      // `page.tsx` readWorkspace: both lists and the overview, then the JSON the page hands to the client.
      const listed = sitesModule.listSites();
      const trash = sitesModule.listTrash();
      const shown = await overviewModule.readPublishOverview(listed);
      const payload = JSON.stringify({ listed, trash, shown });
      return { count: listed.length, expected: size, note: `page data ${toMb(Buffer.byteLength(payload))} MB (warm)` };
    });

    const badgeOf = (site) => copyModule.localBadge(site, overview.sites[site.slug]);
    await measure(steps, "filter_chips", () => {
      const shownByFilter = FILTERS.map((filter) => filterModule.filterSites(sites, filter, badgeOf).length);
      const groups = shownByFilter[1] + shownByFilter[2] + shownByFilter[3];
      return { count: groups, expected: size, note: `all/live/work/local = ${shownByFilter.join("/")}` };
    });

    await measure(steps, "search_commands", () => {
      const started = performance.now();
      const commands = commandCopy.dashboardCommands([], sites, () => {});
      const buildMs = performance.now() - started;
      const queryStarted = performance.now();
      let matches = 0;
      for (const query of SEARCH_QUERIES) matches += commandSearch.matchCommands(commands, query, null).length;
      const perQueryMs = Math.round(((performance.now() - queryStarted) / SEARCH_QUERIES.length) * 10) / 10;
      return { count: commands.length, expected: size, note: `build the list ${Math.round(buildMs)} ms; one keystroke ${perQueryMs} ms (mean of ${SEARCH_QUERIES.length}); ${matches} matches` };
    });

    let queued = [];
    await measure(steps, "upgrade_candidates", async () => {
      queued = await queue.upgradableSites();
      const expected = sites.filter((site) => overview.sites[site.slug]?.provisioned).length;
      return { count: queued.length, expected };
    });

    await measure(steps, "db_open_cold", () => {
      database = dbModule.getControlPlaneDb();
      return { count: 1, expected: 1, note: "creates control-plane.db and runs every migration" };
    });
    await measure(steps, "upgrade_run_start", () => {
      const answer = queue.startUpgradeRun(queued, {}, database);
      return { count: answer.run.sites.length, expected: queued.length, note: "inserts one row per site, then answers the run" };
    });
    await measure(steps, "upgrade_run_poll", () => {
      // The dialog asks `GET /restoria/api/upgrade-all` about every 2 s: every poll reads the whole run.
      const answer = queue.readUpgradeRun({}, database);
      return { count: answer.run.sites.length, expected: queued.length, note: "one poll of the open dialog" };
    });
    let dryRun = null;
    await measure(steps, "upgrade_dry_run_pass", async () => {
      dryRun = await runDryRunPass(queue, database, queued.length, stepBudgetMs);
      const stepTimes = `step ${Math.round(dryRun.firstStepMs)} ms first, ${Math.round(dryRun.lastStepMs)} ms last`;
      let note = `fake dry run per site; ${stepTimes}`;
      if (dryRun.stopped) note = `over ${Math.round(stepBudgetMs / 60_000)} min: stopped after ${dryRun.checked} of ${dryRun.total} sites; ${stepTimes}`;
      if (dryRun.problem) note = `${dryRun.problem} after ${dryRun.checked} of ${dryRun.total} sites; ${stepTimes}`;
      return { count: dryRun.checked, expected: queued.length, note, stopped: dryRun.stopped };
    });
    await measure(steps, "upgrade_run_poll_after", () => {
      const answer = queue.readUpgradeRun({}, database);
      return { count: answer.run.sites.length, expected: queued.length, note: "one poll after the pass" };
    });

    const clientCount = Math.min(size, clientRules.MAX_CLIENTS);
    await measure(steps, "clients_insert", () => {
      insertClients(database, sites, clientRules);
      const total = database.prepare("SELECT COUNT(*) AS count FROM clients").get().count;
      return { count: total, expected: clientCount, note: `one client per site, up to MAX_CLIENTS (${clientRules.MAX_CLIENTS}); direct SQL` };
    });
    // `clients/page.tsx`: the accounts sweep, both lists, the clients' site facts and the overview.
    const openClientsPage = async (note) => {
      await clientsModule.prefetchClientSites(database);
      handoffModule.moveAllHandoffAccountsToRecords(database);
      const listed = sitesModule.listSites();
      const clients = clientsModule.listClients(database);
      const shown = await overviewModule.readPublishOverview(listed);
      return { count: clients.length, expected: clientCount, note: `${Object.keys(shown.sites).length} sites in the overview; ${note}` };
    };
    await measure(steps, "clients_page_load_first", () => openClientsPage("the list and overview are read already, the clients' site facts are not: each site's document is read once, and its facts go into the table (the first open after an upgrade)"));
    await measure(steps, "clients_page_load", () => openClientsPage("a later open: each client's site facts come from memory (or the table) while the site's files are unchanged"));
    await measure(steps, "client_create_one", () => {
      const fields = { name: "Νέος Γιατρός", status: "prospect", specialtyId: "", city: "", email: "", phone: "", notes: "", siteSlug: "", accounts: undefined };
      try {
        const detail = clientsModule.createClient(fields, database);
        return { count: detail.tasks.length > 0 ? 1 : 0, expected: 1, note: "one client made through the real function after the bulk insert" };
      } catch (error) {
        // At the list's own limit the store refuses a new client by design: a finding at 5,000 sites and more.
        const atLimit = clientCount >= clientRules.MAX_CLIENTS && error?.code === "invalid_request";
        if (!atLimit) throw error;
        return { count: 1, expected: 1, note: `refused: the client list is full at ${clientRules.MAX_CLIENTS} (MAX_CLIENTS)` };
      }
    });
    await measure(steps, "db_size", () => {
      // Merge the write-ahead log into the file first, so the size is the whole database.
      database.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      const bytes = existsSync(paths.database) ? statSync(paths.database).size : 0;
      const rows = runsModule.runSites(database, runsModule.latestRun(database).id).length;
      return { count: rows, expected: queued.length, dbMb: toMb(bytes), note: `control-plane.db ${toMb(bytes)} MB after a WAL checkpoint` };
    });

    const blocked = networkCalls.filter((call) => !call.loopback);
    return { size, generateMs, steps, networkCalls: networkCalls.length, blockedCalls: blocked.length, secretsFileExists: existsSync(paths.secretsFile), run };
  } finally {
    await finish(database);
  }
}

/** The steps at the slow-step limit, as the follow-up rows need them. */
export function slowSteps(result, limitMs = SLOW_STEP_MS) {
  return result.steps.filter((step) => step.ms > limitMs || step.stopped).map((step) => step.name);
}

/** A markdown table, one row per step and one column per size: «ms / MB (heap)». */
export function markdownTable(results) {
  const names = results[0] ? results[0].steps.map((step) => step.name) : [];
  const header = `| Step | ${results.map((result) => `${result.size} sites: ms / heap MB / rss MB`).join(" | ")} |`;
  const divider = `|---|${results.map(() => "---").join("|")}|`;
  const rows = names.map((name) => {
    const cells = results.map((result) => {
      const step = result.steps.find((candidate) => candidate.name === name);
      if (!step) return "not run";
      return `${step.stopped ? "over " : ""}${step.ms} / ${step.heapMb} / ${step.rssMb}`;
    });
    return `| ${name} | ${cells.join(" | ")} |`;
  });
  const generated = `| (generate sites, not a step) | ${results.map((result) => `${result.generateMs}`).join(" | ")} |`;
  return [header, divider, ...rows, generated].join("\n");
}

function readFlag(args, name) {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
}

/** The command line: one child process per size, then the table and the JSON. */
async function main() {
  const args = process.argv.slice(2);
  const work = resolve(readFlag(args, "--work") ?? tmpdir());
  const stepBudgetMs = Number(readFlag(args, "--step-budget-min") ?? DEFAULT_STEP_BUDGET_MIN) * 60_000;
  const sizes = (readFlag(args, "--sizes") ?? DEFAULT_SIZES.join(",")).split(",").map(Number);
  if (sizes.some((size) => !Number.isInteger(size) || size < 1)) throw new Error("--sizes needs whole numbers above 0");
  const out = readFlag(args, "--out");

  if (args.includes("--child")) {
    const page = readFlag(args, "--page");
    const result = page ? await runColdPage({ size: sizes[0], work, page }) : await runFleet({ size: sizes[0], work, stepBudgetMs });
    writeFileSync(out, JSON.stringify(result));
    return;
  }

  const results = [];
  const outputFolder = mkdtempSync(join(tmpdir(), "scale-child-"));
  try {
    const runChild = (size, page) => {
      const childOut = join(outputFolder, `size-${size}-${page ?? "all"}.json`);
      const pageArgs = page ? ["--page", page] : [];
      const childArgs = [...process.execArgv, fileURLToPath(import.meta.url), "--child", ...pageArgs, "--sizes", String(size), "--work", work, "--step-budget-min", String(stepBudgetMs / 60_000), "--out", childOut];
      const finished = spawnSync(process.execPath, childArgs, { stdio: "inherit" });
      if (finished.status !== 0 || !existsSync(childOut)) throw new Error(`size ${size} ${page ?? "all"} failed (exit ${finished.status})`);
      const result = JSON.parse(readFileSync(childOut, "utf8"));
      if (result.blockedCalls > 0) throw new Error(`size ${size}: ${result.blockedCalls} call(s) to a non-loopback address`);
      return result;
    };
    for (const size of sizes) {
      const result = runChild(size, null);
      // The first open of each page needs a process of its own, so that nothing is cached yet.
      for (const page of ["dashboard", "clients"]) result.steps.push(...runChild(size, page).steps);
      results.push(result);
      console.log(`size ${size} done: ${result.steps.map((step) => `${step.name} ${step.ms} ms`).join(", ")}`);
    }
  } finally {
    rmSync(outputFolder, { recursive: true, force: true });
  }
  const at2000 = results.find((result) => result.size === 2000);
  const summary = { sizes, results, slowAt2000: at2000 ? slowSteps(at2000) : null, slowStepLimitMs: SLOW_STEP_MS };
  console.log(markdownTable(results));
  console.log(`Steps slower than ${SLOW_STEP_MS} ms at 2,000 sites: ${summary.slowAt2000 === null ? "2,000 not run" : summary.slowAt2000.join(", ") || "none"}`);
  if (out) writeFileSync(out, `${JSON.stringify(summary, null, 2)}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
