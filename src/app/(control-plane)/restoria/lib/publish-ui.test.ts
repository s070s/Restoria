import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import EditorShell from "@/app/admin/editor-shell";
import { hostUrls, type EditorHost, type SiteCommands } from "@/app/admin/host";
import type { MenuCommand } from "@/app/admin/menubar";
import { editorMenus, publishMenuItems } from "@/app/admin/shell/editor-menus";
import type { DraftResponse } from "@/app/admin/types";
import { editorMenuFacts } from "@/lib/test-fixtures/editor-menu-facts";
import { parseContent, type Content } from "@/lib/schema";
import {
  accountsRequest,
  BACKUP_RESTORE_PATH,
  backupRestoreRequest,
  brevoKeyStatusRequest,
  freshPublishInfo,
  liveDifferencesRequest,
  operationRequest,
  publishOverviewRequest,
  rollbackVersionsRequest,
  saveBrevoKeyRequest,
  saveSettingsRequest,
  saveTurnstileOnlyRequest,
  statusRequest,
} from "../components/publish-api";
import { AuditBody, AuditRow, auditStatusText, EmptyLog } from "../components/publish-audit-dialog";
import { DoctorKeySection, DoneActions, FieldLinks, KeyWideningNote, RefusalNextButton, SettingsForMessages, SettingsOpenerContext, TestPublishChoice, Working, type PublishFlow } from "../components/publish-dialog-parts";
import { DomainFormField } from "../components/publish-domain-dialog";
import { RollbackActions } from "../components/publish-rollback-dialog";
import { MissingDialog } from "../components/missing-dialog";
import { ProvisionDialog } from "../components/publish-provision-dialog";
import { PublishBadgeChip, PublishDialogs } from "../components/publish-dialogs";
import { acceptDifferencesRequest, DifferencesScreen, OperationDialog, planDescribedBy } from "../components/publish-operation-dialog";
import { ACCEPT_DIFFERENCES_LABEL, afterAlt, allowedDifferencesLine, beforeAlt, DIFFERENCES_TITLE, differenceHeading, differencesIntro, elapsedRunLine, pictureUrl } from "./publish-copy";
import { SettingsDialog } from "../components/publish-settings-dialog";
import { DuplicateSiteDialog } from "../components/site-dialogs";
import { StatusDialog } from "../components/publish-status-dialog";
import { ClientCloudflare } from "../components/client-cloudflare";
import { KeyPermissionsList } from "../components/key-permissions-list";
import { REQUIRED_KEY_PERMISSIONS } from "./key-permissions";
import { colleaguesStatus } from "../components/colleagues-section";
import { SiteRow } from "../components/site-row";
import { NoticeProgress, SitesDashboard } from "../components/sites-dashboard";
import { DASHBOARD_STYLES } from "../components/dashboard-styles";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { keyCheckProgress } from "./attention-copy";
import { StepRow } from "../components/handover-dialog";
import { brevoKeyButtonLabels, brevoKeyStatusLine, brevoSaveErrorPlace, turnstileOnlyErrorPlace } from "./brevo-key-copy";
import type { SiteDeploy } from "./deploy-settings";
import { publishInfoOf } from "./publish-overview";
import { handoverSteps, type HandoverFacts } from "./handover";
import { BACKUP_SENTENCES } from "../publish/backup";
import type { OperationPlan, PublishStatus } from "../publish/types";
import { OTHER_DOMAIN_LABEL, RETRY_READ_LABEL } from "./publish-copy";
import { DANGEROUS_PUBLISH_ACTIONS, publishActionProblem, publishMenuActions, PUBLISH_MENU_PARTS, editorPublishItems, namesPublishSettings, PUBLISH_MENU_LABELS, OFFLINE_DELETE_NOTE, PUBLISHED_DELETE_NOTE, siteDeleteDialog, UNPUBLISHED_INFO, WARNING_LINKS_INTRO, type PublishOverview, type SitePublishInfo } from "./publish-copy";
import type { SiteSummary } from "./sites";

/**
 * The publishing UI as the server renders it (plan 35, DESIGN §3 «Greek UI», §7, WP7) — the dashboard's badges,
 * backup lines, buttons and header commands, the settings dialog's password field, the editor's Αρχείο items —
 * and the browser-side requests (`publish-api`) against a stubbed `fetch` (never a real network call). Live focus,
 * polling and real clicks are the browser check's.
 */

const NOW = Date.parse("2026-10-03T12:00:00.000Z");
const ACCOUNT = "c37183c7ff194115979e93e5b6228d1b";

function site(slug: string, overrides: Partial<SiteSummary> = {}): SiteSummary {
  return {
    slug,
    siteId: `id-${slug}`,
    displayName: slug,
    vertical: "doctor",
    source: { kind: "blank", ref: null },
    createdAt: new Date(NOW - 60 * 60_000).toISOString(),
    updatedAt: new Date(NOW - 3 * 60_000).toISOString(),
    revision: 4,
    link: null,
    readOnly: false,
    broken: null,
    ...overrides,
  };
}

const ONLINE: SitePublishInfo = {
  ...UNPUBLISHED_INFO,
  provisioned: true,
  accountId: ACCOUNT,
  url: "https://dr-b.example.workers.dev",
  repoUrl: "https://github.com/RestoriaTest03Oct/dr-b",
  publishedRevision: 4,
  lastBackupAt: new Date(NOW - 7 * 60_000).toISOString(),
  backupProblem: null,
};

const OVERVIEW: PublishOverview = {
  settings: { configured: true, githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s", checkedAt: "2026-10-03T10:00:00.000Z", accountCount: 2 },
  sites: { "dr-a": UNPUBLISHED_INFO, "dr-b": ONLINE },
};

const NEW_SITE_FACTS: HandoverFacts = {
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

const text = (markup: string) => markup.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
const buttons = (markup: string) => [...markup.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) => text(m[1]).trim());
/** The markup of the row of `slug`: up to the next row, or to the trash section. */
const card = (markup: string, slug: string) =>
  markup
    .split('<li class="cp-site-row" ')
    .find((part) => part.startsWith(`data-site="${slug}"`))
    ?.split('<section class="cp-trash"')[0] ?? "";

test("the dashboard: each row's badge, backup line and publishing button; the header's «Περισσότερα» and the settings line", () => {
  const sites = [
    site("dr-a", { displayName: "Ιατρείο Α" }),
    site("dr-b", { displayName: "Ιατρείο Β" }),
    site("dr-l", { displayName: "Συνδεδεμένος", readOnly: true, link: { path: "C:\\repos\\x" }, source: { kind: "link", ref: "C:\\repos\\x" }, revision: 0 }),
  ];
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: sites, initialTrash: [], initialOverview: OVERVIEW, now: NOW }));
  // «Ρυθμίσεις δημοσίευσης…», «Αναβάθμιση όλων…» and «Επαναφορά από GitHub…» live in the header's ⋯ menu (plan 62 Phase 5).
  assert.match(markup, /aria-label="Περισσότερα" aria-haspopup="menu"/);
  // Changed on purpose (final review round 2): a singular subject for «Αποθηκεύτηκε», not «Ρυθμίσεις».
  assert.match(text(markup), /Κλειδί Cloudflare: Αποθηκεύτηκε · ελέγχθηκε .+ · λογαριασμοί: 2/);

  const local = text(card(markup, "dr-a"));
  // Changed on purpose (RS-UI-E16-b): a row's one chip names a missing backup, or else says the site is only on this computer.
  assert.ok(local.includes("Μόνο στον υπολογιστή") || local.includes("Χωρίς αντίγραφο ασφαλείας"), local);
  assert.ok(buttons(card(markup, "dr-a")).includes("Πρώτη δημοσίευση…"));

  const online = text(card(markup, "dr-b"));
  // Changed on purpose (UXF-24): no status read it, so the «Online» is the last publish's word and says so.
  assert.ok(online.includes("Δημοσιευμένος ("), online);
  assert.ok(!/Δημοσιευμένος(?! (?:\(|πριν))/.test(online), "a guessed «Δημοσιευμένος» is never the checked one: it always carries its time or its source");
  assert.ok(buttons(card(markup, "dr-b")).includes("Έλεγχος τώρα"));
  assert.ok(online.includes("Αντίγραφο ασφαλείας: πριν από 7 λεπτά"));
  assert.ok(buttons(card(markup, "dr-b")).includes("Δημοσίευση"));
  assert.match(card(markup, "dr-b"), /aria-label="Δημοσίευση του «Ιατρείο Β»"/);

  const linked = card(markup, "dr-l");
  assert.ok(!text(linked).includes("αντίγραφο ασφαλείας"), "a linked folder is never published or backed up");
  assert.ok(!buttons(linked).some((label) => label.startsWith("Δημοσίευση") || label.startsWith("Πρώτη")));
});

test("UXF-24 review M4 and L2: «Έλεγχος τώρα» stays focusable while it runs (aria-disabled, never disabled); only a chip with that button names it", () => {
  const props = { site: site("dr-b", { displayName: "Ιατρείο Β" }), now: NOW, nameOf: () => null, onAction: () => {}, info: ONLINE, badge: "online" as const, onCheckNow: () => {} };
  const buttonOf = (markup: string) => markup.match(/<button[^>]*data-check-now=""[^>]*>/)?.[0] ?? "";
  const idle = renderToStaticMarkup(createElement(SiteRow, props));
  const busy = renderToStaticMarkup(createElement(SiteRow, { ...props, checkingNow: true }));
  assert.ok(buttonOf(idle) !== "" && !buttonOf(idle).includes("disabled"));
  assert.ok(buttonOf(busy).includes('aria-disabled="true"'), "it says it is working");
  assert.ok(!/ disabled[ =>]/.test(buttonOf(busy)), "a disabled button would drop the keyboard focus");
  assert.match(idle, /title="[^"]*Πατήστε «Έλεγχος τώρα»\."/, "the row's chip names its button");
  const chipOnly = renderToStaticMarkup(createElement(PublishBadgeChip, { badge: "online", guess: { info: ONLINE, now: NOW } }));
  assert.ok(chipOnly.includes("title=") && !chipOnly.includes("Έλεγχος τώρα"), "a chip with no button says where the state comes from, and does not name a button that is not there");
  assert.ok(!chipOnly.includes("<svg"), "a guessed Online has no tick: nobody checked it");
});

test("UXF2-B5-B (B5-31): a checked «Online» shows the tick as a hidden icon, never as a character of the label", () => {
  const checked = renderToStaticMarkup(createElement(PublishBadgeChip, { badge: "online" }));
  assert.match(checked, /<svg[^>]*aria-hidden="true"/);
  assert.ok(!checked.includes("✓"));
  assert.ok(!renderToStaticMarkup(createElement(PublishBadgeChip, { badge: "local_only" })).includes("<svg"));
  // RS-UI-E16-a: with the dot the chip draws no tick.
  const dotted = renderToStaticMarkup(createElement(PublishBadgeChip, { badge: "online", dot: true }));
  assert.ok(dotted.includes('class="kit-pill-dot"') && !dotted.includes("<svg"), dotted);
});

test("UXF-24 review L3 and L4: the fleet check's count is outside the live region after the first site, and its stop button says it has heard", () => {
  const render = (props: object) =>
    renderToStaticMarkup(createElement(NoticeProgress, { keyChecking: true, stopping: false, textId: "n", onStop: () => {}, notice: null, ...props }));
  const first = render({ notice: { text: keyCheckProgress(0, 5), checking: true } });
  assert.match(first, /<div role="status"><span id="n">Έλεγχος κλειδιών κατασκευής: 0\/5…<\/span><\/div>/, "the start is read out");
  assert.match(first, /<button[^>]*>Διακοπή ελέγχου<\/button>/);
  const later = render({ notice: { text: keyCheckProgress(2, 5), checking: true, quiet: true } });
  assert.match(later, /<div role="status"><\/div><span id="n">Έλεγχος κλειδιών κατασκευής: 2\/5…<\/span>/, "the count is shown, not announced per site");
  assert.ok(!/ disabled[ =>]/.test(render({ notice: { text: keyCheckProgress(2, 5), checking: true, quiet: true }, stopping: true })), "never a disabled button");
  assert.match(render({ notice: { text: keyCheckProgress(2, 5), checking: true, quiet: true }, stopping: true }), /<button[^>]*aria-disabled="true"/);
  assert.ok(!render({ notice: { text: keyCheckProgress(2, 5), checking: true }, keyChecking: false }).includes("<button"), "no stop button once the check ended");
});

