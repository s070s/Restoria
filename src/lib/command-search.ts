import { foldCharacter, foldText } from "./text-fold";
import type { UiDictionary } from "./ui-text";

/**
 * The command search («Αναζήτηση εντολών», Ctrl K; plan 62 Phase 5): which commands match what was typed and in
 * what order. Pure, so `npm test` pins it; the dialog (`src/app/admin/ui-kit/command-palette.tsx`) only draws the
 * result.
 *
 * A command is found by its Greek label, by that label's English entry (so «publish» finds «Δημοσίευση» while the
 * interface is Greek) and by its keywords. The comparison is accent-, case- and final-sigma-insensitive
 * (`foldText`), and every word typed must appear somewhere. Ranking: a label that starts with what was typed, then
 * labels where every word typed starts a word, then any other match (inside a word, or only in a keyword). Ties
 * keep the commands' own order.
 */

/** The command search's groups, in the order the list shows them. */
const COMMAND_GROUPS = ["actions", "settings", "pages", "sections", "sites"] as const;
export type CommandGroup = (typeof COMMAND_GROUPS)[number];

/** One entry of the command search. `label` is the Greek text (the list shows it through `ui()`). */
export interface PaletteCommand {
  id: string;
  group: CommandGroup;
  label: string;
  keywords?: readonly string[];
  /** Shown at the row's end, e.g. "Ctrl+S". */
  shortcut?: string;
  /** Listed but not run (e.g. «Επανάληψη» with nothing to redo). */
  disabled?: boolean;
  /** A second line under the label (Greek, through `ui()`): why it is disabled, what it does, or a site's folder · state. */
  hint?: string;
  /** Listed while the box is empty (the start list); every other command is found by typing. A disabled command never starts. */
  start?: boolean;
  run: () => void;
}

/**
 * The groups of the start list (an empty box), in the order it shows them: where to go first, then what to do. The
 * dashboard's search has only actions and sites, so it shows its actions, then its sites.
 */
export const BLANK_QUERY_GROUP_ORDER: readonly CommandGroup[] = ["pages", "sections", "actions", "settings", "sites"];

/** The most results the list shows at once. */
export const MAX_COMMAND_RESULTS = 50;

/** How well a command matches: higher first. */
const RANK_LABEL_START = 3;
const RANK_WORD_STARTS = 2;
const RANK_ANY = 1;
const NO_MATCH = 0;

/** The label in English, or `null` when it has no entry (or no dictionary was given). */
function englishLabel(label: string, english: UiDictionary | null): string | null {
  if (!english || !Object.hasOwn(english, label)) return null;
  return english[label];
}

/** Whether every word of `words` starts some word of `text` (both folded). */
function everyWordStartsAWord(words: readonly string[], text: string): boolean {
  const textWords = text.split(" ");
  return words.every((word) => textWords.some((textWord) => textWord.startsWith(word)));
}

/** The rank of one command for a folded, non-blank query. */
function commandRank(command: PaletteCommand, query: string, english: UiDictionary | null): number {
  const words = query.split(" ");
  const labels = [command.label, englishLabel(command.label, english)].filter((text): text is string => text !== null).map(foldText);
  const everything = [...labels, ...(command.keywords ?? []).map(foldText)].join(" ");
  if (!words.every((word) => everything.includes(word))) return NO_MATCH;
  if (labels.some((label) => label.startsWith(query))) return RANK_LABEL_START;
  if (labels.some((label) => everyWordStartsAWord(words, label))) return RANK_WORD_STARTS;
  return RANK_ANY;
}

/** The line under the box when more commands match than the list shows (UXF-28). */
export const CUT_SENTENCE = "Εμφανίζονται {shown} από {total}· γράψτε περισσότερα.";

/** The shown commands and how many matched in all. */
export interface CommandMatches {
  commands: PaletteCommand[];
  total: number;
}

