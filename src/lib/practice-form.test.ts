import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MediaPathField, type ObjectListView } from "@/app/admin/field-kit";
import { LocaleProvider } from "@/app/admin/locale-context";
import { EditorContext, type EditorContextValue } from "@/app/admin/editor-context";
import { CvForm, CvGroupListBody, openAfterValidityChange, PracticeForm, RegistryNumberInput, registryKeepsTabs, serviceRemovalMessage, ServiceExtras, ServiceRow, ServicesList, ServicesListBody } from "@/app/admin/practice-forms";
import { listRowKeys } from "@/lib/field-spec-helpers";
import { listRowCommands } from "@/lib/list-rows";
import { parseContent, type Content, type DoctorContent } from "@/lib/schema";
import { servicePath } from "@/lib/service-pages";
import { ENGLISH } from "@/lib/ui-text/english";
import { addLoadedServiceSlugs, createServiceSlugSets, followedServiceSlug, loadedServiceSlugs, savedServiceSlugs, serviceWarnings, withFollowedSlugs } from "@/lib/service-form";

/**
 * The services list of the «Ιατρείο» form. The list's body (`ServicesListBody`, its hooks' results given by
 * `plainListView`), its memo'd rows and `ServiceExtras` call no hook (the saved-address state lives in the warnings
 * component under them), so — like the identity form and the section editors — their element trees can be read by
 * calling them as plain functions, and the `onChange` of a widget in them called as the widget would call it. What
 * the whole form draws is read from server-rendered markup.
 */
type Practice = DoctorContent["practice"];
type Service = Practice["services"][number];

// The fictional doctor example (a fixed file, so this holds on either vertical's run): two services, the
// cystoscopy one carrying a photo, its description and a text, the consultation one none of them. The example
// now gives BOTH service pages their own seo (title and description), so the plain one is cleared of it here:
// what this suite types into is a service with none of the optional fields.
const EXAMPLE = parseContent(
  JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")),
);
assert.equal(EXAMPLE.vertical, "doctor");
const EXAMPLE_PRACTICE: Practice = (EXAMPLE as DoctorContent).practice;
const PRACTICE: Practice = {
  ...EXAMPLE_PRACTICE,
  services: EXAMPLE_PRACTICE.services.map((s) => (s.image === null && s.imageAlt === null && s.body === null ? { ...s, seo: null } : s)),
};
const PLAIN = PRACTICE.services.findIndex((s) => s.image === null && s.imageAlt === null && s.body === null && s.seo === null);
assert.ok(PLAIN >= 0 && PRACTICE.services.length >= 2, "the example has a plain service to type into");

interface Found {
  path: string;
  type: unknown;
  props: Record<string, unknown>;
}

/** A memo'd row's own function (`memo(...)` keeps it as `type`), or `undefined` for any other element type. */
function memoInner(type: unknown): ((props: Record<string, unknown>) => ReactNode) | undefined {
  const inner = (type as { $$typeof?: symbol; type?: unknown } | null)?.type;
  return (type as { $$typeof?: symbol })?.$$typeof === Symbol.for("react.memo") && typeof inner === "function"
    ? (inner as (props: Record<string, unknown>) => ReactNode)
    : undefined;
}

/** Every widget with a `path` in tree order; a `ServiceExtras` element and a memo'd row are expanded (they are hook-free). */
function widgets(node: ReactNode, found: Found[] = []): Found[] {
  if (Array.isArray(node)) {
    node.forEach((child) => widgets(child, found));
    return found;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return found;
  if (node.type === ServiceExtras) return widgets(ServiceExtras(node.props as Parameters<typeof ServiceExtras>[0]), found);
  const row = memoInner(node.type);
  if (row) return widgets(row(node.props), found);
  if (typeof node.props.path === "string") found.push({ path: node.props.path, type: node.type, props: node.props });
  widgets(node.props.children as ReactNode, found);
  return found;
}

/** The first element in a tree that `matches`. */
function findElement(node: ReactNode, matches: (props: Record<string, unknown>, type: unknown) => boolean): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, matches);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return null;
  if (matches(node.props, node.type)) return node.props;
  const row = memoInner(node.type);
  if (row) return findElement(row(node.props), matches);
  return findElement(node.props.children as ReactNode, matches);
}

/** The list view without hooks, for a test that calls a list's body as a plain function: commands over `rows`, no focus, no offer. */
function plainListView<T>(rows: readonly T[], onChange: (next: T[]) => void): ObjectListView<T> {
  return {
    keys: listRowKeys(rows),
    commands: listRowCommands(() => ({ rows, onChange })),
    removed: null,
    restore: () => undefined,
    added: () => undefined,
  };
}

/** The services list's body for `value`, as the list draws it (`plainListView` stands for its hooks). */
function servicesBody(value: Service[], onChange: (next: Service[]) => void): ReactNode {
  return ServicesListBody({ value, onChange, list: plainListView(value, onChange) });
}

/** The list for `value`, with what its widgets write collected in `written`. */
function list(value: Service[]) {
  const written: Service[][] = [];
  const all = widgets(servicesBody(value, (next) => written.push(next)));
  /** The `n`-th (0-based row) widget at `path`, called with `next`. */
  const write = (path: string, row: number, next: unknown) => {
    const widget = all.filter((w) => w.path === path)[row];
    assert.ok(widget, `no widget at ${path} in row ${row}`);
    (widget.props.onChange as (value: unknown) => void)(next);
  };
  return { all, written, write };
}

const ROW_PATHS = [
  "practice.services.name.el",
  "practice.services.description.el",
  "practice.services.duration",
  "practice.services.group.el",
  "practice.services.icon",
  // UXF2-B4-H: the page address moved from the first place into the row's closed «Για προχωρημένους».
  "practice.services.slug",
  "practice.services.image",
  "practice.services.imageAlt.el",
  "practice.services.body.el",
  // Plan 36 WP0: the procedure-page fields, after the text and before the SEO block.
  "practice.services.sections",
  "practice.services.faq",
  "practice.services.related",
  "practice.services.reviewedAt",
  "practice.services.seo.title.el",
  "practice.services.seo.description.el",
];

