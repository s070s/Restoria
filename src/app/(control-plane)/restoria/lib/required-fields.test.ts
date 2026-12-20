import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SaveComponentDialog } from "@/app/admin/component-dialogs";
import { PromptDialog, promptOutcome, TypeToConfirmDialog, typeToConfirmMatches } from "@/app/admin/dialogs";
import { FieldShell, TextField } from "@/app/admin/field-kit";
import { HoursForm } from "@/app/admin/hours-form";
import { IdField } from "@/app/admin/id-field";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { PageDialog } from "@/app/admin/page-settings";
import VariationDialog from "@/app/admin/variation-dialog";
import { parseContent } from "@/lib/schema";
import doctorExample from "../../../../../content/examples/doctor.content.json";
import { editorLabels } from "@/lib/editor-labels.el";
import { fieldProblem, isRequiredPath } from "@/lib/field-checks";
import { type HoursDay } from "@/lib/hours-edit";
import { componentNameProblem } from "@/lib/parts/component-edits";
import { setUiLanguage } from "@/lib/ui-text";
import { seedProblem } from "@/lib/variation";
import { CHECK_IDS, CHECK_SEVERITY, type CheckId } from "../publish/checks";
import { BrevoKeyDialog } from "../components/brevo-key-dialog";
import { ClientPanel } from "../components/client-panel";
import { ClientSiteSheet } from "../components/client-dialog";
import { MailSettingsPanel } from "../components/mail-settings-panel";
import { SettingsDialog } from "../components/publish-settings-dialog";
import { LinkSiteDialog, NewSiteDialog } from "../components/site-dialogs";
import { brevoKeyProblem } from "./brevo-key-copy";
import { CLIENT_LABELS } from "./client-rules";
import { TASK_LABEL } from "./clients-copy";
import { requiredClientFields } from "./client-form";
import { requiredClientRecordFields, TASK_TITLE_REQUIRED } from "./client-rules";
import { requiredColleagueFields } from "./colleague-rules";
import { folderProblem, nameProblem } from "./dashboard-copy";
import { MAIL_SETTINGS_LABELS, requiredMailSettingsFields } from "./mail-settings-rules";
import { requiredSettingsFields } from "./publish-copy";
import { OTHER_SPECIALTY } from "./specialties";

/**
 * The «*» of a required field and its one legend (RS-EDITOR-REQUIRED): the rule comes from the blocking checks and
 * the dialogs' own validators, the mark and the legend follow it, and every form is walked so a required field
 * without its mark fails here.
 */

afterEach(async () => {
  await setUiLanguage("el");
});

const noop = () => {};
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");

/** The markup without the stylesheet tags (hoisted to <head> in a browser). */
const render = (element: ReactElement) => renderToStaticMarkup(element).replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
const countOf = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length;

const MARK = /<span class="required-mark" aria-hidden="true"> \*<\/span>/g;
const LEGEND = /<p class="required-legend">/g;

const textField = (path: string) => createElement(TextField, { path, value: "", onChange: noop });

// ---------------------------------------------------------------------------------------------------------
// The rule

test("the required set is what the blocking schema rule refuses empty, taken from the same rules as the field lines", () => {
  // `content_invalid` is the blocking publish check that stands for the schema's rules: while it blocks, a field the
  // schema refuses empty is one whose emptiness blocks a publish.
  assert.equal(CHECK_SEVERITY.content_invalid, "blocking");
  const required: string[] = [];
  for (const path of Object.keys(editorLabels)) {
    const refusesEmpty = fieldProblem(path, "")?.blocksSave === true;
    // A link field is emptied to `null`, which the schema takes: only a text field the schema refuses empty is required.
    const isLinkField = /^(contact\.socials\.|presence\.|practice\.cv\.)/.test(path);
    assert.equal(isRequiredPath(path), refusesEmpty && !isLinkField, path);
    if (isRequiredPath(path)) required.push(path);
  }
  assert.deepEqual(required.sort(), [
    "contact.closures.from",
    "contact.closures.to",
    "contact.hours.ranges.close",
    "contact.hours.ranges.open",
    "forms.id",
    "practice.services.slug",
  ]);
});

