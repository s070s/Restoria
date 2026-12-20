import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement, type ReactNode } from "react";
import type { EditorContextValue, SectionCommand } from "@/app/admin/editor-context";
import {
  BLOCK_SECTION_GONE,
  droppedRow,
  handleName,
  insertName,
  outlineLabel,
  rowMenuItems,
  saveSectionAsBlock,
} from "@/app/admin/outline";
import {
  copyTitle,
  defaultNav,
  deletePageMessage,
  navFromBag,
  pageAddress,
  pageAnnouncement,
  PageDialog,
  pageInMenu,
  pageListNames,
  PageSettings,
  rejoinedNav,
  SEO_HINT_HOME,
  SEO_HINT_PAGE,
  seoFieldShown,
  seoFromBag,
} from "@/app/admin/page-settings";
import { GROUP_TITLES } from "@/app/admin/animation-labels";
import { dataItemOf, pageMenuItems, type PageActions } from "@/app/admin/tab-pages";
import { DATA_HEADING_ATTRIBUTE, DATA_SOURCE_FIELD, OWN_SETTINGS_ATTRIBUTE, sectionFocusTarget } from "./data-source";
import { editorLabels } from "./editor-labels.el";
import type { FieldSpec, SectionSpec } from "./field-spec";
import { defaultPropsFor } from "./field-spec-helpers";
import { FIELD_SPECS, specFor } from "./field-specs";
import { PAGE_FIELD_PREFIX, PAGE_FIELD_SPECS } from "./field-specs/page";
import { navGroupName, UNTITLED_GROUP_NOTE } from "./field-specs/site";
import { moveAnnouncement } from "./outline-dnd";
import { pageLabel } from "./page-labels";
import { addPage, canDuplicatePage, deletePage, duplicatePage, isSystemSlug, validateNewPageSlug } from "./page-ops";
import { parseContent, type Content } from "./schema";
import { sectionKey } from "./section-keys";
import { placeUnassigned, type Page, type SectionEntry } from "./section-ops";
import { settingsFocusTarget } from "./settings-focus";
import { resolveShareImage } from "./share-image";
import { greeklishSlug } from "./slug";
import { DOCTOR_EXAMPLE, editorHtml, fixedReaders, loadContent, parseMarkup, sourceText, type MarkupNode } from "./test-fixtures/spec-harness";
import { editorShellSource } from "./test-fixtures/editor-shell-source";
import { livePanels, type LivePanelsProps } from "./test-fixtures/live-panels";

/**
 * The Σελίδες tab (plan 34, DESIGN §4.1/§4.4/§4.5, package C1): the page list and its commands, the outline's
 * markup and menus, a dropped row, «Αποθήκευση ως κοινή ενότητα…», the page dialogs and settings, and the data form of
 * a section that shows the site's own data. Rendered on the server or called as plain functions; pointer and
 * focus behaviour needs a browser (the E2E covers it).
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

const pageOf = (content: Content, slug: string): Page => {
  const page = content.pages.find((candidate) => candidate.slug === slug);
  assert.ok(page, slug);
  return page;
};
const inline = (type: string, props: Record<string, unknown> = {}): SectionEntry => ({ type, props });
const withPage = (content: Content, page: Page): Content => ({ ...content, pages: [page, ...content.pages.filter((p) => p.slug !== page.slug)] });
const blankPage = (slug: string, sections: SectionEntry[]): Page => ({
  slug,
  enabled: true,
  seo: null,
  nav: null,
  sections,
});

/** The editor context a tab needs to render; every command is a no-op (nothing runs in a static render). */
function editor(overrides: Partial<EditorContextValue> = {}): EditorContextValue {
  return {
    host: { mode: "local", base: "/restoria/sites/a", readOnly: false, siteName: "Ιατρείο Α" },
    readOnly: false,
    setContent: () => undefined,
    select: () => undefined,
    announce: () => undefined,
    commit: () => undefined,
    dialogs: { confirm: async () => false, prompt: async () => null, typeToConfirm: async () => false },
    sectionCommand: () => undefined,
    openInsert: () => undefined,
    unassignedCommand: () => undefined,
    ...overrides,
  } as unknown as EditorContextValue;
}

/** The markup of `node` inside the editor's providers, without the hoisted `<style>` blocks (their selectors are not markup). */
function inEditor(node: ReactNode, context: EditorContextValue = editor()): string {
  const html = editorHtml(node, context);
  return html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, "");
}

/** The live panels (page tabs, outline, inspector) of `props`, without the hoisted styles: what the tests below read the page list, the outline and a section's settings in. */
function tab(props: LivePanelsProps, context?: EditorContextValue): string {
  return inEditor(livePanels(props), context);
}

const decode = (text: string) =>
  text.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

interface ButtonTag {
  attrs: Record<string, string>;
  inner: string;
  /** The accessible name: `aria-label`, else the text that is not `aria-hidden`. */
  name: string;
}

function buttons(html: string): ButtonTag[] {
  return [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => {
    const attrs = Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], decode(a[2])]));
    const text = decode(
      m[2]
        .replace(/<!-- -->/g, "")
        .replace(/<(span|svg)[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    );
    return { attrs, inner: m[2], name: attrs["aria-label"] ?? text };
  });
}

/** The outline `<ol>` of a rendered tab, and its rows. */
function outlineRows(html: string): string[] {
  const start = html.indexOf('<ol class="outline-list" data-editor-outline="">');
  assert.ok(start >= 0, "the outline is an <ol> carrying the shortcuts' outline marker");
  const list = html.slice(start, html.indexOf("</ol>", start));
  return list.split('<li class="outline-item"').slice(1);
}

const duplicates = (names: string[]) => names.filter((name, index) => names.indexOf(name) !== index);

// ---- the outline --------------------------------------------------------------------------------------------

test("the outline is an <ol>; each row holds a «+», then two sibling buttons — the ⋮⋮ handle and the row — never one inside the other", () => {
  const home = pageOf(DOCTOR, "home");
  const html = tab({ content: DOCTOR });
  const rows = outlineRows(html);
  assert.equal(rows.length, home.sections.length);
  rows.forEach((row, index) => {
    const label = outlineLabel(home.sections[index], "el", DOCTOR.blocks);
    const key = sectionKey(home.sections[index]);
    assert.ok(row.startsWith(' data-reorder-row=""><div class="outline-insert"><button'), `row ${index + 1} is a reorder row that starts with its insert point`);
    const [insert, handle, select] = buttons(row);
    assert.equal(buttons(row).length, 3, `row ${index + 1}: insert, handle, row`);
    for (const button of [insert, handle, select]) {
      assert.equal(button.attrs.type, "button");
      assert.ok(!button.inner.includes("<button"), "no button inside a button");
    }
    assert.equal(insert.name, `Προσθήκη ενότητας στη θέση ${index + 1}`);
    assert.equal(insert.name, insertName(index));
    // The handle: a menu button (the drag's alternative) that is also the drag handle, found by the section's key.
    assert.equal(handle.name, `Ενέργειες ενότητας ${index + 1}: ${label}`);
    assert.equal(handle.name, handleName(index, label));
    assert.equal(handle.attrs["aria-haspopup"], "menu");
    assert.equal(handle.attrs["aria-expanded"], "false");
    assert.equal(handle.attrs["data-section-key"], key);
    assert.ok("data-row-handle" in handle.attrs);
    assert.match(handle.attrs.style ?? "", /touch-action:none/, "a finger on the handle drags the row instead of scrolling the page");
    // The row button: its text is the position and the label; siblings, so it starts where the handle's wrapper ends.
    assert.equal(select.name, `${index + 1}. ${label}`);
    assert.equal(select.attrs.class, "outline-select");
    assert.equal(select.attrs["data-section-key"], key);
    assert.equal(select.attrs["aria-current"], undefined, "nothing is selected");
    assert.match(row, /<div class="outline-row"><div class="admin-menu-button">[\s\S]*<\/ul><\/div><button type="button" class="outline-select"/);
  });
  // After the last row, one more insert point, named for its position.
  const add = buttons(html).find((button) => "data-outline-add" in button.attrs);
  assert.ok(add);
  assert.equal(add.name, `Προσθήκη ενότητας στη θέση ${home.sections.length + 1}`);
  assert.ok(add.inner.includes("Προσθήκη ενότητας"), "the visible text is part of the name");
  // The one live region is the frame's: the tab itself has none.
  assert.doesNotMatch(html, /aria-live|role="status"|role="alert"/);
});

test("the selected row says so (aria-current), and its settings follow the outline", () => {
  const html = tab({ content: DOCTOR, selectedIndex: 0 });
  const current = buttons(html).filter((button) => button.attrs["aria-current"] === "true" && button.attrs.class === "outline-select");
  assert.equal(current.length, 1);
  assert.ok(current[0].name.startsWith("1. "));
  // Task 36-3: the header names what it edits — «Ρυθμίσεις: {ενότητα} — {σελίδα}», the section as its row words it.
  // The inspector's header names the section as its row words it, with the page as its crumb.
  const title = `<h2 class="kit-inspector-title" tabindex="-1">${current[0].name}</h2>`;
  assert.ok(html.includes(title), "the settings header, focusable from script");
  assert.ok(html.includes('<p class="kit-inspector-crumbs">Αρχική</p>'));
  assert.doesNotMatch(html, /Ρυθμίσεις σελίδας<\/h2>/);
  assert.ok(html.indexOf(title) > html.indexOf("</ol>"), "the settings come after the outline");
});