test("each service row shows its card fields, then the fields of its own page, in that order", () => {
  const { all } = list(PRACTICE.services);
  assert.deepEqual(
    all.map((w) => w.path),
    PRACTICE.services.flatMap(() => ROW_PATHS),
  );
});

test("the photo and the icon are pickers over the media library, each named by its row", () => {
  const { all } = list(PRACTICE.services);
  for (const path of ["practice.services.image", "practice.services.icon"]) {
    const fields = all.filter((w) => w.path === path);
    assert.equal(fields.length, PRACTICE.services.length);
    fields.forEach((field, row) => {
      assert.equal(field.type, MediaPathField, `${path}, row ${row + 1}`);
      assert.equal(field.props.rowLabel, `Υπηρεσία ${row + 1}`, "so the buttons of two rows are told apart");
    });
  }
});

test("the photo's description and the page text write null when both languages are emptied, and keep what was typed otherwise", () => {
  const { written, write } = list(PRACTICE.services);
  write("practice.services.imageAlt.el", PLAIN, { el: "Το ιατρείο", en: "" });
  write("practice.services.imageAlt.el", PLAIN, { el: "", en: "" });
  write("practice.services.imageAlt.el", PLAIN, { el: "  ", en: "\t" });
  write("practice.services.body.el", PLAIN, { el: "Α\n\nΒ", en: "" });
  write("practice.services.body.el", PLAIN, { el: "", en: "" });
  assert.deepEqual(written[0][PLAIN].imageAlt, { el: "Το ιατρείο", en: "" });
  assert.equal(written[1][PLAIN].imageAlt, null);
  assert.equal(written[2][PLAIN].imageAlt, null, "whitespace is empty, as the tab dots say");
  assert.deepEqual(written[3][PLAIN].body, { el: "Α\n\nΒ", en: "" }, "a blank line between paragraphs is kept as typed");
  assert.equal(written[4][PLAIN].body, null);
});

test("the photo and the icon write a path, and null when cleared", () => {
  const { written, write } = list(PRACTICE.services);
  write("practice.services.image", PLAIN, "content/media/services/x.jpg");
  write("practice.services.image", PLAIN, null);
  write("practice.services.icon", PLAIN, "content/media/services/x.svg");
  write("practice.services.icon", PLAIN, null);
  assert.deepEqual(
    written.map((next) => [next[PLAIN].image, next[PLAIN].icon]),
    [
      ["content/media/services/x.jpg", PRACTICE.services[PLAIN].icon],
      [null, PRACTICE.services[PLAIN].icon],
      [PRACTICE.services[PLAIN].image, "content/media/services/x.svg"],
      [PRACTICE.services[PLAIN].image, null],
    ],
  );
});

test("the SEO title and description are one object that exists only while one of them is set", () => {
  const start = PRACTICE.services;
  const title = { el: "Τίτλος", en: "" };
  const description = { el: "Περιγραφή", en: "" };
  const blank = { el: "", en: "" };

  const first = list(start);
  first.write("practice.services.seo.title.el", PLAIN, title);
  assert.deepEqual(first.written[0][PLAIN].seo, { title, description: null });

  // A row that has both: clearing one keeps the other, and then clearing the second returns to null (the schema default).
  const withSeo = (seo: Service["seo"]) => start.map((s, i) => (i === PLAIN ? { ...s, seo } : s));
  const second = list(withSeo({ title, description }));
  second.write("practice.services.seo.title.el", PLAIN, blank);
  assert.deepEqual(second.written[0][PLAIN].seo, { title: null, description });
  const third = list(second.written[0]);
  third.write("practice.services.seo.description.el", PLAIN, blank);
  assert.equal(third.written[0][PLAIN].seo, null);

  // The same from either field: the last text left, cleared, is null again — never an object of two nulls.
  const onlyTitle = list(withSeo({ title, description: null }));
  onlyTitle.write("practice.services.seo.title.el", PLAIN, blank);
  assert.equal(onlyTitle.written[0][PLAIN].seo, null);
  const onlyDescription = list(withSeo({ title: null, description }));
  onlyDescription.write("practice.services.seo.description.el", PLAIN, blank);
  assert.equal(onlyDescription.written[0][PLAIN].seo, null);
  // And typing into the second field of a row that has one keeps the first.
  const addDescription = list(withSeo({ title, description: null }));
  addDescription.write("practice.services.seo.description.el", PLAIN, description);
  assert.deepEqual(addDescription.written[0][PLAIN].seo, { title, description });
});

test("the group a service is listed under is stored while it has a text, and is no key at all once emptied", () => {
  const { written, write } = list(PRACTICE.services);
  assert.ok(!("group" in PRACTICE.services[PLAIN]), "the example's plain service is in no group");
  write("practice.services.group.el", PLAIN, { el: "Θεραπείες", en: "Treatments" });
  assert.deepEqual(written[0][PLAIN].group, { el: "Θεραπείες", en: "Treatments" });

  const grouped = list(written[0]);
  grouped.write("practice.services.group.el", PLAIN, { el: " ", en: "" });
  assert.ok(!("group" in grouped.written[0][PLAIN]), "optional in the schema: a service in no group is stored like one that never had the field");
  assert.deepEqual(grouped.written[0][PLAIN], PRACTICE.services[PLAIN]);
  // A stored null (hand-written content) reads as no group, and an edit of it behaves the same.
  const nulled = list(PRACTICE.services.map((s, i) => (i === PLAIN ? { ...s, group: null } : s)));
  nulled.write("practice.services.group.el", PLAIN, { el: "", en: "" });
  assert.ok(!("group" in nulled.written[0][PLAIN]));
  parseContent(JSON.parse(JSON.stringify({ ...EXAMPLE, practice: { ...PRACTICE, services: written[0] } })));
});

