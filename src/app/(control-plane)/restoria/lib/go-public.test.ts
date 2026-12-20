import assert from "node:assert/strict";
import { test } from "node:test";
import { goPublic, GO_PUBLIC_FIX_COMMAND, searchConsoleSteps, type GoPublicFacts } from "./go-public";
import { handoverCommand, handoverSteps, type HandoverFacts } from "./handover";

/**
 * «Δημοσίευση στο Google» (RS-ONBOARD-05): the one guided step that opens a site to search engines. Each missing
 * precondition refuses with one Greek sentence and leaves the document as it was; with all met, the only change is
 * the «Εκτός μηχανών αναζήτησης» tick, and the publish itself stays the normal plan the Owner confirms.
 */

const READY: GoPublicFacts = { attachedDomain: "dr-a.gr", legalDetails: true, legalPagesMissing: [], legalPagesChecked: true };

/** A stand-in for the site's document: the engine's shape is not needed to see that nothing but one tick changes. */
function document() {
  return { identity: { noindex: true, domain: "dr-a.gr", name: { el: "Δρ. Α" } }, pages: [{ slug: "home", hidden: false }], integrations: { brevo: { listId: null } } };
}

test("with every precondition met, the plan unticks «Εκτός μηχανών αναζήτησης» and nothing else", () => {
  const before = document();
  const result = goPublic(READY, before);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.changes, [{ field: ["identity", "noindex"], to: false }]);
  assert.deepEqual(result.content, { ...document(), identity: { ...document().identity, noindex: false } });
  // The document it was given is not touched: the caller saves the new one.
  assert.deepEqual(before, document());
});

test("a site that is already open to search engines has nothing to change", () => {
  const open = { ...document(), identity: { ...document().identity, noindex: false } };
  const result = goPublic(READY, open);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.changes, []);
  assert.deepEqual(result.content, open);
});

for (const [name, facts, missing, mention] of [
  ["the domain is not connected", { ...READY, attachedDomain: null }, "domain", /τομέας/],
  ["the business details are not done", { ...READY, legalDetails: false, legalMissing: ["ΑΦΜ", "Έδρα"] }, "details", /ΑΦΜ, Έδρα/],
  ["the legal pages are not ticked", { ...READY, legalPagesChecked: false }, "legalPages", /Νομικές σελίδες/],
] as const) {
  test(`${name}: one Greek sentence names it and the noindex tick stays as it was`, () => {
    const before = document();
    const result = goPublic(facts, before);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.missing, missing);
    assert.match(result.sentence, mention);
    assert.match(result.sentence, /^[^.]*\.$/, "one sentence");
    assert.match(result.sentence, /[Α-Ωα-ω]/);
    assert.equal(result.content, before, "the same document comes back");
    assert.equal(before.identity.noindex, true);
    assert.deepEqual(before, document());
  });
}

test("a missing legal page: the sentence names the address and where to add it, and the document stays as it was", () => {
  const before = document();
  const result = goPublic({ ...READY, legalPagesMissing: ["terms", "cookies"] }, before);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.missing, "pages");
  assert.match(result.sentence, /λείπουν νομικές σελίδες \(terms, cookies\)/);
  assert.match(result.sentence, /«Σελίδες» → «Νέα σελίδα»/);
  assert.equal(result.content, before, "the same document comes back");
  assert.equal(before.identity.noindex, true);
});

test("with several preconditions missing it names the first, in the order domain, business details, legal pages missing, legal pages ticked", () => {
  const nothing: GoPublicFacts = { attachedDomain: null, legalDetails: false, legalPagesMissing: ["terms"], legalPagesChecked: false };
  const first = goPublic(nothing, document());
  assert.equal(first.ok === false && first.missing, "domain");
  const second = goPublic({ ...nothing, attachedDomain: "dr-a.gr" }, document());
  assert.equal(second.ok === false && second.missing, "details");
  const third = goPublic({ ...nothing, attachedDomain: "dr-a.gr", legalDetails: true }, document());
  assert.equal(third.ok === false && third.missing, "pages");
  const fourth = goPublic({ ...nothing, attachedDomain: "dr-a.gr", legalDetails: true, legalPagesMissing: [] }, document());
  assert.equal(fourth.ok === false && fourth.missing, "legalPages");
});

test("UXF3-M (C3-10): every missing precondition maps to the command that fixes it", () => {
  assert.deepEqual(GO_PUBLIC_FIX_COMMAND, { domain: "domain", details: "settings", pages: "none", legalPages: "clients" });
});

test("the Search Console steps carry the sitemap address ready to copy", () => {
  const { sitemapUrl, steps } = searchConsoleSteps("dr-a.gr");
  assert.equal(sitemapUrl, "https://dr-a.gr/sitemap.xml");
  assert.ok(steps.length >= 3);
  assert.ok(steps.some((step) => step.includes("https://dr-a.gr/sitemap.xml")));
  assert.ok(steps.every((step) => !/practice/i.test(step)));
});

test("the guide's «Εμφάνιση Google» step offers the action until it is done, and keeps the step count", () => {
  const facts: HandoverFacts = {
    provisioned: true,
    accountId: null,
    url: null,
    test: false,
    attachedDomain: "dr-a.gr",
    plannedDomain: "dr-a.gr",
    fromPreset: false,
    unfilled: [],
    noindex: true,
    legalDetails: true,
  };
  const steps = handoverSteps(facts);
  const indexing = steps.find((step) => step.id === "indexing");
  assert.ok(indexing);
  assert.equal(handoverCommand(indexing), "goPublic");
  assert.equal(handoverCommand({ ...indexing, state: "done" }), null);
  assert.equal(steps.length, handoverSteps({ ...facts, noindex: false }).length);
});