/**
 * The commands that match `query`, best first, at most `MAX_COMMAND_RESULTS`, and how many matched before the cut. A
 * blank query lists the enabled `start` commands only, pages first (`BLANK_QUERY_GROUP_ORDER`), and its `total` is the
 * number of those. `english` is the Greek → English dictionary, or `null` while it is not loaded.
 */
export function findCommands(commands: readonly PaletteCommand[], query: string, english: UiDictionary | null): CommandMatches {
  const folded = foldText(query);
  if (!folded) {
    const starting = commands.filter((command) => command.start && !command.disabled);
    // A stable sort: inside one group the commands keep their own order.
    const ordered = BLANK_QUERY_GROUP_ORDER.flatMap((group) => starting.filter((command) => command.group === group));
    // `total` counts the start commands, so a start list longer than the cut says so instead of dropping its tail.
    return { commands: ordered.slice(0, MAX_COMMAND_RESULTS), total: ordered.length };
  }
  const ranked = commands
    .map((command, index) => ({ command, index, rank: commandRank(command, folded, english) }))
    .filter((entry) => entry.rank !== NO_MATCH);
  ranked.sort((first, second) => second.rank - first.rank || first.index - second.index);
  return { commands: ranked.slice(0, MAX_COMMAND_RESULTS).map((entry) => entry.command), total: ranked.length };
}

/** The shown commands of `findCommands`. */
export function matchCommands(commands: readonly PaletteCommand[], query: string, english: UiDictionary | null): PaletteCommand[] {
  return findCommands(commands, query, english).commands;
}

/**
 * `text` folded one character at a time, as `foldText` folds but keeping every space, with `origin[i]`: the place in
 * `text` the folded character `i` came from (a lone accent folds to nothing).
 */
function foldWithOrigin(text: string): { folded: string; origin: number[] } {
  let folded = "";
  const origin: number[] = [];
  for (let index = 0; index < text.length; index++) {
    const piece = foldCharacter(text[index]);
    folded += piece;
    for (let added = 0; added < piece.length; added++) origin.push(index);
  }
  return { folded, origin };
}

/** Where `word` is in `folded`: the first place it starts a word, else the first place at all, else -1. */
function matchStart(folded: string, word: string): number {
  for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + 1)) {
    if (at === 0 || folded[at - 1] === " ") return at;
  }
  return folded.indexOf(word);
}

/**
 * The [start, end) ranges of `text` that the typed words match, sorted, overlapping or touching ones merged; the rows
 * draw them bold. `text` is the label as shown, so an English interface marks the English words.
 */
export function matchedRanges(text: string, query: string): Array<[number, number]> {
  const { folded, origin } = foldWithOrigin(text);
  const found: Array<[number, number]> = [];
  for (const word of foldText(query).split(" ").filter(Boolean)) {
    const at = matchStart(folded, word);
    if (at >= 0) found.push([origin[at], origin[at + word.length - 1] + 1]);
  }
  found.sort((first, second) => first[0] - second[0]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of found) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/**
 * What Esc does in the search box (RS-UX-FIX-08, UX-030): a typed text is cleared first, an empty box closes the search.
 * One rule for every browser (a search field's own Esc only clears in some of them).
 */
export function escapeAction(query: string): "clear" | "close" {
  return query === "" ? "close" : "clear";
}

/** One group of results, for the list's headings (their titles: `COMMAND_GROUP_LABELS`, `ui-kit/command-palette.tsx`). */
interface CommandResultGroup {
  group: CommandGroup;
  commands: PaletteCommand[];
}

/**
 * `results` split by group in `order` (default `COMMAND_GROUPS`; a blank box passes `BLANK_QUERY_GROUP_ORDER`), each
 * keeping the results' order; empty groups left out.
 */
export function groupCommands(results: readonly PaletteCommand[], order: readonly CommandGroup[] = COMMAND_GROUPS): CommandResultGroup[] {
  return order.map((group) => ({
    group,
    commands: results.filter((command) => command.group === group),
  })).filter((entry) => entry.commands.length > 0);
}