test("a field outside the set stays unmarked: optional, and warning-only fields", () => {
  // An empty e-mail, phone, domain and link pass the schema; the ΑΦΜ, the postal code and a map address only warn.
  for (const path of ["contact.email", "contact.phone", "identity.domain", "contact.socials.facebook", "identity.legal.vatNumber", "contact.address.zip", "sections.map-embed.embedUrl", "announcement.link"]) {
    assert.equal(isRequiredPath(path), false, path);
    const html = render(textField(path));
    assert.doesNotMatch(html, /required-mark/, path);
    assert.doesNotMatch(html, /aria-required/, path);
  }
});

test("every blocking check is either about a required field's rule or is decided not to be about an empty field", () => {
  // A new blocking check must be placed here: if it can be about a field left empty, that field has to get its mark.
  const NOT_ABOUT_AN_EMPTY_FIELD: ReadonlySet<CheckId> = new Set<CheckId>([
    "dropped_keys",
    "fonts",
    "missing_media",
    "provisioning_placeholder",
    "example_details",
    "example_leftovers",
    "placeholder_mobile",
    "sample_content",
    "home_empty",
    "test_indexable",
    // UXF3-A: it is about a machine translation nobody has read, never about an empty field.
    "translation_review",
    "image_frame_engine_too_old",
    "animation_engine_too_old",
  ]);
  const blocking = CHECK_IDS.filter((id) => CHECK_SEVERITY[id] === "blocking");
  const unplaced = blocking.filter((id) => id !== "content_invalid" && !NOT_ABOUT_AN_EMPTY_FIELD.has(id));
  assert.deepEqual(unplaced, [], "a blocking check nobody decided about: does it block on an empty field? mark that field");
  for (const id of NOT_ABOUT_AN_EMPTY_FIELD) assert.equal(CHECK_SEVERITY[id], "blocking", `${id} no longer blocks: remove it here`);
});

// ---------------------------------------------------------------------------------------------------------
// The mark, the walk over the editor's fields

test("a required field: «*» after the label (hidden from screen readers), a hidden word, aria-required on the control", () => {
  const html = render(textField("practice.services.slug"));
  assert.match(html, /<label class="field-label" for="([^"]+)">[^<]*<span class="required-mark" aria-hidden="true"> \*<\/span><span class="visually-hidden"> Υποχρεωτικό<\/span><\/label>/);
  assert.match(html, /<input[^>]* aria-required="true"/);
  assert.equal(countOf(html, MARK), 1);
});

test("the walk: every editor field gets a mark and aria-required exactly when its path is required", () => {
  const marked: string[] = [];
  for (const path of Object.keys(editorLabels)) {
    const html = render(textField(path));
    const hasMark = countOf(html, MARK) === 1;
    assert.equal(hasMark, isRequiredPath(path), `${path}: the mark`);
    assert.equal(html.includes('aria-required="true"'), isRequiredPath(path), `${path}: aria-required`);
    if (hasMark) marked.push(path);
  }
  assert.ok(marked.includes("forms.id") && marked.includes("practice.services.slug"), "the walk reached the required fields");
});

test("an identifier field is required (it is never saved empty) and brings its own legend", () => {
  const html = render(createElement(IdField, { path: "forms.fields.id", kind: "field", value: "name", others: [], onChange: noop }));
  assert.equal(countOf(html, MARK), 1);
  assert.equal(countOf(html, LEGEND), 1);
  assert.match(html, /aria-required="true"/);
});

test("the shell marks only on a required path, and a control can read it", () => {
  const seen: boolean[] = [];
  const shell = (path: string) => {
    const props = {
      path,
      children: (ids: { id: string; required: boolean }) => {
        seen.push(ids.required);
        return createElement("input", { id: ids.id });
      },
    };
    return createElement(FieldShell, props);
  };
  assert.equal(countOf(render(shell("forms.id")), MARK), 1);
  assert.equal(countOf(render(shell("contact.phone")), MARK), 0);
  assert.deepEqual(seen, [true, false]);
});

// ---------------------------------------------------------------------------------------------------------
// The legend and the language

const DAYS: HoursDay["day"][] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const week = (open: boolean): HoursDay[] => DAYS.map((day) => ({ day, open, ranges: [{ open: "09:00", close: "17:00" }] }));

