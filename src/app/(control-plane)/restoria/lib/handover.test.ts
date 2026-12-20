import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GUIDE_COMPLETE_SENTENCE, handOverBlockedSentence, HandoverFooter, StepRow } from "../components/handover-dialog";
import { initialProvisionRequest, withSuggestedAccount } from "../components/publish-provision-dialog";
import { presetFolderName } from "../components/preset-dialog";
import { DNS_STEP_TITLE } from "../publish/site-domain";
import { parseClientPreset } from "./client-preset";
import {
  DEVELOPER_EMAIL_PLACEHOLDER,
  HANDOVER_ACTOR_HEADS,
  HANDOVER_GROUP_LABELS,
  HANDOVER_GROUPS,
  HANDOVER_STATE_LABELS,
  handoverCommand,
  handoverComplete,
  handoverStateLabel,
  handoverSteps,
  handoverSummary,
  missingLegalDetails,
  onlineVerdict,
  nextOpenStepId,
  openRequiredSteps,
  splitStepDetail,
  stepsOfGroup,
  type HandoverChecks,
  type HandoverFacts,
  type HandoverStep,
  type HandoverVerification,
  type LinkPreviewCheck,
} from "./handover";
import { ENGLISH } from "@/lib/ui-text/english";
import { ringHeadline } from "./handover-copy";
import { PUBLISH_MENU_LABELS, publishMenuActions, UNPUBLISHED_INFO } from "./publish-copy";

/**
 * «Οδηγός παράδοσης…» and the preset's UI words (plan 36 task 6): every step's state from the facts, the buttons the
 * guide offers, the summary, and the dashboard's preset dialog and account choice.
 */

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

const HANDED_OVER: HandoverFacts = {
  ...NEW_SITE,
  provisioned: true,
  accountId: "c37183c7ff194115979e93e5b6228d1b",
  url: "https://dr-a.dr-a.workers.dev",
  attachedDomain: "dr-a.gr",
  plannedDomain: "dr-a.gr",
  noindex: false,
  legalDetails: true,
  accountsRecorded: true,
  // UXF-20: «Στοιχεία ιστότοπου» follows the blocking count, and the lawyer and mail steps are ticked by hand (the record).
  blockingCount: 0,
  recorded: ["lawyer", "mail"],
};

const ALL_CHECKED: HandoverChecks = { https: true, workersDevOff: true, googleTxt: true };

const states = (facts: HandoverFacts, badge: Parameters<typeof handoverSteps>[1] = null, checks: HandoverChecks | null = null) =>
  Object.fromEntries(handoverSteps(facts, badge, checks).map((step) => [step.id, step.state]));

test("a brand-new site: the account and the client's details need you, the editor's commands are «αυτόματα»", () => {
  assert.deepEqual(states(NEW_SITE), {
    account: "needs_you",
    accounts: "needs_you",
    details: "needs_you",
    legal: "needs_you",
    firstPublish: "automatic",
    online: "automatic",
    domain: "needs_you",
    lawyer: "needs_you",
    mail: "needs_you",
    https: "automatic",
    workersDev: "automatic",
    searchConsole: "needs_you",
    indexing: "needs_you",
    verify: "automatic",
    newsletter: "needs_you",
    listings: "needs_you",
    preview: "needs_you",
    guide: "needs_you",
    agreement: "needs_you",
  });
  const account = handoverSteps(NEW_SITE).find((step) => step.id === "account")!;
  assert.equal(account.url, "https://dash.cloudflare.com/sign-up");
  assert.match(account.detail, /Super Administrator/);
  // UXF2-B5-D (B5-24): the Cloudflare names are quoted and glossed where the Owner reads them.
  assert.match(account.detail, /«Super Administrator» \(πλήρης πρόσβαση\)/);
  assert.match(account.detail, /«Account ID» \(ο κωδικός του λογαριασμού\)/);
  // The sites' deploy keys are the operator's user tokens: the control-plane key needs the two user permissions.
  assert.match(account.detail, /«API Tokens: Edit», «User Details: Read» και «Memberships: Edit»/);
});

test("a site handed over: everything the editor can see is «έγινε»; what it cannot see stays with a person", () => {
  const done = states(HANDED_OVER, "online", ALL_CHECKED);
  for (const id of ["account", "accounts", "details", "legal", "firstPublish", "online", "domain", "lawyer", "mail", "https", "workersDev", "searchConsole", "indexing"]) {
    assert.equal(done[id], "done", id);
  }
  for (const id of ["newsletter", "listings", "preview", "guide", "agreement"]) assert.equal(done[id], "needs_you", id);
});

test("a failed build needs you", () => {
  assert.equal(states(HANDED_OVER, "failed").online, "needs_you");
  assert.equal(states(HANDED_OVER, null).online, "automatic");
});

test("a preset site: the guide sends to the live list of what is left and the account's own register page", () => {
  const steps = handoverSteps({ ...NEW_SITE, fromPreset: true, unfilled: ["rating", "pages"], accountId: "c37183c7ff194115979e93e5b6228d1b", plannedDomain: "dr.gr" });
  const byId = Object.fromEntries(steps.map((step) => [step.id, step]));
  // Not the list written at creation (it never follows the Owner's edits): the step names «Τι λείπει πριν τη δημοσίευση».
  assert.doesNotMatch(byId.details.detail, /έμειναν/);
  assert.match(byId.details.detail, /«Τι λείπει πριν τη δημοσίευση»/);
  assert.equal(handoverCommand(byId.details), "missing");
  assert.match(byId.account.detail, /Account ID c37183c7ff194115979e93e5b6228d1b είναι ήδη γνωστό/);
  assert.equal(byId.domain.url, "https://dash.cloudflare.com/c37183c7ff194115979e93e5b6228d1b/domains/register");
  assert.match(byId.domain.title, /\(dr\.gr\)$/);
});

test("UX-026: the account step names the place the Account ID is typed, in short numbered lines for the doctor and for you", () => {
  const detail = handoverSteps({ ...NEW_SITE, accountId: "c37183c7ff194115979e93e5b6228d1b" }).find((step) => step.id === "account")!.detail;
  assert.doesNotMatch(detail, /Account ID στον πελάτη/, "«Πελάτες» has no Account ID field");
  assert.match(detail, /«Πρώτη δημοσίευση…» → «Λογαριασμός Cloudflare»/);
  const lines = detail.split("\n");
  assert.ok(lines.length >= 4 && lines.every((line) => line.length < 420), "one short line per step");
  // UXF-21 fix M3: a lead sentence says who does what; the numbered lines follow.
  assert.match(lines[0], /^Ο ιατρός ανοίγει λογαριασμό Cloudflare και σας προσκαλεί/);
  assert.match(lines[1], /^1\. Ο ιατρός:/);
  assert.match(lines[2], /^2\. Εσείς:/);
  assert.match(lines[3], /^3\. Εσείς, μία φορά για όλους τους ιστότοπους:/);
  assert.match(lines[4], /^Το Account ID c37183c7ff194115979e93e5b6228d1b είναι ήδη γνωστό\.$/);
});

test("UX-035: the details step claims only what a publish does: a normal one stops, a test one warns", () => {
  const detail = handoverSteps(NEW_SITE).find((step) => step.id === "details")!.detail;
  assert.doesNotMatch(detail, /η «Δημοσίευση» δεν δέχεται στοιχεία του παραδείγματος/);
  assert.match(detail, /Μια κανονική «Δημοσίευση» σταματά/);
  assert.match(detail, /«Δοκιμαστική δημοσίευση» τα δείχνει μόνο ως προειδοποιήσεις/);
});

