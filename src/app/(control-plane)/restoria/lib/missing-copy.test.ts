import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BOTTOM_SHEET_HEIGHT, NARROW_QUERY, Z_LAYERS } from "@/lib/admin-layout";
import { firstOpenLineWords } from "@/lib/task-bar-copy";
import { sourceText } from "@/lib/test-fixtures/spec-harness";
import { FieldGo } from "../components/leftover-list";
import { FieldLinks, carryMissingEditor, type PublishFlow } from "../components/publish-dialog-parts";
import { StepRow } from "../components/handover-dialog";
import { ClearOffer, DOCK_STYLES, MISSING_STYLES, MissingDock, MissingList, MissingNextStep, focusMissingBadge, settingsSavedFrom, shouldFocusClearTarget, type ClearPhase } from "../components/missing-dialog";
import type { HandoverStep } from "./handover";
import { blockingRows, groupMissingRows, hasExampleRows, missingBadgeLabel, missingCount, missingNextStep, missingRows, nextMissingRow, testBlockingCount, testBlockingRows, MISSING_LABEL, PLACE_SEPARATOR, settingsStepFirst, type ClearablePart, type MissingEditor, type MissingReport } from "./missing-copy";

/**
 * «Τι λείπει πριν τη δημοσίευση» (RS-UX-FIX-04, UX-021): the list as the dialog draws it from a report, and the number
 * the task bar's badge shows. The report itself (`siteMissing`) is tested with the checks (`site-checks.test.ts`).
 */

const SLUG = "dr-reviou";

const REPORT: MissingReport = {
  blocking: [
    {
      id: "example_leftovers",
      message: "Ο ιστότοπος κρατά ακόμη κείμενα ή στοιχεία του παραδείγματος που δεν έδωσε ο πελάτης.",
      items: ["Υπηρεσίες", "Ο Ιατρός → 1. Παρουσίαση ιατρού → Κείμενο"],
      fields: [
        { label: "Υπηρεσίες", path: ["practice", "services"] },
        { label: "Ο Ιατρός → 1. Παρουσίαση ιατρού → Κείμενο", path: ["pages", 1, "sections", 0, "props", "body", "el"] },
      ],
    },
    { id: "provisioning_placeholder", message: "Το wrangler.jsonc έχει ακόμη τιμή που συμπληρώνεται στην πρώτη δημοσίευση.", items: [], fields: [] },
  ],
  warnings: [{ id: "seo_description", message: "Σελίδες χωρίς περιγραφή για το Google.", items: ["Αρχική → Περιγραφή στο Google"], fields: [{ label: "Αρχική → Περιγραφή στο Google", path: ["pages", 0, "seo", "description", "el"] }] }],
};

const text = (markup: string) => markup.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"');

test("the list: what stops a publish first, then the warnings; every field has its «Μετάβαση» to that field", () => {
  const markup = renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report: REPORT }));
  assert.ok(markup.indexOf("Σταματούν τη δημοσίευση") < markup.indexOf("Προειδοποιήσεις"));
  assert.ok(markup.indexOf("Υπηρεσίες") < markup.indexOf("Προειδοποιήσεις"), "blocking rows before the warnings");
  // «Υπηρεσίες» too: a row with no «Μετάβαση» is what the audit found (UX-021, UX-029).
  assert.match(markup, /<a class="cp-go" href="\/restoria\/sites\/dr-reviou\?field=practice\.services" aria-label="Μετάβαση: Υπηρεσίες">Μετάβαση<\/a>/);
  assert.match(markup, /href="\/restoria\/sites\/dr-reviou\?field=pages\.1\.sections\.0\.props\.body\.el" aria-label="Μετάβαση: Ο Ιατρός → 1\. Παρουσίαση ιατρού → Κείμενο"/);
  assert.match(markup, /href="\/restoria\/sites\/dr-reviou\?field=pages\.0\.seo\.description\.el"/, "a warning's field too");
  assert.equal((markup.match(/>Μετάβαση</g) ?? []).length, 3, "one per field, none for a sentence that names no field");
  assert.ok(text(markup).includes("Το wrangler.jsonc έχει ακόμη τιμή"), "a finding with no field is its sentence");
});

test("CP-PUBLISH-05: a finding that names no field lists its items, so «N αρχεία λείπουν» says which files", () => {
  const report: MissingReport = {
    blocking: [
      { id: "missing_media", message: "2 αρχεία λείπουν.", items: ["images/gone.jpg", "images/lost.webp"], fields: [] },
      { id: "example_leftovers", message: "Κείμενα του παραδείγματος.", items: ["Υπηρεσίες"], fields: [{ label: "Υπηρεσίες", path: ["practice", "services"] }] },
    ],
    warnings: [],
  };
  const markup = renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report }));
  assert.ok(text(markup).includes("images/gone.jpg") && text(markup).includes("images/lost.webp"), "each missing file is named");
  assert.equal((text(markup).match(/Υπηρεσίες/g) ?? []).length, 1, "a finding that has its fields shows them once, not again as items");
  assert.equal((markup.match(/>Μετάβαση</g) ?? []).length, 1);
});

