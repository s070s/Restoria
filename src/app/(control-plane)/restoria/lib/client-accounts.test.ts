/**
 * «Λογαριασμοί» (plan 62 Phase 3): the Doctor's account logins and where his 2FA and recovery codes are kept — never a
 * password — through the client file, «Νέος πελάτης…», «Πελάτες», `site.json`'s handoff block, and the live checks of
 * «Οδηγός παράδοσης…». No network.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ClientSiteSheet } from "../components/client-dialog";
import { ClientPanel } from "../components/client-panel";
import type { StepReport } from "../publish/types";
import {
  accountsForFile,
  accountsFromStoredText,
  accountsProblem,
  cleanAccounts,
  EMPTY_ACCOUNTS,
  hasAnyAccount,
  MAX_ACCOUNT_LOGIN,
  storedAccountsText,
  type ClientAccounts,
} from "./client-accounts";
import { clientFileFromForm, clientFormFromPreset, clientFormFromRecord, EMPTY_CLIENT_FORM } from "./client-form";
import { handoffOfPreset, parseClientPreset, parseHandoff } from "./client-preset";
import { checksFromDomainPlan, NOTHING_CHECKED } from "./handover-checks";

const SITE = { displayName: "Ιατρείο Πέτρου", slug: "dr-petrou" };

const ACCOUNTS: ClientAccounts = {
  ...EMPTY_ACCOUNTS,
  cloudflare: { login: "info@iatreio.gr", recovery: "κινητό ιατρού · χαρτί στο ιατρείο" },
  registrar: { login: "papaki.gr · info@iatreio.gr", recovery: "" },
};

test("the accounts are cleaned leniently, too long is named, and only filled parts are kept", () => {
  assert.deepEqual(cleanAccounts("not accounts"), EMPTY_ACCOUNTS);
  assert.deepEqual(cleanAccounts({ google: { login: "  a@b.gr \n x ", recovery: 7 }, other: { login: "ignored" } }).google, { login: "a@b.gr x", recovery: "" });
  assert.equal(hasAnyAccount(EMPTY_ACCOUNTS), false);
  assert.equal(hasAnyAccount(ACCOUNTS), true);
  assert.equal(accountsProblem(ACCOUNTS), null);
  const tooLong = accountsProblem({ ...EMPTY_ACCOUNTS, registrar: { login: "x".repeat(MAX_ACCOUNT_LOGIN + 1), recovery: "" } });
  assert.deepEqual([tooLong?.kind, tooLong?.part], ["registrar", "login"]);
  assert.match(tooLong?.message ?? "", /Καταχωρητής · Στοιχεία εισόδου: έως 120 χαρακτήρες/);
  assert.deepEqual(accountsForFile(ACCOUNTS), {
    cloudflare: { login: "info@iatreio.gr", recovery: "κινητό ιατρού · χαρτί στο ιατρείο" },
    registrar: { login: "papaki.gr · info@iatreio.gr" },
  });
  assert.equal(accountsForFile(EMPTY_ACCOUNTS), undefined);
  assert.equal(storedAccountsText(EMPTY_ACCOUNTS), "");
  assert.deepEqual(accountsFromStoredText(storedAccountsText(ACCOUNTS)), ACCOUNTS);
  assert.deepEqual(accountsFromStoredText("{broken"), EMPTY_ACCOUNTS);
  // «Πελάτες» wins over the client file; nothing written anywhere reads as empty.
});

test("the client file carries «Λογαριασμοί» both ways, and a file without them stays as it was", () => {
  const values = { ...EMPTY_CLIENT_FORM, nameEl: "Δρ. Α Β", specialtyId: "Urologic", accounts: ACCOUNTS };
  const file = clientFileFromForm(values, SITE);
  assert.deepEqual(file.accounts, accountsForFile(ACCOUNTS));
  const parsed = parseClientPreset(file);
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.preset.accounts, ACCOUNTS);
  assert.deepEqual(clientFormFromPreset(parsed.preset).accounts, ACCOUNTS);
  // site.json's handoff block no longer gets them (the «Πελάτες» record is the one place); an older block that still
  // holds them reads as before, so they can move into the record.
  const handoff = handoffOfPreset(parsed.preset, []);
  assert.equal("accounts" in handoff, false);
  assert.deepEqual(parseHandoff({ accountId: null, domain: null, unfilled: [], fromPreset: true, accounts: accountsForFile(ACCOUNTS) }).accounts, ACCOUNTS);
  assert.equal("accounts" in parseHandoff({ accountId: null, domain: null, unfilled: [], fromPreset: true }), false);

  const without = clientFileFromForm({ ...values, accounts: EMPTY_ACCOUNTS }, SITE);
  assert.equal("accounts" in without, false);
  const parsedWithout = parseClientPreset(without);
  assert.ok(parsedWithout.ok && parsedWithout.preset.accounts === null);
  assert.equal("accounts" in handoffOfPreset(parsedWithout.preset, []), false);
  // An unknown account or part is refused like any other unknown field of the client file.
  assert.equal(parseClientPreset({ ...file, accounts: { bank: { login: "x" } } }).ok, false);
  assert.equal(parseClientPreset({ ...file, accounts: { google: { password: "x" } } }).ok, false);
  // «Δημιουργία ιστότοπου» of «Πελάτες» starts with the record's accounts.
  assert.deepEqual(clientFormFromRecord({ name: "Α", specialtyId: "Urologic", city: "", email: "", phone: "", accounts: ACCOUNTS }).accounts, ACCOUNTS);
});

test("«Νέος πελάτης…» shows «Λογαριασμοί» (text fields, never a password box) and «Δημιουργία ιστότοπου» as the main button (UXF-02: no publish button on the sheet)", () => {
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  assert.ok(markup.includes("<legend>Λογαριασμοί</legend>"));
  for (const name of ["Cloudflare", "Google", "Brevo", "Καταχωρητής"]) assert.ok(markup.includes(`${name} <span class="cp-accounts-purpose">`), name);
  assert.equal((markup.match(/id="[^"]+-accounts-(cloudflare|google|brevo|registrar)-(login|recovery)"/g) ?? []).length, 8);
  assert.doesNotMatch(markup, /type="password"/);
  assert.match(markup, /<button type="submit" class="admin-dialog-button admin-dialog-primary"[^>]*>Δημιουργία ιστότοπου<\/button>/);
});

test("«Πελάτες» shows and edits the client's «Λογαριασμοί»", () => {
  const client = {
    id: 7,
    name: "Δρ. Ελένη Ιωαννίδου",
    specialtyId: "Urologic",
    city: "",
    email: "",
    phone: "",
    status: "prospect" as const,
    notes: "",
    siteSlug: "",
    sampleSlug: "",
    sampleSeed: null,
    sampleMadeAt: null,
    createdAt: "",
    updatedAt: "",
    accounts: ACCOUNTS,
  };
  const markup = renderToStaticMarkup(
    createElement(ClientPanel, {
      detail: { client, tasks: [], emails: [], files: [] },
      sites: [],
      overview: { settings: { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null }, sites: {} },
      onSaved: () => {},
    }),
  );
  // The group is a closed fold since UXF2-B12-G: its summary names how many accounts are filled in.
  assert.match(markup, /<summary>Λογαριασμοί \(\d+ συμπληρωμένοι\)<\/summary>/);
  assert.match(markup, /value="info@iatreio\.gr"/);
  assert.match(markup, /value="κινητό ιατρού · χαρτί στο ιατρείο"/);
  assert.doesNotMatch(markup, /type="password"/);
});

test("the guide's live checks: HTTPS from D6, workers.dev from D7 and D8, the Google TXT from public DNS; unread is null", () => {
  const step = (id: string, state: StepReport["state"]): StepReport => ({ id, title: id, state });
  const inPlace = [step("D6", "exists"), step("D7", "exists"), step("D8", "done")];
  assert.deepEqual(checksFromDomainPlan(inPlace, ["v=spf1 -all", "google-site-verification=abc"]), { https: true, workersDevOff: true, googleTxt: true });
  const toDo = [step("D6", "will_create"), step("D7", "exists"), step("D8", "will_create")];
  assert.deepEqual(checksFromDomainPlan(toDo, ["v=spf1 -all"]), { https: false, workersDevOff: false, googleTxt: false });
  assert.deepEqual(checksFromDomainPlan([], []), { https: false, workersDevOff: false, googleTxt: false });
  assert.deepEqual(checksFromDomainPlan(null, null), NOTHING_CHECKED);
});
