import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  findExistingTurnstileWidget,
  parseTurnstileWidgetCreateResponse,
  parseTurnstileWidgets,
  planTurnstileWidgetCreate,
  planTurnstileWidgetList,
} from "./forms-turnstile";

const ACCOUNT_ID = "acct-123";
// Obviously fake, never a real key — the tests below prove none of it survives parsing.
const FAKE_TURNSTILE_SECRET = "0xFAKE-TURNSTILE-SECRET-not-a-real-key";
const SITE_KEY = "0x4AAAAAAA-FAKE-SITEKEY";

// Realistic Cloudflare Turnstile API fixtures — the standard
// {success, errors, messages, result} v4 envelope, `sitekey` lowercase as
// Cloudflare's reference spells it. The create response carries the secret.
const WIDGET_CREATE_SUCCESS = {
  success: true,
  errors: [],
  messages: [],
  result: {
    sitekey: SITE_KEY,
    secret: FAKE_TURNSTILE_SECRET,
    name: "dr-example.gr forms",
    domains: ["dr-example.gr"],
    mode: "managed",
    created_on: "2026-09-24T10:00:00.000Z",
    modified_on: "2026-09-24T10:00:00.000Z",
    region: "world",
    bot_fight_mode: false,
    offlabel: false,
    clearance_level: "no_clearance",
  },
};

const WIDGET_CREATE_FAILURE = {
  success: false,
  errors: [{ code: 10000, message: "Authentication error" }],
  messages: [],
  result: null,
};

// Deliberately malformed (a real response always has `sitekey`), so cast past the type that says so.
const WIDGET_CREATE_NO_SITEKEY = {
  success: true,
  errors: [],
  messages: [],
  result: { name: "dr-example.gr forms", domains: ["dr-example.gr"], mode: "managed" },
} as unknown as Parameters<typeof parseTurnstileWidgetCreateResponse>[0];

const WIDGETS_LIST = {
  success: true,
  errors: [],
  messages: [],
  result: [
    { sitekey: "0x4AAAAAAA-FAKE-OTHER", name: "another-site.gr forms", domains: ["another-site.gr"], mode: "managed", created_on: "2026-09-01T09:00:00.000Z" },
    { sitekey: SITE_KEY, name: "dr-example.gr forms", domains: ["Dr-Example.gr", "www.dr-example.gr"], mode: "managed", created_on: "2026-09-24T10:00:00.000Z" },
  ],
  result_info: { page: 1, per_page: 1000, count: 2, total_count: 2 },
};

const WIDGETS_LIST_EMPTY = { success: true, errors: [], messages: [], result: [], result_info: { page: 1, per_page: 1000, count: 0, total_count: 0 } };

const WIDGETS_LIST_PARTIAL = {
  success: true,
  errors: [],
  messages: [],
  result: [{ sitekey: "0x4AAAAAAA-FAKE-OTHER", name: "another-site.gr forms", domains: ["another-site.gr"], mode: "managed" }],
  result_info: { page: 1, per_page: 5, count: 1, total_count: 7 },
};

const WIDGETS_LIST_FAILURE = {
  success: false,
  errors: [{ code: 9109, message: "Invalid access token" }],
  messages: [],
  result: null,
};

/** Keys a `CloudflareApiCall` may carry — no credential or header field. */
const CLOUDFLARE_CALL_KEYS = ["method", "path", "body", "purpose", "idempotency"];

test("planTurnstileWidgetCreate: managed-mode widget for exactly the one domain, and it says plainly that POST is not idempotent", () => {
  const call = planTurnstileWidgetCreate({ domain: "dr-example.gr", widgetName: "dr-example.gr forms", cloudflareAccountId: ACCOUNT_ID });
  assert.deepEqual(call.body, { name: "dr-example.gr forms", domains: ["dr-example.gr"], mode: "managed" });
  assert.match(call.idempotency, /not idempotent/i);
  assert.match(call.idempotency, /planTurnstileWidgetList/);
});

test("planTurnstileWidgetList: read-only GET with no body, at the documented maximum page size", () => {
  const call = planTurnstileWidgetList(ACCOUNT_ID);
  assert.equal(call.method, "GET");
  assert.equal(call.body, undefined);
  assert.match(call.path, /per_page=1000$/);
  assert.match(call.idempotency, /read-only/i);
});

test("every planned call carries only the CloudflareApiCall fields — no credential, no header, no token anywhere", () => {
  const calls = [
    planTurnstileWidgetList(ACCOUNT_ID),
    planTurnstileWidgetCreate({ domain: "dr-example.gr", widgetName: "dr-example.gr forms", cloudflareAccountId: ACCOUNT_ID }),
  ];
  for (const call of calls) {
    for (const key of Object.keys(call)) assert.ok(CLOUDFLARE_CALL_KEYS.includes(key), `unexpected field ${key}`);
    assert.equal(call.path.startsWith("/"), true, "a path, never a full URL");
  }
});

test("parseTurnstileWidgetCreateResponse: returns ONLY the site key — the response's secret is never returned", () => {
  const result = parseTurnstileWidgetCreateResponse(WIDGET_CREATE_SUCCESS);
  assert.deepEqual(result, { siteKey: SITE_KEY });
  assert.equal(JSON.stringify(result).includes(FAKE_TURNSTILE_SECRET), false);
  assert.equal("secret" in result, false);
});