test("no two buttons of the page list and the outline share an accessible name — also with identical sections and same-named pages", () => {
  const twin = (): SectionEntry => inline("prose", { heading: { el: "Ωράριο", en: "" }, body: { el: "Κείμενο.", en: "" } });
  const page = blankPage("home", [twin(), twin(), inline("prose", {}), inline("prose", {}), { ...inline("legal"), hidden: true }]);
  const about = pageOf(DOCTOR, "about");
  const content: Content = {
    ...DOCTOR,
    pages: [page, about, { ...about, slug: "about-2" }],
    unassigned: [inline("prose", {}), inline("prose", {})],
  };
  const html = tab({ content, selectedIndex: 0 });
  const settings = html.indexOf('data-settings-panel=""');
  assert.ok(settings > 0 && html.indexOf("Χωρίς θέση</h2>") > 0 && html.indexOf("Χωρίς θέση</h2>") < settings);
  // Everything but the settings' own fields (whose names the forms' test covers).
  const named = buttons(html.slice(0, settings));
  assert.ok(named.length >= 5 * 3 + 3 * 2 + 2 + 2 * 2);
  for (const button of named) assert.ok(button.name.trim().length > 0, `a button without a name: ${button.inner}`);
  assert.deepEqual(duplicates(named.map((button) => button.name)), []);
  // The two pages that share a label are told apart by their address, in the tabs and in the active page's menu.
  assert.deepEqual(pageListNames(content.pages).slice(1), ["Ο ιατρός (/el/about)", "Ο ιατρός (/el/about-2)"]);
  assert.ok(buttons(tab({ content, slug: "about-2" })).some((button) => button.name === "Ενέργειες σελίδας: Ο ιατρός (/el/about-2)"));
  // The hidden section is badged in its row.
  assert.match(outlineRows(html)[4], /<span class="outline-badge">Κρυφή<\/span>/);
});

test("an empty page says so and offers one large «Προσθήκη ενότητας»", () => {
  const content = withPage(DOCTOR, blankPage("home", []));
  const html = tab({ content });
  assert.ok(html.includes('<p class="field-desc">Η σελίδα δεν έχει ακόμη ενότητες.</p>'));
  assert.doesNotMatch(html, /data-editor-outline/);
  const add = buttons(html).filter((button) => "data-outline-add" in button.attrs);
  assert.equal(add.length, 1);
  assert.equal(add[0].name, "Προσθήκη ενότητας");
  assert.match(add[0].attrs.class, /\bbutton-primary\b/);
});

test("a read-only site keeps the page list and the rows, and nothing that edits: no handles, no «+», no page commands", () => {
  const html = tab({ content: { ...DOCTOR, unassigned: [inline("prose")] }, selectedIndex: 0 }, editor({ readOnly: true }));
  const home = pageOf(DOCTOR, "home");
  const rows = outlineRows(html);
  assert.equal(rows.length, home.sections.length);
  for (const row of rows) {
    assert.equal(buttons(row).length, 1, "only the row button");
    assert.equal(buttons(row)[0].attrs.class, "outline-select");
  }
  assert.doesNotMatch(html, /aria-haspopup="menu"/, "no ⋮⋮ or ⋯ menus");
  assert.doesNotMatch(html, /data-outline-add|outline-insert|Νέα σελίδα/);
  assert.equal(buttons(html).filter((button) => "data-page-slug" in button.attrs).length, DOCTOR.pages.length, "the pages can still be chosen");
  // Every editing control left (the settings, «Χωρίς θέση») sits in a disabled fieldset; the section's «Κίνηση ενότητας…» is on «Εμφάνιση» now (UXF2-B4-J).
  assert.equal(html.match(/<fieldset class="editor-lock" disabled="">/g)?.length, 2);
  assert.doesNotMatch(html, /<fieldset class="editor-lock">/);
});

test("«Τοποθέτηση» places a section from «Χωρίς θέση» on any page, where asked", () => {
  const spare = inline("prose", { heading: { el: "Παλιό κείμενο", en: "" } });
  const content: Content = { ...DOCTOR, unassigned: [spare, inline("legal")] };
  for (const slug of ["home", "about", "contact"]) {
    const page = pageOf(content, slug);
    const placed = placeUnassigned(content, page, 0, 1);
    assert.ok(placed, slug);
    assert.equal(pageOf(placed, slug).sections[1], spare, "the very entry, so its key");
    assert.equal(pageOf(placed, slug).sections.length, page.sections.length + 1);
    assert.deepEqual(placed.unassigned, [content.unassigned[1]]);
    const html = tab({ content, slug });
    assert.ok(buttons(html.slice(html.indexOf("Χωρίς θέση</h2>"))).every((button) => !("disabled" in button.attrs)), slug);
  }
  assert.equal(placeUnassigned(content, pageOf(content, "home"), 7, 0), null, "no such entry");
  for (const page of content.pages) assert.ok(placeUnassigned(content, page, 0, 0), page.slug);
  // Every surface acts on any page: the section commands, the picker's insert, and «Χωρίς θέση» through its own op.
  const shell = editorShellSource();
  assert.match(shell, /function insertEntry\(at: number, entry: SectionEntry\) \{\n\s+setDialog\(null\);\n\s+if \(!activePage \|\| readOnly\) return;/);
  assert.match(shell, /const placed = placeUnassigned\(content, activePage, index, at\);\n\s+if \(!placed\) return;/);
});

/** Whether the markup at `index` sits inside a disabled `<fieldset>` (whose controls the browser switches off). */
function locked(html: string, index: number): boolean {
  const open: boolean[] = [];
  for (const tag of html.matchAll(/<fieldset\b([^>]*)>|<\/fieldset>/g)) {
    if (tag.index >= index) break;
    if (tag[0] === "</fieldset>") open.pop();
    else open.push(/\bdisabled=""/.test(tag[1]));
  }
  return open.some(Boolean);
}

test("on a read-only site a section's fields are locked, but the ways from it to where its content lives stay usable", () => {
  // Review round 2 of wave C: one disabled <fieldset> wrapped the whole settings, so «Άνοιγμα ρυθμίσεων»
  // and «Άνοιγμα κοινής ενότητας» — which change nothing — were switched off with the fields.
  const blocks = { details: { type: "contact-details", props: {}, hidden: false } };
  const page = blankPage("home", [inline("services", {}), { $ref: "details", mode: "synced", props: null }, inline("freeform", { elements: [] })]);
  const content = withPage({ ...DOCTOR, blocks }, page);
  const ways: [number, string[]][] = [
    // UXF-32: a services section names its list and offers «Επεξεργασία υπηρεσιών…» instead of the list's form; each
    // name opens that service in the site settings (review), which changes nothing in the section either.
    [0, ["Επεξεργασία υπηρεσιών…", ...DOCTOR.practice.services.map((service) => service.name.el)]],
    [1, ["Άνοιγμα κοινής ενότητας", "Άνοιγμα ρυθμίσεων"]],
    [2, []],
  ];
  for (const readOnly of [true, false]) {
    for (const [selectedIndex, names] of ways) {
      const html = tab({ content, selectedIndex }, editor({ readOnly, openSiteGroup: () => undefined }));
      const settings = html.slice(html.indexOf('data-settings-panel=""'));
      for (const name of names) {
        const at = settings.indexOf(`>${name}</button>`);
        assert.ok(at > 0, `section ${selectedIndex + 1}: «${name}» is offered`);
        assert.equal(locked(settings, at), false, `section ${selectedIndex + 1}: «${name}» is never switched off`);
      }
      const controls = [...settings.matchAll(/<(?:input|select|textarea)\b/g)];
      if (names.length > 0 && selectedIndex !== 0) assert.ok(controls.length > 0, `section ${selectedIndex + 1} draws the fields of its data`);
      for (const control of controls) assert.equal(locked(settings, control.index), readOnly, `section ${selectedIndex + 1}: a field is locked exactly on a read-only site`);
      // Every other button of the settings edits something: locked with the fields («Κλείσιμο» closes the panel).
      for (const button of settings.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)) {
        const free = names.includes(button[1]) || button[1] === "Κλείσιμο";
        if (!free) assert.equal(locked(settings, button.index), readOnly, `section ${selectedIndex + 1}: «${button[1].replace(/<[^>]+>/g, "")}»`);
      }
    }
  }
  // The fields' wrapper the focus effect searches holds the section's own fields and its data form, not the panel head.
  const html = tab({ content, selectedIndex: 0 });
  const fields = html.indexOf('data-settings-fields=""');
  assert.ok(fields > html.indexOf(">Κλείσιμο</button>") && fields < html.indexOf(`data-field-path="${DATA_SOURCE_FIELD}"`));
});

// ---- the row menu -------------------------------------------------------------------------------------------

function menuOf(page: Page, index: number, options: { saveAsBlock?: (key: string) => void; ran?: [SectionCommand, number][] } = {}) {
  return rowMenuItems({
    page,
    index,
    mac: false,
    run: (command, at) => options.ran?.push([command, at]),
    saveAsBlock: options.saveAsBlock,
  });
}

test("RS-UI-E10-b: the section row's «Διαγραφή ενότητας» and the page menu's «Διαγραφή…» are in the danger colour under their own separator", () => {
  const page = blankPage("home", [inline("doctor-hero"), inline("prose"), inline("legal")]);
  const sectionDelete = menuOf(page, 1).find((item) => item.label === "Διαγραφή ενότητας");
  assert.ok(sectionDelete?.danger === true && sectionDelete.separatorBefore === true);
  const pageDelete = pageMenuItems(DOCTOR, pageOf(DOCTOR, "about"), {
    settings: () => undefined,
    rename: async () => undefined,
    duplicate: () => undefined,
    remove: async () => undefined,
    move: () => undefined,
  }).find((item) => item.label === "Διαγραφή…");
  assert.ok(pageDelete?.danger === true && pageDelete.separatorBefore === true);
});

test("the ⋮⋮ menu is the drag's alternative: every move, both inserts, copy, hide and delete run the frame's command on that row", () => {
  const page = blankPage("home", [inline("doctor-hero"), inline("prose"), inline("legal")]);
  const ran: [SectionCommand, number][] = [];
  const items = menuOf(page, 1, { ran });
  assert.deepEqual(
    items.map((item) => item.label),
    [
      "Μετακίνηση πάνω",
      "Μετακίνηση κάτω",
      "Στην αρχή",
      "Στο τέλος",
      "Προσθήκη πάνω…",
      "Προσθήκη κάτω…",
      "Διπλότυπο ενότητας",
      "Απόκρυψη ενότητας",
      "Χωρίς κίνηση",
      "Κίνηση ενότητας…",
      "Διαγραφή ενότητας",
    ],
  );
  assert.ok(items.every((item) => !item.disabled), "a middle row can do everything");
  for (const item of items) item.onSelect();
  assert.deepEqual(ran, [
    ["move-up", 1],
    ["move-down", 1],
    ["move-start", 1],
    ["move-end", 1],
    ["insert-before", 1],
    ["insert-after", 1],
    ["duplicate", 1],
    ["toggle-hidden", 1],
    ["toggle-motion", 1],
    ["edit-animation", 1],
    ["delete", 1],
  ]);
  // The shortcuts of the commands that have one are shown and announced in ARIA key names.
  const shortcuts = Object.fromEntries(items.filter((item) => item.shortcut).map((item) => [item.label, item.shortcut]));
  assert.deepEqual(shortcuts["Μετακίνηση πάνω"], { text: "Ctrl+Shift+↑", aria: "Control+Shift+ArrowUp" });
  assert.deepEqual(shortcuts["Διπλότυπο ενότητας"], { text: "Ctrl+D", aria: "Control+D" });
  assert.deepEqual(shortcuts["Διαγραφή ενότητας"], { text: "Delete", aria: "Delete" });
  assert.deepEqual(Object.keys(shortcuts).length, 5);
});

