import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { ContactInfoForm, RatingForm } from "@/app/admin/content-forms";
import {
  dataBody,
  DataSourceForm,
  dataSlice,
  dataSourceHandlers,
  openServiceInSettings,
  serviceNameFieldPath,
  ServicesSummary,
  shownServices,
  SiteSpecFields,
} from "@/app/admin/data-source-form";
import { SITE_GROUP_LABELS, SITE_GROUP_OF_SOURCE } from "@/app/admin/editor-context";
import { LocalizedListField } from "@/app/admin/field-kit";
import { CredentialsList, CvForm, PracticeForm, ServicesList } from "@/app/admin/practice-forms";
import TabBlocks from "@/app/admin/tab-blocks";
import { CV_GROUPS } from "@/lib/cv-groups";
import {
  DATA_HEADING_ATTRIBUTE,
  DATA_SOURCE_FIELD,
  dataItemTarget,
  dataRowTarget,
  OWN_SETTINGS_ATTRIBUTE,
  sectionFocusTarget,
  type ItemScope,
} from "@/lib/data-source";
import type { DataSource, SectionSpec } from "@/lib/field-spec";
import { FIELD_SPECS } from "@/lib/field-specs";
import { SITE_FIELD_SPECS } from "@/lib/field-specs/site";
import type { Content, DoctorContent } from "@/lib/schema";
import { FIELD_CONTROL, fieldAreaSelector, FOCUSABLE, settingsFocusTarget, siteFieldTarget } from "@/lib/settings-focus";
import {
  DOCTOR_EXAMPLE,
  editorHtml as render,
  elementsOf as elements,
  loadContent,
  parseMarkup,
  sourceText,
  type Element,
} from "@/lib/test-fixtures/spec-harness";
import { siteSheetHtml } from "@/lib/test-fixtures/site-sheet";
import { editorShellSource } from "./test-fixtures/editor-shell-source";

/**
 * `DataSourceForm` (plan 34, DESIGN §3.4, package C2): for a section whose data the site owns, the section's
 * settings draw the very sub-form the Ιστότοπος tab shows, bound to the same document, and a canvas pick on
 * the n-th card brings the keyboard to that row. `dataBody` — what the form draws — calls no hook, so the
 * element it returns is read directly; what the whole form draws is read from server-rendered markup; the row a pick lands on is
 * resolved by a DOM-free function driven with stand-ins.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE) as DoctorContent;
/** Only the doctor vertical exists today: a stand-in for a document of another vertical, which has no practice. */
const OTHER_VERTICAL = { ...DOCTOR, vertical: "dentist" } as unknown as Content;
assert.equal(DOCTOR.vertical, "doctor");

const SOURCES: DataSource[] = ["services", "cv", "credentials", "insurance", "expertise", "rating", "presence", "contact"];

/**
 * The sub-form of `source` on `content` as `DataSourceForm` draws it — the editor's own `dataBody`, on the slice
 * `dataSlice` gives and with the handlers `dataSourceHandlers` makes — with every document it writes collected;
 * `null` where the document has no such data (the form then shows its note instead).
 */
function body(source: DataSource, content: Content = DOCTOR) {
  const written: Content[] = [];
  const slice = dataSlice(content, source);
  const handlers = dataSourceHandlers((write) => written.push(write(content)));
  const element = slice === undefined ? null : dataBody({ source, slice, vertical: content.vertical, handlers });
  return { element: element as Element | null, written };
}

test("the tests read the very function the editor's form draws with", () => {
  // Review round 3 of wave C: they read `dataSourceBody`, a second composition of the same parts that no part of
  // the editor called (nor the module's default export). Both are gone; `body` above composes what the form does.
  const source = sourceText("src/app/admin/data-source-form.tsx");
  for (const line of [
    "const DataBody = memo(function DataBody(props: DataBodyProps) {",
    "  return dataBody(props);",
    "  const handlers = useMemo(() => dataSourceHandlers(onContentChange), [onContentChange]);",
    "  const slice = dataSlice(content, source);",
    "<DataBody source={source} slice={slice} vertical={content.vertical} handlers={handlers} confirmRatingRemoval={confirmRatingRemoval} />",
  ]) {
    assert.ok(source.includes(line), line);
  }
  assert.doesNotMatch(source, /dataSourceBody|export default/);
});

