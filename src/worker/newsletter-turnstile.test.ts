import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { NewsletterFormFields, type NewsletterFormProps } from "@/components/shared/newsletter-form-fields";
import { handleNewsletterSignup, newsletterStatus, type NewsletterSettings } from "./newsletter";
import en from "../messages/en.json";

/** Turnstile on the newsletter signup (plan 39 S6): like `/api/forms/*`, but only for a site that has one set up. */

const KEY = "xkeysib-test-0123456789abcdef";
const SECRET = "turnstile-secret-test";
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const BREVO = "https://api.brevo.com/v3/contacts/doubleOptinConfirmation";

const CONFIGURED: NewsletterSettings = {
  brevo: { listId: 12, doiTemplateId: 3, returnPage: null },
  domain: "iatreio.example",
  pages: [{ slug: "home", enabled: true }],
};
const WITH_TURNSTILE: NewsletterSettings = { ...CONFIGURED, turnstileSiteKey: "0x4AAAAAAAtest" };

function signup(body: object): Request {
  return new Request("https://example.test/api/newsletter", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** `fetch` replaced: Turnstile's siteverify answers `verified`, Brevo accepts; every call is recorded. */
function mockFetch(verified: boolean) {
  const calls: { url: string; body: string }[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), body: String(init?.body ?? "") });
    if (String(url) === SITEVERIFY) return Response.json({ success: verified });
    return new Response(null, { status: 201 });
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

test("a site with Turnstile: a good token is verified first, then Brevo is called", async () => {
  const { calls, restore } = mockFetch(true);
  try {
    const request = signup({ email: "visitor@example.com", locale: "el", turnstileToken: "token-1" });
    const result = await handleNewsletterSignup(request, KEY, WITH_TURNSTILE, { secret: SECRET, remoteIp: "203.0.113.9" });
    assert.deepEqual(result, { ok: true });
    assert.deepEqual(calls.map((call) => call.url), [SITEVERIFY, BREVO]);
    const asked = new URLSearchParams(calls[0].body);
    assert.equal(asked.get("secret"), SECRET);
    assert.equal(asked.get("response"), "token-1");
    assert.equal(asked.get("remoteip"), "203.0.113.9");
  } finally {
    restore();
  }
});

test("a site with Turnstile: no token, an empty token or a refused token is turnstile_failed (403) and Brevo is never called", async () => {
  for (const [verified, extra] of [
    [true, {}],
    [true, { turnstileToken: "" }],
    [true, { turnstileToken: 42 }],
    [false, { turnstileToken: "forged" }],
  ] as const) {
    const { calls, restore } = mockFetch(verified);
    try {
      const request = signup({ email: "visitor@example.com", ...extra });
      const result = await handleNewsletterSignup(request, KEY, WITH_TURNSTILE, { secret: SECRET });
      assert.deepEqual(result, { ok: false, error: "turnstile_failed" }, JSON.stringify(extra));
      assert.equal(newsletterStatus(result), 403);
      assert.ok(calls.every((call) => call.url !== BREVO), "Brevo is not called");
    } finally {
      restore();
    }
  }
});

test("Turnstile is checked before the address: a bot with a bad token learns nothing from a validation error", async () => {
  const { restore } = mockFetch(false);
  try {
    const request = signup({ email: "not-an-email", turnstileToken: "forged" });
    assert.deepEqual(await handleNewsletterSignup(request, KEY, WITH_TURNSTILE, { secret: SECRET }), { ok: false, error: "turnstile_failed" });
  } finally {
    restore();
  }
});

test("a Turnstile answer that cannot be had (network down) is a failed check, not a signup", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("offline");
  }) as typeof fetch;
  try {
    const request = signup({ email: "visitor@example.com", turnstileToken: "token-1" });
    assert.deepEqual(await handleNewsletterSignup(request, KEY, WITH_TURNSTILE, { secret: SECRET }), { ok: false, error: "turnstile_failed" });
  } finally {
    globalThis.fetch = original;
  }
});