test("«Δοκιμαστική δημοσίευση»: the card says «Δοκιμαστική» while the last publish was a test, and the choice reads with its hint", () => {
  const overview: PublishOverview = { ...OVERVIEW, sites: { "dr-a": UNPUBLISHED_INFO, "dr-b": { ...ONLINE, test: true } } };
  const sites = [site("dr-a"), site("dr-b")];
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: sites, initialTrash: [], initialOverview: overview, now: NOW }));
  assert.ok(text(card(markup, "dr-b")).includes("Δοκιμαστική"));
  assert.ok(!text(card(markup, "dr-a")).includes("Δοκιμαστική"));
  const normal = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: sites, initialTrash: [], initialOverview: OVERVIEW, now: NOW }));
  assert.ok(!text(card(normal, "dr-b")).includes("Δοκιμαστική"), "a normal publish has no badge");

  for (const checked of [false, true]) {
    const choice = renderToStaticMarkup(createElement(TestPublishChoice, { id: "d1", checked, onChange: () => {} }));
    assert.ok(text(choice).includes("Δοκιμαστική δημοσίευση"));
    assert.ok(text(choice).includes("Για δοκιμές: τα στοιχεία του παραδείγματος δεν εμποδίζουν τη δημοσίευση· ο ιστότοπος ανοίγει σε όποιον έχει τη διεύθυνσή του, αλλά δεν εμφανίζεται στο Google."));
    const input = /<input[^>]*type="checkbox"[^>]*>/.exec(choice)?.[0] ?? "";
    assert.match(input, /aria-describedby="d1-test-hint"/);
    assert.equal(/\schecked=""/.test(input), checked, input);
    assert.match(choice, /<p id="d1-test-hint" class="admin-dialog-hint"/);
  }

  const entry = { at: "2026-10-03T12:00:00.000Z", operation: "publish", action: "confirmed by the operator", ok: true, test: true } as const;
  assert.ok(renderToStaticMarkup(createElement(AuditRow, { entry })).includes("publish · confirmed by the operator (test)"));
});

test("a live status replaces nothing until asked; without an overview the dashboard renders as before", () => {
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [site("dr-a")], initialTrash: [], now: NOW }));
  assert.ok(text(markup).includes("Μόνο στον υπολογιστή"));
  // No key saved: the line under the title says so once, with its button; no «Χρειάζονται προσοχή» row repeats it (changed for UXF3-C14-R).
  assert.match(text(markup), /Κλειδί Cloudflare: δεν έχει αποθηκευτεί· χωρίς αυτό δεν γίνεται δημοσίευση ούτε αντίγραφο ασφαλείας στο GitHub/);
  assert.doesNotMatch(text(markup), /Δεν έχουν αποθηκευτεί ακόμη ρυθμίσεις δημοσίευσης/);
});

test("UX-023: no key saved is said once for any number of sites; no card repeats «Χωρίς αντίγραφο ασφαλείας» (UXF-24)", () => {
  const notConfigured = BACKUP_SENTENCES.notConfigured;
  const slugs = ["dr-a", "dr-b", "dr-c"];
  const overview: PublishOverview = {
    settings: { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null },
    sites: Object.fromEntries(slugs.map((slug) => [slug, { ...UNPUBLISHED_INFO, backupProblem: notConfigured }])),
  };
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: slugs.map((slug) => site(slug)), initialTrash: [], initialOverview: overview, now: NOW }));
  const all = text(markup);
  assert.equal(all.split("Κλειδί Cloudflare: δεν έχει αποθηκευτεί").length - 1, 1, "the key's sentence, once (the header's; UXF3-C14-R)");
  assert.ok(!all.includes("Το αντίγραφο ασφαλείας στο GitHub δεν έχει ρυθμιστεί ακόμα"), "no card repeats the amber paragraph");
  assert.ok(!all.includes("Δεν έχουν αποθηκευτεί ακόμη ρυθμίσεις δημοσίευσης"));
  // Changed on purpose (UXF-24): the line on every card is gone; «Χρειάζονται προσοχή» is the one place.
  for (const slug of slugs) assert.ok(!text(card(markup, slug)).includes("Χωρίς αντίγραφο ασφαλείας"), slug);
  // The one place with a button to the settings: the header beside its sentence (and the ⋯ menu's own item).
  assert.ok(buttons(markup).filter((label) => label === "Ρυθμίσεις δημοσίευσης…").length >= 1);

  // Another backup problem is its site's own: it stays on its card.
  const offline = "Δεν υπάρχει πρόσβαση στο GitHub αυτή τη στιγμή.";
  const own: PublishOverview = { ...overview, sites: { ...overview.sites, "dr-b": { ...UNPUBLISHED_INFO, backupProblem: offline } } };
  const withOwn = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: slugs.map((slug) => site(slug)), initialTrash: [], initialOverview: own, now: NOW }));
  assert.ok(text(card(withOwn, "dr-b")).includes(offline));
});

test("UX-022: «not_configured» or a message that names the settings has the button", () => {
  const shown = (messages: string[], codes: (string | null)[]) =>
    buttons(
      renderToStaticMarkup(createElement(SettingsOpenerContext.Provider, { value: () => {} }, createElement(SettingsForMessages, { messages, codes, alone: true }))),
    );
  assert.deepEqual(shown(["Κάτι άλλο."], ["not_configured"]), ["Ρυθμίσεις δημοσίευσης…"], "the code says it, whatever the words");
  assert.deepEqual(shown(["Ανοίξτε τις «Ρυθμίσεις δημοσίευσης…»."], ["provider_auth"]), ["Ρυθμίσεις δημοσίευσης…"], "another code: the words still name them");
  assert.deepEqual(shown(["Κάτι άλλο."], ["provider_error"]), [], "another code, words that do not name them");
  assert.deepEqual(shown(["Ανοίξτε τις «Ρυθμίσεις δημοσίευσης…»."], [null]), ["Ρυθμίσεις δημοσίευσης…"], "no code: the words");
  assert.deepEqual(shown(["Κάτι άλλο."], []), []);
});

test("UX-022: a handover step whose text names «Ρυθμίσεις δημοσίευσης…» has the button, a step that is done has none", () => {
  const account = handoverSteps(NEW_SITE_FACTS).find((step) => step.id === "account")!;
  const row = (step: typeof account) =>
    renderToStaticMarkup(createElement(SettingsOpenerContext.Provider, { value: () => {} }, createElement(StepRow, { step, slug: "dr-a", onCommand: () => {} })));
  assert.deepEqual(buttons(row(account)).filter((label) => label === "Ρυθμίσεις δημοσίευσης…"), ["Ρυθμίσεις δημοσίευσης…"]);
  assert.ok(!buttons(row({ ...account, state: "done" })).includes("Ρυθμίσεις δημοσίευσης…"));
});

test("UX-022: a dialog whose message names «Ρυθμίσεις δημοσίευσης…» offers the button that opens them", () => {
  assert.equal(namesPublishSettings(["Ανοίξτε τις «Ρυθμίσεις δημοσίευσης…» στη σελίδα «Οι ιστότοποί μου»."]), true);
  assert.equal(namesPublishSettings(["Το κλειδί των «Ρυθμίσεων δημοσίευσης…» δεν έχει πρόσβαση."]), true, "also in the genitive");
  assert.equal(namesPublishSettings([null, undefined, "Κάτι άλλο."]), false);
  const named = (opener: (() => void) | null) =>
    renderToStaticMarkup(
      createElement(SettingsOpenerContext.Provider, { value: opener }, createElement(SettingsForMessages, { messages: ["Ανοίξτε τις «Ρυθμίσεις δημοσίευσης…»."], alone: true })),
    );
  assert.deepEqual(buttons(named(() => {})), ["Ρυθμίσεις δημοσίευσης…"]);
  assert.deepEqual(buttons(named(null)), [], "outside PublishDialogs there is no opener, so no button");
  assert.deepEqual(
    buttons(renderToStaticMarkup(createElement(SettingsOpenerContext.Provider, { value: () => {} }, createElement(SettingsForMessages, { messages: ["Κάτι άλλο."] })))),
    [],
    "a message that names nothing gets none",
  );
});

test("«Ρυθμίσεις δημοσίευσης…» asks for the key in an empty password field and never shows a stored value", () => {
  const markup = renderToStaticMarkup(createElement(SettingsDialog, { onClose: () => {} }));
  const field = markup.match(/<input[^>]*type="password"[^>]*>/)?.[0] ?? "";
  assert.ok(field, "the key is a password field");
  assert.match(field, /value=""/);
  assert.match(field, /autoComplete="new-password"|autocomplete="new-password"/);
  for (const label of ["Κλειδί Cloudflare", "Οργανισμός GitHub", "Λογαριασμός GitHub", "Αποθήκευση"]) assert.ok(text(markup).includes(label), label);
});

test("«Ρυθμίσεις δημοσίευσης…» has one «Αποθήκευση», at the bottom, for the form that holds the settings and the colleagues (UXF-07)", () => {
  const markup = renderToStaticMarkup(createElement(SettingsDialog, { onClose: () => {} }));
  assert.deepEqual(buttons(markup).filter((label) => label === "Αποθήκευση"), ["Αποθήκευση"]);
  const formId = /<form id="([^"]+)"/.exec(markup)?.[1];
  assert.ok(formId, "the settings' form has an id");
  const save = /<button type="submit" form="([^"]+)"[^>]*>Αποθήκευση<\/button>/.exec(markup);
  assert.equal(save?.[1], formId, "the bottom «Αποθήκευση» submits the settings' form");
  assert.ok(markup.indexOf("cp-colleagues") < (save?.index ?? -1), "the bottom bar comes after «Συνεργάτες»");
  assert.ok(!text(markup).includes("Αποθήκευση λίστας"), "the list has no button of its own");
  assert.ok(markup.indexOf(`id="${formId}"`) < markup.indexOf("<section class=\"cp-colleagues\"") && markup.indexOf("<section class=\"cp-colleagues\"") < markup.indexOf("</form>"), "the colleagues sit inside the one form");
  assert.equal(colleaguesStatus([], { error: false, saved: false, changed: true }), "Η λίστα έχει αλλαγές που δεν αποθηκεύτηκαν· πατήστε «Αποθήκευση».");
  assert.equal(colleaguesStatus([], { error: false, saved: true, changed: false }), "Η λίστα αποθηκεύτηκε.");
});

test("an operation dialog starts with its dry run, says nothing changed yet, and the status dialog starts checking", () => {
  const op = renderToStaticMarkup(
    createElement(OperationDialog, { title: "Δημοσίευση", executeLabel: "Δημοσίευση", run: async () => ({ ok: true as const, value: { kind: "plan" as const, plan: PLAN } }), onClose: () => {} }),
  );
  assert.match(text(op), /Γίνεται έλεγχος· τίποτα δεν αλλάζει ακόμη…/);
  // The dry run has its clock from the first moment (UXF-22, R-150); the slow note comes after 20 s.
  assert.match(text(op), /Πέρασαν 0:00/);
  assert.doesNotMatch(text(op), /Αργεί περισσότερο/);
  const status = renderToStaticMarkup(createElement(StatusDialog, { site: { slug: "dr-a", displayName: "Ιατρείο Α" }, onClose: () => {} }));
  assert.ok(text(status).includes("Κατάσταση δημοσίευσης"));
  assert.ok(buttons(status).includes("Ανανέωση"));
  const domain = renderToStaticMarkup(
    createElement(PublishDialogs, { flow: { kind: "domain", site: { slug: "dr-a", displayName: "Α" }, info: ONLINE }, onClose: () => {}, onChanged: () => {}, onFlow: () => {} }),
  );
  assert.match(text(domain), /Σύνδεση τομέα/);
  assert.equal(renderToStaticMarkup(createElement(PublishDialogs, { flow: null, onClose: () => {}, onChanged: () => {}, onFlow: () => {} })), "");
});

