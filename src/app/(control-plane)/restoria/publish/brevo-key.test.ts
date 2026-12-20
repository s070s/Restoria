import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import {
  BREVO_KEY_EMPTY,
  BREVO_KEY_IP_BLOCKED,
  BREVO_KEY_NO_DOMAIN,
  BREVO_KEY_PROVIDER_ERROR,
  BREVO_KEY_REJECTED,
  BREVO_KEY_UNREACHABLE,
  BREVO_KEY_SAVED_LINE,
  BREVO_KEY_SAVED_PUBLISH_LINE,
  BREVO_KEY_SECRET_NAME,
  BREVO_KEY_WRONG_SHAPE,
  brevoKeyProblem,
  brevoKeySavedLine,
  brevoKeyStatusLine,
  TURNSTILE_ONLY_NO_DOMAIN,
  TURNSTILE_ONLY_WITH_KEY,
  TURNSTILE_ONLY_SAVED_LINE,
  TURNSTILE_ONLY_SAVED_PUBLISH_LINE,
  SPAM_CHECK_DESCRIPTION,
  turnstileOnlySavedLine,
} from "../lib/brevo-key-copy";
import { SiteError } from "../lib/site-error";
import { createSite, readSite, saveSiteContent } from "../lib/sites";
import { readAudit } from "./audit";
import { isTurnstileOnlyRequest, parseBrevoKeyRequest, readBrevoKeyStatus, saveBrevoKey, saveTurnstileOnly } from "./brevo-key";
import { POST as brevoKeyRoute } from "../api/sites/[slug]/brevo-key/route";
import {
  ACCOUNT,
  fakeFetch as fakeCloudflareFetch,
  operationsWorkspace,
  provisionedSite,
  SLUG,
  TOKEN,
  URL_OF_SITE,
  WORKER,
  type FakeRoute,
  type RecordedCall,
} from "./operations-fixture";
import { turnstileHostname } from "../lib/turnstile-hosts";
import type { HttpFetch } from "./http";
import { TURNSTILE_NO_SECRET_SENTENCE, TURNSTILE_ONLY_NO_SECRET_SENTENCE, TURNSTILE_SECRET_NAME } from "./turnstile-widget";

/** A made-up key of Brevo's shape: never a real one. */
const KEY = "xkeysib-0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab-TestOnly12345678";
const SECRETS_PATH = `/accounts/${ACCOUNT}/workers/scripts/${WORKER}/secrets`;
const WIDGETS_PATH = `/accounts/${ACCOUNT}/challenges/widgets`;
/** Made-up Turnstile keys of Cloudflare's shape: never real ones. */
const SITE_KEY = "0x4AAAAAAATestOnlySiteKey00";
const WIDGET_SECRET = "0x4AAAAAAATestOnlyWidgetSecretXYZ0123456789";
const DOMAIN = "iatreio-dokimi.gr";
/** The test site's workers.dev host (from its `deploy.url`): a new widget lists it before the domain. */
const WORKERS_DEV_HOST = new URL(URL_OF_SITE).hostname;

/** A listed widget, as Cloudflare lists them (no secret). */
const LISTED_WIDGET = { sitekey: SITE_KEY, name: `${DOMAIN} forms`, domains: [DOMAIN], mode: "managed", created_on: "2026-10-01T00:00:00Z" };

interface TurnstileRouteOptions {
  /** The Worker's secret names. */
  readonly names?: readonly string[];
  /** The widgets the account already has. */
  readonly widgets?: readonly unknown[];
  /** What the create (and a read of one widget) answers. */
  readonly widgetAnswer?: () => unknown;
  /** What the `PUT` of a secret answers. */
  readonly put?: (call: RecordedCall) => unknown;
}

/** What Brevo's `GET /v3/account` answers in a test: an HTTP status, a status with a JSON body, or `"network"` for a call that never arrives. */
type BrevoAnswer = number | { readonly status: number; readonly json: unknown } | "network";

interface BrevoCall {
  readonly method: string;
  readonly url: string;
  readonly apiKey: string | null;
  /** The options that keep the key on Brevo's host and the call short (UXF-25 review). */
  readonly redirect: RequestRedirect | undefined;
  readonly hasTimeoutSignal: boolean;
}

/**
 * The fake Cloudflare of the fixture plus a fake Brevo (no network): Brevo calls are listed apart in `brevoCalls`, so
 * the Cloudflare `calls` of the older tests read as before. The answer defaults to «the key is accepted».
 */