test("each source draws the form that owns its data", () => {
  const expected: Record<DataSource, unknown> = {
    services: ServicesList,
    cv: CvForm,
    credentials: CredentialsList,
    insurance: LocalizedListField,
    expertise: LocalizedListField,
    rating: RatingForm,
    presence: SiteSpecFields,
    contact: ContactInfoForm,
  };
  assert.deepEqual(Object.keys(expected).sort(), [...SOURCES].sort(), "every DataSource is covered");
  for (const source of SOURCES) {
    const { element } = body(source);
    assert.ok(element, source);
    assert.equal(element.type, expected[source], source);
  }
  assert.equal(body("insurance").element?.props.path, "practice.insurance.el");
  assert.equal(body("expertise").element?.props.path, "practice.expertise.el");
  assert.equal(body("presence").element?.props.spec, SITE_FIELD_SPECS.presence);
});

test("they are the sub-forms the Ιστότοπος tab's «Ιατρείο» form is made of, on the same values", () => {
  const practice = elements(PracticeForm.type({ value: DOCTOR.practice, onChange: () => undefined }));
  const inPractice = (type: unknown, path?: string) => practice.find((element) => element.type === type && (path === undefined || element.props.path === path));
  assert.equal(inPractice(ServicesList)?.props.value, body("services").element?.props.value);
  assert.equal(inPractice(CredentialsList)?.props.value, body("credentials").element?.props.value);
  assert.equal(inPractice(CvForm)?.props.value, body("cv").element?.props.value);
  assert.equal(inPractice(LocalizedListField, "practice.insurance.el")?.props.value, body("insurance").element?.props.value);
  assert.equal(inPractice(LocalizedListField, "practice.expertise.el")?.props.value, body("expertise").element?.props.value);
});

test("an edit writes its own part of the document and leaves the rest the same objects", () => {
  const write = (source: DataSource, next: unknown) => {
    const { element, written } = body(source);
    (element?.props.onChange as (value: unknown) => void)(next);
    assert.equal(written.length, 1, source);
    return written[0] as DoctorContent;
  };
  const services = DOCTOR.practice.services.slice(1);
  const afterServices = write("services", services);
  assert.equal(afterServices.practice.services, services);
  assert.equal(afterServices.practice.cv, DOCTOR.practice.cv);
  assert.equal(afterServices.contact, DOCTOR.contact);
  assert.equal(afterServices.pages, DOCTOR.pages);

  const cv = { ...DOCTOR.practice.cv, education: [] };
  assert.equal(write("cv", cv).practice.cv, cv);
  assert.deepEqual(write("credentials", []).practice.credentials, []);
  assert.deepEqual(write("insurance", [{ el: "ΕΟΠΥΥ", en: "" }]).practice.insurance, [{ el: "ΕΟΠΥΥ", en: "" }]);
  assert.deepEqual(write("expertise", [{ el: "Λιθίαση", en: "" }]).practice.expertise, [{ el: "Λιθίαση", en: "" }]);
  assert.equal(write("rating", null).rating, null);
  const contact = { ...DOCTOR.contact, phone: "210 0000000" };
  const afterContact = write("contact", contact);
  assert.equal(afterContact.contact, contact);
  assert.equal(afterContact.practice, DOCTOR.practice);

  // The presence links go through their spec: a function of the document, applied to the one this form shows.
  const presence = body("presence");
  (presence.element?.props.onWrite as (update: (content: Content) => Content) => void)((content) => ({ ...content, presence: { ...content.presence, vrisko: "https://www.vrisko.gr/x" } }));
  assert.equal(presence.written[0].presence.vrisko, "https://www.vrisko.gr/x");
  assert.equal(presence.written[0].presence.google, DOCTOR.presence.google);
});

