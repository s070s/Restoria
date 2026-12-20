import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { finderSource } from "@/app/admin/finder-settings";
import type { SiteCommands } from "@/app/admin/host";
import { SETTINGS_CARDS } from "@/app/admin/panels";
import { editorMenus, flattenMenus, preferenceItems, publishMenuItems, withPreferenceItems, type EditorMenuFacts } from "@/app/admin/shell/editor-menus";
import { pageMenuItems, type PageActions } from "@/app/admin/tab-pages";
import { editorMenuFacts } from "@/lib/test-fixtures/editor-menu-facts";
import { buildEditorCommands, menuCommandId } from "@/app/admin/shell/palette-commands";
import { BLANK_QUERY_GROUP_ORDER, findCommands, groupCommands, type PaletteCommand } from "@/lib/command-search";
import { isCut } from "@/lib/test-fixtures/command-search";
import { sectionKey } from "@/lib/section-keys";
import { parseContent, type Content } from "@/lib/schema";

/**
 * The command search's registry (plan 62 Phase 5, `shell/palette-commands.ts`): one list built from what the screen
 * shows — every item of «Περισσότερα», every card of «Ρυθμίσεις ιστότοπου», every page and section — so nothing is
 * reachable by the menu alone or by search alone.
 */

const DOCTOR: Content = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));

const COMMANDS: SiteCommands = {
  newSite: () => undefined,
  openSite: () => undefined,
  duplicateSite: () => undefined,
  renameSite: async () => null,
  deleteSite: () => undefined,
  close: () => undefined,
  publishing: [
    { label: "Δημοσίευση", publishes: true, onSelect: () => undefined },
    { label: "Κατάσταση δημοσίευσης", onSelect: () => undefined },
  ],
};

/** Facts with the dashboard's commands and the host's publishing items, as the control plane gives them. */
function facts(overrides: Partial<EditorMenuFacts> = {}): EditorMenuFacts {
  return editorMenuFacts({ commands: COMMANDS, advanced: true, ...overrides });
}

/** The two actions the screen shows as buttons of its own, as `editor-shell.tsx` passes them. */
const SCREEN_ACTIONS: PaletteCommand[] = [
  { id: "outline", group: "actions", label: "Ενότητες", run: () => undefined },
  { id: "site-settings", group: "actions", label: "Ρυθμίσεις ιστότοπου", run: () => undefined },
];

function commandsFor(menuFacts: EditorMenuFacts, opened: string[] = [], went: string[] = [], actions: PaletteCommand[] = []) {
  return buildEditorCommands({
    menus: editorMenus(menuFacts),
    actions,
    cards: SETTINGS_CARDS,
    openCard: (id) => opened.push(id),
    places: finderSource(DOCTOR, "home", "el"),
    goTo: (target) => went.push(target.kind),
  });
}

test("every item of «Περισσότερα» has a command search entry, with its shortcut and its disabled state", () => {
  for (const isPhone of [false, true]) {
    const menuFacts = facts({ isPhone });
    const commands = commandsFor(menuFacts);
    const ids = new Set(commands.map((command) => command.id));
    for (const menu of editorMenus(menuFacts)) {
      for (const item of menu.items) {
        const entry = commands.find((command) => command.id === menuCommandId(menu.label, item.id ?? item.label));
        assert.ok(entry, `«${menu.label} → ${item.label}» has no entry (phone: ${isPhone})`);
        assert.equal(entry.label, item.label);
        assert.equal(entry.group, "actions");
        assert.equal(entry.disabled, item.disabled);
        assert.equal(entry.shortcut, item.shortcut?.text);
      }
    }
    assert.equal(ids.size, commands.length, "every entry has its own id");
  }
});

test("the search runs the menu's own command and keeps a disabled one disabled", () => {
  let saved = 0;
  const commands = commandsFor(facts({ onSave: () => (saved += 1), canUndo: false }));
  commands.find((command) => command.id === menuCommandId("Ιστότοπος", "Αποθήκευση"))?.run();
  assert.equal(saved, 1);
  assert.equal(commands.find((command) => command.id === menuCommandId("Επεξεργασία", "Αναίρεση"))?.disabled, true);
  const blocked = commandsFor(facts({ publishBlocked: true }));
  assert.equal(blocked.find((command) => command.id === menuCommandId("Ιστότοπος", "Δημοσίευση"))?.disabled, true, "a blocked publish is said disabled");
});

