import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { bulkActivity, bulkCounts, bulkSiteLine, bulkStatusLine, bulkTally, bulkUpgradeButtonHint, BULK_SITE_STATES, COMPARING_LIVE_DETAIL, comparedReadyCount, type BulkRunView, type BulkSiteState, type BulkSiteView } from "./bulk-upgrade";

/**
 * «Αναβάθμιση όλων…» as the dialog words it (plan 40): one line per site and state, what the run does now, its tally.
 * The run itself is `publish/upgrade-queue.test.ts`.
 */

function site(state: BulkSiteState, detail = ""): BulkSiteView {
  return { slug: `dr-${state}`, displayName: "Δρ Α", state, detail };
}

function run(extra: Partial<BulkRunView>): BulkRunView {
  return { phase: "upgrading", paused: false, stopReason: "", firstWave: 3, working: false, sites: [], next: { kind: "none" }, ...extra };
}

test("one line per state, with the plan's summary or the reason the server gave", () => {
  const lines = Object.fromEntries(BULK_SITE_STATES.map((state) => [state, bulkSiteLine(site(state, "Δοκιμάστε ξανά."))]));
  assert.deepEqual(lines, {
    pending: "«Δρ Α»: δεν ελέγχθηκε ακόμη.",
    ready: "«Δρ Α»: θα αναβαθμιστεί. Δοκιμάστε ξανά.",
    up_to_date: "«Δρ Α»: είναι ήδη ενημερωμένος.",
    needs_you: "«Δρ Α»: χρειάζεται πρώτα κάτι από εσάς· αναβαθμίστε τον από το δικό του μενού.",
    needs_typed: "«Δρ Α»: χρειάζεται επιβεβαίωση· αναβαθμίστε τον από το δικό του μενού.",
    refused: "«Δρ Α»: απέτυχε. Δοκιμάστε ξανά.",
    differs: "«Δρ Α»: διαφέρει. Δοκιμάστε ξανά.",
    live_differs: "«Δρ Α»: διαφέρει ο δημοσιευμένος ιστότοπος. Δοκιμάστε ξανά.",
    building: "«Δρ Α»: αναβαθμίστηκε· κατασκευάζεται στο Cloudflare…",
    live: "«Δρ Α»: αναβαθμίστηκε και είναι δημοσιευμένος.",
    not_live: "«Δρ Α»: η νέα έκδοση δεν δημοσιεύτηκε. Δοκιμάστε ξανά.",
  });
  assert.equal(bulkSiteLine(site("ready")), "«Δρ Α»: θα αναβαθμιστεί.", "no trailing space without a summary");
});

test("RS-UPG-SAFE-m: each line with an upgrade says whether its pages will be, or were, compared", () => {
  const line = (state: BulkSiteState, compared: boolean, detail = "") => bulkSiteLine({ ...site(state, detail), compared });
  assert.equal(line("ready", true), "«Δρ Α»: θα αναβαθμιστεί. Θα συγκριθούν οι σελίδες του.");
  assert.equal(line("ready", false), "«Δρ Α»: θα αναβαθμιστεί. Χωρίς σύγκριση σελίδων.");
  assert.equal(line("building", true), "«Δρ Α»: αναβαθμίστηκε· κατασκευάζεται στο Cloudflare… Οι σελίδες του συγκρίθηκαν πριν από την αποστολή.");
  assert.equal(line("building", true, COMPARING_LIVE_DETAIL), "«Δρ Α»: δημοσιεύτηκε· η σύγκριση των δημοσιευμένων σελίδων του δεν έχει τελειώσει ακόμη.");
  assert.equal(line("live", true), "«Δρ Α»: αναβαθμίστηκε και είναι δημοσιευμένος. Οι σελίδες του συγκρίθηκαν πριν από την αποστολή και στον δημοσιευμένο ιστότοπο.");
  assert.equal(line("live", true, "Η σύγκριση δεν έγινε."), "«Δρ Α»: αναβαθμίστηκε και είναι δημοσιευμένος. Η σύγκριση δεν έγινε.");
  assert.equal(line("live", false), "«Δρ Α»: αναβαθμίστηκε και είναι δημοσιευμένος. Χωρίς σύγκριση σελίδων.");
  assert.equal(line("up_to_date", true), "«Δρ Α»: είναι ήδη ενημερωμένος.", "nothing to compare");
  assert.equal(comparedReadyCount([{ ...site("ready"), compared: true }, { ...site("ready"), compared: false }, { ...site("up_to_date"), compared: true }]), 1);
  assert.match(bulkActivity({ kind: "wait", reason: "live_compare", ms: 1000, count: 1 }), /^Συγκρίνονται οι δημοσιευμένες σελίδες/);
});