function fakeFetch(
  cloudflareRoutes: readonly FakeRoute[],
  brevo: BrevoAnswer = 200,
): { fetch: HttpFetch; calls: RecordedCall[]; brevoCalls: BrevoCall[]; brevoResponses: Response[] } {
  const cloudflare = fakeCloudflareFetch(cloudflareRoutes);
  const brevoCalls: BrevoCall[] = [];
  const brevoResponses: Response[] = [];
  const fetch: HttpFetch = async (url, init) => {
    if (!url.startsWith("https://api.brevo.com/")) return cloudflare.fetch(url, init);
    const apiKey = new Headers(init.headers).get("api-key");
    brevoCalls.push({
      method: (init.method ?? "GET").toUpperCase(),
      url,
      apiKey,
      redirect: init.redirect,
      hasTimeoutSignal: init.signal instanceof AbortSignal,
    });
    // A real network error can quote what was sent: the key must not reach the Owner through it.
    if (brevo === "network") throw new TypeError(`fetch failed (connect ECONNRESET, api-key ${apiKey})`);
    const status = typeof brevo === "number" ? brevo : brevo.status;
    const json = typeof brevo === "number" ? { email: "owner@example.invalid" } : brevo.json;
    const response = new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
    brevoResponses.push(response);
    return response;
  };
  return { fetch, calls: cloudflare.calls, brevoCalls, brevoResponses };
}

/** The Worker's secrets (names only), the account's widgets, a widget create or read, and an accepted `PUT`. */
function routes(options: TurnstileRouteOptions = {}): FakeRoute[] {
  const widgetAnswer = options.widgetAnswer ?? (() => ({ ...LISTED_WIDGET, secret: WIDGET_SECRET }));
  return [
    ["GET", /\/workers\/scripts\/[^/]+\/secrets$/, () => (options.names ?? []).map((name) => ({ name, type: "secret_text" }))],
    ["PUT", /\/workers\/scripts\/[^/]+\/secrets$/, options.put ?? ((call) => ({ name: (call.body as { name: string }).name, type: "secret_text" }))],
    ["GET", /\/challenges\/widgets$/, () => options.widgets ?? []],
    ["GET", /\/challenges\/widgets\/[^/]+$/, widgetAnswer],
    ["POST", /\/challenges\/widgets$/, widgetAnswer],
  ];
}

/** Give the test site its domain (or none), as the editor's «Τομέας» would. */
function setDomain(domain: string | null): void {
  const { meta, content } = readSite(SLUG);
  const identity = { ...content.identity, domain };
  saveSiteContent(SLUG, { ...content, identity }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
}

function storedSiteKey(): string | null {
  return readSite(SLUG).content.integrations.turnstile.siteKey;
}

function callList(calls: readonly RecordedCall[]): string[][] {
  return calls.map((call) => [call.method, call.path]);
}

/** Every file under `folder`, as one text (the audit log, the site folder). */
function allText(folder: string): string {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
    .join("\n");
}

async function refusal(run: () => unknown): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof SiteError, String(err));
    return err;
  }
  assert.fail("expected a refusal");
}

test("brevoKeyProblem: an empty box, a wrong shape, or a key with a space are refused in plain Greek; a Brevo key passes, trimmed", () => {
  assert.equal(brevoKeyProblem(""), BREVO_KEY_EMPTY);
  assert.equal(brevoKeyProblem("   "), BREVO_KEY_EMPTY);
  assert.equal(brevoKeyProblem("sk-live-0123456789abcdef0123456789"), BREVO_KEY_WRONG_SHAPE);
  assert.equal(brevoKeyProblem("xkeysib-short"), BREVO_KEY_WRONG_SHAPE);
  assert.equal(brevoKeyProblem("xkeysib-0123456789abcdef 0123456789abcdef"), BREVO_KEY_WRONG_SHAPE);
  assert.equal(brevoKeyProblem(`  ${KEY}\n`), null);
});

test("brevoKeyStatusLine says whether the site has a key and its Turnstile check; the saved line says when to publish", () => {
  assert.match(brevoKeyStatusLine(true, true), /έχει ήδη κλειδί Brevo/);
  assert.match(brevoKeyStatusLine(true, false), /όχι έλεγχο Turnstile/);
  assert.match(brevoKeyStatusLine(false, false), /δεν έχει ακόμη κλειδί Brevo/);
  assert.match(brevoKeyStatusLine(false, false), /Δεν έχει ούτε έλεγχο Turnstile./);
  assert.doesNotMatch(brevoKeyStatusLine(false, true), /ούτε έλεγχο Turnstile/);
  assert.equal(brevoKeySavedLine(true), BREVO_KEY_SAVED_PUBLISH_LINE);
  assert.equal(brevoKeySavedLine(false), BREVO_KEY_SAVED_LINE);
  assert.equal(turnstileOnlySavedLine(false), TURNSTILE_ONLY_SAVED_LINE);
  assert.match(TURNSTILE_ONLY_SAVED_LINE, /ήταν ήδη αποθηκευμένος.*πατήστε «Δημοσίευση»/);
});

