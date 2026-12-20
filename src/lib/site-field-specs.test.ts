import assert from "node:assert/strict";
import { test } from "node:test";
import { ANNOUNCEMENT_TONES } from "@/lib/announcement";
import { editorLabels } from "@/lib/editor-labels.el";
import type { FieldSpec } from "@/lib/field-spec";
import { listRowKeys } from "@/lib/field-spec-helpers";
import {
  announcementWarnings,
  headerWarnings,
  mobileBarWarnings,
  MOBILE_BAR_OPTIONS,
  pagesAfterGroupChange,
  redirectWarnings,
  REDIRECTS_FIELD,
  REDIRECTS_PATH,
  SITE_FIELD_SPECS,
  siteFields,
  writeRedirects,
  type SiteFieldSpec,
  type SiteSpecId,
} from "@/lib/field-specs/site";
import { MOBILE_LAYOUTS, MOBILE_MENUS } from "@/lib/mobile-layout";
import { nextNavOrder } from "@/lib/page-ops";
import { PRESENCE_KEYS_BY_VERTICAL, PRESENCE_PLATFORMS } from "@/lib/presence-platforms";
import { redirectTargetRefused } from "@/lib/redirect-check";
import { parseContent, type Content, type DoctorContent } from "@/lib/schema";
import { MOBILE_BAR_ITEMS } from "@/lib/site-actions";
import { DOCTOR_EXAMPLE, loadContent } from "@/lib/test-fixtures/spec-harness";

/**
 * The site field specs (plan 34, DESIGN §2.3/§4.1, package C2): the data the Ιστότοπος tab draws header,
 * footer, announcement, mobile bar, presence, 404 and redirects from, and the reads and writes that keep a
 * typed document valid. Both documents are fixed files (the doctor example and the frozen coverage document), so
 * this holds whatever `content/content.json` is.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE) as DoctorContent;
const COVERAGE = loadContent("src/lib/test-fixtures/golden/coverage.content.json");
assert.equal(DOCTOR.vertical, "doctor");
/** Only the doctor vertical exists today: a stand-in for a document of another vertical. */
const OTHER_VERTICAL = { ...DOCTOR, vertical: "dentist" } as unknown as Content;

const SPECS = Object.values(SITE_FIELD_SPECS);

test("easyUse (RS-UI-C01) reads off without the key, writes true while on, and off removes the key", () => {
  const spec = SITE_FIELD_SPECS.easyUse;
  assert.deepEqual(spec.read(spec.select(DOCTOR)), { easyUse: false });
  const on = SITE_FIELD_SPECS.easyUse.write(DOCTOR, { easyUse: true });
  assert.equal(on.site.easyUse, true);
  assert.deepEqual(parseContent(JSON.parse(JSON.stringify(on))), JSON.parse(JSON.stringify(on)));
  const off = SITE_FIELD_SPECS.easyUse.write(on, { easyUse: false });
  assert.ok(!("easyUse" in off.site));
  assert.deepEqual(off, DOCTOR);
});
const bagOf = (spec: SiteFieldSpec, content: Content) => spec.read(spec.select(content));
/** `content` after the fields of spec `id` wrote `patch` over what they read. */
const edit = (id: SiteSpecId, content: Content, patch: Record<string, unknown>): Content =>
  SITE_FIELD_SPECS[id].write(content, { ...bagOf(SITE_FIELD_SPECS[id], content), ...patch });
/** Every write must leave a document the schema accepts, unchanged by a parse (nothing dropped, nothing defaulted in). */
function valid(content: Content): Content {
  assert.deepEqual(parseContent(JSON.parse(JSON.stringify(content))), JSON.parse(JSON.stringify(content)));
  return content;
}

/** The label paths a field is looked up by: a bilingual one by its two leaves, a list also by its sub-fields'. */
function labelPaths(field: FieldSpec, prefix: string): string[] {
  const path = `${prefix}.${field.name}`;
  if (field.kind === "list") return [path, ...field.fields.flatMap((sub) => labelPaths(sub, path))];
  if (field.kind === "object") return field.fields.flatMap((sub) => labelPaths(sub, path));
  const bilingual = (field.kind === "text" || field.kind === "string-list") && field.localized;
  return bilingual ? [`${path}.el`, `${path}.en`] : [path];
}
const REDIRECT_PATHS = [REDIRECTS_PATH, ...REDIRECTS_FIELD.fields.flatMap((sub) => labelPaths(sub, REDIRECTS_PATH))];
const ALL_PATHS = [...SPECS.flatMap((spec) => spec.fields.flatMap((field) => labelPaths(field, spec.pathPrefix))), ...REDIRECT_PATHS];

test("every field, sub-field and list of the site specs has a Greek label and a description in editor-labels", () => {
  for (const path of ALL_PATHS) {
    const label = editorLabels[path];
    assert.ok(label, `${path} is labelled`);
    assert.match(label.label, /[α-ωά-ώ]/i, `${path}: the label is Greek`);
    assert.ok(label.description.trim().length > 0, `${path}: has a description`);
  }
});

test("the site specs carry no label of their own: editor-labels is the one source", () => {
  const walk = (fields: readonly FieldSpec[]): FieldSpec[] =>
    fields.flatMap((field) => [field, ...(field.kind === "list" || field.kind === "object" ? walk(field.fields) : [])]);
  for (const field of walk([...SPECS.flatMap((spec) => spec.fields), REDIRECTS_FIELD])) {
    assert.equal(field.label, undefined, field.name);
    assert.equal(field.description, undefined, field.name);
  }
});

test("together they draw every schema field under site, announcement, presence and redirects", () => {
  const drawn = new Set(ALL_PATHS);
  // The one field the form does not ask for: a menu group's key, which the editor assigns (see the group tests below).
  const ASSIGNED = "site.header.groups.key";
  // The other: a group's menu number, which the order of the list writes (UXF2-B4-A, `menuLineAfterGroupChange`).
  const FOLLOWS_LIST = "site.header.groups.order";
  assert.ok(!drawn.has(ASSIGNED) && editorLabels[ASSIGNED], "labelled as a schema leaf, drawn nowhere");
  const leaves = Object.keys(editorLabels).filter((path) => /^(site|announcement|presence|redirects)(\.|$)/.test(path) && path !== ASSIGNED && path !== FOLLOWS_LIST);
  assert.ok(leaves.length > 30);
  for (const leaf of leaves) assert.ok(drawn.has(leaf), `${leaf} has no editor`);
});