test("what the run does now: the site it checks or upgrades, or why it waits", () => {
  assert.equal(bulkActivity({ kind: "check", name: "Δρ Α" }), "Έλεγχος του «Δρ Α»· τίποτα δεν αλλάζει ακόμη…");
  assert.equal(bulkActivity({ kind: "upgrade", name: "Δρ Α" }), "Αναβαθμίζεται ο «Δρ Α»…");
  assert.equal(bulkActivity({ kind: "wait", reason: "pause", ms: 1000, count: 0 }), "Μικρή παύση πριν από τον επόμενο ιστότοπο…");
  assert.match(bulkActivity({ kind: "wait", reason: "first_wave", ms: 1000, count: 3 }), /^Η πρώτη ομάδα \(3 ιστότοποι\) κατασκευάζεται/);
  assert.equal(bulkActivity({ kind: "wait", reason: "builds", ms: 1000, count: 5 }), "Αναμονή: 5 ιστότοποι κατασκευάζονται στο Cloudflare…");
  assert.equal(bulkActivity({ kind: "none" }), "Γίνεται η αναβάθμιση…");
  // GitHub limited the requests (plan 45, A-08): the wait is said in whole minutes, at least one.
  assert.match(bulkActivity({ kind: "wait", reason: "rate_limit", ms: 9 * 60_000 + 1, count: 0 }), /όριο αιτημάτων.*σε περίπου 10 λεπτά/);
  assert.match(bulkActivity({ kind: "wait", reason: "rate_limit", ms: 5_000, count: 0 }), /σε λιγότερο από ένα λεπτό/);
});

test("the tally counts the check, then the upgrades; a stopped or ended run says so", () => {
  const sites = [site("pending"), site("ready"), site("building"), site("live"), site("live"), site("refused"), site("not_live"), site("up_to_date")];
  assert.deepEqual(bulkCounts(sites), { total: 8, checked: 7, ready: 1, building: 1, live: 2, failed: 2, differ: 0 });
  const differing = [...sites, site("differs"), site("live_differs")];
  assert.equal(bulkTally(run({ sites: differing })), "Δημοσιευμένοι: 2 · Κατασκευάζονται: 1 · Σε αναμονή: 1 · Απέτυχαν: 2 · Διαφέρουν: 2", "never counted as failed");
  assert.equal(bulkTally(run({ phase: "checking", sites })), "Ελέγχθηκαν 7 από 8.");
  assert.equal(bulkTally(run({ sites })), "Δημοσιευμένοι: 2 · Κατασκευάζονται: 1 · Σε αναμονή: 1 · Απέτυχαν: 2");
  assert.equal(bulkStatusLine(run({ paused: true, sites })), "Η αναβάθμιση σταμάτησε. Με τη «Συνέχεια» προχωρά από εκεί που έμεινε.");
  // The upgrade button no longer takes the focus when the check ends (UXF-22): the dialog names it, the tray title does not.
  assert.equal(bulkStatusLine(run({ phase: "ready", sites })), "Ο έλεγχος ολοκληρώθηκε· τίποτα δεν άλλαξε ακόμη.");
  assert.equal(bulkUpgradeButtonHint(1), "Για να προχωρήσετε, πατήστε «Αναβάθμιση 1 ιστότοπου».");
  assert.equal(bulkUpgradeButtonHint(3), "Για να προχωρήσετε, πατήστε «Αναβάθμιση 3 ιστότοπων».");
  assert.equal(bulkStatusLine(run({ phase: "ready", sites: [site("up_to_date")] })), "Ο έλεγχος ολοκληρώθηκε· τίποτα δεν άλλαξε ακόμη.");
  assert.equal(bulkStatusLine(run({ phase: "done", sites })), "Η αναβάθμιση ολοκληρώθηκε.");
  assert.equal(bulkStatusLine(run({ phase: "done" })), "Δεν υπάρχει δημοσιευμένος ιστότοπος για αναβάθμιση.");
});

test("a late answer never moves the focus onto the upgrade or resume button (UXF-22, R-149)", () => {
  const source = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components", "publish-upgrade-all-dialog.tsx"), "utf8");
  // Every button that changes something is the primary one; none of them carries the autofocus marker.
  const primaryButtons = source.split("<button").filter((chunk) => chunk.includes("admin-dialog-primary"));
  assert.equal(primaryButtons.length, 2, "«Συνέχεια» and the upgrade button");
  for (const chunk of primaryButtons) assert.ok(!chunk.slice(0, chunk.indexOf("</button>")).includes("AUTOFOCUS"), chunk.slice(0, 120));
});