test("UX-026: the count of steps done is printed once (the ring's headline), not again in the summary under it", () => {
  const steps = handoverSteps(NEW_SITE);
  assert.match(ringHeadline(steps), /^Έγιναν \d+ από 19$/);
  assert.doesNotMatch(handoverSummary(steps), /Έγιναν/);
});

test("the listings step: the Owner guides the doctor through Google Business Profile at the meeting (A-10)", () => {
  const listings = handoverSteps(NEW_SITE).find((step) => step.id === "listings")!;
  assert.equal(listings.actor, "you");
  assert.match(listings.detail, /Στη συνάντηση παράδοσης καθοδηγείτε τον ιατρό/);
  assert.match(listings.detail, /Google Business Profile/);
});

test("the test handover's lessons: private window, refresh after a publish", () => {
  const byId = Object.fromEntries(handoverSteps(NEW_SITE).map((step) => [step.id, step]));
  // Finding 17: the doctor's account in a private window, its name checked top left (after the message, plan 39).
  assert.match(byId.account.detail, /Κάνετε τα βήματα στον λογαριασμό του ιατρού σε ιδιωτικό παράθυρο/);
  assert.match(byId.account.detail, /πάνω αριστερά/);
  // Findings 15–16 (Zero Trust before owner editing) went with /admin (plan 62).
  assert.doesNotMatch(byId.domain.detail, /Zero Trust/);
  // Finding 20: the edge may serve the previous copy for a minute.
  assert.match(byId.online.detail, /περίπου 1 λεπτό/);
});

test("«Στοιχεία επιχείρησης» is done only when the name, ΑΦΜ, ΔΟΥ and registered office are all there", () => {
  const full = { legalName: { el: "Ιατρείο Α ΙΚΕ" }, vatNumber: "123456789", doy: "Α' Αθηνών", registeredAddress: "Οδός 1, Αθήνα" };
  assert.deepEqual(missingLegalDetails(full), []);
  assert.deepEqual(missingLegalDetails(null), ["Επωνυμία", "ΑΦΜ", "ΔΟΥ", "Έδρα"]);
  // The live-test case: only the ΑΦΜ given.
  const vatOnly = missingLegalDetails({ legalName: null, vatNumber: "123456789", doy: null, registeredAddress: "  " });
  assert.deepEqual(vatOnly, ["Επωνυμία", "ΔΟΥ", "Έδρα"]);
  const legal = handoverSteps({ ...NEW_SITE, legalDetails: vatOnly.length === 0, legalMissing: vatOnly }).find((step) => step.id === "legal")!;
  assert.equal(legal.state, "needs_you");
  assert.match(legal.detail, /Λείπουν: Επωνυμία, ΔΟΥ, Έδρα\.$/);
});

test("UXF-33 (UX-011): an empty seat is no missing detail while the office has an address; the other three still are", () => {
  const office = "Οδός 1, Αθήνα";
  assert.deepEqual(missingLegalDetails(null, office), ["Επωνυμία", "ΑΦΜ", "ΔΟΥ"]);
  const noSeat = { legalName: { el: "Α" }, vatNumber: "123456789", doy: "Β", registeredAddress: null };
  assert.deepEqual(missingLegalDetails(noSeat, office), []);
  assert.deepEqual(missingLegalDetails(noSeat, "  "), ["Έδρα"], "no office address either: the seat is asked for");
  assert.deepEqual(missingLegalDetails(noSeat), ["Έδρα"], "no address given: as before");
});

test("RS-UX-FIX-05: «Μετάβαση» of «Στοιχεία επιχείρησης» opens the first detail still missing, the seat included", () => {
  const stepFor = (legalMissing: string[]) => handoverSteps({ ...NEW_SITE, legalDetails: false, legalMissing }).find((step) => step.id === "legal")!;
  assert.deepEqual(stepFor(["Έδρα"]).field, ["identity", "legal", "registeredAddress"]);
  assert.deepEqual(stepFor(["ΔΟΥ", "Έδρα"]).field, ["identity", "legal", "doy"]);
  assert.deepEqual(stepFor(["ΑΦΜ"]).field, ["identity", "legal", "vatNumber"]);
  assert.deepEqual(stepFor([]).field, ["identity", "legal", "legalName", "el"], "nothing known to be missing: the form's first field");
  const rendered = renderToStaticMarkup(createElement(StepRow, { step: stepFor(["Έδρα"]), slug: "dr-a", onCommand: () => {} }));
  assert.match(rendered, /href="\/restoria\/sites\/dr-a\?field=identity\.legal\.registeredAddress"[^>]*>Μετάβαση<\/a>/);
  // Owner 2026-11-22: an empty seat prints nothing, so the step says to type it only when it differs, instead of demanding it.
  assert.match(stepFor(["Έδρα"]).detail, /Η έδρα γράφεται μόνο όταν διαφέρει από τη διεύθυνση του ιατρείου· κενή, δεν εμφανίζεται στο υποσέλιδο/);
  assert.doesNotMatch(stepFor(["Έδρα"]).detail, /δεν συμπληρώνεται μόνη της/);
});

test("the steps are plain clicks for the Owner, never a developer's command or a document path", () => {
  const DEVELOPER_TEXT = /npx |scripts\/|\.mjs|--[a-z]|identity\.|content\.json|data\/sites/;
  for (const step of handoverSteps(NEW_SITE)) assert.doesNotMatch(step.detail, DEVELOPER_TEXT, step.id);
  const byId = Object.fromEntries(handoverSteps(NEW_SITE).map((step) => [step.id, step]));
  assert.match(byId.indexing.detail, /«Ρυθμίσεις ιστότοπου» → «Ταυτότητα», απενεργοποιήστε το «Εκτός μηχανών αναζήτησης»/);
  assert.deepEqual(byId.indexing.field, ["identity", "noindex"]);
  assert.deepEqual(byId.legal.field, ["identity", "legal", "legalName", "el"]);
  // «Μετάβαση» opens the editor at the step's field; a done step has none.
  const row = renderToStaticMarkup(createElement(StepRow, { step: byId.indexing, slug: "dr-a", onCommand: () => {} }));
  assert.match(row, /<a class="cp-handover-link"[^>]* href="\/restoria\/sites\/dr-a\?field=identity\.noindex"[^>]*>Μετάβαση<\/a>/);
  const done = renderToStaticMarkup(createElement(StepRow, { step: { ...byId.indexing, state: "done" }, slug: "dr-a", onCommand: () => {} }));
  assert.doesNotMatch(done, /Μετάβαση/);
});

test("the guide starts with the account and carries the steps the hand-written list had (plan 45, A-06); /admin is gone", () => {
  const steps = handoverSteps(NEW_SITE);
  assert.equal(steps[0].id, "account");
  assert.ok(!steps.some((step) => step.id === "broker" || step.id === "ownerEditing"), "plan 62: no broker or owner-editing step");
  for (const step of steps) assert.doesNotMatch(`${step.title} ${step.detail}`, /\/admin|Zero Trust|μεσολαβητ/, step.id);
  const byId = Object.fromEntries(steps.map((step) => [step.id, step]));
  const order = steps.map((step) => step.id);
  assert.ok(order.indexOf("mail") < order.indexOf("https"), "the MX check comes before the nameservers move");
  assert.ok(order.indexOf("https") > order.indexOf("domain"), "Always Use HTTPS comes after the domain answers");
  assert.match(byId.mail.detail, /MX/);
  assert.match(byId.https.detail, /Always Use HTTPS/);
  assert.match(byId.workersDev.detail, /workers.dev/);
  assert.match(byId.newsletter.detail, /Brevo/);
  // UXF-34 review M3: the editor's field is «Λίστα παραληπτών ενημερωτικού» now, not «Λίστα Brevo».
  assert.ok(byId.newsletter.detail.includes("«Newsletter» → «Λίστα παραληπτών ενημερωτικού» και «Πρότυπο email»"), byId.newsletter.detail);
  assert.ok(!byId.newsletter.detail.includes("Λίστα Brevo"));
  // Plan 62 Phase 3: Cloudflare has no alert for failed Workers Builds; the card's status and «Νέα κατασκευή» replace it.
  assert.ok(!steps.some((step) => step.id === "alerts"), "no «Ειδοποιήσεις» step");
  assert.match(byId.agreement.detail, /συμφωνητικό/);
  assert.match(byId.guide.detail, /ΟΔΗΓΟ ΙΑΤΡΟΥ/);
  // UXF-21: the printed pack has no blank password line; the guide step says so.
  assert.match(byId.guide.detail, /ποτέ κωδικός/);
});

