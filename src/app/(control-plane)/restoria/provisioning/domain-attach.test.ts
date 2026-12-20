import assert from "node:assert/strict";
import { test } from "node:test";
import {
  describeDnsTlsPropagationManualStep,
  describeDomainPurchaseManualStep,
  interpretZoneCreateResponse,
  planDomainAttach,
  planWorkerDomainAttach,
  planZoneCreateCall,
  type DomainAttachInput,
} from "./domain-attach";

const WORKERS_DEV_URL = "https://dr-example.restoria-business.workers.dev";

function makeInput(overrides: Partial<DomainAttachInput> = {}): DomainAttachInput {
  return {
    slug: "dr-example",
    workersDevUrl: WORKERS_DEV_URL,
    ...overrides,
  };
}

// Realistic Cloudflare Zones API fixtures (`POST /zones`) — the standard
// {success, errors, messages, result} v4 envelope.
const ZONE_CREATE_SUCCESS = {
  success: true,
  errors: [],
  messages: [],
  result: {
    id: "023e105f4ecef8ad9ca31a8372d0c353",
    name: "dr-example.gr",
    status: "pending",
    name_servers: ["ana.ns.cloudflare.com", "bob.ns.cloudflare.com"],
  },
};

const ZONE_CREATE_ALREADY_EXISTS = {
  success: false,
  errors: [{ code: 1061, message: "This zone is already registered. If you're the owner, contact Cloudflare support." }],
  messages: [],
  result: null,
};

test("planDomainAttach: no domain (pre-purchase preview) short-circuits to the workers.dev URL, no Cloudflare calls, no manual steps", () => {
  const plan = planDomainAttach(makeInput());
  assert.deepEqual(plan, { mode: "preview", url: WORKERS_DEV_URL });
});

test("planDomainAttach: a domain without cloudflareAccountId throws loudly rather than silently skipping the zone-create call", () => {
  assert.throws(() => planDomainAttach(makeInput({ domain: "dr-example.gr" })), /cloudflareAccountId is required/);
});

test("planDomainAttach: a real domain plans the zone-create call and names both manual steps, in order", () => {
  const plan = planDomainAttach(makeInput({ domain: "dr-example.gr", cloudflareAccountId: "acct-123" }));
  assert.equal(plan.mode, "domain");
  if (plan.mode !== "domain") return;
  assert.equal(plan.domain, "dr-example.gr");
  assert.deepEqual(plan.zoneCreate, planZoneCreateCall("dr-example.gr", "acct-123"));
  assert.deepEqual(
    plan.manualSteps.map((s) => s.id),
    ["domain-purchase", "dns-tls-propagation-confirm"],
  );
});

test("planDomainAttach is pure: identical input produces a deep-equal plan", () => {
  const input = makeInput({ domain: "dr-example.gr", cloudflareAccountId: "acct-123" });
  assert.deepEqual(planDomainAttach(input), planDomainAttach(input));
});

test("planZoneCreateCall: POST /zones with the domain name and account id, idempotency note names the already-owned case", () => {
  const call = planZoneCreateCall("dr-example.gr", "acct-123");
  assert.equal(call.method, "POST");
  assert.equal(call.path, "/zones");
  assert.deepEqual(call.body, { name: "dr-example.gr", account: { id: "acct-123" }, type: "full" });
  assert.match(call.idempotency, /already/i);
});

test("interpretZoneCreateResponse: a fresh-create fixture yields the zone id and nameservers to hand the registrar", () => {
  const result = interpretZoneCreateResponse(ZONE_CREATE_SUCCESS);
  assert.deepEqual(result, {
    zoneId: "023e105f4ecef8ad9ca31a8372d0c353",
    nameServers: ["ana.ns.cloudflare.com", "bob.ns.cloudflare.com"],
    status: "pending",
  });
});

test("interpretZoneCreateResponse: a failure envelope throws with the real error code and message, not a silent empty result", () => {
  assert.throws(() => interpretZoneCreateResponse(ZONE_CREATE_ALREADY_EXISTS), /1061.*already registered/i);
});

test("planWorkerDomainAttach: PUT /accounts/{id}/workers/domains with hostname/zone_id/service/environment, documented as idempotent", () => {
  const call = planWorkerDomainAttach({
    domain: "dr-example.gr",
    slug: "dr-example",
    zoneId: "023e105f4ecef8ad9ca31a8372d0c353",
    cloudflareAccountId: "acct-123",
  });
  assert.equal(call.method, "PUT");
  assert.equal(call.path, "/accounts/acct-123/workers/domains");
  assert.deepEqual(call.body, {
    hostname: "dr-example.gr",
    zone_id: "023e105f4ecef8ad9ca31a8372d0c353",
    service: "dr-example",
    environment: "production",
  });
  assert.match(call.idempotency, /idempotent/i);
});

test("describeDomainPurchaseManualStep: names the domain, cites SPEC.md §5.5, never claims Restoria performed the purchase", () => {
  const step = describeDomainPurchaseManualStep("dr-example.gr");
  assert.equal(step.id, "domain-purchase");
  assert.match(step.reason, /dr-example\.gr/);
  assert.match(step.reason, /SPEC\.md §5\.5/);
  assert.match(step.instructions, /registrar/i);
});

test("describeDnsTlsPropagationManualStep: names the domain, cites the never-exercised-for-real gap, gives the real confirm commands", () => {
  const step = describeDnsTlsPropagationManualStep("dr-example.gr");
  assert.equal(step.id, "dns-tls-propagation-confirm");
  assert.match(step.reason, /h11-02/);
  assert.match(step.instructions, /https:\/\/dr-example\.gr/);
  assert.match(step.instructions, /dig dr-example\.gr NS|nslookup -type=NS dr-example\.gr/);
});
