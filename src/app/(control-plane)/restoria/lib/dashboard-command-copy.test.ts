import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMAND_SHORTCUT_TEXT, dashboardCommands, FROM_FILE_COMMAND_HINT, isCommandShortcut, siteStateText } from "./dashboard-command-copy";
import { BLANK_OR_EXAMPLE_HINT, NEW_CLIENT_HINT } from "./dashboard-copy";
import { BLANK_QUERY_GROUP_ORDER, findCommands, groupCommands } from "@/lib/command-search";
import { isCut } from "@/lib/test-fixtures/command-search";
import { quickstartCommands, TEMPLATE_COMMAND_HINT, TEMPLATE_COMMAND_LABEL } from "./quickstart-copy";

/** The dashboard's command field (plan 62 Phase 5, D1): the header's commands and every site, and Ctrl K. */

test("the search holds the header's commands once each, then every site, which opens its editor", () => {
  const ran: string[] = [];
  const actions = [
    { id: "client", label: "Νέος πελάτης…", hint: "Ένας ιατρός", onSelect: () => ran.push("client") },
    { id: "client-menu", label: "Νέος πελάτης…", onSelect: () => ran.push("again") },
    { id: "upgradeAll", label: "Αναβάθμιση όλων…", disabled: true, onSelect: () => ran.push("upgrade") },
  ];
  const commands = dashboardCommands(actions, [{ slug: "dr-a", displayName: "Ιατρείο Α" }], (slug) => ran.push(`open ${slug}`));
  assert.deepEqual(
    commands.map((command) => [command.group, command.label]),
    [
      ["actions", "Νέος πελάτης…"],
      ["actions", "Αναβάθμιση όλων…"],
      ["sites", "Ιατρείο Α"],
    ],
  );
  assert.deepEqual(commands[0].keywords, ["Ένας ιατρός"], "the menu's hint is searched too");
  assert.equal(commands[1].disabled, true);
  assert.deepEqual(commands[2].keywords, ["dr-a"], "a site is found by its folder name too");
  commands[0].run();
  commands[2].run();
  assert.deepEqual(ran, ["client", "open dr-a"]);
});

// V3-3 review: the empty box (the start list) shares the editor's engine; the dashboard's must still list its sites.
test("V3-3: with the box empty the search lists the enabled commands, then every site", () => {
  const actions = [
    { id: "client", label: "Νέος πελάτης…", onSelect: () => {} },
    { id: "upgradeAll", label: "Αναβάθμιση όλων…", disabled: true, hint: "Κανένας ιστότοπος για αναβάθμιση.", onSelect: () => {} },
  ];
  const sites = [
    { slug: "dr-a", displayName: "Ιατρείο Α" },
    { slug: "dr-b", displayName: "Ιατρείο Β" },
  ];
  const commands = dashboardCommands(actions, sites, () => {});
  const found = findCommands(commands, "", null);
  assert.deepEqual(
    found.commands.map((command) => command.id),
    ["action:client", "site:dr-a", "site:dr-b"],
  );
  assert.equal(isCut(found), false);
  assert.deepEqual(groupCommands(found.commands, BLANK_QUERY_GROUP_ORDER).map((group) => group.group), ["actions", "sites"]);
  // The disabled one is still found by typing, with its reason.
  assert.equal(findCommands(commands, "αναβαθμ", null).commands[0]?.hint, "Κανένας ιστότοπος για αναβάθμιση.");
});

test("UXF-28: a command's hint is shown under it, not only searched", () => {
  const [client] = dashboardCommands([{ id: "client", label: "Νέος πελάτης…", hint: "Ένας ιατρός", onSelect: () => {} }], [], () => {});
  assert.equal(client.hint, "Ένας ιατρός");
});