test("the choices offered are the values the schema takes", () => {
  const options = (id: SiteSpecId, name: string) => {
    const field = SITE_FIELD_SPECS[id].fields.find((candidate) => candidate.name === name);
    assert.ok(field && (field.kind === "choice" || field.kind === "choice-list"), `${id}.${name}`);
    return field.options.map((option) => option.value);
  };
  assert.deepEqual(options("header", "mobileLayout"), [...MOBILE_LAYOUTS]);
  assert.deepEqual(options("header", "mobileMenu"), [...MOBILE_MENUS]);
  assert.deepEqual(options("announcement", "tone"), [...ANNOUNCEMENT_TONES]);
  assert.deepEqual(options("mobileBar", "items"), [...MOBILE_BAR_ITEMS]);
  assert.deepEqual(MOBILE_BAR_OPTIONS.map((option) => option.value), [...MOBILE_BAR_ITEMS]);
});

test("an untouched form writes the document back as it was: no key added, none dropped", () => {
  for (const content of [DOCTOR, COVERAGE]) {
    for (const spec of SPECS) {
      const written = spec.write(content, bagOf(spec, content));
      assert.deepEqual(written, content, `${content.vertical} ${spec.id}`);
      valid(written);
    }
    const redirected = writeRedirects(content, content.redirects);
    assert.deepEqual(redirected, content);
    redirected.redirects.forEach((row, index) => assert.equal(row, content.redirects[index], "a valid row stays the same object"));
  }
});

test("header: the button exists only while it has a text or a link, and the switches write booleans", () => {
  const withButton = valid(edit("header", DOCTOR, { "cta.label": { el: "Κλείστε ραντεβού", en: "" }, "cta.href": "https://example.gr/rantevou" }));
  assert.deepEqual(withButton.site.header.cta, { label: { el: "Κλείστε ραντεβού", en: "" }, href: "https://example.gr/rantevou" });
  const cleared = valid(edit("header", withButton, { "cta.label": { el: " ", en: "" }, "cta.href": "" }));
  assert.equal(cleared.site.header.cta, null);

  const typed = valid(edit("header", cleared, { "cta.label": { el: "Ραντεβού", en: "" } }));
  assert.deepEqual(typed.site.header.cta, { label: { el: "Ραντεβού", en: "" }, href: "" }, "both keys, so the schema accepts it");
  const linked = valid(edit("header", typed, { "cta.href": "/contact" }));
  assert.deepEqual(linked.site.header.cta, { label: { el: "Ραντεβού", en: "" }, href: "/contact" });

  const switched = valid(edit("header", DOCTOR, { showBrandLine: !DOCTOR.site.header.showBrandLine, homeLink: true, mobileLayout: "centered" }));
  assert.equal(switched.site.header.showBrandLine, !DOCTOR.site.header.showBrandLine);
  assert.equal(switched.site.header.homeLink, true);
  assert.equal(switched.site.header.mobileLayout, "centered");
  assert.equal(edit("header", DOCTOR, { mobileLayout: "sideways" }).site.header.mobileLayout, DOCTOR.site.header.mobileLayout, "an unknown keyword changes nothing");
});

test("header: «Μενού κινητού» reads the side panel when unset and writes its key only once it says something", () => {
  assert.equal(DOCTOR.site.header.mobileMenu, undefined, "the example never set it");
  assert.equal(bagOf(SITE_FIELD_SPECS.header, DOCTOR).mobileMenu, "drawer");
  assert.ok(!("mobileMenu" in edit("header", DOCTOR, { mobileMenu: "drawer" }).site.header), "the default adds no key");
  const bar = valid(edit("header", DOCTOR, { mobileMenu: "bar" }));
  assert.equal(bar.site.header.mobileMenu, "bar");
  assert.equal(valid(edit("header", bar, { mobileMenu: "tabs" })).site.header.mobileMenu, "tabs");
  assert.equal(valid(edit("header", bar, { mobileMenu: "drawer" })).site.header.mobileMenu, "drawer", "a stored key stays, with the chosen value");
  assert.equal(edit("header", bar, { mobileMenu: "sideways" }).site.header.mobileMenu, "bar", "an unknown keyword changes nothing");
});

test("header: «Όνομα δίπλα στο λογότυπο» reads automatic when unset and writes its key only once it says something", () => {
  assert.equal(DOCTOR.site.header.nameBesideLogo, undefined, "the example never set it");
  assert.equal(bagOf(SITE_FIELD_SPECS.header, DOCTOR).nameBesideLogo, "auto");
  assert.ok(!("nameBesideLogo" in edit("header", DOCTOR, { nameBesideLogo: "auto" }).site.header), "the default adds no key");
  const never = valid(edit("header", DOCTOR, { nameBesideLogo: "never" }));
  assert.equal(never.site.header.nameBesideLogo, "never");
  assert.equal(valid(edit("header", never, { nameBesideLogo: "auto" })).site.header.nameBesideLogo, "auto", "a stored key stays, with the chosen value");
  assert.equal(edit("header", never, { nameBesideLogo: "sideways" }).site.header.nameBesideLogo, "never", "an unknown keyword changes nothing");
});

test("header: «Μενού πάνω στην πρώτη οθόνη» reads off when unset and keeps its key only while on", () => {
  assert.ok(!("overHero" in DOCTOR.site.header), "the parser adds no default");
  assert.equal(bagOf(SITE_FIELD_SPECS.header, DOCTOR).overHero, false);
  assert.equal(JSON.stringify(edit("header", DOCTOR, { overHero: false })), JSON.stringify(DOCTOR), "switched off, nothing is written");
  const on = valid(edit("header", DOCTOR, { overHero: true }));
  assert.equal(on.site.header.overHero, true);
  assert.equal(bagOf(SITE_FIELD_SPECS.header, on).overHero, true);
  const off = valid(edit("header", on, { overHero: false }));
  assert.ok(!("overHero" in off.site.header), "switching it off removes the key");
  const stored = structuredClone(DOCTOR) as Content;
  stored.site.header.overHero = false;
  assert.equal(parseContent(stored).site.header.overHero, false);
});

test("header: «Λευκό φόντο πίσω από το λογότυπο» reads off when unset and keeps its key only while on", () => {
  assert.ok(!("logoBacking" in DOCTOR.site.header), "the parser adds no default");
  assert.equal(bagOf(SITE_FIELD_SPECS.header, DOCTOR).logoBacking, false);
  assert.equal(JSON.stringify(edit("header", DOCTOR, { logoBacking: false })), JSON.stringify(DOCTOR), "switched off, nothing is written");
  const on = valid(edit("header", DOCTOR, { logoBacking: true }));
  assert.equal(on.site.header.logoBacking, true);
  assert.equal(bagOf(SITE_FIELD_SPECS.header, on).logoBacking, true);
  assert.ok(!("logoBacking" in valid(edit("header", on, { logoBacking: false })).site.header), "switching it off removes the key");
});