test("turnstileHostname: one widget for the domain and its www address", () => {
  assert.equal(turnstileHostname(" WWW.Iatreio-Dokimi.gr "), DOMAIN);
  assert.equal(turnstileHostname(DOMAIN), DOMAIN);
});

test("parseBrevoKeyRequest returns the trimmed key, and its refusal never quotes what was sent", async () => {
  assert.equal(parseBrevoKeyRequest({ key: ` ${KEY} ` }), KEY);
  const wrong = "xkeysib-not a key at all, pasted with words";
  const err = await refusal(() => parseBrevoKeyRequest({ key: wrong }));
  assert.equal(err.code, "invalid_request");
  assert.equal(err.status, 400);
  assert.equal(err.message, BREVO_KEY_WRONG_SHAPE);
  assert.ok(!JSON.stringify({ ...err.details, message: err.message }).includes(wrong));
  assert.equal((await refusal(() => parseBrevoKeyRequest({}))).message, BREVO_KEY_EMPTY);
  assert.equal((await refusal(() => parseBrevoKeyRequest(null))).message, BREVO_KEY_EMPTY);
});

test("readBrevoKeyStatus lists the Worker's secret names with GET only, and reads the document's Turnstile site key", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const without = fakeFetch(routes({ names: ["GITHUB_APP_PRIVATE_KEY"] }));
  assert.deepEqual(await readBrevoKeyStatus(SLUG, { fetch: without.fetch }), { set: false, turnstile: false });
  assert.deepEqual(callList(without.calls), [["GET", SECRETS_PATH]]);
  assert.equal(without.calls[0].authorization, `Bearer ${TOKEN}`);

  const keyOnly = fakeFetch(routes({ names: [BREVO_KEY_SECRET_NAME, TURNSTILE_SECRET_NAME] }));
  assert.deepEqual(await readBrevoKeyStatus(SLUG, { fetch: keyOnly.fetch }), { set: true, turnstile: false }, "no site key in the document yet");
});

test("saveBrevoKey creates the Turnstile widget, writes its secret, keeps its site key, then writes BREVO_API_KEY; no secret in any file", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(`www.${DOMAIN}`);
  const { fetch, calls } = fakeFetch(routes());
  assert.deepEqual(await saveBrevoKey(SLUG, KEY, { fetch }), { set: true, turnstile: true, publishNeeded: true });

  assert.deepEqual(callList(calls), [
    ["GET", WIDGETS_PATH],
    ["GET", SECRETS_PATH],
    ["POST", WIDGETS_PATH],
    ["PUT", SECRETS_PATH],
    ["PUT", SECRETS_PATH],
  ]);
  assert.deepEqual(calls[2].body, { name: `${DOMAIN} forms`, domains: [WORKERS_DEV_HOST, DOMAIN], mode: "managed" });
  assert.deepEqual(calls[3].body, { name: TURNSTILE_SECRET_NAME, text: WIDGET_SECRET, type: "secret_text" });
  assert.deepEqual(calls[4].body, { name: BREVO_KEY_SECRET_NAME, text: KEY, type: "secret_text" });
  assert.equal(storedSiteKey(), SITE_KEY);

  const actions = readAudit(SLUG).filter((entry) => entry.operation === "brevo_key").map((entry) => entry.action);
  assert.ok(actions.includes(`cloudflare POST ${WIDGETS_PATH}`));
  assert.ok(actions.includes(`Turnstile widget created (site key ${SITE_KEY})`));
  assert.ok(actions.includes(`Worker secret ${TURNSTILE_SECRET_NAME} saved`));
  assert.ok(actions.includes(`Worker secret ${BREVO_KEY_SECRET_NAME} saved`));
  for (const folder of [workspace.audit, workspace.sites]) {
    assert.ok(!allText(folder).includes(KEY), `the key is not stored under ${folder}`);
    assert.ok(!allText(folder).includes("xkeysib-"), `nothing shaped like a Brevo key under ${folder}`);
    assert.ok(!allText(folder).includes(WIDGET_SECRET), `the Turnstile secret is not stored under ${folder}`);
  }

  // Saved again: the widget and the Worker's secret are found, so only the Brevo key is written, and no publish is due.
  const again = fakeFetch(routes({ names: [TURNSTILE_SECRET_NAME, BREVO_KEY_SECRET_NAME], widgets: [LISTED_WIDGET] }));
  assert.deepEqual(await saveBrevoKey(SLUG, KEY, { fetch: again.fetch }), { set: true, turnstile: true, publishNeeded: false });
  assert.deepEqual(callList(again.calls), [
    ["GET", WIDGETS_PATH],
    ["GET", SECRETS_PATH],
    ["PUT", SECRETS_PATH],
  ]);
  assert.equal((again.calls[2].body as { name: string }).name, BREVO_KEY_SECRET_NAME);
});

