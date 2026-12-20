import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { cloudflareClient } from "./http";
import { acceptInvitation, pendingInvitations, readAccountFacts } from "./memberships";
import { envelope, fakeFetch } from "./operations-fixture";

const KEY = "cf-memberships-key-for-tests-0001";
const ACCOUNT = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const MEMBERSHIP = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

const PENDING = { id: MEMBERSHIP, status: "pending", account: { id: ACCOUNT, name: "Dr Example Account" } };
const ACCEPTED = { id: "cccccccccccccccccccccccccccccccc", status: "accepted", account: { id: "dddddddddddddddddddddddddddddddd", name: "Own account" } };

function client(routes: Parameters<typeof fakeFetch>[0]) {
  const fake = fakeFetch(routes);
  return { cf: cloudflareClient({ token: KEY, fetch: fake.fetch }), calls: fake.calls };
}

const page = (items: unknown[]) =>
  new Response(JSON.stringify(envelope(items, { page: 1, per_page: 50, total_pages: 1, count: items.length, total_count: items.length })), { status: 200 });
const failure = (status: number, code: number) => new Response(JSON.stringify({ success: false, errors: [{ code, message: "refused" }] }), { status });

async function thrown(run: () => Promise<unknown>): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof SiteError);
    return err;
  }
  throw new Error("expected a SiteError");
}

test("pendingInvitations lists only the pending memberships, with account id and name", async () => {
  const { cf, calls } = client([["GET", /^\/memberships$/, () => page([ACCEPTED, PENDING, { id: "x", status: "pending" }])]]);
  assert.deepEqual(await pendingInvitations(cf), [{ membershipId: MEMBERSHIP, accountId: ACCOUNT, accountName: "Dr Example Account" }]);
  assert.ok(calls.every((call) => call.method === "GET"));
});

test("acceptInvitation re-reads, then sends one PUT {status: accepted}", async () => {
  const { cf, calls } = client([
    ["GET", /^\/memberships$/, () => page([PENDING])],
    ["PUT", /^\/memberships\/b+$/, () => ({ ...PENDING, status: "accepted" })],
  ]);
  const accepted = await acceptInvitation(cf, MEMBERSHIP, " Dr Example Account ");
  assert.equal(accepted.accountId, ACCOUNT);
  assert.deepEqual(calls.filter((call) => call.method === "PUT").map((call) => [call.path, call.body]), [[`/memberships/${MEMBERSHIP}`, { status: "accepted" }]]);
});

test("a different account name is refused with a sentence and nothing is written", async () => {
  const { cf, calls } = client([["GET", /^\/memberships$/, () => page([PENDING])]]);
  const error = await thrown(() => acceptInvitation(cf, MEMBERSHIP, "Another Account"));
  assert.equal(error.code, "invalid_request");
  assert.match(error.message, /«Dr Example Account».*«Another Account»/);
  assert.deepEqual(calls.map((call) => call.method), ["GET"]);
});

test("a vanished invitation is refused; an already accepted one is a no-op without a write", async () => {
  const gone = client([["GET", /^\/memberships$/, () => page([ACCEPTED])]]);
  assert.equal((await thrown(() => acceptInvitation(gone.cf, MEMBERSHIP, "x"))).details.reason, "invitation_gone");

  const done = client([["GET", /^\/memberships$/, () => page([{ ...PENDING, status: "accepted" }])]]);
  assert.equal((await acceptInvitation(done.cf, MEMBERSHIP, "Dr Example Account")).accountId, ACCOUNT);
  assert.ok(done.calls.every((call) => call.method === "GET"));
});

test("a PUT answered without status accepted is an error, not a success", async () => {
  const { cf } = client([
    ["GET", /^\/memberships$/, () => page([PENDING])],
    ["PUT", /^\/memberships\//, () => ({ status: "pending" })],
  ]);
  assert.equal((await thrown(() => acceptInvitation(cf, MEMBERSHIP, "Dr Example Account"))).details.reason, "not_accepted");
});

test("a key without Memberships permission is refused naming it, and the key is nowhere in the error", async () => {
  const { cf } = client([["GET", /^\/memberships$/, () => failure(403, 10000)]]);
  const error = await thrown(() => pendingInvitations(cf));
  assert.equal(error.code, "provider_auth");
  assert.equal(error.details.permission, "Memberships: Edit");
  assert.match(error.message, /Memberships: Edit/);
  assert.ok(!`${error.message}${JSON.stringify(error.details)}`.includes(KEY));
});

test("readAccountFacts answers id, name and the subdomain; 404 and error 7003 both mean no subdomain", async () => {
  const withSub = client([
    ["GET", /^\/accounts\/a+$/, () => ({ id: ACCOUNT, name: "Dr Example Account" })],
    ["GET", /\/workers\/subdomain$/, () => ({ subdomain: "Dr-Example" })],
  ]);
  assert.deepEqual(await readAccountFacts(withSub.cf, ACCOUNT), { id: ACCOUNT, name: "Dr Example Account", workersSubdomain: "dr-example" });

  for (const missing of [failure(404, 10007), failure(400, 7003)]) {
    const none = client([
      ["GET", /^\/accounts\/a+$/, () => ({ id: ACCOUNT, name: "Dr Example Account" })],
      ["GET", /\/workers\/subdomain$/, () => missing.clone()],
    ]);
    assert.equal((await readAccountFacts(none.cf, ACCOUNT)).workersSubdomain, null);
  }
});

test("readAccountFacts: any other refusal of the subdomain read still fails", async () => {
  const { cf } = client([
    ["GET", /^\/accounts\/a+$/, () => ({ id: ACCOUNT, name: "x" })],
    ["GET", /\/workers\/subdomain$/, () => failure(500, 9999)],
  ]);
  assert.equal((await thrown(() => readAccountFacts(cf, ACCOUNT))).code, "provider_error");
});
