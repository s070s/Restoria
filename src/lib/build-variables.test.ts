import assert from "node:assert/strict";
import { test } from "node:test";
import { pickServerUrl, productionServerUrlRefusal } from "./build-variables";

/** The words that say where the refused URL came from. */
const FROM_ENV_VARIABLE = /It comes from the NEXT_PUBLIC_SERVER_URL environment variable/;
const FROM_IDENTITY_DOMAIN = /It comes from identity\.domain in content\.json/;

/** What `env.ts` asks: the URL the sources give, then the production checks of it. */
function refusalFor(sources: { explicit?: string; domain?: string }): string | null {
  const resolved = pickServerUrl({ explicit: sources.explicit, domain: sources.domain, fallback: undefined });
  return productionServerUrlRefusal(resolved, Boolean(sources.explicit));
}

test("no URL at all: the production build is refused with the sentence that names the three places", () => {
  const refusal = productionServerUrlRefusal(null, false);
  assert.match(refusal ?? "", /^No NEXT_PUBLIC_SERVER_URL env var, no identity\.domain set in content\.json and no RESTORIA_FALLBACK_SERVER_URL\. /);
  assert.match(refusal ?? "", /Refusing to boot a production build with a silently-degraded localhost URL\.$/);
});

test("a loopback host from NEXT_PUBLIC_SERVER_URL is refused with the variable's sentence", () => {
  for (const explicit of ["http://localhost:3000", "https://127.0.0.1", "https://[::1]", "https://office.local"]) {
    const refusal = refusalFor({ explicit });
    assert.ok(refusal?.startsWith(`Refusing to build for production with the canonical URL "${explicit}". `), explicit);
    assert.match(refusal ?? "", FROM_ENV_VARIABLE, explicit);
  }
});

test("a loopback host from identity.domain is refused with the domain's sentence", () => {
  const domains = { "localhost:3000": "https://localhost:3000", "127.0.0.1": "https://127.0.0.1", "[::1]": "https://[::1]", "office.local": "https://office.local" };
  for (const [domain, resolved] of Object.entries(domains)) {
    const refusal = refusalFor({ domain });
    assert.ok(refusal?.startsWith(`Refusing to build for production with the canonical URL "${resolved}". `), domain);
    assert.match(refusal ?? "", FROM_IDENTITY_DOMAIN, domain);
  }
});

test("a URL that is not https is refused, with the sentence of the source it came from", () => {
  const fromVariable = productionServerUrlRefusal("http://dr-dokimi.gr", true);
  assert.ok(fromVariable?.startsWith('Refusing to build for production with the canonical URL "http://dr-dokimi.gr". '));
  assert.match(fromVariable ?? "", FROM_ENV_VARIABLE);
  // `identity.domain` always becomes https, so a plain-http URL can only reach the check by being the resolved one.
  const fromDomain = productionServerUrlRefusal("http://dr-dokimi.gr", false);
  assert.match(fromDomain ?? "", FROM_IDENTITY_DOMAIN);
});

test("a real https host passes from either source", () => {
  assert.equal(refusalFor({ explicit: "https://dr-dokimi.gr" }), null);
  assert.equal(refusalFor({ domain: "dr-dokimi.gr" }), null);
});

test("pickServerUrl takes the explicit URL, then the editor's origin, then identity.domain, then the fallback", () => {
  const all = { explicit: "https://a.example", publicOrigin: "https://b.example", domain: "c.example", fallback: "https://d.example" };
  assert.equal(pickServerUrl(all), "https://a.example");
  assert.equal(pickServerUrl({ ...all, explicit: undefined }), "https://b.example");
  assert.equal(pickServerUrl({ ...all, explicit: undefined, publicOrigin: undefined }), "https://c.example");
  assert.equal(pickServerUrl({ ...all, explicit: undefined, publicOrigin: undefined, domain: null }), "https://d.example");
  assert.equal(pickServerUrl({ explicit: undefined, domain: null, fallback: undefined }), null);
});