test("CP-PUBLISH-06: the empty list does not claim every check passes (the engine's fonts are checked by «Δημοσίευση» only)", () => {
  const none = text(renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report: { blocking: [], warnings: [] } })));
  assert.doesNotMatch(none, /όλους τους ελέγχους/);
  assert.match(none, /μηχανής/);
});

test("an empty report says nothing is missing; one with only warnings has no «Σταματούν» heading", () => {
  const none = text(renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report: { blocking: [], warnings: [] } })));
  assert.match(none, /^Δεν λείπει τίποτα/);
  const warnings = text(renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report: { blocking: [], warnings: REPORT.warnings } })));
  assert.ok(!warnings.includes("Σταματούν τη δημοσίευση") && warnings.includes("Προειδοποιήσεις"));
});

test("the badge counts the rows that stop a publish, a finding with no field as one; warnings are in the list, not in the count", () => {
  assert.equal(missingCount(REPORT), 3);
  assert.equal(missingCount({ blocking: [], warnings: REPORT.warnings }), 0);
  assert.equal(missingBadgeLabel(3), "Τι λείπει πριν τη δημοσίευση: 3");
});

test("V3-7 review: the first-open line's «sample texts and pictures» is said only while a blocking row is the example's", () => {
  const exampleRow = { id: "example_details", message: "Στοιχεία του παραδείγματος.", items: [], fields: [{ label: "Κινητό", path: ["contact", "mobile"] }] } as const;
  const emptyRow = { id: "seo_title", message: "Κενός τίτλος.", items: [], fields: [{ label: "Τίτλος", path: ["seo", "title"] }] } as const;
  assert.equal(hasExampleRows({ blocking: [emptyRow, exampleRow], warnings: [] }), true);
  // A blank site, or one whose rows are only empty or wrong fields, has no sample content to speak of.
  assert.equal(hasExampleRows({ blocking: [emptyRow], warnings: [] }), false);
  assert.equal(hasExampleRows({ blocking: [], warnings: [exampleRow] }), false, "a warning does not stop a publish");
});

// ---------------------------------------------------------------------------------------------------------
// UXF-12

/** A wizard site's list as the checks give it: the same field named by several checks, under different labels. */
function wizardReport(): MissingReport {
  const field = (index: number) => ({ label: `Πεδίο ${index}`, path: ["practice", `field${index}`] });
  const first = Array.from({ length: 20 }, (_, index) => field(index));
  // «Κινητό» is named by the example's details, by the leftovers and by the placeholder mobile: three rows, one field, two labels.
  const mobile = (label: string) => ({ label, path: ["contact", "mobile"] });
  const own = [mobile("Κινητό τηλέφωνο"), ...Array.from({ length: 4 }, (_, index) => field(20 + index))];
  const leftovers = [mobile("Κινητό (WhatsApp/Viber)"), ...Array.from({ length: 4 }, (_, index) => field(index))];
  return {
    blocking: [
      { id: "example_leftovers", message: "Στοιχεία του παραδείγματος.", items: [], fields: [...first, ...leftovers] },
      { id: "example_details", message: "Στοιχεία του ιατρού του παραδείγματος.", items: [], fields: own },
      { id: "placeholder_mobile", message: "Ο αριθμός είναι του παραδείγματος.", items: [], fields: [mobile("Κινητό")] },
    ],
    warnings: [],
  };
}

test("UXF-12 A2-03: the badge counts distinct fields: 31 raw rows for 25 fields count 25, and a field named twice has one label", () => {
  const report = wizardReport();
  const raw = report.blocking.flatMap((finding) => finding.fields);
  assert.equal(raw.length, 20 + 5 + 5 + 1);
  assert.equal(missingCount(report), 25);
  const mobiles = missingRows(report.blocking).filter((row) => row.path.join(".") === "contact.mobile");
  assert.deepEqual(
    mobiles.map((row) => row.label),
    ["Κινητό (WhatsApp/Viber)"],
    "one row, under the label of the first check that names it",
  );
  const markup = text(renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report })));
  assert.equal((markup.match(/Κινητό/g) ?? []).length, 1);
});

