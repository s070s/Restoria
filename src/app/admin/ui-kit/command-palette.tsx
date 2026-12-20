"use client";

import { Search } from "lucide-react";
import { useEffect, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { useMediaQuery } from "../shell/frame-hooks";
import { BLANK_QUERY_GROUP_ORDER, CUT_SENTENCE, escapeAction, findCommands, groupCommands, matchedRanges, type CommandGroup, type PaletteCommand } from "@/lib/command-search";
import { ui, type UiDictionary } from "@/lib/ui-text";
import { fieldSizeClass } from "../field-size";
import { AUTOFOCUS, Dialog } from "../dialogs";
import { KeyCaps } from "./key-caps";
import { KitStyles } from "./kit-styles";
import { COMMAND_SEARCH_LABEL } from "./labels";

export { groupCommands, type CommandGroup, type PaletteCommand } from "@/lib/command-search";

/**
 * Each group's title (Greek; shown through `ui()`). The sections' group is «Ενότητες σελίδων», not «Ενότητες»: the
 * toolbar's «Ενότητες» is an action of the «Ενέργειες» group listed just above it (UXF-42 review).
 */
export const COMMAND_GROUP_LABELS: Readonly<Record<CommandGroup, string>> = {
  actions: "Ενέργειες",
  settings: "Ρυθμίσεις",
  pages: "Σελίδες",
  sections: "Ενότητες σελίδων",
  sites: "Ιστότοποι",
};

/** The kind word on a row's chip: its group in the singular (Greek; shown through `ui()`). */
const COMMAND_KIND_LABELS: Readonly<Record<CommandGroup, string>> = {
  actions: "Ενέργεια",
  settings: "Ρύθμιση",
  pages: "Σελίδα",
  sections: "Ενότητα",
  sites: "Ιστότοπος",
};

/** Under this width (a phone) the box says only «Αναζήτηση…» (the long hint was cut mid-word) and the rows show no shortcut chips; `styles.ts` hides the chips at the same width. */
export const PALETTE_COMPACT_QUERY = "(max-width: 599px)";
export const PALETTE_COMPACT_PLACEHOLDER = "Αναζήτηση…";

interface CommandPaletteProps {
  commands: readonly PaletteCommand[];
  /** The search box's hint (Greek), e.g. «Τι θέλετε να αλλάξετε;». */
  placeholder: string;
  onClose: () => void;
}

/**
 * The English entries, so an English word finds a Greek command whatever the interface language. Loaded on the
 * first open (the same chunk the «EN» switch loads); until then only the Greek labels and keywords are searched.
 */
function useEnglishDictionary(): UiDictionary | null {
  const [english, setEnglish] = useState<UiDictionary | null>(null);
  useEffect(() => {
    let current = true;
    void import("@/lib/ui-text/english").then((module) => {
      if (current) setEnglish(module.ENGLISH);
    });
    return () => {
      current = false;
    };
  }, []);
  return english;
}

/**
 * The polite line under the box: how many results, or none; when the list is cut at 50 it says so and how many matched
 * (UXF-28), also for a blank box. Empty while nothing is typed and nothing is cut.
 */
function resultSentence(query: string, shown: number, total: number): string {
  if (total > shown) return ui(CUT_SENTENCE, { shown, total });
  if (!query.trim()) return "";
  if (shown === 0) return ui("Καμία εντολή δεν ταιριάζει.");
  return shown === 1 ? ui("1 αποτέλεσμα") : ui("{count} αποτελέσματα", { count: shown });
}

/**
 * «Αναζήτηση εντολών» (Ctrl K, plan 62 Phase 5): a modal dialog with one search box — an ARIA combobox over a
 * listbox of commands grouped Ενέργειες · Ρυθμίσεις · Σελίδες · Ενότητες · Ιστότοποι. ↑ ↓ move (the box keeps the
 * focus, `aria-activedescendant` names the active row), Enter or a click runs the command and closes. Esc empties a typed
 * text first and closes an empty box (`escapeAction`).
 * Matching and ranking are `findCommands` (`src/lib/command-search.ts`); at most 50 show, and the line under the box says when the list is cut (`CUT_SENTENCE`).
 * An empty box shows the start list: the enabled `start` commands in `BLANK_QUERY_GROUP_ORDER` (the editor: pages, the
 * open page's sections, actions; the dashboard: actions, sites); everything else is found by typing.
 */
export function CommandPalette({ commands, placeholder, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const english = useEnglishDictionary();
  const compact = useMediaQuery(PALETTE_COMPACT_QUERY);
  const base = useId();
  const listId = `${base}-list`;
  const optionId = (index: number) => `${base}-option-${index}`;
  const matches = useMemo(() => findCommands(commands, query, english), [commands, query, english]);
  // An empty box lists pages first (the start list); typed results keep the usual group order.
  const groups = query.trim() ? groupCommands(matches.commands) : groupCommands(matches.commands, BLANK_QUERY_GROUP_ORDER);
  // The rows in the order they are drawn (grouped), which is the order the arrows move through.
  const ordered = groups.flatMap((group) => group.commands);
  const activeIndex = ordered.length === 0 ? -1 : Math.min(active, ordered.length - 1);
  const sentence = resultSentence(query, ordered.length, matches.total);

  useEffect(() => {
    if (activeIndex >= 0) document.getElementById(`${base}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, base]);

  function runCommand(command: PaletteCommand) {
    if (command.disabled) return;
    onClose();
    command.run();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      if (escapeAction(query) === "clear") {
        setQuery("");
        setActive(0);
      } else {
        onClose();
      }
      return;
    }
    const count = ordered.length;
    if (count === 0) return;
    if (event.key === "ArrowDown") setActive((activeIndex + 1) % count);
    else if (event.key === "ArrowUp") setActive((activeIndex - 1 + count) % count);
    else if (event.key === "Enter") runCommand(ordered[activeIndex]);
    else return;
    event.preventDefault();
  }

  const rowIndexOf = new Map(ordered.map((command, index) => [command, index]));
  return (
    <Dialog open lightDismiss title={COMMAND_SEARCH_LABEL} onClose={onClose} className="kit-palette">
      <KitStyles />
      <CommandPaletteSearch
        listId={listId}
        expanded={ordered.length > 0}
        activeOptionId={activeIndex >= 0 ? optionId(activeIndex) : undefined}
        placeholder={compact ? PALETTE_COMPACT_PLACEHOLDER : placeholder}
        query={query}
        onQueryChange={(value) => {
          setQuery(value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      <p role="status" className={sentence ? "kit-palette-status" : "kit-visually-hidden"}>
        {sentence}
      </p>
      <div id={listId} role="listbox" aria-label={ui(COMMAND_SEARCH_LABEL)} className="kit-palette-list">
        {groups.map((group) => (
          <CommandPaletteGroup
            key={group.group}
            group={group}
            base={base}
            query={query}
            activeIndex={activeIndex}
            indexOfCommand={(command) => rowIndexOf.get(command) ?? -1}
            optionId={optionId}
            onHover={(index) => {
              if (index !== activeIndex) setActive(index);
            }}
            onRun={runCommand}
          />
        ))}
        {query.trim() !== "" && ordered.length === 0 ? <EmptyHint query={query} /> : null}
      </div>
      <CommandPaletteFooter />
    </Dialog>
  );
}

interface CommandPaletteSearchProps {
  listId: string;
  expanded: boolean;
  activeOptionId: string | undefined;
  /** The hint (Greek), shown through `ui()`. */
  placeholder: string;
  query: string;
  onQueryChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/** The search box: the magnifier and the combobox input that owns the focus. */
function CommandPaletteSearch({ listId, expanded, activeOptionId, placeholder, query, onQueryChange, onKeyDown }: CommandPaletteSearchProps) {
  return (
    <div className="kit-palette-search">
      <Search aria-hidden="true" size={20} />
      <input
        className={`kit-palette-input ${fieldSizeClass("text", "text")}`}
        type="search"
        role="combobox"
        aria-label={ui(COMMAND_SEARCH_LABEL)}
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOptionId}
        placeholder={ui(placeholder)}
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={onKeyDown}
        {...{ [AUTOFOCUS]: "" }}
      />
    </div>
  );
}

interface CommandPaletteGroupProps {
  group: { group: CommandGroup; commands: readonly PaletteCommand[] };
  base: string;
  query: string;
  activeIndex: number;
  indexOfCommand: (command: PaletteCommand) => number;
  optionId: (index: number) => string;
  onHover: (index: number) => void;
  onRun: (command: PaletteCommand) => void;
}

/** One group of the list: its title and its rows. */
function CommandPaletteGroup({ group, base, query, activeIndex, indexOfCommand, optionId, onHover, onRun }: CommandPaletteGroupProps) {
  return (
    <div role="group" aria-labelledby={`${base}-group-${group.group}`} className="kit-palette-group">
      <div id={`${base}-group-${group.group}`} className="kit-palette-group-title" role="presentation">
        {ui(COMMAND_GROUP_LABELS[group.group])}
      </div>
      {group.commands.map((command) => {
        const index = indexOfCommand(command);
        return (
          <CommandOption
            key={command.id}
            command={command}
            id={optionId(index)}
            selected={index === activeIndex}
            query={query}
            onHover={() => onHover(index)}
            onRun={() => onRun(command)}
          />
        );
      })}
    </div>
  );
}

/** The key legend under the list. */
function CommandPaletteFooter() {
  return (
    // Hidden from a screen reader: the combobox pattern itself tells the keys.
    <div className="kit-palette-footer" aria-hidden="true">
      <KeyCaps shortcut="↑↓" /> <span>{ui("Επιλογή")}</span>
      <KeyCaps shortcut="Enter" /> <span>{ui("Εκτέλεση")}</span>
      <KeyCaps shortcut="Esc" /> <span>{ui("Κλείσιμο")}</span>
    </div>
  );
}

interface CommandOptionProps {
  command: PaletteCommand;
  id: string;
  selected: boolean;
  /** What the search box holds: the label's matched letters are drawn bold. */
  query: string;
  onHover: () => void;
  onRun: () => void;
}

/** The list's two lines when a typed search finds nothing. Not a live region: the status line above already says it. */
export function EmptyHint({ query }: { query: string }) {
  return (
    <div className="kit-palette-empty">
      <p>{ui("Καμία εντολή για «{query}».", { query: query.trim() })}</p>
      <p>{ui("Δοκιμάστε μια άλλη λέξη ή το όνομα μιας σελίδας.")}</p>
    </div>
  );
}

/** `text` with the letters the typed words match as `<mark>`s. */
function markedLabel(text: string, query: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let drawn = 0;
  for (const [start, end] of matchedRanges(text, query)) {
    parts.push(text.slice(drawn, start));
    parts.push(
      <mark key={start} className="kit-palette-mark">
        {text.slice(start, end)}
      </mark>,
    );
    drawn = end;
  }
  parts.push(text.slice(drawn));
  return parts;
}

/**
 * One row of the list: the label, its hint (the reason a disabled command cannot run, or where it is) as the row's
 * description, its kind chip and its shortcut. Exported so a test can draw a disabled row, which only a typed search shows.
 */
export function CommandOption({ command, id, selected, query, onHover, onRun }: CommandOptionProps) {
  const hintId = `${id}-hint`;
  const label = markedLabel(ui(command.label), query);
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      aria-disabled={command.disabled ? true : undefined}
      aria-describedby={command.hint ? hintId : undefined}
      className="kit-palette-option"
      data-command={command.id}
      // The box keeps the focus (and the caret) when a row is pressed.
      onMouseDown={(event) => event.preventDefault()}
      onMouseMove={onHover}
      onClick={onRun}
    >
      {command.hint ? (
        <span className="kit-palette-text">
          {/* One box for the label: in the column, its text and each bold match would take a line of their own. */}
          <span>{label}</span>
          <span id={hintId} className="kit-palette-hint" aria-hidden="true">
            {ui(command.hint)}
          </span>
        </span>
      ) : (
        <span>{label}</span>
      )}
      {/* Hidden from a screen reader: the group's heading already names the kind. */}
      <span className="kit-palette-kind" aria-hidden="true">
        {ui(COMMAND_KIND_LABELS[command.group])}
      </span>
      {command.shortcut ? (
        <span className="kit-palette-shortcut">
          <KeyCaps shortcut={command.shortcut} />
        </span>
      ) : null}
    </div>
  );
}
