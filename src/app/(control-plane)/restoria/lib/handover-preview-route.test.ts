import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { POST as previewRoute } from "../api/sites/[slug]/handover/preview/route";
import { SiteError } from "./site-error";
import { readLinkPreview } from "./handover-checks";
import { createSite } from "./sites";

/* `POST /restoria/api/sites/<slug>/handover/preview` (RS-ONBOARD-06): the guard's refusals, which come before any site is asked. */

const params = { params: Promise.resolve({ slug: "dr-a" }) };
const URL_OF_ROUTE = "http://127.0.0.1:3200/restoria/api/sites/dr-a/handover/preview";

test("preview route: a request without a JSON body, or from another host, is refused before anything is read", async () => {
  const noBody = await previewRoute(new Request(URL_OF_ROUTE, { method: "POST", headers: { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200" } }), params as never);
  assert.equal(noBody.status, 415);
  const foreign = await previewRoute(
    new Request(URL_OF_ROUTE, { method: "POST", headers: { Host: "example.com", Origin: "http://example.com", "Content-Type": "application/json" }, body: "{}" }),
    params as never,
  );
  assert.equal(foreign.status, 403);
});

function workspace(t: TestContext): string {
  const base = mkdtempSync(join(tmpdir(), "restoria-preview-route-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  return base;
}

test("a site linked to a separate repository is refused, and nothing is asked", async (t) => {
  const base = workspace(t);
  createSite({ slug: "dr-a", displayName: "Dr A", source: { kind: "blank", vertical: "doctor" } });
  const repo = join(base, "linked-repo");
  mkdirSync(join(repo, "content"), { recursive: true });
  copyFileSync(join(base, "sites", "dr-a", "content", "content.json"), join(repo, "content", "content.json"));
  createSite({ slug: "linked", displayName: "Linked", source: { kind: "link", path: repo } });
  const asked: string[] = [];
  const fetchFn = async (url: string) => {
    asked.push(url);
    return new Response("", { status: 200 });
  };
  await assert.rejects(
    () => readLinkPreview("linked", { fetch: fetchFn }),
    (error) => error instanceof SiteError && error.status === 403 && error.code === "read_only",
  );
  assert.deepEqual(asked, []);
});