test("an edit changes its own row only", () => {
  const { written, write } = list(PRACTICE.services);
  write("practice.services.body.el", PLAIN, { el: "Κείμενο", en: "" });
  PRACTICE.services.forEach((service, i) => {
    if (i !== PLAIN) assert.equal(written[0][i], service, `row ${i + 1} is the very same object`);
  });
  assert.equal(written[0].length, PRACTICE.services.length);
});

test("«+ Προσθήκη υπηρεσίας» appends a blank row that carries all nine keys the schema's output has", () => {
  const written: Service[][] = [];
  const tree = servicesBody(PRACTICE.services, (next) => written.push(next));
  const button = findElement(tree, (props, type) => type === "button" && props.children === "+ Προσθήκη υπηρεσίας");
  assert.ok(button, "the add button");
  (button.onClick as () => void)();
  const added = written[0][written[0].length - 1];
  assert.deepEqual(Object.keys(added).sort(), ["body", "description", "duration", "icon", "image", "imageAlt", "name", "seo", "slug"]);
  assert.deepEqual(added, {
    slug: "",
    name: { el: "", en: "" },
    description: { el: "", en: "" },
    duration: null,
    icon: null,
    image: null,
    imageAlt: null,
    body: null,
    seo: null,
  });
  assert.equal(written[0].length, PRACTICE.services.length + 1);
});

/** The whole «Ιατρείο» form as the server renders it. */
function render(practice: Practice): string {
  const Provider = LocaleProvider as unknown as (props: { children?: ReactNode }) => ReturnType<typeof createElement>;
  return renderToStaticMarkup(createElement(Provider, null, createElement(PracticeForm, { value: practice, onChange: () => {} })));
}

/**
 * How many field labels read exactly `text` (a rich text field's label is a `<span>` that names it by id, plan 42); the
 * «προαιρετικό» word an optional text field's label ends with (RS-UI-E09) is not part of its text here.
 */
const labelCount = (markup: string, text: string) => {
  const bare = markup.replace(/(?:<style[^>]*>(?:(?!<\/style>)[^])*<\/style>)?<span class="optional-mark">[^<]*<\/span>/g, "");
  return bare.split(`>${text}</label>`).length - 1 + bare.split(`class="field-label">${text}</span>`).length - 1;
};

test("the form draws every new field once per service, and the SEO block starts collapsed", () => {
  const markup = render(PRACTICE);
  const rows = PRACTICE.services.length;
  for (const label of [
    "Φωτογραφία",
    "Εικονίδιο",
    "Περιγραφή φωτογραφίας",
    "Κείμενο σελίδας",
    "Τίτλος στο Google",
    "Περιγραφή στο Google",
  ]) {
    assert.equal(labelCount(markup, label), rows, label);
  }
  assert.equal(markup.split("Προχωρημένα (Google)").length - 1, rows, "one Google block per row");
  // UXF-05: each of the two image fields (photo, icon) keeps its path box in its own «Για προχωρημένους» disclosure.
  // UXF2-B4-H: and the page address (slug) sits in a third one, so four per row (the example's addresses are valid, so all closed).
  assert.equal(markup.split('<details class="admin-details">').length - 1, rows * 4);
  assert.ok(!markup.includes("<details open"), "the SEO block starts collapsed");
  assert.equal(markup.split("Σελίδα της υπηρεσίας</h4>").length - 1, rows);
});

test("the group field is drawn once per service, between the card fields and the fields of the service's own page", () => {
  const markup = render(PRACTICE);
  assert.equal(labelCount(markup, "Ομάδα"), PRACTICE.services.length);
  assert.ok(markup.indexOf(">Ομάδα<") < markup.indexOf("Σελίδα της υπηρεσίας</h4>"));
});

test("a clean list shows no warning box; a repeated identifier and a photo without a description do", () => {
  assert.ok(!render(PRACTICE).includes("data-service-warnings"), "the fictional example is clean");

  const dirty = structuredClone(PRACTICE);
  dirty.services[1].slug = dirty.services[0].slug;
  dirty.services[0].image = "content/media/services/x.jpg";
  dirty.services[0].imageAlt = null;
  const markup = render(dirty);
  assert.ok(markup.includes('data-service-warnings=""'));
  assert.ok(markup.includes("το έχει ήδη η υπηρεσία 1"), "the repeated identifier names the first row");
  assert.ok(markup.includes("η φωτογραφία δεν έχει περιγραφή"));
  assert.ok(markup.includes("η αποθήκευση δεν θα πετύχει"), "and says Save would fail");
});

// --- plan 36 WP0: the procedure-page, practice and CV fields -----------------------------------------

/** The full document with `practice` in place, as the editor saves it: the parse must keep it as it is. */
function savesUnchanged(practice: Practice) {
  const doc = JSON.parse(JSON.stringify({ ...EXAMPLE, practice }));
  assert.deepEqual(parseContent(doc), doc);
}

test("plan 36: the page's sections, questions, related services and review date are stored while set, and no key at all once emptied", () => {
  const { written, write } = list(PRACTICE.services);
  const other = PRACTICE.services[PLAIN === 0 ? 1 : 0].slug;
  const section = { heading: { el: "Πώς γίνεται;", en: "" }, text: { el: "Α\n\nΒ", en: "" } };
  const question = { q: { el: "Πονάει;", en: "" }, a: { el: "Όχι.", en: "" } };
  write("practice.services.sections", PLAIN, [section]);
  write("practice.services.faq", PLAIN, [question]);
  write("practice.services.related", PLAIN, [other]);
  write("practice.services.reviewedAt", PLAIN, "2026-10-04");
  assert.deepEqual(written[0][PLAIN].sections, [section]);
  assert.deepEqual(written[1][PLAIN].faq, [question]);
  assert.deepEqual(written[2][PLAIN].related, [other]);
  assert.equal(written[3][PLAIN].reviewedAt, "2026-10-04");

  const filled = PRACTICE.services.map((s, i) => (i === PLAIN ? { ...s, sections: [section], faq: [question], related: [other], reviewedAt: "2026-10-04" } : s));
  savesUnchanged({ ...PRACTICE, services: filled });
  const emptied = list(filled);
  emptied.write("practice.services.sections", PLAIN, []);
  emptied.write("practice.services.faq", PLAIN, []);
  emptied.write("practice.services.related", PLAIN, []);
  emptied.write("practice.services.reviewedAt", PLAIN, null);
  const keys = ["sections", "faq", "related", "reviewedAt"];
  emptied.written.forEach((next, step) => assert.ok(!(keys[step] in next[PLAIN]), `${keys[step]}: emptied, the key goes`));
});