test("UXF-12 A2-02: the rows are grouped by the place they are edited, and the blocking sentence is said once", () => {
  const rows = [
    { label: "Υπηρεσίες", path: ["practice", "services"] },
    { label: "Τηλέφωνο", path: ["contact", "phone"] },
    { label: "Αρχική → 1. Κεντρική εικόνα → Όνομα ιατρού (ΕΛ)", path: ["pages", 0, "sections", 0, "props", "doctorName", "el"], page: "Αρχική" },
    { label: "Ο Ιατρός → 1. Παρουσίαση → Κείμενο", path: ["pages", 1, "sections", 0, "props", "body", "el"], page: "Ο Ιατρός" },
    { label: "Αρχική → 2. Χάρτης → Διεύθυνση", path: ["pages", 0, "sections", 1, "props", "address"], page: "Αρχική" },
    { label: "Ρυθμίσεις", path: ["redirects", 0] },
  ];
  assert.deepEqual(
    groupMissingRows(rows).map((group) => [group.heading, group.rows.length]),
    [
      ["Στοιχεία ιατρείου", 1],
      ["Επικοινωνία", 1],
      ["Σελίδα: Αρχική", 2],
      ["Σελίδα: Ο Ιατρός", 1],
      ["Άλλες ρυθμίσεις", 1],
    ],
  );
  const report: MissingReport = {
    blocking: [
      { id: "example_leftovers", message: "Πρώτη πρόταση.", items: [], fields: rows.slice(0, 3) },
      { id: "example_details", message: "Δεύτερη πρόταση.", items: [], fields: rows.slice(3) },
    ],
    warnings: [],
  };
  const markup = renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report }));
  assert.equal((markup.match(/δεν προχωρά μέχρι να διορθωθούν/g) ?? []).length, 1, "said once, under the heading");
  assert.ok(markup.indexOf("Στοιχεία ιατρείου") < markup.indexOf("Σελίδα: Αρχική"));
  assert.match(markup, /<li><span>1\. Κεντρική εικόνα → Όνομα ιατρού \(ΕΛ\)<\/span>/, "a page's row does not repeat the page");
  assert.deepEqual(
    blockingRows(report)
      .map((row) => row.label)
      .slice(0, 2),
    ["Υπηρεσίες", "Τηλέφωνο"],
    "the docked bar's «Επόμενο» walks the list in the order shown",
  );
});

test("UXF-12 A2-01: in the editor «Μετάβαση» is a button that opens the field in place (no address, no reload); on the dashboard it stays a link", () => {
  const editor: MissingEditor = { goTo: () => undefined, clear: async () => 0, undo: async () => undefined, publish: async () => undefined, publishHold: () => null };
  const inEditor = renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report: REPORT, editor }));
  assert.equal((inEditor.match(/<button type="button" class="cp-go"/g) ?? []).length, 3);
  assert.doesNotMatch(inEditor, /<a /);
  const onDashboard = renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report: REPORT }));
  assert.equal((onDashboard.match(/<a class="cp-go" href=/g) ?? []).length, 3);
});

test("UXF-12: «Επόμενο» goes to the field after the current one, and round to the first", () => {
  const rows = blockingRows(REPORT);
  assert.equal(nextMissingRow(rows, null)?.label, "Υπηρεσίες");
  assert.equal(nextMissingRow(rows, "practice.services")?.path.join("."), "pages.1.sections.0.props.body.el");
  assert.equal(nextMissingRow(rows, "pages.1.sections.0.props.body.el")?.label, "Υπηρεσίες");
  assert.equal(nextMissingRow([], null), null);
});

test("UXF-12: the docked bar says how many are left, offers «Επόμενο» and «Λίστα», and is gone at zero", () => {
  const noop = () => undefined;
  const bar = text(renderToStaticMarkup(createElement(MissingDock, { report: REPORT, currentKey: null, onGo: noop, onList: noop, onClose: noop })));
  assert.match(bar, /Επόμενο που λείπει \(3\)/);
  assert.match(bar, /Επόμενο/);
  assert.match(bar, /Λίστα/);
  const none = renderToStaticMarkup(createElement(MissingDock, { report: { blocking: [], warnings: REPORT.warnings }, currentKey: null, onGo: noop, onList: noop, onClose: noop }));
  assert.equal(none, "");
});

const PARTS: ClearablePart[] = [
  { label: "Αναλυτικό βιογραφικό", path: ["practice", "cv"], example: {}, empty: {} },
  { label: "Ασφαλιστικά ταμεία", path: ["practice", "insurance"], example: [], empty: [] },
];

test("UXF-12 A2-05: the offer asks once, lists exactly what will be emptied, has a verb button, and after it offers «Αναίρεση»", () => {
  const noop = () => undefined;
  const render = (phase: Parameters<typeof ClearOffer>[0]["phase"]) => renderToStaticMarkup(createElement(ClearOffer, { parts: PARTS, phase, onAsk: noop, onCancel: noop, onConfirm: noop, onUndo: noop }));
  const offer = render({ step: "offer" });
  assert.match(offer, />Άδειασμα όλων</);
  assert.doesNotMatch(offer, />Άδειασμα</, "nothing is emptied from the first view");
  const ask = render({ step: "ask" });
  assert.ok(ask.includes("Αναλυτικό βιογραφικό") && ask.includes("Ασφαλιστικά ταμεία"), "every part that goes is named");
  assert.match(ask, /<button[^>]*>Άδειασμα<\/button>/);
  assert.match(ask, /<button[^>]*data-autofocus[^>]*>Άκυρο<\/button>/, "the cancel button has the focus");
  assert.match(render({ step: "done", cleared: 2 }), />Αναίρεση</);
  assert.doesNotMatch(render({ step: "done", cleared: 0 }), />Αναίρεση</, "nothing was emptied, nothing to undo");
  const noParts = renderToStaticMarkup(createElement(ClearOffer, { parts: [], phase: { step: "offer" }, onAsk: noop, onCancel: noop, onConfirm: noop, onUndo: noop }));
  assert.equal(noParts, "", "no offer without parts");
});

