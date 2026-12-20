import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ENGLISH } from "@/lib/ui-text/english";
import { AttentionSection, NoBackupButton } from "../components/attention-section";
import { BACKUP_DELAY_MS, BACKUP_RETRY_MS } from "../publish/backup-queue";
import type { SecretsStatus } from "../publish/secrets";
import {
  ARRIVAL_CHECK_WINDOW_MS,
  attentionRows,
  attentionSentence,
  BACKUP_DUE_MS,
  BUILD_PROBLEM_LABELS,
  buildKeyQueue,
  buildProblemOf,
  dashboardHeaderLine,
  fleetToolReason,
  keyCheckAnnounced,
  KEY_CHECK_STOP_BUTTON_LABEL,
  keyCheckProgress,
  keyCheckSentence,
  keyCheckStoppedSentence,
  nextBackupDueAt,
  noBackupActionId,
  OPEN_BACKUP_LABEL,
  PRINT_SHEET_LABEL,
  SEE_PICTURES_LABEL,
  SEE_THEM_LABEL,
  repairStep,
  type RepairState,
  sitesToCheckForBuildKey,
  sitesToCheckOnArrival,
} from "./attention-copy";
import { REQUIRED_KEY_PERMISSIONS } from "./key-permissions";
import { publishInfoOf } from "./publish-overview";
import { UNPUBLISHED_INFO, type SitePublishInfo } from "./publish-copy";

/** «Χρειάζονται προσοχή» (plan 62 Phase 5): the key's rows, failed builds with «Νέα κατασκευή», and the checks on arrival. */

const NOW = Date.parse("2026-10-14T12:00:00.000Z");
const SETTINGS: SecretsStatus = { configured: true, githubOrg: "org", expectedGithubLogin: "me", checkedAt: null, accountCount: null };
const SITES = [
  { slug: "dr-a", displayName: "Ιατρείο Α", readOnly: false, broken: null },
  { slug: "dr-b", displayName: "Ιατρείο Β", readOnly: false, broken: null },
  { slug: "linked", displayName: "Συνδεδεμένος", readOnly: true, broken: null },
];

/** Every permission's Cloudflare group name, as `keyPermissionGroups` holds them. */
const ALL_GROUPS = REQUIRED_KEY_PERMISSIONS.map((permission) => `${permission.name} ${permission.level}`);

test("UXF-28: a fleet tool with nothing to act on says why, instead of opening a refusal", () => {
  const ready = { settingsConfigured: true, upgradableSites: 2, checkableSites: 2 };
  for (const tool of ["upgradeAll", "restoreBackup", "keyCheck"] as const) assert.equal(fleetToolReason(tool, ready), null, tool);
  const empty = { settingsConfigured: false, upgradableSites: 0, checkableSites: 0 };
  assert.equal(fleetToolReason("restoreBackup", empty), "Πρώτα αποθηκεύστε τις ρυθμίσεις δημοσίευσης.");
  assert.equal(fleetToolReason("upgradeAll", empty), "Πρώτα αποθηκεύστε τις ρυθμίσεις δημοσίευσης.");
  assert.equal(fleetToolReason("upgradeAll", { ...ready, upgradableSites: 0 }), "Κανένας ιστότοπος δεν είναι έτοιμος για αναβάθμιση.");
  assert.equal(fleetToolReason("keyCheck", { ...ready, checkableSites: 0 }), "Κανένας δημοσιευμένος ιστότοπος για έλεγχο.");
  assert.equal(fleetToolReason("restoreBackup", { ...ready, upgradableSites: 0, checkableSites: 0 }), null, "a restore needs only the settings");
  assert.equal(PRINT_SHEET_LABEL, "Εκτύπωση οδηγίας κλειδιού κατασκευής…", "it opens the print dialog, so it ends in «…» (UXF-42 review, R-182)");
});

