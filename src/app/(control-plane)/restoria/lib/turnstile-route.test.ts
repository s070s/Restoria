import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { POST as turnstileRoute } from "../api/sites/[slug]/handover/turnstile/route";
import { createSite, updateSiteDeploy } from "./sites";

/* `POST /restoria/api/sites/<slug>/handover/turnstile` (RS-TURNSTILE-HANDOVER): the refused body and the Owner's tick. Temp folders only. */

const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };
const params = { params: Promise.resolve({ slug: "dr-a" }) };

function workspace(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-turnstile-route-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
}

function post(body: unknown): Promise<Response> {
  const request = new Request("http://127.0.0.1:3200/restoria/api/sites/dr-a/handover/turnstile", { method: "POST", headers: LOCAL, body: JSON.stringify(body) });
  return turnstileRoute(request, params as never);
}

test("turnstile route: a body whose confirmed is not a boolean is refused", async (t) => {
  workspace(t);
  const response = await post({ confirmed: "yes" });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_request" });
});

test("turnstile route: {confirmed: true} on a site with an address answers the confirmed hosts", async (t) => {
  workspace(t);
  createSite({ slug: "dr-a", displayName: "Dr A", source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy("dr-a", { url: "https://dr-a.example.workers.dev", domain: "dr-a.gr" });
  const response = await post({ confirmed: true });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, hosts: ["dr-a.example.workers.dev", "dr-a.gr"] });
});