// ---------------------------------------------------------------------------------------------------------
// UXF-12 review round

const noop = () => undefined;
const editorOf = (goTo: (path: readonly (string | number)[]) => void = noop): MissingEditor => ({ goTo, clear: async () => 0, undo: async () => undefined, publish: async () => undefined, publishHold: () => null });
const SITE = { slug: SLUG, displayName: "Δρ Ρεβιού" };

test("UXF-12 M1: a row is grouped by the page it lives on, never by the first words of its label; two pages with one title are two groups", () => {
  const rows = [
    { label: "Πορτρέτο ιατρού", path: ["pages", 0, "sections", 0, "props", "portrait"], page: "Αρχική" },
    { label: "Αρχική → 2. Χάρτης → Διεύθυνση", path: ["pages", 0, "sections", 1, "props", "address"], page: "Αρχική" },
    { label: "Κείμενο", path: ["pages", 1, "sections", 0, "props", "body", "el"], page: "Αρχική" },
    { label: "Φωτογραφίες του παραδείγματος", path: ["pages", 2, "sections", 0, "props", "background"] },
  ];
  const groups = groupMissingRows(rows);
  assert.deepEqual(
    groups.map((group) => [group.heading, group.rows.length]),
    [
      ["Σελίδα: Αρχική", 2],
      ["Σελίδα: Αρχική", 1],
      ["Άλλες ρυθμίσεις", 1],
    ],
    "a row with no known page goes under the site-level heading, not under a heading named after its field",
  );
  assert.equal(new Set(groups.map((group) => group.key)).size, groups.length, "two groups with one title still have two keys");
  const markup = renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report: { blocking: [{ id: "example_leftovers", message: "x", items: [], fields: rows }], warnings: [] } }));
  assert.doesNotMatch(text(markup), /Σελίδα: (Πορτρέτο|Φωτογραφίες)/);
  assert.match(markup, /<li><span>Πορτρέτο ιατρού<\/span>/, "a label that does not start with its page is shown whole");
  assert.match(markup, /<li><span>2\. Χάρτης → Διεύθυνση<\/span>/, "a label that starts with its page loses it");
});

test("UXF-12 L9: a row whose field holds other listed fields gives way to them (the address and its street), by path and not by text", () => {
  const field = (label: string, ...path: (string | number)[]) => ({ label, path });
  const rows = missingRows([
    {
      id: "example_leftovers",
      message: "x",
      items: [],
      fields: [field("Διεύθυνση", "contact", "address"), field("Οδός, αριθμός", "contact", "address", "street"), field("Πλήρης διεύθυνση", "contact", "address", "full"), field("Τηλέφωνο", "contact", "phone"), field("Δεύτερο τηλέφωνο", "contact", "phone2")],
    },
  ]);
  assert.deepEqual(
    rows.map((row) => row.label),
    ["Οδός, αριθμός", "Πλήρης διεύθυνση", "Τηλέφωνο", "Δεύτερο τηλέφωνο"],
  );
  assert.equal(PLACE_SEPARATOR, " → ", "the one separator of a field's place");
});

