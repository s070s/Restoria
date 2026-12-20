import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LoadFromFile } from "../components/client-dialog";
import { clientFormFromPreset } from "./client-form";
import { isClientJsonName, readClientFileText } from "./client-file-kind";
import { parseClientPresetText, presetSiteName, readPickedFileText } from "./client-preset";
import { CLIENTS_PAGE_PATH, clientsNoticeText, INTAKE_MOVED_PATH } from "./clients-copy";
import { FILE_UNREADABLE, isQuickstartJsonText } from "./quickstart-copy";
import { FILE_FOLD_LABEL, stepOfField, stepOfPresetPath } from "./client-wizard-copy";

/** CP-SITES-11: «Επιλογή αρχείου…» says an unreadable file in its own sentence, and «Δημιουργία» goes to the step of a refused preset. */

const draw = (loaded: Parameters<typeof LoadFromFile>[0]["loaded"]) => renderToStaticMarkup(createElement(LoadFromFile, { id: "f", loaded, onPick: () => undefined }));

test("CP-SITES-11: a file the browser cannot read is not a problem of its contents", async () => {
  assert.equal(await readPickedFileText({ text: async () => '{"a":1}' }), '{"a":1}');
  assert.equal(await readPickedFileText({ text: () => Promise.reject(new Error("NotReadableError")) }), null);
});

test("CP-SITES-11: an unreadable file has its own alert and no «problems» heading; a file with problems has the list and no such alert", () => {
  const unreadable = draw({ state: "unreadable" });
  // UXF2-B12-B (B2-20): the sheet says it with the quick-start dialogs' one sentence (`FILE_UNREADABLE`), not a second wording.
  assert.equal(FILE_UNREADABLE, "Το αρχείο δεν διαβάζεται· επιλέξτε το ξανά.");
  assert.match(unreadable, /<p role="alert" class="admin-dialog-error">Το αρχείο δεν διαβάζεται· επιλέξτε το ξανά\.<\/p>/);
  const none = draw({ state: "none" });
  assert.doesNotMatch(none, /role="alert"/);
  const problems = draw({ state: "problems", problems: [{ field: "hours.mon", message: "Η ώρα δεν είναι έγκυρη." }] as never });
  assert.match(problems, /Η ώρα δεν είναι έγκυρη\./);
  assert.doesNotMatch(problems, /Το αρχείο δεν διαβάζεται/);
});

test("isQuickstartJsonText tells a quick-start .json from a client file", async () => {
  const { writeQuickstart, blankBundle } = await import("./quickstart-convert");
  const blank = new TextDecoder().decode((await writeQuickstart(blankBundle("el"), { format: "json", labels: "el" })).bytes);
  assert.equal(isQuickstartJsonText(blank), true);
  assert.equal(isQuickstartJsonText(readFileSync(join(process.cwd(), "templates", "clients", "example-doctor.json"), "utf8")), false);
  for (const text of ["", "{ not json", "[]", "null", '{"kind":"something-else"}']) assert.equal(isQuickstartJsonText(text), false, text);
  // UXF-11: the sheet no longer says «open it elsewhere»; it hands the file to the import dialog (see the UXF-11 tests below).
});

test("CP-SITES-11: a refused preset's path leads to its field's step, and a path that is no field's leaves the step alone", () => {
  assert.equal(stepOfPresetPath("hours.mon"), stepOfField("hours"));
  assert.equal(stepOfPresetPath("cloudflare.accountId"), stepOfField("accountId"));
  assert.equal(stepOfPresetPath("displayName"), stepOfField("siteName"));
  assert.equal(stepOfPresetPath("slug"), stepOfField("folder"));
  assert.equal(stepOfPresetPath("presetVersion"), null);
});

// ---- UXF-11: one file door ----

/** The legacy intake JSON as the intake form's Worker emailed it (a valid payload of the old import page, which is gone). */
const LEGACY_INTAKE_JSON = JSON.stringify({
  vertical: "doctor",
  seed: {
    identity: { name: { el: "Ιατρείο Το Πηγάδι", en: "To Pigadi Office" } },
    contact: { phone: "2101234567", address: { street: "Οδός 1", zip: "11111", area: "Αθήνα", city: "Αθήνα", full: "Οδός 1, Αθήνα" } },
  },
  items: [{ name: "Κυστεοσκόπηση", price: "60" }],
  photos: [],
  submittedAt: "2026-09-22T10:00:00.000Z",
});