test("an existing widget whose secret the Worker lacks is read once (no second widget), and its secret written", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const { fetch, calls } = fakeFetch(routes({ widgets: [LISTED_WIDGET] }));
  assert.deepEqual(await saveBrevoKey(SLUG, KEY, { fetch }), { set: true, turnstile: true, publishNeeded: true });
  assert.deepEqual(callList(calls), [
    ["GET", WIDGETS_PATH],
    ["GET", SECRETS_PATH],
    ["GET", `${WIDGETS_PATH}/${SITE_KEY}`],
    ["PUT", SECRETS_PATH],
    ["PUT", SECRETS_PATH],
  ]);
  assert.equal((calls[3].body as { name: string }).name, TURNSTILE_SECRET_NAME);
  assert.ok(!allText(workspace.audit).includes(WIDGET_SECRET));
});

test("a site with no domain is refused before any call, and no Brevo key is written", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const { fetch, calls } = fakeFetch(routes());
  const err = await refusal(() => saveBrevoKey(SLUG, KEY, { fetch }));
  assert.equal(err.code, "invalid_request");
  assert.equal(err.message, BREVO_KEY_NO_DOMAIN);
  assert.deepEqual(calls, []);
});

test("a key without the Turnstile permission is refused naming it, and the Brevo key is never written", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const forbidden = () =>
    new Response(JSON.stringify({ success: false, errors: [{ code: 10000, message: "Authentication error" }], messages: [], result: null }), {
      status: 403,
      headers: { "content-type": "application/json" },
    });
  const { fetch, calls } = fakeFetch(routes({ widgetAnswer: forbidden }));
  const err = await refusal(() => saveBrevoKey(SLUG, KEY, { fetch }));
  assert.equal(err.code, "provider_auth");
  assert.equal(err.details.permission, "Turnstile: Edit");
  assert.ok(!calls.some((call) => call.method === "PUT"), "no secret written");
  assert.equal(storedSiteKey(), null);
});

test("a widget answer with no secret stops the save before any write", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const { fetch, calls } = fakeFetch(routes({ widgetAnswer: () => LISTED_WIDGET }));
  const err = await refusal(() => saveBrevoKey(SLUG, KEY, { fetch }));
  assert.equal(err.code, "provider_error");
  assert.equal(err.message, TURNSTILE_NO_SECRET_SENTENCE);
  assert.ok(!calls.some((call) => call.method === "PUT"));
  assert.equal(storedSiteKey(), null);
});

test("a site not published yet is refused before any call", async (t) => {
  operationsWorkspace(t);
  createSite({ slug: SLUG, displayName: "Δρ Δοκιμή", source: { kind: "blank", vertical: "doctor" } });
  const { fetch, calls, brevoCalls } = fakeFetch(routes());
  assert.equal((await refusal(() => saveBrevoKey(SLUG, KEY, { fetch }))).code, "not_provisioned");
  assert.equal((await refusal(() => readBrevoKeyStatus(SLUG, { fetch }))).code, "not_provisioned");
  assert.deepEqual(calls, []);
  assert.deepEqual(brevoCalls, [], "the key goes nowhere when the site cannot take it");
});

test("without publishing settings the key is refused with not_configured, and nothing is sent", async (t) => {
  const workspace = operationsWorkspace(t, false);
  provisionedSite(workspace);
  const { fetch, calls, brevoCalls } = fakeFetch(routes());
  assert.equal((await refusal(() => saveBrevoKey(SLUG, KEY, { fetch }))).code, "not_configured");
  assert.deepEqual(calls, []);
  assert.deepEqual(brevoCalls, [], "the key goes nowhere without the publishing settings");
});

test("a Cloudflare refusal of the write is a provider error that never quotes the key", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const refused = () =>
    new Response(JSON.stringify({ success: false, errors: [{ code: 10000, message: `Authentication error for ${KEY}` }], messages: [], result: null }), {
      status: 403,
      headers: { "content-type": "application/json" },
    });
  const { fetch } = fakeFetch(routes({ names: [TURNSTILE_SECRET_NAME], widgets: [LISTED_WIDGET], put: refused }));
  const err = await refusal(() => saveBrevoKey(SLUG, KEY, { fetch }));
  assert.match(err.code, /^provider_/);
  assert.ok(!JSON.stringify({ ...err.details, message: err.message }).includes(KEY));
  assert.ok(!allText(workspace.audit).includes(KEY));
});

// «Μόνο έλεγχος Turnstile» (RS-TURNSTILE-NO-BREVO): the check for a contact form, with no Brevo key.

const FORBIDDEN = () =>
  new Response(JSON.stringify({ success: false, errors: [{ code: 10000, message: "Authentication error" }], messages: [], result: null }), {
    status: 403,
    headers: { "content-type": "application/json" },
  });