test("a build that failed or never started is a problem «Νέα κατασκευή» fixes; anything else is none", () => {
  assert.equal(buildProblemOf({ badge: "failed", build: { id: "b", state: "failed", startedAt: null } }), "failed");
  assert.equal(buildProblemOf({ badge: "failed", build: { id: null, state: "not_started", startedAt: null } }), "not_started");
  assert.equal(buildProblemOf({ badge: "online", build: { id: "b", state: "succeeded", startedAt: null } }), null);
  assert.equal(buildProblemOf({ badge: "failed", build: null }), null, "a failure without a build is not one «Νέα κατασκευή» fixes");
});

test("UXF3-C14-R (C1-07): a key that is not saved is the header's sentence, with no card row; the sentence names the GitHub backup too", () => {
  const unsaved = { ...SETTINGS, configured: false };
  for (const row of attentionRows(SITES, unsaved, {})) assert.notEqual(row.kind as string, "keyMissing");
  assert.deepEqual(attentionRows(SITES, unsaved, {}), []);
  assert.equal(
    dashboardHeaderLine(unsaved),
    "Κλειδί Cloudflare: δεν έχει αποθηκευτεί· χωρίς αυτό δεν γίνεται δημοσίευση ούτε αντίγραφο ασφαλείας στο GitHub.",
  );
  assert.equal(ENGLISH[dashboardHeaderLine(unsaved)], "Cloudflare key: not saved; without it there is no publishing and no GitHub backup.");
  assert.doesNotMatch(readFileSync("src/app/(control-plane)/restoria/lib/attention-copy.ts", "utf8"), /keyMissing/, "the dead kind is gone");
});

// Changed for UXF3-C14-R: the «not saved» row (and its sentence) moved to the header; the rest of this test is as it was.
test("the key's permissions row: what it lacks, and nothing for linked folders or permissions never read", () => {
  const unsaved = { ...SETTINGS, configured: false };
  assert.deepEqual(attentionRows([SITES[2]], unsaved, {}), [], "a workspace of linked folders publishes nothing");
  assert.deepEqual(attentionRows(SITES, SETTINGS, {}), [], "permissions never read say nothing");
  assert.deepEqual(attentionRows(SITES, { ...SETTINGS, keyPermissionGroups: ALL_GROUPS }, {}), []);
  const rows = attentionRows(SITES, { ...SETTINGS, keyPermissionGroups: ALL_GROUPS.slice(1) }, {});
  assert.deepEqual(rows, [{ kind: "keyPermissions", missing: 1 }]);
  assert.equal(attentionSentence(rows[0]), "Κλειδί Cloudflare: λείπει 1 άδεια.");
  assert.equal(attentionSentence({ kind: "keyPermissions", missing: 3 }), "Κλειδί Cloudflare: λείπουν 3 άδειες.");
});

test("each site with a build problem gets its row with «Νέα κατασκευή»; a linked folder never does", () => {
  const rows = attentionRows(SITES, SETTINGS, { "dr-b": "not_started", "dr-a": null, linked: "failed" });
  assert.deepEqual(rows, [{ kind: "build", slug: "dr-b", displayName: "Ιατρείο Β", problem: "not_started" }]);
  assert.equal(attentionSentence(rows[0]), BUILD_PROBLEM_LABELS.not_started);
  const markup = renderToStaticMarkup(createElement(AttentionSection, { rows, onOpenSettings: () => {}, onRetryBuild: () => {} }));
  assert.match(markup, /<section class="cp-attention" aria-labelledby="[^"]+"><h2 id="[^"]+" tabindex="-1">Χρειάζονται προσοχή<\/h2>/);
  assert.match(markup, /aria-label="Νέα κατασκευή για «Ιατρείο Β»">Νέα κατασκευή<\/button>/);
  assert.equal(renderToStaticMarkup(createElement(AttentionSection, { rows: [], onOpenSettings: () => {}, onRetryBuild: () => {} })), "", "nothing to act on: no block");
});