test("plan 36: «Σχετικές υπηρεσίες» offers the other services by name, never the row itself", () => {
  const { all } = list(PRACTICE.services);
  const related = all.filter((w) => w.path === "practice.services.related");
  assert.equal(related.length, PRACTICE.services.length);
  related.forEach((widget, row) => {
    const values = (widget.props.options as { value: string }[]).map((option) => option.value);
    assert.deepEqual(values, PRACTICE.services.filter((_, i) => i !== row).map((s) => s.slug));
  });
});

/** The «Ιατρείο» form's element tree (it is memo'd: its inner function is called, as React would). */
function practiceTree(practice: Practice, onChange: (next: Practice) => void): ReactNode {
  const inner = (PracticeForm as unknown as { type: (props: { value: Practice; onChange: (next: Practice) => void }) => ReactNode }).type;
  return inner({ value: practice, onChange });
}

test("plan 36: the association and the schema.org specialty are stored while set, and no key at all once emptied", () => {
  const written: Practice[] = [];
  const tree = practiceTree(PRACTICE, (next) => written.push(next));
  const association = findElement(tree, (props) => props.path === "practice.association.el");
  const specialty = findElement(tree, (_props, type) => typeof type === "function" && type.name === "MedicalSpecialtyField");
  assert.ok(association && specialty);
  (association.onChange as (value: unknown) => void)({ el: "Ιατρικός Σύλλογος Αθηνών", en: "" });
  (specialty.onChange as (value: unknown) => void)("Urologic");
  assert.deepEqual(written[0].association, { el: "Ιατρικός Σύλλογος Αθηνών", en: "" });
  assert.equal(written[1].medicalSpecialty, "Urologic");
  savesUnchanged({ ...written[0], medicalSpecialty: "Urologic" });

  const set = { ...PRACTICE, association: { el: "Σύλλογος", en: "" }, medicalSpecialty: "Urologic" as const };
  const cleared: Practice[] = [];
  const again = practiceTree(set, (next) => cleared.push(next));
  (findElement(again, (props) => props.path === "practice.association.el")!.onChange as (value: unknown) => void)({ el: " ", en: "" });
  (findElement(again, (_props, type) => typeof type === "function" && type.name === "MedicalSpecialtyField")!.onChange as (value: unknown) => void)(null);
  assert.ok(!("association" in cleared[0]));
  assert.ok(!("medicalSpecialty" in cleared[1]));
});

test("RS-UX-FIX-05: the registry number is one value (no ΕΛ/EN), an older {el, en} one shows its Greek text, and an emptied number is stored as null; the insurers stay ΕΛ and EN", () => {
  const written: Practice[] = [];
  const tree = practiceTree(PRACTICE, (next) => written.push(next));
  const field = findElement(tree, (_props, type) => typeof type === "function" && type.name === "RegistryNumberField");
  const insurers = findElement(tree, (props) => props.path === "practice.insurance.el");
  assert.ok(field && insurers, "the number has its own field, the insurers a bilingual list");
  (field.onChange as (value: unknown) => void)({ el: "Α.Π. 1234", en: "" });
  assert.deepEqual(written[0].registrationNo, { el: "Α.Π. 1234", en: "" });
  savesUnchanged(written[0]);

  /** The field as drawn for `value` (`keepTabs` as `registryKeepsTabs` decides it), and what its edits store. */
  const input = (keepTabs: boolean, value: Practice["registrationNo"]) => {
    const stored: Practice["registrationNo"][] = [];
    const node = RegistryNumberInput({ keepTabs, value, onChange: (next) => stored.push(next) });
    return { one: findElement(node, (props) => props.path === "practice.registrationNo"), tabs: findElement(node, (props) => props.path === "practice.registrationNo.el"), stored };
  };
  const plain = input(registryKeepsTabs(false, PRACTICE.registrationNo), PRACTICE.registrationNo);
  assert.ok(plain.one, "one text field for the number");
  assert.equal(plain.tabs, null, "no ΕΛ/EN field for the number");
  (plain.one.onChange as (value: unknown) => void)("Α.Π. 1234");
  (plain.one.onChange as (value: unknown) => void)(" ");
  assert.deepEqual(plain.stored, [{ el: "Α.Π. 1234", en: "" }, null], "stored as one value; emptied = null");

  // A number stored with its own English text keeps its ΕΛ/EN field: one value would put the Greek on the English pages.
  const pair = { el: "Α.Π. 1234", en: "Reg. No. 1234" };
  assert.equal(registryKeepsTabs(false, pair), true);
  const ownEnglish = input(true, pair);
  assert.equal(ownEnglish.one, null, "no one-value field for a pair with its own English");
  assert.deepEqual(ownEnglish.tabs?.value, pair);
  // Emptying the EN tab to retype it keeps the tabs: the form has seen the English (`latched`), so it is not decided again.
  assert.equal(registryKeepsTabs(true, { el: "Α.Π. 1234", en: "" }), true);
  assert.equal(registryKeepsTabs(true, { el: "Α.Π. 1234", en: "Α.Π. 1234" }), true);
  assert.equal(registryKeepsTabs(false, { el: "Α.Π. 1234", en: "" }), false);
  // The same text in both languages is one value.
  const same = { el: "1948", en: "1948" };
  assert.equal(registryKeepsTabs(false, same), false);
  assert.equal(input(false, same).one?.value, "1948");
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/practice-forms.tsx"), "utf8");
  assert.ok(source.includes("const keepTabs = registryKeepsTabs(latched, value);") && source.includes("if (keepTabs && !latched) setLatched(true);"), "the field latches what it has seen");
  assert.ok(source.includes('<LocalizedField path="practice.credentials.institution.el"'), "a credential's institution too");
});