test("isTurnstileOnlyRequest is true only for {turnstileOnly: true}; a key body stays the Brevo save", () => {
  assert.equal(isTurnstileOnlyRequest({ turnstileOnly: true }), true);
  assert.equal(isTurnstileOnlyRequest({ turnstileOnly: "yes" }), false);
  assert.equal(isTurnstileOnlyRequest({ key: KEY }), false);
  assert.equal(isTurnstileOnlyRequest(null), false);
});

test("saveTurnstileOnly creates the widget, writes its secret and keeps its site key, with no Brevo call or key; no secret in any file", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(`www.${DOMAIN}`);
  const { fetch, calls } = fakeFetch(routes());
  assert.deepEqual(await saveTurnstileOnly(SLUG, { fetch }), { turnstile: true, publishNeeded: true });

  assert.deepEqual(callList(calls), [
    ["GET", WIDGETS_PATH],
    ["GET", SECRETS_PATH],
    ["POST", WIDGETS_PATH],
    ["PUT", SECRETS_PATH],
  ]);
  assert.deepEqual(calls[2].body, { name: `${DOMAIN} forms`, domains: [WORKERS_DEV_HOST, DOMAIN], mode: "managed" });
  assert.deepEqual(calls[3].body, { name: TURNSTILE_SECRET_NAME, text: WIDGET_SECRET, type: "secret_text" });
  assert.ok(!calls.some((call) => call.method === "PUT" && (call.body as { name: string }).name === BREVO_KEY_SECRET_NAME), "no Brevo key written");
  assert.equal(storedSiteKey(), SITE_KEY, "stored where the Brevo path stores it");

  const actions = readAudit(SLUG).filter((entry) => entry.operation === "brevo_key").map((entry) => entry.action);
  assert.ok(actions.includes(`Turnstile widget created (site key ${SITE_KEY})`));
  assert.ok(actions.includes(`Worker secret ${TURNSTILE_SECRET_NAME} saved`));
  assert.ok(!actions.some((action) => action.includes(BREVO_KEY_SECRET_NAME)));
  for (const folder of [workspace.audit, workspace.sites]) assert.ok(!allText(folder).includes(WIDGET_SECRET), `the Turnstile secret is not stored under ${folder}`);
});

test("saveTurnstileOnly reuses an existing widget (read once, no second widget) and an already complete set-up costs no write", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const reuse = fakeFetch(routes({ widgets: [LISTED_WIDGET] }));
  assert.deepEqual(await saveTurnstileOnly(SLUG, { fetch: reuse.fetch }), { turnstile: true, publishNeeded: true });
  assert.deepEqual(callList(reuse.calls), [
    ["GET", WIDGETS_PATH],
    ["GET", SECRETS_PATH],
    ["GET", `${WIDGETS_PATH}/${SITE_KEY}`],
    ["PUT", SECRETS_PATH],
  ]);
  assert.equal(storedSiteKey(), SITE_KEY);

  const again = fakeFetch(routes({ names: [TURNSTILE_SECRET_NAME], widgets: [LISTED_WIDGET] }));
  assert.deepEqual(await saveTurnstileOnly(SLUG, { fetch: again.fetch }), { turnstile: true, publishNeeded: false });
  assert.deepEqual(callList(again.calls), [
    ["GET", WIDGETS_PATH],
    ["GET", SECRETS_PATH],
  ]);
});

test("the Brevo path after the check alone reuses the widget and secret and only adds the Brevo key", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  await saveTurnstileOnly(SLUG, { fetch: fakeFetch(routes()).fetch });
  const { fetch, calls } = fakeFetch(routes({ names: [TURNSTILE_SECRET_NAME], widgets: [LISTED_WIDGET] }));
  assert.deepEqual(await saveBrevoKey(SLUG, KEY, { fetch }), { set: true, turnstile: true, publishNeeded: false });
  assert.deepEqual(callList(calls), [
    ["GET", WIDGETS_PATH],
    ["GET", SECRETS_PATH],
    ["PUT", SECRETS_PATH],
  ]);
  assert.equal((calls[2].body as { name: string }).name, BREVO_KEY_SECRET_NAME);
});

test("saveTurnstileOnly: no domain is refused before any call, in words that do not mention a Brevo key", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const { fetch, calls } = fakeFetch(routes());
  const err = await refusal(() => saveTurnstileOnly(SLUG, { fetch }));
  assert.equal(err.code, "invalid_request");
  assert.equal(err.message, TURNSTILE_ONLY_NO_DOMAIN);
  assert.ok(!err.message.includes("Brevo"));
  assert.deepEqual(calls, []);
});

