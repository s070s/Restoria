import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { brevoKeyExpiryOf, formatRenewals, hasBrevoExpiryLine, renewalsCsv, runRenewals } from "../../../../../scripts/renewals.mjs";

/**
 * The renewals list (`scripts/renewals.mjs`, RS-SCALE-07): every date that can stop a site, one row per client and
 * date, read from the editor's data folder (client list, site records, remembered domain expiry dates). Temp folders
 * only; nothing is asked of the network and no key file is read. The clock is a fixed `Date`, the zone is pinned.
 */
process.env.TZ = "Europe/Athens";

const NOW = new Date("2026-11-19T10:00:00.000Z");

interface FakeClient {
  name: string;
  notes?: string;
  slug?: string;
  domain?: string | null;
  expires?: string | null;
}

/** A data folder with a clients table, site records and `domain-expiry.json`, built from `clients`. */
function makeFolders(clients: FakeClient[]): { root: string; dataDir: string; sitesDir: string } {
  const root = mkdtempSync(join(tmpdir(), "renewals-"));
  const dataDir = join(root, "data");
  const sitesDir = join(dataDir, "sites");
  mkdirSync(sitesDir, { recursive: true });
  const database = new DatabaseSync(join(dataDir, "control-plane.db"));
  database.exec("CREATE TABLE clients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, status TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', site_slug TEXT NOT NULL DEFAULT '')");
  const insert = database.prepare("INSERT INTO clients (name, status, notes, site_slug) VALUES (?, 'client', ?, ?)");
  const store: Record<string, unknown> = {};
  database.exec("BEGIN");
  clients.forEach((client, index) => {
    const slug = client.slug ?? `site-${index}`;
    insert.run(client.name, client.notes ?? "", client.slug === "" ? "" : slug);
    if (client.slug === "") return;
    mkdirSync(join(sitesDir, slug), { recursive: true });
    const deploy = client.domain === null ? {} : { domain: client.domain ?? `d${index}.gr` };
    writeFileSync(join(sitesDir, slug, "site.json"), JSON.stringify({ deploy }));
    const domain = (deploy as { domain?: string }).domain;
    if (domain && client.expires) store[domain] = { expires: client.expires, autoRenew: null, source: "manual", checkedAt: null };
  });
  database.exec("COMMIT");
  database.close();
  writeFileSync(join(dataDir, "domain-expiry.json"), JSON.stringify(store));
  return { root, dataDir, sitesDir };
}

test("brevoKeyExpiryOf reads the dated Brevo line of the notes, ignoring other dates and bad ones", () => {
  assert.equal(brevoKeyExpiryOf("Brevo key expires: 2027-03-15"), "2027-03-15");
  assert.equal(brevoKeyExpiryOf("τηλέφωνο 2026-01-01\r\nBrevo κλειδί λήξη 2027-06-30\r\nάλλο"), "2027-06-30");
  assert.equal(brevoKeyExpiryOf("Brevo key expiry 2027-02-30"), null, "not a real date");
  assert.equal(brevoKeyExpiryOf("domain expires 2027-03-15"), null, "no Brevo on the line");
  assert.equal(brevoKeyExpiryOf("Brevo account made 2027-03-15"), null, "no expiry word");
  assert.equal(brevoKeyExpiryOf(""), null);
  assert.equal(brevoKeyExpiryOf("Brevo key made 2026-11-19, expires 2027-11-19"), "2027-11-19", "the date after the expiry word");
  assert.equal(brevoKeyExpiryOf("Brevo key expires: 20270-03-150"), null, "digits around the date are no date");
  assert.equal(brevoKeyExpiryOf("Brevo key expires 2027-02-30, later 2027-03-01"), "2027-03-01", "the first VALID date after the word");
  assert.equal(brevoKeyExpiryOf("Brevo κλειδί λήγει 2027-04-01"), "2027-04-01", "«λήγει» is an expiry word");
  assert.equal(hasBrevoExpiryLine("Brevo key expiry 2027-02-30"), true);
  assert.equal(hasBrevoExpiryLine("Brevo key expires soon"), true);
  assert.equal(hasBrevoExpiryLine("Brevo account made 2027-03-15"), false);
  assert.equal(hasBrevoExpiryLine(""), false);
});

