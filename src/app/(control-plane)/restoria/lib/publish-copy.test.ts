import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setUiLanguage } from "@/lib/ui-text";
import { BACKUP_SENTENCES } from "../publish/backup";
import { FIRST_BUILD_WARNING } from "../publish/provision";
import { DOMAIN_ACTIVE_SENTENCE } from "../publish/site-domain";
import { ATTACHED_PUSH_SENTENCE, BUILD_STARTS_SENTENCE, NEWEST_BACK_SENTENCE, REBUILD_STARTED_SENTENCE } from "../publish/site-publish";
import { UPGRADE_BUILD_WARNING } from "../publish/upgrade";
import type { SecretsStatus } from "../publish/secrets";
import { PUBLISH_BADGE_LABELS, PUBLISH_OPERATIONS, stepStateLabel, type OperationPlan, type PublishStatus, type StepReport } from "../publish/types";
import { deleteDialog } from "./dashboard-copy";
import { parseDeploy } from "./deploy-settings";
import {
  ATTACH_DESCRIPTION,
  BACKUP_STATUS_LABEL,
  BACKUP_STATUS_MENU_LABEL,
  backupLabel,
  FIRST_BUILD_TIME,
  LATER_BUILD_TIME,
  CHECK_NOW_LABEL,
  dashboardSettingsLine,
  DONE_BUILD_RUNNING_NOTICE,
  doneNotice,
  badgeAfter,
  editorPublishItems,
  FIRST_PUBLISH_LABEL,
  EVERY_PUBLISH_NEEDS_SETTINGS,
  provisionLabel,
  TEST_PUBLISH_COMMAND_LABEL,
  checkedNowNotice,
  noticeAfterCheckNow,
  GUESS_ONLINE_HINT,
  guessOnlineHint,
  guessOnlineLabel,
  localBadge,
  badgeText,
  NO_BACKUP,
  planSummary,
  initialAccount,
  provisionFormProblem,
  PUBLISH_LABEL,
  PUBLISH_MENU_LABELS,
  PUBLISHED_DELETE_NOTE,
  takeOfflineFirstNote,
  publishButtonLabel,
  publishMenuActions,
  publishMenuGroups,
  PUBLISH_MENU_PARTS,
  publishButtonState,
  DANGEROUS_PUBLISH_ACTIONS,
  NEEDS_SETTINGS_SHORT,
  RESTORE_FROM_GITHUB_LABEL,
  settingsFormFieldProblems,
  settingsStatusLine,
  SETTINGS_LABEL,
  statusLines,
  TEST_PUBLISH_HINT,
  TEST_PUBLISH_LABEL,
  TEST_STATUS_LINE,
  testBadgeLabel,
  needsTypedConfirmation,
  NEW_KEY_NOT_SAVED,
  typedConfirmationMatches,
  UNPUBLISHED_INFO,
  UPGRADE_ALL_LABEL,
  upgradeAllWarning,
  withPublishedNote,
  type SitePublishInfo,
} from "./publish-copy";
import { BACKUP_NOT_CONFIGURED_SENTENCE, backupStatusMessage, bulkUpgradable, domainFormProblem, offersStepByStep, upgradeCheckOf } from "./publish-copy";
import { buildingClockLine, buildStillRunning, canRetryBuild, clockText, elapsedRunLine, progressStepLine } from "./publish-copy";
import { DRY_RUN_SLOW_MS, dryRunLine, dryRunSlowNote, executeLabelFor, IMPORT_REMOTE_LABEL, planFocusTarget, planReadyAnnouncement, REBUILD_LABEL } from "./publish-copy";
import { PUBLISHED_NOW_LABEL, RETRY_READ_LABEL, rollbackVersionLines, statusReadFailedLine, statusRetrySeconds } from "./publish-copy";
import { CHECK_STATUS_LABEL, doctorKeyOpen, DOMAIN_FIELD_HINT, LOST_ANSWER_MESSAGE, operationErrorWords, provisionDescription, refusalNextStep } from "./publish-copy";
import { publishInfoOf, readPublishOverview, readSiteOverview } from "./publish-overview";
import { createSite, listSites, updateSiteDeploy } from "./sites";

/**
 * The publishing UI's words and decisions (plan 35, DESIGN §3 «Greek UI», §7 backup, WP7): the DESIGN strings
 * verbatim, what a card and the editor's Αρχείο menu offer for each state of a site, and the overview read from
 * `site.json` in a temp sites root (`RESTORIA_SITES_DIR`; never a real site).
 */

const NOW = Date.parse("2026-10-03T12:00:00.000Z");
const ACCOUNT = "c37183c7ff194115979e93e5b6228d1b";
const OWN = { readOnly: false, broken: null, revision: 5 };
const LINKED = { readOnly: true, broken: null, revision: 0 };
const BROKEN = { readOnly: false, broken: "Το αρχείο site.json είναι κατεστραμμένο.", revision: 0 };

const ONLINE: SitePublishInfo = {
  ...UNPUBLISHED_INFO,
  provisioned: true,
  accountId: ACCOUNT,
  url: "https://dr-a.example.workers.dev",
  repoUrl: "https://github.com/RestoriaTest03Oct/dr-a",
  publishedRevision: 5,
  lastBackupAt: new Date(NOW - 7 * 60_000).toISOString(),
  backupProblem: null,
};

test("the DESIGN §3/§7 labels are verbatim", () => {
  assert.equal(PUBLISH_LABEL, "Δημοσίευση");
  assert.equal(FIRST_PUBLISH_LABEL, "Πρώτη δημοσίευση…");
  assert.equal(SETTINGS_LABEL, "Ρυθμίσεις δημοσίευσης…");
  assert.equal(UPGRADE_ALL_LABEL, "Αναβάθμιση όλων…");
  assert.equal(RESTORE_FROM_GITHUB_LABEL, "Επαναφορά από GitHub…");
  assert.deepEqual(Object.values(PUBLISH_MENU_LABELS), [
    "Κατάσταση δημοσίευσης…",
    "Επαναφορά έκδοσης…",
    "Επαναφορά προηγούμενης μηχανής…",
    "Απόκρυψη από το κοινό…",
    "Επανεμφάνιση στο κοινό…",
    "Αναβάθμιση μηχανής…",
    "Πρόσκληση συνεργατών…",
    "Επισκευή δημοσίευσης…",
    "Σύνδεση τομέα…",
    "Κλειδί Brevo…",
    "Προβολή δημοσιευμένου ιστότοπου",
    "Προβολή αποθετηρίου στο GitHub",
    "Αρχείο ενεργειών…",
    "Οδηγός παράδοσης…",
  ]);
  assert.equal(PUBLISHED_DELETE_NOTE, "Ο ιστότοπος παραμένει δημοσιευμένος· διαγράφεται μόνο το αντίγραφο σε αυτόν τον υπολογιστή.");
});

test("UXF3-C14-Q (C1-03): the two menu items that open a tab say «Προβολή», not «Άνοιγμα», and carry no «…»", () => {
  assert.ok(PUBLISH_MENU_LABELS.openSite.startsWith("Προβολή"), PUBLISH_MENU_LABELS.openSite);
  assert.ok(PUBLISH_MENU_LABELS.openRepo.startsWith("Προβολή"), PUBLISH_MENU_LABELS.openRepo);
  assert.ok(!PUBLISH_MENU_LABELS.openSite.endsWith("…") && !PUBLISH_MENU_LABELS.openRepo.endsWith("…"), "they open a tab, not a dialog");
});

test("a card's button and menu follow the site's state; a linked or broken site offers no publishing", () => {
  assert.equal(publishButtonLabel(OWN, UNPUBLISHED_INFO), "Πρώτη δημοσίευση…");
  assert.equal(publishButtonLabel(OWN, ONLINE), "Δημοσίευση");
  assert.equal(publishButtonLabel(OWN, { ...ONLINE, offline: true }), null, "publishing is refused while offline");
  assert.equal(publishButtonLabel(LINKED, ONLINE), null);
  assert.equal(publishButtonLabel(BROKEN, ONLINE), null);

  assert.deepEqual(publishMenuActions(OWN, UNPUBLISHED_INFO), ["handover", "audit"]);
  assert.deepEqual(publishMenuActions(OWN, { ...UNPUBLISHED_INFO, repoUrl: ONLINE.repoUrl }), ["handover", "openRepo", "audit"], "a backed-up site has its repository");
  assert.deepEqual(publishMenuActions(OWN, ONLINE), [
    "status",
    "rollback",
    "offline",
    "upgrade",
    "invite",
    "provision",
    "domain",
    "brevoKey",
    "openSite",
    "openRepo",
    "handover",
    "audit",
  ]);
  const offline = publishMenuActions(OWN, { ...ONLINE, offline: true });
  assert.ok(offline.includes("online") && !offline.includes("rollback") && !offline.includes("openSite"));
  assert.ok(offline.indexOf("offline") > offline.indexOf("online"), "«Απόκρυψη από το κοινό…» stays, after «Επανεμφάνιση στο κοινό…», to close a site found reachable");
  assert.deepEqual(publishMenuActions(LINKED, ONLINE), []);
  assert.deepEqual(publishMenuActions(BROKEN, ONLINE), []);
});

