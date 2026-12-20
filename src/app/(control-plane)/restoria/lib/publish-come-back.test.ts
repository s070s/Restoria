import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { comeBack } from "../components/publish-dialogs";
import type { PublishFlow, ReturnableFlow } from "../components/publish-dialog-parts";
import { UNPUBLISHED_INFO } from "./publish-copy";

/**
 * UXF2 toast review 6: «Ρυθμίσεις δημοσίευσης…» opened from a dialog's message (`SettingsFlow.returnTo`) bring that
 * dialog back once they are closed, its site's facts read again (UX-022). The e2e no longer walks this way (a first
 * publish without a key opens nothing since UXF2-B12-F), so these tests hold it.
 */

const SITE = { slug: "dr-a", displayName: "Ιατρείο Α" };
const FRESH_INFO = { ...UNPUBLISHED_INFO, provisioned: true, accountId: "0123456789abcdef0123456789abcdef" };

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Answers every request with `answer` and keeps the asked addresses. */
function stubFetch(answer: () => Response): string[] {
  const asked: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    asked.push(String(input));
    return answer();
  }) as typeof fetch;
  return asked;
}

const jsonResponse = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** The flow `comeBack` opens, once it has opened one. */
function nextFlow(target: ReturnableFlow): Promise<PublishFlow> {
  return new Promise((resolve) => comeBack(target, resolve));
}

test("comeBack: a dialog without a site («Αναβάθμιση όλων») comes back at once, mounted anew", () => {
  const opened: PublishFlow[] = [];
  const before = Date.now();
  comeBack({ kind: "upgradeAll" }, (next) => opened.push(next));
  assert.equal(opened.length, 1, "opened without waiting for a request");
  const flow = opened[0];
  assert.equal(flow.kind, "upgradeAll");
  assert.ok("returned" in flow && typeof flow.returned === "number" && flow.returned >= before, "a new `returned` mounts it anew");
});

test("comeBack: a site's dialog comes back with the facts read again, its answer dropped so it asks again", async () => {
  const asked = stubFetch(() => jsonResponse(200, { ok: true, settings: {}, sites: { [SITE.slug]: FRESH_INFO }, disk: null }));
  const answered = { ok: true, value: {} } as unknown as NonNullable<Extract<ReturnableFlow, { site: unknown }>["answered"]>;
  const flow = await nextFlow({ kind: "provision", site: SITE, info: UNPUBLISHED_INFO, answered, test: true });
  assert.deepEqual(asked, [`/restoria/api/publish-overview?slug=${SITE.slug}`]);
  assert.equal(flow.kind, "provision");
  if (!("site" in flow)) throw new Error("the site's dialog came back without its site");
  assert.deepEqual(flow.site, SITE);
  assert.deepEqual(flow.info, FRESH_INFO, "the facts as they are now");
  assert.equal(flow.answered, undefined, "a flow the tray opened on a finished run asks again");
  assert.equal(flow.test, true, "the rest of the flow is kept");
  assert.equal(typeof flow.returned, "number");
});

test("comeBack: when the facts cannot be read, the dialog still comes back with the ones it had", async () => {
  stubFetch(() => jsonResponse(500, { error: "internal" }));
  const flow = await nextFlow({ kind: "publish", site: SITE, info: UNPUBLISHED_INFO });
  if (!("site" in flow)) throw new Error("the site's dialog came back without its site");
  assert.deepEqual(flow.info, UNPUBLISHED_INFO);
  assert.equal(typeof flow.returned, "number");
});

test("closing «Ρυθμίσεις δημοσίευσης…» opened with `returnTo` runs comeBack; opened from a dialog, they carry it as `returnTo`", () => {
  const dialogs = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components", "publish-dialogs.tsx"), "utf8");
  assert.match(dialogs, /onFlow\(\{ kind: "settings", returnTo: flow \}\)/);
  assert.match(dialogs, /<SettingsDialog onClose=\{returnTo \? \(\) => comeBack\(returnTo, onFlow\) : onClose\}/);
});

test("UXF3-M (C3-09): the guide's status, missing, go-public and Brevo-key flows carry the guide as returnTo, and closing them comes back to it", () => {
  const dialogs = readFileSync(join(process.cwd(), "src/app/(control-plane)/restoria/components/publish-dialogs.tsx"), "utf8");
  const caseBody = (kind: string) => {
    const start = dialogs.indexOf(`case "${kind}":`);
    const next = dialogs.indexOf('case "', start + 1);
    return dialogs.slice(start, next === -1 ? undefined : next);
  };
  for (const kind of ["status", "missing", "goPublic", "brevoKey"]) {
    assert.ok(caseBody(kind).includes("closeOrReturn"), `${kind} closes through closeOrReturn`);
  }
  assert.match(dialogs, /openFromGuide/);
});
