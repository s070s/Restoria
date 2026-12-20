import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { ClientEmail } from "../components/client-email";
import { ClientPanel } from "../components/client-panel";
import { ClientsScreen } from "../components/clients-screen";
import { EMPTY_ACCOUNTS, filledAccountCount, hasAnyAccount } from "./client-accounts";
import {
  accountsSummary,
  clientsNoticeLink,
  clientsNoticeText,
  clientsScreenParts,
  EMAIL_LOG_EMPTY,
  EMPTY_CLIENTS,
  INTAKE_MOVED_LINK_LABEL,
  TASKS_HINT,
} from "./clients-copy";
import { newParamKind, NEW_FILE_VALUE, NEW_PARAM } from "./dashboard-copy";
import { setUiLanguage, ui } from "@/lib/ui-text";

/** UXF2-B12-G: the layout of «Πελάτες» (B1-18 … B1-24, with B2-23 and B2-25 as duplicates). */

afterEach(async () => {
  await setUiLanguage("el");
});

const RESTORIA = join(process.cwd(), "src", "app", "(control-plane)", "restoria");
const source = (path: string) => readFileSync(join(RESTORIA, path), "utf8").replace(/\s+/g, " ").replace(/\s*([(){},])\s*/g, "$1");
/** The screen and its `-parts` file read together: the split moved regions of the markup into the parts file. */
const screenSource = () => `${source("components/clients-screen-parts.tsx")} ${source("components/clients-screen.tsx")}`;
const render = (element: ReactElement) => renderToStaticMarkup(element).replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");

const client = { id: 1, name: "Δρ. Ελένη", status: "prospect" as const, specialtyId: "", city: "", email: "", phone: "", notes: "", siteSlug: "", sampleSlug: "", sampleSeed: null, sampleMadeAt: null, createdAt: "", updatedAt: "" };
const overview = { settings: { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null }, sites: {} };
const noop = () => {};
const panel = (accounts?: unknown) =>
  render(createElement(ClientPanel, { detail: { client: { ...client, accounts }, tasks: [], emails: [], files: [] }, sites: [], overview, onSaved: noop } as never));

test("B1-18: with no client the screen draws no filters, no list, no panel and no «Διαλέξτε…» text, only the one empty block", () => {
  assert.deepEqual(clientsScreenParts(0), { filters: false, list: false, panel: false, emptyBlock: true });
  assert.equal(EMPTY_CLIENTS, "Δεν υπάρχει ακόμη καμία καρτέλα πελάτη.");
});

test("B1-18: a new card on an empty list shows the panel, a stored client brings the filters back", () => {
  assert.deepEqual(clientsScreenParts(0, true), { filters: false, list: false, panel: true, emptyBlock: false });
  assert.deepEqual(clientsScreenParts(2), { filters: true, list: true, panel: true, emptyBlock: false });
});

test("B1-19: the required-field legend is a wide cell of the form, so «Όνομα» starts at the form's left edge", () => {
  assert.match(panel(), /<form[^>]*class="cp-clients-form"[^>]*><div class="cp-clients-wide"><p class="required-legend">/);
});

test("B1-20: the accounts are a closed fold naming how many are filled in, and the tasks say they are saved at once", () => {
  assert.equal(filledAccountCount(EMPTY_ACCOUNTS), 0);
  assert.equal(filledAccountCount({ ...EMPTY_ACCOUNTS, google: { login: "a@b.gr", recovery: "" }, brevo: { login: "", recovery: "χαρτί" } }), 2);
  assert.equal(accountsSummary(2), "Λογαριασμοί (2 συμπληρωμένοι)");
  // One account is singular in Greek (review R3); the count and «anything written» share one rule (review R5).
  assert.equal(accountsSummary(1), "Λογαριασμοί (1 συμπληρωμένος)");
  const oneFilled = { ...EMPTY_ACCOUNTS, registrar: { login: "", recovery: "χαρτί" } };
  assert.equal(filledAccountCount(oneFilled), 1);
  assert.equal(hasAnyAccount(oneFilled), true);
  assert.equal(hasAnyAccount(EMPTY_ACCOUNTS), false);
  const html = panel();
  assert.match(html, /<details class="cp-clients-wide cp-clients-advanced">/);
  assert.match(html, /<summary>Λογαριασμοί \(0 συμπληρωμένοι\)<\/summary>/);
  assert.ok(TASKS_HINT.endsWith("Οι εργασίες αποθηκεύονται αμέσως."));
  assert.match(html, /Οι εργασίες αποθηκεύονται αμέσως\./);
});

test("B1-20: the accounts fold opens itself on an account problem, as FoldedGroup does", () => {
  assert.match(source("components/client-panel.tsx"), /<details className="cp-clients-wide cp-clients-advanced"open={userOpen||accountsMessage!==null}/);
});

test("B1-21: «Διαγραφή» of a client is a danger button at the end of the row", () => {
  assert.match(panel(), /<button type="button" class="cp-button cp-button-danger cp-clients-delete"/);
  assert.match(screenSource(), /\.cp-clients-delete\{margin-inline-start: ?auto;\}/);
  // «Αποθηκεύτηκε.» stays beside «Αποθήκευση»: the status comes before «Διαγραφή», the row's last cell (review R4).
  assert.match(panel(), /<\/button><p role="status" class="cp-muted"><\/p><button type="button" class="cp-button cp-button-danger cp-clients-delete"[^>]*>Διαγραφή<\/button><\/div>/);
});

