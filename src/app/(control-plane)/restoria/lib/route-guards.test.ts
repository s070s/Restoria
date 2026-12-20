import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ui } from "@/lib/ui-text";
import { currentRoute, setSlowLogForTests } from "@/lib/slow-log";
import { DATABASE_DAMAGED_SENTENCE, DATABASE_UNAVAILABLE_SENTENCE } from "./database-errors";
import { clientsNoticeCode, clientsNoticeText, DATABASE_UNREADABLE_NOTICE } from "./clients-copy";
import { fileResponse, guard, handle, handlePublishing, json, PUBLISHING_STOPPED_SENTENCE, readJson, siteErrorResponse, timed } from "./route-guards";
import { SiteError } from "./site-error";

/**
 * The guard every local sites Route Handler runs first (plan 34, DESIGN §3.3), driven with plain `Request`s. A
 * handler's `request.url` carries the address the server is bound to (`127.0.0.1`), never the `Host` the
 * browser used, so every case pairs a `Host` header with a URL on 127.0.0.1.
 */

const LOCAL = {};
const URL_BOUND = "http://127.0.0.1:3200/restoria/sites/a/api/draft";

function request(method: string, headers: Record<string, string>, body?: string): Request {
  return new Request(URL_BOUND, { method, headers, body });
}