test("header groups: a row is written in the schema's shape and keeps its identity", () => {
  const groups = DOCTOR.site.header.groups;
  assert.ok(groups.length >= 2);
  const field = SITE_FIELD_SPECS.header.fields.find((candidate) => candidate.name === "groups");
  assert.ok(field && field.kind === "list");

  // «Προσθήκη: ομάδα» appends the spec's new item; the editor gives it its key at once, so the document
  // stays one the schema accepts (review round 1 of wave C: the key used to be typed, and until it was, every
  // save of the site was refused).
  const fresh = structuredClone(field.newItem);
  const freshKeys = listRowKeys([fresh]);
  const added = valid(edit("header", DOCTOR, { groups: [...groups, fresh] }));
  assert.equal(added.site.header.groups.length, groups.length + 1);
  assert.deepEqual(added.site.header.groups.at(-1), { key: "omada", label: { el: "", en: "" }, order: nextNavOrder(DOCTOR, "header"), source: null });
  assert.deepEqual(listRowKeys([added.site.header.groups.at(-1)]), freshKeys, "the keyed row is the row that was added: its inputs keep the focus");
  groups.forEach((group, index) => assert.equal(added.site.header.groups[index], group, "untouched rows are the same objects"));

  // The radio group writes its own keyword, a cleared number deletes the key: both come back as the schema's values.
  const edited = { ...groups[0], source: "pages", order: undefined, key: "about" } as Record<string, unknown>;
  delete edited.order;
  const rowKeys = listRowKeys([edited]);
  const written = edit("header", DOCTOR, { groups: [edited, ...groups.slice(1)] });
  assert.deepEqual(written.site.header.groups[0], { key: "about", label: groups[0].label, order: 0, source: null });
  assert.deepEqual(listRowKeys([written.site.header.groups[0]]), rowKeys, "the rewritten row keeps its row key, so its inputs keep the focus");
  const services = edit("header", DOCTOR, { groups: [{ ...groups[0], source: "services", order: 7.9 }, ...groups.slice(1)] });
  assert.equal(services.site.header.groups[0].source, "services");
  assert.equal(services.site.header.groups[0].order, 7, "a whole number");
});

/** `content` after the header form edited row `index` of its groups as `ObjectListField` does: the row's bag with `patch` over it. */
const editGroup = (content: Content, index: number, patch: Record<string, unknown>): Content =>
  edit("header", content, { groups: content.site.header.groups.map((group, at) => (at === index ? { ...group, ...patch } : group)) });
const pagesIn = (content: Content, key: string) => content.pages.filter((page) => page.nav?.group === key).map((page) => page.slug);

test("header groups: «Σελίδα ομάδας» writes the page slug, and clearing it removes the key again", () => {
  const linked = valid(editGroup(DOCTOR, 1, { page: " /services " }));
  assert.equal(linked.site.header.groups[1].page, "services", "a leading slash and spaces are dropped");
  const cleared = valid(editGroup(linked, 1, { page: "" }));
  assert.ok(!("page" in cleared.site.header.groups[1]), "an emptied field leaves no key behind");
  assert.deepEqual(editGroup(DOCTOR, 0, {}).site.header.groups[0], DOCTOR.site.header.groups[0], "a group that never had one gets no key");
});

test("header groups: adding a group and typing its title never leaves a document the schema refuses", () => {
  // The form's own steps, one write per keystroke: «Προσθήκη: ομάδα», then the title letter by letter.
  const field = SITE_FIELD_SPECS.header.fields.find((candidate) => candidate.name === "groups");
  assert.ok(field && field.kind === "list");
  let doc = valid(edit("header", DOCTOR, { groups: [...DOCTOR.site.header.groups, structuredClone(field.newItem)] }));
  const at = doc.site.header.groups.length - 1;
  const key = doc.site.header.groups[at].key;
  assert.match(key, /^[a-z][a-z0-9-]*$/);
  let typed = "";
  for (const letter of "Υπηρεσίες") {
    typed += letter;
    doc = valid(editGroup(doc, at, { label: { el: typed, en: "" } }));
    assert.equal(doc.site.header.groups[at].key, key, `«${typed}»: the key, once given, stays`);
    assert.equal(doc.pages, DOCTOR.pages, "no page moves while a group is typed");
  }
  assert.deepEqual(doc.site.header.groups[at].label, { el: "Υπηρεσίες", en: "" });
  // A second new group beside it gets a key of its own.
  const two = valid(edit("header", doc, { groups: [...doc.site.header.groups, structuredClone(field.newItem)] }));
  assert.equal(new Set(two.site.header.groups.map((group) => group.key)).size, two.site.header.groups.length);
  assert.equal(two.site.header.groups.at(-1)?.key, "omada-2");
});

test("header groups: a new group's key is the editor's own — «omada», numbered — and never one another group holds", () => {
  // Review round 3 of wave C: `withGroupKeys` made a key from the row's title («Υπηρεσίες» → `ypiresies`), but the
  // row is keyed in the write that adds it, with its title still empty — the branch never ran in the editor, and
  // this test fed it rows (no key, a title) that the form cannot produce. The key is `omada`; it is never shown.
  const groups = DOCTOR.site.header.groups;
  const field = SITE_FIELD_SPECS.header.fields.find((candidate) => candidate.name === "groups");
  assert.ok(field && field.kind === "list");
  const fresh = () => structuredClone(field.newItem);
  const keysOf = (content: Content) => content.site.header.groups.map((group) => group.key);
  const existing = groups.map((group) => group.key);
  assert.ok(existing.includes("about") && existing.includes("services"), "the example's two groups");

  assert.deepEqual(keysOf(valid(edit("header", DOCTOR, { groups: [...groups, fresh()] }))), [...existing, "omada"]);
  assert.deepEqual(keysOf(valid(edit("header", DOCTOR, { groups: [fresh(), ...groups, fresh()] }))), ["omada", ...existing, "omada-2"]);
  const taken: Content = { ...DOCTOR, site: { ...DOCTOR.site, header: { ...DOCTOR.site.header, groups: [{ ...groups[0], key: "omada" }, { ...groups[1], key: "omada-2" }] } }, pages: DOCTOR.pages.map((page) => (page.nav ? { ...page, nav: { ...page.nav, group: null } } : page)) };
  assert.deepEqual(keysOf(valid(edit("header", taken, { groups: [...taken.site.header.groups, fresh()] }))), ["omada", "omada-2", "omada-3"]);

  // Retitling a group keeps its key, so its pages stay in it (the very same array).
  const retitled = valid(editGroup(DOCTOR, 0, { label: { el: "Το ιατρείο", en: "The practice" } }));
  assert.deepEqual(keysOf(retitled), existing);
  assert.equal(retitled.pages, DOCTOR.pages);
});

