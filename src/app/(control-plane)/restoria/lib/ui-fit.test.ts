import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fieldSizeClass } from "@/app/admin/field-size";
import { ClientSiteSheet } from "../components/client-dialog";
import { BrevoKeyDialog } from "../components/brevo-key-dialog";
import { ClientEmail } from "../components/client-email";
import { ClientPanel } from "../components/client-panel";
import { ClientTasks } from "../components/client-tasks";
import { ColleaguesSection } from "../components/colleagues-section";
import { MailSettingsPanel } from "../components/mail-settings-panel";
import { DomainFormField } from "../components/publish-domain-dialog";
import { RollbackDialog } from "../components/publish-rollback-dialog";
import { SettingsDialog } from "../components/publish-settings-dialog";
import { UpgradeAllDialog } from "../components/publish-upgrade-all-dialog";
import { QuickstartConvertDialog, QuickstartImportDialog, QuickstartTemplateDialog } from "../components/quickstart-dialogs";
import { QuickstartExportDialog } from "../components/quickstart-site-dialogs";
import { SitesDashboard } from "../components/sites-dashboard";
import { WordsDialog } from "../components/words-dialog";

/** Controls that are not a text box: they carry no width of the field-size scale. */
const UNSIZED_INPUT_TYPES = new Set(["hidden", "checkbox", "radio", "file", "range", "color"]);

/**
 * Every text field, drop-down and text area of static markup whose class lacks `field-size-` (RS-UI-FIT): the tags that
 * would stay as wide as their column whatever they hold. SSR markup has no `=>`, so `[^>]*` reads a whole tag.
 */
export function unsizedControls(markup: string): string[] {
  const tags = markup.match(/<(input|select|textarea)\b[^>]*>/g) ?? [];
  return tags.filter((tag) => {
    const type = /\btype="([^"]*)"/.exec(tag)?.[1];
    if (type && UNSIZED_INPUT_TYPES.has(type)) return false;
    const className = /\bclass="([^"]*)"/.exec(tag)?.[1] ?? "";
    return !className.includes("field-size-");
  });
}

test("RS-UI-FIT-b: unsizedControls names a text box without a size class and skips the boxes that are not text", () => {
  const markup = '<input type="text" class="a"/><input type="checkbox" class="b"/><input type="file"/><select class="c field-size-fit"></select><textarea class="d"></textarea>';
  assert.deepEqual(unsizedControls(markup), ['<input type="text" class="a"/>', '<textarea class="d">']);
});

function classesOf(markup: string, id: string): string {
  const tag = new RegExp(`<(?:input|select|textarea)\\b[^>]*\\bid="[^"]*-${id}"[^>]*>`).exec(markup)?.[0] ?? "";
  return /\bclass="([^"]*)"/.exec(tag)?.[1] ?? "";
}

test("RS-UI-FIT-b: every field of «Νέος πελάτης…» carries the size its value kind gives", () => {
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  assert.deepEqual(unsizedControls(markup), []);
  const expected: Record<string, string[]> = {
    xs: ["zip"],
    s: ["registrationNo", "vatNumber", "doy", "gemi", "phone", "mobile"],
    m: ["nameEl", "nameEn", "specialtyOtherEl", "specialtyOtherEn", "associationEl", "associationEn", "practiceNameEl", "practiceNameEn", "area", "areaEn", "city", "cityEn", "email"],
    l: ["street", "legalName", "registeredAddress", "domain"],
    full: ["bioEl", "bioEn"],
  };
  for (const [size, fields] of Object.entries(expected)) {
    for (const field of fields) {
      const classes = classesOf(markup, field);
      // The «Άλλη» specialty's title fields are drawn only once that choice is made.
      if (classes === "" && field.startsWith("specialtyOther")) continue;
      assert.ok(classes.split(" ").includes(`field-size-${size}`), `${field} is field-size-${size}, not "${classes}"`);
    }
  }
  const selects = markup.match(/<select\b[^>]*>/g) ?? [];
  assert.ok(selects.length > 0);
  for (const select of selects) assert.match(select, /field-size-fit/, select);
});

const RESTORIA_DIR = join(process.cwd(), "src", "app", "(control-plane)", "restoria");
const SINGLE_SPACED = (text: string) => text.replace(/\s+/g, " ");

