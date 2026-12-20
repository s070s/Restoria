import assert from "node:assert/strict";
import { test } from "node:test";
import { hostUrls } from "@/app/admin/host";
import { localHost } from "./local-host";
import { SiteError } from "./site-error";

/** A local site's editor host points every URL at that site's own routes (plan 34, DESIGN §3.1/§3.3). */

test("a local host derives every URL from /restoria/sites/<slug>", () => {
  const host = localHost("dr-a", { displayName: "Δρ. Α", readOnly: false });
  assert.deepEqual(host, { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: "Δρ. Α" });
  assert.deepEqual(hostUrls(host), {
    draft: "/restoria/sites/dr-a/api/draft",
    history: "/restoria/sites/dr-a/api/history",
    mediaUpload: "/restoria/sites/dr-a/api/media",
    mediaBase: "/restoria/sites/dr-a/media/",
    publicBase: "/restoria/sites/dr-a/public/",
    ratingScan: "/restoria/sites/dr-a/api/rating-scan",
    translate: "/restoria/sites/dr-a/api/translate",
  });
  assert.equal(localHost("linked", { displayName: "L", readOnly: true }).readOnly, true);
});

test("a local host is never built from an invalid folder name", () => {
  for (const slug of ["../x", "a/b", "", "Con"]) {
    assert.throws(() => localHost(slug, { displayName: "x", readOnly: false }), SiteError, slug);
  }
});
