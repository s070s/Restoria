import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BACKUP_SENTENCES } from "../publish/backup";
import { NO_COLLEAGUES_STEPS } from "../publish/provision-colleagues";
import { KeyPermissionsList, CLOUDFLARE_TOKENS_URL } from "../components/key-permissions-list";
import { SettingsOpenerContext } from "../components/publish-dialog-parts";
import { NoSettingsNotice } from "../components/publish-provision-dialog";
import { SettingsDialog, hasUnsavedSettingsInput, saveSettingsSheet, valueAfterLoad } from "../components/publish-settings-dialog";
import { REQUIRED_KEY_PERMISSIONS } from "./key-permissions";
import { LOCAL_SENTENCES } from "@/lib/publish-status";
import { sourceText } from "@/lib/test-fixtures/spec-harness";

/**
 * UXF-07: «Ρυθμίσεις δημοσίευσης…» on a first publish. The key's permissions are listed before any key is saved, the
 * technician's command sits in a fold, one «Αποθήκευση» sends the keys and the colleagues, and no sentence sends the
 * Owner to «Οι ιστότοποί μου» for a button that opens the settings in place.
 */

const text = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("the permission rows are built without a saved key, under their own sentence, with a link to Cloudflare's token page", () => {
  const markup = renderToStaticMarkup(createElement(KeyPermissionsList, { groups: undefined, keySaved: false }));
  // The permission rows only: the creation steps under them are `<li class="cp-key-step">` (UXF2-B5-G).
  assert.equal((markup.match(/<li(?! class="cp-key-step")/g) ?? []).length, REQUIRED_KEY_PERMISSIONS.length);
  assert.ok(text(markup).includes("Το κλειδί χρειάζεται αυτές τις άδειες:"));
  assert.ok(text(markup).includes("Άνοιγμα της σελίδας API Tokens του Cloudflare"));
  assert.match(markup, new RegExp(`<a href="${CLOUDFLARE_TOKENS_URL.replace(/[.]/g, "\\.")}"[^>]*rel="noopener noreferrer"`));
  assert.ok(!markup.includes("δεν διαβάστηκαν"), "no «not read» sentence: there is no key to read");
});

test("the dialog keeps the terminal command only inside «Για τον τεχνικό σας»", () => {
  const markup = renderToStaticMarkup(createElement(SettingsDialog, { onClose: () => {} }));
  assert.ok(!text(markup).includes("τον οδηγό"), "the hint no longer points at «τον οδηγό» without a link");
  const fold = /<details[^>]*>([\s\S]*?)<\/details>/.exec(markup)?.[1] ?? "";
  assert.ok(text(fold).includes("Για τον τεχνικό σας"));
  assert.ok(text(fold).includes("gh auth login"));
  assert.ok(!text(markup.replace(fold, "")).includes("gh auth login"), "the command is nowhere else");
});

test("the three sentences that sent the Owner to «Οι ιστότοποί μου» name «Ρυθμίσεις δημοσίευσης…» instead", () => {
  const sentences = [LOCAL_SENTENCES.not_configured, BACKUP_SENTENCES.notConfigured, NO_COLLEAGUES_STEPS];
  for (const sentence of sentences) {
    assert.ok(!sentence.includes("Οι ιστότοποί μου"), sentence);
    assert.ok(sentence.includes("«Ρυθμίσεις δημοσίευσης…»"), sentence);
  }
});

test("«Πρώτη δημοσίευση…» without settings says what to do first and has the button, no required label", () => {
  const markup = renderToStaticMarkup(createElement(SettingsOpenerContext.Provider, { value: () => {} }, createElement(NoSettingsNotice)));
  assert.ok(text(markup).includes("Πρώτα ορίστε τις ρυθμίσεις δημοσίευσης."));
  assert.ok(text(markup).includes("Άνοιγμα ρυθμίσεων δημοσίευσης…"));
  assert.ok(!markup.includes("<label"), "no label without a control");
});

test("one «Αποθήκευση» sends the settings and then the colleagues, even when the key check refused", async () => {
  const calls: string[] = [];
  const ok = await saveSettingsSheet({
    saveSettings: async () => (calls.push("settings"), true),
    saveColleagues: async () => (calls.push("colleagues"), true),
  });
  assert.deepEqual(calls, ["settings", "colleagues"]);
  assert.equal(ok, true);

  calls.length = 0;
  const refused = await saveSettingsSheet({
    saveSettings: async () => (calls.push("settings"), false),
    saveColleagues: async () => (calls.push("colleagues"), true),
  });
  assert.deepEqual(calls, ["settings", "colleagues"], "the list must save even when the key check cannot pass");
  assert.equal(refused, false);
});

test("a change to the colleagues alone skips the online key re-check; a plain «Αποθήκευση» still runs it", async () => {
  const calls: string[] = [];
  const steps = {
    saveSettings: async () => (calls.push("settings"), true),
    saveColleagues: async () => (calls.push("colleagues"), true),
  };
  assert.equal(await saveSettingsSheet(steps, { skipSettings: true }), true);
  assert.deepEqual(calls, ["colleagues"]);

  calls.length = 0;
  await saveSettingsSheet(steps, { skipSettings: false });
  assert.deepEqual(calls, ["settings", "colleagues"], "no change at all must still re-check the key");
});

test("closing asks when something was typed, also when the settings never loaded; nothing typed closes at once", () => {
  const status = { githubOrg: "acme", expectedGithubLogin: "owner" };
  const same = { token: "", githubOrg: "acme", githubLogin: "owner" };
  assert.equal(hasUnsavedSettingsInput(status, same), false);
  assert.equal(hasUnsavedSettingsInput(status, { ...same, token: "k" }), true);
  assert.equal(hasUnsavedSettingsInput(status, { ...same, githubOrg: "other" }), true);
  const empty = { token: "", githubOrg: "", githubLogin: "" };
  assert.equal(hasUnsavedSettingsInput(null, empty), false);
  assert.equal(hasUnsavedSettingsInput(null, { ...empty, token: "k" }), true);
  assert.equal(hasUnsavedSettingsInput(null, { ...empty, githubOrg: "x" }), true);
  assert.equal(hasUnsavedSettingsInput(null, { ...empty, githubLogin: "x" }), true);
});

// Gate e2e 2026-11-20: a value typed before the stored settings arrived was overwritten by them, so the typing was lost
// and closing asked nothing. The stored value fills only a field the operator has not changed.
test("the stored settings fill only the fields nobody typed in while they loaded", () => {
  assert.equal(valueAfterLoad("", "acme"), "acme");
  assert.equal(valueAfterLoad("", null), "");
  assert.equal(valueAfterLoad("x", "acme"), "x", "typed before the load: kept");
  assert.equal(valueAfterLoad("x", null), "x");
  const dialog = sourceText("src/app/(control-plane)/restoria/components/publish-settings-dialog.tsx");
  const load = dialog.slice(dialog.indexOf("void settingsRequest()"), dialog.indexOf("const saveSettings"));
  assert.match(load, /setGithubOrg\(\(current\) => valueAfterLoad\(/);
  assert.match(load, /setGithubLogin\(\(current\) => valueAfterLoad\(/);
});

test("while the settings load, no permission list is shown (it would flip from «χρειάζεται» to «Άδειες κλειδιού»)", () => {
  const markup = renderToStaticMarkup(createElement(SettingsDialog, { onClose: () => {} }));
  assert.ok(!text(markup).includes("Το κλειδί χρειάζεται αυτές τις άδειες:"));
});
