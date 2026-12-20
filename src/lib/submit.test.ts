import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { FORM_ERROR_TEXT_KEYS, formErrorMessageKey, isFormErrorTextKey, submitNewsletter } from "./submit";
import el from "../messages/el.json";
import en from "../messages/en.json";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** The Worker answers `body` with `status`; a `null` body is a non-JSON answer. */
function answer(status: number, body: unknown) {
  globalThis.fetch = (async () =>
    new Response(body === null ? "not json" : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })) as typeof fetch;
}

test("formErrorMessageKey names what to change for a refused file, field, human check and the rate limit, with a sentence in both languages (ENGINE-04)", () => {
  assert.equal(formErrorMessageKey("unsupported_file"), "unsupportedFile");
  assert.equal(formErrorMessageKey("turnstile_failed"), "turnstileFailed");
  assert.equal(formErrorMessageKey("rate_limited"), "rateLimited");
  assert.equal(formErrorMessageKey("validation_failed"), "validationFailed");
  assert.equal(formErrorMessageKey("upload_too_large"), "uploadTooLarge");
  assert.equal(formErrorMessageKey("delivery_disabled"), "deliveryDisabled");
  for (const general of ["send_failed", "parse_failed", "form_not_found", "undeclared_file", undefined] as const) {
    assert.equal(formErrorMessageKey(general), "error", String(general));
  }
  // The four refusal texts are `formErrors` messages (translated by the server parent), the rest `forms` messages.
  for (const key of FORM_ERROR_TEXT_KEYS) {
    assert.ok(el.formErrors[key].trim() !== "", `el formErrors.${key}`);
    assert.ok(en.formErrors[key].trim() !== "", `en formErrors.${key}`);
    assert.ok(isFormErrorTextKey(key), key);
  }
  for (const key of ["uploadTooLarge", "deliveryDisabled", "error"] as const) {
    assert.ok(el.forms[key].trim() !== "", `el forms.${key}`);
    assert.ok(en.forms[key].trim() !== "", `en forms.${key}`);
    assert.ok(!isFormErrorTextKey(key), key);
  }
});

test("submitNewsletter: a 200 {ok:true} is a signup", async () => {
  answer(200, { ok: true });
  assert.deepEqual(await submitNewsletter({ email: "a@example.com" }), { ok: true });
});

test("submitNewsletter keeps the route's newsletter_unavailable (503) and newsletter_failed (502)", async () => {
  answer(503, { ok: false, error: "newsletter_unavailable" });
  assert.deepEqual(await submitNewsletter({ email: "a@example.com" }), { ok: false, error: "newsletter_unavailable" });
  answer(502, { ok: false, error: "newsletter_failed" });
  assert.deepEqual(await submitNewsletter({ email: "a@example.com" }), { ok: false, error: "newsletter_failed" });
});

test("submitNewsletter keeps rate_limited (429) and turnstile_failed (403), which have their own sentences", async () => {
  answer(429, { ok: false, error: "rate_limited" });
  assert.deepEqual(await submitNewsletter({ email: "a@example.com" }), { ok: false, error: "rate_limited" });
  answer(403, { ok: false, error: "turnstile_failed" });
  assert.deepEqual(await submitNewsletter({ email: "a@example.com" }), { ok: false, error: "turnstile_failed" });
});

test("submitNewsletter: any other answer, an unknown error or no answer at all is a plain {ok:false}", async () => {
  answer(400, { ok: false });
  assert.deepEqual(await submitNewsletter({ email: "a@example.com" }), { ok: false });
  answer(400, { ok: false, error: "something_new" });
  assert.deepEqual(await submitNewsletter({ email: "a@example.com" }), { ok: false });
  answer(500, null);
  assert.deepEqual(await submitNewsletter({ email: "a@example.com" }), { ok: false });
  globalThis.fetch = (async () => {
    throw new TypeError("offline");
  }) as typeof fetch;
  assert.deepEqual(await submitNewsletter({ email: "a@example.com" }), { ok: false });
});
