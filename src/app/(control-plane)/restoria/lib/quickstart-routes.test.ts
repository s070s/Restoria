import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { GET as exportGet, POST as updatePost } from "../api/sites/[slug]/quickstart/route";
import { POST as convertPost } from "../api/quickstart/convert/route";
import { POST as importPost } from "../api/quickstart/import/route";
import { GET as templateGet } from "../api/quickstart/template/route";
import { convertResponse, downloadName, downloadResponse } from "./quickstart-download";
import { blankBundle } from "./quickstart-convert";
import { parseExportQuery, quickstartErrorResponse, QuickstartFlowError } from "./quickstart-server";
import { QUICKSTART_LIMITS, QuickstartRefusal } from "./quickstart-types";
import { SiteError } from "./site-error";

/**
 * The four routes driven with plain `Request`s: guard, content type, size cap, request checks, the refusal shape and the download
 * headers. What needs the real readers and writers (streams A and B) is skipped while they are stubs.
 */

const HOST = "127.0.0.1:3200";
const SAME = { Host: HOST, Origin: `http://${HOST}`, "Sec-Fetch-Site": "same-origin" };
const JSON_HEADERS = { ...SAME, "Content-Type": "application/json" };
const SLUG_CONTEXT = { params: Promise.resolve({ slug: "any-site" }) } as never;

function environment(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-quickstart-routes-"));
  const previous = { data: process.env.RESTORIA_DATA_DIR, sites: process.env.RESTORIA_SITES_DIR };
  process.env.RESTORIA_DATA_DIR = join(base, "data");
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    for (const [name, value] of [["RESTORIA_DATA_DIR", previous.data], ["RESTORIA_SITES_DIR", previous.sites]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    rmSync(base, { recursive: true, force: true });
  });
}

const url = (path: string) => `http://${HOST}/restoria/api/${path}`;
const post = (path: string, headers: Record<string, string>, body: string) => new Request(url(path), { method: "POST", headers, body });