test("on arrival only sites published from here in the last day, online, are asked about", () => {
  const recent = new Date(NOW - 60_000).toISOString();
  const old = new Date(NOW - ARRIVAL_CHECK_WINDOW_MS - 60_000).toISOString();
  const infos: Record<string, SitePublishInfo> = {
    "dr-a": { ...UNPUBLISHED_INFO, provisioned: true, lastPublishedAt: recent },
    "dr-b": { ...UNPUBLISHED_INFO, provisioned: true, lastPublishedAt: old },
    linked: { ...UNPUBLISHED_INFO, provisioned: true, lastPublishedAt: recent },
  };
  const infoOf = (slug: string) => infos[slug] ?? UNPUBLISHED_INFO;
  assert.deepEqual(sitesToCheckOnArrival(SITES, infoOf, NOW), ["dr-a"]);
  infos["dr-a"] = { ...infos["dr-a"], offline: true };
  assert.deepEqual(sitesToCheckOnArrival(SITES, infoOf, NOW), [], "an offline site has no build to check");
});

// RS-SCALE-08: the Doctor's build key refused by Cloudflare, listed for the whole fleet and queued into «Επισκευή δημοσίευσης…».
const FAILED = { badge: "failed", build: { id: "b", state: "failed", startedAt: null } } as const;

test("a failed build whose build key Cloudflare refused is its own problem; a plain failure stays «Νέα κατασκευή»", () => {
  assert.equal(buildProblemOf({ ...FAILED, buildKeyRefused: true }), "key_refused");
  assert.equal(buildProblemOf({ ...FAILED, buildKeyRefused: false }), "failed");
  assert.equal(buildProblemOf({ badge: "online", build: { id: "b", state: "succeeded", startedAt: null }, buildKeyRefused: true }), null, "a refusal on a build that is not a failure says nothing");
});

test("fake fleet: the sites with a refused build key are listed in order, with their sentence and their repair button (AC-001)", () => {
  const fleet = [
    ...SITES,
    { slug: "dr-c", displayName: "Ιατρείο Γ", readOnly: false, broken: null },
    { slug: "dr-d", displayName: "Ιατρείο Δ", readOnly: false, broken: null },
  ];
  const problems = { "dr-d": "key_refused", "dr-a": "failed", "dr-b": "key_refused", "dr-c": null, linked: "key_refused" } as const;
  const rows = attentionRows(fleet, SETTINGS, problems);
  assert.deepEqual(buildKeyQueue(rows), ["dr-b", "dr-d"], "fleet order; a linked folder never; a plain failure is not in the queue");
  assert.equal(attentionSentence(rows.find((row) => row.kind === "build" && row.slug === "dr-b")!), BUILD_PROBLEM_LABELS.key_refused);
  assert.match(BUILD_PROBLEM_LABELS.key_refused, /κλειδί κατασκευής/);
  assert.deepEqual(buildKeyQueue([]), []);
  const calls: string[] = [];
  const markup = renderToStaticMarkup(
    createElement(AttentionSection, {
      rows,
      onOpenSettings: () => {},
      onRetryBuild: () => {},
      buildKey: { onRepair: (slug) => calls.push(slug), onRepairInTurn: () => {}, onPrintSheet: () => {} },
    }),
  );
  assert.match(markup, /aria-label="Επισκευή δημοσίευσης… του «Ιατρείο Β»">Νέο κλειδί…<\/button>/);
  assert.match(markup, /aria-label="Νέα κατασκευή για «Ιατρείο Α»">Νέα κατασκευή<\/button>/, "a plain failure keeps «Νέα κατασκευή»");
  assert.match(markup, /Επισκευή με τη σειρά \(2\)/);
  assert.match(markup, /Εκτύπωση οδηγίας κλειδιού κατασκευής/);
});

test("the fleet check asks every published, online site that can publish, not only the last day's", () => {
  const old = new Date(NOW - 90 * ARRIVAL_CHECK_WINDOW_MS).toISOString();
  const infos: Record<string, SitePublishInfo> = {
    "dr-a": { ...UNPUBLISHED_INFO, provisioned: true, lastPublishedAt: old },
    "dr-b": { ...UNPUBLISHED_INFO, provisioned: false },
    linked: { ...UNPUBLISHED_INFO, provisioned: true, lastPublishedAt: old },
  };
  const infoOf = (slug: string) => infos[slug] ?? UNPUBLISHED_INFO;
  assert.deepEqual(sitesToCheckForBuildKey(SITES, infoOf), ["dr-a"]);
  infos["dr-a"] = { ...infos["dr-a"], offline: true };
  assert.deepEqual(sitesToCheckForBuildKey(SITES, infoOf), []);
});

