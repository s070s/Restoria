"use client";

import { ArrowDown, ArrowUp, Copy, EyeOff, Pencil, Plus, SlidersHorizontal, Trash2, type LucideIcon } from "lucide-react";
import type { RefObject } from "react";
import { shortcutLabel } from "@/lib/editor-shortcuts";
import { ui } from "@/lib/ui-text";
import { Tooltip } from "../ui-kit/tooltip";
import { SECTION_ACTIONS, type EditorShortcut, type SectionAction } from "./protocol";

/**
 * The pieces `CanvasOverlay` (`preview-overlay.tsx`) draws: the selected section's toolbar and the «+ Ενότητα εδώ»
 * line. Markup only: the overlay keeps the refs, the measuring and the handlers and passes them in.
 */

export interface SelectedToolbar {
  index: number;
  label: string;
  /** Raw index 0: nothing to move above. */
  first: boolean;
  /** Last raw index: nothing to move below. */
  last: boolean;
  /** Why «Διαγραφή» and «Απόκρυψη» are greyed (the last visible section of the home or a legal page), or null. */
  lockReason?: string | null;
  /** The type's content lives outside its props: offer «Επεξεργασία στοιχείων». */
  hasData: boolean;
  /** false on a read-only site: the label only, no commands. */
  editable: boolean;
}

/**
 * Each toolbar command's Greek name and icon; the order is `SECTION_ACTIONS`'. The name is the button's
 * `aria-label` and the text of its kit `Tooltip` (a dark bubble after half a second of hover and on keyboard focus;
 * Esc hides it), with the command's shortcut as key caps where it has one (`TOOLBAR_SHORTCUTS`).
 */
const TOOLBAR_COMMANDS: Readonly<Record<SectionAction, { label: string; Icon: LucideIcon }>> = {
  "open-settings": { label: "Ρυθμίσεις ενότητας", Icon: SlidersHorizontal },
  "move-up": { label: "Μετακίνηση πάνω", Icon: ArrowUp },
  "move-down": { label: "Μετακίνηση κάτω", Icon: ArrowDown },
  duplicate: { label: "Διπλότυπο ενότητας", Icon: Copy },
  "toggle-hidden": { label: "Απόκρυψη", Icon: EyeOff },
  delete: { label: "Διαγραφή", Icon: Trash2 },
  "insert-after": { label: "Προσθήκη κάτω…", Icon: Plus },
  "edit-data": { label: "Επεξεργασία στοιχείων", Icon: Pencil },
  "insert-before": { label: "Προσθήκη πάνω…", Icon: Plus },
};
/** The toolbar commands that have a keyboard shortcut: their tooltip shows it as key caps. */
const TOOLBAR_SHORTCUTS: Readonly<Partial<Record<SectionAction, EditorShortcut>>> = {
  "move-up": "move-up",
  "move-down": "move-down",
  duplicate: "duplicate",
  "toggle-hidden": "toggle-hidden",
  delete: "delete",
};

/**
 * The commands whose word shows beside the icon (V3-10): the sliders icon alone does not say «Ρυθμίσεις» to a new user.
 * The word is in the button's accessible name already («Ρυθμίσεις ενότητας»), so a screen reader loses nothing.
 */
export const TOOLBAR_WORDS: readonly SectionAction[] = ["open-settings"];
/** The word itself: one plain word, the long name stays in the tooltip and the accessible name. */
const TOOLBAR_WORD = "Ρυθμίσεις";
/** The commands a locked last section cannot run. */
function isLockedAction(action: SectionAction): boolean {
  return action === "delete" || action === "toggle-hidden";
}

/** «Προσθήκη πάνω…» is the line above a section («+ Ενότητα εδώ»), not a toolbar button. */
const TOOLBAR = SECTION_ACTIONS.filter((action) => action !== "insert-before").map((action) => ({ action, ...TOOLBAR_COMMANDS[action] }));

/** What a toolbar button or an insert line sends: the section's raw index and the command. */
type ActionHandler = (index: number, action: SectionAction) => unknown;
/** Whether the shortcuts name the Command key (an Apple platform). */
type ApplePlatform = boolean;

type ToolbarCommand = (typeof TOOLBAR)[number];

/** One toolbar command: its icon button inside the kit tooltip. */
function CanvasOverlayCommand({
  command,
  selected,
  mac,
  onAction,
}: {
  command: ToolbarCommand;
  selected: SelectedToolbar;
  mac: ApplePlatform;
  onAction: ActionHandler;
}) {
  const { action, label, Icon } = command;
  const shortcut = TOOLBAR_SHORTCUTS[action];
  return (
    <Tooltip
      label={isLockedAction(action) && selected.lockReason ? ui(selected.lockReason) : ui(label)}
      shortcut={shortcut ? shortcutLabel(shortcut, mac) : undefined}
    >
      <button
        type="button"
        className={TOOLBAR_WORDS.includes(action) ? "editor-toolbar-with-word" : undefined}
        aria-label={ui(label)}
        disabled={(action === "move-up" && selected.first) || (action === "move-down" && selected.last) || (isLockedAction(action) && Boolean(selected.lockReason))}
        onClick={() => onAction(selected.index, action)}
      >
        <Icon aria-hidden="true" />
        {TOOLBAR_WORDS.includes(action) ? <span aria-hidden="true">{ui(TOOLBAR_WORD)}</span> : null}
      </button>
    </Tooltip>
  );
}

/** The selected section's toolbar: its name and, on a site that can be written, one button per command. Placed by the measure loop. */
export function CanvasOverlayToolbar({
  toolbarRef,
  selected,
  mac,
  onAction,
}: {
  toolbarRef: RefObject<HTMLDivElement | null>;
  selected: SelectedToolbar | null;
  mac: ApplePlatform;
  onAction: ActionHandler;
}) {
  return (
    <div
      ref={toolbarRef}
      className="editor-toolbar"
      role="group"
      aria-label={selected ? ui("Ενέργειες ενότητας: {name}", { name: ui(selected.label) }) : undefined}
      hidden
    >
      {selected ? (
        <>
          <span className="editor-toolbar-label">{ui(selected.label)}</span>
          {selected.editable
            ? TOOLBAR.filter((command) => (command.action !== "edit-data" || selected.hasData)).map((command) => (
                <CanvasOverlayCommand key={command.action} command={command} selected={selected} mac={mac} onAction={onAction} />
              ))
            : null}
        </>
      ) : null}
    </div>
  );
}

/** The visible words of the lines between sections (plan 62 Phase 5); each line's name says its place. */
const INSERT_LINE_TEXT = "+ Ενότητα εδώ";

/**
 * One «+ Ενότητα εδώ» line. Hidden until the measure loop places it (`placeInsertLine`), which also writes the action
 * and the section index it sends; a click hands them to `onAction`, which opens the section catalogue at that place.
 */
export function InsertLine({ buttonRef, onAction }: { buttonRef: RefObject<HTMLButtonElement | null>; onAction: ActionHandler }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className="editor-insert-line"
      data-editor-insert=""
      hidden
      onClick={(event) => {
        const { action, index } = event.currentTarget.dataset;
        if (action === "insert-before" || action === "insert-after") onAction(Number(index), action);
      }}
    >
      {ui(INSERT_LINE_TEXT)}
    </button>
  );
}
