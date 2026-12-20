import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BoardLoadProblem } from "../components/onboarding-board-section";
import type { HandoverFacts } from "./handover";
import {
  BOARD_HOLDER_PHRASES,
  BOARD_LOAD_FAILED,
  BOARD_RETRY_LABEL,
  BOARD_TITLE,
  boardRowLine,
  boardStep,
  boardSummary,
  buildOnboardingBoard,
  dnsCheckOf,
  dnsCheckSentence,
  waitSentence,
  type BoardInput,
} from "./onboarding-board";

/** RS-ONBOARD-07 «Πίνακας παράδοσης»: the first open step of each guide, who holds it, and the days it has waited. Pure: no disk, no network. */

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-11-19T12:00:00.000Z");

const NEW_SITE: HandoverFacts = {
  provisioned: false,
  accountId: null,
  url: null,
  test: false,
  attachedDomain: null,
  plannedDomain: null,
  fromPreset: false,
  unfilled: [],
  noindex: true,
  legalDetails: false,
};

/** The guide of a site whose account, details, legal details and first publish are done and whose Doctor has chosen a domain. */
const PUBLISHED: HandoverFacts = {
  ...NEW_SITE,
  provisioned: true,
  accountId: "c37183c7ff194115979e93e5b6228d1b",
  url: "https://dr-a.dr-a.workers.dev",
  plannedDomain: "dr-a.gr",
  legalDetails: true,
  accountsRecorded: true,
  // UXF-20: «Στοιχεία ιστότοπου» is done when nothing blocks a publish any more (the site's own count), not because a publish happened.
  blockingCount: 0,
};

function input(slug: string, daysAgo: number, facts: HandoverFacts = NEW_SITE, handedOver = false): BoardInput {
  return { slug, name: `Δρ. ${slug}`, facts, since: new Date(NOW - daysAgo * DAY).toISOString(), handedOver };
}

test("a new client waits first for the Doctor's Cloudflare account", () => {
  const [row] = buildOnboardingBoard([input("dr-a", 0)], NOW);
  assert.equal(row.stepId, "account");
  assert.equal(row.stepTitle, "Λογαριασμός Cloudflare");
  assert.equal(row.holder, "doctor");
  assert.equal(row.days, 0);
});

test("the holder follows the step: Cloudflare login is the Owner's, the domain stays the Doctor's with or without a planned domain", () => {
  const owner = buildOnboardingBoard([input("a", 1, { ...NEW_SITE, provisioned: true, accountId: "x" })], NOW)[0];
  assert.equal(owner.stepId, "accounts");
  assert.equal(owner.holder, "owner");

  const dns = buildOnboardingBoard([input("b", 1, { ...PUBLISHED, noindex: true })], NOW)[0];
  assert.equal(dns.stepId, "domain");
  assert.equal(dns.holder, "doctor");
  assert.equal(dns.dnsDomain, "dr-a.gr", "«Έλεγχος ξανά» is offered for a planned domain");

  const noDomainYet = buildOnboardingBoard([input("c", 1, { ...PUBLISHED, plannedDomain: null })], NOW)[0];
  assert.equal(noDomainYet.stepId, "domain");
  assert.equal(noDomainYet.holder, "doctor");
  assert.equal(noDomainYet.dnsDomain, null);
});

test("rows are sorted by the longest wait, then by name", () => {
  const rows = buildOnboardingBoard([input("c", 2), input("a", 9), input("b", 2), input("d", 30)], NOW);
  assert.deepEqual(
    rows.map((row) => [row.slug, row.days]),
    [["d", 30], ["a", 9], ["b", 2], ["c", 2]],
  );
});

test("a client handed over is not listed, and the days never go below zero", () => {
  const rows = buildOnboardingBoard([input("done", 40, PUBLISHED, true), input("future", -3), input("broken", 0)], NOW);
  assert.deepEqual(rows.map((row) => row.slug).sort(), ["broken", "future"]);
  assert.ok(rows.every((row) => row.days >= 0));
  const unreadable = buildOnboardingBoard([{ ...input("x", 0), since: "not a date" }], NOW);
  assert.equal(unreadable[0].days, 0);
});

test("2,000 fake sites build in under 3 seconds, sorted, with the handed-over ones left out", () => {
  const inputs = Array.from({ length: 2000 }, (_, index) => input(`site-${index}`, index % 60, index % 3 === 0 ? PUBLISHED : NEW_SITE, index % 10 === 0));
  const started = performance.now();
  const rows = buildOnboardingBoard(inputs, NOW);
  const seconds = (performance.now() - started) / 1000;
  assert.ok(seconds < 3, `built in ${seconds.toFixed(2)} s`);
  assert.equal(rows.length, 2000 - 200);
  for (let index = 1; index < rows.length; index++) assert.ok(rows[index - 1].days >= rows[index].days, "rows are not sorted by wait");
  assert.ok(rows.every((row) => row.stepTitle !== ""));
});

test("the holders and the waits have words", () => {
  assert.deepEqual(Object.keys(BOARD_HOLDER_PHRASES).sort(), ["doctor", "lawyer", "owner"]);
  // UXF2-B12-A (B1-32): the wait reads as a time ("since"), not as a bare number under «Περιμένει».
  assert.equal(waitSentence(0), "από σήμερα");
  assert.equal(waitSentence(1), "από χθες");
  assert.equal(waitSentence(12), "εδώ και 12 ημέρες");
});