test("UXF-12 M2/M7: every «Μετάβαση» inside the editor is the same button that opens the field in place: the list, the handover's steps and the refused publish's links", () => {
  const opened: string[] = [];
  const editor = editorOf((path) => opened.push(path.join(".")));
  const step: HandoverStep = { id: "indexing", group: "now", title: "Εκτός μηχανών αναζήτησης", actor: "you", state: "needs_you", checked: false, detail: "Κλείστε το.", minutes: 0, field: ["identity", "noindex"] };
  const handover = renderToStaticMarkup(createElement(StepRow, { step, slug: SLUG, onCommand: noop, editor }));
  assert.match(handover, /<button type="button" class="cp-handover-link" aria-label="Μετάβαση: Εκτός μηχανών αναζήτησης">Μετάβαση<\/button>/);
  assert.doesNotMatch(handover, /<a /, "no link that would reload the editor");
  const fields = [{ label: "Αρχική → 2. Βίντεο εισαγωγής → Υπότιτλοι", path: ["pages", 0, "sections", 1, "props", "captions"] }];
  const refused = renderToStaticMarkup(createElement(FieldLinks, { slug: SLUG, fields, editor }));
  assert.match(refused, /<button type="button" class="cp-go" aria-label="Μετάβαση: Αρχική → 2\. Βίντεο εισαγωγής → Υπότιτλοι">Μετάβαση<\/button>/);
  assert.doesNotMatch(refused, /<a /);
  // On the dashboard both stay links to the editor's address, and the refused publish's link now says where it goes.
  const dashboard = renderToStaticMarkup(createElement(FieldLinks, { slug: SLUG, fields }));
  assert.match(dashboard, /<a href="\/restoria\/sites\/dr-reviou\?field=pages\.0\.sections\.1\.props\.captions" aria-label="Μετάβαση: Αρχική → 2\. Βίντεο εισαγωγής → Υπότιτλοι">Μετάβαση<\/a>/);
  // The shared control: its press opens the field.
  const control = FieldGo({ slug: SLUG, path: ["identity", "noindex"], where: "Εκτός μηχανών αναζήτησης", className: "cp-go", editor }) as ReactElement<{ onClick: () => void }>;
  control.props.onClick();
  assert.deepEqual(opened, ["identity.noindex"]);
});

test("UXF-12 M2: the handover's «missing» command and the next flows keep the editor, so «Μετάβαση» still opens in place", () => {
  const editor = editorOf();
  const info = {} as never;
  const handover: PublishFlow = { kind: "handover", site: SITE, info, missingEditor: editor };
  const next = carryMissingEditor({ kind: "missing", site: SITE, info }, handover);
  assert.equal("missingEditor" in next ? next.missingEditor : undefined, editor);
  const without = carryMissingEditor({ kind: "missing", site: SITE, info }, { kind: "handover", site: SITE, info });
  assert.equal("missingEditor" in without, false, "the dashboard has no editor to carry");
});

test("UXF-12 M4: «Γιατί σταματά;» is under the blocking group only; the warnings' summary says what they mean", () => {
  const both = renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report: REPORT }));
  const warnings = both.slice(both.indexOf("Προειδοποιήσεις"));
  assert.doesNotMatch(warnings, /Γιατί σταματά/);
  assert.match(warnings, /<summary[^>]*>Τι σημαίνουν;<\/summary>/);
  assert.match(both.slice(0, both.indexOf("Προειδοποιήσεις")), /<summary[^>]*>Γιατί σταματά;<\/summary>/);
  const onlyWarnings = renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report: { blocking: [], warnings: REPORT.warnings } }));
  assert.doesNotMatch(onlyWarnings, /Γιατί σταματά/);
});

test("UXF-12 M3: after each step of the offer the focus goes to the element that now stands where the pressed button was", () => {
  const offer: ClearPhase = { step: "offer" };
  const ask: ClearPhase = { step: "ask" };
  const done: ClearPhase = { step: "done", cleared: 2 };
  const back: ClearPhase = { step: "offer", undone: true };
  assert.equal(shouldFocusClearTarget(null, offer), false, "not when the dialog opens: its own first-focus rule runs");
  assert.equal(shouldFocusClearTarget(offer, ask), true, "«Άδειασμα όλων» → the question's «Άκυρο»");
  assert.equal(shouldFocusClearTarget(ask, done), true, "«Άδειασμα» → the answer");
  assert.equal(shouldFocusClearTarget(ask, offer), true, "«Άκυρο» → «Άδειασμα όλων» again");
  assert.equal(shouldFocusClearTarget(done, back), true, "«Αναίρεση» → the answer that the items are back");
  assert.equal(shouldFocusClearTarget(offer, offer), false, "a re-read of the list moves nothing");
  assert.equal(shouldFocusClearTarget(done, { step: "done", cleared: 2 }), false);
  // The element each step focuses is in its markup, once: a button that stays, or a status box a script may focus.
  const render = (phase: ClearPhase) => renderToStaticMarkup(createElement(ClearOffer, { parts: PARTS, phase, onAsk: noop, onCancel: noop, onConfirm: noop, onUndo: noop }));
  const targets = (markup: string) => markup.match(/<[a-z]+[^>]*data-clear-focus[^>]*>[^<]*/g) ?? [];
  const firstTarget = (phase: ClearPhase) => targets(render(phase))[0] ?? "";
  assert.equal(targets(render(offer)).length, 1);
  assert.match(firstTarget(offer), /^<button[^>]*>Άδειασμα όλων/);
  assert.match(firstTarget(ask), /^<button[^>]*>Άκυρο/);
  assert.match(firstTarget(done), /^<div[^>]*tabindex="-1"/);
  assert.match(firstTarget(back), /^<p[^>]*tabindex="-1"[^>]*>Τα στοιχεία επανήλθαν\./);
  for (const phase of [offer, ask, done, back]) assert.equal(targets(render(phase)).length, 1, JSON.stringify(phase));
});