test("the guide's buttons open the editor's own commands, never for a step that is done", () => {
  const steps = handoverSteps(NEW_SITE);
  assert.deepEqual(
    steps.map((step) => handoverCommand(step)).filter(Boolean),
    // A site not published yet: no «Κλειδί Brevo…» (its dialog could only refuse), as in the menus (UXF3-M review).
    ["missing", "publish", "status", "goPublic"],
  );
  // Published, the newsletter step offers «Κλειδί Brevo…» (UXF3-M, C3-02).
  const published = handoverSteps({ ...NEW_SITE, provisioned: true }).find((step) => step.id === "newsletter");
  assert.equal(published && handoverCommand(published), "brevoKey");
  assert.equal(handoverCommand({ id: "firstPublish", state: "done" }), null);
  assert.equal(handoverCommand({ id: "domain", state: "needs_you" }), null);
});

test("the domain step names the plan's step that shows the nameservers by its title (UXF2-B5-D review)", () => {
  const domain = handoverSteps(NEW_SITE).find((step) => step.id === "domain")!;
  assert.ok(domain.detail.includes(`«${DNS_STEP_TITLE}»`), domain.detail);
  assert.ok(ENGLISH[DNS_STEP_TITLE], "the step title has its English");
});

test("the summary reads «Αυτόματα: 5 · Με το χέρι: 15.» for 5 automatic and 15 open steps (UXF2-B5-D, B5-23)", () => {
  const template = handoverSteps(HANDED_OVER)[0];
  const steps = [
    ...Array.from({ length: 5 }, () => ({ ...template, state: "automatic" as const })),
    ...Array.from({ length: 15 }, () => ({ ...template, state: "needs_you" as const, actor: "doctor" as const, minutes: 0, ownerMinutes: 0 })),
  ];
  assert.equal(handoverSummary(steps), "Αυτόματα: 5 · Με το χέρι: 15.");
});

test("the summary counts the states and the minutes of the steps that need a person", () => {
  // The lawyer's step is not ticked here, so a step of someone else is open next to the Owner's own.
  const steps = handoverSteps({ ...HANDED_OVER, recorded: ["mail"] }, "online", ALL_CHECKED);
  // The count of steps done is the ring's headline; the summary does not say it a second time (UX-026).
  // «Έλεγχος παράδοσης» has not run: it waits («αυτόματα»).
  // UXF-21: the minutes are the Owner's own steps only, not the Doctor's or the lawyer's.
  const ownerMinutes = steps.filter((step) => step.state === "needs_you" && step.actor === "you").reduce((sum, step) => sum + step.minutes, 0);
  const allMinutes = steps.filter((step) => step.state === "needs_you").reduce((sum, step) => sum + step.minutes, 0);
  assert.ok(ownerMinutes > 0 && ownerMinutes < allMinutes, "the fixture has Doctor steps that must not be counted");
  // UXF2-B5-D (B5-23): «Με το χέρι», not «χρειάζονται κάποιον»: a step is the Owner's, the doctor's or the lawyer's.
  assert.equal(handoverSummary(steps), `Αυτόματα: ${steps.filter((step) => step.state === "automatic").length} · Με το χέρι: ${steps.filter((step) => step.state === "needs_you").length}. Περίπου ${ownerMinutes} λεπτά για τα δικά σας βήματα.`);
  assert.doesNotMatch(handoverSummary(steps), /≈/);
  assert.deepEqual(Object.values(HANDOVER_STATE_LABELS), ["έγινε", "αυτόματα", "χρειάζεται εσάς"]);
});

test("plan 62 Phase 3: three groups in order, «Τώρα» first; every step in one group", () => {
  const steps = handoverSteps(NEW_SITE);
  assert.deepEqual(HANDOVER_GROUPS.map((group) => HANDOVER_GROUP_LABELS[group]), ["Τώρα", "Μετά τον τομέα", "Αργότερα"]);
  assert.deepEqual(stepsOfGroup(steps, "now").map((step) => step.id), ["account", "accounts", "details", "legal", "firstPublish", "online", "domain", "lawyer"]);
  assert.deepEqual(stepsOfGroup(steps, "afterDomain").map((step) => step.id), ["mail", "https", "workersDev", "searchConsole", "indexing", "verify"]);
  assert.deepEqual(stepsOfGroup(steps, "later").map((step) => step.id), ["newsletter", "listings", "preview", "guide", "agreement"]);
  // The order of the groups is the order of the steps.
  assert.deepEqual(HANDOVER_GROUPS.flatMap((group) => stepsOfGroup(steps, group)), steps);
});

test("plan 62 Phase 3: the domain checks tick HTTPS, workers.dev and the Google TXT themselves; a miss sends back to «Σύνδεση τομέα…»", () => {
  const byId = (checks: HandoverChecks | null, facts: HandoverFacts = HANDED_OVER) => Object.fromEntries(handoverSteps(facts, "online", checks).map((step) => [step.id, step]));
  const verified = byId(ALL_CHECKED);
  for (const id of ["https", "workersDev", "searchConsole", "indexing", "domain"]) assert.equal(verified[id].checked, true, id);
  assert.equal(verified.https.state, "done");
  assert.match(verified.https.detail, /Ελέγχθηκε τώρα/);
  const missing = byId({ https: false, workersDevOff: false, googleTxt: false });
  assert.equal(missing.https.state, "needs_you");
  assert.equal(handoverCommand(missing.https), "domain");
  assert.equal(handoverCommand(missing.workersDev), "domain");
  assert.equal(handoverCommand(missing.searchConsole), "domain");
  assert.match(missing.searchConsole.detail, /Κωδικός Google/);
  // With the domain attached the step carries the sitemap address to copy (the go-public window cannot open again).
  assert.equal(missing.searchConsole.message?.text, "https://dr-a.gr/sitemap.xml");
  assert.equal(verified.searchConsole.message?.text, "https://dr-a.gr/sitemap.xml");
  assert.equal(byId(ALL_CHECKED, { ...HANDED_OVER, attachedDomain: null }).searchConsole.message, undefined);
  // Not read (no key, a lock): the step waits, it never claims anything.
  const unknown = byId({ https: null, workersDevOff: null, googleTxt: null });
  assert.equal(unknown.https.state, "automatic");
  assert.match(unknown.https.detail, /Δεν ελέγχθηκε τώρα/);
  assert.equal(unknown.searchConsole.state, "needs_you");
  // Before the domain is attached «Σύνδεση τομέα…» will do them: «αυτόματα».
  const before = byId(ALL_CHECKED, { ...HANDED_OVER, attachedDomain: null, recorded: [] });
  assert.equal(before.https.state, "automatic");
  assert.equal(before.mail.state, "needs_you");
});