test("header groups: nothing the form can do changes a key a group has, so no edit moves another group's pages", () => {
  // Review round 1 of wave C took the key field out of the form (a key retyped through another group's key moved
  // that group's pages). Round 2: `withGroupKeys` still carried two branches for a bag that changes a key — one no
  // field, row action or caller can produce — so they went, with the test that fed such a bag by hand. What holds
  // instead is the form's whole reach: its sub-fields, a move, a removal and a new row.
  const field = SITE_FIELD_SPECS.header.fields.find((candidate) => candidate.name === "groups");
  assert.ok(field && field.kind === "list");
  assert.deepEqual(field.fields.map((sub) => sub.name), ["label", "source", "page"], "no key among what the form edits");
  const [first, second] = DOCTOR.site.header.groups;
  const inFirst = pagesIn(DOCTOR, first.key);
  const inSecond = pagesIn(DOCTOR, second.key);
  assert.ok(inFirst.length > 0 && inSecond.length > 0, "both groups of the example have pages");
  const keys = (content: Content) => content.site.header.groups.map((group) => group.key);

  // Every sub-field, to a title that is another group's own, and to that group's very key as a title.
  let doc: Content = DOCTOR;
  for (const patch of [{ label: second.label }, { label: { el: second.key, en: second.key } }, { order: 7 }, { source: "services" }, { source: null }]) {
    doc = valid(editGroup(doc, 0, patch));
    assert.deepEqual(keys(doc), [first.key, second.key], JSON.stringify(patch));
    assert.deepEqual([pagesIn(doc, first.key), pagesIn(doc, second.key)], [inFirst, inSecond], JSON.stringify(patch));
    assert.equal(doc.site.header.groups[1], second, "the other group's row is untouched");
  }
  // A move: the rows change places, each with its key and its pages.
  const moved = valid(edit("header", DOCTOR, { groups: [second, first] }));
  assert.deepEqual(keys(moved), [second.key, first.key]);
  // The menu line is renumbered to follow the list (UXF2-B4-A), but no page changes its group.
  assert.deepEqual(moved.pages.map((page) => page.nav?.group), DOCTOR.pages.map((page) => page.nav?.group));
  // A new row titled exactly like an existing group gets a key of its own and takes no page.
  const twin = valid(edit("header", DOCTOR, { groups: [first, second, { ...structuredClone(field.newItem), label: second.label }] }));
  assert.deepEqual(keys(twin).slice(0, 2), [first.key, second.key]);
  assert.ok(!keys(twin).slice(0, 2).includes(keys(twin)[2]));
  assert.deepEqual(pagesIn(twin, keys(twin)[2]), []);
  assert.equal(twin.pages, DOCTOR.pages);
});

test("header groups: a page leaves its group when the group is removed; any other edit leaves the pages alone", () => {
  const groups = DOCTOR.site.header.groups;
  const inAbout = DOCTOR.pages.filter((page) => page.nav?.group === groups[0].key).map((page) => page.slug);
  assert.ok(inAbout.length > 0, "the example has pages in its first group");

  const removed = valid(edit("header", DOCTOR, { groups: groups.slice(1) }));
  for (const slug of inAbout) assert.equal(removed.pages.find((page) => page.slug === slug)?.nav?.group, null, `${slug} becomes a top-level item`);
  assert.deepEqual(
    removed.pages.filter((page) => page.nav?.group === groups[1].key).map((page) => page.slug),
    DOCTOR.pages.filter((page) => page.nav?.group === groups[1].key).map((page) => page.slug),
    "the other group keeps its pages",
  );

  // A reorder only renumbers the menu line (UXF2-B4-A): no page changes its group.
  const reversed = edit("header", DOCTOR, { groups: [...groups].reverse() }).pages;
  assert.deepEqual(reversed.map((page) => page.nav?.group), DOCTOR.pages.map((page) => page.nav?.group));
  // A new row and an edit of anything but the key leave the pages alone (the very same array).
  assert.equal(edit("header", DOCTOR, { groups: [...groups, { key: "", label: { el: "", en: "" }, order: 0, source: null }] }).pages, DOCTOR.pages);
  assert.equal(edit("header", DOCTOR, { groups: [{ ...groups[0], order: 9 }, ...groups.slice(1)] }).pages, DOCTOR.pages);
});

test("header groups: putting a removed group back (the «Αναίρεση») gives its pages their group again (SITE-04)", () => {
  const groups = DOCTOR.site.header.groups;
  const inFirst = DOCTOR.pages.filter((page) => page.nav?.group === groups[0].key).map((page) => page.slug);
  assert.ok(inFirst.length > 0);
  const removed = edit("header", DOCTOR, { groups: groups.slice(1) });
  const restored = valid(edit("header", removed, { groups: [groups[0], ...removed.site.header.groups] }));
  assert.deepEqual(restored.pages, DOCTOR.pages, "the pages are as they were");
  // A page the owner moved to another group meanwhile is not pulled back.
  const moved = { ...removed, pages: removed.pages.map((page) => (page.slug === inFirst[0] ? { ...page, nav: { ...page.nav!, group: groups[1].key } } : page)) };
  const again = edit("header", moved, { groups: [groups[0], ...moved.site.header.groups] });
  assert.equal(again.pages.find((page) => page.slug === inFirst[0])?.nav?.group, groups[1].key);
});

