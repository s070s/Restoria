import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDnsRequest, fetchBoard } from "../components/onboarding-board-api";
import { guard } from "./route-guards";

/** RS-ONBOARD-07: the browser's requests pass the routes' guard (a POST needs a JSON content type, else 415). */

const HOST = "127.0.0.1:3200";

/** What the request helpers send through `fetch`, answered with an empty success. */
async function sentBy(run: () => Promise<unknown>): Promise<{ url: string; init: RequestInit }> {
  const original = globalThis.fetch;
  let sent: { url: string; init: RequestInit } | null = null;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent = { url, init };
    return new Response(JSON.stringify({ ok: true, rows: [], checks: {} }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
  assert.ok(sent, "no request was sent");
  return sent;
}

/** The request the route would see: the browser adds Host, Origin and Sec-Fetch-Site itself. */
function arrived({ url, init }: { url: string; init: RequestInit }): Request {
  const headers = new Headers(init.headers);
  headers.set("host", HOST);
  headers.set("origin", `http://${HOST}`);
  headers.set("sec-fetch-site", "same-origin");
  return new Request(`http://${HOST}${url}`, { method: init.method, headers, body: init.body as string | undefined });
}

test("the DNS check is a POST with a JSON body, so the route's guard lets it through", async () => {
  const sent = await sentBy(checkDnsRequest);
  assert.equal(sent.init.method, "POST");
  assert.equal(sent.init.body, "{}");
  assert.equal(guard(arrived(sent), "write", {}), null);
});

test("the board's rows are a plain GET that passes the read guard", async () => {
  const sent = await sentBy(fetchBoard);
  assert.equal(sent.init.method, "GET");
  assert.equal(sent.init.body, undefined);
  assert.equal(guard(arrived(sent), "read", {}), null);
});
