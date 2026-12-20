import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { checkDomain, forgetAttempts, lookupExpiry, needsAutomaticCheck, parseRdapExpiry, RDAP_USER_AGENT, recordAfterCheck, saveTypedExpiry, type FetchLike } from "./domain-expiry";
import type { DomainRecord } from "./domain-rules";
import { domainStoreFile, parseDomainRecord, parseManualRequest, readDomainStore, saveDomainRecord } from "./domain-store";

/** RDAP answers, the local store and typed-versus-automatic dates (plan 66, D66-5). No network: `fetch` is injected. */

const NOW = Date.UTC(2026, 9, 29, 12, 0);

function tempDataDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "restoria-domains-"));
  const previous = process.env.RESTORIA_DATA_DIR;
  process.env.RESTORIA_DATA_DIR = join(dir, "data");
  forgetAttempts();
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_DATA_DIR;
    else process.env.RESTORIA_DATA_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

function answering(status: number, body: string, seen: string[] = []): FetchLike {
  return async (url) => {
    seen.push(url);
    return new Response(body, { status });
  };
}

const RDAP_BODY = JSON.stringify({ events: [{ eventAction: "registration", eventDate: "2010-01-01T00:00:00Z" }, { eventAction: "expiration", eventDate: "2027-03-15T00:00:00Z" }] });

test("parseRdapExpiry takes the expiration event's day", () => {
  assert.equal(parseRdapExpiry(JSON.parse(RDAP_BODY)), "2027-03-15");
});

test("parseRdapExpiry is null without an expiration event, a good date or events", () => {
  assert.equal(parseRdapExpiry({ events: [{ eventAction: "registration", eventDate: "2010-01-01T00:00:00Z" }] }), null);
  assert.equal(parseRdapExpiry({ events: [{ eventAction: "expiration", eventDate: "soon" }] }), null);
  assert.equal(parseRdapExpiry({ events: "x" }), null);
  assert.equal(parseRdapExpiry(null), null);
});

test("lookupExpiry asks only for the domain name and answers the date", async () => {
  const seen: string[] = [];
  assert.equal(await lookupExpiry("example.com", answering(200, RDAP_BODY, seen)), "2027-03-15");
  assert.deepEqual(seen, ["https://rdap.org/domain/example.com"]);
});

test("lookupExpiry names itself: rdap.org refuses a request with Node's default User-Agent", async () => {
  let agent: string | undefined;
  const fetchFn: FetchLike = async (_url, init) => {
    agent = init.headers["User-Agent"];
    return new Response(RDAP_BODY, { status: 200 });
  };
  await lookupExpiry("example.com", fetchFn);
  assert.equal(agent, RDAP_USER_AGENT);
});

test("lookupExpiry is null for a 404, bad JSON, a missing event and a network error", async () => {
  assert.equal(await lookupExpiry("example.gr", answering(404, "{}")), null);
  assert.equal(await lookupExpiry("example.com", answering(200, "<html>")), null);
  assert.equal(await lookupExpiry("example.com", answering(200, "{}")), null);
  const failing: FetchLike = async () => {
    throw new Error("offline");
  };
  assert.equal(await lookupExpiry("example.com", failing), null);
});

test("a typed date wins until a later check returns a later date", () => {
  const typed: DomainRecord = { expires: "2027-06-01", autoRenew: true, source: "manual", checkedAt: null };
  const same = recordAfterCheck(typed, "2027-03-15", NOW);
  assert.equal(same.expires, "2027-06-01");
  assert.equal(same.source, "manual");
  assert.equal(same.checkedAt, new Date(NOW).toISOString());
  const later = recordAfterCheck(typed, "2028-06-01", NOW);
  assert.deepEqual([later.expires, later.source, later.autoRenew], ["2028-06-01", "rdap", true]);
  assert.equal(recordAfterCheck(null, "2027-03-15", NOW).source, "rdap");
});