test("every settings card, page and section has an entry that opens it", () => {
  const opened: string[] = [];
  const went: string[] = [];
  const commands = commandsFor(facts(), opened, went);
  for (const card of SETTINGS_CARDS) {
    const entry = commands.find((command) => command.id === `card:${card.id}`);
    assert.ok(entry, `card «${card.label}»`);
    assert.equal(entry.group, "settings");
    entry.run();
  }
  assert.deepEqual(opened, SETTINGS_CARDS.map((card) => card.id));
  for (const page of DOCTOR.pages) {
    assert.ok(commands.some((command) => command.id === `page:${page.slug}` && command.group === "pages"), `page ${page.slug}`);
    for (const entry of page.sections) {
      assert.ok(commands.some((command) => command.id === `section:${page.slug}:${sectionKey(entry)}` && command.group === "sections"), `a section of ${page.slug}`);
    }
  }
  commands.find((command) => command.group === "pages")?.run();
  commands.find((command) => command.group === "sections")?.run();
  assert.deepEqual(went, ["page", "section"]);
  assert.ok(commands.some((command) => command.group === "settings" && command.id.startsWith("setting:")), "single settings are found too");
});

test("RS-UI-E10-b: «Μεταφορά ιστότοπου στον κάδο…» is the last item of «Ιστότοπος», in the danger colour under its own separator", () => {
  const items = flattenMenus(editorMenus(facts()));
  const at = items.findIndex((item) => item.label === "Μεταφορά ιστότοπου στον κάδο…");
  assert.ok(at > 0, "the site's delete item is in the menu");
  assert.ok(items[at].danger === true && items[at].separatorBefore === true);
  const nextHeading = items.findIndex((item, index) => index > at && item.heading);
  assert.ok(nextHeading === -1 || nextHeading === at + 1, "nothing of the «Ιστότοπος» group follows it");
});

test("«Περισσότερα» shows its groups under headings, no stray separator, and leaves out what has a control on screen", () => {
  const menus = editorMenus(facts());
  const items = flattenMenus(menus);
  assert.equal(items[0].separatorBefore ?? false, false, "no separator first");
  assert.deepEqual(items.filter((item) => item.heading).map((item) => item.heading), ["Ιστότοπος", "Προβολή", "Βοήθεια"]);
  // A group that is left empty («Επεξεργασία»: every command has a control) is skipped; the others start with a separator.
  for (const item of items.filter((candidate) => candidate.heading && candidate !== items[0])) assert.equal(item.separatorBefore, true, item.heading);
  const labels = items.map((item) => item.label);
  for (const left of ["Αναίρεση", "Επανάληψη", "Προσθήκη ενότητας…", "Διπλότυπο ενότητας", "Μετακίνηση πάνω", "Διαγραφή ενότητας", "Υπολογιστής", "Αναζήτηση…", "Κατάσταση δημοσίευσης"]) {
    assert.ok(!labels.includes(left), `«${left}» has a control of its own`);
  }
  assert.ok(labels.includes("Τυχαία παραλλαγή ιστότοπου…") && labels.includes("Συντομεύσεις πληκτρολογίου…"), "what has no control stays");
  // Ctrl K still lists every command of every group.
  const ids = new Set(commandsFor(facts()).map((command) => command.id));
  for (const menu of menus) for (const item of menu.items) assert.ok(ids.has(menuCommandId(menu.label, item.id ?? item.label)), item.label);
});

test("the publish button's menu holds the host's other publishing commands, held back like the button", () => {
  const items = publishMenuItems(facts());
  assert.deepEqual(items.map((item) => item.label), COMMANDS.publishing?.filter((item) => item.publishes !== true).map((item) => item.label));
  assert.ok(items.length > 0 && !items.some((item) => item.label === "Δημοσίευση"));
});

test("a held-back publishing item says why in the command search too (UXF-22)", () => {
  const reason = "Χρειάζεται πρώτη δημοσίευση";
  const withReason: SiteCommands = { ...COMMANDS, publishing: [...(COMMANDS.publishing ?? []), { label: "Επαναφορά έκδοσης…", hint: reason, disabled: true, onSelect: () => undefined }] };
  // The publishing items are `paletteOnly` (not in `flattenMenus`): the command search lists them from the menus.
  const found = editorMenus(facts({ commands: withReason })).flatMap((menu) => menu.items).find((item) => item.label === "Επαναφορά έκδοσης…");
  assert.equal(found?.disabled, true);
  assert.equal(found?.hint, reason);
});