test("RS-UI-E05-c: a site's operation dialog names the site; its cancel is quiet, and the site forms' cancel too", () => {
  const site = { slug: "dr-a", displayName: "Ιατρείο Α" };
  const publish = renderToStaticMarkup(createElement(PublishDialogs, { flow: { kind: "publish", site, info: ONLINE }, onClose: () => {}, onChanged: () => {}, onFlow: () => {} }));
  assert.match(publish, /<h2[^>]*>Δημοσίευση: «Ιατρείο Α»<\/h2>/);
  assert.match(publish, /class="admin-dialog-button admin-dialog-quiet"[^>]*>Κλείσιμο<\/button>/);
  const first = renderToStaticMarkup(createElement(ProvisionDialog, { site, info: UNPUBLISHED_INFO, onClose: () => {}, onDone: () => {} }));
  assert.match(first, /<h2[^>]*>Πρώτη δημοσίευση: «Ιατρείο Α»<\/h2>/);
  assert.match(first, /class="admin-dialog-button admin-dialog-quiet"[^>]*>Άκυρο<\/button>/);
  const duplicate = renderToStaticMarkup(createElement(DuplicateSiteDialog, { open: true, source: site, sites: [], onCancel: () => {}, onCreated: () => {} }));
  assert.match(duplicate, /class="admin-dialog-button admin-dialog-quiet"[^>]*>Άκυρο<\/button><button type="submit" class="admin-dialog-button admin-dialog-primary"/);
  const read = (file: string) => readFileSync(resolve("src/app/(control-plane)/restoria/components", file), "utf8");
  assert.match(read("site-dialogs.tsx"), /<button type="button" className="admin-dialog-button admin-dialog-quiet" disabled=\{busy\} onClick=\{guard\.close\}>[\s\S]*<button type="button" className="admin-dialog-button admin-dialog-quiet" disabled=\{busy\} onClick=\{guard\.close\}>/);
  const upgrade = read("publish-upgrade-all-dialog.tsx");
  assert.match(upgrade, /className="admin-dialog-button admin-dialog-quiet" onClick=\{close\}/);
  assert.match(upgrade, /className=\{upgradable \? "admin-dialog-button" : "admin-dialog-button admin-dialog-primary"\} onClick=\{\(\) => void act\("resume"\)\}/);
});

test("an operation dialog has one live region from its first moment; each settings field with a hint names it", () => {
  const op = renderToStaticMarkup(
    createElement(OperationDialog, { title: "Δημοσίευση", executeLabel: "Δημοσίευση", run: async () => ({ ok: true as const, value: { kind: "plan" as const, plan: PLAN } }), onClose: () => {} }),
  );
  // The outcome is later written into this same region, never into a new one inserted already filled.
  assert.equal((op.match(/role="status"/g) ?? []).length, 1);
  const settings = renderToStaticMarkup(createElement(SettingsDialog, { onClose: () => {} }));
  // Plan 62: no App key, App name or number, or token broker fields any more.
  assert.doesNotMatch(settings, /-app-key"|-app-slug"|-app-id"|-broker-url"|-broker-master"/);
  for (const field of ["token", "login"]) {
    const input = new RegExp(`<input[^>]*id="([^"]*-${field})"[^>]*>`).exec(settings);
    assert.ok(input, field);
    const described = /aria-describedby="([^"]+)"/.exec(input[0])?.[1] ?? "";
    assert.equal(described, `${input[1]}-hint`, field);
    assert.match(settings, new RegExp(`<p id="${described}" class="admin-dialog-hint"`), field);
  }
});

test("the fields a plan's warnings name get «Μετάβαση», with the warning intro (sale audit C3, C5)", () => {
  const fields = [{ label: "Αρχική → 2. Βίντεο εισαγωγής → Υπότιτλοι", path: ["pages", 0, "sections", 1, "props", "captions"] }];
  const markup = renderToStaticMarkup(createElement(FieldLinks, { slug: "dr-a", fields, intro: WARNING_LINKS_INTRO }));
  assert.match(text(markup), /Πεδία με προειδοποίηση/);
  assert.match(markup, /<a href="[^"]*dr-a[^"]*" aria-label="Μετάβαση: Αρχική → 2\. Βίντεο εισαγωγής → Υπότιτλοι">Μετάβαση<\/a>/, "every link says where it goes (UXF-12 review)");
  assert.equal(renderToStaticMarkup(createElement(FieldLinks, { slug: "dr-a", fields: [], intro: WARNING_LINKS_INTRO })), "", "no fields, nothing drawn");
});

test("UXF2-B5-A B5-33: inside the editor the refused publish's field list does not point at a site card", () => {
  const fields = [{ label: "Αρχική → 2. Βίντεο εισαγωγής → Υπότιτλοι", path: ["pages", 0, "sections", 1, "props", "captions"] }];
  const editor = { goTo: () => undefined, clear: async () => 0, undo: async () => undefined, publish: async () => undefined, publishHold: () => null };
  const inEditor = text(renderToStaticMarkup(createElement(FieldLinks, { slug: "dr-a", fields, editor })));
  assert.doesNotMatch(inEditor, /κάρτα/);
  assert.match(inEditor, /πατήστε ξανά «Δημοσίευση»/);
  assert.match(text(renderToStaticMarkup(createElement(FieldLinks, { slug: "dr-a", fields }))), /κάρτα του ιστότοπου/, "the dashboard keeps its card");
});

test("the control focused on a plan is described by its warnings and its summary, so a screen reader speaks the plan", () => {
  assert.equal(planDescribedBy("d1", { warnings: ["Το πρόχειρο του ιδιοκτήτη θα απορριφθεί."] }), "d1-plan-warnings d1-plan-summary");
  // A plan without warnings renders no warnings list, so it is not named.
  assert.equal(planDescribedBy("d1", { warnings: [] }), "d1-plan-summary");
});

test("an audit line reads as a Greek sentence; the raw call is behind «Λεπτομέρειες» (UXF-23, R-078; changed: it was the English call log)", () => {
  const entry = { at: "2026-10-03T12:00:00.000Z", operation: "publish", step: "U2", action: "git push origin main", ok: false, status: 1 } as const;
  const row = renderToStaticMarkup(createElement(AuditRow, { entry }));
  assert.ok(row.startsWith('<li class="cp-audit-failed">'), row);
  assert.ok(row.includes("Δημοσίευση: οι αλλαγές στάλθηκαν στο GitHub · απέτυχε (1)"), row);
  assert.ok(row.includes('<details><summary>Λεπτομέρειες</summary><span lang="en">publish · U2 · git push origin main</span></details></li>'), row);
});

test("UXF2-B5-E (B5-11): a plan's expected 404 read says «δεν υπάρχει ακόμη» in the normal colour, not as a failure", () => {
  const entry = { at: "2026-10-03T12:00:00.000Z", operation: "publish", step: "P1", action: "GET /repos/org/new", ok: false, status: 404, absent: true } as const;
  const row = renderToStaticMarkup(createElement(AuditRow, { entry }));
  assert.ok(row.includes("δεν υπάρχει ακόμη (404)"), row);
  assert.ok(!row.includes("cp-audit-failed") && !row.includes("απέτυχε"), row);
  // The same 404 on a call that is not an expected read stays a failure.
  const failed = renderToStaticMarkup(createElement(AuditRow, { entry: { ...entry, absent: undefined } }));
  assert.ok(failed.includes("cp-audit-failed") && failed.includes("απέτυχε (404)"), failed);
});

test("UXF2-B5-E (B5-11): «Μόνο αποτυχίες» keeps real failures only, and a full log says it shows the 200 newest", () => {
  const base = { at: "2026-10-03T12:00:00.000Z", operation: "publish", action: "GET /x" } as const;
  const entries = [
    { ...base, ok: true, status: 200 },
    { ...base, ok: false, status: 404, absent: true },
    { ...base, ok: false, status: 500 },
  ];
  const draw = (props: { entries: typeof entries; failuresOnly: boolean }) => renderToStaticMarkup(createElement(AuditBody, { ...props, onToggleFailures: () => {} }));
  const all = draw({ entries, failuresOnly: false });
  assert.ok(all.includes("Μόνο αποτυχίες") && all.includes('aria-pressed="false"'), all);
  assert.equal(all.match(/<li/g)?.length, 3);
  const failures = draw({ entries, failuresOnly: true });
  assert.ok(failures.includes('aria-pressed="true"'), failures);
  assert.equal(failures.match(/<li/g)?.length, 1);
  assert.ok(failures.includes("απέτυχε (500)"));
  // UXF2-B5-E review: one live line, the dialog's own, changes its text (a region mounted already filled is not read).
  assert.ok(!all.includes('role="status"'), all);
  assert.equal(auditStatusText(null, false, false), "Φόρτωση…");
  assert.equal(auditStatusText(entries, false, false), "Καταχωρίσεις: 3.");
  assert.equal(auditStatusText(entries, true, false), "Αποτυχίες: 1.");
  assert.equal(auditStatusText(null, false, true), "");
  assert.ok(!all.includes("πιο πρόσφατες"), "a short log has no note");
  const full = draw({ entries: Array.from({ length: 200 }, () => entries[0]), failuresOnly: false });
  assert.ok(full.includes("Δείχνονται οι 200 πιο πρόσφατες καταχωρίσεις."), full);
});

test("the one delete dialog (the dashboard's card and the editor's File menu) says a published site stays online", () => {
  const published = siteDeleteDialog({ displayName: "Ιατρείο Β", slug: "dr-b" }, ONLINE);
  assert.ok(String(published.message).startsWith(PUBLISHED_DELETE_NOTE), String(published.message));
  assert.equal(published.confirmLabel, "Μεταφορά στον κάδο", "the plain question is still the one asked");
  const local = siteDeleteDialog({ displayName: "Ιατρείο Α", slug: "dr-a" }, UNPUBLISHED_INFO);
  assert.ok(!String(local.message).includes(PUBLISHED_DELETE_NOTE), "a site never published has nothing online to keep");
  const offline = siteDeleteDialog({ displayName: "Ιατρείο Β", slug: "dr-b" }, { ...ONLINE, offline: true });
  assert.ok(String(offline.message).startsWith(OFFLINE_DELETE_NOTE), "an offline site is not said to stay online");
  assert.ok(!String(offline.message).includes("παραμένει δημοσιευμένος"));
});

// ---------------------------------------------------------------------------------------------------------
// The editor's Αρχείο menu

const DOCTOR: Content = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
const LOCAL: EditorHost = { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: "Ιατρείο Α" };

function commands(readOnly: boolean, info: SitePublishInfo): SiteCommands {
  return {
    newSite: () => undefined,
    openSite: () => undefined,
    duplicateSite: () => undefined,
    renameSite: async () => null,
    deleteSite: () => undefined,
    close: () => undefined,
    publishing: editorPublishItems(readOnly, info).map((item) => ({ label: item.label, disabled: item.disabled, publishes: item.action === "publish", onSelect: () => undefined })),
  };
}

/**
 * The editor drawn for `host` with the dashboard's commands, and every command of its menus (plan 62 Phase 5: built
 * only when a menu opens, so they are read from the menu's data; the publishing ones sit in the publish button's menu).
 */
function editor(host: EditorHost, siteCommands: SiteCommands): MenuCommand[] {
  const initial: DraftResponse = { base: DOCTOR, revision: 4, siteId: "site-1" };
  renderToStaticMarkup(createElement(EditorShell, { initial, title: "Ιατρείο", media: [], host, urls: hostUrls(host), commands: siteCommands }));
  return editorMenus(editorMenuFacts({ commands: siteCommands, readOnly: host.readOnly })).flatMap((menu) => menu.items);
}

/** The item of `label` in «Περισσότερα». */
const menuItem = (items: readonly MenuCommand[], label: string) => items.find((item) => item.label === label);

test("the editor holds Δημοσίευση, Κατάσταση, Επαναφορά and Κρυφός από το κοινό; all disabled on a linked folder", () => {
  const own = editor(LOCAL, commands(false, ONLINE));
  const shownInPublishMenu = publishMenuItems({ commands: commands(false, ONLINE), editorApi: { flush: async () => true, markPublishStart: () => undefined, allowLeave: () => undefined, isPreviewingSaved: () => false, document: () => ({}), replaceDocument: () => undefined, undo: () => undefined, openField: () => undefined, publishHold: () => null }, publishBlocked: false });
  assert.deepEqual(shownInPublishMenu.map((item) => item.label), ["Κατάσταση δημοσίευσης…", "Επαναφορά έκδοσης…", "Απόκρυψη από το κοινό…"], "the «▾» beside «Δημοσίευση»");
  for (const label of ["Δημοσίευση", "Κατάσταση δημοσίευσης…", "Επαναφορά έκδοσης…", "Απόκρυψη από το κοινό…"]) {
    const item = menuItem(own, label);
    assert.ok(item, label);
    assert.ok(!item.disabled, `${label} runs`);
  }
  const linked = editor({ ...LOCAL, readOnly: true }, commands(true, ONLINE));
  for (const label of ["Δημοσίευση", "Κατάσταση δημοσίευσης…", "Επαναφορά έκδοσης…", "Απόκρυψη από το κοινό…"]) {
    assert.equal(menuItem(linked, label)?.disabled, true, `${label} is off on a linked folder`);
  }
  const fresh = editor(LOCAL, commands(false, UNPUBLISHED_INFO));
  assert.ok(menuItem(fresh, "Πρώτη δημοσίευση…"), "a site not set up starts with the first publish");
  const plain = editor(LOCAL, { ...commands(false, ONLINE), publishing: undefined });
  assert.equal(menuItem(plain, "Κατάσταση δημοσίευσης…"), undefined, "no publishing items, none shown");
});