test("the legend shows once where there is a mark and nowhere else: the hours form", () => {
  const closed = render(createElement(HoursForm, { value: week(false), onChange: noop }));
  assert.equal(countOf(closed, MARK), 0);
  assert.equal(countOf(closed, LEGEND), 0);
  const open = render(createElement(HoursForm, { value: week(true), onChange: noop }));
  assert.equal(countOf(open, MARK), 7, "one per open day, after its name");
  assert.equal(countOf(open, LEGEND), 1);
  assert.equal(countOf(open, /aria-required="true"/g), 14);
  assert.equal(countOf(open, /visually-hidden/g), 0, "the unlabelled times say it with aria-required only");
  const noLegend = render(createElement(HoursForm, { value: week(true), onChange: noop, legend: false }));
  assert.equal(countOf(noLegend, LEGEND), 0);
  assert.equal(countOf(noLegend, MARK), 7, "the open days stay marked when the caller shows the legend");
});

test("marks and legend follow the interface language", async () => {
  assert.match(render(createElement(RequiredLegend)), /<span aria-hidden="true">\*<\/span> Υποχρεωτικό<\/p>/);
  await setUiLanguage("en");
  assert.match(render(createElement(RequiredLegend)), /<span aria-hidden="true">\*<\/span> Required<\/p>/);
  assert.match(render(createElement("label", null, "Name", createElement(RequiredMark))), /<span class="visually-hidden"> Required<\/span>/);
  assert.match(render(textField("forms.id")), /<span class="visually-hidden"> Required<\/span>/);
});

// ---------------------------------------------------------------------------------------------------------
// The dialogs: their required fields come from their own validators

test("each dialog's required fields are what its validator refuses empty", () => {
  // The new-site name and folder (site, preset and client dialogs), the block name, the seed, the Brevo key (its dialog has a second
  // action that needs no key, so the key box is not marked required: see the walk below).
  assert.notEqual(nameProblem(""), null);
  assert.notEqual(folderProblem("", new Set()), null);
  assert.equal(componentNameProblem(""), "empty");
  assert.notEqual(seedProblem(""), null);
  assert.notEqual(brevoKeyProblem(""), null);
  // The client dialog: the doctor's name and specialty, and the title of an «other» specialty only then.
  assert.deepEqual([...requiredClientFields("")].sort(), ["nameEl", "specialtyId"]);
  assert.deepEqual([...requiredClientFields("urology")].sort(), ["nameEl", "specialtyId"]);
  assert.deepEqual([...requiredClientFields(OTHER_SPECIALTY)].sort(), ["nameEl", "specialtyId", "specialtyOtherEl"]);
  // The dashboard's client form and task form, the mail settings, the colleagues' rows, the publish settings.
  assert.deepEqual([...requiredClientRecordFields()], ["name"]);
  assert.equal(TASK_TITLE_REQUIRED, true);
  assert.deepEqual([...requiredMailSettingsFields()].sort(), ["host", "port", "user"]);
  assert.deepEqual([...requiredColleagueFields()].sort(), ["email", "name"]);
  assert.deepEqual([...requiredSettingsFields(false)].sort(), ["cloudflareApiToken", "expectedGithubLogin", "githubOrg"]);
  assert.deepEqual([...requiredSettingsFields(true)].sort(), ["expectedGithubLogin", "githubOrg"], "a stored key stands in for the pasted one");
});

// ---------------------------------------------------------------------------------------------------------
// The walk over every form: what is marked is what the form's validator refuses empty

/** The names of a form's aria-required controls (their label's own text), and how many «*», hidden words and legends it shows. */
function requiredReport(element: ReactElement) {
  const html = render(element);
  const labelOf = new Map<string, string>();
  for (const match of html.matchAll(/<label[^>]*\sfor="([^"]+)"[^>]*>([\s\S]*?)<\/label>/g)) {
    const text = match[2]
      .replace(/<span class="required-mark"[^>]*>[^<]*<\/span>/, "")
      .replace(/<span class="visually-hidden">[^<]*<\/span>/, "")
      .replace(/<[^>]+>/g, "");
    labelOf.set(match[1], text.trim());
  }
  const names: string[] = [];
  for (const control of html.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)) {
    if (!control[0].includes('aria-required="true"')) continue;
    names.push(labelOf.get(/\sid="([^"]+)"/.exec(control[0])?.[1] ?? "") ?? "(no label)");
  }
  const spoken = countOf(html, /<span class="visually-hidden"> Υποχρεωτικό<\/span>/g);
  return { names: names.sort(), marks: countOf(html, MARK), legends: countOf(html, LEGEND), spoken };
}