test("UXF-28: every way to start has its own one-line hint", () => {
  const hints = [NEW_CLIENT_HINT, FROM_FILE_COMMAND_HINT, BLANK_OR_EXAMPLE_HINT];
  for (const hint of hints) assert.ok(hint.length > 0 && hint.length <= 70, hint);
  assert.equal(new Set(hints).size, hints.length, "no two entries share a hint");
});

test("UXF2-B8-A: «Από αρχείο…» names both files it opens", () => {
  assert.match(FROM_FILE_COMMAND_HINT, /αρχείο γρήγορης έναρξης/);
  assert.match(FROM_FILE_COMMAND_HINT, /αρχείο πελάτη \(JSON\)/);
});

test("UXF-28: sites with the same name tell apart by folder and state", () => {
  const sites = [
    { slug: "audit-c", displayName: "Audit C Copy", state: "Online" },
    { slug: "audit-c-2", displayName: "Audit C Copy", state: "Μόνο στον υπολογιστή" },
    { slug: "bare", displayName: "Χωρίς κατάσταση" },
  ];
  const hints = dashboardCommands([], sites, () => {}).map((command) => command.hint);
  assert.deepEqual(hints, ["audit-c · Online", "audit-c-2 · Μόνο στον υπολογιστή", "bare"]);
});

test("UXF-28: the state of a site in the search: broken, read-only, else its badge", () => {
  assert.equal(siteStateText({ readOnly: false, broken: "x" }, "Online"), "Δεν ανοίγει");
  assert.equal(siteStateText({ readOnly: true, broken: null }, null), "Μόνο για ανάγνωση");
  assert.equal(siteStateText({ readOnly: false, broken: null }, "Online"), "Online");
  assert.equal(siteStateText({ readOnly: false, broken: null }, null), "");
});

test("RS-UI-E02-d: the search badge and the help spell the shortcut as the editor does", () => {
  assert.equal(COMMAND_SHORTCUT_TEXT, "Ctrl+K");
});

test("Ctrl K or Cmd K opens it, on a Latin or a Greek layout; not with Shift or Alt", () => {
  const press = (overrides: Partial<Parameters<typeof isCommandShortcut>[0]>) =>
    isCommandShortcut({ key: "k", code: "KeyK", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...overrides });
  assert.equal(press({ ctrlKey: true }), true);
  assert.equal(press({ metaKey: true }), true);
  assert.equal(press({ ctrlKey: true, key: "κ" }), true, "Greek layout");
  assert.equal(press({}), false);
  assert.equal(press({ ctrlKey: true, shiftKey: true }), false);
  assert.equal(press({ ctrlKey: true, altKey: true }), false);
  assert.equal(press({ ctrlKey: true, key: "j", code: "KeyJ" }), false);
});

test("UXF2-B12-E review F1: «Φόρμα για τον ιατρό…» is one row, still found by «κενό πρότυπο» and «γρήγορης έναρξης»", () => {
  // As the dashboard lists it: the «Περισσότερα» entry first (label and hint), then the Ctrl K commands.
  const moreEntry = { id: "quickstartTemplate", label: TEMPLATE_COMMAND_LABEL, hint: TEMPLATE_COMMAND_HINT, onSelect: () => {} };
  const commands = dashboardCommands([moreEntry, ...quickstartCommands([], () => {})], [], () => {});
  assert.equal(commands.filter((command) => command.label === TEMPLATE_COMMAND_LABEL).length, 1);
  for (const query of ["κενό πρότυπο", "γρήγορης έναρξης", "συμπληρώνει ο ιατρός", "blank quickstart template"]) {
    const labels = findCommands(commands, query, null).commands.map((command) => command.label);
    assert.ok(labels.includes(TEMPLATE_COMMAND_LABEL), `${query}: ${labels.join(", ")}`);
  }
  const template = commands.find((command) => command.label === TEMPLATE_COMMAND_LABEL);
  assert.equal(template?.hint, TEMPLATE_COMMAND_HINT, "the hint stays the first listing's");
  assert.equal(new Set(template?.keywords).size, template?.keywords?.length, "no word twice");
});