test("pagesAfterGroupChange: only the pages of a group that is gone move, to the top level", () => {
  const group = (key: string) => ({ key, label: { el: key, en: "" }, order: 0, source: null });
  const page = (key: string | null) => ({ ...DOCTOR.pages[1], nav: { label: { el: "Σελίδα", en: "" }, order: 1, area: "header" as const, group: key } });
  const pages = [page("a"), page("b"), page(null)];
  const after = pagesAfterGroupChange(pages, [group("a"), group("b")], [group("b")]);
  assert.deepEqual(after.map((entry) => entry.nav?.group), [null, "b", null]);
  assert.equal(after[1], pages[1], "a page of a group that stays is the same object");
  assert.equal(pagesAfterGroupChange(pages, [group("a"), group("b")], [group("b"), group("a"), group("c")]), pages, "a reorder and a new group: the same array");
  // A key that changed is a group that is gone: nothing guesses where its pages should go.
  assert.deepEqual(pagesAfterGroupChange(pages, [group("a"), group("b")], [group("x"), group("b")]).map((entry) => entry.nav?.group), [null, "b", null]);
  // A page that names a key no group ever had is not touched.
  const stray = [page("ghost")];
  assert.equal(pagesAfterGroupChange(stray, [group("a")], []), stray);
});

test("header groups: «services as children» is offered on a doctor site, and anywhere it is already stored", () => {
  const subFields = (content: Content) => {
    const spec = SITE_FIELD_SPECS.header;
    const list = siteFields(spec, spec.select(content), content.vertical).find((field) => field.name === "groups");
    assert.ok(list && list.kind === "list");
    return list.fields.map((field) => field.name);
  };
  assert.deepEqual(subFields(DOCTOR), ["label", "source", "page"]);
  const plain: Content = { ...OTHER_VERTICAL, site: { ...OTHER_VERTICAL.site, header: { ...OTHER_VERTICAL.site.header, groups: [{ key: "team", label: { el: "Ομάδα", en: "" }, order: 1, source: null }] } } };
  assert.deepEqual(subFields(plain), ["label", "page"]);
  const stored: Content = { ...plain, site: { ...plain.site, header: { ...plain.site.header, groups: [{ ...plain.site.header.groups[0], source: "services" }] } } };
  assert.deepEqual(subFields(stored), ["label", "source", "page"], "a stored value is never hidden");
});

test("footer: «Εμφάνιση» offers «Στήλες» first and «Μεγάλο όνομα», and the schema takes only those", () => {
  const spec = SITE_FIELD_SPECS.footer;
  const field = siteFields(spec, spec.select(DOCTOR), DOCTOR.vertical).find((candidate) => candidate.name === "layout");
  assert.ok(field?.kind === "choice");
  assert.equal(field.default, "columns");
  assert.deepEqual(field.options, [
    { value: "columns", label: "Στήλες" },
    { value: "wordmark", label: "Μεγάλο όνομα" },
  ]);
  const parsed = (layout?: string) => parseContent({ ...DOCTOR, site: { ...DOCTOR.site, footer: { ...DOCTOR.site.footer, ...(layout ? { layout } : {}) } } });
  assert.ok(!("layout" in parsed().site.footer), "no key is added");
  assert.equal(parsed("wordmark").site.footer.layout, "wordmark");
  assert.throws(() => parsed("big"));
});

test("footer: «Εμφάνιση» is written only once it says «Μεγάλο όνομα» or the document already had it", () => {
  const columns = valid(edit("footer", DOCTOR, { layout: "columns" }));
  assert.ok(!("layout" in columns.site.footer));
  assert.deepEqual(columns.site.footer, valid(edit("footer", DOCTOR, {})).site.footer);
  const wordmark = valid(edit("footer", DOCTOR, { layout: "wordmark" }));
  assert.equal(wordmark.site.footer.layout, "wordmark");
  assert.equal(valid(edit("footer", wordmark, { blurb: { el: "Κείμενο", en: "" } })).site.footer.layout, "wordmark", "another edit keeps it");
  const back = valid(edit("footer", wordmark, { layout: "columns" }));
  assert.equal(back.site.footer.layout, "columns", "a stored key stays stored");
});

test("footer: the newsletter column stays absent until something is set in it, and keeps its copy when switched off", () => {
  const bare: Content = { ...DOCTOR, site: { ...DOCTOR.site, footer: { ...DOCTOR.site.footer, newsletter: null } } };
  assert.equal(edit("footer", bare, { blurb: { el: "Νέο κείμενο", en: "" } }).site.footer.newsletter, null);
  assert.deepEqual(valid(edit("footer", bare, { blurb: { el: "Νέο κείμενο", en: "" } })).site.footer.blurb, { el: "Νέο κείμενο", en: "" });

  const on = valid(edit("footer", bare, { "newsletter.enabled": true }));
  assert.deepEqual(on.site.footer.newsletter, { enabled: true, title: { el: "", en: "" }, body: { el: "", en: "" } });
  const titled = valid(edit("footer", on, { "newsletter.title": { el: "Νέα του ιατρείου", en: "" } }));
  const off = valid(edit("footer", titled, { "newsletter.enabled": false }));
  assert.deepEqual(off.site.footer.newsletter, { enabled: false, title: { el: "Νέα του ιατρείου", en: "" }, body: { el: "", en: "" } });
  assert.equal(valid(edit("footer", DOCTOR, { showLocation: false })).site.footer.showLocation, false);
  // «Εμφάνιση μητρώου»: the example turns it on; the switch writes both ways.
  assert.equal(DOCTOR.site.footer.showRegistry, true);
  assert.equal(valid(edit("footer", DOCTOR, { showRegistry: false })).site.footer.showRegistry, false);
  assert.equal(valid(edit("footer", bare, { showRegistry: true })).site.footer.showRegistry, true);
});

test("footer: the newsletter's consent line and success message are written only while they say something", () => {
  const on: Content = { ...DOCTOR, site: { ...DOCTOR.site, footer: { ...DOCTOR.site.footer, newsletter: { enabled: true, title: { el: "Νέα", en: "" }, body: { el: "", en: "" } } } } };
  const consent = { el: "Με την εγγραφή σας αποδέχεστε την", en: "By subscribing you accept the" };
  const withTexts = valid(edit("footer", on, { "newsletter.consentText": consent, "newsletter.successMessage": { el: "Ελέγξτε το email σας.", en: "" } }));
  assert.deepEqual(withTexts.site.footer.newsletter?.consentText, consent);
  assert.deepEqual(withTexts.site.footer.newsletter?.successMessage, { el: "Ελέγξτε το email σας.", en: "" });
  const emptied = valid(edit("footer", withTexts, { "newsletter.consentText": { el: "", en: "" }, "newsletter.successMessage": { el: "", en: "" } }));
  assert.deepEqual(emptied.site.footer.newsletter, { enabled: true, title: { el: "Νέα", en: "" }, body: { el: "", en: "" } }, "emptied: the keys go, as before they existed");
  const untouched = valid(edit("footer", on, { blurb: { el: "Κείμενο", en: "" } }));
  assert.ok(!("consentText" in (untouched.site.footer.newsletter ?? {})), "an older document saves as before");
});

