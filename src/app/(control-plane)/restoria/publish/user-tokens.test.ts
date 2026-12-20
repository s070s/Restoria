import assert from "node:assert/strict";
import { test } from "node:test";
import { cloudflareClient } from "./http";
import { envelope, fakeFetch } from "./operations-fixture";
import { redact } from "./redact";
import {
  deleteUserToken,
  grantedGroupIds,
  listUserTokens,
  ownTokenId,
  readUserToken,
  rollTokenValue,
  updateBody,
  updateTokenPolicies,
  type UserToken,
} from "./user-tokens";

const KEY = "cf-control-plane-key-for-tests-0001";
const ID = "0123456789abcdef0123456789abcdef";
const OTHER = "fedcba9876543210fedcba9876543210";
const NEW_VALUE = "rolled-value-for-tests-AbCdEf0123456789xyz";

const TOKEN: UserToken = {
  id: ID,
  name: "restoria-control-plane",
  status: "active",
  condition: { request_ip: { in: [] } },
  expires_on: "2027-12-31T00:00:00Z",
  policies: [
    { id: "p1", effect: "allow", permission_groups: [{ id: "g-dns" }, { id: "g-zone" }], resources: { "com.cloudflare.api.account.zone.*": "*" } },
    { id: "p2", effect: "allow", permission_groups: [{ id: "g-dns" }], resources: { "com.cloudflare.api.account.a1": "*" } },
    { id: "p3", effect: "deny", permission_groups: [{ id: "g-billing" }], resources: { "com.cloudflare.api.account.a1": "*" } },
  ],
};

function client(routes: Parameters<typeof fakeFetch>[0]) {
  const fake = fakeFetch(routes);
  return { cf: cloudflareClient({ token: KEY, fetch: fake.fetch }), calls: fake.calls };
}

test("reads its own id, the list and one key; a deleted key reads as null", async () => {
  const { cf, calls } = client([
    ["GET", /^\/user\/tokens\/verify$/, () => ({ id: ID, status: "active" })],
    ["GET", /^\/user\/tokens\/0123/, () => TOKEN],
    ["GET", /^\/user\/tokens\/fedc/, () => new Response(JSON.stringify({ success: false, errors: [{ code: 1003, message: "not found" }] }), { status: 404 })],
    ["GET", /^\/user\/tokens(\?|$)/, () => new Response(JSON.stringify(envelope([TOKEN], { page: 1, per_page: 50, total_pages: 1, count: 1, total_count: 1 })), { status: 200 })],
  ]);
  assert.equal(await ownTokenId(cf), ID);
  assert.deepEqual((await listUserTokens(cf)).map((token) => token.id), [ID]);
  assert.equal((await readUserToken(cf, ID))?.name, "restoria-control-plane");
  assert.equal(await readUserToken(cf, OTHER), null);
  assert.ok(calls.every((call) => call.method === "GET"));
});

test("an edit keeps name, status, condition and dates and replaces only the policies", async () => {
  const { cf, calls } = client([["PUT", /^\/user\/tokens\/0123[0-9a-f]+$/, () => TOKEN]]);
  const policies = [TOKEN.policies[0]];
  await updateTokenPolicies(cf, TOKEN, policies);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].body, {
    name: "restoria-control-plane",
    status: "active",
    policies,
    condition: { request_ip: { in: [] } },
    expires_on: "2027-12-31T00:00:00Z",
  });
  assert.deepEqual(Object.keys(updateBody({ ...TOKEN, condition: undefined, expires_on: undefined }, [])), ["name", "status", "policies"]);
});

test("a roll answers the new value, which is redacted from then on", async () => {
  const { cf, calls } = client([["PUT", /^\/user\/tokens\/0123[0-9a-f]+\/value$/, () => NEW_VALUE]]);
  const value = await rollTokenValue(cf, ID);
  assert.equal(value, NEW_VALUE);
  assert.equal(calls[0].path, `/user/tokens/${ID}/value`);
  assert.ok(!redact(`saved ${value}`).includes(NEW_VALUE));
});

test("a roll answered without a value is an error, never an empty key", async () => {
  const { cf } = client([["PUT", /\/value$/, () => ({})]]);
  await assert.rejects(rollTokenValue(cf, ID), /without a new value/);
});

test("delete sends one DELETE; a malformed id is refused before any call", async () => {
  const { cf, calls } = client([["DELETE", /^\/user\/tokens\/fedc/, () => ({ id: OTHER })]]);
  await deleteUserToken(cf, OTHER);
  assert.deepEqual(calls.map((call) => `${call.method} ${call.path}`), [`DELETE /user/tokens/${OTHER}`]);
  await assert.rejects(deleteUserToken(cf, "../accounts"), /not a Cloudflare token id/);
  assert.equal(calls.length, 1);
});

test("granted groups: allow policies only, each id once", () => {
  assert.deepEqual(grantedGroupIds(TOKEN), ["g-dns", "g-zone"]);
});