const CLIENT = { id: 1, name: "Δρ. Ελένη", status: "prospect" as const, specialtyId: "", city: "", email: "", phone: "", notes: "", siteSlug: "", sampleSlug: "", sampleMadeAt: null, sampleSeed: null, createdAt: "", updatedAt: "" };
const OVERVIEW = { settings: { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null }, sites: {} };
const TASKS = [{ id: 1, title: "Κλήση πελάτη", kind: "own", dueDate: "", done: false }] as const;

test("RS-UI-FIT-c: the client record, its tasks, its e-mail and the mail settings carry a size class on every box", () => {
  const record = renderToStaticMarkup(createElement(ClientPanel, { detail: { client: CLIENT, tasks: [], emails: [], files: [] }, sites: [], overview: OVERVIEW, onSaved: () => {} } as never));
  assert.ok(record.includes("<textarea"), "the notes box is drawn");
  assert.deepEqual(unsizedControls(record), []);
  assert.match(/<textarea\b[^>]*>/.exec(record)?.[0] ?? "", /field-size-full/);
  assert.match(/<input\b[^>]*type="tel"[^>]*>/.exec(record)?.[0] ?? "", /field-size-s/);
  const tasks = renderToStaticMarkup(createElement(ClientTasks, { clientId: 7, tasks: [...TASKS], onTasks: () => {} }));
  assert.deepEqual(unsizedControls(tasks), []);
  assert.match(/<input\b[^>]*type="date"[^>]*>/.exec(tasks)?.[0] ?? "", /field-size-s/);
  const email = renderToStaticMarkup(createElement(ClientEmail, { detail: { client: { ...CLIENT, email: "a@b.gr" }, tasks: [], emails: [], files: [] } as never, onChanged: () => {} }));
  assert.ok(email.includes("<select"), "the template choice is drawn");
  assert.deepEqual(unsizedControls(email), []);
  const mail = renderToStaticMarkup(createElement(MailSettingsPanel, { onClose: () => {} }));
  assert.ok(mail.includes("<input"));
  assert.deepEqual(unsizedControls(mail), []);
  assert.match(/<input\b[^>]*-port"[^>]*>/.exec(mail)?.[0] ?? "", /field-size-xs/, "the port is a short box");
});

test("RS-UI-FIT-c: the list's search is long, its status and sort drop-downs fit their options", () => {
  const source = SINGLE_SPACED(readFileSync(join(RESTORIA_DIR, "components", "clients-screen-parts.tsx"), "utf8") + readFileSync(join(RESTORIA_DIR, "components", "clients-screen.tsx"), "utf8"));
  assert.ok(source.includes('type="search" className={`cp-input ${fieldSizeClass("q", "text")}`}'), "search is sized by the q entry");
  assert.ok(source.includes('<select id={statusId} className={`cp-input ${fieldSizeClass("", "select")}`}'));
  assert.ok(source.includes('<select id={sortId} className={`cp-input ${fieldSizeClass("", "select")}`}'));
  assert.equal(fieldSizeClass("q", "text"), "field-size-l");
});

/** The tags of a component file's source that open a text box, drop-down or text area, each with the code up to the next tag. */
function controlTagsInSource(file: string): string[] {
  const source = readFileSync(join(RESTORIA_DIR, "components", file), "utf8");
  const pieces = source.split(/<(?=input\b|select\b|textarea\b)/).slice(1);
  return pieces.map((piece) => piece.split("<")[0]).filter((tag) => !/type="(?:hidden|checkbox|radio|file|range|color)"/.test(tag));
}

const DIALOG_SITE = { slug: "dr-a", displayName: "Ιατρείο Α", broken: null, readOnly: false };

test("RS-UI-FIT-d: the publish, key, domain and quickstart dialogs carry a size class on every box", () => {
  const settings = renderToStaticMarkup(createElement(SettingsDialog, { onClose: () => {} }));
  assert.ok(settings.includes("<input"), "the settings dialog draws its boxes");
  assert.deepEqual(unsizedControls(settings), []);
  const brevo = renderToStaticMarkup(createElement(BrevoKeyDialog, { site: { slug: "dr-a", displayName: "Ιατρείο Α" }, onClose: () => {} }));
  assert.ok(brevo.includes("<input"));
  assert.deepEqual(unsizedControls(brevo), []);
  for (const kind of ["domain", "google"] as const) {
    const field = renderToStaticMarkup(createElement(DomainFormField, { id: "f", kind, label: "Τομέας", hint: "x", value: "", problem: undefined, onChange: () => {} }));
    assert.deepEqual(unsizedControls(field), [], kind);
  }
  const quickstart = [
    createElement(QuickstartImportDialog, { open: true, sites: [], onClose: () => {} }),
    createElement(QuickstartTemplateDialog, { open: true, onClose: () => {} }),
    createElement(QuickstartConvertDialog, { open: true, onClose: () => {} }),
    createElement(QuickstartExportDialog, { open: true, sites: [DIALOG_SITE], site: null, onClose: () => {} }),
    createElement(RollbackDialog, { site: DIALOG_SITE, onClose: () => {}, onDone: () => {} }),
    createElement(UpgradeAllDialog, { onClose: () => {}, onDone: () => {} }),
    createElement(WordsDialog, { onClose: () => {} }),
    createElement(SitesDashboard, { initialSites: [], initialTrash: [], now: Date.parse("2026-09-30T12:00:00.000Z") }),
  ];
  for (const dialog of quickstart) assert.deepEqual(unsizedControls(renderToStaticMarkup(dialog)), []);
  assert.deepEqual(unsizedControls(renderToStaticMarkup(createElement(ColleaguesSection, {}))), []);
});

test("RS-UI-FIT-d: every box in the files of the dialogs that cannot be drawn without a server carries a size class", () => {
  const files = ["quickstart-dialogs.tsx", "quickstart-site-dialogs.tsx", "publish-settings-dialog.tsx", "publish-domain-dialog.tsx", "brevo-key-dialog.tsx", "colleagues-section.tsx", "handover-dialog.tsx", "accounts-fields.tsx"];
  for (const file of files) {
    for (const tag of controlTagsInSource(file)) assert.ok(tag.includes("fieldSizeClass("), `${file}: ${SINGLE_SPACED(tag).slice(0, 80)}`);
  }
  assert.ok(controlTagsInSource("colleagues-section.tsx").length > 0, "the colleagues' boxes are found in the source");
  assert.ok(controlTagsInSource("handover-dialog.tsx").length > 0, "the handover's message box is found in the source");
});
/** Every `.tsx` file under a folder, without the tests. */
function componentFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return componentFiles(path);
    return name.endsWith(".tsx") && !name.includes(".test.") ? [path] : [];
  });
}