// ---------------------------------------------------------------------------------------------------------
// publish-api against a stubbed fetch

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function stubFetch(answer: (url: string, init: RequestInit) => Response): { url: string; init: RequestInit }[] {
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), init });
    return answer(String(input), init);
  }) as typeof fetch;
  return calls;
}

const jsonResponse = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const PLAN: OperationPlan = {
  operation: "publish",
  slug: "dr-a",
  steps: [{ id: "U1", title: "Αποστολή αλλαγών", state: "will_create" }],
  warnings: [],
  planHash: "a".repeat(64),
};

test("«Κλειδί Brevo…» opens a password box with «Αποθήκευση», checking first whether a key is set", () => {
  // A site with its domain connected: without one the key box waits (UXF3-Q, tested apart).
  const markup = renderToStaticMarkup(
    createElement(PublishDialogs, { flow: { kind: "brevoKey", site: { slug: "dr-a", displayName: "Ιατρείο Α" }, info: { ...ONLINE, domain: "dr-onoma.gr" } }, onClose: () => {}, onChanged: () => {}, onFlow: () => {} }),
  );
  assert.match(text(markup), /Κλειδί Brevo — Ιατρείο Α/);
  assert.match(markup, /<input[^>]*type="password"[^>]*autoComplete="new-password"/);
  assert.match(text(markup), /Γίνεται έλεγχος…/);
  assert.match(text(markup), /Αρχίζει με xkeysib-/);
  assert.deepEqual(buttons(markup).slice(-2), ["Κλείσιμο", "Αποθήκευση"]);
  // RS-TURNSTILE-NO-BREVO: the check alone, with its own button and no key box needed.
  assert.ok(buttons(markup).includes("Μόνο έλεγχος Turnstile"));
  assert.match(text(markup), /χωρίς κλειδί Brevo/);
  // Findable without a key: the description names the button, and the key box is not marked required.
  assert.match(text(markup), /Για φόρμα επικοινωνίας χωρίς newsletter: «Μόνο έλεγχος Turnstile», χωρίς κλειδί./);
  assert.doesNotMatch(markup, /aria-required/);
  assert.doesNotMatch(markup, /required-mark/);
  assert.doesNotMatch(markup, /<button[^>]*aria-disabled/);
});

test("the Brevo key dialog's two buttons show a busy label each, only while their own request runs", () => {
  assert.deepEqual(brevoKeyButtonLabels(null), { save: "Αποθήκευση", turnstile: "Μόνο έλεγχος Turnstile" });
  assert.deepEqual(brevoKeyButtonLabels("key"), { save: "Αποθηκεύεται…", turnstile: "Μόνο έλεγχος Turnstile" });
  assert.deepEqual(brevoKeyButtonLabels("turnstile"), { save: "Αποθήκευση", turnstile: "Δημιουργείται…" });
});

test("UXF-25 review (M2): only a refused key marks the key box; no domain goes to the domain button; any other refusal is a bottom line", () => {
  assert.equal(brevoSaveErrorPlace("key"), "key");
  assert.equal(brevoSaveErrorPlace("domain"), "domain");
  assert.equal(brevoSaveErrorPlace(null), "save", "Brevo not answering, Cloudflare refusals: the key itself was not refused");
  assert.equal(brevoSaveErrorPlace("anything else"), "save");
  assert.equal(turnstileOnlyErrorPlace("domain"), "domain");
  assert.equal(turnstileOnlyErrorPlace(null), "bottom");
  assert.equal(turnstileOnlyErrorPlace("key"), "bottom", "no key is sent, so none is marked invalid");
});

test("publish-api: «Μόνο έλεγχος Turnstile» posts {turnstileOnly: true} to the Brevo route and reads {turnstile, publishNeeded}", async () => {
  const calls = stubFetch(() => jsonResponse(200, { ok: true, turnstile: true, publishNeeded: true }));
  assert.deepEqual(await saveTurnstileOnlyRequest("dr-a"), { ok: true, value: { turnstile: true, publishNeeded: true } });
  assert.equal(calls[0].url, "/restoria/api/sites/dr-a/brevo-key");
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { turnstileOnly: true });
});

test("publish-api: «Κλειδί Brevo…» reads whether a key is set and posts the trimmed key; the answer carries no key", async () => {
  const saved = (init: RequestInit) => init.method === "POST";
  const calls = stubFetch((_url, init) => jsonResponse(200, { ok: true, set: saved(init), turnstile: saved(init), publishNeeded: saved(init) }));
  assert.deepEqual(await brevoKeyStatusRequest("dr a"), { ok: true, value: { set: false, turnstile: false, publishNeeded: false } });
  assert.equal(calls[0].url, "/restoria/api/sites/dr%20a/brevo-key");
  assert.equal(calls[0].init.method, "GET");
  assert.deepEqual(await saveBrevoKeyRequest("dr-a", "  xkeysib-abc  "), { ok: true, value: { set: true, turnstile: true, publishNeeded: true } });
  assert.equal(calls[1].init.method, "POST");
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { key: "xkeysib-abc" });
});

test("publish-api: an operation posts JSON to its own route and reads the plan; a confirmation carries the hash", async () => {
  const calls = stubFetch(() => jsonResponse(200, { kind: "plan", plan: PLAN }));
  const dry = await operationRequest("dr a", "publish", {});
  assert.deepEqual(dry, { ok: true, value: { kind: "plan", plan: PLAN } });
  assert.equal(calls[0].url, "/restoria/api/sites/dr%20a/publish");
  assert.equal(calls[0].init.method, "POST");
  assert.equal((calls[0].init.headers as Record<string, string>)["Content-Type"], "application/json");
  await operationRequest("dr-a", "rollback", { confirm: true, planHash: PLAN.planHash, versionId: "v1" });
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { confirm: true, planHash: PLAN.planHash, versionId: "v1" });
  await backupRestoreRequest({});
  assert.equal(calls[2].url, BACKUP_RESTORE_PATH);
});

test("publish-api: a refusal keeps its Greek sentence and its body (the new plan of plan_changed, the steps reached)", async () => {
  const sentence = "Το σχέδιο άλλαξε από τότε που το είδατε. Ελέγξτε το νέο σχέδιο και επιβεβαιώστε ξανά.";
  stubFetch(() => jsonResponse(409, { error: "plan_changed", message: sentence, plan: PLAN }));
  const refused = await operationRequest("dr-a", "publish", { confirm: true, planHash: "b".repeat(64) });
  assert.equal(refused.ok, false);
  assert.ok(!refused.ok && refused.code === "plan_changed" && refused.message === sentence);
  assert.deepEqual(!refused.ok && refused.body?.plan, PLAN);

  stubFetch(() => jsonResponse(200, { ok: true }));
  const odd = await operationRequest("dr-a", "publish", {});
  assert.equal(odd.ok, false, "a 200 that is not an operation answer is not taken for one");
});

test("publish-api: status, versions, overview, accounts and settings read their own shapes; an empty key is not sent", async () => {
  const status: PublishStatus = {
    slug: "dr-a",
    badge: "building",
    url: null,
    liveSha: null,
    publishedSha: null,
    revision: 1,
    publishedRevision: null,
    building: true,
    failure: null,
    build: null,
    checkedAt: "2026-10-03T12:00:00.000Z",
  };
  const calls = stubFetch((url, init) => {
    if (url.endsWith("/status")) return jsonResponse(200, status);
    if (url.endsWith("/rollback")) return jsonResponse(200, { versions: [{ id: "v1", number: 3, createdOn: null, sha: null, current: true }] });
    if (url.endsWith("/publish-overview")) return jsonResponse(200, { ok: true, ...OVERVIEW });
    if (url.endsWith("/accounts")) return jsonResponse(200, { ok: true, accounts: [{ id: ACCOUNT, name: "Δοκιμή" }] });
    return jsonResponse(200, { ok: true, settings: { ...OVERVIEW.settings, sent: init.body ? JSON.parse(String(init.body)) : null } });
  });
  assert.deepEqual(await statusRequest("dr-a", true), { ok: true, value: status });
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { report: true });
  const versions = await rollbackVersionsRequest("dr-a");
  assert.ok(versions.ok && versions.value[0].id === "v1");
  assert.equal(calls[1].init.method, "GET");
  const overview = await publishOverviewRequest();
  assert.ok(overview.ok && overview.value.sites["dr-b"].provisioned);
  const accounts = await accountsRequest();
  assert.ok(accounts.ok && accounts.value[0].name === "Δοκιμή");

  await saveSettingsRequest({ cloudflareApiToken: "  ", githubOrg: " RestoriaTest03Oct ", expectedGithubLogin: "s070s" });
  assert.deepEqual(JSON.parse(String(calls.at(-1)?.init.body)), { githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" });
  await saveSettingsRequest({ cloudflareApiToken: "tok-123", githubOrg: "o", expectedGithubLogin: "s" });
  assert.deepEqual(JSON.parse(String(calls.at(-1)?.init.body)), { githubOrg: "o", expectedGithubLogin: "s", cloudflareApiToken: "tok-123" });
});

test("publish-api: with no key stored the accounts are «not set up» without a refused request (no console error)", async () => {
  const calls = stubFetch((url) => {
    if (url.endsWith("/accounts")) return jsonResponse(409, { error: "not_configured" });
    return jsonResponse(200, { ok: true, settings: { ...OVERVIEW.settings, configured: false } });
  });
  const accounts = await accountsRequest();
  assert.ok(!accounts.ok);
  assert.equal(accounts.code, "not_configured");
  assert.equal(accounts.status, 409);
  assert.ok(accounts.message.length > 0);
  assert.ok(!calls.some((call) => call.url.endsWith("/accounts")), "the accounts route is not asked");
});

test("publish-api: the handover guide's next dialog starts from the facts on disk now (a test publish made meanwhile)", async () => {
  // Finding 12: the guide was opened before the test publish; its «Δημοσίευση» must open with the box ticked.
  const stale: SitePublishInfo = { ...ONLINE, test: false };
  const calls = stubFetch(() => jsonResponse(200, { ok: true, settings: OVERVIEW.settings, sites: { "dr-b": { ...ONLINE, test: true } } }));
  const fresh = await freshPublishInfo("dr-b", stale);
  assert.equal(fresh.test, true);
  assert.equal(calls[0].url, "/restoria/api/publish-overview?slug=dr-b");

  // A refusal (or a site missing from the answer) keeps what the opener had.
  stubFetch(() => jsonResponse(500, { error: "internal", message: "Σφάλμα." }));
  assert.equal(await freshPublishInfo("dr-b", stale), stale);
  stubFetch(() => jsonResponse(200, { ok: true, settings: OVERVIEW.settings, sites: {} }));
  assert.equal(await freshPublishInfo("dr-b", stale), stale);
});

test("RS-UI-E06-c: while its dialog is prepared the row's publish button works: a spinner, the same label, busy and not disabled", () => {
  const props = { site: site("dr-b", { displayName: "Ιατρείο Β" }), now: NOW, nameOf: () => null, onAction: () => {}, info: ONLINE, badge: "online" as const };
  const idle = renderToStaticMarkup(createElement(SiteRow, { ...props, publishOpening: false })).replace(/<style[^>]*>[^]*?<[/]style>/g, "");
  assert.ok(!idle.includes("aria-busy") && !idle.includes("kit-spinner"), "no spinner and no busy attribute when idle");
  const working = renderToStaticMarkup(createElement(SiteRow, { ...props, publishOpening: true }));
  const button = working.match(/<button type="button" class="cp-button"[^>]*>[\s\S]*?<\/button>/)?.[0] ?? "";
  assert.ok(button.includes('aria-busy="true"') && button.includes('aria-disabled="true"') && !/ disabled[ =>]/.test(button), button);
  assert.match(button, /<svg [^>]*class="[^"]*kit-spinner[^"]*"[\s\S]*<\/svg>Δημοσίευση<\/button>$/, "the spinner stands before the unchanged label");
});

test("RS-UI-E06-c: a publish button that cannot act still says why through aria-describedby", () => {
  const props = { site: site("dr-b", { displayName: "Ιατρείο Β" }), now: NOW, nameOf: () => null, onAction: () => {}, info: ONLINE, badge: "online" as const, settingsConfigured: false };
  const markup = renderToStaticMarkup(createElement(SiteRow, props));
  const describedBy = /aria-describedby="([^"]+)"/.exec(markup.match(/<button[^>]*>Δημοσίευση<\/button>/)?.[0] ?? "")?.[1];
  assert.ok(describedBy && markup.includes(`<span id="${describedBy}" class="cp-muted">Χρειάζονται ρυθμίσεις</span>`));
});

