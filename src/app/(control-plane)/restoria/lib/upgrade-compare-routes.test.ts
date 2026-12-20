import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { GET as compareRoute } from "../api/sites/[slug]/upgrade/compare/route";
import { GET as pictureRoute } from "../api/sites/[slug]/upgrade/pictures/[name]/route";
import { saveCompare, startCompare, type SavedCompare } from "../publish/compare-store";

/** The routes of a site's page compare (RS-UPG-SAFE): one picture, and the last result. Temp folders only. */

const LOCAL = { Host: "127.0.0.1:3200" };
const PICTURE = "001-390-dark-before.png";

function workspace(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-compare-routes-"));
  const names = { RESTORIA_SITES_DIR: "sites", RESTORIA_DATA_DIR: "data", RESTORIA_AUDIT_DIR: "audit", RESTORIA_SECRETS_FILE: "secrets.json" };
  const previous = new Map<string, string | undefined>();
  for (const [name, folder] of Object.entries(names)) {
    previous.set(name, process.env[name]);
    process.env[name] = join(base, folder);
  }
  t.after(() => {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    rmSync(base, { recursive: true, force: true });
  });
}

function picture(name: string, headers: Record<string, string> = LOCAL): Promise<Response> {
  const request = new Request(`http://127.0.0.1:3200/restoria/api/sites/dr-a/upgrade/pictures/${name}`, { headers });
  return pictureRoute(request, { params: Promise.resolve({ slug: "dr-a", name }) } as never);
}

function compare(): Promise<Response> {
  const request = new Request("http://127.0.0.1:3200/restoria/api/sites/dr-a/upgrade/compare", { headers: LOCAL });
  return compareRoute(request, { params: Promise.resolve({ slug: "dr-a" }) } as never);
}

test("a compare picture is answered as an uncached PNG; another name or a missing file is 404", async (t) => {
  workspace(t);
  writeFileSync(join(startCompare("dr-a").pictureDir, PICTURE), "PNG");
  const found = await picture(PICTURE);
  assert.equal(found.status, 200);
  assert.deepEqual([found.headers.get("content-type"), found.headers.get("cache-control")], ["image/png", "no-store"]);
  assert.equal(await found.text(), "PNG");
  for (const name of ["002-390-dark-before.png", "../result.json", "result.json"]) assert.equal((await picture(name)).status, 404, name);
  // The read guard: another site's page may not ask.
  assert.equal((await picture(PICTURE, { ...LOCAL, "sec-fetch-site": "cross-site" })).status, 403);
});

test("the compare route answers the saved live result, or {compare: null}", async (t) => {
  workspace(t);
  assert.deepEqual(await (await compare()).json(), { compare: null });
  const saved: SavedCompare = { kind: "live", engineSha: "sha-1", at: "2026-11-28T10:00:00.000Z", result: { views: 4, identical: 4, differences: [], allowed: [], unloaded: [] }, differencesHash: "h" };
  saveCompare("dr-a", saved);
  assert.deepEqual(await (await compare()).json(), saved);
});