test("plan 36: the specialty list is a select of the schema.org names with an empty first choice", () => {
  const markup = render({ ...PRACTICE, medicalSpecialty: "Urologic" });
  assert.ok(markup.includes("Ειδικότητα στο Google"));
  assert.ok(markup.includes('<option value="">Δεν έχει οριστεί</option>'));
  assert.match(markup, /<option value="Urologic" selected="">Ουρολογία<\/option>/);
  assert.ok(markup.includes("Ιατρικός σύλλογος"));
});

/** The publications' link field of the CV form for `cv`, writing into `written`. */
function publicationLink(cv: Practice["cv"], written: Practice["cv"][]): (value: unknown) => void {
  const outer = CvForm({ value: cv, onChange: (next) => written.push(next) });
  // The group list holds hooks: its element is found, then its body is called with what they would give.
  const props = findElement(outer, (candidate, type) => typeof type === "function" && type.name === "CvGroupList" && candidate.group === "publications");
  assert.ok(props, "the publications list");
  const groupProps = props as unknown as Parameters<typeof CvGroupListBody>[0];
  const body = CvGroupListBody({ ...groupProps, list: plainListView(groupProps.value, groupProps.onChange) });
  const url = findElement(body, (field) => field.path === "practice.cv.publications.url");
  assert.ok(url, "the link field");
  return url.onChange as (value: unknown) => void;
}

test("plan 36: a CV entry's link is stored trimmed while set, and no key at all once emptied", () => {
  const cv = { ...PRACTICE.cv, publications: [{ title: { el: "Άρθρο", en: "" }, subtitle: null, period: null }] };
  const written: Practice["cv"][] = [];
  publicationLink(cv, written)(" https://doi.org/10.1000/xyz123 ");
  assert.equal(written[0].publications[0].url, "https://doi.org/10.1000/xyz123");
  savesUnchanged({ ...PRACTICE, cv: written[0] });
  publicationLink(written[0], written)(null);
  assert.ok(!("url" in written[1].publications[0]));
  assert.deepEqual(written[1], cv);
  assert.ok(render({ ...PRACTICE, cv }).includes("Σύνδεσμος"));
});

// --- audit 37 B-5 / B-6 / B-7: rows keyed by their service, memo'd on it, a removal asked first ----------

/** The service rows of the list's body: each `ServiceRow` element's key and props. */
function serviceRows(value: Service[]): { key: string | null; props: Record<string, unknown> }[] {
  const body = servicesBody(value, () => undefined) as ReturnType<typeof createElement>;
  const children = (body.props as { children: ReactNode[] }).children.flat() as unknown[];
  return children
    .filter((child): child is ReturnType<typeof createElement> => isValidElement(child) && child.type === ServiceRow)
    .map((row) => ({ key: row.key, props: row.props as Record<string, unknown> }));
}

test("B-5: service rows are keyed by their service, so a moved row keeps its key (and its focus and open parts)", () => {
  const value = [...PRACTICE.services];
  const before = serviceRows(value).map((row) => row.key);
  assert.deepEqual(before, listRowKeys(value));
  const moved = [value[1], value[0], ...value.slice(2)];
  assert.deepEqual(serviceRows(moved).map((row) => row.key), [before[1], before[0], ...before.slice(2)]);
});

test("B-7: an edit redraws its own service row only (the others compare equal for their memo)", () => {
  const { written, write } = list(PRACTICE.services);
  write("practice.services.body.el", PLAIN, { el: "Κείμενο", en: "" });
  const before = serviceRows(PRACTICE.services);
  const after = serviceRows(written[0]);
  const compare = (ServiceRow as unknown as { compare: (a: unknown, b: unknown) => boolean }).compare;
  before.forEach((row, index) => {
    // The commands come from the list's hooks and never change; in this plain call each list makes its own.
    const same = compare({ ...row.props, commands: null }, { ...after[index].props, commands: null });
    assert.equal(same, index !== PLAIN, `row ${index + 1}`);
  });
});

test("B-6: removing a service asks first, naming it and what goes with it", () => {
  const message = serviceRemovalMessage(PRACTICE.services[0]);
  assert.ok(message.includes(`«${PRACTICE.services[0].name.el}»`));
  assert.ok(message.includes("μαζί με τη σελίδα της"));
  assert.ok(message.includes("«Αναίρεση»"));
  assert.ok(serviceRemovalMessage({ name: { el: " ", en: "" }, slug: "" }).includes("«χωρίς όνομα»"));
});

test("UXF2-B8-D B8-15: the removal question says «κείμενα για το Google», not «SEO»", () => {
  const message = serviceRemovalMessage(PRACTICE.services[0]);
  assert.ok(message.includes("(κείμενο, ενότητες, ερωτήσεις, κείμενα για το Google)"));
  assert.ok(!message.includes("SEO"));
  assert.ok(Object.hasOwn(ENGLISH, "Η υπηρεσία «{name}» αφαιρείται μαζί με τη σελίδα της (κείμενο, ενότητες, ερωτήσεις, κείμενα για το Google). Αμέσως μετά μπορείτε να την επαναφέρετε με «Αναίρεση» κάτω από τη λίστα."));
});

test("UXF2-B8-D B8-31: the CV group headings have no capital after the first word", () => {
  const form = CvForm({ value: PRACTICE.cv, onChange: () => undefined }) as ReactElement<{ children: ReactElement<{ children: ReactElement<{ children: string }>[] }>[] }>;
  const headings = form.props.children.map((group) => group.props.children[0].props.children);
  assert.equal(headings.length, 5);
  for (const heading of headings) {
    assert.doesNotMatch(heading.split(" ").slice(1).join(" "), /\p{Lu}/u, `«${heading}»`);
  }
  assert.ok(headings.includes("Συνεργασίες με νοσοκομεία και κλινικές"));
});