test("saveTurnstileOnly: a key without the Turnstile permission is refused naming it, and nothing is written", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const { fetch, calls } = fakeFetch(routes({ widgetAnswer: FORBIDDEN }));
  const err = await refusal(() => saveTurnstileOnly(SLUG, { fetch }));
  assert.equal(err.code, "provider_auth");
  assert.equal(err.details.permission, "Turnstile: Edit");
  assert.ok(!calls.some((call) => call.method === "PUT"), "no secret written");
  assert.equal(storedSiteKey(), null);
});

test("saveTurnstileOnly: a widget answer with no secret stops before any write, and the refusal does not mention a Brevo key", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const { fetch, calls } = fakeFetch(routes({ widgetAnswer: () => LISTED_WIDGET }));
  const err = await refusal(() => saveTurnstileOnly(SLUG, { fetch }));
  assert.equal(err.code, "provider_error");
  assert.equal(err.message, TURNSTILE_ONLY_NO_SECRET_SENTENCE);
  assert.ok(!err.message.includes("Brevo"));
  assert.ok(!calls.some((call) => call.method === "PUT"));
  assert.equal(storedSiteKey(), null);
});

test("saveTurnstileOnly: without the Cloudflare key (publishing settings) it is refused with not_configured, and nothing is sent", async (t) => {
  const workspace = operationsWorkspace(t, false);
  provisionedSite(workspace);
  const { fetch, calls } = fakeFetch(routes());
  assert.equal((await refusal(() => saveTurnstileOnly(SLUG, { fetch }))).code, "not_configured");
  assert.deepEqual(calls, []);
});

test("saveTurnstileOnly: a site not published yet is refused before any call", async (t) => {
  operationsWorkspace(t);
  createSite({ slug: SLUG, displayName: "Δρ Δοκιμή", source: { kind: "blank", vertical: "doctor" } });
  const { fetch, calls } = fakeFetch(routes());
  assert.equal((await refusal(() => saveTurnstileOnly(SLUG, { fetch }))).code, "not_provisioned");
  assert.deepEqual(calls, []);
});

test("saveTurnstileOnly: a Cloudflare refusal of the secret write is a provider error and leaves the document untouched", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const { fetch } = fakeFetch(routes({ put: FORBIDDEN }));
  assert.match((await refusal(() => saveTurnstileOnly(SLUG, { fetch }))).code, /^provider_/);
  assert.equal(storedSiteKey(), null);
});

test("turnstileOnlySavedLine and the status line tell the check-alone states apart from the Brevo ones", () => {
  assert.equal(turnstileOnlySavedLine(true), TURNSTILE_ONLY_SAVED_PUBLISH_LINE);
  assert.equal(turnstileOnlySavedLine(false), TURNSTILE_ONLY_SAVED_LINE);
  assert.match(brevoKeyStatusLine(false, true), /έχει έλεγχο Turnstile.*όχι κλειδί Brevo/);
});

test("a new widget lists the workers.dev address and the domain; a site with only a workers.dev address cannot save (no domain refusal stays)", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const { fetch, calls } = fakeFetch(routes());
  await saveTurnstileOnly(SLUG, { fetch });
  const created = calls.find((call) => call.method === "POST" && call.path === WIDGETS_PATH);
  assert.deepEqual((created?.body as { domains: string[] }).domains, [WORKERS_DEV_HOST, DOMAIN]);

  setDomain(null);
  const none = fakeFetch(routes());
  assert.equal((await refusal(() => saveTurnstileOnly(SLUG, { fetch: none.fetch }))).message, TURNSTILE_ONLY_NO_DOMAIN);
  assert.equal(none.calls.length, 0);
});

test("an existing widget is reused as it is: no create, so its hostnames are not rewritten", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const { fetch, calls } = fakeFetch(routes({ widgets: [LISTED_WIDGET] }));
  await saveBrevoKey(SLUG, KEY, { fetch });
  assert.ok(!calls.some((call) => call.method === "POST" && call.path === WIDGETS_PATH));
});

test("a body with both a key and turnstileOnly is refused before any work, and the key is never echoed", async (t) => {
  operationsWorkspace(t);
  const err = await refusal(() => isTurnstileOnlyRequest({ turnstileOnly: true, key: KEY }));
  assert.equal(err.code, "invalid_request");
  assert.equal(err.status, 400);
  assert.equal(err.message, TURNSTILE_ONLY_WITH_KEY);
  assert.ok(!JSON.stringify({ ...err.details, message: err.message }).includes(KEY));
});

