import assert from "node:assert/strict";
import { test } from "node:test";
import { BLANK_QUERY_GROUP_ORDER, CUT_SENTENCE, escapeAction, findCommands, groupCommands, matchCommands, matchedRanges, MAX_COMMAND_RESULTS, type PaletteCommand } from "./command-search";
import { isCut } from "./test-fixtures/command-search";

const noop = () => {};

function command(id: string, label: string, group: PaletteCommand["group"] = "actions", keywords?: string[], start?: boolean): PaletteCommand {
  return { id, group, label, keywords, start, run: noop };
}

const COMMANDS: PaletteCommand[] = [
  command("publish", "Δημοσίευση", "actions", ["publish", "ανέβασμα"]),
  command("undo", "Αναίρεση", "actions", ["undo"]),
  command("announcement", "Ανακοίνωση", "settings"),
  command("identity", "Ταυτότητα", "settings", ["όνομα", "λογότυπο"]),
  command("page-about", "Σχετικά με εμάς", "pages"),
  command("section-hero", "Κεντρική εικόνα", "sections"),
  command("new-page", "Νέα σελίδα", "actions"),
];

const ENGLISH = { "Δημοσίευση": "Publish", "Ανακοίνωση": "Announcement", "Ταυτότητα": "Identity" };

const ids = (results: readonly PaletteCommand[]) => results.map((entry) => entry.id);

// V3-3: a blank query lists the start commands only (pages, sections, actions), not the first 50 of everything.
test("a blank query lists only the start commands: pages, then sections, then actions; never a disabled one", () => {
  const list = [
    command("undo", "Αναίρεση", "actions", undefined, true),
    { ...command("move-up", "Μετακίνηση πάνω", "actions", undefined, true), disabled: true, hint: "Είναι ήδη πρώτη" },
    command("announcement", "Ανακοίνωση", "settings"),
    command("section-hero", "Κεντρική εικόνα", "sections", undefined, true),
    command("page-about", "Σχετικά με εμάς", "pages", undefined, true),
    command("open-site", "Άνοιγμα ιστότοπου", "actions"),
  ];
  const found = findCommands(list, "  ", null);
  assert.deepEqual(ids(found.commands), ["page-about", "section-hero", "undo"]);
  assert.equal(found.total, 3, "total counts the start commands only");
  assert.equal(isCut(found), false);
  assert.deepEqual(groupCommands(found.commands, BLANK_QUERY_GROUP_ORDER).map((entry) => entry.group), ["pages", "sections", "actions"]);
  // Typing still finds what the start list leaves out, a disabled command with its hint included.
  const typed = findCommands(list, "μετακ", null).commands;
  assert.deepEqual(ids(typed), ["move-up"]);
  assert.equal(typed[0].hint, "Είναι ήδη πρώτη");
  assert.deepEqual(ids(matchCommands(list, "ανακοιν", null)), ["announcement"]);
});

test("matching ignores case, accents and the final sigma", () => {
  assert.deepEqual(ids(matchCommands(COMMANDS, "ΔΗΜΟΣΙΕΥΣΗ", null)), ["publish"]);
  assert.deepEqual(ids(matchCommands(COMMANDS, "ταυτοτητα", null)), ["identity"]);
  assert.deepEqual(ids(matchCommands(COMMANDS, "σχετικα εμας", null)), ["page-about"]);
});

test("the English label finds a Greek command; without the dictionary only keywords do", () => {
  assert.deepEqual(ids(matchCommands(COMMANDS, "announce", ENGLISH)), ["announcement"]);
  assert.deepEqual(ids(matchCommands(COMMANDS, "announce", null)), []);
  assert.deepEqual(ids(matchCommands(COMMANDS, "publish", null)), ["publish"], "by its keyword");
});

test("keywords find a command", () => {
  assert.deepEqual(ids(matchCommands(COMMANDS, "λογοτυπο", null)), ["identity"]);
});