test("UXF-12 L11: after «Αναίρεση» the offer is back, with the status line that says the items came back", () => {
  const markup = renderToStaticMarkup(createElement(ClearOffer, { parts: PARTS, phase: { step: "offer", undone: true }, onAsk: noop, onCancel: noop, onConfirm: noop, onUndo: noop }));
  assert.match(markup, /role="status"[^>]*>Τα στοιχεία επανήλθαν\./);
  assert.match(markup, />Άδειασμα όλων</, "the Owner can empty again without closing the list");
});

test("UXF-12 M6/L10: the docked bar takes its layer from the shared list, above the bottom sheet and under the tray, and stands above the sheet on narrow widths; it can be hidden without leaving", () => {
  assert.ok(Z_LAYERS.missingDock > Z_LAYERS.inspectorSheet && Z_LAYERS.missingDock < Z_LAYERS.tray);
  assert.ok(DOCK_STYLES.includes(`z-index: ${Z_LAYERS.missingDock}`));
  assert.doesNotMatch(DOCK_STYLES, /z-index: 40\b/, "no hard-coded layer");
  const narrow = DOCK_STYLES.slice(DOCK_STYLES.indexOf(`@media ${NARROW_QUERY}`));
  assert.ok(narrow.startsWith("@media"), "a narrow-width rule exists");
  assert.ok(narrow.includes(`bottom: calc(${BOTTOM_SHEET_HEIGHT} + 8px)`), "above the sheet's top edge, not over its fields");
  assert.match(DOCK_STYLES, /\.cp-missing-dock\[hidden\] \{ display: none/, "display: flex must not beat the hidden attribute");
  const hidden = renderToStaticMarkup(createElement(MissingDock, { report: REPORT, currentKey: null, onGo: noop, onList: noop, onClose: noop, hidden: true }));
  assert.match(hidden, /<section[^>]* hidden=""/);
  const shown = renderToStaticMarkup(createElement(MissingDock, { report: REPORT, currentKey: null, onGo: noop, onList: noop, onClose: noop }));
  assert.doesNotMatch(shown, / hidden=/);
});

test("UXF-12 L10: «Κλείσιμο» of the docked bar puts the focus on the task bar's badge, which stays", () => {
  const asked: string[] = [];
  let focused = 0;
  const root = { querySelector: (selector: string) => (asked.push(selector), { focus: () => focused++ }) };
  assert.equal(focusMissingBadge(root), true);
  assert.deepEqual(asked, ["[data-missing-badge]"]);
  assert.equal(focused, 1);
  assert.equal(focusMissingBadge({ querySelector: () => null }), false, "no badge, no focus, no error");
});

test("UXF-12 L14: the «Γιατί σταματά;» summary is a 44 px target", () => {
  const rule = /\.cp-missing-why summary \{([^}]*)\}/.exec(MISSING_STYLES)?.[1] ?? "";
  assert.match(rule, /min-height: 44px/);
  assert.match(rule, /display: flex/);
  assert.match(rule, /align-items: center/);
});

test("AUD-01-j-002: the «Γιατί σταματά;» summary has the chevron of the other folds", () => {
  const rule = /\.cp-missing-why summary \{([^}]*)\}/.exec(MISSING_STYLES)?.[1] ?? "";
  assert.match(rule, /list-style: none/);
  assert.ok(MISSING_STYLES.includes(".cp-missing-why summary::before"));
  assert.ok(MISSING_STYLES.includes(".cp-missing-why[open] summary::before"));
  assert.match(MISSING_STYLES, /prefers-reduced-motion: reduce\) \{ \.cp-missing-why summary::before \{ transition: none/);
});

// UXF2-B12-I (B2-08, B1-13): every row says why it is listed.

test("UXF2-B12-I: a row carries why it is listed: example leftover, empty, or not valid", () => {
  const rows = missingRows([
    { id: "example_leftovers", message: "m", items: [], fields: [{ label: "Υπηρεσίες", path: ["practice", "services"] }] },
    { id: "home_empty", message: "m", items: [], fields: [{ label: "Αρχική", path: ["pages", 0, "sections"] }] },
    { id: "seo_title_long", message: "m", items: [], fields: [{ label: "Τίτλος", path: ["pages", 0, "seo", "title", "el"] }] },
    { id: "provisioning_placeholder", message: "m", items: [], fields: [{ label: "Ρύθμιση", path: ["integrations", "x"] }] },
    // The hero's background is still the example's stock photo (review F2).
    { id: "split_stock_background", message: "m", items: [], fields: [{ label: "Φόντο", path: ["pages", 1, "sections", 0, "props", "backgroundImage"] }] },
  ]);
  assert.deepEqual(rows.map((row) => row.state), ["example", "empty", "invalid", "example", "example"]);
});

