import assert from "node:assert/strict";
import { test } from "node:test";
import { ALLOWED_DIFFERENCES, SIGNATURE_SCRIPT, sitemapPaths, viewDifference, type PageSignature } from "./page-signature";

/** The data of one page view in an upgrade's compare: no browser here, the script is only parsed. */

const PAGE: PageSignature = {
  title: "Ιατρείο",
  lines: ["Καλώς ήρθατε", "Τελευταία ενημέρωση: Νοεμβρίου 2026", "© 2026 Ιατρείο"],
  elements: ['p|Καλώς ήρθατε|{"color":"rgb(0, 0, 0)"}|x0 y0 w390', 'p|Τελευταία ενημέρωση: Νοεμβρίου 2026|{"color":"rgb(0, 0, 0)"}|x0 y40 w390'],
  height: 900,
};

function replaced(page: PageSignature, from: string, to: string): PageSignature {
  return { ...page, lines: page.lines.map((line) => line.replace(from, to)), elements: page.elements.map((line) => line.replace(from, to)) };
}

test("equal views answer null", () => {
  assert.equal(viewDifference(PAGE, { ...PAGE, lines: [...PAGE.lines] }), null);
});

test("the footer's month alone, or the © year alone, is not a difference and is named", () => {
  assert.deepEqual(viewDifference(PAGE, replaced(PAGE, "Νοεμβρίου 2026", "Δεκεμβρίου 2026")), { differs: false, allowed: ["footer-updated"], lines: [] });
  assert.deepEqual(viewDifference(PAGE, replaced(PAGE, "© 2026", "© 2027")), { differs: false, allowed: ["copyright-year"], lines: [] });
});

test("anything else differs, named by its first lines and the height", () => {
  const after = { ...replaced(PAGE, "Καλώς ήρθατε", "Καλημέρα"), height: 960 };
  const difference = viewDifference(PAGE, replaced(after, "© 2026", "© 2027"));
  assert.equal(difference?.differs, true);
  assert.deepEqual(difference?.allowed, ["copyright-year"]);
  assert.ok(difference?.lines.includes("- Καλώς ήρθατε"));
  assert.ok(difference?.lines.includes("+ Καλημέρα"));
  assert.equal(difference?.lines.at(-1), "height 900 -> 960");
});

test("at most 20 differing lines, the height among them", () => {
  const many = (word: string) => Array.from({ length: 40 }, (_, index) => `${word} ${index}`);
  const difference = viewDifference({ ...PAGE, lines: many("πριν") }, { ...PAGE, lines: many("μετά"), height: 1000 });
  assert.equal(difference?.lines.length, 20);
  assert.equal(difference?.lines.at(-1), "height 900 -> 1000");
});

test("the allowed differences are a short list with Greek labels", () => {
  assert.deepEqual(ALLOWED_DIFFERENCES.map((rule) => rule.id), ["footer-updated", "copyright-year"]);
});

test("the sitemap's paths: once each, in order, without an ending slash", () => {
  const xml = "<urlset><url><loc>https://x.dev/el</loc></url><url><loc> https://x.dev/en/about/ </loc></url><url><loc>https://x.dev/el/</loc></url><url><loc>https://x.dev/</loc></url></urlset>";
  assert.deepEqual(sitemapPaths(xml), ["/el", "/en/about", "/"]);
  assert.deepEqual(sitemapPaths("<urlset></urlset>"), []);
});

test("the signature script parses and only reads", () => {
  assert.doesNotThrow(() => new Function(`return ${SIGNATURE_SCRIPT}`));
  for (const forbidden of ["click(", "submit", "fetch(", "XMLHttpRequest", "sendBeacon", ".value ="]) {
    assert.ok(!SIGNATURE_SCRIPT.includes(forbidden), forbidden);
  }
});