test("plan 62 Phase 3: the guide is complete (the pack is offered) only when every step the editor checks is done", () => {
  const passed: HandoverVerification = { lines: [{ id: "online", item: 2, label: "Online", state: "pass", note: "ok", todo: null }], checkedAt: "2026-11-19T10:00:00.000Z" };
  assert.equal(handoverComplete(handoverSteps(HANDED_OVER, "online", ALL_CHECKED, passed)), true);
  // RS-ONBOARD-01: «Έλεγχος παράδοσης» is a step the editor checks: not run, or a line not passed, keeps the pack back.
  assert.equal(handoverComplete(handoverSteps(HANDED_OVER, "online", ALL_CHECKED)), false, "«Έλεγχος παράδοσης» not run yet");
  const unread: HandoverVerification = { ...passed, lines: [...passed.lines, { id: "repo", item: 9, label: "Repo", state: "unreadable", note: "", todo: "x" }] };
  assert.equal(handoverComplete(handoverSteps(HANDED_OVER, "online", ALL_CHECKED, unread)), false, "a line that could not be read is not a pass");
  assert.equal(handoverComplete(handoverSteps(HANDED_OVER, "online", { ...ALL_CHECKED, googleTxt: false }, passed)), false);
  assert.equal(handoverComplete(handoverSteps({ ...HANDED_OVER, accountsRecorded: false }, "online", ALL_CHECKED, passed)), false);
  assert.equal(handoverComplete(handoverSteps(HANDED_OVER, null, ALL_CHECKED, passed)), false, "«online» not checked yet");
  assert.equal(handoverComplete(handoverSteps(NEW_SITE)), false);
  assert.equal(handoverComplete([]), false);
  // Steps nobody can check (listings, the agreement…) never hold the pack back.
  const unchecked = handoverSteps(HANDED_OVER, "online", ALL_CHECKED).filter((step) => !step.checked).map((step) => step.id);
  assert.deepEqual(unchecked, ["lawyer", "mail", "newsletter", "listings", "preview", "guide", "agreement"]);
});

test("every publishable site's ⋯ menu offers «Οδηγός παράδοσης…», set up or not", () => {
  const site = { readOnly: false, broken: null };
  assert.ok(publishMenuActions(site, UNPUBLISHED_INFO).includes("handover"));
  assert.ok(publishMenuActions(site, { ...UNPUBLISHED_INFO, provisioned: true }).includes("handover"));
  assert.deepEqual(publishMenuActions({ readOnly: true, broken: null }, UNPUBLISHED_INFO), []);
  assert.equal(PUBLISH_MENU_LABELS.handover, "Οδηγός παράδοσης…");
});

test("«Πρώτη δημοσίευση…» of a preset site starts on the preset's account, even one the key does not reach yet", () => {
  const known = [
    { id: "a".repeat(32), name: "Άλλος" },
    { id: "b".repeat(32), name: "Ιατρείο" },
  ];
  assert.deepEqual(withSuggestedAccount(known, "b".repeat(32)).map((account) => account.name), ["Ιατρείο", "Άλλος"]);
  const unknown = withSuggestedAccount(known, "c".repeat(32));
  assert.equal(unknown[0].id, "c".repeat(32));
  assert.match(unknown[0].name, /δεν τον βλέπει ακόμη/);
  assert.deepEqual(withSuggestedAccount(known, null), known);
});

test("the folder name of a preset site is the file's when free", () => {
  const parsed = parseClientPreset({ presetVersion: 1, vertical: "doctor", slug: "dr-a" });
  assert.ok(parsed.ok);
  assert.equal(presetFolderName(parsed.preset, "Ιατρείο Α", new Set()), "dr-a");
  assert.equal(presetFolderName(parsed.preset, "Ιατρείο Α", new Set(["dr-a"])), "iatreio-a");
});

test("ready messages for the Doctor: sign-up + invite + Account ID, the domain — each on the step it unlocks", () => {
  const byId = (facts: HandoverFacts) => Object.fromEntries(handoverSteps(facts).map((step) => [step.id, step]));
  const fresh = byId({ ...NEW_SITE, developerEmail: "owner@example.com", plannedDomain: "dr-a.gr" });
  const account = fresh.account.message;
  assert.ok(account, "the account step has its message");
  assert.match(account.text, /https:\/\/dash\.cloudflare\.com\/sign-up/);
  assert.match(account.text, /owner@example\.com → Add permission policies/);
  assert.match(account.text, /«Super Administrator - All Privileges»/);
  assert.match(account.text, /Account ID/);
  assert.doesNotMatch(JSON.stringify(fresh), /Zero Trust/, "plan 62: the Doctor never sets up Zero Trust");
  assert.match(fresh.domain.message?.text ?? "", /dr-a\.gr/);
  assert.match(fresh.domain.message?.text ?? "", /\.gr/);
  // The .gr nameserver change: Papaki's clicks, any registrar's, and the two nameservers to paste.
  const nameServers = fresh.domain.laterMessage?.text ?? "";
  assert.match(nameServers, /papaki\.com/);
  assert.match(nameServers, /dr-a\.gr/);
  assert.match(nameServers, /Άλλος καταχωρητής/);
  assert.equal(nameServers.match(/nameserver του Cloudflare\]/g)?.length, 2);
  // Without the settings' e-mail the message keeps a place to fill in.
  assert.ok(byId(NEW_SITE).account.message?.text.includes(DEVELOPER_EMAIL_PLACEHOLDER));
  // Each step still checks itself: done steps keep their message but the dialog no longer shows it.
  assert.equal(byId(HANDED_OVER).account.state, "done");
});

test("«Σύνδεση τομέα…» is the domain step's button once the site is set up, and never once the domain is attached", () => {
  const domainOf = (facts: HandoverFacts) => handoverSteps(facts).find((step) => step.id === "domain")!;
  assert.equal(handoverCommand(domainOf(NEW_SITE)), null);
  assert.equal(handoverCommand(domainOf({ ...HANDED_OVER, attachedDomain: null })), "domain");
  assert.equal(handoverCommand(domainOf(HANDED_OVER)), null);
});

test("fewer clicks: a known account opens the plan at once", () => {
  const account = "c37183c7ff194115979e93e5b6228d1b";
  const saved = { ...UNPUBLISHED_INFO, provisioned: true, accountId: account };
  assert.deepEqual(initialProvisionRequest(saved), { accountId: account });
  assert.equal(initialProvisionRequest(UNPUBLISHED_INFO), null, "no account yet: the form (the list may still go straight on)");
});

test("the «Λογαριασμοί» step links to «Πελάτες», and opens the client when the site has one", () => {
  const link = (facts: HandoverFacts) => handoverSteps(facts).find((step) => step.id === "accounts")?.appLink;
  assert.equal(link(NEW_SITE), "/restoria/clients");
  assert.equal(link({ ...NEW_SITE, clientId: null }), "/restoria/clients");
  assert.equal(link({ ...NEW_SITE, clientId: 7 }), "/restoria/clients?client=7");
});

test("RS-ONBOARD-06: «Κατάλογοι» carries the office's facts to copy, and names what the content lacks", () => {
  const listing = { name: "Ιατρείο Δοκιμής Α", address: "Οδός Τεστ 7, 11111 Αθήνα", phone: "210 5550123", hours: "Δευτέρα–Παρασκευή 09:00-13:00", domain: "https://dr-a.gr" };
  const step = (facts: HandoverFacts) => handoverSteps(facts).find((candidate) => candidate.id === "listings");
  const full = step({ ...HANDED_OVER, listing });
  assert.equal(full?.state, "needs_you", "nobody can check a directory from here");
  assert.equal(full?.checked, false);
  assert.equal(full?.message?.text.split("\n").length, 5);
  assert.match(full?.message?.text ?? "", /Ιατρείο Δοκιμής Α/);
  assert.doesNotMatch(full?.detail ?? "", /Λείπουν/);
  const noPhone = step({ ...HANDED_OVER, listing: { ...listing, phone: "" } });
  assert.match(noPhone?.detail ?? "", /Λείπουν στο περιεχόμενο του ιστότοπου: Τηλέφωνο\./);
  assert.equal(noPhone?.message?.text.split("\n").length, 4);
  const empty = step({ ...HANDED_OVER, listing: { name: "", address: "", phone: "", hours: "", domain: "" } });
  assert.equal(empty?.message, undefined, "no empty box to paste nothing");
  assert.equal(step(HANDED_OVER)?.message, undefined, "a caller that did not read the content adds no kit");
});