test("the store keeps records per domain, validates them and survives a bad file", (t) => {
  tempDataDir(t);
  assert.deepEqual(readDomainStore(), {});
  const record: DomainRecord = { expires: "2027-03-15", autoRenew: null, source: "rdap", checkedAt: "2026-10-29T12:00:00.000Z" };
  saveDomainRecord("a.com", record);
  saveDomainRecord("b.com", { ...record, autoRenew: false });
  assert.deepEqual(readDomainStore()["a.com"], record);
  assert.equal(readDomainStore()["b.com"]?.autoRenew, false);
  writeFileSync(domainStoreFile(), JSON.stringify({ "a.com": record, "bad.com": { expires: "2026-02-30" } }));
  assert.deepEqual(Object.keys(readDomainStore()), ["a.com"]);
  writeFileSync(domainStoreFile(), "not json");
  assert.deepEqual(readDomainStore(), {});
});

test("parseDomainRecord and parseManualRequest refuse impossible values", () => {
  assert.equal(parseDomainRecord({ expires: "2027-03-15", autoRenew: "yes", source: "rdap", checkedAt: null }), null);
  assert.equal(parseDomainRecord({ expires: "2027-03-15", autoRenew: null, source: "guess", checkedAt: null }), null);
  assert.throws(() => parseManualRequest({ domain: "a.com", expires: "2027-13-01", autoRenew: null }), { code: "invalid_request" });
  assert.throws(() => parseManualRequest({ domain: "a.com", expires: "2027-01-01", autoRenew: "yes" }), { code: "invalid_request" });
  assert.throws(() => parseManualRequest({ expires: "2027-01-01", autoRenew: null }), { code: "invalid_request" });
  assert.deepEqual(parseManualRequest({ domain: "a.com", expires: "2027-01-01", autoRenew: true }), { domain: "a.com", expires: "2027-01-01", autoRenew: true });
});

test("a typed date is stored as manual and keeps the last check time", (t) => {
  tempDataDir(t);
  saveDomainRecord("a.com", { expires: "2027-03-15", autoRenew: null, source: "rdap", checkedAt: "2026-10-29T12:00:00.000Z" });
  saveTypedExpiry("a.com", "2027-09-09", false);
  assert.deepEqual(readDomainStore()["a.com"], { expires: "2027-09-09", autoRenew: false, source: "manual", checkedAt: "2026-10-29T12:00:00.000Z" });
});

test("checkDomain stores a found date; a failure keeps the old record; .gr is not asked", async (t) => {
  tempDataDir(t);
  const seen: string[] = [];
  assert.equal(await checkDomain("a.com", answering(200, RDAP_BODY, seen), NOW), "ok");
  assert.equal(readDomainStore()["a.com"]?.expires, "2027-03-15");
  assert.equal(await checkDomain("a.com", answering(500, ""), NOW), "failed");
  assert.equal(readDomainStore()["a.com"]?.expires, "2027-03-15");
  assert.equal(await checkDomain("a.gr", answering(200, RDAP_BODY, seen), NOW), "skipped");
  assert.deepEqual(seen, ["https://rdap.org/domain/a.com"]);
  assert.equal(readDomainStore()["a.gr"], undefined);
  assert.equal(JSON.parse(readFileSync(domainStoreFile(), "utf8"))["a.com"].source, "rdap");
});

test("the dashboard checks by itself only a stale, RDAP-covered domain not tried this hour", async (t) => {
  tempDataDir(t);
  assert.equal(needsAutomaticCheck("a.com", null, NOW), true);
  assert.equal(needsAutomaticCheck("a.gr", null, NOW), false);
  const fresh: DomainRecord = { expires: "2027-03-15", autoRenew: null, source: "rdap", checkedAt: new Date(NOW - 86_400_000).toISOString() };
  assert.equal(needsAutomaticCheck("a.com", fresh, NOW), false);
  await checkDomain("a.com", answering(500, ""), NOW);
  assert.equal(needsAutomaticCheck("a.com", null, NOW + 60_000), false);
  assert.equal(needsAutomaticCheck("a.com", null, NOW + 2 * 3_600_000), true);
});