test("UXF-39 footer: «Σε ποιες σελίδες» (newsletter.pages) is written only once it says «home-contact» or the document already had it", () => {
  const on: Content = { ...DOCTOR, site: { ...DOCTOR.site, footer: { ...DOCTOR.site.footer, newsletter: { enabled: true, title: { el: "Νέα", en: "" }, body: { el: "", en: "" } } } } };
  assert.equal(bagOf(SITE_FIELD_SPECS.footer, on)["newsletter.pages"], "all", "no value reads «all»");
  assert.ok(!("pages" in (valid(edit("footer", on, { "newsletter.pages": "all" })).site.footer.newsletter ?? {})), "«all» on a document without the key adds none");
  const limited = valid(edit("footer", on, { "newsletter.pages": "home-contact" }));
  assert.equal(limited.site.footer.newsletter?.pages, "home-contact");
  assert.equal(valid(edit("footer", limited, { blurb: { el: "Κείμενο", en: "" } })).site.footer.newsletter?.pages, "home-contact", "another edit keeps it");
  assert.equal(valid(edit("footer", limited, { "newsletter.pages": "all" })).site.footer.newsletter?.pages, "all", "set back to «all»: kept as written");
});

test("UXF-39 review (L7): the «Σε ποιες σελίδες» hint names the contact page by its address, since the footer reads the fixed /contact path", () => {
  const description = editorLabels["site.footer.newsletter.pages"]?.description ?? "";
  assert.ok(description.includes("/contact"), description);
});

test("UXF-39 mobile bar: «Κείμενο κράτησης» (bookLabel) is written only while it says something; other edits keep it", () => {
  const site = { ...DOCTOR.site };
  delete site.mobileBar;
  const bare: Content = { ...DOCTOR, site };
  const on = valid(edit("mobileBar", bare, { enabled: true }));
  assert.ok(!("bookLabel" in (on.site.mobileBar ?? {})), "an empty text writes no key");
  const label = { el: "Κλείστε ραντεβού", en: "Book an appointment" };
  const labelled = valid(edit("mobileBar", on, { bookLabel: label }));
  assert.deepEqual(labelled.site.mobileBar, { enabled: true, items: ["call", "book", "directions"], bookLabel: label });
  assert.deepEqual(valid(edit("mobileBar", labelled, { enabled: false })).site.mobileBar?.bookLabel, label, "the switch keeps it");
  assert.ok(!("bookLabel" in (valid(edit("mobileBar", labelled, { bookLabel: { el: "", en: "" } })).site.mobileBar ?? {})), "emptied: the key goes");
});

test("announcement: nothing is written until something is set; the plan-34 keys appear only when they say something", () => {
  const none: Content = { ...DOCTOR, announcement: null };
  assert.equal(SITE_FIELD_SPECS.announcement.write(none, bagOf(SITE_FIELD_SPECS.announcement, none)).announcement, null);
  assert.deepEqual(bagOf(SITE_FIELD_SPECS.announcement, none), {
    enabled: false,
    message: { el: "", en: "" },
    link: null,
    tone: "info",
    showFrom: null,
    showUntil: null,
  });

  const on = valid(edit("announcement", none, { enabled: true, message: { el: "Κλειστά 15 Αυγούστου", en: "" } }));
  assert.deepEqual(on.announcement, { enabled: true, message: { el: "Κλειστά 15 Αυγούστου", en: "" }, link: null, showUntil: null });
  assert.deepEqual(Object.keys(on.announcement ?? {}), ["enabled", "message", "link", "showUntil"], "no tone, no showFrom");
  assert.deepEqual(valid(edit("announcement", on, { tone: "info" })).announcement, on.announcement, "«Πληροφορία» is the default: still not stored");

  const warned = valid(edit("announcement", on, { tone: "warning", showFrom: "2026-10-01", showUntil: "2026-10-31", link: "/contact" }));
  assert.deepEqual(warned.announcement, {
    enabled: true,
    message: { el: "Κλειστά 15 Αυγούστου", en: "" },
    link: "/contact",
    showUntil: "2026-10-31",
    tone: "warning",
    showFrom: "2026-10-01",
  });
  // Set back: a key the document already has stays, with the value that means «nothing».
  const back = valid(edit("announcement", warned, { tone: "info", showFrom: null, showUntil: null, link: "", message: { el: "", en: "  " } }));
  assert.deepEqual(back.announcement, { enabled: true, message: null, link: null, showUntil: null, tone: "info", showFrom: null });
});

test("mobile bar: a document without the key keeps none until the bar is switched on", () => {
  const site = { ...DOCTOR.site };
  delete site.mobileBar;
  const bare: Content = { ...DOCTOR, site };
  assert.deepEqual(bagOf(SITE_FIELD_SPECS.mobileBar, bare), { enabled: false, items: ["call", "book", "directions"], bookLabel: { el: "", en: "" } });
  assert.equal(edit("mobileBar", bare, {}), bare, "the very same document");

  const on = valid(edit("mobileBar", bare, { enabled: true }));
  assert.deepEqual(on.site.mobileBar, { enabled: true, items: ["call", "book", "directions"] });
  const two = valid(edit("mobileBar", on, { items: ["call", "directions", "fax", "call"] }));
  assert.deepEqual(two.site.mobileBar, { enabled: true, items: ["call", "directions"] }, "known buttons only, each once");
  const off = valid(edit("mobileBar", two, { enabled: false }));
  assert.deepEqual(off.site.mobileBar, { enabled: false, items: ["call", "directions"] }, "the choice is kept for next time");

  // The bar draws its buttons in the stored order: an edit of the switch does not rearrange a hand-written one.
  const custom: Content = { ...DOCTOR, site: { ...DOCTOR.site, mobileBar: { enabled: true, items: ["directions", "call"] } } };
  assert.deepEqual(SITE_FIELD_SPECS.mobileBar.write(custom, bagOf(SITE_FIELD_SPECS.mobileBar, custom)), custom);
  assert.deepEqual(valid(edit("mobileBar", custom, { enabled: false })).site.mobileBar, { enabled: false, items: ["directions", "call"] });
});