test("parseTurnstileWidgetCreateResponse: a failure envelope throws with the real error code and message — and never echoes a secret", () => {
  assert.throws(() => parseTurnstileWidgetCreateResponse(WIDGET_CREATE_FAILURE), /10000.*Authentication error/);
  try {
    parseTurnstileWidgetCreateResponse(WIDGET_CREATE_FAILURE);
  } catch (error) {
    assert.equal(String(error).includes(FAKE_TURNSTILE_SECRET), false);
  }
});

test("parseTurnstileWidgetCreateResponse: a success response with no sitekey throws rather than returning an empty key", () => {
  assert.throws(() => parseTurnstileWidgetCreateResponse(WIDGET_CREATE_NO_SITEKEY), /no `sitekey`/);
});

test("parseTurnstileWidgets: reduces the list to public metadata, field by field", () => {
  assert.deepEqual(parseTurnstileWidgets(WIDGETS_LIST), [
    { siteKey: "0x4AAAAAAA-FAKE-OTHER", name: "another-site.gr forms", domains: ["another-site.gr"], mode: "managed", createdOn: "2026-09-01T09:00:00.000Z" },
    { siteKey: SITE_KEY, name: "dr-example.gr forms", domains: ["Dr-Example.gr", "www.dr-example.gr"], mode: "managed", createdOn: "2026-09-24T10:00:00.000Z" },
  ]);
});

test("parseTurnstileWidgets: a secret that ever appeared on a list item is not copied into the summaries", () => {
  const leaky = {
    ...WIDGETS_LIST,
    result: WIDGETS_LIST.result.map((w) => ({ ...w, secret: FAKE_TURNSTILE_SECRET })),
  };
  assert.equal(JSON.stringify(parseTurnstileWidgets(leaky)).includes(FAKE_TURNSTILE_SECRET), false);
});

test("parseTurnstileWidgets: an empty list parses to an empty array, not an error", () => {
  assert.deepEqual(parseTurnstileWidgets(WIDGETS_LIST_EMPTY), []);
});

test("parseTurnstileWidgets: a partial page throws — deciding a widget is absent from it could create a duplicate", () => {
  assert.throws(() => parseTurnstileWidgets(WIDGETS_LIST_PARTIAL), /reports 7 entries but this response carries only 1/);
});

test("parseTurnstileWidgets: a failure envelope throws with the real error code and message", () => {
  assert.throws(() => parseTurnstileWidgets(WIDGETS_LIST_FAILURE), /9109.*Invalid access token/);
});

test("findExistingTurnstileWidget: matches on the domain case-insensitively, among unrelated widgets — names are not unique so are never matched", () => {
  const widgets = parseTurnstileWidgets(WIDGETS_LIST);
  assert.equal(findExistingTurnstileWidget(widgets, "dr-example.gr")?.siteKey, SITE_KEY);
  assert.equal(findExistingTurnstileWidget(widgets, "DR-EXAMPLE.GR")?.siteKey, SITE_KEY);
  // A widget named after the domain but not covering it is not a match.
  const renamed = [{ ...widgets[0], name: "dr-example.gr forms" }];
  assert.equal(findExistingTurnstileWidget(renamed, "dr-example.gr"), undefined);
});

test("findExistingTurnstileWidget: undefined when nothing covers the domain yet — the signal to actually send planTurnstileWidgetCreate", () => {
  assert.equal(findExistingTurnstileWidget(parseTurnstileWidgets(WIDGETS_LIST_EMPTY), "dr-example.gr"), undefined);
  assert.equal(findExistingTurnstileWidget(parseTurnstileWidgets(WIDGETS_LIST), "unrelated.gr"), undefined);
});

test("findExistingTurnstileWidget: with several candidates the oldest wins, whatever order Cloudflare listed them in", () => {
  const base = { name: "n", domains: ["dr-example.gr"], mode: "managed" };
  const newer = { ...base, siteKey: "0x-newer", createdOn: "2026-09-24T10:00:00.000Z" };
  const older = { ...base, siteKey: "0x-older", createdOn: "2026-09-01T10:00:00.000Z" };
  assert.equal(findExistingTurnstileWidget([newer, older], "dr-example.gr")?.siteKey, "0x-older");
  assert.equal(findExistingTurnstileWidget([older, newer], "dr-example.gr")?.siteKey, "0x-older");
});

test("the 10 MB upload cap is the Worker's own code constant — this module provisions no per-site knob for it", () => {
  const workerSource = readFileSync(resolve(process.cwd(), "src/worker/forms.ts"), "utf8");
  assert.match(workerSource, /const UPLOAD_CAP_BYTES = 10 \* 1024 \* 1024;/, "the constant the module docblock documents moved or changed — update it");
  const serialized = JSON.stringify([
    planTurnstileWidgetList(ACCOUNT_ID),
    planTurnstileWidgetCreate({ domain: "dr-example.gr", widgetName: "dr-example.gr forms", cloudflareAccountId: ACCOUNT_ID }),
  ]);
  assert.doesNotMatch(serialized, /upload|UPLOAD_CAP|10 MB/i, "nothing in the plan configures an upload cap");
});