test("a form is memo'd on its slice of the document: an edit elsewhere leaves that slice the very same object", () => {
  // Review round 1 of wave C: the forms were memo components fed a new closure on every render, so each
  // keystroke in the section's own fields redrew the whole data form below them.
  const elsewhere: Content = {
    ...DOCTOR,
    identity: { ...DOCTOR.identity },
    pages: DOCTOR.pages.map((page) => ({ ...page, sections: page.sections.map((section) => ({ ...section })) })),
  };
  for (const source of SOURCES) assert.equal(dataSlice(elsewhere, source), dataSlice(DOCTOR, source), source);
  assert.equal(dataSlice(DOCTOR, "services"), DOCTOR.practice.services);
  assert.equal(dataSlice(DOCTOR, "contact"), DOCTOR.contact);
  assert.equal(dataSlice({ ...DOCTOR, rating: null }, "rating"), null, "no rating is a value (the form with its switch off), not a missing form");
  assert.equal(dataSlice(OTHER_VERTICAL, "services"), undefined);
  // What the form draws is drawn from the slice alone.
  for (const source of SOURCES) {
    const props = body(source).element?.props ?? {};
    assert.equal(props.value ?? props.slice, dataSlice(DOCTOR, source), source);
  }
});

test("the handlers are made once and each edit is a function of the document as it is when it lands", () => {
  const writes: ((content: Content) => Content)[] = [];
  const handlers = dataSourceHandlers((write) => writes.push(write));
  const phone = { ...DOCTOR.contact, phone: "210 0000000" };
  handlers.contact(phone);
  // Another edit landed first (an inline edit on the canvas, a second field): the write keeps it.
  const later: Content = { ...DOCTOR, identity: { ...DOCTOR.identity, name: { el: "Άλλο όνομα", en: "" } } };
  const written = writes[0](later);
  assert.equal(written.contact, phone);
  assert.equal(written.identity, later.identity, "no render-time snapshot is written over the later document");

  handlers.services([]);
  const afterServices = writes[1](later) as DoctorContent;
  assert.deepEqual(afterServices.practice.services, []);
  assert.equal(afterServices.practice.cv, DOCTOR.practice.cv);
  assert.equal(afterServices.identity, later.identity);
  assert.equal(writes[1](OTHER_VERTICAL), OTHER_VERTICAL, "a practice edit never touches a document without a practice");

  // The element a form gets is the handler itself — the same function on every render of the same form.
  const again = dataSourceHandlers(() => undefined);
  assert.deepEqual(Object.keys(again).sort(), ["contact", "credentials", "cv", "expertise", "insurance", "rating", "services", "write"]);
  const source = sourceText("src/app/admin/data-source-form.tsx");
  assert.match(source, /const handlers = useMemo\(\(\) => dataSourceHandlers\(onContentChange\), \[onContentChange\]\);/);
  assert.doesNotMatch(source, /onContentChange\(\{/, "no handler spreads the document a render saw");
  assert.match(source, /onContentChange=\{setContent\}/, "a section's data form is handed the editor's stable updater");
  // The Ιστότοπος tab binds the two forms it shares with the sections by these handlers, not by copies of them.
  const site = sourceText("src/app/admin/tab-site.tsx");
  assert.match(site, /const \{ contact: onContact, rating: onRating \} = useMemo\(\(\) => dataSourceHandlers\(setContent\), \[setContent\]\);/);
  assert.doesNotMatch(site, /\(\{ \.\.\.c, (contact|rating) \}\)/);
});

test("the practice's lists exist on a doctor's site only; the rating, the presence links and the contact details on every site", () => {
  for (const source of ["services", "cv", "credentials", "insurance", "expertise"] as const) {
    assert.equal(body(source, OTHER_VERTICAL).element, null, source);
  }
  for (const source of ["rating", "presence", "contact"] as const) assert.ok(body(source, OTHER_VERTICAL).element, source);

  const html = render(createElement(DataSourceForm, { source: "services", content: OTHER_VERTICAL, onContentChange: () => undefined }), { openSiteGroup: () => undefined });
  assert.ok(html.includes("Αυτά τα στοιχεία υπάρχουν μόνο σε ιστότοπο ιατρείου."));
  assert.ok(!html.includes("Άνοιγμα ρυθμίσεων"), "no way to a group that has nothing to show");
});

test("the form is a focus target of the section's settings, names its source, and leads to its group of the Ιστότοπος tab", () => {
  const html = render(createElement(DataSourceForm, { source: "services", content: DOCTOR, onContentChange: () => undefined }), { openSiteGroup: () => undefined });
  assert.ok(
    html.includes(
      `<div class="field-group" data-field-path="${DATA_SOURCE_FIELD}" data-source="services"><h3 class="field-subgroup-title" tabindex="-1" ${DATA_HEADING_ATTRIBUTE}="">Κοινά δεδομένα ιστότοπου</h3>`,
    ),
    "a heading sets the shared data apart from the section's own fields, above the sub-form's h4s; it can take the focus",
  );
  assert.ok(html.includes(`[data-source] > [${DATA_HEADING_ATTRIBUTE}]:focus { outline: 3px solid `), "and shows it, as a row does");
  assert.match(html, /\[data-source\] \[data-item-index\]:focus \{ outline: 3px solid /, "the row a pick lands on shows it");
  // UXF-32: a services section names its group's list instead of drawing it, so the way there is «Επεξεργασία υπηρεσιών…».
  assert.match(html, /<button type="button" class="button-ghost" title="Άνοιγμα στις Ρυθμίσεις ιστότοπου">Επεξεργασία υπηρεσιών…<\/button><\/div><\/div>$/);
  assert.equal(fieldAreaSelector(DATA_SOURCE_FIELD), '[data-field-path="$data"]');
  const credentials = render(createElement(DataSourceForm, { source: "credentials", content: DOCTOR, onContentChange: () => undefined }), { openSiteGroup: () => undefined });
  assert.match(credentials, /title="Άνοιγμα στις Ρυθμίσεις ιστότοπου">Άνοιγμα ρυθμίσεων<\/button><\/div><\/div>$/, "the other lists keep their form and «Άνοιγμα ρυθμίσεων»");

  // Outside the editor frame (a test, another host) there is no tab to open: the form alone.
  const alone = render(createElement(DataSourceForm, { source: "credentials", content: DOCTOR, onContentChange: () => undefined }));
  assert.ok(!alone.includes("Άνοιγμα ρυθμίσεων"));
  assert.ok(alone.includes("+ Προσθήκη τίτλου"));

  // Every source's group is one the tab has (the jump announces it by this name).
  for (const source of SOURCES) assert.ok(SITE_GROUP_LABELS[SITE_GROUP_OF_SOURCE[source]], source);
});

test("the data form's heading parents every heading inside it, in both tabs that draw it", () => {
  // Review round 4 of wave C: the contact form brought its own h3 («Ωράριο λειτουργίας») under the data form's
  // h3, a sibling where a child was meant. In a data form it is an h4; in the Ιστότοπος tab it stays an h3.
  const levels = (html: string) => [...html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, "").matchAll(/<h([1-6])\b[^>]*>([^<]*)</g)].map((m) => [Number(m[1]), m[2]] as const);
  for (const source of SOURCES) {
    const headings = levels(render(createElement(DataSourceForm, { source, content: DOCTOR, onContentChange: () => undefined })));
    assert.deepEqual(headings[0], [3, "Κοινά δεδομένα ιστότοπου"], source);
    for (const [level, text] of headings.slice(1)) assert.ok(level >= 4, `${source}: «${text}» is below the form's heading`);
    // No level is skipped on the way down.
    headings.forEach(([level], index) => assert.ok(index === 0 || level <= headings[index - 1][0] + 1, `${source}: heading ${index + 1}`));
  }
  assert.ok(levels(render(createElement(DataSourceForm, { source: "contact", content: DOCTOR, onContentChange: () => undefined }))).some(([level, text]) => level === 4 && text === "Ωράριο λειτουργίας"));
  // In the Ιστότοπος tab the same form sits under the tab's h2: its heading is an h3 there.
  assert.ok(levels(render(createElement(ContactInfoForm, { value: DOCTOR.contact, onChange: () => undefined }))).some(([level, text]) => level === 3 && text === "Ωράριο λειτουργίας"));
  // The «Κοινές ενότητες» card draws no heading itself: «Ρυθμίσεις ιστότοπου» gives every card its heading (plan 62 Phase 5),
  // and the frame mounts that sheet whenever a settings tab is chosen.
  assert.match(editorShellSource(), /const sheetOpen = panes\.tab !== "pages";/);
  assert.match(editorShellSource(), /\{sheetOpen \? <SiteSettingsSheet \{\.\.\.panelProps\} onClose=\{navigation\.closeSettings\} notice=\{shownNotice\} noticeActionRef=\{noticeActionRef\}[^>]*\/> : null\}/);
});

test("the «Κοινές ενότητες» tab draws a shared block's data form too: a note that sends to «τη φόρμα πιο κάτω» always has that form below it", () => {
  // Review round 2 of wave C: the notes of cv, credentials, expertise and insurance send the owner to the
  // «Ρυθμίσεις ιστότοπου» of the section, and the «Κοινές ενότητες» tab drew the note without the form.
  const withData = Object.values(FIELD_SPECS).filter((spec): spec is SectionSpec & { data: NonNullable<SectionSpec["data"]> } => spec.data !== undefined);
  assert.ok(withData.filter((spec) => spec.data.note.includes("στη φόρμα πιο κάτω")).length >= 4);
  const heading = `<h3 class="field-subgroup-title" tabindex="-1" ${DATA_HEADING_ATTRIBUTE}="">Κοινά δεδομένα ιστότοπου</h3>`;
  const blocksTab = (type: string, readOnly = false) =>
    render(
      createElement(TabBlocks, { content: { ...DOCTOR, blocks: { koino: { type, props: {}, hidden: false } } }, activeBlockId: "koino", onSelect: () => undefined, formIds: [] }),
      { readOnly, setContent: () => undefined, openSiteGroup: () => undefined, host: { mode: "local", base: "", readOnly, siteName: null } },
    );
  for (const spec of withData) {
    const html = blocksTab(spec.type);
    assert.equal(html.split(heading).length - 1, 1, `${spec.type}: the form, once`);
    assert.ok(html.includes(`data-field-path="${DATA_SOURCE_FIELD}" data-source="${spec.data.source}"`), `${spec.type}: the form of «${spec.data.source}»`);
    const note = html.indexOf(spec.data.note.replace(/&/g, "&amp;"));
    assert.ok(note > 0 && note < html.indexOf(heading), `${spec.type}: under the block's note and fields`);
  }
  // A block that keeps its content in its own props has no data form; neither has a tab with no block chosen.
  assert.ok(!blocksTab("prose").includes(heading));
  assert.ok(!render(createElement(TabBlocks, { content: DOCTOR, activeBlockId: null, onSelect: () => undefined, formIds: [] }), { readOnly: false, setContent: () => undefined, host: { mode: "local", base: "", readOnly: false, siteName: null } }).includes(heading));
  // Read-only: the library and the form are locked, the way to the Ιστότοπος tab is not.
  const locked = blocksTab("credentials", true);
  assert.equal(locked.split('<fieldset class="editor-lock" disabled="">').length - 1, 2);
  assert.match(locked, /<\/fieldset><div class="section-add"><button type="button" class="button-ghost" title="Άνοιγμα στις Ρυθμίσεις ιστότοπου">Άνοιγμα ρυθμίσεων<\/button>/);
  // Review round 3 of wave C: the whole library sat in the disabled fieldset, block buttons included — so the
  // focus «Άνοιγμα κοινής ενότητας» sends to the chosen block's button had nowhere to land, and no other block
  // could be looked at. The buttons come before the first lock; the block's own fields after it.
  const firstLock = locked.indexOf('<fieldset class="editor-lock" disabled="">');
  const chosen = locked.indexOf('<button type="button" aria-pressed="true"');
  assert.ok(chosen > 0 && chosen < firstLock, "the chosen block's button is outside every lock");
  assert.ok(locked.indexOf("Τύπος: ") > firstLock, "the block's fields are inside one");
  assert.match(sourceText("src/app/admin/tab-blocks.tsx"), /querySelector<HTMLElement>\('\[aria-pressed="true"\]'\)/, "the button the focus request looks for");
  assert.doesNotMatch(blocksTab("services"), /<fieldset class="editor-lock" disabled="">/, "nothing is locked on a site that can be edited");
});

test("list rows carry their item index: services and titles by position, CV entries counted through the five groups", () => {
  const indexes = (source: DataSource) =>
    [...render(createElement(DataSourceForm, { source, content: DOCTOR, onContentChange: () => undefined })).matchAll(/class="element-row" data-item-index="(\d+)" role="group" aria-label="([^"]+)" tabindex="-1"/g)].map((m) => [Number(m[1]), m[2]] as const);

  // UXF-32: a services section lists its services' names, each carrying its item index (a pick lands on it).
  const serviceHtml = render(createElement(DataSourceForm, { source: "services", content: DOCTOR, onContentChange: () => undefined }));
  const serviceItems = [...serviceHtml.matchAll(/<li tabindex="-1" data-item-index="(\d+)">([^<]*)<\/li>/g)].map((m) => [Number(m[1]), m[2]] as const);
  assert.deepEqual(serviceItems.map(([index]) => index), DOCTOR.practice.services.map((_, index) => index));
  assert.deepEqual(serviceItems.map(([, name]) => name), DOCTOR.practice.services.map((service) => service.name.el));
  assert.deepEqual(indexes("credentials").map(([index]) => index), DOCTOR.practice.credentials.map((_, index) => index));

  const entries = CV_GROUPS.flatMap((group) => DOCTOR.practice.cv[group]);
  assert.ok(CV_GROUPS.filter((group) => DOCTOR.practice.cv[group].length > 0).length >= 2, "the example fills more than one CV group");
  assert.deepEqual(indexes("cv").map(([index]) => index), entries.map((_, index) => index), "the order the cv section lists them in");
});

/** A stand-in element: answers the selectors it is given, in order. */
function standIn(name: string, answers: Record<string, ItemScope | ItemScope[]> = {}): ItemScope & { name: string } {
  return {
    name,
    querySelector: (selector) => {
      const answer = answers[selector];
      return (Array.isArray(answer) ? answer[0] : answer) ?? null;
    },
    querySelectorAll: (selector) => {
      const answer = answers[selector];
      return answer === undefined ? [] : Array.isArray(answer) ? answer : [answer];
    },
  };
}

test("a pick's item lands on the row that carries that index, else on the input of that plain list row, else nowhere", () => {
  const row = standIn("service row 2");
  assert.equal(dataItemTarget(standIn("form", { '[data-item-index="1"]': row }), 1), row);

  const input = standIn("second chip's input");
  const chips = [standIn("chip 1"), standIn("chip 2", { [FIELD_CONTROL]: input })];
  assert.equal(dataItemTarget(standIn("form", { ".list-row": chips }), 1), input, "the field kit's plain lists number nothing");

  assert.equal(dataItemTarget(standIn("form", { ".list-row": chips }), 5), null, "a row that is not there");
  assert.equal(dataItemTarget(standIn("rating form"), 0), null, "data that is no list");
  assert.equal(dataItemTarget(standIn("form", { '[data-item-index="-1"]': row }), -1), null);
  assert.equal(dataItemTarget(standIn("form", { '[data-item-index="1.5"]': row }), 1.5), null);
});

test("a pick on a data row is resolved once, by the settings panel: that row of the data form, else the form's heading", () => {
  // Review round 2 of wave C: the panel focused the row's first control through `settingsFocusTarget`, and the form
  // then focused the row itself from a microtask — two resolvers, two focus moves for one pick. `dataRowTarget` is the one.
  const form = (answers: Record<string, ItemScope | ItemScope[]>) => standIn("data form", answers);
  const settings = (dataForm: ItemScope | null) => standIn("settings", dataForm ? { [fieldAreaSelector(DATA_SOURCE_FIELD)]: dataForm } : {});
  const HEADING = `[${DATA_HEADING_ATTRIBUTE}]`;

  const row = standIn("service row 3");
  assert.equal(dataRowTarget(settings(form({ '[data-item-index="2"]': row })), 2), row, "the row itself takes the keyboard (it shows its focus ring)");
  const input = standIn("second chip's input");
  assert.equal(dataRowTarget(settings(form({ ".list-row": [standIn("chip 1"), standIn("chip 2", { [FIELD_CONTROL]: input })] })), 1), input);
  // A row that is not there, or data that is no list (the rating): the form's heading — never its first control.
  // (Review round 4 of wave C: this asserted the first control, «never nothing». That control is a field of the
  // site's shared data the pick did not name — for a review card, the switch that withdraws the rating.)
  const first = standIn("first control");
  const heading = standIn("Κοινά δεδομένα ιστότοπου");
  assert.equal(dataRowTarget(settings(form({ [FIELD_CONTROL]: first, [HEADING]: heading })), 7), heading);
  assert.equal(dataRowTarget(settings(form({ [FIELD_CONTROL]: first })), 7), null, "and never a control instead of it");
  assert.equal(dataRowTarget(settings(null), 0), null, "settings without a data form");

  // The panel's one resolver, `sectionFocusTarget`. «Επεξεργασία στοιχείων» names the form, not a row: the one
  // request that lands on the form's first control.
  const dataForm = form({ [FIELD_CONTROL]: first, [HEADING]: heading, '[data-item-index="2"]': row });
  const ownInput = standIn("the section's own title");
  const ownPart = standIn("own part", { [FIELD_CONTROL]: ownInput, [FOCUSABLE]: ownInput });
  const panel = (own: ItemScope | null) =>
    standIn("settings", {
      [fieldAreaSelector(DATA_SOURCE_FIELD)]: dataForm,
      ...(own ? { [`[${OWN_SETTINGS_ATTRIBUTE}]`]: own } : {}),
      // The whole area's first control: the own part's when it has one, else the data form's.
      [FIELD_CONTROL]: own?.querySelector(FIELD_CONTROL) ?? first,
    });
  assert.equal(sectionFocusTarget(panel(ownPart), { field: DATA_SOURCE_FIELD }), first);
  assert.equal(sectionFocusTarget(panel(ownPart), { item: 2 }, 2), row, "a pick on a data row");
  assert.equal(sectionFocusTarget(panel(ownPart), { item: 9 }, 9), heading, "on a row that is not there");
  // Any other request stays in the section's own part: its first field, its only button, or nothing.
  assert.equal(sectionFocusTarget(panel(ownPart), {}), ownInput);
  const button = standIn("Άνοιγμα κοινής ενότητας");
  assert.equal(sectionFocusTarget(panel(standIn("synced placement", { [FOCUSABLE]: button })), {}), button);
  assert.equal(sectionFocusTarget(panel(standIn("synced placement", { [FOCUSABLE]: button })), { field: "heading" }), button);
  assert.equal(sectionFocusTarget(panel(standIn("a note alone")), {}), null, "the caller focuses the panel's heading");
  assert.equal(sectionFocusTarget(panel(null), {}), null, "no own part drawn (a block that is gone): never the data form by default");
  assert.equal(settingsFocusTarget(panel(standIn("a note alone")), {}), first, "what the panel used to ask: the whole area's first control");
  assert.equal(sectionFocusTarget(standIn("settings"), { field: DATA_SOURCE_FIELD }), null, "settings without a data form");

  // The wiring: the panel asks the one resolver; the form takes no `item` and moves no focus itself.
  assert.match(sourceText("src/app/admin/tab-pages.tsx"), /const wanted = sectionFocusTarget\(fields, focusRequest, dataItem\);/);
  const formSource = sourceText("src/app/admin/data-source-form.tsx");
  assert.doesNotMatch(formSource, /\.focus\(\)|queueMicrotask|useEffect/);
});

test("a services section shows its own selection and how many, not the whole shared list (UXF-32, R-056)", () => {
  const first = DOCTOR.practice.services[0];
  const services = ["Αλφα", "Βητα", "Γαμμα", "Δελτα"].map((name, index) => ({ ...first, slug: `service-${index}`, name: { el: name, en: name } }));
  const content: DoctorContent = { ...DOCTOR, practice: { ...DOCTOR.practice, services } };
  const total = services.length;
  assert.deepEqual(shownServices(services, { limit: 2 }), services.slice(0, 2));
  assert.deepEqual(shownServices(services, {}), services, "no limit: all of them");
  assert.deepEqual(shownServices(services, { limit: null }), services);
  assert.deepEqual(shownServices(services, { limit: 0 }), services, "a limit that is not a count shows all");
  assert.deepEqual(shownServices(services, { limit: total + 5 }), services);

  const names = services.map((service) => service.name.el);
  const html = render(createElement(DataSourceForm, { source: "services", content, sectionProps: { limit: 2 }, onContentChange: () => undefined }), {
    openSiteGroup: () => undefined,
  });
  assert.ok(html.includes(names[0]) && html.includes(names[1]), "the section's own services are named");
  assert.ok(!html.includes(names[2]), "the others are not listed");
  assert.ok(html.includes(`Εμφανίζονται οι πρώτες 2 από τις ${total} υπηρεσίες.`), "how many");
  assert.ok(html.includes("Επεξεργασία υπηρεσιών…"), "the way to the shared list");
  assert.ok(!html.includes("Διεύθυνση σελίδας") && !html.includes("+ Προσθήκη υπηρεσίας"), "no slug field, no add button: the list is edited in the settings");
  const all = render(createElement(DataSourceForm, { source: "services", content, onContentChange: () => undefined }), { openSiteGroup: () => undefined });
  assert.ok(all.includes(`Εμφανίζονται όλες οι ${total} υπηρεσίες.`));
  // A pick on the n-th card of the preview lands on the n-th name, which carries the item index like a row does.
  assert.ok(all.includes('data-item-index="0"') && all.includes(`data-item-index="${total - 1}"`));
});

test("each service name of a services section is a button into that service's row of the site settings (UXF-32 review, Major 2)", () => {
  const first = DOCTOR.practice.services[0];
  const services = ["Αλφα", "Βητα", "Γαμμα"].map((name, index) => ({ ...first, slug: `service-${index}`, name: { el: name, en: name } }));
  const content: DoctorContent = { ...DOCTOR, practice: { ...DOCTOR.practice, services } };
  // In the editor: a button per name, carrying the item index a preview pick looks for, titled with where it leads.
  const html = render(createElement(DataSourceForm, { source: "services", content, onContentChange: () => undefined }), { openSiteGroup: () => undefined });
  for (const [index, name] of services.map((service) => service.name.el).entries()) {
    assert.match(html, new RegExp(`<button [^>]*data-item-index="${index}"[^>]*>${name}</button>`), `the name «${name}» is a button`);
  }
  assert.match(html, /title="Επεξεργασία στις Ρυθμίσεις ιστότοπου"/);

  // A press asks for the practice group at that service's name, through the editor's one interface.
  const opened: [string, string | undefined][] = [];
  const openSiteGroup = (group: string, field?: string) => opened.push([group, field]);
  const tree = ServicesSummary({ services, sectionProps: { limit: 2 }, onOpenService: (index) => openServiceInSettings(openSiteGroup, index) });
  const buttons = elements(tree).filter((element) => element.type === "button");
  assert.equal(buttons.length, 2, "the section's own services only");
  assert.equal(buttons[1].props["data-item-index"], 1);
  (buttons[1].props.onClick as () => void)();
  assert.deepEqual(opened, [["practice", "practice.services.1.name.el"]]);

  // The path names a field the sheet really has: the second service's name input, not the first one's.
  const target = siteFieldTarget(parseMarkup(siteSheetHtml(content)), serviceNameFieldPath(1));
  assert.equal(target?.tag, "input");
  assert.equal(target?.attrs.value, "Βητα");

  // No editor around it: the names stay plain, focusable rows (nothing to open).
  const plain = elements(ServicesSummary({ services, sectionProps: {} }));
  assert.equal(plain.filter((element) => element.type === "button").length, 0);
  assert.deepEqual(plain.filter((element) => element.type === "li").map((element) => element.props["data-item-index"]), [0, 1, 2]);
});

test("a services section's count follows the renderer's cut (UXF-32 review, Low 1)", () => {
  const first = DOCTOR.practice.services[0];
  const services = ["Αλφα", "Βητα", "Γαμμα"].map((name, index) => ({ ...first, slug: `service-${index}`, name: { el: name, en: name } }));
  assert.deepEqual(shownServices(services, { limit: 2.5 }), services.slice(0, 2), "a fractional limit is cut down, as the page does");
  assert.deepEqual(shownServices(services, { limit: 0.5 }), services, "below one shows all, as the page does");
  assert.deepEqual(shownServices(services, { limit: -1 }), services);
  assert.deepEqual(shownServices(services, { limit: Number.NaN }), services);
  assert.deepEqual(shownServices(services, { limit: Number.POSITIVE_INFINITY }), services);
});