test("presence: a clinic sees its own platforms, and an emptied link is null", () => {
  const names = (content: Content) => siteFields(SITE_FIELD_SPECS.presence, content.presence, content.vertical).map((field) => field.name);
  const blank = (content: Content): Content => ({
    ...content,
    presence: Object.fromEntries(Object.keys(content.presence).map((key) => [key, null])) as Content["presence"],
  });
  assert.deepEqual(names(blank(DOCTOR)), ["google", "googleMaps", "doctoranytime", "xrysosOdigos", "vrisko"]);

  const written = valid(edit("presence", blank(DOCTOR), { google: "  https://g.page/iatreio  ", vrisko: "   " }));
  assert.equal(written.presence.google, "https://g.page/iatreio", "pasted spaces are not stored");
  assert.equal(written.presence.vrisko, null);
  assert.equal(valid(edit("presence", written, { google: null })).presence.google, null);
});

test("the one list of presence platforms is the schema's seven keys, and each vertical's platforms are among them", () => {
  assert.deepEqual([...PRESENCE_PLATFORMS].sort(), Object.keys(DOCTOR.presence).sort());
  assert.equal(new Set(PRESENCE_PLATFORMS).size, PRESENCE_PLATFORMS.length);
  for (const [vertical, keys] of Object.entries(PRESENCE_KEYS_BY_VERTICAL)) {
    for (const key of keys) assert.ok(PRESENCE_PLATFORMS.includes(key), `${vertical}: ${key}`);
  }
  // The form draws one field per platform, in that one order.
  assert.deepEqual(SITE_FIELD_SPECS.presence.fields.map((field) => field.name), [...PRESENCE_PLATFORMS]);
});

test("404 page: the two texts are written as typed", () => {
  const written = valid(edit("notFound", DOCTOR, { title: { el: "Η σελίδα δεν βρέθηκε", en: "" }, body: { el: "Α\n\nΒ", en: "" } }));
  assert.deepEqual(written.site.notFound, { title: { el: "Η σελίδα δεν βρέθηκε", en: "" }, body: { el: "Α\n\nΒ", en: "" } });
});

test("redirects: a new row is what the schema holds, and a half-written one is completed", () => {
  const fresh = structuredClone(REDIRECTS_FIELD.newItem);
  const added = valid(writeRedirects(DOCTOR, [...DOCTOR.redirects, fresh]));
  assert.equal(added.redirects.at(-1), fresh);
  assert.deepEqual(fresh, { from: "", to: "", permanent: true });
  const fixed = writeRedirects(DOCTOR, [{ from: "/el/palia" }, { from: "/a", to: "/b", permanent: false, note: "x" }]);
  assert.deepEqual(fixed.redirects, [
    { from: "/el/palia", to: "", permanent: true },
    { from: "/a", to: "/b", permanent: false },
  ]);
});

test("redirects: a path is stored without the spaces around it, so what the list shows is what the host reads", () => {
  // Review round 2 of wave C: a pasted `/el/about ` was stored as typed; the list judged it trimmed, the gate and
  // the build as stored, and the host — which trims the line — redirected the live page.
  const page = DOCTOR.pages.find((candidate) => candidate.enabled && candidate.slug !== "home");
  assert.ok(page);
  const pasted = valid(writeRedirects(DOCTOR, [{ from: ` /el/${page.slug}\t`, to: " /el ", permanent: true }]));
  assert.deepEqual(pasted.redirects, [{ from: `/el/${page.slug}`, to: "/el", permanent: true }]);
  // A row already stored that way is not rewritten; a padded one a document already holds is, on the next edit of the list.
  assert.equal(writeRedirects(pasted, pasted.redirects).redirects[0], pasted.redirects[0]);
  const stored: Content = { ...DOCTOR, redirects: [{ from: "/el/palia ", to: "/el", permanent: true }] };
  assert.deepEqual(writeRedirects(stored, stored.redirects).redirects, [{ from: "/el/palia", to: "/el", permanent: true }]);
});

test("redirect warnings: a half-filled row, a path without «/», a space, and an address that is a live page or service", () => {
  const withRedirects = (redirects: Content["redirects"]): Content => ({ ...DOCTOR, redirects });
  const page = DOCTOR.pages.find((candidate) => candidate.enabled && candidate.slug !== "home");
  assert.ok(page);
  const service = DOCTOR.practice.services[0];

  assert.deepEqual(redirectWarnings(withRedirects([{ from: "/el/palia-selida", to: `/el/${page.slug}`, permanent: true }])), [], "a good row says nothing");
  assert.deepEqual(redirectWarnings(withRedirects([])), []);

  const warnings = redirectWarnings(
    withRedirects([
      { from: "", to: "/el", permanent: true },
      { from: "el/palia", to: "/el", permanent: true },
      { from: "/el/palia selida", to: "/el", permanent: true },
      { from: `/el/${page.slug}`, to: "/el", permanent: true },
      { from: "/en", to: "/el", permanent: true },
      { from: `/en/services/${service.slug}`, to: "/el", permanent: true },
    ]),
  );
  assert.equal(warnings.length, 6);
  assert.match(warnings[0], /^Ανακατεύθυνση 1: συμπληρώστε και την παλιά και τη νέα διαδρομή/);
  assert.match(warnings[1], /^Ανακατεύθυνση 2: η παλιά διαδρομή πρέπει να ξεκινά με «\/»/);
  assert.match(warnings[2], /^Ανακατεύθυνση 3: οι διαδρομές δεν πρέπει να έχουν κενά/);
  for (const index of [3, 4, 5]) assert.match(warnings[index], /είναι σελίδα του ιστότοπου που λειτουργεί — η δημοσίευση δεν θα πετύχει/, `row ${index + 1}`);
  for (const warning of warnings) assert.match(warning, /\.$/, "a full sentence");

  // Review round 4 of wave C: a new path the host refuses — no leading «/», not https:// — got no warning, and the
  // host skips such a line without a word, so the redirect did nothing.
  const NEW_PATH = /: η νέα διαδρομή πρέπει να ξεκινά με «\/», π\.χ\. \/el\/nea-selida, ή με «https:\/\/» — αλλιώς η ανακατεύθυνση δεν λειτουργεί\.$/;
  // (The host's own rule, wrangler's `validateUrl`: `^https://+<host>`, else a leading slash.)
  const refusedTargets = ["el/contact", "www.example.com", "http://example.com/x", "example.com/x", "https://", "HTTPS://example.com", "mailto:a@b.gr"];
  const taken = ["/el", "/", "/el/contact#map", "https://example.com", "https://example.com/x?y=1", "https:///example.com"];
  for (const to of refusedTargets) {
    assert.equal(redirectTargetRefused(to), true, to);
    const said = redirectWarnings(withRedirects([{ from: "/el/palia", to, permanent: true }]));
    assert.equal(said.length, 1, to);
    assert.match(said[0], NEW_PATH, to);
    assert.ok(said[0].startsWith("Ανακατεύθυνση 1: "));
  }
  for (const to of taken) {
    assert.equal(redirectTargetRefused(to), false, to);
    assert.deepEqual(redirectWarnings(withRedirects([{ from: "/el/palia", to, permanent: true }])), [], to);
  }
  // Read as the host reads it: the spaces around a pasted path are not part of it, and an empty one is the «fill in both» row.
  assert.deepEqual(redirectWarnings(withRedirects([{ from: "/el/palia", to: "  /el ", permanent: true }])), []);
  assert.equal(redirectWarnings(withRedirects([{ from: "/el/palia", to: " ", permanent: true }])).length, 1);
  assert.doesNotMatch(redirectWarnings(withRedirects([{ from: "/el/palia", to: " ", permanent: true }]))[0], NEW_PATH);
  // What the field's own description promises is what passes.
  assert.match(editorLabels["redirects.to"].description ?? "", /π\.χ\. \/el\/nea-selida, ή ένας πλήρης σύνδεσμος που ξεκινά με https:\/\/\.$/);

  // A page that is switched off is not live: its address may be redirected.
  const disabled: Content = { ...withRedirects([{ from: `/el/${page.slug}`, to: "/el", permanent: true }]), pages: DOCTOR.pages.map((p) => (p === page ? { ...p, enabled: false } : p)) };
  assert.deepEqual(redirectWarnings(disabled), []);
});