test("the queue and the rows hold slugs and names only: a key-shaped value in a status never reaches them (AC-003)", () => {
  const secret = "k9Zq3Vn8Lp2Xw7Rt5Yb1Hc4Jd6Fg0MsAeUoIiKx";
  const problem = buildProblemOf({ ...FAILED, buildKeyRefused: true, failure: secret, key: secret } as Parameters<typeof buildProblemOf>[0]);
  const rows = attentionRows(SITES, SETTINGS, { "dr-a": problem });
  assert.ok(!JSON.stringify([problem, rows, buildKeyQueue(rows)]).includes(secret));
});

const IDLE: RepairState = { queue: [], awaiting: null, pending: null };
const started = (queue: string[]): RepairState => repairStep(IDLE, { kind: "start", queue }).state;

test("the repair queue starts with the first site and an empty queue opens nothing", () => {
  assert.deepEqual(repairStep(IDLE, { kind: "start", queue: ["a", "b"] }), { state: { queue: ["a", "b"], awaiting: null, pending: null }, open: "a" });
  assert.deepEqual(repairStep(IDLE, { kind: "start", queue: [] }), { state: IDLE, open: null });
});

test("a run handed to the tray keeps the queue; only that repair's answer moves it on, and a close in between does not end it", () => {
  let step = repairStep(started(["a", "b", "c"]), { kind: "handedOff", slug: "a" });
  assert.equal(step.state.awaiting, "a");
  assert.equal(step.open, null);
  // The answer of another operation (a publish, a rollback, «Νέα κατασκευή») never moves the queue.
  assert.deepEqual(repairStep(step.state, { kind: "trayAnswered", slug: "b", dialogOpen: false }), { state: step.state, open: null });
  step = repairStep(step.state, { kind: "trayAnswered", slug: "a", dialogOpen: false });
  assert.deepEqual(step, { state: { queue: ["b", "c"], awaiting: null, pending: null }, open: "b" });
  // The same answer arriving twice moves nothing more.
  assert.deepEqual(repairStep(step.state, { kind: "trayAnswered", slug: "a", dialogOpen: false }), { state: step.state, open: null });
});

test("an answer of a site that was not handed to the tray (a publish of the head site) never advances the queue", () => {
  const state = started(["a", "b"]);
  assert.deepEqual(repairStep(state, { kind: "trayAnswered", slug: "a", dialogOpen: false }), { state, open: null });
});

test("the next repair never replaces an open dialog: it waits, and opens once every dialog is closed", () => {
  let step = repairStep(started(["a", "b", "c"]), { kind: "handedOff", slug: "a" });
  step = repairStep(step.state, { kind: "trayAnswered", slug: "a", dialogOpen: true });
  assert.equal(step.open, null, "a dialog is open: not opened over it");
  assert.deepEqual(step.state, { queue: ["b", "c"], awaiting: null, pending: "b" });
  assert.deepEqual(repairStep(step.state, { kind: "dialogsClosed" }), { state: { queue: ["b", "c"], awaiting: null, pending: null }, open: "b" });
  assert.deepEqual(repairStep(IDLE, { kind: "dialogsClosed" }), { state: IDLE, open: null }, "nothing waits: nothing opens");
});

test("a step-by-step repair's own answer moves the queue on, waiting for its done view to be closed", () => {
  let step = repairStep(started(["a", "b"]), { kind: "dialogAnswered", slug: "a", dialogOpen: true });
  assert.deepEqual(step, { state: { queue: ["b"], awaiting: null, pending: "b" }, open: null });
  step = repairStep(step.state, { kind: "closed", slug: "a" });
  assert.equal(step.open, null, "closing the finished repair is not giving up: its site is no longer the head");
  assert.deepEqual(repairStep(step.state, { kind: "dialogsClosed" }).open, "b");
  assert.deepEqual(repairStep(started(["a", "b"]), { kind: "dialogAnswered", slug: "x", dialogOpen: true }).open, null, "another site's answer changes nothing");
});