/** POST to the real route with the global fetch replaced by the fake Cloudflare (restored afterwards). */
async function postRoute(t: TestContext, body: unknown, fake: { fetch: HttpFetch }): Promise<Response> {
  const original = globalThis.fetch;
  globalThis.fetch = ((url: string | URL | Request, init?: RequestInit) => fake.fetch(String(url), init ?? {})) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  const origin = "http://127.0.0.1:3200";
  const request = new Request(`${origin}/restoria/api/sites/${SLUG}/brevo-key`, {
    method: "POST",
    headers: { Host: "127.0.0.1:3200", Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return brevoKeyRoute(request, { params: Promise.resolve({ slug: SLUG }) } as never);
}

test("brevo-key route: both a key and turnstileOnly answer 400 and call nothing; {turnstileOnly: true} sends no Brevo PUT", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);

  const both = fakeFetch(routes());
  const refused = await postRoute(t, { turnstileOnly: true, key: KEY }, both);
  assert.equal(refused.status, 400);
  assert.equal(both.calls.length, 0, "nothing was asked of Cloudflare");
  assert.equal(storedSiteKey(), null);

  const only = fakeFetch(routes());
  const accepted = await postRoute(t, { turnstileOnly: true }, only);
  assert.equal(accepted.status, 200);
  assert.deepEqual(await accepted.json(), { ok: true, turnstile: true, publishNeeded: true });
  const puts = only.calls.filter((call) => call.method === "PUT").map((call) => (call.body as { name: string }).name);
  assert.deepEqual(puts, [TURNSTILE_SECRET_NAME]);
  assert.deepEqual(only.brevoCalls, [], "the check alone never asks Brevo");
});

// UXF-25 (A5-16): the key is checked at Brevo before anything is saved.

test("UXF-25: a 401 from Brevo saves nothing and answers the «not accepted» text naming the key field", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const { fetch, calls, brevoCalls } = fakeFetch(routes(), 401);
  const err = await refusal(() => saveBrevoKey(SLUG, KEY, { fetch }));
  assert.equal(err.code, "invalid_request");
  assert.equal(err.status, 400);
  assert.equal(err.message, BREVO_KEY_REJECTED);
  assert.equal(err.details.field, "key");
  assert.match(BREVO_KEY_REJECTED, /^Το Brevo δεν δέχτηκε το κλειδί \(λάθος κλειδί ή μπλοκαρισμένη διεύθυνση IP στο Brevo\)\./);
  assert.deepEqual(callList(calls), [], "no Cloudflare call: no widget, no secret");
  assert.equal(storedSiteKey(), null, "the document is untouched");
  assert.equal(brevoCalls.length, 1);
  assert.ok(!JSON.stringify({ ...err.details, message: err.message }).includes(KEY));
  assert.ok(!existsSync(workspace.audit), "nothing was done, so nothing is audited");
});

test("UXF-25: a 200 from Brevo saves; the key goes only to Brevo's own HTTPS host, in the api-key header, by GET", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const { fetch, calls, brevoCalls } = fakeFetch(routes(), 200);
  assert.deepEqual(await saveBrevoKey(SLUG, KEY, { fetch }), { set: true, turnstile: true, publishNeeded: true });
  assert.deepEqual(brevoCalls, [{ method: "GET", url: "https://api.brevo.com/v3/account", apiKey: KEY, redirect: "error", hasTimeoutSignal: true }]);
  const puts = calls.filter((call) => call.method === "PUT");
  assert.equal((puts.at(-1)?.body as { name: string }).name, BREVO_KEY_SECRET_NAME);
  assert.ok(calls.every((call) => call.authorization === `Bearer ${TOKEN}`), "the Cloudflare token goes to Cloudflare only");
  assert.ok(calls.every((call) => !JSON.stringify(call.body ?? "").includes("owner@example.invalid")), "Brevo's answer is not forwarded");
});

/** One Brevo answer that is not a «yes»: the refusal's code and text, nothing saved, nothing quoted (UXF-25 review: M1, L1). */
async function assertCheckRefused(answer: BrevoAnswer, message: string, code: string, label: string): Promise<SiteError> {
  const { fetch, calls } = fakeFetch(routes(), answer);
  const err = await refusal(() => saveBrevoKey(SLUG, KEY, { fetch }));
  assert.equal(err.code, code, label);
  assert.equal(err.message, message, label);
  assert.deepEqual(callList(calls), [], label);
  assert.ok(!JSON.stringify({ ...err.details, message: err.message }).includes(KEY), label);
  assert.equal(storedSiteKey(), null, label);
  return err;
}

test("UXF-25: no answer from Brevo (network error) says so, saves nothing, and never quotes the key", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const err = await assertCheckRefused("network", BREVO_KEY_UNREACHABLE, "provider_error", "network");
  assert.equal(err.details.field, undefined, "not the key box");
  assert.ok(!existsSync(workspace.audit), "nothing was done, so nothing is audited");
});