test("service note (plan 36): no key until a text is typed, and an emptied note leaves no key behind", () => {
  assert.ok(!("serviceNote" in DOCTOR.site), "the example sets no note");
  assert.deepEqual(bagOf(SITE_FIELD_SPECS.serviceNote, DOCTOR), { serviceNote: { el: "", en: "" } });
  assert.equal(edit("serviceNote", DOCTOR, {}), DOCTOR, "untouched: the very same document");
  const note = { el: "Το κείμενο είναι ενημερωτικό.", en: "" };
  const set = valid(edit("serviceNote", DOCTOR, { serviceNote: note }));
  assert.deepEqual(set.site.serviceNote, note);
  const emptied = valid(edit("serviceNote", set, { serviceNote: { el: " ", en: "" } }));
  assert.ok(!("serviceNote" in emptied.site));
  assert.deepEqual(emptied, DOCTOR);
  // A hand-written null reads as no note, and stays as it is until a text is typed.
  const nulled: Content = { ...DOCTOR, site: { ...DOCTOR.site, serviceNote: null } };
  assert.equal(edit("serviceNote", nulled, {}), nulled);
});

test("SITE-08: an enabled announcement that cannot show says why; a good, a switched-off or an absent one says nothing", () => {
  const announcement = (patch: Record<string, unknown>): Content["announcement"] => ({
    enabled: true,
    message: { el: "Κλειστά την Δευτέρα", en: "" },
    link: null,
    showUntil: null,
    ...patch,
  });
  const today = "2026-10-06";
  assert.deepEqual(announcementWarnings(announcement({}), today), []);
  assert.deepEqual(announcementWarnings(announcement({ showFrom: "2026-10-01", showUntil: "2026-12-31" }), today), []);
  assert.equal(announcementWarnings(announcement({ message: null }), today).length, 1, "no message");
  assert.equal(announcementWarnings(announcement({ message: { el: " ", en: "Closed" } }), today).length, 1, "no Greek message");
  assert.match(announcementWarnings(announcement({ showFrom: "2030-01-01", showUntil: "2020-01-01" }), today)[0], /πριν από την έναρξη/);
  assert.equal(announcementWarnings(announcement({ showFrom: "2030-01-01", showUntil: "2020-01-01" }), today).length, 1, "the loop and the past are one line");
  assert.match(announcementWarnings(announcement({ showUntil: "2020-01-01" }), today)[0], /έχει περάσει/);
  assert.deepEqual(announcementWarnings(announcement({ showUntil: today }), today), [], "through the whole last day");
  assert.deepEqual(announcementWarnings(announcement({ enabled: false, message: null, showUntil: "2020-01-01" }), today), []);
  assert.deepEqual(announcementWarnings(null, today), []);
});

test("SITE-11, SITE-12: the header button and the mobile bar warn without blocking", () => {
  assert.equal(headerWarnings({ ...DOCTOR.site.header, cta: { label: { el: "Ραντεβού", en: "" }, href: "" } }).length, 1);
  assert.deepEqual(headerWarnings({ ...DOCTOR.site.header, cta: { label: { el: "Ραντεβού", en: "" }, href: "/contact" } }), []);
  assert.deepEqual(headerWarnings({ ...DOCTOR.site.header, cta: null }), []);
  const followsLink = { ...DOCTOR.site.header, cta: { label: { el: "Ραντεβού", en: "" }, href: "" } };
  assert.deepEqual(headerWarnings(followsLink, "https://www.doctoranytime.gr/d/Pathologos/example"), [], "an empty link follows the DoctorAnytime link: the button is drawn");
  assert.equal(headerWarnings(followsLink, "  ").length, 1, "a blank profile link gives no button");
  assert.match(headerWarnings(followsLink, null)[0], /Σύνδεσμος DoctorAnytime/);
  assert.deepEqual(SITE_FIELD_SPECS.header.warnings?.(followsLink, "2026-10-06", { ...DOCTOR, presence: { ...DOCTOR.presence, doctoranytime: "https://www.doctoranytime.gr/d/x" } }), [], "the spec hands the document's link on");
  assert.equal(mobileBarWarnings({ enabled: true, items: [] }).length, 1);
  assert.deepEqual(mobileBarWarnings({ enabled: true, items: ["call"] }), []);
  assert.deepEqual(mobileBarWarnings({ enabled: false, items: [] }), []);
  assert.deepEqual(mobileBarWarnings(undefined), []);
  // An empty 404 title is not an error: the page prints the standard one (`localeNotFoundCopy`), so no warning.
  assert.equal(SITE_FIELD_SPECS.notFound.warnings, undefined);
  // The shipped example and the coverage document say nothing.
  for (const content of [DOCTOR, COVERAGE]) {
    for (const spec of SPECS) assert.deepEqual(spec.warnings?.(spec.select(content), "2026-10-06") ?? [], [], `${content.vertical} ${spec.id}`);
  }
});