test("RS-ONBOARD-06: «Προεπισκόπηση συνδέσμου» ticks only when the live check passed; a miss or an unread page leaves it open", () => {
  const preview = (check: LinkPreviewCheck | null) => handoverSteps(HANDED_OVER, "online", ALL_CHECKED, null, undefined, check).find((step) => step.id === "preview");
  assert.equal(preview(null)?.state, "needs_you");
  assert.equal(preview({ state: "pass", note: "Η προεπισκόπηση συνδέσμου είναι σωστή." })?.state, "done");
  const failed = preview({ state: "fail", note: "Η εικόνα προεπισκόπησης είναι 600×315." });
  assert.equal(failed?.state, "needs_you");
  assert.match(failed?.detail ?? "", /600×315/);
  assert.equal(preview({ state: "unreadable", note: "Ο ιστότοπος δεν απάντησε." })?.state, "needs_you", "a network error leaves the step open");
  // It never holds back the pack: a site that cannot be read is no reason to withhold the file.
  assert.equal(preview(null)?.checked, false);
});

// ---------------------------------------------------------------------------------------------------------
// UXF-20: true step states (R-041), a tick in the guide (R-043), no silent «Παραδόθηκε» (R-072)

test("UXF-20 R-041: «Στοιχεία ιστότοπου» follows the blocking count, not a publish", () => {
  const detailsOf = (facts: HandoverFacts) => states(facts).details;
  assert.equal(detailsOf({ ...NEW_SITE, blockingCount: 0 }), "done", "nothing blocks: done, though nothing was published");
  assert.equal(detailsOf({ ...HANDED_OVER, blockingCount: 3 }), "needs_you", "published, but three fields still block");
  assert.equal(detailsOf({ ...HANDED_OVER, test: true, blockingCount: 0 }), "done", "a test publish does not matter");
  assert.equal(detailsOf({ ...HANDED_OVER, blockingCount: undefined }), "needs_you", "not counted: never claimed");
});

test("UXF-20 R-041: the mail and lawyer steps start «Δεν έγινε ακόμη» and tick only by hand", () => {
  const facts: HandoverFacts = { ...HANDED_OVER, recorded: [] };
  const byId = Object.fromEntries(handoverSteps(facts, "online", ALL_CHECKED).map((step) => [step.id, step]));
  for (const id of ["mail", "lawyer"]) {
    assert.equal(byId[id].state, "needs_you", `${id}: a domain and a visible site say nothing about it`);
    assert.equal(byId[id].manual, true, id);
    assert.equal(handoverStateLabel(byId[id]), "Δεν έγινε ακόμη", id);
  }
  assert.equal(handoverStateLabel(byId.details), "έγινε");
  assert.equal(handoverStateLabel(byId.account), "έγινε");
  const ticked = Object.fromEntries(handoverSteps({ ...facts, recorded: ["mail"] }, "online", ALL_CHECKED).map((step) => [step.id, step.state]));
  assert.deepEqual([ticked.mail, ticked.lawyer], ["done", "needs_you"]);
  assert.equal(handoverStateLabel({ state: "needs_you", manual: false }), "χρειάζεται εσάς");
});

test("UXF-20 R-043: the guide is complete only when the manual steps are ticked too; the open ones are named", () => {
  const passed: HandoverVerification = { lines: [{ id: "online", item: 2, label: "Online", state: "pass", note: "ok", todo: null }], checkedAt: "2026-11-19T10:00:00.000Z" };
  const stepsFor = (recorded: string[]) => handoverSteps({ ...HANDED_OVER, recorded }, "online", ALL_CHECKED, passed);
  assert.equal(handoverComplete(stepsFor(["lawyer", "mail"])), true);
  assert.equal(handoverComplete(stepsFor(["mail"])), false);
  assert.deepEqual(openRequiredSteps(stepsFor(["mail"])).map((step) => step.id), ["lawyer"]);
  assert.deepEqual(openRequiredSteps(stepsFor([])).map((step) => step.id), ["lawyer", "mail"]);
  // The optional later steps (newsletter, listings…) never hold it back.
  assert.deepEqual(openRequiredSteps(stepsFor(["lawyer", "mail"])), []);
});

test("UXF-20 R-043: «Έλεγχος online» ticks from the live answer, else from the last one the guide recorded", () => {
  const onlineOf = (facts: HandoverFacts, badge: Parameters<typeof handoverSteps>[1]) => states(facts, badge).online;
  assert.equal(onlineOf({ ...HANDED_OVER, recorded: [] }, null), "automatic");
  assert.equal(onlineOf({ ...HANDED_OVER, recorded: ["online"] }, null), "done");
  assert.equal(onlineOf({ ...HANDED_OVER, recorded: ["online"] }, "failed"), "needs_you", "the live answer wins");
});

test("UXF-20 R-043: a manual step in the guide has a tick box that writes the record; an automatic one has none", () => {
  const steps = handoverSteps({ ...HANDED_OVER, recorded: [], clientId: 7 }, "online", ALL_CHECKED);
  const render = (id: string, onTick?: (done: boolean) => void) =>
    renderToStaticMarkup(createElement(StepRow, { step: steps.find((step) => step.id === id)!, slug: "dr-a", onCommand: () => {}, onTick }));
  assert.match(render("lawyer", () => {}), /<input type="checkbox"[^>]*data-step-tick="lawyer"/);
  assert.doesNotMatch(render("lawyer", () => {}), /checked=""/);
  assert.match(render("lawyer", () => {}), /Δεν έγινε ακόμη/);
  assert.doesNotMatch(render("lawyer"), /type="checkbox"/, "no client on the record: nothing to write to");
  assert.doesNotMatch(render("https", () => {}), /type="checkbox"/, "an automatic step is never ticked by hand");
  const done = handoverSteps({ ...HANDED_OVER, recorded: ["lawyer"], clientId: 7 }, "online", ALL_CHECKED).find((step) => step.id === "lawyer")!;
  assert.match(renderToStaticMarkup(createElement(StepRow, { step: done, slug: "dr-a", onCommand: () => {}, onTick: () => {} })), /<input type="checkbox"[^>]*checked=""/);
});

test("UXF-20 R-072: the «Παράδοση οδηγού» step is done once a client is «Παραδόθηκε»", () => {
  const guideOf = (facts: HandoverFacts) => states(facts).guide;
  assert.equal(guideOf(HANDED_OVER), "needs_you");
  assert.equal(guideOf({ ...HANDED_OVER, handedOver: true }), "done");
  const detail = handoverSteps(HANDED_OVER).find((step) => step.id === "guide")!.detail;
  assert.match(detail, /«Σήμανση ως παραδομένο»/);
  // UXF2-B12-H review: the button is now «Εκτύπωση πακέτου παράδοσης…», so the sentence names the pack, not an old button.
  assert.match(detail, /Το πακέτο μόνο του δεν αλλάζει τίποτα στους «Πελάτες»/, "the pack no longer marks the client");
});