test("B1-18: deleting the last client moves the focus to the empty block's «Νέα καρτέλα πελάτη» (review R6)", () => {
  const screen = screenSource();
  assert.match(screen, /focusEmptyBlock\.current = clients\.every\(\(client\)=> client\.id === clientId\);/);
  assert.match(screen, /if\(!parts\.emptyBlock \|\| !focusEmptyBlock\.current\)return; focusEmptyBlock\.current = false; emptyBlockButton\.current\?\.focus\(\);/);
  assert.match(screen, /<button ref=\{emptyBlockButton\}/);
});

test("B1-22: «Εκκαθάριση…» sits in a ⋯ menu with its hint, no permanent hint stands in the toolbar", () => {
  const cleanup = source("components/client-cleanup.tsx");
  assert.match(cleanup, /<MenuButton label=\{MORE_LABEL\}items=\{items\}/);
  assert.match(cleanup, /label: CLEANUP_LABEL,hint: ui\(CLEANUP_HINT/);
  assert.doesNotMatch(cleanup, /cp-clients-cleanup/);
});

test("B1-23: the page has the editor-language switch beside the theme switch", () => {
  assert.match(screenSource(), /<UiLanguageSwitch \/> ?<ThemeSwitch \/>/);
});

test("B1-24: the moved-form notice names «Νέος ιστότοπος…» → «Από αρχείο…» and links to the dashboard's file row", () => {
  const text = clientsNoticeText("intake-moved");
  assert.ok(text?.includes("«Νέος ιστότοπος…»") && text.includes("«Από αρχείο…»"));
  assert.equal(INTAKE_MOVED_LINK_LABEL, "Άνοιγμα");
  assert.equal(clientsNoticeLink("intake-moved"), "/restoria?new=file");
  assert.equal(clientsNoticeLink("nothing"), null);
});

test("B1-24: the dashboard reads ?new=file beside ?new=client", () => {
  assert.equal(NEW_PARAM, "new");
  assert.equal(NEW_FILE_VALUE, "file");
  assert.equal(newParamKind("file"), "file");
  assert.equal(newParamKind("client"), "client");
  assert.equal(newParamKind("other"), null);
  assert.equal(newParamKind(["file"]), null);
});

test("RS-UI-E04-c: no client, no match and an empty email log are the kit's empty state; so is the empty library", () => {
  const screen = createElement(ClientsScreen, { initialClients: [], sites: [], initialOverview: overview });
  const empty = render(createElement(AppRouterContext.Provider, { value: { replace: noop, push: noop } as never }, screen));
  assert.ok(empty.includes(`<p class="kit-empty-title">Έτοιμοι για τον πρώτο πελάτη</p><p class="kit-empty-text">${EMPTY_CLIENTS}</p><div class="kit-empty-action"><button type="button" class="cp-button cp-button-primary">Νέα καρτέλα πελάτη</button></div>`), empty);
  // The search is the screen's own state, so the no-match block and the library's (its list is loaded after the first draw) are read in the source.
  const clients = screenSource();
  assert.ok(clients.includes("<EmptyState title={NO_MATCH_TITLE}text={deferredQuery.trim()? NO_MATCH : NO_STATUS_MATCH}"), "the no-match block");
  assert.ok(clients.includes('setQuery(""); setStatus("all");'), "«Καθαρισμός αναζήτησης» empties the box and the status filter");
  assert.ok(source("components/library-dialog.tsx").includes("<EmptyState title={LIBRARY_EMPTY_TITLE}text={LIBRARY_EMPTY_TEXT}"), "the library's block");
  const email = render(createElement(ClientEmail, { detail: { client, tasks: [], emails: [], files: [] }, onChanged: noop } as never));
  assert.ok(email.includes(`<div class="kit-empty"><p class="kit-empty-title">Κανένα email ακόμη</p><p class="kit-empty-text">${EMAIL_LOG_EMPTY}</p></div>`), email);
});

test("every new sentence has its English", async () => {
  await setUiLanguage("en");
  for (const greek of [EMPTY_CLIENTS, TASKS_HINT, INTAKE_MOVED_LINK_LABEL]) {
    assert.notEqual(ui(greek), greek, greek);
  }
  assert.equal(accountsSummary(2), "Accounts (2 filled in)");
  assert.equal(accountsSummary(1), "Accounts (1 filled in)");
  assert.equal(clientsNoticeText("intake-moved"), "Form import is now on the main page: “New site…” → “From a file…”.");
});

test("UXF3-C14-M (C1-08): the title block of «Πελάτες» is the dashboard's `cp-dash-title`, so the language switch is not mid-header", () => {
  assert.match(screenSource(), /<header className="cp-dash-header"> <div className="cp-dash-title">/);
});

test("UXF3-C14-M (C1-06): an empty list has one primary button, the box's; the toolbar's is plain", () => {
  const screen = screenSource();
  assert.match(screen, /className=\{parts\.emptyBlock \? "cp-button" : "cp-button cp-button-primary"\}aria-describedby=\{newHintId\}/);
  assert.match(screen, /<button ref=\{emptyBlockButton\}type="button" className="cp-button cp-button-primary"/);
});