test("RS-UI-E06-c: publishAct sets the opening row before it reads the publish state, clears it in finally, and ignores a second click meanwhile", () => {
  const source = (readFileSync(resolve("src/app/(control-plane)/restoria/components/sites-dashboard.tsx"), "utf8") + readFileSync(resolve("src/app/(control-plane)/restoria/components/sites-dashboard-parts.tsx"), "utf8")).replace(/\r\n/g, "\n");
  const act = source.slice(source.indexOf("function publishAct("), source.indexOf("const checkNow"));
  assert.ok(act.indexOf("if (openingSlug === site.slug) return;") < act.indexOf("setOpeningSlug(site.slug);"));
  assert.ok(act.indexOf("setOpeningSlug(site.slug);") < act.indexOf("freshPublishInfo(site.slug, info)"));
  assert.ok(act.includes(".finally(() => setOpeningSlug((current) => (current === site.slug ? null : current)));"));
  assert.ok(source.includes("publishOpening={openingSlug === site.slug}"));
});

test("UXF2-B12-F B1-26/B1-27/B1-28: the row's publish button stays on without saved settings and says why; the name link is no tab stop; the folder line is for same-name sites", () => {
  const props = { site: site("dr-b", { displayName: "Ιατρείο Β" }), now: NOW, nameOf: () => null, onAction: () => {}, info: ONLINE, badge: "online" as const };
  const saved = renderToStaticMarkup(createElement(SiteRow, props));
  assert.match(saved, /<button type="button" class="cp-button" aria-label="Δημοσίευση του «Ιατρείο Β»">Δημοσίευση<\/button>/);
  const unsaved = renderToStaticMarkup(createElement(SiteRow, { ...props, settingsConfigured: false }));
  const button = unsaved.match(/<button[^>]*>Δημοσίευση<\/button>/)?.[0] ?? "";
  assert.ok(!button.includes("aria-disabled") && !/ disabled[ =>]/.test(button), "AUD-09-a-007: on, so a click opens the explaining dialog; its reason is read with it");
  assert.ok(button.includes('title="Πρώτα αποθηκεύστε τις ρυθμίσεις δημοσίευσης."'));
  const describedBy = /aria-describedby="([^"]+)"/.exec(button)?.[1];
  assert.ok(describedBy && unsaved.includes(`<span id="${describedBy}" class="cp-muted">Χρειάζονται ρυθμίσεις</span>`), "the short reason is visible beside it");
  assert.match(saved, /<a href="\/restoria\/sites\/dr-b" tabindex="-1" title="Όνομα φακέλου: dr-b">/, "«Άνοιγμα» is the keyboard stop");
  assert.ok(!saved.includes("<code>dr-b</code>"), "no folder line for a name of its own");
  assert.ok(renderToStaticMarkup(createElement(SiteRow, { ...props, showFolder: true })).includes("<code>dr-b</code>"), "a name another site shares shows its folder");
});

test("RS-UI-E09-d: a row that shows its folder line carries a copy button for the folder name right after it; the name link's tooltip is unchanged", () => {
  const withoutStyles = (html: string) => html.replace(/<style[^>]*>[^]*?<\/style>/g, "");
  const copy = (slug: string) => `<code>${slug}</code><button type="button" class="kit-icon-button kit-copy-button" aria-label="Αντιγραφή: Όνομα φακέλου" title="Αντιγραφή: Όνομα φακέλου">`;
  const props = { now: NOW, nameOf: () => null, onAction: () => {}, info: ONLINE, badge: "online" as const };
  const twin = withoutStyles(renderToStaticMarkup(createElement(SiteRow, { ...props, site: site("dr-b", { displayName: "Ιατρείο Β" }), showFolder: true })));
  assert.ok(twin.includes(copy("dr-b")), "a site that shares its name shows its folder and the button");
  assert.ok(twin.includes('title="Όνομα φακέλου: dr-b"'), "the name link's tooltip is unchanged");
  const broken = withoutStyles(renderToStaticMarkup(createElement(SiteRow, { ...props, site: site("dr-x", { broken: "Λείπει το αρχείο." }) })));
  assert.ok(broken.includes(copy("dr-x")), "a broken site keeps its folder line and gets the button");
  assert.ok(!renderToStaticMarkup(createElement(SiteRow, { ...props, site: site("dr-c") })).includes("kit-copy-button"), "no folder line, no button");
});

test("UXF2-B12-F review F3: a broken site keeps its folder line: it has no name link to carry it, and its reason names a file inside that folder", () => {
  const broken = site("dr-x", { displayName: "Ιατρείο Χ", broken: "Ο ιστότοπος δεν έχει αρχείο περιεχομένου (content/content.json)." });
  const markup = renderToStaticMarkup(createElement(SiteRow, { site: broken, now: NOW, nameOf: () => null, onAction: () => {}, info: UNPUBLISHED_INFO, badge: null }));
  assert.ok(markup.includes("<code>dr-x</code>"));
});

test("UXF2-B12-F review F2: the client page's publish button stays on without publish settings, with the full reason and «Ρυθμίσεις δημοσίευσης…»", () => {
  const choice = { slug: "dr-b", displayName: "Ιατρείο Β", revision: 1, readOnly: false, broken: null };
  const draw = (configured: boolean) =>
    renderToStaticMarkup(createElement(ClientCloudflare, { site: choice, slug: "dr-b", overview: { ...OVERVIEW, settings: { ...OVERVIEW.settings, configured } } }));
  const unsaved = draw(false);
  const button = unsaved.match(/<button[^>]*>Δημοσίευση<\/button>/)?.[0] ?? "";
  assert.ok(button !== "" && !button.includes("aria-disabled"), "AUD-09-a-007: the button is on");
  const describedBy = /aria-describedby="([^"]+)"/.exec(button)?.[1];
  assert.ok(describedBy && unsaved.includes(`<p id="${describedBy}" class="cp-muted">Πρώτα αποθηκεύστε τις ρυθμίσεις δημοσίευσης.</p>`), "the reason is visible and read with the button");
  assert.ok(unsaved.includes(">Ρυθμίσεις δημοσίευσης…</button>"));
  const saved = draw(true);
  assert.match(saved, /<button type="button" class="cp-button">Δημοσίευση<\/button>/);
  assert.ok(!saved.includes("Πρώτα αποθηκεύστε"));
});

// ---------------------------------------------------------------------------------------------------------
// UXF2-B5-A review R3: «Δοκιμαστική δημοσίευση…» opens the plan with its box ticked, through the real dialogs

/**
 * The element a component returns for `element`'s props, its hooks run by a server render (no effects, no browser):
 * the flow is followed from `PublishDialogs` down to the plan's `OperationDialog` as React builds it.
 */
function returned(element: ReactElement): ReactElement {
  let result: ReactElement | null = null;
  const render = element.type as (props: unknown) => ReactElement;
  function Probe() {
    result = render(element.props);
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  assert.ok(result, "the component returned an element");
  return result;
}

/** The element `PublishDialogs` shows for `flow` (below its settings opener and its flow switch). */
function flowDialog(flow: PublishFlow, onFlow: (next: PublishFlow) => void = () => {}): ReactElement {
  const provider = PublishDialogs({ flow, onClose: () => {}, onChanged: () => {}, onFlow }) as ReactElement<{ children: ReactElement }>;
  return returned(returned(provider.props.children));
}

const TEST_SITE = { slug: "dr-a", displayName: "Α" };

test("UXF2-B5-A review R3: a publish opened with `test` starts its plan with «Δοκιμαστική δημοσίευση» ticked; without it the last publish decides", () => {
  const plan = flowDialog({ kind: "publish", site: TEST_SITE, info: ONLINE, test: true });
  assert.equal(plan.type, OperationDialog);
  assert.deepEqual((plan.props as { testOption?: { initial: boolean } }).testOption, { initial: true });
  const plain = flowDialog({ kind: "publish", site: TEST_SITE, info: ONLINE });
  assert.deepEqual((plain.props as { testOption?: { initial: boolean } }).testOption, { initial: false }, "a plain publish after a normal one");
  const afterTest = flowDialog({ kind: "publish", site: TEST_SITE, info: { ...ONLINE, test: true } });
  assert.deepEqual((afterTest.props as { testOption?: { initial: boolean } }).testOption, { initial: true }, "a plain publish after a test one");

  // A site never published: the first publish's dialog, then its plan, ticked the same.
  const first = flowDialog({ kind: "publish", site: TEST_SITE, info: { ...UNPUBLISHED_INFO, accountId: ACCOUNT }, test: true });
  assert.equal(first.type, ProvisionDialog);
  const firstPlan = returned(first);
  assert.equal(firstPlan.type, OperationDialog);
  assert.deepEqual((firstPlan.props as { testOption?: { initial: boolean } }).testOption, { initial: true });
});

test("UXF2-B5-A review R1/R3: the list's «Δοκιμαστική δημοσίευση…» runs the editor's publish ticked, or on the dashboard opens the publish with `test`; a hidden site says so instead", async () => {
  const published: boolean[] = [];
  const editor = { goTo: () => undefined, clear: async () => 0, undo: async () => undefined, publish: async (test: boolean) => void published.push(test), publishHold: () => "Η δημοσίευση δεν επιτρέπεται: x" };
  const inEditor = flowDialog({ kind: "missing", site: TEST_SITE, info: ONLINE, missingEditor: editor });
  assert.equal(inEditor.type, MissingDialog);
  const editorProps = inEditor.props as { testHold: string | null; onTestPublish: () => void };
  assert.equal(editorProps.testHold, "Η δημοσίευση δεν επιτρέπεται: x", "the editor's own reason holds it");
  editorProps.onTestPublish();
  assert.deepEqual(published, [true]);

  stubFetch(() => jsonResponse(500, { error: "x" }));
  const opened: PublishFlow[] = [];
  const onDashboard = flowDialog({ kind: "missing", site: TEST_SITE, info: ONLINE }, (next) => opened.push(next));
  const dashboardProps = onDashboard.props as { testHold: string | null; onTestPublish: () => void };
  assert.equal(dashboardProps.testHold, null);
  dashboardProps.onTestPublish();
  // The facts are read again first (here refused, so the ones it had are kept): the publish opens once that answer is in.
  for (let turn = 0; turn < 100 && opened.length === 0; turn += 1) await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(opened, [{ kind: "publish", site: TEST_SITE, info: ONLINE, test: true }]);

  const hidden = flowDialog({ kind: "missing", site: TEST_SITE, info: { ...ONLINE, offline: true } });
  assert.match(String((hidden.props as { testHold: string | null }).testHold), /κρυφός από το κοινό/);
});

test("UXF2-B5-A re-review: in the editor the guide's «Πρώτη δημοσίευση…» runs the editor's publish (held, saved first), not the plan directly", () => {
  const published: boolean[] = [];
  const opened: PublishFlow[] = [];
  const editor = { goTo: () => undefined, clear: async () => 0, undo: async () => undefined, publish: async (test: boolean) => void published.push(test), publishHold: () => null };
  const guide = flowDialog({ kind: "handover", site: TEST_SITE, info: ONLINE, missingEditor: editor }, (next) => opened.push(next));
  (guide.props as { onCommand: (command: string) => void }).onCommand("publish");
  assert.deepEqual(published, [false]);
  assert.deepEqual(opened, [], "the plan is not opened past the editor's hold and save");
});

test("UXF2-B5-A review R1: the ▾ menu's «Δοκιμαστική δημοσίευση…» is held back by the problems that hold «Δημοσίευση», and says why", () => {
  const publishing = [
    { label: "Δημοσίευση", publishes: true, onSelect: () => undefined },
    { label: "Δοκιμαστική δημοσίευση…", heldWhileBlocked: true, onSelect: () => undefined },
    { label: "Κατάσταση δημοσίευσης…", onSelect: () => undefined },
  ];
  const commands = { publishing } as unknown as SiteCommands;
  const shown = (publishBlocked: boolean) => publishMenuItems({ commands, editorApi: editorMenuFacts().editorApi, publishBlocked, publishBlockedReason: "Η δημοσίευση δεν επιτρέπεται: x" });
  const held = shown(true).find((item) => item.label === "Δοκιμαστική δημοσίευση…");
  assert.equal(held?.disabled, true);
  assert.equal(held?.hint, "Η δημοσίευση δεν επιτρέπεται: x");
  assert.equal(shown(true).find((item) => item.label === "Κατάσταση δημοσίευσης…")?.disabled, false, "the status is no publish");
  const free = shown(false).find((item) => item.label === "Δοκιμαστική δημοσίευση…");
  assert.equal(free?.disabled, false);
  assert.equal(free?.hint, undefined);
});

test("UXF2-B7-C B7-11: the settings' check is said in a visible hint the «Αποθήκευση» button points to, and «Διακοπή» says when it stops; neither has a title", () => {
  const markup = renderToStaticMarkup(createElement(SettingsDialog, { onClose: () => {} }));
  // Review R1: in the pinned footer, before the buttons, so it is seen without scrolling the long sheet.
  const footer = /<div class="admin-dialog-footer">([\s\S]*?)<\/div>/.exec(markup)?.[1] ?? "";
  const hint = /<p class="admin-dialog-hint cp-footer-hint" id="([^"]+)">Η αποθήκευση ελέγχει και ότι τα κλειδιά δουλεύουν\.<\/p>/.exec(footer);
  const hintId = hint?.[1];
  assert.ok(hintId, "the sentence is in the footer as a hint with an id");
  assert.ok(footer.indexOf(hint?.[0] ?? "") < footer.indexOf("<button"), "the hint comes above the buttons");
  const save = /<button type="submit"[^>]*>Αποθήκευση<\/button>/.exec(footer)?.[0] ?? "";
  assert.ok(save.includes(`aria-describedby="${hintId}"`), "the button points to the hint");
  assert.doesNotMatch(save, /title=/);
  const upgrade = readFileSync(resolve("src/app/(control-plane)/restoria/components/publish-upgrade-all-dialog.tsx"), "utf8");
  const stopButton = /<button type="button" className="admin-dialog-button" onClick=\{\(\) => void act\("stop"\)\}[^>]*>\s*\{ui\("([^"]+)"\)\}/.exec(upgrade);
  assert.equal(stopButton?.[1], "Διακοπή μετά τον τρέχοντα ιστότοπο");
  assert.doesNotMatch(stopButton?.[0] ?? "", /title=/);
});