test("UXF2-B12-H review: the «Παράδοση οδηγού» step names the guide's buttons as they are now, in Greek and English", () => {
  const detail = handoverSteps(HANDED_OVER).find((step) => step.id === "guide")!.detail;
  assert.ok(detail.includes("«Εκτύπωση πακέτου παράδοσης…»"), "the print button by its name");
  assert.ok(detail.includes("«Λήψη ως αρχείο κειμένου (.txt)»"), "the text file button by its name");
  assert.doesNotMatch(detail, /«Πακέτο παράδοσης»|«Λήψη ως κείμενο»/, "no button that is gone");
  assert.match(ENGLISH[splitStepDetail(detail).summary] ?? "", /Print the handover pack…/);
});

test("UXF2-B12-H (B2-17): why «Σήμανση ως παραδομένο» waits stands right above the buttons, and the button keeps its focus", () => {
  const noop = () => undefined;
  const props = { provisioned: true, complete: false, packBusy: false, canHandOver: false, markRef: { current: null }, onPrint: noop, onText: noop, onHandOver: noop, onClose: noop };
  const reason = "Το «Σήμανση ως παραδομένο» θα ανοίξει όταν γίνουν όλα τα βήματα. Μένουν: Νομικές σελίδες.";
  const waiting = renderToStaticMarkup(createElement(HandoverFooter, { ...props, handOverBlocked: reason }));
  const reasonAt = waiting.indexOf(`<p id="cp-handover-blocked" class="admin-dialog-hint cp-handover-footer-note">${reason}</p>`);
  const markAt = waiting.indexOf(">Σήμανση ως παραδομένο</button>");
  assert.ok(reasonAt >= 0, "the reason is in the footer");
  assert.ok(reasonAt < markAt, "the reason comes before the buttons");
  const mark = waiting.slice(waiting.lastIndexOf("<button", markAt), markAt);
  assert.match(mark, /aria-disabled="true"/);
  assert.match(mark, /aria-describedby="cp-handover-blocked"/);
  assert.doesNotMatch(mark, / disabled=""/, "not disabled: it stays in the tab order");
  // The print button says how to get a file instead, for a screen reader too.
  assert.match(waiting, /<p id="cp-handover-print-hint" class="admin-dialog-hint cp-handover-footer-note">Ανοίγει την εκτύπωση· για αρχείο διαλέξτε «Αποθήκευση ως PDF»\.<\/p>/);
  assert.match(waiting, /<button type="button" class="admin-dialog-button" aria-describedby="cp-handover-print-hint">Εκτύπωση πακέτου παράδοσης…<\/button>/);
  const ready = renderToStaticMarkup(createElement(HandoverFooter, { ...props, complete: true, canHandOver: true, handOverBlocked: null }));
  // Without the pack menu's stylesheet (UXF2-B5-G), whose selectors name `aria-disabled` too.
  assert.doesNotMatch(ready.replace(/<style[\s\S]*?<\/style>/g, ""), /aria-disabled/);
  assert.doesNotMatch(ready, /cp-handover-blocked/);
});

// UXF-20 review round: a recorded «έγινε» never beats a live answer, texts and tick boxes

test("UXF-20 review M1: a recorded «Έλεγχος online» never overrides a live answer that says offline, local only or failed", () => {
  const onlineOf = (badge: Parameters<typeof handoverSteps>[1]) => states({ ...HANDED_OVER, recorded: ["online"] }, badge).online;
  assert.equal(onlineOf("offline"), "needs_you");
  assert.equal(onlineOf("local_only"), "needs_you");
  assert.equal(onlineOf("failed"), "needs_you");
  assert.equal(onlineOf("older_version_online"), "automatic", "a live answer that is not clear: the old record does not stand in for it");
  assert.equal(onlineOf("building"), "done", "a build still running says nothing: the record stands");
  assert.equal(onlineOf(null), "done", "no answer yet: the record stands");
  assert.equal(states({ ...HANDED_OVER, recorded: [] }, "online").online, "done");
  assert.equal(handoverComplete(handoverSteps({ ...HANDED_OVER, recorded: ["online", "lawyer", "mail"] }, "offline", ALL_CHECKED)), false);
});

test("UXF-20 review M1: onlineVerdict is the one reading of a badge, in the guide and on the server", () => {
  assert.equal(onlineVerdict("online"), true);
  assert.equal(onlineVerdict("unpublished_changes"), true);
  for (const badge of ["failed", "offline", "local_only"] as const) assert.equal(onlineVerdict(badge), false, badge);
  for (const badge of ["building", "older_version_online", null] as const) assert.equal(onlineVerdict(badge), null, String(badge));
});

test("UXF-20 review L1: the guide step's text has no comma before a capital letter", () => {
  const detail = handoverSteps(HANDED_OVER).find((step) => step.id === "guide")!.detail;
  assert.doesNotMatch(detail, /, Δώστε/);
  assert.match(detail, /το newsletter\)\. Δώστε του τις σελίδες/);
});

test("UXF-20 review L2: the complete sentence says the required steps are done, not every step", () => {
  assert.match(GUIDE_COMPLETE_SENTENCE, /^Όλα τα απαραίτητα βήματα έγιναν\./);
});

test("UXF-20 review M4: each tick box is named after its step, so two of them are told apart", () => {
  const steps = handoverSteps({ ...HANDED_OVER, recorded: [], clientId: 7 }, "online", ALL_CHECKED);
  const render = (id: string) => renderToStaticMarkup(createElement(StepRow, { step: steps.find((step) => step.id === id)!, slug: "dr-a", onCommand: () => {}, onTick: () => {} }));
  assert.match(render("lawyer"), /<input type="checkbox"[^>]*aria-label="Νομικές σελίδες: έγινε"/);
  assert.match(render("mail"), /<input type="checkbox"[^>]*aria-label="Email τομέα: έγινε"/);
});

test("UXF-20 review L12: a tick box is disabled while its request runs", () => {
  const step = handoverSteps({ ...HANDED_OVER, recorded: [], clientId: 7 }, "online", ALL_CHECKED).find((one) => one.id === "lawyer")!;
  const render = (ticking: boolean) => renderToStaticMarkup(createElement(StepRow, { step, slug: "dr-a", onCommand: () => {}, onTick: () => {}, ticking }));
  assert.match(render(true), /<input type="checkbox"[^>]*disabled=""/);
  assert.doesNotMatch(render(false), /<input type="checkbox"[^>]*disabled=""/);
});

test("UXF-20 review L7: the blocked sentence names why, also when the client is already «Παραδόθηκε»", () => {
  assert.match(handOverBlockedSentence([], true, true) ?? "", /Ο πελάτης είναι ήδη «Παραδόθηκε»/);
  assert.match(handOverBlockedSentence(["Email τομέα"], true, false) ?? "", /Email τομέα/);
  assert.match(handOverBlockedSentence([], false, false) ?? "", /διαλέξτε τον ιστότοπο/);
  assert.equal(handOverBlockedSentence([], true, false), null);
});

test("UXF-21: every step names who does it as a short heading: «Εσείς», «Ο ιατρός», «Ο δικηγόρος», «Ο επεξεργαστής»", () => {
  assert.deepEqual(HANDOVER_ACTOR_HEADS, { editor: "Ο επεξεργαστής", you: "Εσείς", doctor: "Ο ιατρός", lawyer: "Ο δικηγόρος" });
});

/** The first sentence of a step is short enough to read at a glance (UXF-21 fix M4). */
const SUMMARY_MAX_LENGTH = 120;