test("2,000 clients: every domain date and every Brevo key date is in the list, sorted by date", () => {
  const clients: FakeClient[] = [];
  for (let index = 0; index < 2000; index++) {
    const day = String((index % 28) + 1).padStart(2, "0");
    clients.push({
      name: `Client ${index}`,
      expires: `2027-${String((index % 12) + 1).padStart(2, "0")}-${day}`,
      // Every second client also has a typed Brevo key date.
      notes: index % 2 === 0 ? `Brevo key expires: 2028-${String((index % 12) + 1).padStart(2, "0")}-${day}` : "",
    });
  }
  const folders = makeFolders(clients);
  try {
    const run = runRenewals(folders);
    assert.equal(run.clients, 2000);
    const domainRows = run.rows.filter((row: { kind: string }) => row.kind === "domain");
    const brevoRows = run.rows.filter((row: { kind: string }) => row.kind === "brevo_key");
    assert.equal(domainRows.length, 2000);
    assert.equal(brevoRows.length, 1000);
    assert.equal(run.rows.length, 3000);
    // Every client's own date is the one in the row.
    assert.equal(domainRows.find((row: { client: string }) => row.client === "Client 5")?.date, "2027-06-06");
    assert.equal(brevoRows.find((row: { client: string }) => row.client === "Client 4")?.date, "2028-05-05");
    const dates = run.rows.map((row: { date: string }) => row.date);
    assert.deepEqual(dates, [...dates].sort());
    const csv = renewalsCsv(run);
    assert.equal(csv.trim().split("\n").length, 3001, "a header and one line per date");
    assert.match(csv, /^date,kind,client,site,domain\r?\n/);
    assert.ok(formatRenewals(run, NOW).length > 0);
  } finally {
    rmSync(folders.root, { recursive: true, force: true });
  }
});

test("clients without a date are named, not listed as dated rows; a client with no site still lists his Brevo date", () => {
  const folders = makeFolders([
    { name: "Has both", expires: "2027-01-10", notes: "Brevo key expires: 2027-02-10" },
    { name: "No expiry typed" },
    { name: "No domain", domain: null },
    { name: "No site yet", slug: "", notes: "Brevo key expires: 2027-03-10" },
  ]);
  try {
    const run = runRenewals(folders);
    assert.deepEqual(
      run.rows.map((row: { client: string; kind: string }) => `${row.client}:${row.kind}`),
      ["Has both:domain", "Has both:brevo_key", "No site yet:brevo_key"],
    );
    assert.deepEqual(run.withoutDomainDate, [{ domain: "d1.gr", slug: "site-1", client: "No expiry typed" }], "only the client whose domain has no date: no domain, not named");
  } finally {
    rmSync(folders.root, { recursive: true, force: true });
  }
});