/** A services list inside the editor frame, whose `EditorContext` holds the saved identifiers (`saved`). */
function servicesInEditor(value: Service[], saved: ReadonlySet<string> | null): string {
  const Provider = LocaleProvider as unknown as (props: { children?: ReactNode }) => ReturnType<typeof createElement>;
  const list = createElement(ServicesList, { value, onChange: () => {} });
  if (saved === null) return renderToStaticMarkup(createElement(Provider, null, list));
  const context = { readOnly: false, setContent: () => undefined, followedServiceSlugs: saved, warnedServiceSlugs: saved } as unknown as EditorContextValue;
  return renderToStaticMarkup(createElement(Provider, null, createElement(EditorContext.Provider, { value: context }, list)));
}

test("EDITOR-PANELS-02: a list mounted on a changed draft still warns about the address the editor loaded", () => {
  // The sheet closes and opens again (and a data form mounts per selection): the list sees the draft as it is now,
  // with one published service's identifier changed, yet the address of the loaded document stays named.
  const loaded = loadedServiceSlugs(EXAMPLE);
  const first = PRACTICE.services[0].slug;
  assert.ok(loaded.has(first));
  const renamed = PRACTICE.services.map((row, index) => (index === 0 ? { ...row, slug: "neo-anagnorstiko" } : row));
  const markup = servicesInEditor(renamed, loaded);
  assert.ok(markup.includes("data-service-warnings"), "the warning block is drawn");
  assert.ok(markup.includes(`η διεύθυνση ${servicePath(first)} υπήρχε`), "it names the address that stops working");
  // Without the editor's set (a list outside the frame) the draft it first sees is the saved state: no such warning.
  assert.ok(!servicesInEditor(renamed, null).includes("υπήρχε όταν ανοίξατε"));
});

test("EDITOR-PANELS-02: a service added after loading keeps following its name, whatever slug the draft holds", () => {
  const loaded = loadedServiceSlugs(EXAMPLE);
  const half = [...PRACTICE.services, { ...PRACTICE.services[PLAIN], slug: "kar", name: { el: "Καρ", en: "" } }];
  assert.ok(!loaded.has("kar"), "an address typed after loading is not a saved one");
  assert.equal(followedServiceSlug(half, half.length - 1, "Καρδιολογικός έλεγχος", loaded), "kardiologikos-elenxos");
  // A document that is not a doctor's has no services to save.
  assert.equal(loadedServiceSlugs({ ...EXAMPLE, vertical: "other" } as unknown as Content).size, 0);
});

test("EDITOR-PANELS-02: a loaded or restored version's addresses join the editor's set; none is forgotten", () => {
  const known = new Set(loadedServiceSlugs(EXAMPLE));
  const first = PRACTICE.services[0].slug;
  const older = {
    ...EXAMPLE,
    practice: { ...PRACTICE, services: [{ ...PRACTICE.services[PLAIN], slug: "palio-slug" }] },
  } as unknown as Content;
  addLoadedServiceSlugs(known, older);
  assert.ok(known.has("palio-slug"), "the version's address is live now, so it is named when it is lost");
  assert.ok(known.has(first), "the loaded document's addresses stay");
  const before = known.size;
  addLoadedServiceSlugs(known, older);
  assert.equal(known.size, before, "a union: adding twice changes nothing");
  addLoadedServiceSlugs(known, { ...EXAMPLE, vertical: "other" } as unknown as Content);
  assert.equal(known.size, before, "a document that is not a doctor's adds none");
});

test("EDITOR-PANELS-02: a previewed version's addresses join the follow set, never the warning set", () => {
  const sets = createServiceSlugSets(EXAMPLE);
  const first = PRACTICE.services[0].slug;
  const warnedBefore = [...sets.warnedServiceSlugs];
  const older = {
    ...EXAMPLE,
    practice: { ...PRACTICE, services: [{ ...PRACTICE.services[PLAIN], slug: "palio-slug" }] },
  } as unknown as Content;
  sets.rememberVersion(older);
  assert.ok(sets.followedServiceSlugs.has("palio-slug"), "a possibly-live address never moves");
  assert.deepEqual([...sets.warnedServiceSlugs], warnedBefore, "the warning set is unchanged");
  // «Αναίρεση» returns to the loaded document: its list holds no service of the version, so no false warning.
  const warnings = serviceWarnings(PRACTICE.services, sets.warnedServiceSlugs);
  assert.ok(!warnings.some((text) => text.includes(servicePath("palio-slug"))), "no warning for a slug only a previewed version had");
  assert.ok(sets.warnedServiceSlugs.has(first));
});

test("EDITOR-PANELS-02: after a library adopt, a service typed this session keeps following its name", () => {
  const sets = createServiceSlugSets(EXAMPLE);
  // A new service named «Καρ» (slug `kar`) was saved by the library's flush; the library adds nothing to the sets.
  const typed = { ...PRACTICE.services[PLAIN], slug: "kar", name: { ...PRACTICE.services[PLAIN].name, el: "Καρ" } };
  const before = [...PRACTICE.services, typed];
  const after = before.map((row, i) => (i === before.length - 1 ? { ...row, name: { ...row.name, el: "Καρδιολογία" } } : row));
  const next = withFollowedSlugs(before, after, sets.followedServiceSlugs);
  assert.notEqual(next[next.length - 1].slug, "kar", "the slug follows the finished name");
  assert.equal(serviceWarnings(next, sets.warnedServiceSlugs).some((text) => text.includes(servicePath("kar"))), false, "no false «υπήρχε όταν ανοίξατε» warning");
});