test("UXF-21: a long detail splits into a one-sentence summary and the detailed steps; a short one stays whole", () => {
  const long = "Ανοίξτε τον λογαριασμό. 1. Πατήστε «Α».\n2. Πατήστε «Β». Τελειώσατε.";
  assert.deepEqual(splitStepDetail(long), { summary: "Ανοίξτε τον λογαριασμό.", rest: "1. Πατήστε «Α».\n2. Πατήστε «Β». Τελειώσατε." });
  assert.deepEqual(splitStepDetail("Μία πρόταση μόνο."), { summary: "Μία πρόταση μόνο.", rest: "" });
  const turnstile = { required: true, needed: [], confirmed: [] };
  for (const facts of [NEW_SITE, HANDED_OVER, { ...HANDED_OVER, turnstile }]) {
    for (const badge of [null, "online", "failed", "offline"] as const) {
      for (const checks of [null, ALL_CHECKED, { https: false, workersDevOff: false, googleTxt: false }]) {
        for (const step of handoverSteps(facts, badge, checks)) {
          const { summary, rest } = splitStepDetail(step.detail);
          assert.ok(summary.length > 0 && summary.length <= SUMMARY_MAX_LENGTH, `${step.id}: summary ${summary.length} characters`);
          assert.equal(`${summary} ${rest}`.replace(/\s+/g, " ").trim(), step.detail.replace(/\s+/g, " ").trim(), `${step.id}: nothing lost`);
        }
      }
    }
  }
});

test("UXF-21: a step row shows who and the summary, keeps the detail behind «Βήματα αναλυτικά» and opens it only for the next step", () => {
  const step = handoverSteps(NEW_SITE).find((candidate) => candidate.id === "firstPublish")!;
  const { summary, rest } = splitStepDetail(step.detail);
  assert.ok(rest.length > 0, "the first publish step has vendor detail");
  const closed = renderToStaticMarkup(createElement(StepRow, { step, slug: "dr-a", onCommand: () => {} }));
  const opened = renderToStaticMarkup(createElement(StepRow, { step, slug: "dr-a", onCommand: () => {}, open: true }));
  for (const markup of [closed, opened]) {
    assert.match(markup, /Ο επεξεργαστής/);
    assert.ok(markup.includes(summary.slice(0, 40)));
    assert.match(markup, /<summary[^>]*>Βήματα αναλυτικά<\/summary>/);
    assert.doesNotMatch(markup, /Ποιος:/);
  }
  assert.doesNotMatch(closed, /<details[^>]* open/);
  assert.match(opened, /<details[^>]* open/);
});

test("UXF-21: only the next open step starts open: the first that needs a person, else the first not done", () => {
  const steps = handoverSteps(NEW_SITE);
  assert.equal(nextOpenStepId(steps), "account");
  assert.equal(nextOpenStepId(steps.filter((step) => step.state === "automatic")), "firstPublish");
  assert.equal(nextOpenStepId(steps.map((step) => ({ ...step, state: "done" as const }))), null);
  assert.equal(nextOpenStepId([]), null);
});

test("UXF-21 fix M3: the heads of the account and domain steps name both people, the summary has no stray list number, and the Owner's share is counted", () => {
  const steps = handoverSteps(NEW_SITE);
  const account = steps.find((step) => step.id === "account")!;
  const domain = steps.find((step) => step.id === "domain")!;
  for (const step of [account, domain]) {
    assert.equal(step.head, "Ο ιατρός και εσείς", `${step.id}: head`);
    const markup = renderToStaticMarkup(createElement(StepRow, { step, slug: "dr-a", onCommand: () => {} }));
    assert.match(markup, /<strong[^>]*>Ο ιατρός και εσείς<\/strong>/);
    assert.doesNotMatch(markup, /<strong[^>]*>Ο ιατρός<\/strong>/);
  }
  assert.doesNotMatch(splitStepDetail(account.detail).summary, /^\d+\./, "no «1.» with steps 2-3 hidden");
  assert.equal(splitStepDetail(account.detail).summary, "Ο ιατρός ανοίγει λογαριασμό Cloudflare και σας προσκαλεί· εσείς δέχεστε την πρόσκληση.");
  assert.equal(splitStepDetail(domain.detail).summary, "Ο ιατρός αγοράζει τον τομέα στο όνομά του· εσείς του στέλνετε το μήνυμα.");
  // A step headed «Ο ιατρός» alone never opens with an order to the Owner.
  for (const step of steps.filter((one) => one.actor === "doctor" && !one.head)) {
    assert.doesNotMatch(splitStepDetail(step.detail).summary, /^(Στείλτε|Γράψτε|Πατήστε|Δώστε)/, step.id);
  }
  // The Owner's 2 minutes of the account step count in «Περίπου N λεπτά», though its actor is the Doctor.
  assert.equal(account.ownerMinutes, 2);
  assert.match(handoverSummary([account]), /Περίπου 2 λεπτά για τα δικά σας βήματα/);
  assert.doesNotMatch(handoverSummary([{ ...account, state: "done" }]), /Περίπου/);
  assert.equal(ENGLISH["Ο ιατρός και εσείς"], "The doctor and you");
});

test("UXF-21 fix M4: the first sentences are short, the vendor detail follows whole behind the fold, and every lead has its English", () => {
  const leads: Readonly<Record<string, string>> = {
    firstPublish: "Η «Πρώτη δημοσίευση…» δημοσιεύει τον ιστότοπο στον λογαριασμό του ιατρού (συνήθως 4–5 λεπτά).",
    indexing: "Όταν είναι έτοιμα ο τομέας και οι νομικές σελίδες, ανοίξτε τον ιστότοπο στις μηχανές αναζήτησης.",
    mail: "Αν ο ιατρός έχει ήδη email σε αυτόν τον τομέα, κρατήστε το πριν αλλάξουν οι nameservers.",
    guide: "Πατήστε «Εκτύπωση πακέτου παράδοσης…» και δώστε το πακέτο στον ιατρό.",
    accounts: "Γράψτε στους «Πελάτες» με ποιο email μπαίνει ο ιατρός σε κάθε λογαριασμό.",
    listings: "Στη συνάντηση παράδοσης ο ιατρός στήνει μαζί σας το Google Business Profile.",
  };
  const steps = handoverSteps(NEW_SITE);
  for (const [id, lead] of Object.entries(leads)) {
    const step = steps.find((one) => one.id === id)!;
    assert.equal(splitStepDetail(step.detail).summary, lead, id);
    assert.ok(typeof ENGLISH[lead] === "string" && ENGLISH[lead] !== lead, `${id}: English entry`);
    assert.ok(splitStepDetail(step.detail).rest.length > 0, `${id}: the detail follows`);
  }
  assert.doesNotMatch(splitStepDetail(steps.find((one) => one.id === "indexing")!.detail).summary, /στοιχεία επιχείρησης|νομικά στοιχεία/);
  const guide = steps.find((one) => one.id === "guide")!;
  assert.ok(guide.detail.includes("Γράψτε το email ή το τηλέφωνό σας στη γραμμή υποστήριξης πριν το δώσετε."), "M1: the guide step asks for the support line");
  assert.equal(ENGLISH["Γράψτε το email ή το τηλέφωνό σας στη γραμμή υποστήριξης πριν το δώσετε."], "Write your email or phone on the support line before you give it.");
});

test("UXF-21 fix L4: a short word before a full stop ends the sentence; a list number or an abbreviation does not", () => {
  assert.deepEqual(splitStepDetail("Δώστε το στον ιατρό σας. Μετά πατήστε Α."), { summary: "Δώστε το στον ιατρό σας.", rest: "Μετά πατήστε Α." });
  assert.deepEqual(splitStepDetail("Βρείτε το Account ID. Μετά το γράφετε."), { summary: "Βρείτε το Account ID.", rest: "Μετά το γράφετε." });
  assert.equal(splitStepDetail("Δείτε π.χ. το Α. Μετά.").summary, "Δείτε π.χ. το Α.");
  assert.equal(splitStepDetail("Δείτε e.g. το Β για κάτι. Μετά.").summary, "Δείτε e.g. το Β για κάτι.");
  assert.equal(splitStepDetail("Στο Cloudflare: 1. Ανοίξτε το. Μετά.").summary, "Στο Cloudflare: 1. Ανοίξτε το.");
});

