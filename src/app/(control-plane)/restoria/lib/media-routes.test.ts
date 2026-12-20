import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import sharp from "sharp";
import { GET as mediaRoute } from "../sites/[slug]/api/media/route";
import { createSite, deleteSiteMedia, writeSiteMedia } from "./sites";

/*
 * `GET /restoria/sites/<slug>/api/media` (AUD-17-b-005): the list a tab asks for when it comes back, so a photo
 * another tab deleted shows as missing. Temp folders only; nothing here writes through the route, so no backup is queued.
 */

const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200" };
const params = { params: Promise.resolve({ slug: "alpha" }) };

function workspace(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-media-routes-"));
  const names = { RESTORIA_SITES_DIR: "sites", RESTORIA_DATA_DIR: "data", RESTORIA_REPOS_DIR: "repos", RESTORIA_AUDIT_DIR: "audit", RESTORIA_SECRETS_FILE: "secrets.json" };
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

async function photo(color: string): Promise<string> {
  const png = await sharp({ create: { width: 40, height: 30, channels: 4, background: color } }).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

test("media route: GET answers the site's media list after another delete", async (t) => {
  workspace(t);
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  writeSiteMedia("alpha", [
    { path: "content/media/one.png", dataUrl: await photo("#c4553a") },
    { path: "content/media/two.png", dataUrl: await photo("#3a55c4") },
  ]);
  deleteSiteMedia("alpha", "content/media/one.png");
  const response = await mediaRoute(new Request("http://127.0.0.1:3200/restoria/sites/alpha/api/media", { headers: LOCAL }), params as never);
  assert.equal(response.status, 200);
  const answer = (await response.json()) as { ok: boolean; media: { path: string }[] };
  assert.equal(answer.ok, true);
  assert.deepEqual(answer.media.map((entry) => entry.path), ["content/media/two.png"]);
});

test("media route: a GET from another origin is refused like the other reads", async (t) => {
  workspace(t);
  createSite({ slug: "alpha", displayName: "alpha", source: { kind: "blank", vertical: "doctor" } });
  const request = new Request("http://127.0.0.1:3200/restoria/sites/alpha/api/media", { headers: { ...LOCAL, Origin: "https://example.com", "Sec-Fetch-Site": "cross-site" } });
  const response = await mediaRoute(request, params as never);
  assert.equal(response.status, 403);
});
