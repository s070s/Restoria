import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import type { HttpFetch } from "../publish/http";
import { EMPTY_ACCOUNTS } from "./client-accounts";
import type { ClientFields, ClientStatus } from "./client-rules";
import { createClient, updateClient } from "./clients";
import { migrateControlPlaneDb } from "./db";
import { checkWaitingDns, forgetOnboardingFacts, readOnboardingBoard, readOnboardingBoardPage, readOnboardingInputs } from "./onboarding-board-read";
import { BOARD_ROW_LIMIT, type BoardRow } from "./onboarding-board";
import { createSite, renameSite } from "./sites";
import { filesReadBy } from "./test-kit";

/**
 * RS-ONBOARD-07: the board read from a temp sites folder and an in-memory control-plane database (fake sites and clients
 * only), and «Έλεγχος ξανά» asking public DNS with GET only, through a fake fetch (no network in a test).
 */

const NOW = Date.parse("2026-11-19T12:00:00.000Z");

const row = (slug: string, dnsDomain: string | null): BoardRow => ({
  slug,
  name: slug,
  stepId: "domain",
  stepTitle: "Τομέας",
  holder: "doctor",
  days: 1,
  dnsDomain,
});

function fakeFetch(answers: Record<string, { status: number; servers: string[] } | "fail">, seen: { url: string; method: string | undefined }[]): HttpFetch {
  return async (url, init) => {
    seen.push({ url: String(url), method: init?.method });
    const name = new URL(String(url)).searchParams.get("name") ?? "";
    const answer = answers[name];
    if (!answer || answer === "fail") return new Response("no", { status: 500 });
    const records = answer.servers.map((data) => ({ type: 2, data: `${data}.` }));
    return new Response(JSON.stringify({ Status: answer.status, ...(records.length > 0 ? { Answer: records } : {}) }), { status: 200 });
  };
}

test("only the sites with a planned domain are asked, each with a GET for its NS records, and the findings differ", async () => {
  const seen: { url: string; method: string | undefined }[] = [];
  const results = await checkWaitingDns(
    [row("a", "a.gr"), row("b", "b.gr"), row("c", "c.gr"), row("d", null), row("e", "e.gr")],
    fakeFetch(
      {
        "a.gr": { status: 0, servers: ["x.ns.cloudflare.com", "y.ns.cloudflare.com"] },
        "b.gr": { status: 0, servers: ["ns1.papaki.gr"] },
        "c.gr": "fail",
        "e.gr": { status: 3, servers: [] },
      },
      seen,
    ),
  );
  assert.deepEqual(results, { a: "pointed", b: "registrar", c: "unreadable", e: "notBought" });
  assert.equal(seen.length, 4);
  assert.ok(seen.every((call) => call.method === "GET" && call.url.includes("type=NS")));
});

const ENV_KEYS = ["RESTORIA_SITES_DIR"] as const;

/** A temp sites folder as `RESTORIA_SITES_DIR` for the test; the environment and the folder are put back after it. */
function workspace(t: TestContext): string {
  const base = mkdtempSync(join(tmpdir(), "restoria-board-"));
  const root = join(base, "sites");
  mkdirSync(root);
  const previous = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  process.env.RESTORIA_SITES_DIR = root;
  forgetOnboardingFacts();
  t.after(() => {
    for (const key of ENV_KEYS) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
    forgetOnboardingFacts();
    rmSync(base, { recursive: true, force: true });
  });
  return root;
}

function memory(): DatabaseSync {
  const database = new DatabaseSync(":memory:");
  migrateControlPlaneDb(database);
  return database;
}

function blankSite(slug: string): void {
  createSite({ slug, displayName: `Ιστότοπος ${slug}`, source: { kind: "blank", vertical: "doctor" } });
}

function fields(name: string, siteSlug: string, status: ClientStatus = "client"): ClientFields {
  return {
    name,
    status,
    specialtyId: "",
    city: "",
    email: "",
    phone: "",
    notes: "",
    siteSlug,
    accounts: EMPTY_ACCOUNTS,
  };
}

const slugsOf = (db: DatabaseSync) => readOnboardingInputs(db).map((input) => input.slug).sort();

test("an empty sites folder and no clients make an empty board", (t) => {
  workspace(t);
  const db = memory();
  assert.deepEqual(readOnboardingInputs(db), []);
  assert.deepEqual(readOnboardingBoard(NOW, db), []);
});