async function bodyOf(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

test("every route refuses a Host that is not loopback", async (t) => {
  environment(t);
  const foreign = { Host: "evil.example", Origin: "http://evil.example", "Content-Type": "application/json" };
  assert.equal((await templateGet(new Request(url("quickstart/template?format=csv&labels=el"), { headers: { Host: "evil.example" } }))).status, 403);
  assert.equal((await exportGet(new Request(url("sites/a/quickstart?format=csv&labels=el"), { headers: { Host: "evil.example" } }), SLUG_CONTEXT)).status, 403);
  for (const route of [importPost, convertPost]) assert.equal((await route(post("quickstart/x", foreign, "{}"))).status, 403);
  assert.equal((await updatePost(post("sites/a/quickstart", foreign, "{}"), SLUG_CONTEXT)).status, 403);
});

test("a write needs this editor's own Origin; a read refuses a cross-site request", async (t) => {
  environment(t);
  const noOrigin = { Host: HOST, "Content-Type": "application/json" };
  assert.deepEqual(await bodyOf(await importPost(post("quickstart/import", noOrigin, "{}"))), { error: "forbidden_origin" });
  assert.deepEqual(await bodyOf(await convertPost(post("quickstart/convert", noOrigin, "{}"))), { error: "forbidden_origin" });
  assert.deepEqual(await bodyOf(await updatePost(post("sites/a/quickstart", noOrigin, "{}"), SLUG_CONTEXT)), { error: "forbidden_origin" });
  const cross = await templateGet(new Request(url("quickstart/template?format=csv&labels=el"), { headers: { Host: HOST, "Sec-Fetch-Site": "cross-site" } }));
  assert.equal(cross.status, 403);
});

test("a body that is not JSON is a 415, one over the cap a 413, and a broken one a 400", async (t) => {
  environment(t);
  assert.equal((await importPost(post("quickstart/import", { ...SAME, "Content-Type": "text/plain" }, "x"))).status, 415);
  assert.equal((await convertPost(post("quickstart/convert", { ...SAME, "Content-Type": "text/plain" }, "x"))).status, 415);
  const huge = await importPost(post("quickstart/import", JSON_HEADERS, "x".repeat(QUICKSTART_LIMITS.maxBodyBytes + 1)));
  assert.equal(huge.status, 413);
  assert.equal((await bodyOf(huge)).error, "payload_too_large");
  assert.equal((await importPost(post("quickstart/import", JSON_HEADERS, "{not json"))).status, 400);
});

test("a body that is JSON but not a request is a 400 invalid_request in every route", async (t) => {
  environment(t);
  const cases: [Promise<Response>, string][] = [
    [Promise.resolve(importPost(post("quickstart/import", JSON_HEADERS, "[]"))), "import"],
    [Promise.resolve(importPost(post("quickstart/import", JSON_HEADERS, JSON.stringify({ upload: { file: { name: "a/b.docx", data: "AA" } } })))), "a path in a file name"],
    [Promise.resolve(convertPost(post("quickstart/convert", JSON_HEADERS, JSON.stringify({ upload: { file: { name: "a.docx", data: "AA" } }, format: "exe", labels: "el" })))), "unknown format"],
    [Promise.resolve(updatePost(post("sites/a/quickstart", JSON_HEADERS, JSON.stringify({ upload: { file: { name: "a.docx", data: "AA" } }, mode: "delete" })), SLUG_CONTEXT)), "unknown mode"],
    [Promise.resolve(templateGet(new Request(url("quickstart/template?format=docx&labels=fr"), { headers: { Host: HOST } }))), "unknown labels"],
  ];
  for (const [pending, name] of cases) {
    const response = await pending;
    assert.equal(response.status, 400, name);
    assert.equal((await bodyOf(response)).error, "invalid_request", name);
  }
});

test("a file whose base64 is over its cap is refused before it is decoded", async (t) => {
  environment(t);
  const data = "A".repeat(Math.ceil((QUICKSTART_LIMITS.maxFileBytes / 3) * 4) + 8);
  const response = await convertPost(post("quickstart/convert", JSON_HEADERS, JSON.stringify({ upload: { file: { name: "big.docx", data } }, format: "csv", labels: "el" })));
  assert.equal(response.status, 413);
});

test("a refusal, a stale site, a read-only site and an existing folder are answered as QuickstartRefused", async () => {
  const refusal = quickstartErrorResponse(new QuickstartRefusal([{ code: "required_missing", severity: "refusal", message: "Λείπει το όνομα." }]));
  assert.equal(refusal?.status, 422);
  assert.deepEqual(await bodyOf(refusal as Response), { ok: false, error: "refused", message: "Λείπει το όνομα.", problems: [{ code: "required_missing", severity: "refusal", message: "Λείπει το όνομα." }] });
  const cases: [SiteError, number, string][] = [
    [new SiteError("stale", 409, "stale"), 409, "stale"],
    [new SiteError("read_only", 403, "ro"), 403, "read_only"],
  ];
  for (const [error, status, code] of cases) {
    const response = quickstartErrorResponse(error);
    assert.equal(response?.status, status);
    assert.equal((await bodyOf(response as Response)).error, code);
    assert.equal((await bodyOf(quickstartErrorResponse(error) as Response)).ok, false);
  }
  const flow = new QuickstartFlowError(409, { ok: false, error: "stale", message: "m", problems: [] });
  assert.equal(quickstartErrorResponse(flow)?.status, 409);
  assert.equal(quickstartErrorResponse(new Error("boom")), null, "anything else is the usual 500");
  assert.equal(quickstartErrorResponse(new SiteError("exists", 409, "exists")), null, "a media file that exists in an update is not a site that exists");
});

test("the convert answer carries the problems it found, URI-encoded, and `[]` when none", () => {
  const file = { fileName: "a-2026-11-12.csv", mime: "text/csv; charset=utf-8", bytes: Uint8Array.from([1]) };
  const problems = [{ code: "unknown_key" as const, severity: "warning" as const, key: "x.y", message: "Άγνωστο κλειδί «x.y»." }];
  const found = convertResponse(file, problems);
  const header = found.headers.get("X-Quickstart-Problems") ?? "";
  assert.doesNotMatch(header, /[^\x20-\x7e]/, "plain ASCII");
  assert.deepEqual(JSON.parse(decodeURIComponent(header)), problems);
  assert.equal(found.headers.get("Access-Control-Expose-Headers"), null, "same-origin: nothing is exposed");
  assert.equal(convertResponse(file, []).headers.get("X-Quickstart-Problems"), "%5B%5D");
  assert.equal(found.headers.get("Content-Disposition"), 'attachment; filename="a-2026-11-12.csv"');
});

test("the template query reads the appearance tick: `design=0` is false, `1` or none leaves it open, anything else is a 400", () => {
  const query = (extra: string) => parseExportQuery(`http://${HOST}/restoria/api/quickstart/template?format=csv&labels=el${extra}`);
  assert.equal(query("&design=0").design, false);
  assert.equal(query("&design=1").design, true);
  assert.equal(query("").design, undefined);
  assert.throws(() => query("&design=2"), (error) => error instanceof SiteError && error.status === 400);
});

test("a download is named by the site and the day, attached, never cached or sniffed", () => {
  assert.equal(downloadName("dr-vlachopoulou", "whatever.docx", new Date("2026-11-12T10:00:00Z")), "dr-vlachopoulou-2026-11-12.docx");
  assert.equal(downloadName(null, "x.zip", new Date("2026-11-12T10:00:00Z")), "quickstart-2026-11-12.zip");
  assert.equal(downloadName("Ιατρείο Α", "x.csv", new Date("2026-01-02T10:00:00Z")), "quickstart-2026-01-02.csv", "never a Greek or odd name");
  const response = downloadResponse({ fileName: "a-2026-11-12.csv", mime: "text/csv; charset=utf-8", bytes: Uint8Array.from([1, 2, 3]) });
  assert.equal(response.headers.get("Content-Disposition"), 'attachment; filename="a-2026-11-12.csv"');
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(response.headers.get("Content-Length"), "3");
});

// The real readers and writers of streams A and B are stubs in this worktree; these turn on once they merge.
function enginesBuilt(): boolean {
  try {
    blankBundle("el");
    return true;
  } catch {
    return false;
  }
}

test("the template route answers a real download", { skip: enginesBuilt() ? false : "stream A's writer is still a stub (\"not built yet\")" }, async (t) => {
  environment(t);
  const response = await templateGet(new Request(url("quickstart/template?format=csv&labels=el"), { headers: { Host: HOST } }));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Content-Disposition") ?? "", /^attachment; filename="stoixeia-iatreiou-\d{4}-\d{2}-\d{2}\.csv"$/);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});

test("a file with no doctor's name is a 422 with the refusal and its place", { skip: enginesBuilt() ? false : "stream A's reader is still a stub (\"not built yet\")" }, async (t) => {
  environment(t);
  const csv = Buffer.from("﻿key;label;el\n").toString("base64");
  const response = await importPost(post("quickstart/import", JSON_HEADERS, JSON.stringify({ upload: { file: { name: "no-name.csv", data: csv } }, check: false, site: { folder: "no-name", listName: "x" } })));
  assert.equal(response.status, 422);
  const body = await bodyOf(response);
  assert.equal(body.ok, false);
  assert.equal(body.error, "refused");
  assert.ok(Array.isArray(body.problems) && body.problems.length > 0);
});