/** Each marked control has its «*» and its hidden word, and the form shows its legend (`legends` of them). */
function assertWalked(name: string, element: ReactElement, expected: string[], legends = 1) {
  const report = requiredReport(element);
  assert.deepEqual(report.names, [...expected].sort(), `${name}: the marked controls`);
  assert.equal(report.marks, expected.length, `${name}: one «*» for each`);
  assert.equal(report.spoken, expected.length, `${name}: one hidden word for each`);
  assert.equal(report.legends, legends, `${name}: the legend`);
}

test("every form that can be drawn alone: its marked controls are exactly the fields its validator refuses empty", () => {
  const closeNoop = () => {};
  // Dialogs whose validator can be called with the empty value.
  assert.notEqual(nameProblem(""), null);
  assertWalked("new site", createElement(NewSiteDialog, { open: true, sites: [], onCancel: closeNoop, onCreated: closeNoop }), ["Όνομα στη λίστα"]);
  assert.deepEqual(promptOutcome(""), { empty: true });
  assertWalked("prompt", createElement(PromptDialog, { open: true, title: "Νέο σετ στυλ", label: "Όνομα", onSubmit: closeNoop, onCancel: closeNoop }), ["Όνομα"]);
  assert.equal(typeToConfirmMatches("", "Ιατρείο", "iatreio"), false);
  assertWalked(
    "type to confirm",
    createElement(TypeToConfirmDialog, { open: true, title: "Διαγραφή", message: "Μήνυμα", displayName: "Ιατρείο", folderName: "iatreio", onConfirm: closeNoop, onCancel: closeNoop }),
    ["Όνομα στη λίστα"],
  );
  assert.equal(componentNameProblem(""), "empty");
  assertWalked("component name", createElement(SaveComponentDialog, { suggested: "", onSave: () => null, onClose: closeNoop }), ["Όνομα"]);
  assert.notEqual(seedProblem(""), null);
  assertWalked("variation", createElement(VariationDialog, { content: parseContent(doctorExample), onApply: closeNoop, onClose: closeNoop }), ["Παραλλαγή εμφάνισης"]);
  assert.notEqual(brevoKeyProblem(""), null);
  assertWalked("brevo key", createElement(BrevoKeyDialog, { site: { slug: "x", displayName: "X" }, onClose: closeNoop }), [], 0);
  // Forms whose required fields are computed by their own validator on an empty form.
  assertWalked(
    "mail settings",
    createElement(MailSettingsPanel, { onClose: closeNoop }),
    [...requiredMailSettingsFields()].map((field) => MAIL_SETTINGS_LABELS[field]),
  );
  assertWalked("publish settings (no stored key)", createElement(SettingsDialog, { onClose: closeNoop }), ["Κλειδί Cloudflare", "Οργανισμός GitHub", "Λογαριασμός GitHub"]);
  assert.equal(requiredSettingsFields(false).size, 3);
  const client = { id: 1, name: "", status: "prospect" as const, specialtyId: "", city: "", email: "", phone: "", notes: "", siteSlug: "", sampleSlug: "", sampleSeed: null, sampleMadeAt: null, createdAt: "", updatedAt: "" };
  const overview = { settings: { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null }, sites: {} };
  assertWalked(
    "client form of the dashboard",
    createElement(ClientPanel, { detail: { client, tasks: [], emails: [], files: [] }, sites: [], overview, onSaved: closeNoop } as never),
    // The panel holds two forms: the client's own (its required fields) and the task form (its title).
    [...requiredClientRecordFields()].map((field) => CLIENT_LABELS[field]).concat(TASK_TITLE_REQUIRED ? [TASK_LABEL] : []),
    2,
  );
  // The page dialog: its title is the one thing «Δημιουργία» waits for (the button is disabled while it is empty: not drivable here).
  assertWalked("new page", createElement(PageDialog, { content: parseContent(doctorExample), request: { kind: "add" }, onSubmit: closeNoop, onClose: closeNoop }), ["Τίτλος σελίδας"]);
});

test("the new-client dialog marks the doctor's name and specialty and the site's name and folder; «open read-only» its path and name", () => {
  const closeNoop = () => {};
  const report = requiredReport(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: closeNoop, onCreated: closeNoop }));
  // Required by `clientFormProblems` (name, specialty) and by `nameProblem` / `folderProblem` (the site's own two).
  assert.equal(report.names.length, requiredClientFields("").size + 2);
  assert.deepEqual(report.names, ["Ειδικότητα", "Όνομα ιατρού", "Όνομα", "Όνομα φακέλου"].sort());
  assert.equal(report.legends, 2, "steps 1 and 4 each show one");
  assert.notEqual(folderProblem("", new Set()), null);
  // «Open read-only»: the path is checked inline by `!path.trim()` (not callable alone).
  assertWalked("open read-only", createElement(LinkSiteDialog, { open: true, sites: [], onCancel: closeNoop, onCreated: closeNoop }), ["Διαδρομή φακέλου", "Όνομα στη λίστα"]);
});