test("the last repair ends the queue; a repair dialog closed without a hand-off ends it; another site's close leaves it", () => {
  assert.deepEqual(repairStep(repairStep(started(["a"]), { kind: "handedOff", slug: "a" }).state, { kind: "trayAnswered", slug: "a", dialogOpen: false }), { state: IDLE, open: null });
  assert.deepEqual(repairStep(started(["a", "b"]), { kind: "closed", slug: "a" }), { state: IDLE, open: null });
  const state = started(["a", "b"]);
  assert.deepEqual(repairStep(state, { kind: "closed", slug: "x" }), { state, open: null });
  assert.deepEqual(repairStep(state, { kind: "handedOff", slug: "x" }), { state, open: null });
});

test("the fleet check says how many sites it asked, how many could not be asked and how many need a new key", () => {
  assert.equal(keyCheckSentence(0, 0, 0), "Δεν υπάρχει ιστότοπος για έλεγχο: κανένας δεν έχει δημοσιευτεί και είναι ορατός στο κοινό.");
  assert.equal(keyCheckSentence(40, 40, 0), "Ελέγχθηκαν 40 ιστότοποι. Κανένας δεν έχει πρόβλημα με το κλειδί κατασκευής.");
  assert.equal(keyCheckSentence(40, 40, 3), "Ελέγχθηκαν 40 ιστότοποι. 3 χρειάζονται νέο κλειδί κατασκευής (δείτε «Χρειάζονται προσοχή»).");
  assert.equal(keyCheckSentence(1, 1, 0), "Ελέγχθηκε 1 ιστότοπος. Δεν έχει πρόβλημα με το κλειδί κατασκευής.");
  assert.equal(keyCheckSentence(1, 1, 1), "Ελέγχθηκε 1 ιστότοπος. 1 χρειάζεται νέο κλειδί κατασκευής (δείτε «Χρειάζονται προσοχή»).");
  const someFailed = keyCheckSentence(40, 37, 0);
  assert.equal(someFailed, "Ελέγχθηκαν 37 από 40· 3 δεν ελέγχθηκαν, δοκιμάστε ξανά.");
  assert.doesNotMatch(someFailed, /Κανένας δεν έχει πρόβλημα/, "never «no problem» when some sites could not be asked");
  assert.equal(keyCheckSentence(40, 37, 2), "Ελέγχθηκαν 37 από 40· 3 δεν ελέγχθηκαν, δοκιμάστε ξανά. 2 χρειάζονται νέο κλειδί κατασκευής (δείτε «Χρειάζονται προσοχή»).");
  assert.equal(keyCheckSentence(5, 0, 0), "Ελέγχθηκαν 0 από 5· 5 δεν ελέγχθηκαν, δοκιμάστε ξανά.");
  // One or several, on both sides of «από».
  assert.equal(keyCheckSentence(2, 1, 0), "Ελέγχθηκε 1 από 2· 1 δεν ελέγχθηκε, δοκιμάστε ξανά.");
  assert.equal(keyCheckSentence(3, 2, 0), "Ελέγχθηκαν 2 από 3· 1 δεν ελέγχθηκε, δοκιμάστε ξανά.");
  assert.equal(keyCheckSentence(3, 1, 0), "Ελέγχθηκε 1 από 3· 2 δεν ελέγχθηκαν, δοκιμάστε ξανά.");
});

test("the fleet check's progress and its stop are told", () => {
  assert.equal(keyCheckProgress(3, 40), "Έλεγχος κλειδιών κατασκευής: 3/40…");
  assert.equal(keyCheckStoppedSentence(12, 40), "Ο έλεγχος κλειδιών διακόπηκε στους 12 από 40 ιστότοπους.");
});