test("the ⋮⋮ menu disables what cannot act where the row stands, and words hide/show by the row's state", () => {
  const page = blankPage("home", [inline("doctor-hero"), inline("prose"), { ...inline("legal"), hidden: true }]);
  const disabled = (index: number) => menuOf(page, index).filter((item) => item.disabled).map((item) => item.label);
  assert.deepEqual(disabled(0), ["Μετακίνηση πάνω", "Στην αρχή"]);
  assert.deepEqual(disabled(1), []);
  assert.deepEqual(disabled(2), ["Μετακίνηση κάτω", "Στο τέλος"]);
  assert.ok(menuOf(page, 2).some((item) => item.label === "Εμφάνιση ενότητας"), "a hidden row offers to show it again");
  assert.ok(!menuOf(page, 2).some((item) => item.label === "Απόκρυψη ενότητας"));
  assert.deepEqual(menuOf(page, 9), [], "no row, no menu");

  // On a Mac the shortcuts read in its own keys.
  const mac = rowMenuItems({ page, index: 1, mac: true, run: () => undefined });
  assert.deepEqual(mac.find((item) => item.label === "Διπλότυπο ενότητας")?.shortcut, { text: "⌘D", aria: "Meta+D" });
});

test("«Αποθήκευση ως κοινή ενότητα…» is always offered for a section, with no switch and no block yet, and never for a block placement (UXF2-B4-E)", () => {
  const blocks = { cta: { type: "prose", props: {}, hidden: false } };
  const page = blankPage("home", [inline("prose"), { $ref: "cta", mode: "synced", props: null }]);
  const asked: string[] = [];
  const labels = (index: number, saveAsBlock?: (key: string) => void) => menuOf(page, index, { saveAsBlock }).map((item) => item.label);
  assert.ok(!labels(0).includes("Αποθήκευση ως κοινή ενότητα…"), "not offered: the caller passes no handler");
  assert.ok(labels(0, (key) => asked.push(key)).includes("Αποθήκευση ως κοινή ενότητα…"));
  assert.ok(!labels(1, (key) => asked.push(key)).includes("Αποθήκευση ως κοινή ενότητα…"), "a block placement cannot become a block");
  menuOf(page, 0, { saveAsBlock: (key) => asked.push(key) })
    .find((item) => item.label === "Αποθήκευση ως κοινή ενότητα…")
    ?.onSelect();
  assert.deepEqual(asked, [sectionKey(page.sections[0])], "the dialog remembers the section by its key");

  // In the outline: each row's menu is handed that answer. (Review round 3 of wave C: a row's menu is built when
  // it opens, so the closed menus of a rendered outline hold no item to look for; the wiring is held instead.)
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/outline.tsx"), "utf8");
  assert.match(source, /const saveAsBlock = setBlockFor;/);
  assert.doesNotMatch(source, /offersSaveAsBlock|advanced/, "the outline no longer knows the «Για προχωρημένους» switch");
  // Audit 37, A-8: a memoised row asks for its menu through `itemsFor`, which reads the latest render's answer.
  assert.match(source, /latest\.current = \{ page, content, saveAsBlock, reorder, onChoose \};/);
  assert.match(source, /return rowMenuItems\(\{ page: now\.page, index, mac, run: sectionCommand, saveAsBlock: now\.saveAsBlock \}\);/);
  assert.match(source, /items=\{\(\) => itemsFor\(index\)\}/);
  for (const advanced of [false, true]) {
    const rows = outlineRows(tab({ content: DOCTOR, advanced })).join("");
    assert.doesNotMatch(rows, /role="menuitem"|Αποθήκευση ως κοινή ενότητα…/, "a closed row menu draws nothing");
    assert.equal(rows.split('role="menu"').length - 1, pageOf(DOCTOR, "home").sections.length, "one (empty) menu per row");
  }
});

// ---- a dropped row, and the announcement + «Αναίρεση» -------------------------------------------------------

test("a dropped row is one move of the page, announced with the same sentence as «Μετακίνηση …»", () => {
  const home = pageOf(DOCTOR, "home");
  const drop = droppedRow(DOCTOR, home, 0, 2, "el");
  assert.ok(drop);
  const moved = pageOf(drop.doc, "home");
  assert.deepEqual(
    moved.sections.map((entry) => sectionKey(entry)),
    [1, 2, 0, ...home.sections.map((_, i) => i).slice(3)].map((i) => sectionKey(home.sections[i])),
    "the row lands at the index the drop named, every section keeping its key",
  );
  assert.equal(drop.key, sectionKey(home.sections[0]));
  assert.equal(drop.text, moveAnnouncement(outlineLabel(home.sections[0], "el", DOCTOR.blocks), 0, 2));
  assert.match(drop.text, /^Η ενότητα «.+» μετακινήθηκε από τη θέση 1 στη θέση 3\.$/);
  assert.doesNotMatch(drop.text, /Ctrl|⌘/, "the sentence names no key combination");
  assert.notEqual(drop.doc, DOCTOR);
  assert.equal(drop.doc.pages.filter((page, i) => page !== DOCTOR.pages[i]).length, 1, "only that page changed");
  // A drop that moves nothing changes nothing, so nothing is announced and no undo step is made.
  assert.equal(droppedRow(DOCTOR, home, 1, 1, "el"), null);
  assert.equal(droppedRow(DOCTOR, home, 99, 0, "el"), null);
});

