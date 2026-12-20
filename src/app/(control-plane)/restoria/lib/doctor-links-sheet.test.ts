import assert from "node:assert/strict";
import { test } from "node:test";
import { doctorLinks, doctorLinksSheetHtml } from "./doctor-links-sheet";

const SITE = { displayName: "Ιατρείο Δοκιμή", address: "https://iatreio-dokimi.gr/" };

test("the Doctor's sheet: his site, its admin page, Cloudflare, its key page and Brevo, each with what it is for (RS-AUTO-05-e)", () => {
  assert.deepEqual(
    doctorLinks(SITE).map((link) => link.url),
    ["https://iatreio-dokimi.gr", "https://iatreio-dokimi.gr/admin", "https://dash.cloudflare.com", "https://dash.cloudflare.com/profile/api-tokens", "https://app.brevo.com"],
  );
  for (const link of doctorLinks(SITE)) assert.ok(link.purpose.length > 20, link.title);
});

test("before the first publish the site's own two links are left out", () => {
  assert.deepEqual(
    doctorLinks({ ...SITE, address: null }).map((link) => link.title),
    ["Ο λογαριασμός σας στο Cloudflare", "Κλειδιά API του Cloudflare", "Ο λογαριασμός σας στο Brevo"],
  );
});

test("the printed page holds links only: no password, code or key line, and the name is escaped", () => {
  const html = doctorLinksSheetHtml({ ...SITE, displayName: "Δρ. <Α&Β>" });
  assert.match(html, /<h1>Οι σύνδεσμοί σας: Δρ\. &lt;Α&amp;Β&gt;<\/h1>/);
  assert.doesNotMatch(html, /κωδικ|password|2FA|<script|<input/i);
  assert.equal(html.match(/<dt>/g)?.length, 5);
});