test("UXF-24: «Χωρίς αντίγραφο ασφαλείας» is said once, in the card with the count, not on every row", () => {
  const info = (extra: Partial<SitePublishInfo>): SitePublishInfo => ({ ...UNPUBLISHED_INFO, provisioned: true, ...extra });
  const infos: Record<string, SitePublishInfo> = {
    "dr-a": info({}),
    "dr-b": info({}),
    linked: info({}),
  };
  const rows = attentionRows(SITES, SETTINGS, {}, (slug) => infos[slug] ?? UNPUBLISHED_INFO, NOW);
  // Changed for UXF2-B12-F (B1-08): the row also carries the sites' folders, which its button needs.
  assert.deepEqual(rows, [{ kind: "noBackup", count: 2, names: ["Ιατρείο Α", "Ιατρείο Β"], slugs: ["dr-a", "dr-b"] }], "the linked folder is never backed up from here, so it is not counted");
  assert.equal(attentionSentence(rows[0]), "Χωρίς αντίγραφο ασφαλείας: 2 ιστότοποι (Ιατρείο Α, Ιατρείο Β).");
  assert.equal(
    attentionSentence({ kind: "noBackup", count: 1, names: ["Ιατρείο Α"], slugs: ["dr-a"] }),
    "Χωρίς αντίγραφο ασφαλείας: 1 ιστότοπος (Ιατρείο Α). Το αυτόματο αντίγραφο δεν έγινε· πατήστε για να το κάνετε τώρα.",
  );
  const backedUp: Record<string, SitePublishInfo> = { ...infos, "dr-a": info({ lastBackupAt: "2026-10-14T11:00:00.000Z" }), "dr-b": info({ backupProblem: "Δεν υπάρχει σύνδεση." }) };
  assert.deepEqual(attentionRows(SITES, SETTINGS, {}, (slug) => backedUp[slug], NOW), [], "a backup that exists, or fails for a reason its row names, is not counted");
  assert.deepEqual(attentionRows(SITES, { ...SETTINGS, configured: false }, {}, (slug) => infos[slug], NOW), [], "without the key, the header's sentence already says no backup goes out (UXF3-C14-R)");
  assert.deepEqual(attentionRows([{ ...SITES[0] }], SETTINGS, {}, () => UNPUBLISHED_INFO, NOW), [], "a site never published has no repository to back up");
  const markup = renderToStaticMarkup(createElement(AttentionSection, { rows, onOpenSettings: () => {}, onRetryBuild: () => {}, onFilterSites: () => {} }));
  assert.ok(markup.includes("Χωρίς αντίγραφο ασφαλείας: 2 ιστότοποι (Ιατρείο Α, Ιατρείο Β)."));
  // Changed for UXF2-B12-F (B1-08): a line in «Χρειάζονται προσοχή» has an action; several sites are shown by «Δείτε τα».
  assert.ok(markup.includes(">Δείτε τα</button>"), "the line has its button");
});