test("UXF2-B12-A B1-32: a row is one sentence line, the step first, then who holds it, then since when", () => {
  const [fresh] = buildOnboardingBoard([input("dr-a", 0)], NOW);
  assert.equal(boardRowLine(fresh), "Επόμενο βήμα: Λογαριασμός Cloudflare · το κρατά ο ιατρός · από σήμερα");
  const [waiting] = buildOnboardingBoard([input("dr-b", 12)], NOW);
  assert.equal(boardRowLine(waiting), "Επόμενο βήμα: Λογαριασμός Cloudflare · το κρατά ο ιατρός · εδώ και 12 ημέρες");
});

test("UXF2-B12-A review R4: the line says who holds the step in good Greek for the Owner, the Doctor and the lawyer", () => {
  const [owner] = buildOnboardingBoard([input("dr-a", 1, { ...NEW_SITE, provisioned: true, accountId: "x" })], NOW);
  assert.equal(boardRowLine(owner), "Επόμενο βήμα: Λογαριασμοί · το κρατάτε εσείς · από χθες");
  const domainDone: HandoverFacts = { ...PUBLISHED, noindex: false, attachedDomain: "dr-a.gr" };
  const [lawyer] = buildOnboardingBoard([input("dr-b", 3, domainDone)], NOW);
  assert.equal(lawyer.holder, "lawyer");
  assert.equal(boardRowLine(lawyer), "Επόμενο βήμα: Νομικές σελίδες · το κρατά ο δικηγόρος · εδώ και 3 ημέρες");
});

test("UXF2-B12-A review R5: the count line uses the card's own word, «παράδοση»", () => {
  assert.equal(boardSummary(1), "1 πελάτης σε παράδοση.");
  assert.equal(boardSummary(7), "7 πελάτες σε παράδοση.");
});

test("UXF2-B12-A: `boardStep` is the row's step (the one choice the rows of «Πελάτες» use too)", () => {
  const [row] = buildOnboardingBoard([input("dr-a", 0, PUBLISHED)], NOW);
  assert.equal(boardStep(PUBLISHED)?.id, row.stepId);
  assert.equal(boardStep(PUBLISHED)?.title, row.stepTitle);
});

test("UXF2-B12-A B2-30: the board is «Πίνακας παράδοσης», and the DNS sentence explains nameservers", () => {
  assert.equal(BOARD_TITLE, "Πίνακας παράδοσης");
  assert.equal(
    dnsCheckSentence("registrar"),
    "Ο τομέας υπάρχει, αλλά οι διευθύνσεις του (nameservers) δεν δείχνουν ακόμη στο Cloudflare· περιμένουμε την αλλαγή στον καταχωρητή (έως 48 ώρες).",
  );
});

test("«Έλεγχος ξανά» says: not bought yet (NXDOMAIN), waiting for the registrar, Cloudflare's nameservers, or unreadable", () => {
  assert.equal(dnsCheckOf({ status: 3, servers: [] }), "notBought");
  assert.equal(dnsCheckOf({ status: 0, servers: ["ns1.papaki.gr"] }), "registrar");
  assert.equal(dnsCheckOf({ status: 0, servers: [] }), "registrar");
  assert.equal(dnsCheckOf({ status: 0, servers: ["ada.ns.cloudflare.com", "bob.ns.cloudflare.com"] }), "pointed");
  assert.equal(dnsCheckOf(null), "unreadable");
  assert.match(dnsCheckSentence("pointed"), /Σύνδεση τομέα/);
  assert.match(dnsCheckSentence("notBought"), /ιατρός/);
  const sentences = (["notBought", "registrar", "pointed", "unreadable"] as const).map(dnsCheckSentence);
  assert.equal(new Set(sentences).size, 4);
});

test("UXF2-B8-C B8-12: a board that did not load says that the clients are not affected, and offers «Δοκιμή ξανά»", () => {
  assert.equal(BOARD_LOAD_FAILED, "Ο πίνακας παράδοσης δεν φορτώθηκε. Οι πελάτες σας δεν επηρεάζονται.");
  assert.equal(BOARD_RETRY_LABEL, "Δοκιμή ξανά");
  const markup = renderToStaticMarkup(createElement(BoardLoadProblem, { problem: BOARD_LOAD_FAILED, onRetry: () => undefined }));
  assert.match(markup, /role="alert"/);
  assert.match(markup, /Οι πελάτες σας δεν επηρεάζονται\./);
  assert.match(markup, /<button[^>]*>Δοκιμή ξανά<\/button>/);
});

test("UXF2-B8-C review R3: «Δοκιμή ξανά» shows that its read runs, and the section reads the rows again only for a failed read", () => {
  const busy = renderToStaticMarkup(createElement(BoardLoadProblem, { problem: BOARD_LOAD_FAILED, onRetry: () => undefined, retrying: true }));
  assert.match(busy, /<button[^>]*aria-disabled="true"[^>]*>Γίνεται…<\/button>/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(BoardLoadProblem, { problem: "x" })), /<button/, "a failed DNS check offers no retry");
  // No DOM test setup: the wiring is checked in the source, as the guide's row is (handover.test.ts).
  const source = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components", "onboarding-board-section.tsx"), "utf8");
  assert.match(source, /\}, \[version, showAll, attempt\]\);/, "«Δοκιμή ξανά» reads the rows again");
  assert.match(source, /onRetry=\{loadFailed \? retryRead : undefined\}/, "only a failed read offers it");
  assert.match(source, /if \(!alive\) return;\s*setRetrying\(false\);/, "either answer ends «Γίνεται…»");
});
