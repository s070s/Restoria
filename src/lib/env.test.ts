import assert from "node:assert/strict";
import { test } from "node:test";
import { pickServerUrl } from "./build-variables";

/**
 * The canonical URL's sources (plan 20, plan 35): `NEXT_PUBLIC_SERVER_URL`, then the editor's
 * `RESTORIA_PUBLIC_ORIGIN`, then `identity.domain`, then the workers.dev address a published site's build gets as
 * `RESTORIA_FALLBACK_SERVER_URL`.
 */

const FALLBACK = "https://dr-dokimi.dr-dokimi.workers.dev";

test("a site without a domain builds for the fallback address its build trigger gives", () => {
  assert.equal(pickServerUrl({ explicit: undefined, domain: null, fallback: FALLBACK }), FALLBACK);
});

test("a domain wins over the fallback, and an explicit override wins over both", () => {
  assert.equal(pickServerUrl({ explicit: undefined, domain: "dr-dokimi.gr", fallback: FALLBACK }), "https://dr-dokimi.gr");
  assert.equal(pickServerUrl({ explicit: "https://preview.example.org", domain: "dr-dokimi.gr", fallback: FALLBACK }), "https://preview.example.org");
});

test("the editor's public origin wins over a planned domain; only an explicit override wins over it", () => {
  // Test handover finding 18: a planned domain is not an address until it is connected.
  const sources = { explicit: undefined, publicOrigin: FALLBACK, domain: "dr-dokimi.gr", fallback: FALLBACK };
  assert.equal(pickServerUrl(sources), FALLBACK);
  assert.equal(pickServerUrl({ ...sources, publicOrigin: "https://dr-dokimi.gr" }), "https://dr-dokimi.gr");
  assert.equal(pickServerUrl({ ...sources, explicit: "https://preview.example.org" }), "https://preview.example.org");
});

test("without the public origin (a site built outside the editor) the rule is exactly as before", () => {
  assert.equal(pickServerUrl({ explicit: undefined, publicOrigin: undefined, domain: "dr-dokimi.gr", fallback: FALLBACK }), "https://dr-dokimi.gr");
  assert.equal(pickServerUrl({ explicit: undefined, publicOrigin: "", domain: null, fallback: FALLBACK }), FALLBACK);
});

test("no source at all gives none (a production build then refuses)", () => {
  assert.equal(pickServerUrl({ explicit: undefined, domain: null, fallback: undefined }), null);
});
