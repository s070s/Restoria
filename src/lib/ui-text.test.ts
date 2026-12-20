import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ConfirmDialog } from "@/app/admin/dialogs";
import { MenuButton } from "@/app/admin/menubar";
import { flattenMenus } from "@/app/admin/shell/editor-menus";
import { UiLanguageSwitch } from "@/app/admin/ui-language-switch";
import { fieldLabelForPath, localeTabName, localizedFieldLabel } from "./field-labels";
import { readStorage, writeStorage } from "./safe-storage";
import {
  DEFAULT_UI_LANGUAGE,
  fillPlaceholders,
  initUiLanguage,
  legacyUiLanguageToAdopt,
  quoted,
  setUiLanguage,
  subscribeUiLanguage,
  translate,
  ui,
  UI_LANGUAGE_STORAGE_KEY,
  uiLanguage,
} from "./ui-text";
import { ENGLISH, ENGLISH_AREAS, ENGLISH_CONFLICTS, mergeEnglishAreas } from "./ui-text/english";
import { adoptLegacyUiLanguage, chooseUiLanguage, EDITOR_SETTINGS_PATH, storeUiLanguage, type SettingsFetch } from "./ui-text/ui-language-setting";

/** The names of a text's placeholders, sorted: the English entry must keep the Greek text's (`scripts/ui-text-scan.mjs` checks it for the scan too). */
function placeholderNames(text: string): string[] {
  return [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
}

/**
 * The editor's interface language (plan 39 W3): `ui()` and its store, the English entries, and the shared places
 * that show text through it (menus, dialogs, field labels, the switch).
 */

afterEach(async () => {
  await setUiLanguage("el");
});

const DICTIONARY = { "Αποθήκευση": "Save", "Αφαιρέθηκε: {name}": "Removed: {name}" };

test("translate: the Greek text in Greek, its English entry in English, the Greek text when there is no entry", () => {
  assert.equal(translate("Αποθήκευση", "el", DICTIONARY), "Αποθήκευση");
  assert.equal(translate("Αποθήκευση", "en", DICTIONARY), "Save");
  assert.equal(translate("Άγνωστο κείμενο", "en", DICTIONARY), "Άγνωστο κείμενο");
  assert.equal(translate("Αποθήκευση", "en", null), "Αποθήκευση", "English not downloaded yet");
  assert.equal(translate("constructor", "en", DICTIONARY), "constructor", "never an inherited key");
});

test("placeholders are filled in both languages; an unknown one stays as written", () => {
  assert.equal(translate("Αφαιρέθηκε: {name}", "el", DICTIONARY, { name: "Φωτογραφία 2" }), "Αφαιρέθηκε: Φωτογραφία 2");
  assert.equal(translate("Αφαιρέθηκε: {name}", "en", DICTIONARY, { name: "Photo 2" }), "Removed: Photo 2");
  assert.equal(fillPlaceholders("{count} από {total}", { count: 3 }), "3 από {total}");
  assert.deepEqual(placeholderNames("{b} και {a} και {b}"), ["a", "b"]);
});

test("ui() follows the language store; English waits for its entries; a later choice wins", async () => {
  assert.equal(uiLanguage(), "el");
  assert.equal(ui("Αποθήκευση"), "Αποθήκευση");
  let calls = 0;
  const unsubscribe = subscribeUiLanguage(() => calls++);
  await setUiLanguage("en");
  assert.equal(uiLanguage(), "en");
  assert.equal(ui("Αποθήκευση"), "Save");
  assert.equal(ui("Δεν υπάρχει τέτοια καταχώριση"), "Δεν υπάρχει τέτοια καταχώριση");
  await setUiLanguage("en");
  assert.equal(calls, 1, "no change, no call");
  unsubscribe();

  await setUiLanguage("el");
  const english = setUiLanguage("en");
  const greek = setUiLanguage("el");
  await Promise.all([english, greek]);
  assert.equal(uiLanguage(), "el");
});

/** A fake `fetch` that records what was sent and answers `ok`. */
function fakeSettingsFetch(ok: boolean): { send: SettingsFetch; sent: { url: string; method: string; body: string }[] } {
  const sent: { url: string; method: string; body: string }[] = [];
  const send: SettingsFetch = async (url, init) => {
    sent.push({ url, method: init.method, body: init.body });
    return { ok };
  };
  return { send, sent };
}

test("English is the default of an editor whose setting was never stored", () => {
  assert.equal(DEFAULT_UI_LANGUAGE, "en");
});

test("the choice is shown at once, mirrored under restoria-admin:ui-language, and stored with the editor", async () => {
  const { send, sent } = fakeSettingsFetch(true);
  assert.equal(await chooseUiLanguage("en", send), true);
  assert.equal(readStorage("local", UI_LANGUAGE_STORAGE_KEY), "en");
  assert.equal(uiLanguage(), "en");
  assert.deepEqual(sent, [{ url: EDITOR_SETTINGS_PATH, method: "POST", body: JSON.stringify({ uiLanguage: "en" }) }]);
  await chooseUiLanguage("el", send);
  assert.equal(readStorage("local", UI_LANGUAGE_STORAGE_KEY), "el");
  assert.equal(uiLanguage(), "el");
});

test("a store that refuses or does not answer says so and the page keeps the choice", async () => {
  assert.equal(await chooseUiLanguage("en", fakeSettingsFetch(false).send), false);
  assert.equal(uiLanguage(), "en");
  const offline: SettingsFetch = async () => {
    throw new Error("offline");
  };
  assert.equal(await storeUiLanguage("el", offline), false);
});

test("initUiLanguage starts a render in the stored language with its entries, and tells no listener", () => {
  let calls = 0;
  const unsubscribe = subscribeUiLanguage(() => calls++);
  initUiLanguage("en", ENGLISH);
  assert.equal(uiLanguage(), "en");
  assert.equal(ui("Αποθήκευση"), "Save");
  assert.equal(calls, 0, "nothing has drawn yet");
  initUiLanguage("el", ENGLISH);
  assert.equal(ui("Αποθήκευση"), "Αποθήκευση");
  unsubscribe();
});

test("quoted: «…» in Greek, “…” in English, any quotes inside the name dropped (UXF2-B8-B, B8-08)", () => {
  assert.equal(quoted("a.jpg"), "«a.jpg»");
  initUiLanguage("en", ENGLISH);
  assert.equal(quoted("a.jpg"), "“a.jpg”");
  assert.equal(quoted("«cta» «x»"), "“cta x”");
  initUiLanguage("el", ENGLISH);
  assert.equal(quoted("«cta» x"), "«cta x»");
});

test("migration: the old browser choice is adopted once, only while the setting was never stored", async () => {
  assert.equal(legacyUiLanguageToAdopt(false, "el"), "el");
  assert.equal(legacyUiLanguageToAdopt(false, "en"), "en");
  assert.equal(legacyUiLanguageToAdopt(false, null), null, "nothing remembered");
  assert.equal(legacyUiLanguageToAdopt(false, "fr"), null, "not a language");
  assert.equal(legacyUiLanguageToAdopt(true, "el"), null, "a stored setting wins");

  writeStorage("local", UI_LANGUAGE_STORAGE_KEY, "el");
  const stored = fakeSettingsFetch(true);
  assert.equal(await adoptLegacyUiLanguage(true, stored.send), null);
  assert.deepEqual(stored.sent, [], "a stored setting is never overwritten by the browser's");

  const never = fakeSettingsFetch(true);
  assert.equal(await adoptLegacyUiLanguage(false, never.send), "el");
  assert.deepEqual(never.sent.map((request) => request.body), [JSON.stringify({ uiLanguage: "el" })], "adopted: written to the editor's store");

  writeStorage("local", UI_LANGUAGE_STORAGE_KEY, "garbage");
  assert.equal(await adoptLegacyUiLanguage(false, never.send), null);
});

test("the store carries no English: the entries are imported only when English is chosen", () => {
  const store = readFileSync("src/lib/ui-text/index.ts", "utf8");
  const hook = readFileSync("src/lib/ui-text/use-ui-language.ts", "utf8");
  const setting = readFileSync("src/lib/ui-text/ui-language-setting.ts", "utf8");
  for (const source of [store, hook, setting]) assert.doesNotMatch(source, /^import [^;]*from "\.\/(english|en\/)/m);
  assert.match(store, /await import\("\.\/english"\)/);
});

test("the English areas merge; the same English twice is fine, a different one is a conflict", () => {
  const { merged, conflicts } = mergeEnglishAreas({
    common: { "Άκυρο": "Cancel", "Κλείσιμο": "Close" },
    admin: { "Κλείσιμο": "Close", "Εμφάνιση": "Show" },
    "field-specs": { "Εμφάνιση": "Appearance" },
  });
  assert.equal(merged["Κλείσιμο"], "Close");
  assert.equal(merged["Εμφάνιση"], "Show", "the first area wins");
  assert.deepEqual(conflicts, [{ greek: "Εμφάνιση", areas: ["admin", "field-specs"] }]);
});

test("the real English entries: no conflict between areas, every area merged, the same placeholders as the Greek", () => {
  assert.deepEqual(ENGLISH_CONFLICTS, []);
  for (const entries of Object.values(ENGLISH_AREAS)) {
    for (const greek of Object.keys(entries)) assert.ok(Object.hasOwn(ENGLISH, greek), greek);
  }
  for (const [greek, english] of Object.entries(ENGLISH)) {
    assert.deepEqual(placeholderNames(english), placeholderNames(greek), greek);
    assert.ok(english.trim() !== "", `«${greek}» has an empty English entry`);
  }
});

test("the menus show their labels and set names in the interface language", async () => {
  const menus = [{ label: "Αρχείο", items: [{ label: "Αποθήκευση", onSelect: () => {} }, { label: "Υπολογιστής", group: "Συσκευή προεπισκόπησης", kind: "radio" as const, checked: true, onSelect: () => {} }] }];
  const more = () => createElement(MenuButton, { label: "Περισσότερα", items: flattenMenus(menus) }, "⋯");
  const greek = renderToStaticMarkup(more());
  assert.match(greek, /aria-label="Περισσότερα"/);
  assert.match(greek, /<span class="admin-menu-label">Αποθήκευση<\/span>/);
  await setUiLanguage("en");
  const english = renderToStaticMarkup(more());
  assert.match(english, /aria-label="More"/);
  assert.match(english, /<span class="admin-menu-label">Save<\/span>/);
  assert.match(english, /<ul role="group" aria-label="Preview device"/);
  assert.match(english, /<span class="admin-menu-label">Desktop<\/span>/);
});

test("a dialog shows its title, sentence and buttons in the interface language", async () => {
  const props = { open: true, title: "Αποθήκευση", message: "Κλείσιμο", onConfirm: () => {}, onCancel: () => {} };
  await setUiLanguage("en");
  const html = renderToStaticMarkup(createElement(ConfirmDialog, props));
  assert.match(html, /<h2[^>]*>Save<\/h2>/);
  assert.match(html, /<p[^>]*>Close<\/p>/);
  assert.match(html, />Cancel<\/button>/);
  assert.match(html, />Confirm<\/button>/);
});

test("field labels: the entry in the interface language, with the language tail in that language too", async () => {
  const labels = { "a.el": { label: "Περιεχόμενο", description: "Εμφάνιση" }, "b.title": { label: "Περιεχόμενο", description: "" } };
  assert.deepEqual(localizedFieldLabel("a.el", "en", labels), { label: "Περιεχόμενο (Αγγλικά)", description: "Εμφάνιση" });
  await setUiLanguage("en");
  assert.deepEqual(localizedFieldLabel("a.el", "en", labels), { label: "Content (English)", description: "Look" });
  assert.deepEqual(localizedFieldLabel("b.title", "el", labels), { label: "Content", description: "" });
  assert.equal(fieldLabelForPath(["b", "title"], labels), "Content");
  assert.equal(localeTabName("en", true), "EN — English — empty");
});

test("the switch: «Γλώσσα επεξεργαστή: ΕΛ | EN», Greek pressed on the server, its names in the interface language", async () => {
  const greek = renderToStaticMarkup(createElement(UiLanguageSwitch));
  assert.match(greek, /role="group" aria-label="Γλώσσα επεξεργαστή"/);
  assert.match(greek, /aria-hidden="true">Γλώσσα επεξεργαστή:<\/span>/);
  // The letters carry their own lang; the button keeps the interface language its name is in (UXF2-B7-E review).
  assert.match(greek, /<button type="button" aria-pressed="true"[^>]*><span lang="el">ΕΛ<\/span><\/button>/);
  assert.match(greek, /<button type="button" aria-pressed="false"[^>]*><span lang="en">EN<\/span><\/button>/);
  await setUiLanguage("en");
  const english = renderToStaticMarkup(createElement(UiLanguageSwitch));
  assert.match(english, /aria-label="Editor language"/);
  assert.match(english, /aria-hidden="true">Editor language:<\/span>/);
});