async function refusal(response: Response | null) {
  assert.ok(response, "refused");
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

test("a missing or non-loopback Host is refused on reads and writes alike", async () => {
  for (const host of [undefined, "", "evil.example", "evil.example:3200", "192.168.1.20:3200", "0.0.0.0:3200", "localhost.evil.example"]) {
    const headers: Record<string, string> = host === undefined ? {} : { Host: host };
    assert.deepEqual(await refusal(guard(request("GET", headers), "read", LOCAL)), { status: 403, body: { error: "forbidden" } }, host);
    assert.deepEqual(
      await refusal(guard(request("PUT", { ...headers, Origin: `http://${host}`, "Content-Type": "application/json" }, "{}"), "write", LOCAL)),
      { status: 403, body: { error: "forbidden" } },
      host,
    );
  }
});

test("a configured hosted staff map closes the local gate even for loopback", async () => {
  const env = { RESTORIA_STAFF: "ops@example.com=admin" };
  assert.deepEqual(await refusal(guard(request("GET", { Host: "127.0.0.1:3200" }), "read", env)), { status: 403, body: { error: "forbidden" } });
});

test("reads from a loopback Host pass in every spelling, without Origin", () => {
  for (const host of ["localhost:3200", "127.0.0.1:3200", "[::1]:3200", "localhost"]) {
    assert.equal(guard(request("GET", { Host: host }), "read", LOCAL), null, host);
  }
});

test("a read another website's page makes (an <img>, a fetch) is refused, though its Host is loopback", async () => {
  // Any page in the operator's browser could otherwise load a local site's media and so learn its client sites.
  for (const site of ["cross-site", "same-site"]) {
    assert.deepEqual(
      await refusal(guard(request("GET", { Host: "127.0.0.1:3200", "Sec-Fetch-Site": site }), "read", LOCAL)),
      { status: 403, body: { error: "forbidden_origin" } },
      site,
    );
  }
  // The editor, its preview and the dashboard (same-origin), an address typed or bookmarked (none), a client
  // that sends no Sec-Fetch-Site at all.
  for (const site of ["same-origin", "none"]) {
    assert.equal(guard(request("GET", { Host: "localhost:3200", "Sec-Fetch-Site": site }), "read", LOCAL), null, site);
  }
});

test("a write with a spoofed Host: localhost but no Origin is refused", async () => {
  assert.deepEqual(
    await refusal(guard(request("PUT", { Host: "localhost:3200", "Content-Type": "application/json" }, "{}"), "write", LOCAL)),
    { status: 403, body: { error: "forbidden_origin" } },
  );
  assert.deepEqual(await refusal(guard(request("DELETE", { Host: "localhost:3200" }), "write", LOCAL)), {
    status: 403,
    body: { error: "forbidden_origin" },
  });
});

test("a write's Origin must be http://<Host> exactly — compared with Host, never with request.url", async () => {
  const json = { "Content-Type": "application/json" };
  // The bound address is 127.0.0.1, the browser used localhost: allowed.
  assert.equal(guard(request("PUT", { Host: "localhost:3200", Origin: "http://localhost:3200", ...json }, "{}"), "write", LOCAL), null);
  assert.equal(guard(request("PUT", { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", ...json }, "{}"), "write", LOCAL), null);
  assert.equal(guard(request("PATCH", { Host: "[::1]:3200", Origin: "http://[::1]:3200", ...json }, "{}"), "write", LOCAL), null);
  assert.equal(guard(request("DELETE", { Host: "localhost:3200", Origin: "http://localhost:3200", "Sec-Fetch-Site": "same-origin" }), "write", LOCAL), null);
  for (const origin of [
    "http://127.0.0.1:3200", // another spelling than the Host the page used
    "http://localhost:3000",
    "https://localhost:3200",
    "http://evil.example",
    "null",
    "http://localhost:3200/",
  ]) {
    assert.deepEqual(
      await refusal(guard(request("PUT", { Host: "localhost:3200", Origin: origin, ...json }, "{}"), "write", LOCAL)),
      { status: 403, body: { error: "forbidden_origin" } },
      origin,
    );
  }
  for (const site of ["cross-site", "same-site", "none"]) {
    assert.deepEqual(
      await refusal(
        guard(request("PUT", { Host: "localhost:3200", Origin: "http://localhost:3200", "Sec-Fetch-Site": site, ...json }, "{}"), "write", LOCAL),
      ),
      { status: 403, body: { error: "forbidden_origin" } },
      site,
    );
  }
});

test("a body-carrying method must be application/json (415 otherwise)", async () => {
  const same = { Host: "localhost:3200", Origin: "http://localhost:3200" };
  for (const method of ["POST", "PUT", "PATCH"]) {
    for (const type of [undefined, "text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x", "application/json-patch+json"]) {
      const headers: Record<string, string> = type ? { ...same, "Content-Type": type } : same;
      assert.deepEqual(await refusal(guard(request(method, headers, "{}"), "write", LOCAL)), { status: 415, body: { error: "unsupported_media_type" } });
    }
    assert.equal(guard(request(method, { ...same, "Content-Type": "application/json; charset=utf-8" }, "{}"), "write", LOCAL), null);
  }
  assert.equal(guard(request("DELETE", same), "write", LOCAL), null, "DELETE carries no body");
});

test("readJson maps an oversized body to 413 and a malformed one to 400", async () => {
  const big = await readJson(request("PUT", { "Content-Type": "application/json" }, JSON.stringify({ x: "a".repeat(100) })), 50);
  assert.equal(big.ok, false);
  if (!big.ok) assert.deepEqual({ status: big.response.status, body: await big.response.json() }, { status: 413, body: { error: "payload_too_large" } });
  const declared = await readJson(request("PUT", { "Content-Type": "application/json", "Content-Length": "999999" }, "{}"), 50);
  assert.equal(declared.ok ? 0 : declared.response.status, 413);
  for (const body of ["", "{", "not json"]) {
    const bad = await readJson(request("PUT", { "Content-Type": "application/json" }, body), 1024);
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.deepEqual({ status: bad.response.status, body: await bad.response.json() }, { status: 400, body: { error: "invalid_json" } });
  }
  const good = await readJson(request("PUT", { "Content-Type": "application/json" }, '{"a":1}'), 1024);
  assert.deepEqual(good, { ok: true, body: { a: 1 } });
});

test("JSON answers are never cached; a SiteError keeps its status, code, message and details; anything else is a bare 500", async () => {
  const ok = json({ ok: true });
  assert.equal(ok.headers.get("Cache-Control"), "no-store");
  assert.match(ok.headers.get("Content-Type") ?? "", /^application\/json/);

  const stale = siteErrorResponse(new SiteError("stale", 409, "Άλλαξε.", { revision: 4 }));
  assert.equal(stale.status, 409);
  assert.deepEqual(await stale.json(), { revision: 4, error: "stale", message: "Άλλαξε." });

  const originalError = console.error;
  console.error = () => {};
  try {
    const crash = siteErrorResponse(new Error("EACCES: C:\\secret\\path"));
    assert.equal(crash.status, 500);
    assert.deepEqual(await crash.json(), { error: "io_error" }, "the server's message never reaches the browser");
    const handled = await handle(() => {
      throw new SiteError("not_found", 404, "Ο ιστότοπος δεν βρέθηκε.");
    });
    assert.equal(handled.status, 404);
  } finally {
    console.error = originalError;
  }
});

test("a publishing route's unexpected error says publishing stopped, never the disk sentence, and never the server's text", async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const crash = await handlePublishing(() => {
      throw new SyntaxError("Unexpected token in C:\\secret\\content.json");
    });
    assert.equal(crash.status, 500);
    assert.deepEqual(await crash.json(), { error: "io_error", message: PUBLISHING_STOPPED_SENTENCE });
    assert.match(PUBLISHING_STOPPED_SENTENCE, /«Αρχείο ενεργειών…»/);
    const refused = await handlePublishing(() => {
      throw new SiteError("busy", 409, "Περιμένετε.");
    });
    assert.deepEqual(await refused.json(), { error: "busy", message: "Περιμένετε." }, "a SiteError keeps its own sentence");
  } finally {
    console.error = originalError;
  }
});

test("a served file is typed by its extension, never cached or sniffed; an SVG may run nothing", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "restoria-guards-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const svg = join(dir, "logo.svg");
  writeFileSync(svg, "<svg xmlns='http://www.w3.org/2000/svg'/>");
  const response = fileResponse(svg, "media");
  assert.equal(response.headers.get("Content-Type"), "image/svg+xml");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(response.headers.get("Content-Security-Policy"), "default-src 'none'; style-src 'unsafe-inline'");
  assert.equal(await response.text(), "<svg xmlns='http://www.w3.org/2000/svg'/>");

  const icon = join(dir, "favicon.ico");
  writeFileSync(icon, "x");
  assert.equal(fileResponse(icon, "media").headers.get("Content-Type"), "image/x-icon", "the library's favicon thumbnail (MEDIA-09)");

  const video = join(dir, "intro.mp4");
  writeFileSync(video, "x");
  const served = fileResponse(video, "public");
  assert.equal(served.headers.get("Content-Type"), "video/mp4");
  assert.equal(served.headers.get("Accept-Ranges"), "none");
  assert.equal(served.headers.get("Content-Security-Policy"), null);

  for (const [name, type] of [["clip.mov", "video/quicktime"], ["clip.webm", "video/webm"], ["clip.mp4", "video/mp4"]]) {
    const clip = join(dir, name);
    writeFileSync(clip, "x");
    assert.equal(fileResponse(clip, "media").headers.get("Content-Type"), type, name);
  }
});

test("guard remembers the request's route for the steps after it, and handle logs the whole handler under it", async () => {
  const folder = mkdtempSync(join(tmpdir(), "restoria-route-log-"));
  const file = join(folder, "editor-slow.log");
  setSlowLogForTests({ file, thresholdMs: 0, writeConsole: () => undefined });
  try {
    const denied = guard(new Request(URL_BOUND, { headers: { Host: "127.0.0.1:3200" } }), "read", LOCAL);
    assert.equal(denied, null);
    await Promise.resolve();
    assert.equal(currentRoute(), "GET /restoria/sites/a/api/draft", "known after an await too");
    const response = await handle(async () => json({ ok: true }));
    assert.equal(response.status, 200);
    const lines = readFileSync(file, "utf8").trimEnd().split("\n");
    assert.ok(lines.some((line) => / GET \/restoria\/sites\/a\/api\/draft handler \d+ms$/.test(line)), "the whole handler is timed");
    assert.ok(lines.some((line) => / GET \/restoria\/sites\/a\/api\/draft applyStoredUiLanguage \d+ms$/.test(line)), "so is the language step");
  } finally {
    setSlowLogForTests(null);
    rmSync(folder, { recursive: true, force: true });
  }
});

test("timed (from route-guards) logs only above the threshold", async () => {
  const folder = mkdtempSync(join(tmpdir(), "restoria-route-log-"));
  const file = join(folder, "editor-slow.log");
  setSlowLogForTests({ file, thresholdMs: 50, writeConsole: () => undefined });
  try {
    await timed("GET /x", "quick", () => 1);
    assert.equal(existsSync(file), false);
    await timed("GET /x", "slow", () => new Promise((resolve) => setTimeout(resolve, 80)));
    assert.match(readFileSync(file, "utf8"), / GET \/x slow \d+ms\n$/);
  } finally {
    setSlowLogForTests(null);
    rmSync(folder, { recursive: true, force: true });
  }
});

test("AUD-17-d-001: an SQLite error answers the client-database sentence", async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const sqliteError = (errcode: number) => Object.assign(new Error("file is not a database"), { code: "ERR_SQLITE_ERROR", errcode });
    const damaged = siteErrorResponse(sqliteError(26));
    assert.equal(damaged.status, 500);
    assert.deepEqual(await damaged.json(), { error: "io_error", message: ui(DATABASE_DAMAGED_SENTENCE) });
    const extendedCorrupt = siteErrorResponse(sqliteError(267));
    assert.deepEqual(await extendedCorrupt.json(), { error: "io_error", message: ui(DATABASE_DAMAGED_SENTENCE) });
    const busy = siteErrorResponse(sqliteError(5));
    assert.equal(busy.status, 500);
    assert.deepEqual(await busy.json(), { error: "io_error", message: ui(DATABASE_UNAVAILABLE_SENTENCE) });
    const publishing = siteErrorResponse(sqliteError(26), PUBLISHING_STOPPED_SENTENCE);
    assert.deepEqual(await publishing.json(), { error: "io_error", message: ui(DATABASE_DAMAGED_SENTENCE) }, "the database sentence wins over `unexpected`");
    const plain = siteErrorResponse(new Error("boom"));
    assert.deepEqual(await plain.json(), { error: "io_error" });
  } finally {
    console.error = originalError;
  }
});

test("AUD-17-d-002: the «Πελάτες» notice for an unreadable database is worded, and never taken from the address", () => {
  assert.equal(clientsNoticeText(DATABASE_UNREADABLE_NOTICE), ui(DATABASE_DAMAGED_SENTENCE));
  assert.equal(clientsNoticeCode(DATABASE_UNREADABLE_NOTICE), null);
});