/** The tags that open a text box, drop-down or text area in a source file, each read up to its closing `>` outside braces. */
function openingTagsOfControls(source: string): string[] {
  const tags: string[] = [];
  for (const match of source.matchAll(/<(?:input|select|textarea)\b/g)) {
    let depth = 0;
    let end = match.index;
    for (; end < source.length; end++) {
      const character = source[end];
      if (character === "{") depth++;
      else if (character === "}") depth--;
      else if (character === ">" && depth === 0 && source[end - 1] !== "=") break;
    }
    tags.push(source.slice(match.index, end + 1));
  }
  return tags;
}

test("RS-UI-FIT: every text box, drop-down and text area drawn anywhere under src/app carries a size class", () => {
  const unsized: string[] = [];
  for (const file of componentFiles(join(process.cwd(), "src", "app"))) {
    for (const tag of openingTagsOfControls(readFileSync(file, "utf8"))) {
      if (/type="(?:hidden|checkbox|radio|file|range|color)"/.test(tag)) continue;
      // Words in a comment, a box whose props arrive in a spread that sets the class (the New Client field), and the number box whose class prop defaults to the sized one.
      if (/^<(?:input|select)>$/.test(tag) || tag.includes("{...common}") || tag.includes("className={className}")) continue;
      if (!/field-size-|fieldSizeClass\(/.test(tag)) unsized.push(`${file.slice(process.cwd().length + 1)}: ${SINGLE_SPACED(tag).slice(0, 90)}`);
    }
  }
  assert.deepEqual(unsized, []);
});

test("RS-UI-FIT: the folder path, the confirmation name and the account box of the site and publish dialogs get their kind's size", () => {
  assert.equal(fieldSizeClass("path", "text"), "field-size-l");
  assert.equal(fieldSizeClass("seed", "text"), "field-size-s");
  for (const file of ["site-dialogs.tsx", "publish-provision-dialog.tsx", "go-public-dialog.tsx", "publish-dialog-parts.tsx", "publish-operation-dialog.tsx", "publish-operation-dialog-parts.tsx", "sites-dashboard.tsx", "sites-dashboard-parts.tsx"]) {
    for (const tag of controlTagsInSource(file)) assert.ok(tag.includes("fieldSizeClass("), `${file}: ${SINGLE_SPACED(tag).slice(0, 80)}`);
  }
});