test("REGRESSION2-03: a service saved by autosave keeps following its name; once a publish finishes its address is frozen and a rename warns", () => {
  const sets = createServiceSlugSets(EXAMPLE);
  const typed = { ...PRACTICE.services[PLAIN], slug: "kar", name: { ...PRACTICE.services[PLAIN].name, el: "Καρ" } };
  const saved = { ...EXAMPLE, practice: { ...PRACTICE, services: [...PRACTICE.services, typed] } } as unknown as Content;
  const rename = (known: Set<string>, warned: Set<string>) => {
    const before = [...PRACTICE.services, typed];
    const after = before.map((row, i) => (i === before.length - 1 ? { ...row, name: { ...row.name, el: "Καρδιολογία" } } : row));
    const next = withFollowedSlugs(before, after, known);
    return { slug: next[next.length - 1].slug, warned: serviceWarnings(next, warned).some((text) => text.includes(servicePath("kar"))) };
  };
  // Saved but not published: the set is untouched (nothing but a publish writes to it), the slug follows the name.
  assert.deepEqual(rename(sets.followedServiceSlugs, sets.warnedServiceSlugs), { slug: "kardiologia", warned: false });
  sets.rememberPublished(saved, "own");
  assert.ok(sets.followedServiceSlugs.has("kar") && sets.warnedServiceSlugs.has("kar"), "both sets take the published addresses");
  const renamed = rename(sets.followedServiceSlugs, sets.warnedServiceSlugs);
  assert.equal(renamed.slug, "kar", "the live address no longer follows the name");
  assert.equal(renamed.warned, false, "and a name change that keeps the address loses none");
  // Removing it (or changing its address by hand) loses the live address, which the warning now says.
  assert.equal(serviceWarnings(PRACTICE.services, sets.warnedServiceSlugs).some((text) => text.includes(servicePath("kar"))), true);
});

test("REGRESSION2-03: the shell tells the sets of a finished publish only, never from a save", () => {
  const shell = readFileSync(resolve(process.cwd(), "src/app/admin/editor-shell.tsx"), "utf8");
  assert.match(shell, /commands\?\.onPublished\?\.\(\(source\) => rememberPublished\(controller\.savedDocument\(\), source\)\)/);
  assert.doesNotMatch(shell, /rememberPublished\([^)]*(content|save\.)/, "never from a save");
  assert.match(shell, /markPublishStart: \(\) => publishStarted\(controller\.savedDocument\(\)\)/);
});

test("REGRESSION2-03: a finished publish freezes the copy recorded when it started, not the services autosaved while it ran", () => {
  const sets = createServiceSlugSets(EXAMPLE);
  const withService = (slug: string) => ({ ...EXAMPLE, practice: { ...PRACTICE, services: [...PRACTICE.services, { ...PRACTICE.services[PLAIN], slug }] } }) as unknown as Content;
  sets.publishStarted(withService("sent"));
  sets.rememberPublished(withService("typed-meanwhile"), "own");
  assert.ok(sets.followedServiceSlugs.has("sent") && sets.warnedServiceSlugs.has("sent"), "what the publish sent is frozen");
  assert.ok(!sets.followedServiceSlugs.has("typed-meanwhile") && !sets.warnedServiceSlugs.has("typed-meanwhile"), "what was autosaved meanwhile is not");
  // The start copy is used once: a publish from another tab has none and freezes the saved document as it is.
  sets.rememberPublished(withService("other-tab"), "elsewhere");
  assert.ok(sets.followedServiceSlugs.has("other-tab") && sets.warnedServiceSlugs.has("other-tab"));
});

test("REGRESSION2-03: a publish from another tab freezes the saved document now, never the start copy of a publish of this editor that did not go ahead", () => {
  const sets = createServiceSlugSets(EXAMPLE);
  const withService = (slug: string) => ({ ...EXAMPLE, practice: { ...PRACTICE, services: [...PRACTICE.services, { ...PRACTICE.services[PLAIN], slug }] } }) as unknown as Content;
  // «Δημοσίευση» chosen, then the plan cancelled: the start copy is left behind.
  sets.publishStarted(withService("cancelled-copy"));
  sets.rememberPublished(withService("saved-now"), "elsewhere");
  assert.ok(sets.followedServiceSlugs.has("saved-now") && sets.warnedServiceSlugs.has("saved-now"), "the saved document is frozen");
  assert.ok(!sets.warnedServiceSlugs.has("cancelled-copy"), "the cancelled publish's copy is not");
  // The start copy is gone: an own publish told later without a new start freezes the saved document too.
  sets.rememberPublished(withService("later"), "own");
  assert.ok(sets.warnedServiceSlugs.has("later") && !sets.warnedServiceSlugs.has("cancelled-copy"));
});

test("EDITOR-PANELS-02: ServicesList reads the two sets from the editor; the shell fills them, the history and the library use their own way in", () => {
  const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
  const forms = source("src/app/admin/practice-forms.tsx");
  assert.match(forms, /const followedSlugs = editor\?\.followedServiceSlugs \?\? firstRenderSlugs;/);
  assert.match(forms, /const warnedSlugs = editor\?\.warnedServiceSlugs \?\? firstRenderSlugs;/);
  assert.match(forms, /withFollowedSlugs\(value, next, followedSlugs\)/);
  assert.match(forms, /savedSlugs=\{warnedSlugs\}/);
  const shell = source("src/app/admin/editor-shell.tsx");
  assert.match(shell, /createServiceSlugSets\(initial\.base\)/);
  assert.match(shell, /^\s+followedServiceSlugs,$/m);
  assert.match(shell, /^\s+warnedServiceSlugs,$/m);
  const history = source("src/app/admin/shell/use-version-history.tsx");
  assert.equal(history.match(/rememberVersionSlugs\(restored\);/g)?.length, 2, "load and restore");
  assert.doesNotMatch(source("src/app/admin/shell/use-component-library.ts"), /ServiceSlugs|rememberAdopted/, "the library adds no service identifier");
});

// --- UXF2-B4-H: the «Ιατρείο» card in rows (B4-13, B4-23) ------------------------------------------------

/** The markup of the services block only (from its heading to the CV heading). */
function servicesMarkup(practice: Practice): string {
  const markup = render(practice);
  const start = markup.indexOf(">Υπηρεσίες</h3>");
  const end = markup.indexOf(">Βιογραφικό</h3>");
  assert.ok(start >= 0 && end > start, "the services block");
  return markup.slice(start, end);
}

/** A source file of the repo, for the checks no server render can show (state kept across typing, CSS). */
const readSource = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