test("a Brevo line without a readable date is named and the report says how to write it", () => {
  const folders = makeFolders([
    { name: "Bad date", notes: "Brevo key expires: 20270-03-150" },
    { name: "Good date", notes: "Brevo key expires: 2027-03-15" },
    { name: "No Brevo line", notes: "something else" },
  ]);
  try {
    const run = runRenewals(folders);
    assert.deepEqual(run.brevoWithoutDate, ["Bad date"]);
    assert.equal(run.rows.length, 1);
    const text = formatRenewals(run, NOW);
    assert.match(text, /Brevo lines without a readable date \(write the date as YYYY-MM-DD in the client's notes\):\n- Bad date\n/);
    assert.doesNotMatch(text, /1 clients/);
  } finally {
    rmSync(folders.root, { recursive: true, force: true });
  }
});

test("a client name that starts like a spreadsheet formula is written as text in the CSV", () => {
  const folders = makeFolders([{ name: "=HYPERLINK(1)", expires: "2027-01-10" }, { name: "-1+1", expires: "2027-01-11" }, { name: "Plain, \"quoted\"", expires: "2027-01-12" }]);
  try {
    const csv = renewalsCsv(runRenewals(folders));
    assert.match(csv, /,'=HYPERLINK\(1\),/);
    assert.match(csv, /,'-1\+1,/);
    assert.match(csv, /,"Plain, ""quoted""",/);
  } finally {
    rmSync(folders.root, { recursive: true, force: true });
  }
});

test("the report names the days left, flags expired and near dates, and is plain English", () => {
  const folders = makeFolders([
    { name: "Expired", expires: "2026-11-01" },
    { name: "Soon", expires: "2026-12-10" },
    { name: "Later", expires: "2028-01-10" },
  ]);
  try {
    const text = formatRenewals(runRenewals(folders), NOW);
    assert.match(text, /Expired.*expired 18 days ago/);
    assert.match(text, /Soon.*in 21 days/);
    assert.doesNotMatch(text, /Later/, "a date beyond 90 days is only counted");
    assert.match(text, /3 dates for 3 clients, 2 past or within 90 days/);
    assert.doesNotMatch(text, /practice/i);
  } finally {
    rmSync(folders.root, { recursive: true, force: true });
  }
});

test("the report puts 25 and 60 days under «Act now», 61 under «Coming», and names what has no date", () => {
  const folders = makeFolders([
    { name: "Day 25", expires: "2026-12-14" },
    { name: "Day 60", expires: "2027-01-18" },
    { name: "Day 61", expires: "2027-01-19" },
    { name: "Undated", slug: "undated-site", domain: "undated.example" },
    { name: "Bad brevo", notes: "Brevo key expires: soon" },
  ]);
  try {
    const text = formatRenewals(runRenewals(folders), NOW);
    const comingAt = text.indexOf("Coming: 61 to 90 days (1)");
    assert.ok(text.includes("Act now: past or within 60 days (2)"));
    assert.ok(comingAt > text.indexOf("Act now"));
    assert.ok(text.indexOf("Day 25") > 0 && text.indexOf("Day 25") < comingAt);
    assert.ok(text.indexOf("Day 60") > 0 && text.indexOf("Day 60") < comingAt);
    assert.ok(text.indexOf("Day 61") > comingAt);
    assert.match(text, /\n- undated\.example \(site undated-site, Undated\)\n/);
    assert.match(text, /Domains with no date yet \(open «Τομείς» on the dashboard and press «Έλεγχος τώρα», or «Αλλαγή…» for a \.gr\):/);
    assert.match(text, /\n- Bad brevo\n/);
    assert.doesNotMatch(text, /1 clients/);
  } finally {
    rmSync(folders.root, { recursive: true, force: true });
  }
});

/** A site folder with a `site.json` made from `record`, and, when `expires` is given, its remembered domain date. */
function addSite(folders: { dataDir: string; sitesDir: string }, slug: string, record: unknown, domain?: string, expires?: string): void {
  mkdirSync(join(folders.sitesDir, slug), { recursive: true });
  writeFileSync(join(folders.sitesDir, slug, "site.json"), JSON.stringify(record));
  if (!domain || !expires) return;
  const storeFile = join(folders.dataDir, "domain-expiry.json");
  const store = JSON.parse(readFileSync(storeFile, "utf8"));
  store[domain] = { expires, autoRenew: null, source: "manual", checkedAt: null };
  writeFileSync(storeFile, JSON.stringify(store));
}

test("a connected domain whose site has no client is listed, and a domain two sites share is listed once", () => {
  const folders = makeFolders([{ name: "Has client", expires: "2026-12-01" }]);
  try {
    addSite(folders, "orphan-site", { deploy: { domain: "orphan-test.example" } }, "orphan-test.example", "2026-11-29");
    addSite(folders, "shared-a", { deploy: { domain: "shared.example" } }, "shared.example", "2027-05-01");
    addSite(folders, "shared-b", { deploy: { domain: "shared.example" } });
    addSite(folders, "linked", { link: { path: "x" }, deploy: { domain: "linked.example" } }, "linked.example", "2027-05-02");
    mkdirSync(join(folders.sitesDir, ".hidden"));
    const run = runRenewals(folders);
    const domainRows = run.rows.filter((row: { kind: string }) => row.kind === "domain");
    assert.deepEqual(
      domainRows.map((row: { client: string; slug: string; domain: string }) => `${row.client}|${row.slug}|${row.domain}`),
      ["|orphan-site|orphan-test.example", "Has client|site-0|d0.gr", "|shared-a|shared.example"],
    );
    assert.match(formatRenewals(run, NOW), /- 2026-11-29 domain: site orphan-site \(orphan-test\.example\), no client linked, in 10 days/);
    assert.match(renewalsCsv(run), /\r\n2026-11-29,domain,,orphan-site,orphan-test\.example\r\n/);
  } finally {
    rmSync(folders.root, { recursive: true, force: true });
  }
});

test("a missing or empty sites folder stops the run instead of hiding every domain", () => {
  const folders = makeFolders([{ name: "One", expires: "2027-01-10" }]);
  try {
    assert.throws(() => runRenewals({ dataDir: folders.dataDir, sitesDir: join(folders.root, "no-such-sites") }), /cannot read the sites in/);
    const emptySites = join(folders.root, "empty-sites");
    mkdirSync(emptySites);
    assert.throws(() => runRenewals({ dataDir: folders.dataDir, sitesDir: emptySites }), /it holds no site/);
  } finally {
    rmSync(folders.root, { recursive: true, force: true });
  }
});

test("the command exits 2 for a missing or empty sites folder and for a flag with no folder", () => {
  const folders = makeFolders([{ name: "One", expires: "2027-01-10" }]);
  try {
    const script = resolve(process.cwd(), "scripts", "renewals.mjs");
    const env = { ...process.env, RESTORIA_DATA_DIR: "", RESTORIA_SITES_DIR: "" };
    const run = (...args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8", env });
    const missingSites = join(folders.root, "no-such-sites");
    const missing = run("--data", folders.dataDir, "--sites", missingSites);
    assert.equal(missing.status, 2);
    assert.ok(missing.stderr.includes(missingSites), missing.stderr);
    const emptySites = join(folders.root, "empty-sites");
    mkdirSync(emptySites);
    const empty = run("--data", folders.dataDir, "--sites", emptySites);
    assert.equal(empty.status, 2);
    assert.ok(empty.stderr.includes(emptySites), empty.stderr);
    const noSitesValue = run("--data", folders.dataDir, "--sites");
    assert.equal(noSitesValue.status, 2);
    assert.match(noSitesValue.stderr, /--sites needs a folder/);
    const noDataValue = run("--sites", folders.sitesDir, "--data", "--sites");
    assert.equal(noDataValue.status, 2);
    assert.match(noDataValue.stderr, /--data needs a folder/);
  } finally {
    rmSync(folders.root, { recursive: true, force: true });
  }
});

test("the command prints the list, writes renewals.csv under <data>/renewals, and sends nothing", () => {
  const folders = makeFolders([{ name: "One", expires: "2027-01-10", notes: "Brevo key expires: 2027-02-10" }]);
  try {
    const script = resolve(process.cwd(), "scripts", "renewals.mjs");
    const result = spawnSync(process.execPath, [script, "--data", folders.dataDir], { encoding: "utf8", env: { ...process.env, RESTORIA_DATA_DIR: "", RESTORIA_SITES_DIR: "" } });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /One/);
    const csvFile = join(folders.dataDir, "renewals", "renewals.csv");
    assert.ok(existsSync(csvFile));
    assert.equal(readFileSync(csvFile, "utf8").charCodeAt(0), 0xfeff, "a UTF-8 BOM, so Excel shows the Greek right");
    assert.equal(readFileSync(csvFile, "utf8").trim().split("\n").length, 3);
    const missing = spawnSync(process.execPath, [script, "--data", join(folders.root, "nowhere")], { encoding: "utf8" });
    assert.equal(missing.status, 2);
  } finally {
    rmSync(folders.root, { recursive: true, force: true });
  }
});
