import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, test } from "node:test";
import { setUiLanguage, ui, uiLanguage } from "@/lib/ui-text";
import { GET, POST } from "../api/editor-settings/route";
import { migrateControlPlaneDb } from "./db";
import { applyStoredUiLanguage, parseUiLanguageSetting, readEditorSettings, saveUiLanguageSetting, UNREADABLE_SETTINGS } from "./editor-settings";
import { SiteError } from "./site-error";

/** «Ρυθμίσεις επεξεργαστή…» (RS-EDITOR-EN): the store (in memory), the server's own language and the route. */

const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };
const SETTINGS_URL = "http://127.0.0.1:3200/restoria/api/editor-settings";

function memory(): DatabaseSync {
  const database = new DatabaseSync(":memory:");
  migrateControlPlaneDb(database);
  return database;
}

afterEach(async () => {
  await setUiLanguage("el");
});

test("the migration adds the editor_settings table", () => {
  const tables = memory().prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'editor_settings'`).all();
  assert.equal(tables.length, 1);
});

test("never stored: English, and the settings say it was not stored (so a browser's old choice may be adopted)", () => {
  assert.deepEqual(readEditorSettings(memory()), { uiLanguage: "en", stored: false });
});

test("saving keeps one row: the last language wins and counts as stored", () => {
  const database = memory();
  assert.deepEqual(saveUiLanguageSetting("el", database), { uiLanguage: "el", stored: true });
  assert.deepEqual(saveUiLanguageSetting("en", database), { uiLanguage: "en", stored: true });
  assert.deepEqual(readEditorSettings(database), { uiLanguage: "en", stored: true });
  assert.equal((database.prepare(`SELECT COUNT(*) AS rows FROM editor_settings`).get() as { rows: number }).rows, 1);
});

test("a stored value that is not a language reads as never stored", () => {
  const database = memory();
  database.prepare(`INSERT INTO editor_settings (key, value, updated_at) VALUES ('ui_language', 'fr', 'now')`).run();
  assert.deepEqual(readEditorSettings(database), { uiLanguage: "en", stored: false });
});

test("the request body must name a language", () => {
  assert.equal(parseUiLanguageSetting({ uiLanguage: "el" }), "el");
  for (const body of [null, "en", {}, { uiLanguage: "fr" }, { uiLanguage: 1 }]) {
    try {
      parseUiLanguageSetting(body);
      assert.fail("expected a refusal");
    } catch (err) {
      assert.ok(err instanceof SiteError);
      assert.equal(err.code, "invalid_request");
      assert.equal(err.details.field, "uiLanguage");
    }
  }
});

test("the server's own ui() follows the stored setting, English by default", async () => {
  const database = memory();
  assert.deepEqual(await applyStoredUiLanguage(database), { uiLanguage: "en", stored: false });
  assert.equal(uiLanguage(), "en");
  assert.equal(ui("Αποθήκευση"), "Save");
  saveUiLanguageSetting("el", database);
  await applyStoredUiLanguage(database);
  assert.equal(uiLanguage(), "el");
  assert.equal(ui("Αποθήκευση"), "Αποθήκευση");
});

test("the route: GET reads, POST stores and the server follows at once, a foreign origin and a wrong body are refused", async () => {
  const first = (await (await GET(new Request(SETTINGS_URL, { headers: { Host: LOCAL.Host } }))).json()) as Record<string, unknown>;
  assert.deepEqual(first, { ok: true, uiLanguage: "en", stored: false });

  const saved = await POST(new Request(SETTINGS_URL, { method: "POST", headers: LOCAL, body: JSON.stringify({ uiLanguage: "el" }) }));
  assert.equal(saved.status, 200);
  assert.equal(uiLanguage(), "el");
  const again = (await (await GET(new Request(SETTINGS_URL, { headers: { Host: LOCAL.Host } }))).json()) as Record<string, unknown>;
  assert.deepEqual(again, { ok: true, uiLanguage: "el", stored: true });

  const foreign = await POST(new Request(SETTINGS_URL, { method: "POST", headers: { ...LOCAL, Origin: "http://evil.example" }, body: JSON.stringify({ uiLanguage: "en" }) }));
  assert.equal(foreign.status, 403);
  const wrong = await POST(new Request(SETTINGS_URL, { method: "POST", headers: LOCAL, body: JSON.stringify({ uiLanguage: "fr" }) }));
  assert.equal(wrong.status, 400);
  assert.equal(((await GET(new Request(SETTINGS_URL, { headers: { Host: LOCAL.Host } }))).status), 200);
  assert.equal(readEditorSettings().uiLanguage, "el", "a refused request changes nothing");

  await POST(new Request(SETTINGS_URL, { method: "POST", headers: LOCAL, body: JSON.stringify({ uiLanguage: "en" }) }));
  assert.equal(uiLanguage(), "en");
});

// Here, not in `ui-text.test.ts`: a client repository gets that file but not the control plane's layouts.
test("only the control plane's provider imports the English entries up front, so a site build never can", () => {
  const provider = readFileSync("src/app/admin/ui-language-provider.tsx", "utf8");
  assert.match(provider, /^import \{ ENGLISH \} from "@\/lib\/ui-text\/english";/m);
  const layouts = ["src/app/(control-plane)/restoria/layout.tsx", "src/app/(control-plane)/admin/preview/layout.tsx"];
  for (const layout of layouts) assert.match(readFileSync(layout, "utf8"), /<UiLanguageProvider language=\{settings\.uiLanguage\} stored=\{settings\.stored\}>/);
  const site = readFileSync("src/app/[locale]/layout.tsx", "utf8");
  assert.doesNotMatch(site, /ui-text/);
});

test("an unreadable store keeps the default language and never offers the browser's old choice for adoption", () => {
  assert.deepEqual(UNREADABLE_SETTINGS, { uiLanguage: "en", stored: true });
});

test("reading the setting does not write: the opened database is not migrated again on every read", () => {
  const source = readFileSync("src/app/(control-plane)/restoria/lib/editor-settings.ts", "utf8");
  assert.match(source, /if \(given\) migrateControlPlaneDb\(given\);/);
});