// Changed in the UXF2-B12-F review (F1): one site's button opens its backup status on the dashboard (the editor's own
// dialog, whose «Αντίγραφο ασφαλείας τώρα» sends it), no longer just the editor.
test("UXF2-B12-F B1-08: the no-backup line has an action: one site opens its backup status, several filter the list", () => {
  const one = { kind: "noBackup", count: 1, names: ["Ιατρείο Α"], slugs: ["dr-a"] } as const;
  const several = { kind: "noBackup", count: 2, names: ["Ιατρείο Α", "Ιατρείο Β"], slugs: ["dr-a", "dr-b"] } as const;
  assert.equal(noBackupActionId(one), "openBackup");
  assert.equal(noBackupActionId(several), "filter");
  assert.equal(OPEN_BACKUP_LABEL, "Αντίγραφο ασφαλείας τώρα…");
  assert.equal(ENGLISH[OPEN_BACKUP_LABEL], "Back up now…");
  assert.equal(SEE_THEM_LABEL, "Δείτε τα");
  const pressed: string[] = [];
  const actions = { onBackUpSite: (slug: string) => pressed.push(`back up ${slug}`), onFilterSites: (slugs: readonly string[]) => pressed.push(`show ${slugs.join(",")}`) };
  const draw = (row: typeof one | typeof several) => renderToStaticMarkup(createElement(AttentionSection, { rows: [row], onOpenSettings: () => {}, onRetryBuild: () => {}, ...actions }));
  assert.match(draw(one), /<button type="button" class="cp-button cp-button-small" aria-haspopup="dialog">Αντίγραφο ασφαλείας τώρα…<\/button>/);
  assert.ok(!draw(one).includes("href="), "no link away from the dashboard");
  assert.ok(draw(several).includes(">Δείτε τα</button>"));
  assert.deepEqual(pressed, [], "nothing runs while drawing");
  // The buttons hand their row's folders to the dashboard.
  const press = (row: typeof one | typeof several) => (NoBackupButton({ row, ...actions }) as ReactElement<{ onClick: () => void }>).props.onClick();
  press(one);
  press(several);
  assert.deepEqual(pressed, ["back up dr-a", "show dr-a,dr-b"]);
  assert.equal(NoBackupButton({ row: one }), null, "without the dashboard's handler no dead button is drawn");
});

test("UXF-24 review M5: the no-backup line names the sites (at most three) and leaves out a first publish whose backup is still due", () => {
  const info = (extra: Partial<SitePublishInfo>): SitePublishInfo => ({ ...UNPUBLISHED_INFO, provisioned: true, ...extra });
  const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
  const named = (count: number) => Array.from({ length: count }, (_, index) => ({ slug: `s${index}`, displayName: `Ιατρείο ${index + 1}`, readOnly: false, broken: null }));
  const rowsOf = (sites: ReturnType<typeof named>, infos: Record<string, SitePublishInfo>) => attentionRows(sites, SETTINGS, {}, (slug) => infos[slug] ?? UNPUBLISHED_INFO, NOW);

  const five = rowsOf(named(5), {});
  assert.equal(five.length, 0, "provisioned is needed: no repository, nothing to back up");
  const all = Object.fromEntries(named(5).map((site) => [site.slug, info({})]));
  assert.equal(attentionSentence(rowsOf(named(5), all)[0]), "Χωρίς αντίγραφο ασφαλείας: 5 ιστότοποι (Ιατρείο 1, Ιατρείο 2, Ιατρείο 3 και 2 ακόμη).");
  assert.equal(attentionSentence(rowsOf(named(3), all)[0]), "Χωρίς αντίγραφο ασφαλείας: 3 ιστότοποι (Ιατρείο 1, Ιατρείο 2, Ιατρείο 3).");

  // The first backup goes out BACKUP_DELAY_MS after the first publish (and once more after BACKUP_RETRY_MS if it fails): that wait is no fault.
  assert.equal(BACKUP_DUE_MS, BACKUP_DELAY_MS + BACKUP_RETRY_MS, "this client-side copy follows the queue's own delays");
  const waiting = { s0: info({ lastPublishedAt: ago(2) }), s1: info({ lastPublishedAt: ago(BACKUP_DUE_MS / 60_000 - 1) }), s2: info({ lastPublishedAt: ago(BACKUP_DUE_MS / 60_000 + 1) }) };
  const rows = rowsOf(named(3), waiting);
  assert.deepEqual(rows, [{ kind: "noBackup", count: 1, names: ["Ιατρείο 3"], slugs: ["s2"] }], "only the site whose backup is overdue is named");
});

test("UXF-24: the fleet check has its own visible stop, and says its progress once at the start, not per site", () => {
  assert.equal(KEY_CHECK_STOP_BUTTON_LABEL, "Διακοπή ελέγχου");
  assert.equal(keyCheckAnnounced(0), true);
  assert.equal(keyCheckAnnounced(1), false);
  assert.equal(keyCheckAnnounced(39), false);
});