test("a site with no Turnstile keeps working with no token: no siteverify call, the rate limit is the protection", async () => {
  const { calls, restore } = mockFetch(false);
  try {
    // no site key in the document, with or without the Worker's secret
    for (const turnstile of [{}, { secret: SECRET }]) {
      const result = await handleNewsletterSignup(signup({ email: "visitor@example.com" }), KEY, CONFIGURED, turnstile);
      assert.deepEqual(result, { ok: true });
    }
    assert.ok(calls.every((call) => call.url === BREVO), "Turnstile's siteverify is never called");
  } finally {
    restore();
  }
});

test("a site key but no secret on the Worker fails closed: 503 newsletter_unavailable, no siteverify, no Brevo call (AUD-15-d-001)", async () => {
  const { calls, restore } = mockFetch(true);
  const originalError = console.error;
  console.error = () => {};
  try {
    for (const turnstile of [{}, { secret: "" }]) {
      const request = signup({ email: "visitor@example.com", turnstileToken: "token-1" });
      const result = await handleNewsletterSignup(request, KEY, WITH_TURNSTILE, turnstile);
      assert.deepEqual(result, { ok: false, error: "newsletter_unavailable" });
      assert.equal(newsletterStatus(result), 503);
    }
    assert.deepEqual(calls, [], "no outbound call at all");
  } finally {
    console.error = originalError;
    restore();
  }
});

// --- the form ----------------------------------------------------------------------------------------------------

const form = (turnstileSiteKey?: string | null) =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: "en", messages: en, timeZone: "Europe/Athens", onError() {} } as never,
      createElement<NewsletterFormProps>(NewsletterFormFields, { turnstileSiteKey }),
    ),
  );

test("the form draws the Turnstile check only for a site that has a site key; without one it is exactly as before", () => {
  const plain = form();
  assert.equal(form(null), plain);
  const checked = form("0x4AAAAAAAtest");
  assert.match(checked, /<div id="[^"]+"><\/div>/, "the widget's container");
  assert.doesNotMatch(plain, /<div id="[^"]+"><\/div>/);
});

test("the form answers under itself, not in a toast, and never disables the focused button", () => {
  const markup = form();
  assert.match(markup, /<p role="status" class="sr-only"><\/p>/, "an empty status line is waiting under the form");
  const button = /<button[^>]*type="submit"[^>]*>/.exec(markup)?.[0] ?? "";
  assert.ok(button !== "", "the submit button");
  // The server HTML has it disabled until the scripts start (UXF-09 re-review R2); once running it is only aria-disabled, which keeps the focus.
  assert.match(button, /\sdisabled=""/, "no scripts, no send");
  assert.match(readFileSync("src/components/shared/newsletter-form-fields.tsx", "utf8"), /disabled=\{!hydrated\}/, "enabled as soon as the scripts have started");
  assert.match(button, /aria-disabled="false"/);
  const source = readFileSync("src/components/shared/newsletter-form-fields.tsx", "utf8");
  assert.doesNotMatch(source, /from "sonner"/, "no toast: on a phone it covered the field and the button");
  assert.match(source, /if \(pending\) return;/, "extra clicks while a signup is on its way send nothing");
});

test("the email field names its purpose, and a failed try is tied to it (SITE-004)", () => {
  const input = /<input[^>]*type="email"[^>]*>/.exec(form())?.[0] ?? "";
  assert.match(input, /name="email"/);
  assert.match(input, /autoComplete="email"/, "WCAG 1.3.5: browsers can offer the visitor's address");
  assert.doesNotMatch(input, /\s(aria-invalid|aria-describedby)=/,"nothing is marked while there is no error");
  const source = readFileSync("src/components/shared/newsletter-form-fields.tsx", "utf8");
  assert.match(source, /aria-describedby=\{hasError \? errorId : undefined\}/);
  assert.match(source, /<p id=\{errorId\} role="alert"/);
});