test("UXF-25 review (M1): an error answer from Brevo (500, 503, 429) is told apart from no connection, saves nothing, quotes no key", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  assert.notEqual(BREVO_KEY_PROVIDER_ERROR, BREVO_KEY_UNREACHABLE);
  assert.doesNotMatch(BREVO_KEY_PROVIDER_ERROR, /διαδίκτυο|σύνδεση/, "Brevo did answer: the connection is not the problem");
  for (const status of [500, 503, 429]) {
    const err = await assertCheckRefused(status, BREVO_KEY_PROVIDER_ERROR, "provider_error", String(status));
    assert.equal(err.details.status, status);
    assert.equal(err.details.field, undefined, "not the key box");
  }
  assert.ok(!existsSync(workspace.audit), "nothing was done, so nothing is audited");
});

test("UXF-25 review (L1): a 401 that says the IP address is blocked is not called a wrong key; any other 401 is", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const blocked = { status: 401, json: { code: "unauthorized", message: "We have detected you are using an unrecognised IP address 203.0.113.9" } };
  const ipErr = await assertCheckRefused(blocked, BREVO_KEY_IP_BLOCKED, "provider_error", "ip");
  assert.equal(ipErr.details.field, undefined, "the key may be right: not the key box");
  assert.ok(!JSON.stringify(ipErr.details).includes("203.0.113.9"), "Brevo's words and the address are not forwarded");
  const wrongKey = { status: 401, json: { code: "unauthorized", message: "Key not found" } };
  assert.equal((await assertCheckRefused(wrongKey, BREVO_KEY_REJECTED, "invalid_request", "key")).details.field, "key");
  assert.equal((await assertCheckRefused(401, BREVO_KEY_REJECTED, "invalid_request", "401 account body")).details.field, "key");
  const notAnObject = { status: 401, json: "plain text, not an object" };
  assert.equal((await assertCheckRefused(notAnObject, BREVO_KEY_REJECTED, "invalid_request", "401 string body")).details.field, "key");
});

test("UXF-25 review (L2): the answer body is read or cancelled, never left open", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  for (const answer of [200, 401, 500] as const) {
    const fake = fakeFetch(routes(), answer);
    await saveBrevoKey(SLUG, KEY, { fetch: fake.fetch }).catch(() => undefined);
    assert.equal(fake.brevoResponses.length, 1, String(answer));
    assert.ok(fake.brevoResponses[0].bodyUsed, `the ${answer} answer's body was closed`);
  }
});

test("UXF-25 review (L3): the check refuses redirects and has a timeout, so the key stays on Brevo's host and the call ends", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const fake = fakeFetch(routes(), 401);
  await refusal(() => saveBrevoKey(SLUG, KEY, { fetch: fake.fetch }));
  assert.equal(fake.brevoCalls.length, 1);
  assert.equal(fake.brevoCalls[0].redirect, "error");
  assert.equal(fake.brevoCalls[0].hasTimeoutSignal, true);
});

test("UXF-25: the Brevo check comes after the local refusals: a site with no domain sends the key nowhere", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const noDomain = fakeFetch(routes());
  await refusal(() => saveBrevoKey(SLUG, KEY, { fetch: noDomain.fetch }));
  assert.deepEqual(noDomain.brevoCalls, []);
  assert.deepEqual(noDomain.calls, [], "and no Cloudflare write");
});

test("UXF-25: the no-domain refusal sends the Owner to «Σύνδεση τομέα…» and names the domain field", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const { fetch } = fakeFetch(routes());
  const err = await refusal(() => saveBrevoKey(SLUG, KEY, { fetch }));
  assert.equal(err.details.field, "domain");
  assert.match(BREVO_KEY_NO_DOMAIN, /^Πρώτα συνδέστε έναν τομέα: «Σύνδεση τομέα…»/);
  assert.match(TURNSTILE_ONLY_NO_DOMAIN, /^Πρώτα συνδέστε έναν τομέα: «Σύνδεση τομέα…»/);
});

test("UXF-25: brevo-key route: a 401 from Brevo answers 400 with the text and the key field, and the Worker gets no secret", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  setDomain(DOMAIN);
  const fake = fakeFetch(routes(), 401);
  const response = await postRoute(t, { key: KEY }, fake);
  assert.equal(response.status, 400);
  const body = (await response.json()) as { error: string; message: string; field?: string };
  assert.equal(body.message, BREVO_KEY_REJECTED);
  assert.equal(body.field, "key");
  assert.ok(!JSON.stringify(body).includes(KEY));
  assert.ok(!fake.calls.some((call) => call.method === "PUT"));
});

test("UXF2-B8-C B8-18: Cloudflare is neuter in the spam-check text, like in every other text", () => {
  assert.match(SPAM_CHECK_DESCRIPTION, /Turnstile του Cloudflare/);
  assert.doesNotMatch(SPAM_CHECK_DESCRIPTION, /της Cloudflare/);
});