test("UXF2-B7-C review R6: the row menu's «Προβολή δημοσιευμένου ιστότοπου» and «Προβολή αποθετηρίου στο GitHub» say they open a new tab, read through aria-describedby", () => {
  const markup = renderToStaticMarkup(createElement(SiteRow, { site: site("dr-b", { displayName: "Ιατρείο Β" }), now: NOW, nameOf: () => null, onAction: () => {}, info: ONLINE, badge: "online" as const }));
  for (const label of ["Προβολή δημοσιευμένου ιστότοπου", "Προβολή αποθετηρίου στο GitHub"]) {
    const item = new RegExp(`<li[^>]*aria-describedby="([^"]+)"[^>]*><span class="admin-menu-label">${label}<span id="([^"]+)" class="admin-menu-hint" aria-hidden="true">Ανοίγει σε νέα καρτέλα\\.</span>`).exec(markup);
    assert.ok(item, `${label} has the new-tab hint`);
    assert.equal(item[1], item[2], `${label} points to its hint`);
  }
  // A dialog's item keeps no such hint.
  assert.doesNotMatch(markup, /Κατάσταση δημοσίευσης…<span[^>]*class="admin-menu-hint"/);
});

/** UXF3-C14-Q (C1-03): the row button stays «Άνοιγμα» and names its target in the tooltip. */
test("UXF3-C14-Q: the row's «Άνοιγμα» button has the tooltip «Άνοιγμα στον επεξεργαστή»", () => {
  const markup = renderToStaticMarkup(createElement(SiteRow, { site: site("dr-b", { displayName: "Ιατρείο Β" }), now: NOW, nameOf: () => null, onAction: () => {}, info: ONLINE, badge: "online" as const }));
  assert.match(markup, /<a class="cp-button"[^>]*title="Άνοιγμα στον επεξεργαστή"[^>]*>Άνοιγμα<\/a>/);
});

/** UXF2-B5-C (B5-05): the Φόρμες tab's «Ρύθμιση ελέγχου κατά των spam…» opens a dialog about the check, not about the newsletter. */
test("UXF2-B5-C: the dialog opened with `turnstileFirst` is the spam check, the Brevo key waits in a closed fold", () => {
  const markup = renderToStaticMarkup(
    createElement(PublishDialogs, {
      flow: { kind: "brevoKey", site: { slug: "dr-a", displayName: "Ιατρείο Α" }, info: { ...ONLINE, domain: "dr-a.gr" }, turnstileFirst: true },
      onClose: () => {},
      onChanged: () => {},
      onFlow: () => {},
    }),
  );
  assert.match(text(markup), /Έλεγχος κατά των spam — Ιατρείο Α/);
  assert.match(text(markup), /Δεν χρειάζεται κλειδί\./);
  assert.equal(buttons(markup).filter(Boolean)[0], "Ρύθμιση ελέγχου", "the check's own button comes first (after the head's icon-only «X»)");
  const fold = /<details(?![^>]*\sopen)[^>]*>([\s\S]*?)<\/details>/.exec(markup);
  assert.ok(fold, "a closed fold");
  assert.match(text(fold[1]), /Έχω και newsletter \(κλειδί Brevo\)/);
  assert.match(fold[1], /type="password"/, "the key box is in the fold");
  assert.doesNotMatch(text(markup.replace(fold[0], "")), /newsletter|Brevo/i, "no newsletter outside the fold");
  assert.doesNotMatch(text(markup), /Πρώτα: «Σύνδεση τομέα…»/, "a site with a domain is not told to connect one");
});

test("UXF2-B5-C: without a domain the spam check dialog's first line says «Σύνδεση τομέα…» comes first", () => {
  const markup = renderToStaticMarkup(
    createElement(PublishDialogs, {
      flow: { kind: "brevoKey", site: { slug: "dr-a", displayName: "Ιατρείο Α" }, info: ONLINE, turnstileFirst: true },
      onClose: () => {},
      onChanged: () => {},
      onFlow: () => {},
    }),
  );
  assert.match(text(markup), /Πρώτα: «Σύνδεση τομέα…»\./);
});

test("UXF2-B5-C: the spam check's status lines never say the newsletter does not work", () => {
  assert.equal(brevoKeyStatusLine(false, false, true), "Ο ιστότοπος δεν έχει ακόμη έλεγχο κατά των spam.");
  assert.equal(brevoKeyStatusLine(true, true, true), "Ο ιστότοπος έχει έλεγχο κατά των spam.");
  assert.match(brevoKeyStatusLine(false, false), /newsletter/, "the dashboard's dialog keeps its lines");
  assert.deepEqual(brevoKeyButtonLabels(null, true), { save: "Αποθήκευση", turnstile: "Ρύθμιση ελέγχου" });
});

test("UXF2-B5-C (B5-07): the publish overview carries the site's connected domain", () => {
  const deploy = { mode: "provisioned", github: null, cloudflare: null, url: null, domain: "dr-a.gr", offline: false, detachedDomains: [], test: false } as unknown as SiteDeploy;
  assert.equal(publishInfoOf(deploy).domain, "dr-a.gr");
  assert.equal(publishInfoOf({ ...deploy, domain: null }).domain ?? null, null, "absent while no domain is connected");
});

/** Renders the «Κλειδί Brevo…» flow for a site without a domain, from the Φόρμες tab (`turnstileFirst`) or the dashboard. */
const brevoFlowMarkup = (turnstileFirst?: boolean) =>
  renderToStaticMarkup(
    createElement(PublishDialogs, {
      flow: { kind: "brevoKey", site: { slug: "dr-a", displayName: "Ιατρείο Α" }, info: ONLINE, ...(turnstileFirst === undefined ? {} : { turnstileFirst }) },
      onClose: () => {},
      onChanged: () => {},
      onFlow: () => {},
    }),
  );

test("UXF2-B5-C review F1: the «Πρώτα: «Σύνδεση τομέα…».» line carries that button, and only one is drawn", () => {
  const markup = brevoFlowMarkup(true);
  assert.match(markup, /Πρώτα: «Σύνδεση τομέα…»\.<\/p><div class="admin-dialog-actions"><button type="button" class="admin-dialog-button">Σύνδεση τομέα…<\/button>/);
  assert.equal(buttons(markup).filter((label) => label === "Σύνδεση τομέα…").length, 1);
});

test("UXF2-B5-C review F6, UXF3-Q C3-06: the dashboard's «Κλειδί Brevo…» without a domain keeps its title and its key box first, now with the «Πρώτα» line and the box disabled", () => {
  const markup = brevoFlowMarkup();
  assert.match(text(markup), /Κλειδί Brevo — Ιατρείο Α/);
  assert.doesNotMatch(text(markup), /Έλεγχος κατά των spam/);
  assert.match(text(markup), /Πρώτα: «Σύνδεση τομέα…»/, "the refusal is local, so the line comes before the paste");
  assert.doesNotMatch(markup, /<details/);
  assert.match(markup, /<input[^>]*type="password"[^>]*disabled=""/);
  assert.ok(markup.indexOf('type="password"') < markup.indexOf(">Μόνο έλεγχος Turnstile</button>"), "the key box comes first");
});

test("UXF3-Q C3-06: with no domain the key box and «Αποθήκευση» are disabled in both variants; nothing is sent", () => {
  const dialog = readFileSync(resolve("src/app/(control-plane)/restoria/components/brevo-key-dialog.tsx"), "utf8");
  assert.match(dialog, /const domainFirstShown = domainFirst;/);
  assert.doesNotMatch(dialog, /domainFirstShown = turnstileFirst/);
  assert.match(dialog, /disabled=\{domainFirst\}/);
  assert.match(dialog, /aria-disabled=\{pending !== null \|\| domainFirst \|\| undefined\}/);
  assert.match(dialog, /if \(pending !== null \|\| domainFirst\) return;/);
  const spam = brevoFlowMarkup(true);
  assert.match(spam, /<input[^>]*type="password"[^>]*disabled=""/);
  // UXF3-P2 review F6: the plain variant starts on «Σύνδεση τομέα…» (the key box waits), and «Αποθήκευση» says it waits.
  const plain = brevoFlowMarkup();
  assert.match(plain, /<button[^>]*data-autofocus=""[^>]*>Σύνδεση τομέα…<\/button>/);
  assert.doesNotMatch(plain, /<input[^>]*data-autofocus/);
  assert.match(plain, /<button type="submit"[^>]*aria-disabled="true"[^>]*>Αποθήκευση<\/button>/);
});

test("UXF2-B5-C review F2, F3: a saved key opens the fold with its line; the fold opens on the element itself before a focus moves into it", () => {
  const dialog = readFileSync(resolve("src/app/(control-plane)/restoria/components/brevo-key-dialog.tsx"), "utf8");
  assert.match(dialog, /if \(result\.value\.set\) setKeyFoldOpen\(true\);/);
  assert.match(dialog, /answer\?\.set \? <p className="admin-dialog-hint">\{ui\(BREVO_KEY_SET_LINE\)\}<\/p> : null/);
  assert.match(dialog, /if \(keyFold\.current\) keyFold\.current\.open = true;/);
  assert.match(dialog, /openKeyFold\(\);\s*setErrorPlace\("key"\);/);
  assert.match(dialog, /if \(place === "key" \|\| place === "save"\) openKeyFold\(\);/);
  assert.match(dialog, /<details ref=\{keyFold\} className="admin-dialog-field admin-details"/);
});

// ---------------------------------------------------------------------------------------------------------
// UXF2-B5-G (B5-16, B5-18): the key's creation steps, the organisation hint, the client panel's buttons

test("UXF2-B5-G (B5-16): before a key is saved the list has five numbered creation steps and bullets, no «☐»", () => {
  const markup = renderToStaticMarkup(createElement(KeyPermissionsList, { groups: undefined, keySaved: false }));
  assert.equal((markup.match(/<li class="cp-key-step"/g) ?? []).length, 5, "five steps");
  assert.match(markup, /<ol[^>]*>[\s\S]*Create Token[\s\S]*Create Custom Token[\s\S]*Token name: restoria-control-plane[\s\S]*Add more[\s\S]*Account Resources[\s\S]*Continue to summary/);
  assert.ok(!markup.includes("☐"), "no ballot box before a key is read");
  assert.equal((markup.match(/>•<\/span>/g) ?? []).length, REQUIRED_KEY_PERMISSIONS.length, "a bullet per permission");
  const saved = renderToStaticMarkup(createElement(KeyPermissionsList, { groups: [], keySaved: true }));
  assert.ok(!saved.includes('<li class="cp-key-step"'), "a saved key shows no creation steps");
});