test("rank: label start, then word starts, then any match; ties keep the given order", () => {
  const list = [
    command("inside", "Μια αναίρεση εδώ"),
    command("keyword", "Κάτι άλλο", "actions", ["αναιρ"]),
    command("word", "Πλήρης αναίρεση"),
    command("start", "Αναίρεση"),
    command("start-again", "Αναίρεση όλων"),
  ];
  assert.deepEqual(ids(matchCommands(list, "αναιρ", null)), ["start", "start-again", "inside", "word", "keyword"]);
  const middle = [command("inner", "Επαναίρεση"), command("word", "Πλήρης αναίρεση")];
  assert.deepEqual(ids(matchCommands(middle, "αναιρ", null)), ["word", "inner"], "a word start beats a match inside a word");
});

test("every word typed must appear", () => {
  assert.deepEqual(ids(matchCommands(COMMANDS, "νεα σελιδα", null)), ["new-page"]);
  assert.deepEqual(ids(matchCommands(COMMANDS, "νεα ενοτητα", null)), []);
});

test(`at most ${MAX_COMMAND_RESULTS} results`, () => {
  const many = Array.from({ length: 80 }, (_, index) => command(`c${index}`, `Εντολή ${index}`, "actions", undefined, true));
  assert.equal(matchCommands(many, "", null).length, MAX_COMMAND_RESULTS);
  assert.equal(matchCommands(many, "εντολη", null).length, MAX_COMMAND_RESULTS);
});

test("UXF-28: the search says when it shows only the first results, and how many there are", () => {
  const many = Array.from({ length: 80 }, (_, index) => command(`c${index}`, `Εντολή ${index}`, "actions", undefined, true));
  const typed = findCommands(many, "εντολη", null);
  assert.equal(typed.commands.length, MAX_COMMAND_RESULTS);
  assert.equal(typed.total, 80);
  assert.equal(isCut(typed), true);
  // V3-3 review: the start list is cut only when it is itself longer than 50, and then it says so (never "50 of 166").
  const blank = findCommands(many, "", null);
  assert.equal(blank.total, 80, "the start commands, not every command");
  assert.equal(isCut(blank), true);
  const mixed = [...many.slice(0, 3), ...Array.from({ length: 80 }, (_, index) => command(`other${index}`, `Άλλη ${index}`))];
  assert.equal(isCut(findCommands(mixed, "", null)), false, "commands found only by typing do not count");
  const exact = findCommands(many.slice(0, MAX_COMMAND_RESULTS), "", null);
  assert.equal(isCut(exact), false, "exactly 50 is not cut");
  assert.equal(isCut(findCommands(COMMANDS, "δημοσ", null)), false);
  assert.equal(CUT_SENTENCE, "Εμφανίζονται {shown} από {total}· γράψτε περισσότερα.");
});

test("groupCommands keeps the group order and the results' order, and leaves empty groups out", () => {
  const results = COMMANDS;
  const groups = groupCommands(results);
  assert.deepEqual(
    groups.map((entry) => entry.group),
    ["actions", "settings", "pages", "sections"],
  );
  assert.deepEqual(ids(groups[0].commands), ["publish", "undo", "new-page"]);
});

test("Esc closes an empty search box at once and clears a typed text first (UX-030)", () => {
  assert.equal(escapeAction(""), "close");
  assert.equal(escapeAction("νέος"), "clear");
  // A box that only holds spaces still holds a text: the first Esc empties it.
  assert.equal(escapeAction(" "), "clear");
});

test("RS-UI-E11-a: matchedRanges marks the typed words in the label, folded as the search folds", () => {
  assert.deepEqual(matchedRanges("Δημοσίευση", "δημο"), [[0, 4]]);
  assert.deepEqual(matchedRanges("Ρυθμίσεις ιστότοπου", "ιστο ρυθ"), [[0, 3], [10, 14]]);
  assert.deepEqual(matchedRanges("ΣΕΛΙΔΕΣ", "σελιδες"), [[0, 7]]);
  assert.deepEqual(matchedRanges("Δημοσίευση", "  "), []);
  assert.deepEqual(matchedRanges("Δημοσίευση", "ζζζ"), []);
  assert.deepEqual(matchedRanges("Σελίδες", "λιδ σελι"), [[0, 5]], "overlapping ranges are one");
  assert.deepEqual(matchedRanges("Ασελ σελίδα", "σελ"), [[5, 8]], "a word's start beats an earlier match inside a word");
});
