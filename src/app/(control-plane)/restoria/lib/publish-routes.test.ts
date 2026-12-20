import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { POST as attachRoute } from "../api/sites/[slug]/attach/route";
import { POST as provisionRoute } from "../api/sites/[slug]/provision/route";
import { POST as publishRoute } from "../api/sites/[slug]/publish/route";
import { POST as rebuildRoute } from "../api/sites/[slug]/rebuild/route";
import { GET as rollbackList, POST as rollbackRoute } from "../api/sites/[slug]/rollback/route";
import { operationsWorkspace, provisionedSite, SLUG } from "../publish/operations-fixture";

/**
 * The publishing routes' guard and first refusals (RS-AUD-07 AUD-07-b-009). Temp folders only: every case below
 * answers before any network call, command or backup timer (an unknown or unconfigured site queues no backup).
 */

const LOCAL_HOST = "127.0.0.1:3200";
const FOREIGN_HOST = "evil.example";

type Handler = (request: Request, ctx: never) => Promise<Response>;

function post(host: string, slug: string): Request {
  return new Request(`http://127.0.0.1:3200/restoria/api/sites/${slug}/x`, {
    method: "POST",
    headers: { Host: host, Origin: `http://${host}`, "Content-Type": "application/json" },
    body: "{}",
  });
}

function call(handler: Handler, host: string, slug: string): Promise<Response> {
  return handler(post(host, slug), { params: Promise.resolve({ slug }) } as never);
}

const POST_ROUTES: readonly [string, Handler][] = [
  ["publish", publishRoute as Handler],
  ["rebuild", rebuildRoute as Handler],
  ["rollback", rollbackRoute as Handler],
  ["provision", provisionRoute as Handler],
  ["attach", attachRoute as Handler],
];

test("every publishing route refuses a foreign Host with 403 forbidden and writes nothing", async (t) => {
  const workspace = operationsWorkspace(t, false);
  for (const [name, handler] of POST_ROUTES) {
    const response = await call(handler, FOREIGN_HOST, SLUG);
    assert.equal(response.status, 403, name);
    assert.deepEqual(await response.json(), { error: "forbidden" }, name);
  }
  const listing = await rollbackList(
    new Request("http://127.0.0.1:3200/restoria/api/sites/x/rollback", { headers: { Host: FOREIGN_HOST } }),
    { params: Promise.resolve({ slug: SLUG }) } as never,
  );
  assert.equal(listing.status, 403);
  assert.deepEqual(await listing.json(), { error: "forbidden" });
  assert.equal(existsSync(workspace.sites) ? readdirSync(workspace.sites).length : 0, 0);
  assert.equal(existsSync(workspace.audit) ? readdirSync(workspace.audit).length : 0, 0);
  assert.equal(existsSync(workspace.repos) ? readdirSync(workspace.repos).length : 0, 0);
});

test("publish and rebuild on an unknown site answer the JSON error with its code", async (t) => {
  operationsWorkspace(t, false);
  for (const [name, handler] of [POST_ROUTES[0], POST_ROUTES[1]]) {
    const response = await call(handler, LOCAL_HOST, "no-such-site");
    const answer = (await response.json()) as { error?: string };
    assert.equal(response.status, 404, name);
    assert.equal(answer.error, "not_found", name);
  }
});

test("publish with no secrets file answers 409 not_configured", async (t) => {
  provisionedSite(operationsWorkspace(t, false));
  const response = await call(publishRoute as Handler, LOCAL_HOST, SLUG);
  assert.equal(response.status, 409);
  assert.equal(((await response.json()) as { error?: string }).error, "not_configured");
});