test("UXF2-B5-G review F1, F5: the creation steps draw their numbers, after the link to the page they are done on", () => {
  const markup = renderToStaticMarkup(createElement(KeyPermissionsList, { groups: undefined, keySaved: false }));
  // The list's flex rule would take the marker away; the steps' own rule wins on specificity (two classes).
  assert.match(markup, /\.cp-key-permissions li \{ display: flex;/);
  assert.match(markup, /\.cp-key-permissions \.cp-key-step \{ display: list-item;/);
  assert.ok(markup.indexOf("Άνοιγμα της σελίδας API Tokens του Cloudflare") < markup.indexOf('<ol class="cp-key-steps"'), "the link comes first");
});

test("UXF2-B5-G (B5-16): «Οργανισμός GitHub» has its hint, read with the field", () => {
  const markup = renderToStaticMarkup(createElement(SettingsDialog, { onClose: () => {} }));
  const hint = "Το όνομα του οργανισμού στο github.com όπου μπαίνουν τα αντίγραφα των ιστότοπων (το δίνει ο τεχνικός σας).";
  assert.ok(markup.includes(hint));
  const input = /<input id="([^"]+)"[^>]*aria-describedby="([^"]+)"/.exec(markup.slice(markup.indexOf("Οργανισμός GitHub")));
  assert.ok(input && input[2].includes(`${input[1]}-hint`), "the input is described by the hint");
});

test("UXF2-B5-G (B5-18): the client panel's buttons carry the dashboard's names, rollback in the danger style with its reason when off", () => {
  const choice = { slug: "dr-b", displayName: "Ιατρείο Β", revision: 1, readOnly: false, broken: null };
  const draw = (info: SitePublishInfo) =>
    renderToStaticMarkup(createElement(ClientCloudflare, { site: choice, slug: "dr-b", overview: { ...OVERVIEW, sites: { "dr-b": info } } }));
  const live = draw(ONLINE);
  assert.ok(live.includes(`>${PUBLISH_MENU_LABELS.status}</button>`), "status by the dashboard's name");
  const rollback = new RegExp(`<button[^>]*class="cp-button cp-button-danger"[^>]*>${PUBLISH_MENU_LABELS.rollback}</button>`);
  assert.match(live, rollback);
  assert.ok(!live.includes("πρώτα «Επανεμφάνιση στο κοινό…»"), "no reason while rollback works");
  const hidden = draw({ ...ONLINE, offline: true });
  const button = hidden.match(rollback)?.[0] ?? "";
  assert.ok(button.includes('aria-disabled="true"'));
  const describedBy = /aria-describedby="([^"]+)"/.exec(button)?.[1];
  assert.ok(describedBy && hidden.includes(`<p id="${describedBy}" class="cp-muted">Ο ιστότοπος είναι κρυφός από το κοινό· πρώτα «Επανεμφάνιση στο κοινό…».</p>`), "the reason is read with the button");
  assert.ok(live.includes("Ιστότοπος στο Cloudflare (Worker)") && !live.includes(">Worker<"), "the Worker fact is named in words");
  assert.ok(!live.includes("τα ίδια παράθυρα"), "no «the same windows» hint");
});

// UXF2-B5-F: publish dialogs without dead ends

test("UXF2-B5-F (B5-15): the Doctor's key field is drawn open only when it is needed, else inside a closed fold; the field stays in the page so a typed key is still sent", () => {
  const field = (open: boolean) => renderToStaticMarkup(createElement(DoctorKeySection, { id: "k", value: "", open, onChange: () => {}, onCheck: () => {} }));
  const needed = field(true);
  assert.doesNotMatch(needed, /<details/, "open: the field itself, no fold");
  assert.match(needed, /<input[^>]*type="password"/);
  const folded = field(false);
  assert.match(folded, /<details(?![^>]*\bopen)[^>]*>\s*<summary>Έχω νέο κλειδί από τον ιατρό<\/summary>/);
  assert.match(folded, /<input[^>]*type="password"/);
  // Review R1: a key typed into the fold leaves it a fold (the dialog decides the fold per answer, not per keystroke).
  const typedIn = renderToStaticMarkup(createElement(DoctorKeySection, { id: "k", value: "abc", open: false, onChange: () => {}, onCheck: () => {} }));
  assert.match(typedIn, /<details/);
});

test("UXF2-B5-F (B5-20, B5-12): a refusal that names another command offers a button for it, not «Έλεγχος ξανά»; a lost answer calls the check «Έλεγχος κατάστασης»", () => {
  const next = (code: string | null) => renderToStaticMarkup(createElement(RefusalNextButton, { code, lost: false, onCommand: () => {}, onCheckAgain: () => {} }));
  assert.deepEqual(buttons(next("offline")), ["Επανεμφάνιση στο κοινό…"]);
  assert.deepEqual(buttons(next("busy")), ["Κατάσταση δημοσίευσης…"]);
  assert.deepEqual(buttons(next("not_provisioned")), ["Πρώτη δημοσίευση…"]);
  assert.deepEqual(buttons(next("provider_error")), ["Έλεγχος ξανά"]);
  // Without an opener (a dialog the flows do not hand it to) the old button stays.
  const bare = renderToStaticMarkup(createElement(RefusalNextButton, { code: "offline", lost: false, onCheckAgain: () => {} }));
  assert.deepEqual(buttons(bare), ["Έλεγχος ξανά"]);
  const lost = renderToStaticMarkup(createElement(RefusalNextButton, { code: null, lost: true, onCommand: () => {}, onCheckAgain: () => {} }));
  assert.deepEqual(buttons(lost), ["Έλεγχος κατάστασης"]);
});

test("UXF2-B5-F (B5-20): the flows hand a refusal's command on; in the editor «Πρώτη δημοσίευση…» goes the editor's way (held, saved first), not straight to a plan", () => {
  const published: boolean[] = [];
  const opened: PublishFlow[] = [];
  const editor = { goTo: () => undefined, clear: async () => 0, undo: async () => undefined, publish: async (test: boolean) => void published.push(test), publishHold: () => null };
  const dialog = flowDialog({ kind: "offline", site: TEST_SITE, info: ONLINE, missingEditor: editor }, (next) => opened.push(next));
  assert.equal(dialog.type, OperationDialog);
  const onCommand = (dialog.props as { onCommand?: (command: string) => void }).onCommand;
  assert.equal(typeof onCommand, "function");
  onCommand?.("publish");
  assert.deepEqual(published, [false]);
  assert.deepEqual(opened, [], "no plan is opened past the editor's hold and save");
});

test("UXF2-B5-F review R2: a refusal whose reason names another cause keeps «Έλεγχος ξανά»", () => {
  const next = (code: string, reason: string | null) => renderToStaticMarkup(createElement(RefusalNextButton, { code, reason, lost: false, onCommand: () => {}, onCheckAgain: () => {} }));
  assert.deepEqual(buttons(next("not_provisioned", "no_cloudflare_access")), ["Έλεγχος ξανά"], "an attached site the key cannot reach is not offered a first publish");
  assert.deepEqual(buttons(next("busy", "dpapi_timeout")), ["Έλεγχος ξανά"], "settings not read yet: try again");
  assert.deepEqual(buttons(next("busy", "build_running")), ["Κατάσταση δημοσίευσης…"]);
});

test("UXF2-B5-F review R3: the domain and rollback runs get the refusal's command too; the editor's first publish still goes the editor's way", () => {
  const published: boolean[] = [];
  const editor = { goTo: () => undefined, clear: async () => 0, undo: async () => undefined, publish: async (test: boolean) => void published.push(test), publishHold: () => null };
  for (const kind of ["domain", "rollback"] as const) {
    const dialog = flowDialog({ kind, site: TEST_SITE, info: ONLINE, missingEditor: editor });
    const onCommand = (dialog.props as { onCommand?: (command: string) => void }).onCommand;
    assert.equal(typeof onCommand, "function", kind);
    onCommand?.("publish");
  }
  assert.deepEqual(published, [false, false]);
});

test("UXF2-B5-F (B5-27): a failed version list offers «Δοκιμή ξανά» beside «Άκυρο»; a list that loaded does not", () => {
  const actions = (error: string | null, hasChoices: boolean) =>
    renderToStaticMarkup(createElement(RollbackActions, { error, hasChoices, canContinue: hasChoices, onClose: () => {}, onRetry: () => {}, onContinue: () => {} }));
  assert.deepEqual(buttons(actions("Δεν φορτώθηκαν.", false)), ["Άκυρο", RETRY_READ_LABEL]);
  assert.deepEqual(buttons(actions(null, true)), ["Άκυρο", "Συνέχεια"]);
});

test("UXF2-B5-F (B5-32): only the domain field opens the URL keyboard; the Google code field has the normal one", () => {
  const field = (kind: "domain" | "google") => renderToStaticMarkup(createElement(DomainFormField, { id: "f", kind, label: "Τομέας", hint: "x", value: "", problem: undefined, onChange: () => {} }));
  assert.match(field("domain"), /inputMode="url"/);
  assert.doesNotMatch(field("google"), /inputMode/i);
});