// V3-3: the empty search lists where to go and what to do first; every typed result says where it lives.
test("V3-3: the empty search starts with the pages, the active page's sections and the enabled actions", () => {
  const commands = commandsFor(facts({ canUndo: false }), [], [], SCREEN_ACTIONS);
  const found = findCommands(commands, "", null);
  assert.equal(isCut(found), false);
  assert.ok(found.commands.every((command) => !command.disabled), "no disabled command on the start list");
  const groups = groupCommands(found.commands, BLANK_QUERY_GROUP_ORDER).map((entry) => entry.group);
  assert.deepEqual(groups, ["pages", "sections", "actions"]);
  const homeSections = DOCTOR.pages.find((page) => page.slug === "home")?.sections ?? [];
  const listedSections = found.commands.filter((command) => command.group === "sections");
  assert.equal(listedSections.length, homeSections.length, "only the active page's sections");
  assert.ok(listedSections.every((command) => command.id.startsWith("section:home:")));
  const actionIds = found.commands.filter((command) => command.group === "actions").map((command) => command.id);
  assert.deepEqual(actionIds.slice(0, 2), ["outline", "site-settings"], "the two screen actions come first");
});

test("V3-3: the search no longer lists itself («Αναζήτηση…»)", () => {
  assert.ok(!commandsFor(facts()).some((command) => command.label === "Αναζήτηση…"));
});

test("V3-3: a typed disabled command is still found, with its reason", () => {
  const found = findCommands(commandsFor(facts({ canUndo: false })), "επανάληψη", null).commands;
  assert.ok(found.some((command) => command.label === "Επανάληψη" && command.disabled));
});

test("V3-3: every single-setting entry says where it is, and a section of another page names its page", () => {
  const commands = commandsFor(facts());
  const settingEntries = commands.filter((command) => command.id.startsWith("setting:") || command.id.startsWith("page-setting:"));
  assert.ok(settingEntries.length > 0);
  for (const entry of settingEntries) assert.ok(entry.hint && entry.hint.trim() !== "", `«${entry.label}» (${entry.id}) has no hint`);
  const pageEntry = commands.find((command) => command.id.startsWith("page-setting:"));
  assert.match(pageEntry?.hint ?? "", /^Σελίδα «.+»$/);
  const places = finderSource(DOCTOR, "home", "el");
  const otherPage = places.pages.find((page) => page.slug !== "home" && page.sections.length > 0);
  assert.ok(otherPage, "the example has a second page with sections");
  const other = commands.find((command) => command.id === `section:${otherPage.slug}:${otherPage.sections[0].key}`);
  assert.equal(other?.hint, otherPage.name);
  const active = commands.find((command) => command.id.startsWith("section:home:"));
  assert.equal(active?.hint, undefined, "the active page's own sections need no place");
});

/** The entries `editor-shell.tsx` adds to the menus' own: the switches, the open page's menu and «Νέα σελίδα». */
function screenCommands(went: string[] = []): PaletteCommand[] {
  const never = () => undefined;
  const actions: PageActions = { settings: never, rename: async () => undefined, duplicate: never, remove: async () => undefined, move: never };
  const home = DOCTOR.pages.find((page) => page.slug === "home");
  assert.ok(home, "the example has a home page");
  const preferences = preferenceItems({ uiLanguage: "el", setUiLanguage: never, darkTheme: false, toggleTheme: never });
  return buildEditorCommands({
    menus: [...withPreferenceItems(editorMenus(facts()), preferences), { label: "Σελίδα", items: pageMenuItems(DOCTOR, home, actions) }],
    actions: [...SCREEN_ACTIONS, { id: "new-page", group: "actions", label: "Νέα σελίδα", run: never }],
    cards: SETTINGS_CARDS,
    openCard: never,
    places: finderSource(DOCTOR, "home", "el"),
    goTo: (target) => went.push(target.kind === "setting" ? target.field : target.kind),
  });
}

test("AUD-09-e-002: the words an Owner types for fonts, holidays, photos, a new page and the dark theme each find an entry", () => {
  const commands = screenCommands();
  for (const query of ["γραμματοσειρά", "διακοπές", "εικόνες", "νέα σελίδα", "σκούρο"]) {
    assert.ok(findCommands(commands, query, null).commands.length > 0, `«${query}» finds nothing`);
  }
});

test("AUD-09-e-002: «Κλειστό για διακοπές» leads to the closures block, and the home page's «Διαγραφή…» is disabled with its reason", () => {
  const went: string[] = [];
  const commands = screenCommands(went);
  const closures = findCommands(commands, "κλειστό για διακοπές", null).commands.find((command) => command.label === "Κλειστό για διακοπές");
  assert.ok(closures, "the closures entry is found");
  closures.run();
  assert.deepEqual(went, ["contact.closures"]);
  const remove = commands.find((command) => command.id === menuCommandId("Σελίδα", "Διαγραφή…"));
  assert.equal(remove?.disabled, true);
  assert.ok(remove?.hint && remove.hint.trim() !== "", "the reason is said");
});