test("the page read gives the first rows with the whole count, and every row when no limit is given (UXF-26)", (t) => {
  workspace(t);
  const db = memory();
  const slugs = ["s1", "s2", "s3", "s4", "s5", "s6", "s7"];
  for (const slug of slugs) {
    blankSite(slug);
    createClient(fields(`Πελάτης ${slug}`, slug), db);
  }
  const limited = readOnboardingBoardPage(NOW, BOARD_ROW_LIMIT, db);
  assert.equal(limited.total, 7, "the count is the whole board");
  assert.equal(limited.rows.length, 5, "only the limit is drawn");
  const everything = readOnboardingBoardPage(NOW, null, db);
  assert.equal(everything.total, 7, "the same count");
  assert.equal(everything.rows.length, 7);
  assert.deepEqual(
    limited.rows.map((boardRow) => boardRow.slug),
    everything.rows.slice(0, 5).map((boardRow) => boardRow.slug),
    "the limited page is the head of the full one",
  );
});

test("clients handed over or lost are not listed,a site with two records is listed once, a site with no client is not listed", (t) => {
  workspace(t);
  const db = memory();
  for (const slug of ["new", "waiting", "done", "gone", "shared", "orphan"]) blankSite(slug);
  createClient(fields("Νέος", "new", "client"), db);
  createClient(fields("Προσφορά", "waiting", "offer"), db);
  createClient(fields("Παραδόθηκε", "done", "handedOver"), db);
  createClient(fields("Χαμένος", "gone", "lost"), db);
  createClient(fields("Πρώτος", "shared"), db);
  createClient(fields("Δεύτερος", "shared"), db);
  createClient(fields("Χωρίς ιστότοπο", ""), db);
  const inputs = readOnboardingInputs(db);
  assert.equal(inputs.filter((input) => input.slug === "shared").length, 1);
  assert.deepEqual(
    readOnboardingBoard(NOW, db).map((boardRow) => boardRow.slug).sort(),
    ["new", "shared", "waiting"],
  );
  assert.ok(!slugsOf(db).includes("orphan"));
});

test("a linked read-only site, a broken document and a missing folder are skipped while the other sites still list", (t) => {
  const root = workspace(t);
  const db = memory();
  blankSite("fine");
  blankSite("repo");
  // A linked repository lies outside the sites folder.
  const repoCopy = join(dirname(root), "repo-copy");
  cpSync(join(root, "repo"), repoCopy, { recursive: true });
  blankSite("broken");
  createSite({ slug: "linked", displayName: "Συνδεδεμένος", source: { kind: "link", path: repoCopy } });
  writeFileSync(join(root, "broken", "content", "content.json"), "{ not json", "utf8");
  for (const slug of ["fine", "linked", "broken", "ghost"]) createClient(fields(`Πελάτης ${slug}`, slug), db);
  assert.deepEqual(slugsOf(db), ["fine"]);
});

test("an unchanged site is not read again, a changed one is, and a changed «Λογαριασμοί» flag reaches the facts", (t) => {
  const root = workspace(t);
  const db = memory();
  blankSite("a");
  blankSite("b");
  createClient(fields("Α", "a"), db);
  const second = createClient(fields("Β", "b"), db);
  const first = readOnboardingInputs(db);
  assert.equal(first.length, 2);

  const unchanged = filesReadBy(root, () => void readOnboardingInputs(db));
  assert.deepEqual(unchanged.filter((path) => path.endsWith("content.json")), [], "an unchanged site's document was read again");

  renameSite("a", "Νέο όνομα");
  const changed = filesReadBy(root, () => void readOnboardingInputs(db));
  assert.ok(changed.some((path) => path === join(root, "a", "content", "content.json")), "the changed site was not read again");
  assert.ok(!changed.some((path) => path.includes(`${join(root, "b")}`) && path.endsWith("content.json")), "the other site was read again");

  assert.equal(readOnboardingInputs(db).find((input) => input.slug === "b")?.facts.accountsRecorded, false);
  updateClient(second.client.id, { ...fields("Β", "b"), accounts: { ...EMPTY_ACCOUNTS, cloudflare: { ...EMPTY_ACCOUNTS.cloudflare, login: "dr-b@example.test" } } }, db);
  assert.equal(readOnboardingInputs(db).find((input) => input.slug === "b")?.facts.accountsRecorded, true);
});