test("UXF-24 re-review N2: the first-backup wait counts from when the facts were read; the page reads them again when the wait ends", () => {
  const info = (extra: Partial<SitePublishInfo>): SitePublishInfo => ({ ...UNPUBLISHED_INFO, provisioned: true, ...extra });
  const published = new Date(NOW).toISOString();
  const earlier = new Date(NOW - 3 * 60_000).toISOString();
  const sites = SITES.slice(0, 2);
  const infos: Record<string, SitePublishInfo> = { "dr-a": info({ lastPublishedAt: published }), "dr-b": info({ lastPublishedAt: earlier }) };
  const infoOf = (slug: string) => infos[slug] ?? UNPUBLISHED_INFO;
  const readTwoMinutesAfter = NOW + 2 * 60_000;
  assert.deepEqual(attentionRows(sites, SETTINGS, {}, infoOf, readTwoMinutesAfter), [], "facts read 2 minutes after the publish leave the site out");
  // The page's clock is not the facts' clock: the due time is the earliest publish + the wait.
  assert.equal(nextBackupDueAt(sites, SETTINGS, infoOf, readTwoMinutesAfter), NOW - 3 * 60_000 + BACKUP_DUE_MS);
  // Read again at that time, the backup is there: nothing waits, nothing is flagged.
  infos["dr-b"] = info({ lastPublishedAt: earlier, lastBackupAt: new Date(NOW + 60_000).toISOString() });
  assert.equal(nextBackupDueAt(sites, SETTINGS, infoOf, readTwoMinutesAfter), NOW + BACKUP_DUE_MS);
  infos["dr-a"] = info({ lastPublishedAt: published, lastBackupAt: new Date(NOW + 3 * 60_000).toISOString() });
  assert.equal(nextBackupDueAt(sites, SETTINGS, infoOf, NOW + BACKUP_DUE_MS), null, "nothing waits any more");
  assert.equal(nextBackupDueAt(sites, { ...SETTINGS, configured: false }, () => info({ lastPublishedAt: published }), NOW), null, "no key, no backups to wait for");
  assert.equal(nextBackupDueAt(sites, SETTINGS, () => info({ lastPublishedAt: new Date(NOW - 2 * BACKUP_DUE_MS).toISOString() }), NOW), null, "an overdue site is flagged, not waited for");
});

test("RS-UPG-SAFE-l: a site whose live compare differs has one row with «Εικόνες…»; an identical later compare leaves none", () => {
  const github = { repo: "org/dr-b", liveCompare: { sha: "a".repeat(40), at: "2026-11-28T10:00:00.000Z", identical: false, differing: 3 } };
  const deploy = { mode: "operator", github, cloudflare: null, url: null, domain: null, offline: false, detachedDomains: [], test: false, changedAt: null } as const;
  assert.equal(publishInfoOf(deploy).liveDiffering, 3);
  const identical = { ...github, liveCompare: { ...github.liveCompare, identical: true, differing: 0 } };
  assert.equal(publishInfoOf({ ...deploy, github: identical }).liveDiffering, undefined);

  const infoOf = (slug: string): SitePublishInfo => (slug === "dr-a" ? UNPUBLISHED_INFO : { ...UNPUBLISHED_INFO, liveDiffering: 3 });
  const rows = attentionRows(SITES, SETTINGS, {}, infoOf).filter((row) => row.kind === "liveDiffers");
  // The linked folder cannot publish from here, so it has no row.
  assert.deepEqual(rows, [{ kind: "liveDiffers", slug: "dr-b", displayName: "Ιατρείο Β", differing: 3 }]);
  assert.equal(attentionSentence(rows[0]), "Ιατρείο Β: μετά την αναβάθμιση, 3 προβολές του δημοσιευμένου ιστότοπου διαφέρουν.");
  assert.equal(SEE_PICTURES_LABEL, "Εικόνες…");
  const markup = renderToStaticMarkup(createElement(AttentionSection, { rows, onOpenSettings: () => {}, onRetryBuild: () => {}, onSeeLiveDifferences: () => {} }));
  assert.match(markup, /aria-haspopup="dialog" aria-label="Εικόνες… του «Ιατρείο Β»">Εικόνες…<\/button>/);
});