test("UXF2-B12-I: a field named by two checks keeps the first check's reason", () => {
  const field = { label: "Κινητό", path: ["contact", "mobile"] };
  const rows = missingRows([
    { id: "example_details", message: "m", items: [], fields: [field] },
    { id: "placeholder_mobile", message: "m", items: [], fields: [field] },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.state, "example");
});

test("UXF2-B12-I: the dialog shows the reason after each row's label", () => {
  const markup = renderToStaticMarkup(createElement(MissingList, { slug: SLUG, report: REPORT }));
  assert.equal((markup.match(/<span class="cp-missing-state">από το παράδειγμα<\/span>/g) ?? []).length, 2, "the two example rows");
  assert.equal((markup.match(/<span class="cp-missing-state">κενό<\/span>/g) ?? []).length, 1, "the warning's SEO description is empty");
});

test("UXF2-B12-I: the rows of a page group follow the editor's order, not the order the checks found them", () => {
  const page = "Ο Ιατρός";
  const rows = groupMissingRows(
    missingRows([
      {
        id: "example_leftovers",
        message: "m",
        items: [],
        fields: [
          { label: "b", path: ["pages", 1, "sections", 2, "props", "x"], page },
          { label: "a", path: ["pages", 1, "sections", 0, "props", "x"], page },
        ],
      },
    ]),
  )[0]?.rows.map((row) => row.label);
  assert.deepEqual(rows, ["a", "b"]);
});

test("UXF2-B12-I review: a page setting found between two sections does not make the order depend on the sort", () => {
  const page = "Ο Ιατρός";
  const fields = [
    { label: "section 3", path: ["pages", 1, "sections", 2, "props", "x"], page },
    { label: "seo", path: ["pages", 1, "seo", "title", "el"], page },
    { label: "section 1", path: ["pages", 1, "sections", 0, "props", "y"], page },
  ];
  // Every order the checks could give: the sections by number, the page setting after them (it came after the first section).
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const given = order.map((index) => fields[index]!);
    const labels = groupMissingRows(missingRows([{ id: "example_leftovers", message: "m", items: [], fields: given }]))[0]?.rows.map((row) => row.label);
    const sectionsFirst = given[0]!.label !== "seo";
    assert.deepEqual(labels, sectionsFirst ? ["section 1", "section 3", "seo"] : ["seo", "section 1", "section 3"], `given ${given.map((field) => field.label).join(", ")}`);
  }
});

// ---------------------------------------------------------------------------------------------------------
// UXF2-B5-A: the list always offers the next step

const CLIENT_ROW = { id: "example_details" as const, message: "m", items: [], fields: [{ label: "Τηλέφωνο", path: ["contact", "phone"] }] };
const MEDIA_ROW = { id: "missing_media" as const, message: "m", items: ["a.jpg"], fields: [{ label: "Φωτογραφία", path: ["pages", 0, "sections", 0, "props", "image"] }] };
const INDEXABLE_ROW = { id: "test_indexable" as const, message: "m", items: [], fields: [{ label: "Εκτός μηχανών αναζήτησης", path: ["identity", "noindex"] }] };
const TEST_READY = { ready: true, blocking: [] };

test("UXF2-B5-A B5-01: missingNextStep gives none, settings, test or fixFirst", () => {
  const clientOnly: MissingReport = { blocking: [CLIENT_ROW], warnings: [], test: TEST_READY };
  assert.equal(missingNextStep(clientOnly, true), "test", "only client data is left: a test publish would pass");
  assert.equal(missingNextStep(clientOnly, false), "settings", "every publish needs the settings first");
  const integrity: MissingReport = { blocking: [CLIENT_ROW, MEDIA_ROW], warnings: [], test: { ready: false, blocking: [MEDIA_ROW] } };
  assert.equal(missingNextStep(integrity, true), "fixFirst", "a missing picture stops a test publish too");
  assert.equal(missingNextStep({ blocking: [], warnings: [], test: TEST_READY }, true), "none");
  assert.equal(missingNextStep({ blocking: [], warnings: [], test: TEST_READY }, false), "none", "nothing blocks: the plain «Δημοσίευση» is the next step");
  assert.equal(missingNextStep({ blocking: [CLIENT_ROW], warnings: [] }, true), "none", "a report without the test run offers nothing it cannot back");
  assert.deepEqual(testBlockingRows(integrity).map((row) => row.label), ["Φωτογραφία"]);
});

test("AUD-01-j-001: settingsStepFirst is true only with unsaved settings and a report that has rows", () => {
  const withRows: MissingReport = { blocking: [CLIENT_ROW], warnings: [], test: TEST_READY };
  assert.equal(settingsStepFirst(withRows, false), true);
  assert.equal(settingsStepFirst(withRows, true), false);
  assert.equal(settingsStepFirst(withRows, null), false, "the settings are not read yet");
  assert.equal(settingsStepFirst({ blocking: [], warnings: [], test: TEST_READY }, false), false, "nothing is missing");
});