test("UXF-11: the legacy intake JSON, a client JSON and a quickstart file are each detected, and the first two map to the same checked client file", async () => {
  const { writeQuickstart, blankBundle } = await import("./quickstart-convert");
  const quickstart = new TextDecoder().decode((await writeQuickstart(blankBundle("el"), { format: "json", labels: "el" })).bytes);
  const clientJson = readFileSync(join(process.cwd(), "templates", "clients", "example-doctor.json"), "utf8");

  assert.deepEqual(readClientFileText(quickstart), { kind: "quickstart" });
  const client = readClientFileText(clientJson);
  assert.equal(client.kind, "client");
  assert.equal(parseClientPresetText(clientJson).ok, true);

  const intake = readClientFileText(LEGACY_INTAKE_JSON);
  assert.ok(intake.kind === "intake");
  const mapped = parseClientPresetText(intake.text);
  assert.ok(mapped.ok, "the intake's client file passes the client reader");
  assert.equal(presetSiteName(mapped.preset), "Ιατρείο Το Πηγάδι");
  assert.equal(mapped.preset.slug, null, "no folder name is invented: the sheet derives it from the name");
  assert.equal(clientFormFromPreset(mapped.preset).phone, "2101234567");

  // The fuller form the e2e walker picks: e-mail, hours and the profile links map too.
  const fuller = JSON.parse(LEGACY_INTAKE_JSON) as { seed: { contact: Record<string, unknown>; presence?: unknown } };
  fuller.seed.contact.email = "e2e@example.test";
  fuller.seed.contact.hours = [{ day: "monday", open: true, ranges: [{ open: "09:00", close: "17:00" }] }];
  fuller.seed.presence = { google: "https://www.google.com/maps/place/example", googleMaps: "https://maps.google.com/?cid=1" };
  const fullerReading = readClientFileText(JSON.stringify(fuller));
  assert.ok(fullerReading.kind === "intake" && parseClientPresetText(fullerReading.text).ok, "the fuller intake form maps to a valid client file");

  // Anything else goes to the client reader, which says what is wrong in its own sentences.
  for (const text of ["", "{ not json", "[]", "null", '{"kind":"something-else"}']) assert.equal(readClientFileText(text).kind, "client", text);
});

test("UXF-11: a picked file that is not a .json is a quickstart file for the import dialog; a .json is read here", () => {
  for (const name of ["a.docx", "A.XLSX", "dr.csv", "dr.yaml", "dr.zip", "dr.md"]) assert.equal(isClientJsonName(name), false, name);
  for (const name of ["a.json", "DR.JSON"]) assert.equal(isClientJsonName(name), true, name);
});

test("UXF-11: /restoria/intake redirects to «Πελάτες» with a notice, and the clients page words it", () => {
  assert.equal(INTAKE_MOVED_PATH, `${CLIENTS_PAGE_PATH}?notice=intake-moved`);
  assert.equal(clientsNoticeText("intake-moved"), "Η εισαγωγή φόρμας γίνεται πλέον στην αρχική σελίδα: «Νέος ιστότοπος…» → «Από αρχείο…».");
  for (const unknown of [undefined, "", "other", ["intake-moved"]]) assert.equal(clientsNoticeText(unknown), null);
  const page = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "intake", "page.tsx"), "utf8");
  assert.match(page, /redirect\(INTAKE_MOVED_PATH\)/);
  assert.match(page, /await requireControlPlane\(\)/, "the gate still runs first");
});

test("UXF-11: no menu, command or button says «Από φόρμα στοιχείων…» or links the intake page, and no hint shows a repository path", () => {
  const root = join(process.cwd(), "src", "app", "(control-plane)", "restoria");
  const shown = ["components/sites-dashboard.tsx", "components/clients-screen.tsx", "components/client-dialog.tsx", "components/preset-dialog.tsx", "lib/dashboard-command-copy.ts", "lib/quickstart-copy.ts"];
  for (const file of shown) {
    const source = readFileSync(join(root, file), "utf8");
    assert.doesNotMatch(source, /Από φόρμα στοιχείων…|INTAKE_LINK_LABEL|INTAKE_COMMAND_LABEL|templates\/clients/, file);
  }
  assert.doesNotMatch(readFileSync(join(root, "lib", "clients-copy.ts"), "utf8"), /"Εισαγωγή φόρμας"|templates\/clients/);
  const english = readFileSync(join(process.cwd(), "src", "lib", "ui-text", "en", "control-plane.ts"), "utf8");
  assert.doesNotMatch(english, /templates\/clients/);
});

test("UXF-11: the sheet shows one file row and keeps the quickstart panel behind a fold named for what it holds (UXF2-B12-B: no longer «Λεπτομέρειες»)", () => {
  const dialog = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components", "client-dialog.tsx"), "utf8");
  assert.match(dialog, /Έχετε αρχείο από τον ιατρό; Φορτώστε το για να συμπληρωθούν τα πεδία\./);
  assert.match(dialog, /Επιλογή αρχείου…/);
  assert.match(dialog, /<summary[^>]*>\{ui\(FILE_FOLD_LABEL\)\}<\/summary>\s*<QuickstartPanel/);
  // Changed for UXF3-C14-O (C1-09, C1-10): the panel's second file door is gone and the blank file has its glossary name.
  assert.equal(FILE_FOLD_LABEL, "Κενό αρχείο γρήγορης έναρξης και μετατροπή");
});