// ---------------------------------------------------------------------------------------------------------
// The walk over every form's source

function sourceFiles(folder: string): string[] {
  const files: string[] = [];
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) files.push(...sourceFiles(path));
    else if (path.endsWith(".tsx") && !path.endsWith(".test.tsx")) files.push(path);
  }
  return files;
}

const EDITOR_FORM_FOLDERS = [join(ROOT, "src", "app", "admin"), join(ROOT, "src", "app", "(control-plane)")];
const editorSources = EDITOR_FORM_FOLDERS.flatMap(sourceFiles).map((file) => ({ name: relative(ROOT, file).replaceAll("\\", "/"), text: readFileSync(file, "utf8") }));

/** The files with a form (`<form`, or a page that takes `onSubmit`) that have no required field, and why. */
const FORMS_WITHOUT_A_REQUIRED_FIELD: Readonly<Record<string, string>> = {
  "src/app/admin/tab-pages.tsx": "only passes `onSubmit` to the page dialog (page-settings.tsx)",
  "src/app/admin/panels/page-tabs.tsx": "only passes `onSubmit` to the page dialog (page-settings.tsx)",
  "src/app/(control-plane)/restoria/components/brevo-key-dialog.tsx": "the key box is optional: «Μόνο έλεγχος Turnstile» needs no key (an empty «Αποθήκευση» is still refused by brevoKeyProblem)",
  "src/app/(control-plane)/restoria/intake/page.tsx": "the import form: the folder name is optional (derived from the practice's name) and the JSON comes pasted or as a file",
};

/** A file's text with its `<file>-parts.tsx` sibling's (RS-CODE-COMP): a form's fields may be drawn by a part there. */
function withParts(file: { name: string; text: string }): string {
  const parts = editorSources.find((candidate) => candidate.name === file.name.replace(/\.tsx$/, "-parts.tsx"));
  return parts ? file.text + parts.text : file.text;
}

test("every form of the editor and the dashboard has a marked field, or is listed here with the reason it has none", () => {
  const unmarked = editorSources
    .filter((file) => /<form\b|onSubmit=/.test(file.text) && !/<RequiredMark\b/.test(withParts(file)))
    .map((file) => file.name)
    .filter((name) => !Object.hasOwn(FORMS_WITHOUT_A_REQUIRED_FIELD, name));
  assert.deepEqual(unmarked, [], "a form with no «*»: mark its required fields, or list it with the reason it has none");
  for (const name of Object.keys(FORMS_WITHOUT_A_REQUIRED_FIELD)) {
    const file = editorSources.find((candidate) => candidate.name === name);
    assert.ok(file && !/<RequiredMark\b/.test(file.text), `${name} has marks now: remove it from the list`);
  }
});

test("a native required input or an aria-required control has a mark in its file, and a file with marks has a legend", () => {
  const withoutMark: string[] = [];
  const withoutLegend: string[] = [];
  for (const file of editorSources) {
    if (file.name.endsWith("/required-mark.tsx")) continue;
    const code = file.text.replace(/\/\/.*$/gm, "");
    const needsMark = /\baria-required=|<(?:input|select|textarea)\b[^>]*\srequired\b/.test(code);
    const hasMark = /<RequiredMark\b/.test(code) || /requiredOverride|isRequiredPath/.test(code);
    if (needsMark && !hasMark) withoutMark.push(file.name);
    // field-kit's shell only marks; the forms that use its fields place the legend (or the field brings it: IdField, HoursForm).
    const placesMarks = /<RequiredMark\b/.test(code) && !file.name.endsWith("/field-kit.tsx");
    if (placesMarks && !/<RequiredLegend\b/.test(code)) withoutLegend.push(file.name);
  }
  assert.deepEqual(withoutMark, []);
  assert.deepEqual(withoutLegend, []);
});

test("the published site's own forms carry no editor mark: the site ships nothing new", () => {
  const shared = join(ROOT, "src", "components");
  const leaked = sourceFiles(shared).filter((file) => /required-mark|RequiredMark|RequiredLegend/.test(readFileSync(file, "utf8")));
  assert.deepEqual(leaked, []);
});