test("CP-PUBLISH-04: «Βήμα-βήμα» is offered only for the operations that stop after one step (first publish, offline/online)", () => {
  const offered = PUBLISH_OPERATIONS.filter((operation) => offersStepByStep(operation));
  assert.deepEqual(offered, ["provision", "offline"], "publish, domain, upgrade, rollback and the rest run every step, so they must not show a checkbox that does nothing");
});

test("CP-PUBLISH-03: «Σύνδεση τομέα…» is not offered while the site is offline, attached or not (it would attach the domain again)", () => {
  assert.ok(publishMenuActions(OWN, ONLINE).includes("domain"));
  assert.ok(!publishMenuActions(OWN, { ...ONLINE, offline: true }).includes("domain"));
  const attached = { ...ONLINE, attached: true };
  assert.ok(publishMenuActions(OWN, attached).includes("domain"));
  assert.ok(!publishMenuActions(OWN, { ...attached, offline: true }).includes("domain"));
});

test("the local badge: «Μόνο στον υπολογιστή», «Κρυφός από το κοινό», «Μη δημοσιευμένες αλλαγές», else «Δημοσιευμένος»", () => {
  assert.equal(localBadge(OWN, UNPUBLISHED_INFO), "local_only");
  assert.equal(localBadge(OWN, { ...ONLINE, offline: true }), "offline");
  assert.equal(localBadge({ ...OWN, revision: 6 }, ONLINE), "unpublished_changes");
  assert.equal(localBadge(OWN, { ...ONLINE, publishedRevision: null }), "unpublished_changes");
  assert.equal(localBadge(OWN, ONLINE), "online");
  assert.equal(localBadge(LINKED, ONLINE), null);
});

test("UXF-24: the local «Online» is a guess and says so in words, with the time of the last publish it comes from", () => {
  const published = { ...ONLINE, lastPublishedAt: new Date(NOW - 3 * 60 * 60_000).toISOString() };
  // UXF2-B5-B (B5-02): the time is the publish's, so the word is «δημοσιεύτηκε», never «έλεγχος».
  assert.equal(guessOnlineLabel(published, NOW), "Δημοσιευμένος πριν από 3 ώρες");
  assert.ok(guessOnlineLabel(published, NOW).includes("Δημοσιευμένος πριν από") && !guessOnlineLabel(published, NOW).includes("έλεγχος"));
  assert.equal(guessOnlineLabel(ONLINE, NOW), "Δημοσιευμένος (δεν έχει ελεγχθεί)", "a publish this editor never recorded has no time to name");
  assert.equal(guessOnlineLabel(published, null), "Δημοσιευμένος (από την τελευταία δημοσίευση)", "a place that has no clock names the source only");
  assert.match(GUESS_ONLINE_HINT, /τελευταία δημοσίευση/);
  assert.equal(CHECK_NOW_LABEL, "Έλεγχος τώρα");
  // UXF-24 review L2: the tooltip names the button only where the button is.
  assert.ok(!guessOnlineHint(false).includes("Έλεγχος τώρα"), "a chip with no button does not send the reader to one");
  assert.ok(guessOnlineHint(true).endsWith("Πατήστε «Έλεγχος τώρα»."));
  assert.equal(checkedNowNotice("Ιατρείο Α", "online"), "Κατάσταση του «Ιατρείο Α»: Δημοσιευμένος");
  assert.equal(checkedNowNotice("Ιατρείο Α", "building"), "Κατάσταση του «Ιατρείο Α»: Κατασκευάζεται…");
  // A checked «Online» (its ✓ is the chip's icon, UXF2-B5-B) and every other badge keep their words.
  assert.equal(badgeText("online", true, published, NOW), "Δημοσιευμένος");
  assert.equal(badgeText("online", false, published, NOW), "Δημοσιευμένος πριν από 3 ώρες");
  assert.equal(badgeText("local_only", false, published, NOW), "Μόνο στον υπολογιστή");
});

test("a finished operation says it is done only when no step failed or waits for the operator", () => {
  assert.equal(doneNotice([{ state: "done" }, { state: "exists" }]), "Ολοκληρώθηκε.");
  assert.equal(doneNotice([{ state: "done" }, { state: "running" }]), DONE_BUILD_RUNNING_NOTICE);
  assert.match(doneNotice([{ state: "done" }, { state: "failed" }]), /απέτυχαν/);
  assert.match(doneNotice([{ state: "done" }, { state: "needs_you" }, { state: "skipped" }]), /χρειάζεται εσάς/);
});

test("after an operation the card says what it left: an older version after a rollback, «Κατασκευάζεται…» after a publish", () => {
  const step = (id: string, state: StepReport["state"]): StepReport => ({ id, title: id, state });
  assert.equal(badgeAfter({ operation: "rollback", steps: [step("R1", "done")] }), "older_version_online");
  assert.equal(badgeAfter({ operation: "publish", steps: [step("U2", "done"), step("U3", "running")] }), "building");
  assert.equal(badgeAfter({ operation: "publish", steps: [step("U3", "skipped")] }), null, "nothing sent, nothing built");
  assert.equal(badgeAfter({ operation: "publish", steps: [step("I1", "done")], imported: true }), null);
  assert.equal(badgeAfter({ operation: "offline", steps: [step("O1", "done")] }), null);
});

test("the backup line says «πριν από N λεπτά», hours, days, or «Χωρίς αντίγραφο ασφαλείας»", () => {
  const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
  assert.equal(backupLabel(null, NOW), "Χωρίς αντίγραφο ασφαλείας");
  assert.equal(backupLabel("not a date", NOW), NO_BACKUP);
  assert.equal(backupLabel(ago(0), NOW), "Αντίγραφο ασφαλείας: πριν από 1 λεπτό");
  assert.equal(backupLabel(ago(7), NOW), "Αντίγραφο ασφαλείας: πριν από 7 λεπτά");
  assert.equal(backupLabel(ago(60), NOW), "Αντίγραφο ασφαλείας: πριν από 1 ώρα");
  assert.equal(backupLabel(ago(5 * 60), NOW), "Αντίγραφο ασφαλείας: πριν από 5 ώρες");
  assert.equal(backupLabel(ago(24 * 60), NOW), "Αντίγραφο ασφαλείας: πριν από 1 ημέρα");
  assert.equal(backupLabel(ago(3 * 24 * 60), NOW), "Αντίγραφο ασφαλείας: πριν από 3 ημέρες");
});