test("UXF3-L (C3-05): the Doctor's key field offers the printed guide, and Enter in the key box checks the key instead of starting the run", () => {
  const parts = readFileSync(resolve("src/app/(control-plane)/restoria/components/publish-dialog-parts.tsx"), "utf8");
  const field = parts.slice(parts.indexOf("export function DoctorKeyField"), parts.indexOf("export function DoctorKeySection"));
  assert.match(field, /PRINT_SHEET_LABEL/);
  assert.match(field, /printBuildKeySheet\(\)/);
  assert.match(field, /onKeyDown/);
  assert.match(field, /event\.key !== "Enter"/);
  assert.match(field, /event\.preventDefault\(\)/);
  // A print that did not open is said in a live region that is already in the page (UXF3-L review).
  assert.match(field, /<div role="status">\s*\{printFailed \?/);
  const markup = renderToStaticMarkup(createElement(DoctorKeySection, { id: "k", value: "", open: true, onChange: () => {}, onCheck: () => {} }));
  assert.deepEqual(buttons(markup), ["Εκτύπωση οδηγίας κλειδιού κατασκευής…", "Έλεγχος κλειδιού"]);
});

test("UXF3-O C3-14: the domain form opened from the plan goes back to the plan on «Άκυρο»; «Άλλος τομέας ή κωδικός Google…» names its button", () => {
  const dialog = readFileSync(resolve("src/app/(control-plane)/restoria/components/publish-domain-dialog.tsx"), "utf8");
  assert.ok(dialog.includes("onSelect: () => openForm(false, {}, true)"), "the plan's button marks the form as opened from the plan");
  assert.ok(dialog.includes("onClick={openedFromPlan ? backToPlan : onClose}"), "«Άκυρο» goes back only from the plan");
  assert.equal(OTHER_DOMAIN_LABEL, "Άλλος τομέας ή κωδικός Google…");
});

test("RS-UI-E18-b: an operation's refusal is one banner just above the dialog's buttons, with the settings button in it", () => {
  const source = readFileSync(resolve("src/app/(control-plane)/restoria/components/publish-operation-dialog.tsx"), "utf8");
  const errorBranch = source.slice(source.indexOf('{phase.kind === "error" ? ('), source.indexOf("<WordsLink />"));
  assert.match(errorBranch, /<Banner[\s\S]{0,60}title=\{ui\("Δεν έγινε: \{title\}"[\s\S]{0,700}<\/Banner>\s*<div className="admin-dialog-actions">/);
  assert.doesNotMatch(errorBranch, /admin-dialog-error cp-form-alert|role="alert"/);
  // The banner's one action: the settings when a message names them, else the refusal's way on («Κατάσταση δημοσίευσης…», «Έλεγχος ξανά»): both inside it.
  const banner = errorBranch.slice(errorBranch.indexOf("<Banner"), errorBranch.indexOf("</Banner>"));
  assert.match(banner, /<SettingsForMessages[\s\S]*otherwise=\{<RefusalNextButton /);
  assert.equal(errorBranch.split("<RefusalNextButton").length - 1, 1, "the way on is the banner's action, not one of the row's buttons");
  assert.equal(errorBranch.split("<SettingsForMessages").length - 1, 1, "the settings button is the banner's action, not one of the row's buttons");
  assert.match(banner, /refusalWords\(phase\.code, phase\.message\)/, "the sentence is in the interface language");
});

test("E06/E13: a finished operation's «Κλείσιμο» is the one filled button, its next step is quiet; «Νέα κατασκευή» alone is filled", () => {
  const close = (focus: boolean, weight: "quiet" | "main") => createElement("button", { className: weight === "main" ? "admin-dialog-primary" : "admin-dialog-quiet" }, "Κλείσιμο", focus ? "" : null);
  const markup = renderToStaticMarkup(createElement(DoneActions, { action: { label: "Κατάσταση δημοσίευσης…", onSelect: () => {} }, close }));
  assert.match(markup, /admin-dialog-quiet"[^>]*>Κατάσταση δημοσίευσης…/);
  assert.match(markup, /admin-dialog-primary"[^>]*>Κλείσιμο/);
  const source = ["publish-operation-dialog.tsx", "publish-operation-dialog-parts.tsx"].map((file) => readFileSync(resolve("src/app/(control-plane)/restoria/components", file), "utf8")).join(String.fromCharCode(10));
  assert.match(source, /admin-dialog-primary" onClick=\{\(\) => void plan\(\{ rebuild: true \}\)\}/);
});

test("E12/E18: the status check shows the spinner with its words; the key prompt is a banner with a link to Cloudflare's keys", () => {
  const working = renderToStaticMarkup(createElement(Working, { text: "Γίνεται έλεγχος…" }));
  assert.match(working, /kit-spinner[\s\S]*Γίνεται έλεγχος…/);
  const note = renderToStaticMarkup(createElement(KeyWideningNote, { problem: "Το κλειδί Cloudflare φτάνει μόνο σε συγκεκριμένους λογαριασμούς." }));
  assert.match(note, /kit-banner/);
  assert.match(note, /role="note"/, "always shown, so not announced as an alert");
  assert.match(note, /<a [^>]*href="https:\/\/dash\.cloudflare\.com\/profile\/api-tokens"[^>]*target="_blank"/);
  assert.match(note, /All accounts/, "the clicks are kept, folded");
});

test("RS-UI-E04: an empty activity log is the kit's empty state, said once to a screen reader", () => {
  const markup = renderToStaticMarkup(createElement(EmptyLog));
  assert.ok(markup.includes('<div aria-hidden="true"><div class="kit-empty">'), markup);
  assert.ok(text(markup).includes(`Καμία ενέργεια ακόμη${auditStatusText([], false, false)}`), "its title over the live line's sentence");
});

test("RS-UI-E16-b: each row has exactly one status chip, with a dot; its other states are muted lines and «Άνοιγμα» is not filled", () => {
  const row = (extra: Parameters<typeof site>[1], info: SitePublishInfo, badge: "online" | null = null) =>
    renderToStaticMarkup(createElement(SiteRow, { site: site("dr-a", extra), now: NOW, nameOf: () => null, onAction: () => {}, info, badge })).replace(/<style[^>]*>[^<]*<[/]style>/g, "");
  const chip = (tone: string, label: string) => `<span class="kit-pill kit-pill-${tone}" data-tone="${tone}"><span class="kit-pill-dot" aria-hidden="true"></span>${label}</span>`;
  const bare = { ...ONLINE, lastBackupAt: null, test: true, provisioned: true };
  const neverBackedUp = row({}, bare);
  assert.ok(neverBackedUp.includes(chip("warn", "Χωρίς αντίγραφο ασφαλείας")), neverBackedUp);
  assert.ok(row({}, { ...ONLINE, lastBackupAt: new Date(NOW).toISOString() }).includes(chip("local", "Μόνο στον υπολογιστή")));
  const linked = row({ readOnly: true }, bare);
  assert.ok(linked.includes(chip("local", "Μόνο στον υπολογιστή")) && linked.includes('<p class="cp-muted">Μόνο για ανάγνωση</p>'), linked);
  assert.ok(neverBackedUp.includes('<p class="cp-muted">Δοκιμαστική</p>'));
  for (const markup of [neverBackedUp, linked, row({}, ONLINE, "online")]) {
    assert.equal(markup.split('class="kit-pill ').length - 1, 1, markup);
    assert.ok(markup.includes('class="kit-pill-dot"') && !markup.includes("cp-button-primary"), markup);
  }
  assert.ok(DASHBOARD_STYLES.includes(`.cp-site-row:hover { background: ${P.surfaceAlt}; }`));
  assert.ok(DASHBOARD_STYLES.includes(".cp-site-row .cp-muted { font-size: var(--rs-text-sm); }"));
});

test("RS-UPG-SAFE-j: the page differences' texts, and the answer is read as an operation's", async () => {
  assert.equal(DIFFERENCES_TITLE, "Διαφορές σελίδων");
  assert.equal(differencesIntro(2, 12), "Η αναβάθμιση σταμάτησε: 2 από 12 προβολές σελίδων διαφέρουν από τον ιστότοπο όπως είναι τώρα. Δεν στάλθηκε τίποτα.");
  assert.equal(differenceHeading({ path: "/el", width: 390, scheme: "dark" }), "/el · 390 px · σκοτεινό");
  assert.equal(differenceHeading({ path: "/en", width: 1280, scheme: "light" }), "/en · 1280 px · φωτεινό");
  assert.deepEqual([beforeAlt("/el"), afterAlt("/el")], ["Πριν: /el", "Μετά: /el"]);
  assert.equal(allowedDifferencesLine(["Α", "Β"]), "Επιτρεπόμενες διαφορές (δεν μετράνε): Α, Β");
  assert.equal(pictureUrl("dr a", "000-390-dark-before.png"), "/restoria/api/sites/dr%20a/upgrade/pictures/000-390-dark-before.png");
  assert.equal(ACCEPT_DIFFERENCES_LABEL, "Αποδοχή αυτών των διαφορών");

  const request = acceptDifferencesRequest({}, { planHash: "p".repeat(64), differencesHash: "d".repeat(64) });
  assert.deepEqual(request, { confirm: true, planHash: "p".repeat(64), acceptDifferences: "d".repeat(64) });
  const differences = { operation: "upgrade", slug: "dr-a", planHash: "p", differencesHash: "d", views: 4, pages: [], allowed: [] };
  const calls = stubFetch(() => jsonResponse(200, { kind: "differences", differences }));
  assert.deepEqual(await operationRequest("dr-a", "upgrade", request), { ok: true, value: { kind: "differences", differences } });
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), request);
});

test("RS-UPG-SAFE-j: each differing view shows both pictures; the cancel comes first, the accept after it", () => {
  const page = { path: "/el", width: 390, scheme: "dark" as const, before: "001-390-dark-before.png", after: "001-390-dark-after.png" };
  const draw = (allowed: string[]) =>
    renderToStaticMarkup(
      createElement(DifferencesScreen, {
        differences: { operation: "upgrade", slug: "dr-a", planHash: "p", differencesHash: "d", views: 4, pages: [page], allowed },
        closeButton: createElement("button", null, "Άκυρο"),
        onAccept: () => undefined,
      }),
    );
  const html = draw([]);
  assert.match(html, /<h3>\/el · 390 px · σκοτεινό<\/h3>/);
  assert.match(html, /<figcaption>Πριν<\/figcaption><img src="\/restoria\/api\/sites\/dr-a\/upgrade\/pictures\/001-390-dark-before\.png" alt="Πριν: \/el" loading="lazy"\/>/);
  assert.match(html, /<figcaption>Μετά<\/figcaption><img [^>]*alt="Μετά: \/el"/);
  assert.ok(html.indexOf(">Άκυρο<") < html.indexOf(">Αποδοχή αυτών των διαφορών<"));
  assert.ok(!html.includes("Επιτρεπόμενες"));
  assert.ok(draw(["Το έτος του © στο υποσέλιδο"]).includes("Επιτρεπόμενες διαφορές (δεν μετράνε): Το έτος του © στο υποσέλιδο"));
  // The cancel is the default: it is the button the dialog focuses (`closeButton(true)`), and nothing is sent by it.
  const source = readFileSync(resolve(process.cwd(), "src/app/(control-plane)/restoria/components/publish-operation-dialog.tsx"), "utf8");
  assert.match(source, /<DifferencesScreen\s+differences=\{phase\.differences\}\s+closeButton=\{closeButton\(true\)\}/);
});

test("RS-UPG-SAFE-l: the live compare opens the differences screen to look at only, with the pictures in time order", async () => {
  const page = { path: "/el", width: 390, scheme: "light", before: "000-390-light-before.png", after: "000-390-light-after.png", lines: [] };
  const result = { views: 4, identical: 3, differences: [page], allowed: ["copyright-year"], unloaded: [] };
  const saved = { kind: "live", engineSha: "e", at: "2026-11-28T10:00:00.000Z", result, differencesHash: "d" };
  const calls = stubFetch(() => jsonResponse(200, saved));
  const read = await liveDifferencesRequest("dr-a");
  assert.equal(calls[0].url, "/restoria/api/sites/dr-a/upgrade/compare");
  assert.ok(read.ok && read.value.kind === "differences");
  const { pages, allowed, planHash } = read.value.differences;
  assert.equal(read.value.differences.live, true);
  assert.equal(pictureUrl("dr-a", "000-390-light-before.png", true), "/restoria/api/sites/dr-a/upgrade/pictures/000-390-light-before.png?kind=live");
  // The compare's «before» side is the live site, which is what the Owner sees after the deploy.
  assert.deepEqual(pages, [{ path: "/el", width: 390, scheme: "light", before: "000-390-light-after.png", after: "000-390-light-before.png" }]);
  assert.deepEqual([allowed, planHash], [["Το έτος του © στο υποσέλιδο"], ""]);
  const html = renderToStaticMarkup(createElement(DifferencesScreen, { differences: read.value.differences, closeButton: createElement("button", null, "Κλείσιμο") }));
  assert.ok(!html.includes("Αποδοχή αυτών των διαφορών"));
  stubFetch(() => jsonResponse(200, { compare: null }));
  assert.equal((await liveDifferencesRequest("dr-a")).ok, false);
});

test("«Αποδοχή αυτών των διαφορών» hands the run to the activity tray like the first run, and the tray offers «run again» only for a known flow", () => {
  const dialog = readFileSync(resolve(process.cwd(), "src/app/(control-plane)/restoria/components/publish-operation-dialog.tsx"), "utf8");
  assert.match(dialog, /if \(onHandOff && plan\) \{\s+onHandOff\(\{ plan, startedAt, request \}\);\s+return;/);
  const tray = readFileSync(resolve(process.cwd(), "src/app/(control-plane)/restoria/components/publish-tray.tsx"), "utf8");
  assert.match(tray, /canRunAgain: tray\.flowKind !== null/);
});

test("the upgrade texts say the pages are compared first, which can take over 20 minutes", () => {
  assert.match(elapsedRunLine("upgrade", 0, 42_000), /συγκρίνονται πρώτα.*πάνω από 20 λεπτά/);
  const dialogs = readFileSync(resolve(process.cwd(), "src/app/(control-plane)/restoria/components/publish-dialogs.tsx"), "utf8");
  assert.match(dialogs, /Πρώτα συγκρίνονται οι σελίδες του.*πάνω από 20 λεπτά/);
});

test("RS-UPG-SAFE-q: «Επαναφορά προηγούμενης μηχανής…» is offered only with a verified earlier engine on a site that is not hidden, and posts to its own route", async () => {
  const site = { readOnly: false, broken: null };
  const info: SitePublishInfo = { ...UNPUBLISHED_INFO, provisioned: true, previousEngine: "e".repeat(40) };
  for (const offered of [info, { ...info, attached: true }]) {
    const actions = publishMenuActions(site, offered);
    assert.equal(actions[actions.indexOf("rollback") + 1], "engineRollback");
  }
  for (const without of [{ ...info, previousEngine: null }, { ...info, previousEngine: undefined }, { ...info, offline: true }]) {
    assert.ok(!publishMenuActions(site, without).includes("engineRollback"));
  }
  assert.equal(PUBLISH_MENU_LABELS.engineRollback, "Επαναφορά προηγούμενης μηχανής…");
  assert.deepEqual(PUBLISH_MENU_PARTS.flatMap((part) => part).sort(), Object.keys(PUBLISH_MENU_LABELS).sort());
  assert.ok(PUBLISH_MENU_PARTS[2].includes("engineRollback") && DANGEROUS_PUBLISH_ACTIONS.includes("engineRollback"));
  assert.equal(publishActionProblem("engineRollback", { ...info, upgradeProblem: "x" }), "x");

  const github = { repo: "org/dr-a", engineSha: "b".repeat(40), engineHistory: [{ engineSha: "a".repeat(40), siteCommit: "c".repeat(40), at: "2026-11-20T10:00:00.000Z", verifiedLive: true }] };
  const deploy = { mode: "operator", github, cloudflare: null, url: null, domain: null, offline: false, detachedDomains: [], test: false, changedAt: null } as const;
  assert.equal(publishInfoOf(deploy).previousEngine, "a".repeat(40));

  const calls = stubFetch(() => jsonResponse(200, { kind: "plan", plan: PLAN }));
  await operationRequest("dr-a", "engine_rollback", {});
  assert.equal(calls[0].url, "/restoria/api/sites/dr-a/engine-rollback");
  const source = readFileSync(resolve(process.cwd(), "src/app/(control-plane)/restoria/components/publish-dialogs.tsx"), "utf8");
  assert.match(source, /publishing\("engine_rollback", "engineRollback", menuTitle\(PUBLISH_MENU_LABELS\.engineRollback\), ENGINE_ROLLBACK_DESCRIPTION\)/);
});