test("UXF2-B4-H: each service is a row whose summary is its name, a blank new one is open, the named ones closed (AUD-09-a-006)", () => {
  const services: Service[] = [
    { ...PRACTICE.services[0], name: { el: "Κυστεοσκόπηση", en: "Cystoscopy" } },
    { ...PRACTICE.services[PLAIN], name: { el: "Επισκόπηση", en: "" } },
    { ...PRACTICE.services[PLAIN], slug: "nea", name: { el: "", en: "" } },
  ];
  const markup = servicesMarkup({ ...PRACTICE, services });
  const rows = markup.split('<details class="row-details"').slice(1);
  assert.equal(rows.length, 3);
  assert.match(rows[0], /^><summary[^>]*>Κυστεοσκόπηση<\/summary>/, "AUD-09-a-006: the first named row is closed too");
  assert.match(rows[1], /^><summary[^>]*>Επισκόπηση<\/summary>/, "a saved named row is closed");
  assert.match(rows[2], /^ open=""><summary[^>]*>Υπηρεσία 3<\/summary>/, "a new blank row is open and named by its number");
});

test("UXF2-B4-H: inside a service row the name comes first, then the description, and the page address sits under «Για προχωρημένους»", () => {
  const row = servicesMarkup(PRACTICE).split('<details class="row-details"')[1];
  const name = row.indexOf(">Όνομα<");
  const description = row.indexOf(">Σύντομη περιγραφή<");
  const address = row.indexOf("Διεύθυνση σελίδας");
  // The icon's path box has its own «Για προχωρημένους» earlier in the row: take the one just before the address.
  const advanced = row.lastIndexOf("<summary>Για προχωρημένους</summary>", address);
  assert.ok(name >= 0 && description > name, "name before description");
  assert.ok(advanced > description && address > advanced, "the address is inside the advanced details, after the card fields");
  assert.ok(!row.slice(advanced, address).includes("</details>"), "no details closes between «Για προχωρημένους» and the address");
});

test("UXF2-B4-H: the specialty group is named for what it holds", () => {
  const markup = render(PRACTICE);
  assert.ok(markup.includes("<legend>Ειδικότητα και πού φαίνεται</legend>"));
  assert.ok(!markup.includes("Από την ειδικότητα</legend>"));
});

test("UXF2-B4-H: credentials and CV entries are rows too, named by their title", () => {
  const practice: Practice = {
    ...PRACTICE,
    credentials: [
      { title: { el: "Διδάκτωρ", en: "" }, year: null, institution: { el: "", en: "" } },
      { title: { el: "Πιστοποίηση", en: "" }, year: null, institution: { el: "", en: "" } },
    ],
  };
  const markup = render(practice);
  assert.ok(markup.includes('<summary class="row-summary list-row-title">Διδάκτωρ</summary>'));
  assert.ok(markup.includes('<summary class="row-summary list-row-title">Πιστοποίηση</summary>'));
});

test("UXF2-B4-H review: a row's summary is its title, so the keyboard lands on it after «Αφαίρεση» or «Αναίρεση» even when the row is closed", () => {
  // `focusListRow` (field-kit.tsx) puts the keyboard on `.list-row-title`; without one it took the first field, hidden in the closed row.
  const rows = servicesMarkup(PRACTICE).split('<details class="row-details"').slice(1);
  assert.ok(rows.length >= 2);
  for (const row of rows) assert.match(row, /^(?: open="")?><summary class="row-summary list-row-title">/);
});

test("UXF2-B4-H review: a saved service with an address the schema refuses opens its row and its «Για προχωρημένους»", () => {
  const services: Service[] = [
    { ...PRACTICE.services[0], name: { el: "Κυστεοσκόπηση", en: "" } },
    { ...PRACTICE.services[PLAIN], slug: "Lathos Dieythynsi", name: { el: "Επισκόπηση", en: "" } },
  ];
  const row = servicesMarkup({ ...PRACTICE, services }).split('<details class="row-details"')[2];
  assert.match(row, /^ open=""><summary[^>]*>Επισκόπηση<\/summary>/, "the row with the refused address is open");
  const address = row.indexOf("Διεύθυνση σελίδας");
  const advanced = row.lastIndexOf('<details class="admin-details" open=""><summary>Για προχωρημένους</summary>', address);
  assert.ok(advanced >= 0, "the address fold is open");
});

test("UXF2-B4-H review: the address fold keeps its own open state, so it never closes while the address is being typed", () => {
  // React would remove `open` the moment a typed address turned valid if the fold were drawn from the address alone.
  const form = readSource("src/app/admin/practice-forms.tsx");
  assert.doesNotMatch(form, /open=\{hasInvalidSlug\(/);
  assert.match(form, /function ServiceAddressFold\(/);
});

test("UXF2-B4-H review: a row's summary shows that it opens (a chevron like «.editor-details», no new colour)", () => {
  const styles = readSource("src/app/admin/admin-styles.ts");
  assert.match(styles, /\.row-details > \.row-summary \{[^}]*list-style: none;/);
  assert.match(styles, /\.row-details > \.row-summary::-webkit-details-marker \{ display: none; \}/);
  assert.match(styles, /\.row-details > \.row-summary::before \{[^}]*border-right: 2px solid \$\{P\.muted\}/);
  assert.match(styles, /\.row-details\[open\] > \.row-summary::before \{ transform: rotate\(45deg\); \}/);
});

test("UXF2-B4-H: a fold or row opens on the change from valid to invalid, and a hand-close of an invalid one stays closed", () => {
  // valid -> invalid opens, even after the Owner closed it by hand (an undo that brings a bad address back)
  assert.equal(openAfterValidityChange(false, true, false), true);
  // still invalid after a hand-close: respected, not forced open again
  assert.equal(openAfterValidityChange(true, true, false), false);
  // turning valid never closes; an open one stays open
  assert.equal(openAfterValidityChange(true, false, true), true);
  assert.equal(openAfterValidityChange(false, false, false), false);
  assert.equal(openAfterValidityChange(true, true, true), true);
});