const FOLD_STEP: HandoverStep = { id: "x", group: "now", title: "Δοκιμή", actor: "you", state: "needs_you", checked: false, detail: "Μία πρόταση μόνο.", minutes: 1 };

test("UXF-21 fix L5: a step with nothing to show behind the fold has no fold", () => {
  const render = (step: HandoverStep) => renderToStaticMarkup(createElement(StepRow, { step, slug: "dr-a", onCommand: () => {} }));
  assert.doesNotMatch(render(FOLD_STEP), /<details/, "not done, but nothing behind it");
  assert.match(render({ ...FOLD_STEP, technician: "npm run x" }), /<details/, "a technician's command is something");
  assert.match(render({ ...FOLD_STEP, message: { label: "Μήνυμα", text: "Γεια" } }), /<details/, "a message is something");
  assert.match(render({ ...FOLD_STEP, detail: "Μία. Δύο." }), /<details/, "the rest of the text is something");
});

test("UXF-21 fix L7: each fold is named after its step for a screen reader", () => {
  const step = handoverSteps(NEW_SITE).find((one) => one.id === "firstPublish")!;
  const markup = renderToStaticMarkup(createElement(StepRow, { step, slug: "dr-a", onCommand: () => {} }));
  assert.match(markup, /<summary[^>]*aria-label="Πρώτη δημοσίευση: βήματα αναλυτικά"[^>]*>Βήματα αναλυτικά<\/summary>/);
  assert.equal(ENGLISH["{step}: βήματα αναλυτικά"], "{step}: detailed steps");
});

test("UXF-21 fix L9: a step's own links stay outside the fold, next to its buttons", () => {
  const steps = handoverSteps({ ...NEW_SITE, clientId: 7 });
  const render = (id: string) => renderToStaticMarkup(createElement(StepRow, { step: steps.find((one) => one.id === id)!, slug: "dr-a", onCommand: () => {} }));
  const account = render("account");
  assert.ok(account.includes("Άνοιγμα σελίδας") && account.indexOf("Άνοιγμα σελίδας") < account.indexOf("<details"), "the page link is before the fold");
  const accounts = render("accounts");
  assert.ok(accounts.includes("Άνοιγμα στους «Πελάτες»") && accounts.indexOf("Άνοιγμα στους «Πελάτες»") < accounts.indexOf("<details"), "the Clients link is before the fold");
});

test("UXF-21 fix L6: on a touch screen the fold's summary is as tall as the other controls", () => {
  const source = readFileSync(new URL("../components/handover-dialog.tsx", import.meta.url), "utf8");
  assert.match(source, /@media \(pointer: coarse\) \{\s*\.cp-handover-link \{ min-height: 44px; \}\s*\.cp-handover-more > summary \{ min-height: 44px; \}/);
});

test("UXF-21 fix L2: the key-check comment sits on the key-check function, not on the print function", () => {
  const source = readFileSync(new URL("../components/sites-dashboard.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(source, /«Έλεγχος κλειδιών κατασκευής»[^\n]*\n[^\n]*\n[^\n]*\*\/\n  const checkBuildKeys/);
});

test("UXF2-B5-G (B5-21): a step's failed check shows its message inside its own row, focusable for the alert", () => {
  const step = handoverSteps(HANDED_OVER).find((one) => one.id === "indexing")!;
  const row = renderToStaticMarkup(createElement(StepRow, { step, slug: "dr-a", onCommand: () => {}, error: "Δεν έγινε η αποθήκευση." }));
  // No `role="alert"` (review F2): the focus move reads it, once.
  assert.match(row, /<p class="admin-dialog-error cp-handover-error" tabindex="-1">Δεν έγινε η αποθήκευση\.<\/p>/);
  assert.ok(row.indexOf("cp-handover-error") < row.lastIndexOf("</li>"), "inside the row");
  const clean = renderToStaticMarkup(createElement(StepRow, { step, slug: "dr-a", onCommand: () => {} }));
  assert.ok(!clean.includes("cp-handover-error"));
});

test("UXF2-B5-G (B5-22): on a phone the two pack buttons are one «Πακέτο παράδοσης» menu; the wide footer keeps its buttons", () => {
  const noop = () => undefined;
  const markup = renderToStaticMarkup(
    createElement(HandoverFooter, { provisioned: true, complete: false, packBusy: false, canHandOver: false, handOverBlocked: null, markRef: { current: null }, onPrint: noop, onText: noop, onHandOver: noop, onClose: noop }),
  );
  assert.match(markup, /class="cp-handover-pack-narrow"[\s\S]*aria-haspopup="menu"[\s\S]*Πακέτο παράδοσης/);
  assert.match(markup, /class="cp-handover-pack-wide"[\s\S]*Εκτύπωση πακέτου παράδοσης…[\s\S]*Λήψη ως αρχείο κειμένου \(\.txt\)/);
  assert.match(readFileSync(new URL("../components/handover-dialog.tsx", import.meta.url), "utf8"), /@media \(max-width: 767px\)[^}]*cp-handover-pack-wide/);
});

test("UXF2-B5-G review F4: while the pack is made the phone's menu button says so, as the wide print button does", () => {
  const noop = () => undefined;
  const markup = renderToStaticMarkup(
    createElement(HandoverFooter, { provisioned: true, complete: false, packBusy: true, canHandOver: false, handOverBlocked: null, markRef: { current: null }, onPrint: noop, onText: noop, onHandOver: noop, onClose: noop }),
  );
  const narrow = markup.slice(markup.indexOf('class="cp-handover-pack-narrow"'));
  assert.match(narrow, /<button[^>]*aria-label="Φτιάχνεται…"[^>]*aria-haspopup="menu"[^>]*>Φτιάχνεται… ▾<\/button>/);
  assert.match(markup, /class="cp-handover-pack-wide"[\s\S]*>Φτιάχνεται…<\/button>/);
});

test("UXF2-B5-G review F3: a row drawn again with its old error (its group opened again) leaves the focus where it is", () => {
  const source = readFileSync(new URL("../components/handover-dialog.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(source, /const seenError = useRef\(error\);/);
  assert.match(source, /if \(error && error !== seenError\.current\) errorRef\.current\?\.focus\(\);\n\s*seenError\.current = error;/);
});

test("UXF2-B8-C B8-04, B8-19, B8-20, B8-29: the guide shows no «online» or «επιχείρησης», one build time, one verb pair and the right case", () => {
  const steps = handoverSteps(NEW_SITE);
  for (const step of steps) {
    assert.doesNotMatch(step.title, /online|επιχείρησης/i, step.id);
    for (const text of [step.title, step.detail]) {
      assert.doesNotMatch(text, /≈|build cache|έλεγχος SEO|επιχείρησης/, step.id);
    }
  }
  const byId = Object.fromEntries(steps.map((step) => [step.id, step]));
  assert.equal(byId.legal.title, "Νομικά στοιχεία");
  assert.equal(byId.online.title, "Έλεγχος δημοσιευμένου ιστότοπου");
  assert.ok(byId.verify.detail.includes("αντί για 12 ελέγχους με το χέρι"), "the verify step: accusative «ελέγχους»");
  assert.ok(byId.firstPublish.detail.includes("συνήθως 4–5 λεπτά"));
  assert.match(byId.indexing.detail, /απενεργοποιήστε το «Εκτός μηχανών αναζήτησης»/);
  assert.match(byId.indexing.detail, /απενεργοποιεί το «Εκτός μηχανών αναζήτησης»/);
  assert.doesNotMatch(byId.indexing.detail, /κλείστε|κλείνει/);
});