test("UXF2-B5-A B5-01: the dialog's next step is «Δοκιμαστική δημοσίευση…», «Ρυθμίσεις δημοσίευσης…» or «Μετάβαση στο πρώτο»", () => {
  const draw = (report: MissingReport, settingsSaved: boolean, editor?: MissingEditor) =>
    text(renderToStaticMarkup(createElement(MissingNextStep, { slug: SLUG, report, settingsSaved, onTestPublish: noop, onSettings: noop, editor })));
  const clientOnly: MissingReport = { blocking: [CLIENT_ROW], warnings: [], test: TEST_READY };
  assert.match(draw(clientOnly, true), /Δοκιμαστική δημοσίευση…/);
  assert.match(draw(clientOnly, true), /ως προειδοποιήσεις/);
  assert.match(draw(clientOnly, false), /Ρυθμίσεις δημοσίευσης…/);
  assert.doesNotMatch(draw(clientOnly, false), /Δοκιμαστική δημοσίευση…/);
  const integrity: MissingReport = { blocking: [CLIENT_ROW, MEDIA_ROW], warnings: [], test: { ready: false, blocking: [MEDIA_ROW] } };
  const fixFirst = draw(integrity, true, editorOf());
  assert.match(fixFirst, /1 από αυτά σταματούν και τη δοκιμαστική δημοσίευση/);
  assert.match(fixFirst, /Μετάβαση στο πρώτο/);
  const indexable: MissingReport = { blocking: [CLIENT_ROW, INDEXABLE_ROW], warnings: [], test: { ready: false, blocking: [INDEXABLE_ROW] } };
  const open = draw(indexable, true, editorOf());
  assert.match(open, /ανοιχτός στο Google/);
  assert.doesNotMatch(open, /Μετάβαση στο πρώτο/);
  assert.equal(draw({ blocking: [], warnings: [], test: TEST_READY }, true), "", "nothing blocks: nothing to add");
});

test("UXF2-B5-A B5-13: on a phone the docked bar stands above a running tray", () => {
  // Review R6: the phone tray sits above the home bar (`env(safe-area-inset-bottom)`), so the bar adds it too.
  assert.match(DOCK_STYLES, /body:has\(\.kit-tray\) \.cp-missing-dock \{ bottom: calc\(var\(--kit-tray-h, 7rem\) \+ 16px \+ env\(safe-area-inset-bottom\)\)/);
});

test("UXF2-B5-A review: the next step never leaves the list without a way on", () => {
  const draw = (report: MissingReport, testHold: string | null) =>
    text(renderToStaticMarkup(createElement(MissingNextStep, { slug: SLUG, report, settingsSaved: true, testHold, onTestPublish: noop, onSettings: noop, editor: editorOf() })));
  const clientOnly: MissingReport = { blocking: [CLIENT_ROW], warnings: [], test: TEST_READY };
  // R1: a test that would pass but may not start now says why, without a button that would not run.
  const held = draw(clientOnly, "Ο ιστότοπος είναι κρυφός από το κοινό· πρώτα επανεμφανίστε τον");
  assert.match(held, /κρυφός από το κοινό/);
  assert.doesNotMatch(held, /Δοκιμαστική δημοσίευση…/);
  assert.match(draw(clientOnly, null), /Δοκιμαστική δημοσίευση…/);
  // R2: settings that could not be read count as saved, so a step is still drawn.
  assert.equal(settingsSavedFrom({ ok: false, message: "x", code: null } as Parameters<typeof settingsSavedFrom>[0]), true);
  assert.equal(settingsSavedFrom({ ok: true, value: { configured: false } } as Parameters<typeof settingsSavedFrom>[0]), false);
  // R7: the site being open to Google is no row of the list: it is not counted among «… από αυτά» and is no first row.
  const both: MissingReport = { blocking: [CLIENT_ROW, MEDIA_ROW, INDEXABLE_ROW], warnings: [], test: { ready: false, blocking: [INDEXABLE_ROW, MEDIA_ROW] } };
  assert.equal(testBlockingCount(both), 1);
  assert.deepEqual(testBlockingRows(both).map((row) => row.label), ["Φωτογραφία"]);
  assert.match(draw(both, null), /^1 από αυτά σταματούν/);
});

test("UXF2-B8-D B8-25: the editor's buttons that open the list carry its name `MISSING_LABEL`; the first-open line names it too", () => {
  // The editor (kept by a site repository) cannot import this constant, so its literals are pinned here.
  assert.ok(sourceText("src/app/admin/shell/editor-menus.ts").includes(`label: "${MISSING_LABEL}"`), "the guide's step button");
  assert.ok(sourceText("src/app/admin/shell/editor-notices.tsx").includes(`ui("${MISSING_LABEL}")`), "the first-open line's button");
  assert.ok(firstOpenLineWords().includes(`«${MISSING_LABEL.replace(/…$/, "")}»`), "the first-open line's sentence");
});