test("the settings line is «Αποθηκεύτηκε · ελέγχθηκε … · λογαριασμοί: N» and the form asks for what is missing", () => {
  const none: SecretsStatus = { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null };
  const saved: SecretsStatus = { configured: true, githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s", checkedAt: "2026-10-03T10:00:00.000Z", accountCount: 2 };
  assert.match(settingsStatusLine(none), /^Δεν έχουν αποθηκευτεί/);
  assert.match(settingsStatusLine(saved), /^Αποθηκεύτηκε · ελέγχθηκε .+ · λογαριασμοί: 2$/);
  assert.equal(settingsStatusLine({ ...saved, checkedAt: null }), "Αποθηκεύτηκε · δεν έχει ελεγχθεί ακόμη");
  // The dashboard: a singular subject for «Αποθηκεύτηκε», and the unsaved sentence once, not after «Ρυθμίσεις…:».
  assert.match(dashboardSettingsLine(saved), /^Κλειδί Cloudflare: Αποθηκεύτηκε · ελέγχθηκε /);
  const unsaved = dashboardSettingsLine({ ...saved, configured: false });
  assert.equal(unsaved, settingsStatusLine({ ...saved, configured: false }));
  assert.equal(unsaved.match(/ρυθμίσεις δημοσίευσης/gi)?.length, 1);

  const typed = { token: "", githubOrg: "RestoriaTest03Oct", githubLogin: "s070s" };
  // Each problem names its field, so the dialog says it under that field and moves the focus there.
  assert.deepEqual(settingsFormFieldProblems(typed, false)[0]?.field, "cloudflareApiToken");
  assert.match(settingsFormFieldProblems(typed, false)[0]?.message ?? "", /κλειδί Cloudflare/);
  assert.deepEqual(settingsFormFieldProblems(typed, true), [], "an empty key keeps the stored one");
  assert.equal(settingsFormFieldProblems({ ...typed, githubOrg: " " }, true)[0]?.field, "githubOrg");
  assert.match(settingsFormFieldProblems({ ...typed, githubOrg: " " }, true)[0]?.message ?? "", /οργανισμού GitHub/);
  assert.equal(settingsFormFieldProblems({ ...typed, githubLogin: "" }, true)[0]?.field, "expectedGithubLogin");
  assert.match(settingsFormFieldProblems({ ...typed, githubLogin: "" }, true)[0]?.message ?? "", /λογαριασμού GitHub/);
  // The provisioning form refuses, before it leaves, what the route would refuse, naming the field.
  const account = "a".repeat(32);
  assert.equal(provisionFormProblem("")?.field, "accountId");
  assert.equal(provisionFormProblem("a".repeat(31))?.field, "accountId", "one character missing");
  assert.equal(provisionFormProblem(` ${account.toUpperCase()} `), null, "the route trims and lower-cases it too");
  // UXF3-R C3-07: the first account of several is never chosen for the Owner; one account, or the preset's, is.
  const choice = (id: string) => ({ id, name: id });
  assert.equal(initialAccount(null, [choice("a".repeat(32)), choice("b".repeat(32))]), "", "two accounts, no suggestion: empty");
  assert.equal(initialAccount(null, [choice("a".repeat(32))]), "a".repeat(32), "one account: its id");
  assert.equal(initialAccount("b".repeat(32), [choice("a".repeat(32)), choice("b".repeat(32))]), "b".repeat(32), "the suggested account wins");
  assert.equal(initialAccount(null, []), "");

  // After a refused new key, an empty field would only check the old key again: it must be pasted again.
  assert.deepEqual(settingsFormFieldProblems(typed, true, true), [{ field: "cloudflareApiToken", message: NEW_KEY_NOT_SAVED }]);
  assert.deepEqual(settingsFormFieldProblems({ ...typed, token: "new-key" }, true, true), []);
});

test("the editor's Αρχείο items: the first publish until set up, all disabled on a linked folder", () => {
  const labels = (items: ReturnType<typeof editorPublishItems>) => items.map((item) => `${item.label}${item.disabled ? " (off)" : ""}`);
  assert.deepEqual(labels(editorPublishItems(false, UNPUBLISHED_INFO)), [
    "Πρώτη δημοσίευση…",
    "Κατάσταση δημοσίευσης… (off)",
    "Επαναφορά έκδοσης… (off)",
    "Απόκρυψη από το κοινό… (off)",
  ]);
  assert.deepEqual(labels(editorPublishItems(false, ONLINE)), ["Δημοσίευση", "Κατάσταση δημοσίευσης…", "Επαναφορά έκδοσης…", "Απόκρυψη από το κοινό…"]);
  assert.deepEqual(labels(editorPublishItems(false, { ...ONLINE, offline: true })), [
    "Δημοσίευση (off)",
    "Κατάσταση δημοσίευσης…",
    "Επαναφορά έκδοσης… (off)",
    "Επανεμφάνιση στο κοινό…",
  ]);
  assert.ok(editorPublishItems(true, ONLINE).every((item) => item.disabled), "a linked folder is never published from here");
});

function step(id: string, state: StepReport["state"], destructive = false): StepReport {
  return { id, title: `Βήμα ${id}`, state, ...(destructive ? { destructive } : {}) };
}

test("a plan says what its confirm button would do, and asks for the folder name when a step is destructive", () => {
  const plan = (steps: StepReport[]): Pick<OperationPlan, "steps"> => ({ steps });
  assert.match(planSummary(plan([step("P1", "exists"), step("P2", "will_create"), step("P3", "will_create")]), "Δημοσίευση"), /θα γίνουν 2 βήματα\. Τίποτα δεν έχει αλλάξει ακόμη\.$/);
  assert.equal(planSummary(plan([step("P1", "will_create")]), "Δημοσίευση"), "Με τη «Δημοσίευση» θα γίνει 1 βήμα. Τίποτα δεν έχει αλλάξει ακόμη.");
  // The article follows the label's first letter (final ν): «τη» before Δ Σ Λ Ν, «την» before a vowel or κ π τ ξ ψ γκ μπ ντ τσ τζ.
  for (const label of ["Σύνδεση", "Λήψη αλλαγών", "Νέα κατασκευή", "Δημοσίευση", "Βοήθεια", "Γραφή"]) {
    assert.equal(planSummary(plan([step("P1", "will_create")]), label), `Με τη «${label}» θα γίνει 1 βήμα. Τίποτα δεν έχει αλλάξει ακόμη.`);
  }
  for (const label of ["Ανάκτηση", "Έναρξη", "Κατασκευή", "Πρόσβαση", "Τέλος", "Γκρέμισμα", "Μπλοκάρισμα", "Ντουλάπα", "Τσέκ", "Τζάμι"]) {
    assert.equal(planSummary(plan([step("P1", "will_create")]), label), `Με την «${label}» θα γίνει 1 βήμα. Τίποτα δεν έχει αλλάξει ακόμη.`);
  }
  // The sentence names the button the dialog shows (rollback's is «Επαναφορά»).
  assert.equal(planSummary(plan([step("R1", "will_create")]), "Επαναφορά"), "Με την «Επαναφορά» θα γίνει 1 βήμα. Τίποτα δεν έχει αλλάξει ακόμη.");  assert.match(planSummary(plan([step("H", "needs_you")]), "Δημοσίευση"), /«Έλεγχος ξανά»/);
  assert.match(planSummary(plan([step("P1", "exists")]), "Δημοσίευση"), /δεν υπάρχει κάτι να γίνει/);
  assert.equal(needsTypedConfirmation(plan([step("O2", "will_create", true)])), true);
  assert.equal(needsTypedConfirmation(plan([step("O2", "will_create")])), false);
  assert.equal(typedConfirmationMatches("  dr-a ", "dr-a"), true);
  assert.equal(typedConfirmationMatches("Dr-A", "dr-a"), false);
});

test("the status lines name the live and published commits, the revisions, a failure and the check time", () => {
  const status: PublishStatus = {
    slug: "dr-a",
    badge: "failed",
    url: "https://dr-a.example.workers.dev",
    liveSha: "0123456789abcdef",
    publishedSha: "fedcba9876543210",
    revision: 6,
    publishedRevision: 5,
    building: true,
    failure: "Η τελευταία κατασκευή απέτυχε.",
    build: null,
    checkedAt: "2026-10-03T12:00:00.000Z",
  };
  // Changed for UXF2-B5-B (B5-03): the commits and revisions moved to `technical`; the lead line says what visitors see.
  const { lines, technical } = statusLines(status);
  assert.ok(lines.includes("Διεύθυνση: https://dr-a.example.workers.dev"));
  assert.ok(technical.includes("Δημοσιευμένη έκδοση: 0123456."));
  assert.ok(technical.includes("Τελευταία δημοσίευση από εδώ: fedcba9."));
  assert.ok(technical.includes("Τοπική αναθεώρηση 6· δημοσιευμένη αναθεώρηση 5."));
  assert.ok(lines.some((line) => line.includes("κάθε 10 δευτερόλεπτα")));
  assert.ok(lines.includes("Η τελευταία κατασκευή απέτυχε."));
  // «… 3:00 μ.μ.» already ends with a full stop: the «Ελέγχθηκε» sentence adds no second one.
  assert.ok(lines.some((line) => line.startsWith("Ελέγχθηκε ")));
  assert.ok(lines.every((line) => !line.endsWith("..")));
  const quietStatus = statusLines({ ...status, liveSha: null, publishedSha: null, publishedRevision: null, building: false, failure: null });
  assert.ok(quietStatus.lines.includes("Ο δημοσιευμένος ιστότοπος δεν απάντησε με την έκδοσή του."), "no commit to name: the sentence stays in the lines");
  assert.ok(quietStatus.technical.includes("Τοπική αναθεώρηση 6· δεν έχει δημοσιευτεί ακόμη."));
  // An offline site is never asked, so nothing «did not answer».
  const offline = statusLines({ ...status, badge: "offline", liveSha: null, building: false, failure: null }).lines;
  assert.ok(offline.includes("Ο ιστότοπος είναι κρυφός από το κοινό, οπότε δεν ελέγχθηκε ποια έκδοση δείχνει."));
  assert.ok(!offline.some((line) => line.includes("δεν απάντησε")));
});

test("a step's state reads «θα δημιουργηθεί» / «υπάρχει ήδη» only where provisioning creates something", () => {
  assert.equal(stepStateLabel("will_create", "provision"), "θα δημιουργηθεί");
  assert.equal(stepStateLabel("exists", "provision"), "υπάρχει ήδη");
  for (const operation of ["publish", "offline", "rollback", "upgrade", null] as const) {
    assert.equal(stepStateLabel("will_create", operation), "θα γίνει");
    assert.equal(stepStateLabel("exists", operation), "έχει ήδη γίνει");
    assert.equal(stepStateLabel("needs_you", operation), "χρειάζεται εσάς");
  }
});

test("the bulk upgrade warns about the order, the stop by itself and the build time", () => {
  // Changed on purpose (plan 40): the run goes in waves and stops by itself; the site lines moved to `bulk-upgrade.ts`.
  assert.match(upgradeAllWarning(5), /^Θα αναβαθμιστούν 5 ιστότοποι, ένας κάθε φορά με μικρή παύση ανάμεσα\. Πρώτα οι 3·/);
  assert.match(upgradeAllWarning(5), /σταματά μόνη της\. .*συνήθως 2–3 λεπτά/);
  assert.match(upgradeAllWarning(3), /^Θα αναβαθμιστούν 3 ιστότοποι, ένας κάθε φορά με μικρή παύση ανάμεσα\. Θα συγκριθούν οι σελίδες και των 3 ιστότοπων/, "no first wave to name");
  assert.match(upgradeAllWarning(100, 7), /Θα συγκριθούν οι σελίδες σε 7 από τους 100 ιστότοπους \(δείγμα: .*οι υπόλοιποι αναβαθμίζονται χωρίς σύγκριση\./);
  assert.match(upgradeAllWarning(100, 7), /αν βρεθεί διαφορά, η αναβάθμιση σταματά για να τη δείτε\./);
  assert.match(upgradeAllWarning(1), /Οι σελίδες του θα συγκριθούν πριν σταλεί\./);
  assert.match(upgradeAllWarning(1), /1 ιστότοπος/);
});

test("«Αναβάθμιση όλων…» goes through the sites set up here, never an attached or a read-only one", () => {
  const info = (extra: Partial<SitePublishInfo>): SitePublishInfo => ({ ...UNPUBLISHED_INFO, ...extra });
  assert.equal(bulkUpgradable(OWN, info({ provisioned: true })), true);
  assert.equal(bulkUpgradable(OWN, info({ provisioned: false })), false);
  assert.equal(bulkUpgradable(OWN, info({ provisioned: true, attached: true })), false, "its own menu, after its own plan");
  assert.equal(bulkUpgradable({ ...OWN, readOnly: true }, info({ provisioned: true })), false);
  assert.equal(bulkUpgradable(OWN, undefined), false);
});

test("deleting a published site says first that it stays online", () => {
  const plain = deleteDialog({ displayName: "Ιατρείο Α", slug: "dr-a" });
  const published = withPublishedNote(plain, true);
  assert.equal(published.message, `${PUBLISHED_DELETE_NOTE} ${takeOfflineFirstNote()} ${String(plain.message)}`);
  assert.equal(published.confirmLabel, plain.confirmLabel, "the rest of the dialog is unchanged");
  assert.equal(withPublishedNote(plain, false), plain);
});

function workspace(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-publish-ui-"));
  const previous = { sites: process.env.RESTORIA_SITES_DIR, secrets: process.env.RESTORIA_SECRETS_FILE };
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  process.env.RESTORIA_SECRETS_FILE = join(base, "secrets.json");
  t.after(() => {
    for (const [key, value] of [["RESTORIA_SITES_DIR", previous.sites], ["RESTORIA_SECRETS_FILE", previous.secrets]] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(base, { recursive: true, force: true });
  });
}

test("the overview reads each site's deploy block from disk: never set up, backed up, published", async (t) => {
  workspace(t);
  for (const slug of ["dr-a", "dr-b", "dr-c"]) createSite({ slug, displayName: slug, source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy("dr-b", { github: { repo: "RestoriaTest03Oct/dr-b", lastBackupAt: "2026-10-03T11:53:00.000Z" } });
  updateSiteDeploy("dr-c", {
    github: { repo: "RestoriaTest03Oct/dr-c", publishedRevision: 1, lastPublishedSha: "c".repeat(40) },
    cloudflare: { accountId: ACCOUNT, workerName: "dr-c", buildTriggerId: "trigger-c" },
    url: "https://dr-c.example.workers.dev",
  });

  const overview = await readPublishOverview(listSites());
  assert.equal(overview.settings.configured, false);
  assert.deepEqual(overview.sites["dr-a"], UNPUBLISHED_INFO);
  assert.deepEqual(overview.sites["dr-b"], { ...UNPUBLISHED_INFO, repoUrl: "https://github.com/RestoriaTest03Oct/dr-b", lastBackupAt: "2026-10-03T11:53:00.000Z" });
  assert.deepEqual(overview.sites["dr-c"], {
    ...UNPUBLISHED_INFO,
    provisioned: true,
    accountId: ACCOUNT,
    url: "https://dr-c.example.workers.dev",
    repoUrl: "https://github.com/RestoriaTest03Oct/dr-c",
    publishedRevision: 1,
    // «Πελάτες» (plan 39 task 6) shows the Worker; the block records no publish time here, so none is listed.
    workerName: "dr-c",
  });
  // After an action the route reads site.json alone: the same overview, even when a document no longer parses.
  // The free disk space is read live, so other programs can change it between the two reads: it is not compared.
  assert.deepEqual({ ...(await readPublishOverview()), disk: overview.disk }, overview);
  writeFileSync(join(process.env.RESTORIA_SITES_DIR ?? "", "dr-c", "content", "content.json"), "{ not json");
  assert.deepEqual((await readPublishOverview()).sites["dr-c"], overview.sites["dr-c"]);
  // An account chosen but no Worker yet: not set up (the same rule as the operations' `requireProvisioned`).
  assert.equal(publishInfoOf({ ...emptyDeploy(), github: { repo: "o/r" }, cloudflare: { accountId: ACCOUNT } }).provisioned, false);
  // A first publish stopped after P1 (Worker name) or P5 (trigger) is not set up either: «Πρώτη δημοσίευση…» stays.
  const stopped = { ...emptyDeploy(), github: { repo: "o/r" }, cloudflare: { accountId: ACCOUNT, workerName: "r", buildTriggerId: "t" } };
  assert.equal(publishInfoOf(stopped).provisioned, false);
  assert.equal(publishInfoOf({ ...stopped, github: { repo: "o/r", lastPublishedSha: "a".repeat(40) }, url: "https://r.x.workers.dev" }).provisioned, true);
  // An older block's retired mode is read as an operator one (plan 62).
  const ownerEditing = parseDeploy({ mode: "owner-editing" });
  assert.ok(ownerEditing);
  assert.equal("ownerEditing" in publishInfoOf(ownerEditing), false, "owner editing is gone (plan 62)");
  // «Προβολή δημοσιευμένου ιστότοπου» opens the connected domain once there is one: workers.dev is turned off then (A8).
  assert.equal(publishInfoOf({ ...stopped, url: "https://r.x.workers.dev", domain: "r.gr" }).url, "https://r.gr");
  assert.equal(publishInfoOf({ ...stopped, url: "https://r.x.workers.dev" }).url, "https://r.x.workers.dev");
  assert.equal(publishInfoOf(stopped).url, null);
  // A test publish is remembered (`deploy.test`) until a normal one clears it.
  updateSiteDeploy("dr-c", { test: true });
  assert.equal((await readPublishOverview()).sites["dr-c"].test, true);
  updateSiteDeploy("dr-c", { test: false });
  assert.equal((await readPublishOverview()).sites["dr-c"].test, false);
});

test("«Δοκιμαστική δημοσίευση»: the choice's words, the card's badge and the status line", () => {
  assert.equal(TEST_PUBLISH_LABEL, "Δοκιμαστική δημοσίευση");
  assert.equal(TEST_PUBLISH_HINT, "Για δοκιμές: τα στοιχεία του παραδείγματος δεν εμποδίζουν τη δημοσίευση· ο ιστότοπος ανοίγει σε όποιον έχει τη διεύθυνσή του, αλλά δεν εμφανίζεται στο Google.");
  assert.doesNotMatch(TEST_PUBLISH_HINT, /κρυφός/, "UXF3-O C3-20: a test site opens for anyone with its address");
  const local = { readOnly: false, broken: null };
  const published = { ...UNPUBLISHED_INFO, provisioned: true };
  assert.equal(testBadgeLabel(local, { ...published, test: true }), "Δοκιμαστική");
  assert.equal(testBadgeLabel(local, published), null, "a normal publish has no badge");
  assert.equal(testBadgeLabel(local, { ...UNPUBLISHED_INFO, test: true }), null, "not set up yet: nothing online to call a test");
  assert.equal(testBadgeLabel({ readOnly: true, broken: null }, { ...published, test: true }), null, "a linked site is never published from here");

  const status = {
    slug: "dr-a",
    badge: "online" as const,
    url: null,
    liveSha: null,
    publishedSha: null,
    revision: 2,
    publishedRevision: 2,
    building: false,
    failure: null,
    build: null,
    checkedAt: new Date(NOW).toISOString(),
  };
  assert.ok(statusLines({ ...status, test: true }).lines.includes(TEST_STATUS_LINE));
  assert.ok(!statusLines(status).lines.includes(TEST_STATUS_LINE));
  assert.match(TEST_STATUS_LINE, /^Δοκιμαστική/);
});

function emptyDeploy() {
  return { mode: "operator" as const, github: null, cloudflare: null, url: null, domain: null, offline: false, detachedDomains: [], test: false, changedAt: null };
}

test("«Αναβάθμιση όλων…»: what each site's plan means, and a hash only for a site the run would upgrade", () => {
  // Changed on purpose (plan 40): the run keeps the outcome and the summary; `bulkSiteLine` words the line.
  const step = (id: string, state: StepReport["state"], extra: Partial<StepReport> = {}): StepReport => ({ id, title: id, state, ...extra });
  const hash = "b".repeat(64);
  const ready = upgradeCheckOf({
    planHash: hash,
    steps: [step("U1", "exists"), step("U2", "will_create", { detail: "Η μηχανή του ιστότοπου είναι 3 αλλαγές πίσω.\n src/a.ts | 2 +-\n 1 file changed, 1 insertion(+), 1 deletion(-)" }), step("U3", "will_create")],
  });
  assert.deepEqual(ready, {
    state: "ready",
    summary: "Η μηχανή του ιστότοπου είναι 3 αλλαγές πίσω. 1 file changed, 1 insertion(+), 1 deletion(-)",
    planHash: hash,
  });
  assert.deepEqual(upgradeCheckOf({ planHash: hash, steps: [step("U1", "exists"), step("U2", "exists")] }), { state: "up_to_date", summary: "", planHash: null });
  assert.deepEqual(upgradeCheckOf({ planHash: hash, steps: [step("U1", "needs_you")] }), { state: "needs_you", summary: "", planHash: null });
  assert.deepEqual(upgradeCheckOf({ planHash: hash, steps: [step("U2", "will_create", { destructive: true })] }), { state: "needs_typed", summary: "", planHash: null });
});

test("the editor's backup item says when the last backup went out, and why the next one fails", () => {
  const at = new Date(NOW - 7 * 60_000).toISOString();
  const when = "Γίνεται αυτόματα λίγα λεπτά μετά από κάθε αποθήκευση και όταν κλείνετε τον επεξεργαστή.";
  assert.equal(backupStatusMessage({ lastBackupAt: at, backupProblem: null }, NOW, true), `Αντίγραφο ασφαλείας: πριν από 7 λεπτά. ${when}`);
  assert.equal(
    backupStatusMessage({ lastBackupAt: null, backupProblem: "Δεν υπάρχει πρόσβαση στο GitHub αυτή τη στιγμή." }, NOW, true),
    `Χωρίς αντίγραφο ασφαλείας. Δεν υπάρχει πρόσβαση στο GitHub αυτή τη στιγμή. ${when}`,
  );
});

test("AUD-09-d-001: with no settings the backup message says it is not set up, not that it happens by itself", () => {
  const automatic = "Γίνεται αυτόματα";
  const missing = backupStatusMessage({ lastBackupAt: null, backupProblem: null }, NOW, false);
  assert.ok(missing.startsWith("Χωρίς αντίγραφο ασφαλείας. "), missing);
  assert.ok(missing.endsWith(BACKUP_NOT_CONFIGURED_SENTENCE), missing);
  assert.ok(!missing.includes(automatic), missing);
  // The server names the missing settings as the backup's problem (re-audit of AUD-09-d-001): said once, and still not «Γίνεται αυτόματα».
  const named = backupStatusMessage({ lastBackupAt: null, backupProblem: BACKUP_NOT_CONFIGURED_SENTENCE }, NOW, false);
  assert.equal(named, `Χωρίς αντίγραφο ασφαλείας. ${BACKUP_NOT_CONFIGURED_SENTENCE}`);
  // Another problem keeps its own line and, with no settings, no promise either; configured settings keep today's sentence.
  assert.ok(!backupStatusMessage({ lastBackupAt: null, backupProblem: "X." }, NOW, false).includes(automatic));
  assert.ok(backupStatusMessage({ lastBackupAt: null, backupProblem: null }, NOW, true).includes(automatic));
});

test("UXF2-B5-E review: in English the backup message is English throughout, the server's problem included", async () => {
  const offline = BACKUP_SENTENCES.offline;
  await setUiLanguage("en");
  try {
    const message = backupStatusMessage({ lastBackupAt: null, backupProblem: offline }, NOW, true);
    assert.doesNotMatch(message, /[Α-Ωα-ωάέήίόύώ]/, message);
    assert.ok(message.startsWith("No backup. "), message);
  } finally {
    await setUiLanguage("el");
  }
});

test("the editor reads only its own site's publishing facts", async (t) => {
  workspace(t);
  for (const slug of ["dr-a", "dr-b"]) createSite({ slug, displayName: slug, source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy("dr-b", { github: { repo: "RestoriaTest03Oct/dr-b" } });
  const one = await readSiteOverview("dr-b");
  assert.deepEqual(Object.keys(one.sites), ["dr-b"]);
  assert.equal(one.sites["dr-b"].repoUrl, "https://github.com/RestoriaTest03Oct/dr-b");
  await assert.rejects(() => readSiteOverview("../dr-a"));
});

test("«Σύνδεση τομέα…»: the form refuses only what is plainly not a domain; the route checks the rest", () => {
  assert.equal(domainFormProblem("dr-onoma.gr"), null);
  assert.equal(domainFormProblem("https://www.dr-onoma.gr/"), null);
  assert.match(domainFormProblem("") ?? "", /π\.χ\. dr-onoma\.gr/);
  assert.notEqual(domainFormProblem("dr onoma.gr"), null);
  assert.notEqual(domainFormProblem("dronoma"), null);
});

test("«Νέα κατασκευή» is offered only for a failed or stopped build, or one Cloudflare never started (plan 62 item 20)", () => {
  const build = (state: "failed" | "cancelled" | "not_started" | "succeeded") => ({ id: null, state, startedAt: null });
  assert.equal(canRetryBuild({ badge: "failed", build: build("failed") }), true);
  assert.equal(canRetryBuild({ badge: "failed", build: build("cancelled") }), true);
  assert.equal(canRetryBuild({ badge: "failed", build: build("not_started") }), true);
  // A live site that does not answer is «failed» too, but building again would not help it.
  assert.equal(canRetryBuild({ badge: "failed", build: build("succeeded") }), false);
  assert.equal(canRetryBuild({ badge: "failed", build: null }), false);
  assert.equal(canRetryBuild({ badge: "online", build: build("failed") }), false);
});

test("the building clock and the run's progress: «Κατασκευάζεται… 2:10 (συνήθως 4–5 λεπτά)», «Βήμα 2 από 3 · …» (plan 62 item 14)", () => {
  assert.equal(clockText(130_000), "2:10");
  assert.equal(clockText(-5), "0:00");
  const startedAt = "2026-10-03T11:57:50.000Z";
  assert.equal(buildingClockLine({ building: true, build: { id: "b-1", state: "building", startedAt } }, NOW, true), "Κατασκευάζεται… 2:10 (συνήθως 4–5 λεπτά)");
  assert.equal(buildingClockLine({ building: true, build: { id: "b-1", state: "building", startedAt } }, NOW, false), "Κατασκευάζεται… 2:10 (συνήθως 2–3 λεπτά)", "UXF3-O C3-04: a later build says 2–3");
  assert.equal(buildingClockLine({ building: true, build: null }, NOW, true), "Κατασκευάζεται… (συνήθως 4–5 λεπτά)");
  assert.equal(buildingClockLine({ building: false, build: null }, NOW, true), null);

  const plan = { operation: "publish" as const, steps: [{ id: "U1", title: "Έλεγχος" }, { id: "U2", title: "Αποστολή" }, { id: "U3", title: "Κατασκευή" }] as StepReport[] };
  const since = Date.parse("2026-10-03T11:59:00.000Z");
  const entries = [
    { at: "2026-10-03T11:00:00.000Z", operation: "publish", step: "U3" },
    { at: "2026-10-03T11:59:10.000Z", operation: "publish", step: "U1" },
    { at: "2026-10-03T11:59:20.000Z", operation: "publish", step: "U2" },
    { at: "2026-10-03T11:59:30.000Z", operation: "publish" },
  ];
  assert.equal(progressStepLine(plan, entries, since), "Βήμα 2 από 3 · Αποστολή");
  assert.equal(progressStepLine(plan, entries.slice(0, 1), since), null, "an earlier run's line is not this run's");
  assert.equal(elapsedRunLine("provision", NOW - 42_000, NOW), "Πέρασαν 0:42 (συνήθως 1–3 λεπτά)");
});

test("a first publish whose build still runs hands over to «Κατάσταση δημοσίευσης…» (P7 running)", () => {
  const steps = (state: StepReport["state"]): StepReport[] => [{ id: "P7", title: "Κατασκευή", state }];
  assert.equal(buildStillRunning({ operation: "provision", steps: steps("running") }), true);
  assert.equal(buildStillRunning({ operation: "provision", steps: steps("done") }), false);
});

test("UXF-24 re-review N5: «Έλεγχος τώρα» keeps a running check's count or an «Επαναφορά» offer and says its answer by the hidden line instead", () => {
  const said = checkedNowNotice("Ιατρείο Α", "online");
  assert.deepEqual(noticeAfterCheckNow({ text: "x", checking: true } as { checking?: boolean }, said), { notice: null, spoken: said });
  assert.deepEqual(noticeAfterCheckNow({ undo: { entry: "e" } }, said), { notice: null, spoken: said });
  assert.deepEqual(noticeAfterCheckNow({}, said), { notice: { text: said }, spoken: null });
  assert.deepEqual(noticeAfterCheckNow(null, said), { notice: { text: said }, spoken: null });
});

// ---------------------------------------------------------------------------------------------------------
// UXF-22: the publish dialogs name the action

test("every confirming flow has its own button label, and none is «Εκτέλεση» (UXF-22, R-076)", () => {
  assert.deepEqual(
    {
      publish: executeLabelFor("publish"),
      firstPublish: executeLabelFor("firstPublish"),
      upgrade: executeLabelFor("upgrade"),
      rollback: executeLabelFor("rollback"),
      offline: executeLabelFor("offline"),
      online: executeLabelFor("online"),
    },
    { publish: "Δημοσίευση", firstPublish: "Δημοσίευση", upgrade: "Αναβάθμιση", rollback: "Επαναφορά", offline: "Απόκρυψη από το κοινό", online: "Επανεμφάνιση στο κοινό" },
  );
  const flows = ["publish", "firstPublish", "repair", "upgrade", "rollback", "offline", "online", "invite", "restoreBackup", "domain", "import", "rebuild"] as const;
  for (const flow of flows) {
    const label = executeLabelFor(flow);
    assert.ok(label.length > 0, flow);
    assert.notEqual(label, "Εκτέλεση", flow);
  }
  // The same words as the menu entries and buttons that start the flow (UXF-41's glossary).
  assert.equal(executeLabelFor("rebuild"), REBUILD_LABEL);
  assert.equal(executeLabelFor("import"), IMPORT_REMOTE_LABEL);
  assert.equal(executeLabelFor("offline"), PUBLISH_MENU_LABELS.offline.replace("…", ""));
  assert.equal(executeLabelFor("online"), PUBLISH_MENU_LABELS.online.replace("…", ""));
});

test("no sentence of the publish dialogs names a button «Εκτέλεση» that no dialog has any more (UXF-22)", () => {
  const root = join(process.cwd(), "src", "app", "(control-plane)", "restoria");
  const sources = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
  assert.ok(sources.length > 50, "the restoria sources were found");
  const offenders = sources.filter((file) => readFileSync(join(root, file), "utf8").includes("Εκτέλεση"));
  assert.deepEqual(offenders, []);
});

test("a disabled item of the editor's publish menu says why, as its second line (UXF-22, R-077)", () => {
  const reasons = (info: SitePublishInfo) => editorPublishItems(false, info).map((item) => (item.disabled ? (item.hint ?? "") : item.hint === undefined ? null : "enabled item with a hint"));
  assert.deepEqual(reasons(UNPUBLISHED_INFO), [null, "Χρειάζεται πρώτη δημοσίευση", "Χρειάζεται πρώτη δημοσίευση", "Χρειάζεται πρώτη δημοσίευση"]);
  assert.deepEqual(reasons(ONLINE), [null, null, null, null]);
  const offline = reasons({ ...ONLINE, offline: true });
  assert.equal(offline[0]?.startsWith("Ο ιστότοπος είναι κρυφός από το κοινό"), true);
  assert.equal(offline[1], null);
  assert.equal(offline[2], offline[0]);
  assert.equal(offline[3], null);
  const noCloudflare = editorPublishItems(false, { ...ONLINE, cloudflareProblem: "Το κλειδί δεν φτάνει στο Cloudflare." });
  assert.deepEqual(
    noCloudflare.map((item) => item.hint ?? null),
    [null, null, "Το κλειδί δεν φτάνει στο Cloudflare.", "Το κλειδί δεν φτάνει στο Cloudflare."],
  );
  const linked = editorPublishItems(true, ONLINE);
  assert.ok(linked.every((item) => item.disabled && Boolean(item.hint)), "every item of a linked folder says why");
});

test("a late plan puts the focus on «Άκυρο», never on the button that changes things (UXF-22, R-149)", () => {
  const plan = (steps: StepReport[]): Pick<OperationPlan, "steps"> => ({ steps });
  assert.equal(planFocusTarget(plan([step("P1", "will_create")])), "cancel");
  assert.equal(planFocusTarget(plan([step("P1", "exists")])), "cancel");
  // A destructive plan starts at the folder name to type, as before.
  assert.equal(planFocusTarget(plan([step("O2", "will_create", true)])), "typed");
  assert.equal(planReadyAnnouncement(plan([step("P1", "will_create")]), "Δημοσίευση"), "Το σχέδιο είναι έτοιμο. Για να προχωρήσετε, πατήστε «Δημοσίευση».");
  // A destructive plan has the focus on the folder name, so the announcement says to type it first.
  assert.equal(planReadyAnnouncement(plan([step("O2", "will_create", true)]), "Διαγραφή"), "Το σχέδιο είναι έτοιμο. Γράψτε το όνομα του φακέλου και πατήστε «Διαγραφή».");
  assert.equal(planReadyAnnouncement(plan([step("P1", "exists")]), "Δημοσίευση"), "");
});

test("the dry run shows its elapsed seconds, and after 20 s that it is slower than usual (UXF-22, R-150)", () => {
  assert.equal(dryRunLine(0), "Πέρασαν 0:00");
  assert.equal(dryRunLine(7_400), "Πέρασαν 0:07");
  assert.equal(DRY_RUN_SLOW_MS, 20_000);
  assert.equal(dryRunSlowNote(19_999), null);
  assert.equal(dryRunSlowNote(20_000), "Αργεί περισσότερο από συνήθως· συνεχίζει.");
});

test("a status that cannot be read is asked again after 5, 10 and then 30 seconds, and says so (UXF-23, R-074)", () => {
  assert.deepEqual([1, 2, 3, 4, 9].map(statusRetrySeconds), [5, 10, 30, 30, 30]);
  assert.equal(statusReadFailedLine(10), "Δεν ήταν δυνατή η ανάγνωση. Νέα προσπάθεια σε 10 δευτ.");
  assert.equal(RETRY_READ_LABEL, "Δοκιμή ξανά");
});

test("«ανανεώνεται μόνη της» is said only while the status really refreshes (UXF-23, R-074)", () => {
  const building: PublishStatus = {
    slug: "dr-a",
    badge: "building",
    url: null,
    liveSha: null,
    publishedSha: null,
    revision: 1,
    publishedRevision: 1,
    building: true,
    failure: null,
    build: null,
    checkedAt: "2026-10-03T12:00:00.000Z",
  };
  assert.ok(statusLines(building).lines.some((line) => line.includes("ανανεώνεται μόνη της")));
  assert.ok(!statusLines(building, { refreshing: false }).lines.some((line) => line.includes("ανανεώνεται μόνη της")));
});

test("the published version is named in one place, «Δημοσιευμένη τώρα» (UXF-23; UXF-42 renames it here)", () => {
  assert.equal(PUBLISHED_NOW_LABEL, "Δημοσιευμένη τώρα");
});

test("a rollback row says when, who published and what changed, the commit small (UXF-23, R-079)", () => {
  const version = { id: "v", number: 3, createdOn: "2026-10-03T12:00:00.000Z", sha: "0123456789abcdef", current: false, publishedBy: "s070s", changed: { groups: ["pages", "theme"], fields: 5 } };
  const lines = rollbackVersionLines(version);
  assert.match(lines.title, /^Έκδοση 3 · /);
  assert.equal(lines.detail, "Δημοσιεύτηκε από s070s · Αλλαγή: Σελίδες, Στυλ");
  assert.equal(lines.hash, "0123456");
  const unknown = rollbackVersionLines({ ...version, sha: null, publishedBy: null, changed: null });
  assert.equal(unknown.detail, null);
  assert.equal(unknown.hash, null);
});

test("UXF2-B12-F B1-07: a published site's menu has daily, rare and site-changing items apart; the changing ones are marked dangerous", () => {
  const groups = publishMenuGroups(OWN, ONLINE);
  assert.deepEqual(groups, [
    ["status", "openSite", "openRepo", "handover", "audit"],
    ["domain", "invite", "brevoKey", "upgrade", "provision"],
    ["rollback", "offline"],
  ]);
  assert.deepEqual([...groups.flat()].sort(), [...publishMenuActions(OWN, ONLINE)].sort(), "the groups hold exactly the flat menu's items");
  assert.deepEqual([...DANGEROUS_PUBLISH_ACTIONS], ["rollback", "engineRollback", "offline"]);
  assert.deepEqual(publishMenuGroups(OWN, { ...ONLINE, offline: true }).at(-1), ["online", "offline"], "a hidden site: «Επανεμφάνιση…» sits with the site-changing items, only «Απόκρυψη…» is dangerous");
  assert.deepEqual(publishMenuGroups(OWN, UNPUBLISHED_INFO), [["handover", "audit"]], "empty groups are left out");
  assert.deepEqual(publishMenuGroups(LINKED, ONLINE), []);
  // Review F6: every action is in exactly one part, so an action added later cannot silently drop out of the menu.
  const parted = PUBLISH_MENU_PARTS.flat();
  assert.deepEqual([...parted].sort(), Object.keys(PUBLISH_MENU_LABELS).sort());
  assert.equal(new Set(parted).size, parted.length, "no action in two parts");
});

test("UXF2-B12-F B1-26: without saved publish settings the row's publish button stays on, with the reason (AUD-09-a-007)", () => {
  assert.deepEqual(publishButtonState(OWN, UNPUBLISHED_INFO, false), { label: "Πρώτη δημοσίευση…", reason: "Πρώτα αποθηκεύστε τις ρυθμίσεις δημοσίευσης." });
  assert.deepEqual(publishButtonState(OWN, ONLINE, true), { label: "Δημοσίευση", reason: null });
  assert.equal(publishButtonState(OWN, { ...ONLINE, offline: true }, false), null, "no button while hidden, as before");
  assert.equal(publishButtonState(LINKED, ONLINE, false), null);
  assert.equal(NEEDS_SETTINGS_SHORT, "Χρειάζονται ρυθμίσεις");
});

const SEVEN_HEX_WORD = /[0-9a-f]{7}/;
const SAMPLE_STATUS: PublishStatus = {
  slug: "dr-a",
  badge: "online",
  url: "https://dr-a.example.workers.dev",
  liveSha: "0123456789abcdef",
  publishedSha: "0123456789abcdef",
  revision: 5,
  publishedRevision: 5,
  building: false,
  failure: null,
  build: null,
  checkedAt: "2026-10-03T12:00:00.000Z",
};

test("UXF2-B5-B (B5-03): the status leads with one sentence of what visitors see; the commits stay in the technical lines", () => {
  const current = statusLines(SAMPLE_STATUS);
  assert.ok(current.lines.includes("Οι επισκέπτες βλέπουν ό,τι έχετε αποθηκεύσει."));
  const ahead = statusLines({ ...SAMPLE_STATUS, revision: 6, badge: "unpublished_changes" });
  assert.ok(ahead.lines.includes("Οι επισκέπτες βλέπουν την τελευταία δημοσίευση· όσα αποθηκεύσατε μετά δεν έχουν δημοσιευτεί ακόμη."));
  const older = statusLines({ ...SAMPLE_STATUS, liveSha: "aaaaaaa1111111", badge: "older_version_online" });
  assert.ok(older.lines.includes("Οι επισκέπτες βλέπουν ακόμη παλαιότερη έκδοση."));
  for (const view of [current, ahead, older]) {
    assert.ok(!view.lines.some((line) => SEVEN_HEX_WORD.test(line)), "no 7-hex word in the visible lines");
    assert.ok(view.technical.some((line) => line.includes("0123456")), "the published commit stays in the technical lines");
  }
  assert.ok(older.technical.some((line) => line.includes("aaaaaaa")), "so does the live one");
  assert.ok(statusLines(SAMPLE_STATUS).technical.every((line) => !/^Οι επισκέπτες/.test(line)));
});

test("AUD-07-d-001: an older version that is hidden while the local setting is open adds its line", () => {
  const line = "Η έκδοση που δείχνει τώρα ο ιστότοπος είναι κρυφή από τις μηχανές αναζήτησης, ενώ η ρύθμιση σε αυτόν τον υπολογιστή δεν είναι. Η επόμενη «Δημοσίευση» φέρνει ξανά τη δική σας ρύθμιση.";
  const older = { ...SAMPLE_STATUS, liveSha: "aaaaaaa1111111", badge: "older_version_online" } as const;
  assert.ok(statusLines({ ...older, olderVersionHidden: true }).lines.includes(line));
  assert.ok(!statusLines(older).lines.includes(line));
});

test("UXF2-B5-B review F3: a live version with no publish recorded here still gets its sentence; its commit stays in the fold", () => {
  const attached = statusLines({ ...SAMPLE_STATUS, publishedSha: null, publishedRevision: null, badge: "unpublished_changes" });
  assert.ok(attached.lines.includes("Οι επισκέπτες βλέπουν μια έκδοση που δεν δημοσιεύτηκε από αυτόν τον υπολογιστή."));
  assert.ok(!attached.lines.some((line) => SEVEN_HEX_WORD.test(line)));
  assert.ok(attached.technical.includes("Δημοσιευμένη έκδοση: 0123456."));
});

test("UXF2-B5-B (B5-31): no badge label holds a ✓ (the chip draws it as an icon)", () => {
  for (const label of Object.values(PUBLISH_BADGE_LABELS)) assert.ok(!label.includes("✓"), label);
});

test("UXF2-B5-F (B5-20): a refusal that names another command offers it; the other codes keep «Έλεγχος ξανά» (null)", () => {
  assert.deepEqual(refusalNextStep("offline"), { command: "online", label: PUBLISH_MENU_LABELS.online });
  assert.deepEqual(refusalNextStep("busy"), { command: "status", label: PUBLISH_MENU_LABELS.status });
  assert.deepEqual(refusalNextStep("not_provisioned"), { command: "publish", label: FIRST_PUBLISH_LABEL });
  assert.equal(refusalNextStep("provider_error"), null);
  assert.equal(refusalNextStep(null), null);
});

test("UXF2-B5-F (B5-12): after a confirm a lost answer says the action may have run; every other answer keeps its own words", () => {
  assert.equal(LOST_ANSWER_MESSAGE, "Η ενέργεια μπορεί να έγινε· ελέγξτε την κατάσταση.");
  assert.equal(operationErrorWords({ status: null, message: "Δεν απαντά." }, { confirmed: true }), LOST_ANSWER_MESSAGE);
  assert.equal(operationErrorWords({ status: null, message: "Δεν απαντά." }, { confirmed: false }), "Δεν απαντά.", "a dry run changed nothing");
  assert.equal(operationErrorWords({ status: 502, message: "Απέτυχε." }, { confirmed: true }), "Απέτυχε.", "an answer that came is not a lost one");
  assert.equal(CHECK_STATUS_LABEL, "Έλεγχος κατάστασης");
});

test("UXF2-B5-F (B5-15): the Doctor's key field is open only when P3 needs it, the refusal names it, or a key went with the request", () => {
  assert.equal(doctorKeyOpen({ steps: [step("P3", "exists")], field: null, sent: false }), false);
  assert.equal(doctorKeyOpen({ steps: [step("P3", "needs_you")], field: null, sent: false }), true);
  assert.equal(doctorKeyOpen({ steps: [step("P1", "needs_you")], field: null, sent: false }), false, "another step's need is not the key's");
  assert.equal(doctorKeyOpen({ steps: [], field: "doctorBuildKey", sent: false }), true);
  assert.equal(doctorKeyOpen({ steps: [step("P3", "exists")], field: null, sent: true }), true, "a key just checked stays in view when the plan says the step is done");
});

test("UXF2-B5-F review R2: a refusal's reason that names another cause keeps «Έλεγχος ξανά»", () => {
  // An attached site the settings' key cannot reach: its sentence says what to do; a first publish would not help.
  assert.equal(refusalNextStep("not_provisioned", "no_cloudflare_access"), null);
  assert.equal(refusalNextStep("not_provisioned", "attached"), null);
  // Windows had not read the settings yet, or every site is being upgraded: trying again is the way on.
  assert.equal(refusalNextStep("busy", "dpapi_timeout"), null);
  assert.equal(refusalNextStep("busy", "upgrade_all_running"), null);
  // A build under way, or another action holding the site (the lock gives no reason): the status follows it.
  assert.deepEqual(refusalNextStep("busy", "build_running"), { command: "status", label: PUBLISH_MENU_LABELS.status });
  assert.deepEqual(refusalNextStep("busy", null), { command: "status", label: PUBLISH_MENU_LABELS.status });
  assert.deepEqual(refusalNextStep("not_provisioned", null), { command: "publish", label: FIRST_PUBLISH_LABEL });
});

test("UXF2-B5-F (B5-19): without publish settings the first publish does not promise a plan", () => {
  assert.equal(provisionDescription({ repair: false, noSettings: true }), EVERY_PUBLISH_NEEDS_SETTINGS);
  assert.match(EVERY_PUBLISH_NEEDS_SETTINGS, /^Κάθε δημοσίευση, και η δοκιμαστική, χρειάζεται πρώτα/);
  assert.equal(provisionDescription({ repair: true, noSettings: true }), provisionDescription({ repair: false, noSettings: true }));
  assert.match(provisionDescription({ repair: false, noSettings: false }), /Πρώτα θα δείτε/);
  assert.match(provisionDescription({ repair: true, noSettings: false }), /Πρώτα θα δείτε/);
});

test("AUD-01-j-003: the provision dialog is named after the command that opened it", () => {
  assert.equal(provisionLabel({ repair: false, test: false }), FIRST_PUBLISH_LABEL);
  assert.equal(provisionLabel({ repair: false, test: true }), TEST_PUBLISH_COMMAND_LABEL);
  assert.equal(provisionLabel({ repair: true, test: false }), PUBLISH_MENU_LABELS.provision);
  assert.equal(provisionLabel({ repair: true, test: true }), PUBLISH_MENU_LABELS.provision);
});

test("UXF2-B5-F (B5-32): the domain hint says it need not be typed again", () => {
  assert.equal(
    DOMAIN_FIELD_HINT,
    "Ο τομέας που αγόρασε ο ιατρός, χωρίς https:// και www, π.χ. dr-onoma.gr. Δεν χρειάζεται να τον ξαναγράψετε στις επόμενες φορές.",
  );
});

/** The sources whose texts name a build time (UXF2-B8-C B8-29). */
const BUILD_TIME_SOURCES = [
  "lib/handover.ts",
  "lib/publish-copy.ts",
  "components/publish-dialogs.tsx",
  "publish/provision-steps.ts",
  "publish/provision.ts",
  "publish/site-domain.ts",
  "publish/site-publish.ts",
  "publish/upgrade.ts",
];

test("UXF2-B8-C B8-29: a later build is «συνήθως 2–3 λεπτά» and the first one «συνήθως 4–5 λεπτά», in every text that names a build time", () => {
  assert.equal(FIRST_BUILD_TIME, "συνήθως 4–5 λεπτά");
  assert.equal(LATER_BUILD_TIME, "συνήθως 2–3 λεπτά");
  for (const sentence of [NEWEST_BACK_SENTENCE, BUILD_STARTS_SENTENCE, ATTACHED_PUSH_SENTENCE, DOMAIN_ACTIVE_SENTENCE, UPGRADE_BUILD_WARNING, ATTACH_DESCRIPTION]) {
    assert.ok(sentence.includes(LATER_BUILD_TIME), sentence);
  }
  for (const sentence of [REBUILD_STARTED_SENTENCE, FIRST_BUILD_WARNING]) assert.ok(sentence.includes(FIRST_BUILD_TIME), sentence);
  const here = join(process.cwd(), "src", "app", "(control-plane)", "restoria");
  // Review R4: the texts that are not exported (the D5 step, the upgrade dialog, the first build's clock) keep the words too.
  const sourceText = (source: string) => readFileSync(join(here, source), "utf8").toLowerCase();
  assert.ok(sourceText("publish/site-domain.ts").includes(`ui("${LATER_BUILD_TIME} στο cloudflare.")`), "D5");
  assert.ok(sourceText("components/publish-dialogs.tsx").includes(`χρειάζονται ${LATER_BUILD_TIME} κατασκευής`), "UPGRADE_DESCRIPTION");
  assert.ok(sourceText("publish/provision-steps.ts").includes(`(${FIRST_BUILD_TIME})`), "the first build's clock");
  for (const source of BUILD_TIME_SOURCES) {
    const text = readFileSync(join(here, source), "utf8");
    assert.ok(text.toLowerCase().includes(LATER_BUILD_TIME) || text.toLowerCase().includes(FIRST_BUILD_TIME), `${source}: names a build time in the shared words`);
    assert.doesNotMatch(text, /≈[ 0-9]/, `${source}: no «≈» in a text`);
    assert.doesNotMatch(text, /περίπου [23](–[0-9])? λεπτά κατασκευής|διαρκεί περίπου|σε περίπου 3 λεπτά|σε 2–3 λεπτά|χρειάζονται περίπου 3/, source);
  }
});

test("UXF-42 review (R-182, B5-26): the backup item opens its status dialog, so it ends in «…»; the dialog's title keeps the bare words", () => {
  assert.equal(BACKUP_STATUS_MENU_LABEL, `${BACKUP_STATUS_LABEL}…`);
  // The editor's menu item is built by `backupMenuItem`, split out of site-editor.tsx (audit 20).
  const editor = readFileSync(join(process.cwd(), "src/app/(control-plane)/restoria/sites/[slug]/site-editor-menus.ts"), "utf8");
  assert.match(editor, /export function backupMenuItem\([\s\S]*?return \{\s*label: BACKUP_STATUS_MENU_LABEL,/);
  assert.match(editor, /title: BACKUP_STATUS_LABEL,/);
});