test("the frame's commit — a dropped row, a page command, a saved block — announces the change and offers «Αναίρεση» in the notice line", () => {
  // No DOM here to press a button, so this pins the frame's one implementation: every structural change of the
  // Σελίδες tab goes through it (`commit` of the editor context), as the section commands do (`commitPage`).
  const shell = editorShellSource().replace(/\r\n/g, "\n");
  // Plan 39 (THEME-09): commit also takes `options` (`focusUndo` for a removal whose button is gone).
  const commit = shell.match(/const commit = useCallback\(\n\s+\(doc: Content, text: string, options\?: CommitOptions\) => \{([\s\S]*?)\n\s+\},\n/);
  assert.ok(commit, "the frame defines commit(doc, text)");
  assert.match(commit[1], /if \(readOnly\) return;/);
  assert.match(commit[1], /setContentStep\(doc\);/);
  // Its own undo step (undo-stack.ts): an edit still in its 500 ms pause is settled first, so the notice's
  // «Αναίρεση» undoes the command alone, never the typing just before it (found by scripts/e2e-editor.mjs).
  const stack = readFileSync(resolve(process.cwd(), "src/app/admin/undo-stack.ts"), "utf8").replace(/\r\n/g, "\n");
  assert.match(stack, /settleBurst\(\);\n\s+setContent\(next\);\n\s+settleBurst\(\);/);
  assert.match(commit[1], /announce\(text\);/);
  assert.match(commit[1], /setNotice\(\{ kind: "info", text, action: \{ label: "Αναίρεση", run: undo \}, doc \}\);/);
  assert.match(shell, /function commitPage\(next: Page, text: string\) \{[\s\S]{0,200}?commit\(doc, text\);/, "the section commands use the same one");
  for (const file of ["src/app/admin/outline.tsx", "src/app/admin/tab-pages.tsx"]) {
    const source = readFileSync(resolve(process.cwd(), file), "utf8");
    assert.doesNotMatch(source, /setContent\(\s*(replacePage|moveSection|addPage|duplicatePage|deletePage|renamePage|saveSectionAsBlock)/, `${file}: structural changes go through commit`);
  }
});

test("the frame's active page is derived with a fallback, and the preview and the tab are handed that same page", () => {
  // The same kind of pin: an undo cannot be pressed here. `activePageOf` itself is tested in page-ops.test.ts;
  // this holds the frame to it — no second `find` that could answer «no page» while the preview shows one.
  const shell = editorShellSource();
  assert.match(shell, /const activePage = activePageOf\(content\.pages, pageTrail\);/);
  assert.match(shell, /const activePageSlug = activePage\?\.slug;/);
  assert.match(shell, /activePageSlug=\{activePageSlug\}/, "the preview shows the resolved page");
  assert.match(shell, /activePage=\{activePage\}/, "and the Σελίδες tab edits it");
  assert.doesNotMatch(shell, /content\.pages\.find\(/, "the frame looks a page up nowhere else");
  assert.match(shell, /findPageTab\(rootRef\.current, activePageSlug\)/, "the page now shown takes the keyboard when it was lost");
});

// ---- «Αποθήκευση ως κοινή ενότητα…» ---------------------------------------------------------------------------------

test("saving a section as a block puts it in the library and turns its row into a placement with the same key", () => {
  const props = { heading: { el: "Ωράριο", en: "" } };
  const section: SectionEntry = { ...inline("prose", props), hidden: true };
  const other = inline("legal");
  const content = withPage(DOCTOR, blankPage("home", [other, section]));
  const key = sectionKey(section);

  const synced = saveSectionAsBlock(content, "home", key, "orario", "synced");
  assert.ok(synced);
  assert.deepEqual(synced.blocks.orario, { type: "prose", props, hidden: false });
  const placed = pageOf(synced, "home").sections;
  assert.deepEqual(placed[1], { $ref: "orario", mode: "synced", props: null, hidden: true }, "a hidden section stays hidden");
  assert.equal(sectionKey(placed[1]), key, "the row and the selection stay where they are");
  assert.equal(placed[0], other, "untouched sections keep their objects");
  assert.doesNotThrow(() => parseContent(synced), "the result is a valid document");

  const copy = saveSectionAsBlock(content, "home", key, "orario", "copy");
  assert.deepEqual(pageOf(copy!, "home").sections[1], { $ref: "orario", mode: "copy", props, hidden: true }, "a copy keeps its own props");

  // The dialog is modal, but it still resolves its section by key on submit: gone, or a placement already ⇒ nothing saved.
  assert.equal(saveSectionAsBlock(content, "home", "no-such-key", "orario", "synced"), null);
  assert.equal(saveSectionAsBlock(content, "about-us", key, "orario", "synced"), null);
  assert.equal(saveSectionAsBlock(synced, "home", key, "again", "synced"), null);
  assert.match(BLOCK_SECTION_GONE, /^Η ενότητα δεν βρίσκεται πια στη σελίδα·/);
});

// ---- pages --------------------------------------------------------------------------------------------------

test("the page tabs: each page is a button, the active page has a ⋯ menu named for it; «+ Νέα σελίδα» follows", () => {
  const html = tab({ content: DOCTOR, slug: "about" });
  const list = html.slice(html.indexOf('<nav class="page-tabs"'), html.indexOf("</nav>"));
  const names = pageListNames(DOCTOR.pages);
  const pageButtons = buttons(list).filter((button) => "data-page-slug" in button.attrs);
  assert.deepEqual(pageButtons.map((button) => button.attrs["data-page-slug"]), DOCTOR.pages.map((page) => page.slug));
  assert.deepEqual(pageButtons.map((button) => button.name), names);
  assert.deepEqual(pageButtons.filter((button) => button.attrs["aria-current"] === "page").map((button) => button.attrs["data-page-slug"]), ["about"]);
  const menus = buttons(list).filter((button) => button.attrs["aria-haspopup"] === "menu");
  assert.deepEqual(menus.map((button) => button.name), [`Ενέργειες σελίδας: ${names[DOCTOR.pages.findIndex((page) => page.slug === "about")]}`], "one menu: the active page's");
  assert.equal(buttons(list).at(-1)?.name, "+ Νέα σελίδα");
  // A page that is switched off says so in the list.
  const off: Content = { ...DOCTOR, pages: DOCTOR.pages.map((page) => (page.slug === "gallery" ? { ...page, enabled: false } : page)) };
  assert.ok(buttons(tab({ content: off })).some((button) => button.name === "Ο χώρος (ανενεργή)"));
});

test("a page's ⋯ menu: settings, rename, copy, delete — the home page cannot be deleted, a layout-drawn page cannot be copied", () => {
  const asked: string[] = [];
  const actions: PageActions = {
    settings: (slug) => void asked.push(`settings ${slug}`),
    rename: async (slug) => void asked.push(`rename ${slug}`),
    duplicate: (slug) => void asked.push(`duplicate ${slug}`),
    remove: async (slug) => void asked.push(`remove ${slug}`),
    move: (slug, move) => void asked.push(`move ${slug} ${move}`),
  };
  const about = pageMenuItems(DOCTOR, pageOf(DOCTOR, "about"), actions);
  assert.deepEqual(about.map((item) => item.label), ["Ρυθμίσεις σελίδας…", "Μετονομασία…", "Διπλότυπο σελίδας…", "Μετακίνηση πάνω στην ομάδα", "Μετακίνηση κάτω στην ομάδα", "Διαγραφή…"]);
  // «Ο Ιατρός» is first in its group: «πάνω» has no room.
  assert.deepEqual(about.filter((item) => item.disabled).map((item) => item.label), ["Μετακίνηση πάνω στην ομάδα"]);
  for (const item of about) item.onSelect();
  assert.deepEqual(asked, ["settings about", "rename about", "duplicate about", "move about earlier", "move about later", "remove about"]);

  const disabled = (content: Content, slug: string) => pageMenuItems(content, pageOf(content, slug), actions).filter((item) => item.disabled).map((item) => item.label);
  assert.deepEqual(disabled(DOCTOR, "home"), ["Διαγραφή…"]);
  // The legal pages are as fixed as the home page, and the greyed item says why.
  for (const legal of ["privacy", "terms", "cookies"]) {
    const items = pageMenuItems(DOCTOR, pageOf(DOCTOR, legal), actions);
    assert.deepEqual(disabled(DOCTOR, legal), ["Μετακίνηση αριστερά στο μενού", "Μετακίνηση δεξιά στο μενού", "Διαγραφή…"], legal);
    const moveItems = items.filter((item) => item.label.startsWith("Μετακίνηση"));
    assert.ok(moveItems.every((item) => item.hint === "Η σελίδα δεν είναι στο μενού."), `${legal}: a page outside the header menu says so`);
    assert.ok(items.find((item) => item.label === "Διαγραφή…")?.hint, legal);
  }
  assert.equal(about.find((item) => item.label === "Διαγραφή…")?.hint, undefined);
  // A page whose every section is hidden would never be served, so its copy would not be either.
  const hiddenAbout: Content = {
    ...DOCTOR,
    pages: DOCTOR.pages.map((page) => (page.slug === "about" ? { ...page, sections: page.sections.map((entry) => ({ ...entry, hidden: true })) } : page)),
  };
  assert.equal(canDuplicatePage(hiddenAbout, "about"), false);
  // A page whose sections are all hidden is not served, so the menu does not draw it: no move either (review R1).
  assert.deepEqual(disabled(hiddenAbout, "about"), ["Διπλότυπο σελίδας…", "Μετακίνηση αριστερά στο μενού", "Μετακίνηση δεξιά στο μενού"]);
  assert.ok(
    pageMenuItems(hiddenAbout, pageOf(hiddenAbout, "about"), actions).filter((item) => item.label.startsWith("Μετακίνηση")).every((item) => item.hint === "Η σελίδα δεν είναι στο μενού."),
  );
  // UXF2-B4-B: «Αρχική» is always first and has no move items; a top-level page moves left and right.
  const labelsOf = (slug: string) => pageMenuItems(DOCTOR, pageOf(DOCTOR, slug), actions).map((item) => item.label);
  assert.ok(!labelsOf("home").some((label) => label.startsWith("Μετακίνηση")), "no move items for home");
  assert.deepEqual(labelsOf("contact").filter((label) => label.startsWith("Μετακίνηση")), ["Μετακίνηση αριστερά στο μενού", "Μετακίνηση δεξιά στο μενού"]);
  assert.deepEqual(disabled(DOCTOR, "contact"), ["Μετακίνηση δεξιά στο μενού"], "the last page cannot go further right");
});

test("a new page: the address is derived live from the Greek title, checked, and the page joins the document through the page ops", () => {
  const title = "Συχνές ερωτήσεις";
  const slug = greeklishSlug(title);
  assert.equal(slug, "syxnes-erotiseis");
  assert.equal(pageAddress(slug), "/el/syxnes-erotiseis");
  assert.equal(pageAddress("home"), "/el");
  assert.equal(validateNewPageSlug(DOCTOR, slug), null);
  const added = addPage(DOCTOR, { slug, title });
  const page = pageOf(added, slug);
  assert.equal(added.pages.at(-1), page, "appended to the page list");
  assert.deepEqual(page.nav?.label, { el: title, en: "" });
  assert.equal(page.sections.length, 1);
  assert.doesNotThrow(() => parseContent(added));
  assert.equal(pageAnnouncement("added", title), "Η σελίδα «Συχνές ερωτήσεις» δημιουργήθηκε.");
  // A title whose address is taken is refused with a full sentence, shown inline by the dialog.
  assert.equal(greeklishSlug("About"), "about");
  assert.equal(validateNewPageSlug(DOCTOR, "about"), "Υπάρχει ήδη σελίδα με αυτή τη διεύθυνση.");
  assert.equal(addPage(DOCTOR, { slug: "about", title: "About" }), DOCTOR, "and the ops change nothing");
});

test("the new-page dialog asks only for the title: the address line, «Αλλαγή», the warning that it cannot change, «Δημιουργία»", () => {
  const html = inEditor(createElement(PageDialog, { content: DOCTOR, request: { kind: "add" }, onSubmit: () => undefined, onClose: () => undefined }));
  assert.match(html, /<dialog [^>]*aria-labelledby="[^"]+"[^>]*aria-describedby="[^"]+"/);
  assert.match(html, /<h2 [^>]*>Νέα σελίδα<\/h2>/);
  assert.match(html, /<label for="([^"]+)" class="admin-dialog-label">Τίτλος σελίδας<span class="required-mark" aria-hidden="true"> \*<\/span><span class="visually-hidden"> Υποχρεωτικό<\/span><\/label><input id="\1" aria-required="true" class="admin-dialog-input field-size-l" autoComplete="off" data-autofocus="" value=""\/>/);
  assert.ok(html.includes("Διεύθυνση σελίδας: <code>/el/…</code>"), "no title yet, no address yet");
  assert.ok(html.includes("Η διεύθυνση δεν μπορεί να αλλάξει αργότερα."));
  assert.doesNotMatch(html, /admin-dialog-error/, "nothing is wrong before anything is typed");
  const names = buttons(html).map((button) => button.name);
  assert.deepEqual(names, ["Κλείσιμο", "Αλλαγή διεύθυνσης σελίδας", "Άκυρο", "Δημιουργία"]); // UXF2-B7-22: the name carries the object
  assert.ok("disabled" in buttons(html)[3].attrs || /disabled=""/.test(html.slice(html.lastIndexOf("<button"))), "no title, nothing to create");
  // AUD-01-c-002: the greyed button says why, through the hint under the title that it is described by.
  const hint = html.match(/<p id="([^"]+)" class="admin-dialog-hint">Γράψτε τον τίτλο της σελίδας\.<\/p>/);
  assert.ok(hint, "the empty dialog says the title is missing");
  assert.ok(html.slice(html.lastIndexOf("<button")).includes(`aria-describedby="${hint[1]}"`), "the button is described by the hint");
});

test("a copy of a page: the dialog starts from «… (διπλότυπο)» with its address shown, and the ops place the copy after the original", () => {
  assert.equal(copyTitle("Ο Ιατρός"), "Ο Ιατρός (διπλότυπο)");
  assert.equal(copyTitle("/landing"), "landing (διπλότυπο)", "a page outside the menu is listed by its address");
  const html = inEditor(
    createElement(PageDialog, {
      content: DOCTOR,
      request: { kind: "duplicate", slug: "about", label: "Ο Ιατρός" },
      onSubmit: () => undefined,
      onClose: () => undefined,
    }),
  );
  assert.match(html, /<h2 [^>]*>Διπλότυπο σελίδας<\/h2>/);
  assert.ok(html.includes('value="Ο Ιατρός (διπλότυπο)"'));
  assert.ok(html.includes("Διεύθυνση σελίδας: <code>/el/o-iatros-diplotypo</code>"), "the address follows the title");
  assert.doesNotMatch(html, /admin-dialog-error/);

  const title = copyTitle("Ο Ιατρός");
  const slug = greeklishSlug(title);
  const copied = duplicatePage(DOCTOR, "about", slug, title);
  const index = copied.pages.findIndex((page) => page.slug === "about");
  assert.equal(copied.pages[index + 1].slug, slug, "right after the original");
  assert.deepEqual(copied.pages[index + 1].nav?.label, { el: title, en: "" });
  assert.equal(copied.pages[index + 1].sections.length, pageOf(DOCTOR, "about").sections.length);
  assert.doesNotThrow(() => parseContent(copied));
  assert.equal(pageAnnouncement("duplicated", "Ο Ιατρός", title), "Δημιουργήθηκε διπλότυπο της σελίδας «Ο Ιατρός»: «Ο Ιατρός (διπλότυπο)».");
});

test("deleting a page: the confirmation says what goes with it and that «Αναίρεση» brings it back; the home page stays", () => {
  assert.equal(
    deletePageMessage("Ο Χώρος", 1),
    "Η σελίδα «Ο Χώρος» θα διαγραφεί μαζί με την ενότητά της. Όσο ο επεξεργαστής μένει ανοιχτός, μπορείτε να την επαναφέρετε με «Αναίρεση».",
  );
  assert.ok(deletePageMessage("Επικοινωνία", 4).startsWith("Η σελίδα «Επικοινωνία» θα διαγραφεί μαζί με τις 4 ενότητές της."));
  assert.ok(deletePageMessage("Κενή", 0).startsWith("Η σελίδα «Κενή» θα διαγραφεί. "));
  const without = deletePage(DOCTOR, "gallery");
  assert.ok(!without.pages.some((page) => page.slug === "gallery"));
  assert.equal(without.pages.length, DOCTOR.pages.length - 1);
  assert.doesNotThrow(() => parseContent(without));
  assert.equal(deletePage(DOCTOR, "home"), DOCTOR);
  assert.equal(pageAnnouncement("deleted", "Ο Χώρος"), "Η σελίδα «Ο Χώρος» διαγράφηκε.");
  assert.equal(pageAnnouncement("renamed", "Ο Χώρος", "Το ιατρείο"), "Η σελίδα «Ο Χώρος» μετονομάστηκε σε «Το ιατρείο».");
});

test("deleting a page whose address «Νέα σελίδα» never takes says that it does not come back, and how to switch it off instead", () => {
  // Review round 4 of wave C: a page at an address «Νέα σελίδα» refuses could be deleted with the ordinary question,
  // and once the undo history was gone nothing in the editor could make a page at that address again. Today that
  // address is the blog's (a hand-edited document may hold such a page).
  const withBlogPage: Content = { ...DOCTOR, pages: [...DOCTOR.pages, blankPage("blog", [inline("prose")])] };
  // The rule is the very one «Νέα σελίδα» refuses the address by.
  const without = deletePage(withBlogPage, "blog");
  assert.notEqual(without, withBlogPage);
  assert.equal(validateNewPageSlug(without, "blog"), "Η διεύθυνση /el/blog ανήκει σε σελίδα του συστήματος· διαλέξτε άλλη.");
  assert.equal(addPage(without, { slug: "blog", title: "Ξανά" }), without);
  // A page that can be made again gets the plain question: every page of the clinic, and any other free address.
  for (const page of DOCTOR.pages) assert.equal(isSystemSlug(page.slug), false, page.slug);
  for (const slug of ["team", "prices", "insurance", "reviews", "faq"]) assert.equal(isSystemSlug(slug), false, slug);
  assert.equal(isSystemSlug("blog"), true);

  const plain = deletePageMessage("Μενού", 1);
  const message = deletePageMessage("Μενού", 1, true);
  assert.ok(message.startsWith(`${plain} `), "the plain question first");
  assert.equal(
    message.slice(plain.length + 1),
    "Μετά δεν επαναφέρεται: η σελίδα αυτή έχει σταθερή διάταξη και δεν δημιουργείται ξανά με το «Νέα σελίδα». Αν θέλετε μόνο να μην εμφανίζεται στον ιστότοπο, απενεργοποιήστε το «Ενεργή σελίδα» στις ρυθμίσεις της.",
  );
  assert.equal(editorLabels["pages.enabled"].label, "Ενεργή σελίδα", "the switch the sentence names");
  assert.match(sourceText("src/app/admin/tab-pages.tsx"), /message: deletePageMessage\(nameOf\(slug\), page\.sections\.length, isSystemSlug\(slug\)\),/);
});

// ---- page settings ------------------------------------------------------------------------------------------

/** Every label path a spec field can be drawn under: the path itself, or a bilingual field's two leaves. */
function labelPaths(prefix: string, field: FieldSpec): string[] {
  const path = `${prefix}.${field.name}`;
  return field.kind === "text" && field.localized ? [`${path}.el`, `${path}.en`] : [path];
}

test("every page field spec is a labelled schema leaf, so the panel never shows a raw key", () => {
  const groups = Object.keys(PAGE_FIELD_SPECS) as (keyof typeof PAGE_FIELD_SPECS)[];
  assert.deepEqual(groups, ["page", "nav", "seo"]);
  for (const group of groups) {
    for (const field of PAGE_FIELD_SPECS[group] as readonly FieldSpec[]) {
      assert.equal(field.label, undefined, `${group}.${field.name}: the label lives in editor-labels`);
      for (const path of labelPaths(PAGE_FIELD_PREFIX[group], field)) {
        assert.ok(Object.hasOwn(editorLabels, path), `${path} has a Greek label`);
        assert.ok(editorLabels[path].label.trim().length > 0);
      }
    }
  }
  // The two menu fields the panel draws itself are labelled leaves too.
  for (const path of ["pages.nav.group", "pages.nav.order"]) assert.ok(Object.hasOwn(editorLabels, path), path);
});

test("«Ρυθμίσεις σελίδας»: the switch, the menu entry, search and sharing, and the behaviours — all under Greek labels", () => {
  // The inspector shows page settings through its store, which a static render never reads: the form is drawn itself.
  const settings = inEditor(createElement(PageSettings, { page: pageOf(DOCTOR, "about"), content: DOCTOR }), editor());
  assert.match(sourceText("src/app/admin/panels/section-inspector.tsx"), /<InspectorFrame title="Ρυθμίσεις σελίδας" crumbs=\{\[pageSettingsSubject\(pageLabel\(activePage\)\)\]\}/);
  assert.ok(settings.includes("στη διεύθυνση /el/about."));
  for (const legend of ["Μενού", "Google και κοινοποίηση"]) assert.ok(settings.includes(`<legend>${legend}</legend>`), legend);
  for (const path of [
    "pages.enabled",
    "pages.nav.label.el",
    "pages.nav.area",
    "pages.nav.group",
    "pages.nav.order",
    "pages.seo.title.el",
    "pages.seo.description.el",
  ]) {
    assert.ok(settings.includes(`>${editorLabels[path].label}<`), `${path}: «${editorLabels[path].label}»`);
  }
  // Not the share image: the site has one, set on the home page (the test below). This list named it until review round 2.
  assert.ok(!settings.includes(`>${editorLabels["pages.seo.ogImage"].label}<`));
  assert.ok(settings.includes("Εμφάνιση στο μενού"));
  // UXF2-B4-B: the menu number sits in a closed «Για προχωρημένους» (the ⋯ menu moves pages).
  assert.match(settings, /<details class="admin-details"><summary>Για προχωρημένους<\/summary>[\s\S]*Σειρά μενού[\s\S]*<\/details>/);
  assert.doesNotMatch(settings, /<details[^>]*\sopen/, "closed");
  assert.doesNotMatch(settings, />pages\.[a-z.]+</i, "no raw path as a label");
  // The group chooser offers the site's own menu groups, by their Greek names, and shows the page's.
  assert.match(settings, /<option value="">Καμία ομάδα \(κύριο στοιχείο του μενού\)<\/option>/);
  assert.match(settings, /<option value="about" selected="">Γνωρίστε μας<\/option>/);
  // The stored SEO title is what the field shows.
  const seoTitle = pageOf(DOCTOR, "about").seo?.title.el;
  assert.ok(seoTitle && settings.includes(`value="${seoTitle.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`));
});

test("«Εικόνα κοινοποίησης» is offered exactly where the site reads it — the home page — and each page's hint says where the image comes from", () => {
  // Review round 2 of wave C: the field was drawn on every page, but the site has one share image
  // (`resolveShareImage`: the home page's), so a photo chosen on any other page showed as set and was never used.
  // The form is held to the renderer: a page gets the field exactly when its value changes the share card.
  const card = (content: Content) => resolveShareImage(fixedReaders(content), "el")?.url ?? null;
  const chosen = "content/media/share-card-test.jpg";
  const withImage = (slug: string): Content => ({
    ...DOCTOR,
    pages: DOCTOR.pages.map((page) =>
      page.slug === slug ? { ...page, seo: { title: { el: "", en: "" }, description: { el: "", en: "" }, ...page.seo, ogImage: chosen } } : page,
    ),
  });
  const label = `>${editorLabels["pages.seo.ogImage"].label}<`;
  assert.ok(DOCTOR.pages.length > 3);
  for (const page of DOCTOR.pages) {
    const used = card(withImage(page.slug)) !== card(DOCTOR);
    assert.equal(used, page.slug === "home", `${page.slug}: only the home page's image reaches the share card`);
    assert.equal(seoFieldShown(page.slug, "ogImage"), used, page.slug);
    const html = inEditor(createElement(PageSettings, { page, content: DOCTOR }));
    assert.equal(html.includes(label), used, `${page.slug}: the field`);
    assert.ok(html.includes(used ? SEO_HINT_HOME.short : SEO_HINT_PAGE), `${page.slug}: the hint`);
    assert.ok(!html.includes(used ? SEO_HINT_PAGE : SEO_HINT_HOME.short));
    // The title and the description are per page, everywhere.
    for (const name of ["title", "description"]) assert.ok(seoFieldShown(page.slug, name));
    assert.ok(html.includes(`>${editorLabels["pages.seo.title.el"].label}<`));
  }
  // The wording: one image for the whole site, set on the home page; the fallback is the logo unless it is an SVG.
  assert.match(editorLabels["pages.seo.ogImage"].description, /μία για όλο τον ιστότοπο/);
  assert.match(SEO_HINT_HOME.short, /ισχύει για όλες τις σελίδες του ιστότοπου/);
  assert.doesNotMatch(SEO_HINT_HOME.short, /svg/, "the .svg detail is behind «Περισσότερα»");
  assert.match(SEO_HINT_HOME.more ?? "", /το λογότυπο και, όταν αυτό λείπει ή είναι αρχείο \.svg, ο σύνδεσμος εμφανίζεται χωρίς εικόνα\.$/);
  assert.match(SEO_HINT_PAGE, /στις ρυθμίσεις της αρχικής σελίδας\.$/);
  assert.doesNotMatch(SEO_HINT_PAGE, /λογότυπο/, "an empty field of another page falls back to the home page's card, not to the logo");
  // The fallback the home hint states is the renderer's: an SVG logo (the example's) is skipped: no share image.
  const bare: Content = { ...DOCTOR, pages: DOCTOR.pages.map((page) => (page.slug === "home" && page.seo ? { ...page, seo: { ...page.seo, ogImage: null } } : page)) };
  assert.match(DOCTOR.identity.logo ?? "", /\.svg$/);
  assert.equal(card(bare), null);
  // A value another page already stores is kept by an edit of its other fields (a hidden field's value stays in the bag).
  assert.equal(seoFromBag({ title: { el: "Τίτλος", en: "" }, ogImage: chosen })?.ogImage, chosen);
});

test("the home page's settings: always on, its menu entry is its label alone; a footer page has no menu group", () => {
  const home = inEditor(createElement(PageSettings, { page: pageOf(DOCTOR, "home"), content: DOCTOR }));
  assert.ok(home.includes("Η αρχική σελίδα είναι πάντα ενεργή."));
  assert.ok(!home.includes(`>${editorLabels["pages.enabled"].label}<`));
  assert.ok(home.includes(`>${editorLabels["pages.nav.label.el"].label}<`));
  for (const path of ["pages.nav.area", "pages.nav.group", "pages.nav.order"]) assert.ok(!home.includes(`>${editorLabels[path].label}<`), path);
  assert.ok(!home.includes("Εμφάνιση στο μενού"));

  const privacy = inEditor(createElement(PageSettings, { page: pageOf(DOCTOR, "privacy"), content: DOCTOR }));
  assert.ok(privacy.includes(`>${editorLabels["pages.nav.area"].label}<`));
  assert.ok(privacy.includes("Οι νομικές σελίδες είναι πάντα ενεργές."), "a legal page is locked on, as the home page is");
  assert.ok(!privacy.includes(`>${editorLabels["pages.enabled"].label}<`));
  assert.ok(!privacy.includes(`>${editorLabels["pages.nav.group"].label}<`), "only a header page can sit in a menu group");

  // A page outside the menu shows the switch alone, unticked.
  const outside = inEditor(createElement(PageSettings, { page: { ...pageOf(DOCTOR, "gallery"), nav: null }, content: DOCTOR }));
  assert.ok(outside.includes("Εμφάνιση στο μενού"));
  assert.ok(!outside.includes(`>${editorLabels["pages.nav.label.el"].label}<`));
});

test("a menu group without a Greek title is offered by its place, never its key, and its page is told why the menu leaves it out", () => {
  // Review round 3 of wave C: the menu drops a group with no Greek title, and its pages with it (`buildHeaderNav`);
  // the page's settings listed such a group under its internal key (`omada`) and said nothing.
  const groups = DOCTOR.site.header.groups;
  const page = DOCTOR.pages.find((candidate) => candidate.nav?.group === groups[0].key);
  assert.ok(page?.nav, "the example has a page in its first group");
  const untitled: Content = {
    ...DOCTOR,
    site: { ...DOCTOR.site, header: { ...DOCTOR.site.header, groups: [{ ...groups[0], label: { el: " ", en: "About" } }, ...groups.slice(1)] } },
  };
  assert.equal(navGroupName(groups[0], 0), groups[0].label.el);
  assert.equal(navGroupName(untitled.site.header.groups[0], 0), "Ομάδα μενού 1 (χωρίς τίτλο: δεν εμφανίζεται)");
  // The rule the sentence states is the menu's own.
  const menu = (content: Content) => fixedReaders(content).getNav("el").header.flatMap((item) => (item.type === "group" ? item.children.map((child) => child.label) : [item.label]));
  assert.ok(menu(DOCTOR).includes(page.nav.label.el) && !menu(untitled).includes(page.nav.label.el), "the page leaves the menu with its untitled group");

  const html = inEditor(createElement(PageSettings, { page, content: untitled }));
  assert.ok(html.includes(`<option value="${groups[0].key}" selected="">Ομάδα μενού 1 (χωρίς τίτλο: δεν εμφανίζεται)</option>`), html.match(/<option[^>]*>[^<]*<\/option>/g)?.join("\n"));
  assert.doesNotMatch(html, new RegExp(`>${groups[0].key}</option>`));
  assert.ok(decode(html).includes(`<p class="field-desc" data-untitled-group="">${UNTITLED_GROUP_NOTE}</p>`));
  // A page of another group, and the same page once the group has its title, are told nothing.
  const other = DOCTOR.pages.find((candidate) => candidate.nav?.group === groups[1].key) ?? { ...page, nav: { ...page.nav, group: null } };
  assert.doesNotMatch(inEditor(createElement(PageSettings, { page: other, content: untitled })), /data-untitled-group/);
  assert.doesNotMatch(inEditor(createElement(PageSettings, { page, content: DOCTOR })), /data-untitled-group/);
  // The forms say both rules where the groups are made: the title's description, and the list's for a removal.
  assert.match(editorLabels["site.header.groups.label.el"].description, /χωρίς ελληνικό τίτλο δεν εμφανίζεται στο μενού, ούτε οι σελίδες της\.$/);
  assert.match(editorLabels["site.header.groups"].description, /Αν αφαιρέσετε μια ομάδα, οι σελίδες της μένουν στο μενού ως κύρια στοιχεία του\. Η σειρά της λίστας είναι η σειρά των ομάδων στο μενού\.$/);
});

test("the page bags: an emptied SEO stores nothing; a menu entry keeps the schema's rules", () => {
  assert.equal(seoFromBag({}), null);
  assert.equal(seoFromBag({ title: { el: "  ", en: "" }, description: { el: "", en: "" }, ogImage: "" }), null);
  assert.deepEqual(seoFromBag({ title: { el: "Τίτλος", en: "" } }), {
    title: { el: "Τίτλος", en: "" },
    description: { el: "", en: "" },
    ogImage: null,
  });
  assert.deepEqual(seoFromBag({ ogImage: "content/media/og-el.png" })?.ogImage, "content/media/og-el.png");

  const groups = ["about", "services"];
  const nav = { label: { el: "Ο Χώρος", en: "" }, order: 2, area: "header" as const, group: "about" };
  assert.deepEqual(navFromBag("gallery", nav, { ...nav }, groups), nav);
  assert.deepEqual(navFromBag("gallery", nav, { ...nav, area: "legal" }, groups), { ...nav, area: "legal", group: null }, "the footer's legal row has no groups");
  assert.deepEqual(navFromBag("gallery", nav, { ...nav, group: "gone" }, groups).group, null, "an unknown group is no group");
  assert.deepEqual(navFromBag("gallery", nav, { ...nav, group: "" }, groups).group, null);
  assert.deepEqual(navFromBag("home", nav, { ...nav }, groups).group, null, "the home page is never grouped");
  assert.deepEqual(navFromBag("gallery", nav, { ...nav, order: 5 }, groups).order, 5);
  assert.deepEqual(navFromBag("gallery", nav, { ...nav, order: "x" }, groups).order, 2, "a missing order keeps the current one");

  // Joining the menu: named as the list names the page, last in the header (the home page first).
  const landing = blankPage("landing", []);
  const joined = defaultNav(DOCTOR, landing);
  assert.deepEqual(joined.label, { el: "landing", en: "" });
  assert.equal(joined.area, "header");
  assert.equal(joined.group, null);
  assert.ok(joined.order > Math.max(...DOCTOR.pages.flatMap((page) => (page.nav?.area === "header" && !page.nav.group ? [page.nav.order] : []))));
  assert.equal(defaultNav(DOCTOR, blankPage("home", [])).order, 0);
  assert.doesNotThrow(() => parseContent({ ...DOCTOR, pages: [...DOCTOR.pages, { ...landing, nav: joined, sections: [inline("prose")] }] }));
});

test("«Εμφάνιση στο μενού» switched off and on again gives the page its own menu entry back, not one made from its address", () => {
  // Review round 1 of wave C: the switch wrote `nav: null` and, switched on again, a default entry — the page's name was gone.
  const gallery = pageOf(DOCTOR, "gallery");
  const entry = gallery.nav;
  assert.ok(entry && entry.group !== null, "the example's gallery page is in a menu group");
  const out = { ...gallery, nav: null };
  assert.deepEqual(rejoinedNav(DOCTOR, out, entry), entry, "its name, order, area and group");
  // Its group was deleted while it was out of the menu: it rejoins as a top-level item, which the schema accepts.
  const ungrouped: Content = { ...DOCTOR, site: { ...DOCTOR.site, header: { ...DOCTOR.site.header, groups: [] } } };
  assert.deepEqual(rejoinedNav(ungrouped, out, entry), { ...entry, group: null });
  // Nothing remembered (the panel was opened on a page already outside the menu): the default entry.
  assert.deepEqual(rejoinedNav(DOCTOR, out, null), defaultNav(DOCTOR, out));

  // The remembered entry is on the page (`navLeft`), so it survives a reload (AUD-01-c-001, AUD-01-m-001).
  const off = pageInMenu(DOCTOR, gallery, false);
  assert.equal(off.nav, null);
  assert.deepEqual(off.navLeft, entry, "off keeps the entry on the page");
  const doc: Content = { ...DOCTOR, pages: DOCTOR.pages.map((page) => (page.slug === gallery.slug ? off : page)) };
  const reloaded = parseContent(JSON.parse(JSON.stringify(doc)));
  const reloadedOff = pageOf(reloaded, gallery.slug);
  assert.equal(pageLabel(reloadedOff), entry.label.el, "a page outside the menu is listed by its own name");
  const on = pageInMenu(reloaded, reloadedOff, true);
  assert.deepEqual(on.nav, entry, "its name, order, area and group after a reload");
  assert.equal("navLeft" in on, false, "no navLeft key left once it is in the menu");
  assert.equal(pageInMenu(DOCTOR, gallery, true), gallery, "a page in the menu keeps its entry");
  assert.equal("navLeft" in pageInMenu(DOCTOR, gallery, true), false);
  // Nothing remembered: a legal page rejoins the footer's legal row, not the header.
  const privacy = pageOf(DOCTOR, "privacy");
  const privacyOff = pageInMenu(DOCTOR, privacy, false);
  const bare = { ...privacyOff };
  delete bare.navLeft;
  assert.equal(pageInMenu(DOCTOR, bare, true).nav?.area, "legal");
  assert.deepEqual(pageInMenu(DOCTOR, privacyOff, true).nav, privacy.nav);
  // The example document has no navLeft anywhere.
  assert.equal(JSON.stringify(DOCTOR).includes("navLeft"), false);
  // A copy of a page switched out of the menu does not carry the remembered entry.
  const copied = duplicatePage({ ...DOCTOR, pages: DOCTOR.pages.map((page) => (page.slug === gallery.slug ? off : page)) }, gallery.slug, "kopia", "Κόπια");
  assert.equal("navLeft" in pageOf(copied, "kopia"), false);
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/page-settings.tsx"), "utf8");
  assert.match(source, /update\(\(current, doc\) => pageInMenu\(doc, current, on\)\)/);
  assert.doesNotMatch(source, /useState<Nav/, "no copy of it in the panel's own state");
});

test("a page's title has one name: «Τίτλος σελίδας» in the dialogs, in its settings and in the rename question", () => {
  // Review round 2 of wave C: the dialogs asked for the «Τίτλος σελίδας», the settings showed it as «Ετικέτα στο
  // μενού», and the rename question of a page outside the menu called it the page's «όνομα».
  for (const path of ["pages.nav.label.el", "pages.nav.label.en"]) assert.match(editorLabels[path].label, /^Τίτλος σελίδας$/, path);
  assert.match(editorLabels["pages.nav.label.el"].description, /^Ο τίτλος της σελίδας: /);
  const source = (file: string) => readFileSync(resolve(process.cwd(), file), "utf8");
  const tabSource = source("src/app/admin/tab-pages.tsx");
  assert.match(tabSource, /label: "Τίτλος σελίδας",/, "«Μετονομασία…»");
  assert.match(tabSource, /δεν έχει δικό της τίτλο\. Για να της δώσετε έναν, ενεργοποιήστε πρώτα το «Εμφάνιση στο μενού»/);
  for (const file of ["src/app/admin/tab-pages.tsx", "src/app/admin/page-settings.tsx"]) {
    assert.doesNotMatch(source(file).replace(/^\s*(\/\/|\*).*$/gm, ""), /δικό της όνομα|Ετικέτα στο μενού|Όνομα σελίδας/, file);
  }
  const settings = inEditor(createElement(PageSettings, { page: pageOf(DOCTOR, "about"), content: DOCTOR }));
  assert.ok(settings.includes(">Τίτλος σελίδας<"));
  assert.ok(settings.includes(">Τίτλος στο Google<"), "beside the title search engines show");
});

test("from a selected row a second Enter leads into its settings, and the outline says so", () => {
  // Review round 1 of wave C: from a row to its settings a keyboard user had to Tab through every following row's
  // «+», handle and button. No DOM here to press Enter, so the wiring is pinned and the hint read from the markup.
  const html = tab({ content: DOCTOR });
  assert.ok(html.includes("Με το πληκτρολόγιο, το Enter σε μια ενότητα ανοίγει τις ρυθμίσεις της."));
  const source = (file: string) => readFileSync(resolve(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");
  assert.match(source("src/app/admin/outline.tsx"), /onClick=\{\(event\) => onChoose\(key, current, event\.detail === 0\)\}/, "a click without a pointer press is the keyboard");
  assert.match(source("src/app/admin/panels/outline-popover.tsx"), /select\(keyboard \? \{ key, focus: true, scroll: true \} : \{ key, scroll: true \}\);/);
  assert.ok(!tab({ content: DOCTOR }, editor({ readOnly: true })).includes("ανοίγει τις ρυθμίσεις της"), "a read-only site has no hint about editing");
});

// ---- the data form of a section that shows the site's own data ----------------------------------------------

/** The data form's own heading (`data-source-form.tsx`): it can take the focus, for a pick that names no row of the data. */
const DATA_HEADING = `<h3 class="field-subgroup-title" tabindex="-1" ${DATA_HEADING_ATTRIBUTE}="">Κοινά δεδομένα ιστότοπου</h3>`;

test("a section whose content is the site's data gets that data's form in its settings; any other section does not", () => {
  const withData = Object.values(FIELD_SPECS).filter((spec): spec is SectionSpec & { data: NonNullable<SectionSpec["data"]> } => spec.data !== undefined);
  assert.ok(withData.some((spec) => spec.type === "contact-details"), "contact-details shows the site's contact details");
  for (const spec of withData) {
    const content = withPage(DOCTOR, blankPage("home", [inline(spec.type, defaultPropsFor(spec))]));
    const html = tab({ content, selectedIndex: 0 });
    const settings = html.slice(html.indexOf('data-settings-panel=""'));
    assert.equal(settings.split(DATA_HEADING).length - 1, 1, `${spec.type}: the form's own heading, once — nothing is wrapped around it`);
    assert.ok(!settings.includes("Κοινά στοιχεία του ιστότοπου"), `${spec.type}: no second heading for the same form`);
    assert.match(settings, new RegExp(`data-field-path="\\${DATA_SOURCE_FIELD}"[^>]*data-source="${spec.data.source}"`), `${spec.type}: the form of «${spec.data.source}»`);
    // After the section's own note and fields — each of them, by its own marker: the first `data-field-path` of a
    // field's name is the section's own widget only while the data form (whose sub-forms may reuse the name) comes
    // later. (This used to compare against the start of the spec editor, which a form drawn in its middle passed.)
    const form = settings.indexOf(`data-field-path="${DATA_SOURCE_FIELD}"`);
    const own = spec.fields.map((field) => settings.indexOf(`data-field-path="${field.name}"`));
    if (spec.fields.length > 0) assert.ok(own.some((at) => at >= 0), `${spec.type}: its own fields are drawn`);
    assert.ok(own.every((at) => at < form), `${spec.type}: the data form comes after every field of the section itself`);
    const note = settings.indexOf(spec.data.note.replace(/&/g, "&amp;"));
    assert.ok(note >= 0 && note < form, `${spec.type}: and after its note`);
    assert.ok(settings.lastIndexOf("</fieldset>", form) > Math.max(...own, note), `${spec.type}: outside the lock of the section's own fields`);
  }
  // In the example document too: the contact page's first section.
  const contact = tab({ content: DOCTOR, slug: "contact", selectedIndex: 0 });
  assert.ok(contact.includes(`data-field-path="${DATA_SOURCE_FIELD}"`));
  // A section that keeps its content in its own props has no data form.
  const hero = tab({ content: DOCTOR, selectedIndex: 0 });
  assert.equal(specFor("doctor-hero")?.data, undefined);
  assert.ok(!hero.includes(`data-field-path="${DATA_SOURCE_FIELD}"`));
  assert.ok(!hero.includes(DATA_HEADING));
  // A shared block of such a type shows the form under its note.
  const blocks = { details: { type: "contact-details", props: {}, hidden: false } };
  const synced = withPage({ ...DOCTOR, blocks }, blankPage("home", [{ $ref: "details", mode: "synced", props: null }]));
  const placement = tab({ content: synced, selectedIndex: 0 });
  assert.ok(placement.includes("Άνοιγμα κοινής ενότητας"));
  assert.ok(placement.includes(`data-field-path="${DATA_SOURCE_FIELD}"`));
});

test("a pick on an item of the site's data names that row of the data form; a pick on the section's own field does not", () => {
  const data: SectionSpec = {
    type: "services",
    fields: [{ name: "title", kind: "text", localized: true, label: "Τίτλος", description: "—" }],
    defaults: {},
    data: { note: "Οι υπηρεσίες είναι κοινές για όλο τον ιστότοπο.", source: "services" },
  };
  assert.equal(dataItemOf(data, { item: 2 }), 2, "the third card");
  assert.equal(dataItemOf(data, { field: "services.image", item: 0 }), 0, "a field that is not the section's own");
  assert.equal(dataItemOf(data, { field: "title", item: 1 }), undefined, "the section's own field wins");
  assert.equal(dataItemOf(data, { field: "title" }), undefined);
  assert.equal(dataItemOf(data, {}), undefined);
  assert.equal(dataItemOf(data, null), undefined);
  assert.equal(dataItemOf({ ...data, data: undefined }, { item: 2 }), undefined, "a section without outside data");
  assert.equal(dataItemOf(undefined, { item: 2 }), undefined);
  assert.equal(DATA_SOURCE_FIELD, "$data");
});

/**
 * The settings of section `selectedIndex` of the home page as the tab draws them, read back as elements: the area
 * the focus effect searches (`[data-settings-fields]`), the section's own part and its data form.
 */
function settingsOf(content: Content, selectedIndex: number) {
  const root = parseMarkup(tab({ content, selectedIndex }, editor({ openSiteGroup: () => undefined })));
  const fields = root.querySelector("[data-settings-fields]");
  assert.ok(fields, "the settings' fields");
  /** The text of the `<label>` of a control. */
  const labelOf = (control: MarkupNode | null): string => (control?.attrs.id ? (root.querySelector(`label[for="${control.attrs.id}"]`)?.text ?? "") : "");
  return { fields, own: fields.querySelector(`[${OWN_SETTINGS_ATTRIBUTE}]`), form: fields.querySelector(`[data-field-path="${DATA_SOURCE_FIELD}"]`), labelOf };
}

test("a focus request that names no row of the site's data never lands in the data form: a synced block, a field-less section, a review card", () => {
  // Review round 4 of wave C: the request was resolved over the whole settings area, data form included, and both
  // resolvers fell back to the area's first input. So wherever the section's own part had no input — or the
  // clicked item no row — the keyboard landed on the first field of the site's shared data: the first service's
  // address identifier, the switch that withdraws the rating, the site's phone.
  const withData = Object.values(FIELD_SPECS).filter((spec) => spec.data !== undefined);
  const placement = (type: string, props: Record<string, unknown> = {}) =>
    withPage({ ...DOCTOR, blocks: { koino: { type, props, hidden: false } } }, blankPage("home", [{ $ref: "koino", mode: "synced", props: null }]));

  // (a) A synced placement draws a note, its button and the data form. The button takes the keyboard.
  for (const spec of withData) {
    const { fields, own, form } = settingsOf(placement(spec.type, defaultPropsFor(spec)), 0);
    assert.ok(own && form && !own.contains(form), `${spec.type}: the data form is outside the section's own part`);
    for (const request of [{}, { field: spec.fields[0]?.name ?? "title" }]) {
      const target = sectionFocusTarget(fields, request, dataItemOf(spec, request));
      assert.equal(target?.tag, "button", `${spec.type}: ${JSON.stringify(request)}`);
      assert.equal(target?.text, "Άνοιγμα κοινής ενότητας", spec.type);
    }
    // What used to be asked: the whole area's first control, which is a field of the shared data (not every
    // form has one on a document that lacks the data, hence the guard).
    const old = settingsFocusTarget(fields, {});
    if (old?.tag !== "button") assert.ok(form.contains(old), `${spec.type}: the area's first control is the data form's`);
  }
  const services = settingsOf(placement("services"), 0);
  // UXF-32: the services form is no longer in the section's settings, so no service field (the first was the address
  // identifier) can take the keyboard by default.
  assert.doesNotMatch(services.labelOf(settingsFocusTarget(services.fields, {})), /^Διεύθυνση σελίδας/);
  // A click on the second card lands on that service's name in the section's own list: a button (UXF-32 review),
  // so one more press opens that service's row in the site settings.
  const row = sectionFocusTarget(services.fields, { item: 1 }, dataItemOf(specFor("services"), { item: 1 }));
  assert.equal(row?.attrs["data-item-index"], "1");
  assert.equal(row?.tag, "button");
  assert.equal(row?.text, DOCTOR.practice.services[1].name.el);
  assert.ok(services.form?.contains(row ?? null));

  // (b) A section with no field of its own (its note alone) and the contact form under it: nothing of its own
  // takes the keyboard, so the panel focuses its heading — not the site's phone.
  const booking = settingsOf(withPage(DOCTOR, blankPage("home", [inline("cal-booking")])), 0);
  assert.ok(booking.own && booking.form, "the note, then the contact form");
  assert.equal(booking.own.querySelector("input, textarea, select, button"), null);
  assert.equal(sectionFocusTarget(booking.fields, {}, undefined), null);
  const phone = settingsFocusTarget(booking.fields, {});
  assert.equal(phone?.attrs.type, "tel", "the field the keyboard used to land in");
  assert.ok(booking.form.contains(phone));
  assert.match(sourceText("src/app/admin/tab-pages.tsx"), /target = \(readOnly \? null : wanted\) \?\? settings\.querySelector<HTMLElement>\("h2"\);/);

  // (c) A review card of the example's own home page names a slide, and the rating has no rows: the data form's
  // heading takes the keyboard — not «Εμφάνιση βαθμολογίας», the form's first control.
  const home = pageOf(DOCTOR, "home");
  const strip = home.sections.findIndex((entry) => "type" in entry && entry.type === "reviews-strip");
  assert.ok(strip >= 0, "the example's home page has a reviews strip");
  const reviews = settingsOf(DOCTOR, strip);
  const card = { item: 1 };
  assert.equal(dataItemOf(specFor("reviews-strip"), card), 1);
  const heading = sectionFocusTarget(reviews.fields, card, 1);
  assert.equal(heading?.tag, "h3");
  assert.equal(heading?.text, "Κοινά δεδομένα ιστότοπου");
  assert.equal(heading?.attrs.tabindex, "-1", "focusable by script, not a tab stop");
  assert.ok(Object.hasOwn(heading?.attrs ?? {}, DATA_HEADING_ATTRIBUTE));
  assert.equal(reviews.form?.querySelector("input, textarea, select")?.attrs.type, "checkbox", "the switch the keyboard used to land on");
  // The strip's own heading is the section's own field: its input, in the section's own part.
  const title = sectionFocusTarget(reviews.fields, { field: "title" }, dataItemOf(specFor("reviews-strip"), { field: "title" }));
  assert.equal(title?.tag, "input");
  assert.ok(reviews.own?.contains(title ?? null) && !reviews.form?.contains(title ?? null));

  // An inline section with fields of its own: an insert or a second Enter lands on its first own field, and
  // «Επεξεργασία στοιχείων» — the one request that asks for the data form — on the form's first control.
  const inlineServices = settingsOf(withPage(DOCTOR, blankPage("home", [inline("services", defaultPropsFor(specFor("services")!))])), 0);
  const first = sectionFocusTarget(inlineServices.fields, {}, undefined);
  assert.ok(first && inlineServices.own?.contains(first) && !inlineServices.form?.contains(first));
  const data = sectionFocusTarget(inlineServices.fields, { field: DATA_SOURCE_FIELD }, undefined);
  assert.ok(data && inlineServices.form?.contains(data));
  // UXF-32: the form's first control is now the first service's name, a button into its row, not its address identifier.
  assert.equal(data.text, DOCTOR.practice.services[0].name.el);
  assert.equal(data.tag, "button");
  // A freeform section's elements editor is its own part too.
  const freeform = settingsOf(withPage(DOCTOR, blankPage("home", [inline("freeform", { elements: [] })])), 0);
  assert.ok(freeform.own && freeform.form === null);
  assert.ok(freeform.own.contains(sectionFocusTarget(freeform.fields, {}, undefined)));
});

test("a shared services section's panel counts what the site shows: the block's limit, or a copy's own (UXF-32 review)", () => {
  const blocks = { svc: { type: "services", props: { limit: 1 }, hidden: false } };
  const total = DOCTOR.practice.services.length;
  assert.ok(total >= 2, "the example has services to cut");
  const shownBy = (entry: SectionEntry) => tab({ content: withPage({ ...DOCTOR, blocks }, blankPage("home", [entry])), selectedIndex: 0 }, editor({ openSiteGroup: () => undefined }));
  assert.ok(shownBy({ $ref: "svc", mode: "synced", props: null }).includes(`Εμφανίζονται οι πρώτες 1 από τις ${total} υπηρεσίες.`), "a synced placement shows the block's limit");
  assert.ok(shownBy({ $ref: "svc", mode: "copy", props: { limit: 2 } }).includes(`Εμφανίζονται όλες οι ${total} υπηρεσίες.`), "a copy's own props win (2 of ${total})");
  assert.ok(shownBy(inline("services", { limit: 1 })).includes(`Εμφανίζονται οι πρώτες 1 από τις ${total} υπηρεσίες.`), "an inline section's own limit");
});

// ---- «Χωρίς θέση» and the picker's cards --------------------------------------------------------------------

test("«Χωρίς θέση» lists the sections of no page, each with «Τοποθέτηση» and «Διαγραφή» named for its row", () => {
  assert.doesNotMatch(tab({ content: DOCTOR }), /Χωρίς θέση/, "nothing unassigned, no list");
  const content: Content = { ...DOCTOR, unassigned: [inline("prose", { heading: { el: "Παλιό κείμενο", en: "" } }), inline("legal")] };
  const html = tab({ content });
  const list = html.slice(html.indexOf("Χωρίς θέση</h2>"));
  assert.deepEqual(
    buttons(list).map((button) => button.name),
    [
      "Τοποθέτηση: 1. Ελεύθερο κείμενο — Παλιό κείμενο",
      "Διαγραφή: 1. Ελεύθερο κείμενο — Παλιό κείμενο",
      "Τοποθέτηση: 2. Νομικό κείμενο",
      "Διαγραφή: 2. Νομικό κείμενο",
    ],
  );
  assert.ok(buttons(list).every((button) => button.inner === "Τοποθέτηση" || button.inner === "Διαγραφή"));
});

test("navFromBag writes inFooter only while true, for a header page, and never for home or the legal row", () => {
  const nav = { label: { el: "Πολυμέσα", en: "" }, order: 4, area: "header" as const, group: null };
  assert.deepEqual(navFromBag("media", nav, { ...nav, inFooter: true }, []), { ...nav, inFooter: true });
  assert.ok(!("inFooter" in navFromBag("media", nav, { ...nav, inFooter: false }, [])), "false drops the key");
  assert.ok(!("inFooter" in navFromBag("media", nav, { ...nav }, [])));
  assert.ok(!("inFooter" in navFromBag("media", nav, { ...nav, inFooter: true, area: "legal" }, [])));
  assert.ok(!("inFooter" in navFromBag("home", nav, { ...nav, inFooter: true }, [])));
});

test("UXF2-B4-J: the section's animation is drawn under «Εμφάνιση» (the look pane), not under «Περιεχόμενο»; «Κίνηση ενότητας…» opens that pane; the group is «Είσοδος»", () => {
  const home = pageOf(DOCTOR, "home");
  const index = home.sections.findIndex((entry) => "type" in entry);
  assert.ok(index >= 0);
  const key = sectionKey(home.sections[index]);
  const animationField = 'data-field-path="animation"';
  const onContent = tab({ content: DOCTOR, selectedIndex: index });
  assert.ok(!onContent.includes(animationField), "not on the content pane");
  const asked = tab({ content: DOCTOR, selectedIndex: index, focusRequest: { kind: "field", key, field: "animation", nonce: 7 } });
  assert.ok(asked.includes(animationField), "the command's request lands on the look pane, which draws it");
  assert.equal(GROUP_TITLES.enter, "Είσοδος");
});
