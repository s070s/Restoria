import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { answerEvenOnThrow, json } from "./response";

test("json() answers with the body as JSON, the given status, nosniff and no-store", async () => {
  const res = json({ ok: true, list: [1, 2] }, 201);
  assert.equal(res.status, 201);
  assert.equal(res.headers.get("Content-Type"), "application/json");
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await res.json(), { ok: true, list: [1, 2] });
});

test("json(): an error status carries the same hardening headers", () => {
  for (const status of [400, 401, 403, 409, 413, 415, 429, 502]) {
    const res = json({ error: "x" }, status);
    assert.equal(res.status, status);
    assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff", String(status));
    assert.equal(res.headers.get("Cache-Control"), "no-store", String(status));
  }
});

test("json(): extra headers are added, and one for a default header wins", () => {
  const limited = json({ ok: false }, 429, { "Retry-After": "60" });
  assert.equal(limited.headers.get("Retry-After"), "60");
  assert.equal(limited.headers.get("Cache-Control"), "no-store");

  const overridden = json({}, 200, { "Cache-Control": "private, max-age=5" });
  assert.equal(overridden.headers.get("Cache-Control"), "private, max-age=5");
  assert.equal(overridden.headers.get("X-Content-Type-Options"), "nosniff");
});

const workerDir = path.dirname(fileURLToPath(import.meta.url));
const sourceFiles = fs
  .readdirSync(workerDir)
  .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts") && name !== "response.ts");

test("no Worker source builds a JSON response itself — every route goes through json() (a private copy is how nosniff/no-store were forgotten)", () => {
  assert.ok(sourceFiles.length >= 7, `expected to scan the worker sources, found ${sourceFiles.join(", ")}`);
  for (const name of sourceFiles) {
    const source = fs.readFileSync(path.join(workerDir, name), "utf8");
    assert.doesNotMatch(source, /function json\(/, `${name} defines its own json()`);
    assert.doesNotMatch(source, /new Response\(\s*JSON\.stringify/, `${name} builds a JSON Response by hand`);
  }
});

test("the routes that answer in JSON import the shared helper", () => {
  for (const name of ["index.ts", "rate-limit.ts"]) {
    const source = fs.readFileSync(path.join(workerDir, name), "utf8");
    assert.match(source, /import \{ (?:[\w, ]+, )?json(?:, [\w, ]+)? \} from "\.\/response";/, name);
  }
});

test("a route that throws is a JSON 500 with no error code, never Cloudflare's HTML page (L14)", async (t) => {
  const logged = t.mock.method(console, "error", () => {});
  const res = await answerEvenOnThrow(async () => {
    throw new Error("KV is down for maria@example.com");
  });
  const line = logged.mock.calls.map((call) => call.arguments.map(String).join(" ")).join("\n");
  assert.match(line, /error=Error/);
  assert.doesNotMatch(line, /KV is down|maria@example\.com/, "the error's message never reaches the log (AUD-15-d-003)");
  assert.equal(res.status, 500);
  assert.equal(res.headers.get("Content-Type"), "application/json");
  assert.deepEqual(await res.json(), { ok: false });
  assert.equal((await answerEvenOnThrow(async () => json({ ok: true }))).status, 200);
});
