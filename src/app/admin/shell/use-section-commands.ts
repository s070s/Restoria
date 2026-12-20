"use client";

import type { Dispatch, SetStateAction } from "react";
import { ANIMATION_FIELD } from "@/lib/animation/edit";
import { visibleSectionIndices } from "@/lib/content-resolve";
import { moveAnnouncement, sectionAnnouncement, stepTarget, visibleStepTarget, type StepMove } from "@/lib/outline-dnd";
import { pageLabel } from "@/lib/page-labels";
import { keepClosedSettings } from "@/lib/preview-post";
import { DATA_SOURCE_FIELD } from "@/lib/data-source";
import type { Content } from "@/lib/schema";
import { sectionKey } from "@/lib/section-keys";
import {
  duplicateSection,
  editorSectionLabel,
  indexOfKey,
  insertSection,
  isSectionHidden,
  isSectionMotionOff,
  moveSection,
  placeUnassigned,
  removeSection,
  replacePage,
  setSectionHidden,
  setSectionMotionOff,
  type Page,
  type SectionEntry,
} from "@/lib/section-ops";
import type { Locale } from "@/lib/types";
import { ui } from "@/lib/ui-text";
import type { CommitOptions, EditorTab, SectionCommand } from "../editor-context";
import type { EditorShortcut } from "../preview/protocol";
import { outlineLabel } from "../tab-pages";
import { moveToNextArea } from "./area-focus";
import type { Notice, OpenDialog } from "./shell-types";
import type { usePageSelection } from "./use-page-selection";
import type { usePanes } from "./use-panes";

const STEP_OF: Partial<Record<SectionCommand, StepMove>> = {
  "move-up": "up",
  "move-down": "down",
  "move-start": "start",
  "move-end": "end",
};

/** What an Esc forwarded from the preview does: close the settings sheet (the selection is hidden under it), else drop the selected section, else nothing. */
export function deselectStep(hasSelection: boolean, tab: EditorTab): "drop-selection" | "close-settings" | null {
  if (tab !== "pages") return "close-settings";
  return hasSelection ? "drop-selection" : null;
}

interface SectionCommandsOptions {
  panes: ReturnType<typeof usePanes>;
  pages: ReturnType<typeof usePageSelection>;
  content: Content;
  locale: Locale;
  readOnly: boolean;
  commit: (doc: Content, text: string, options?: CommitOptions) => void;
  setContentStep: (next: Content) => void;
  undo: () => void;
  redo: () => void;
  setDialog: Dispatch<SetStateAction<OpenDialog>>;
  setNotice: Dispatch<SetStateAction<Notice | null>>;
  announce: (text: string) => void;
  handleSave: () => Promise<void>;
}

type CommitPage = (next: Page, text: string) => boolean;

/** `commitPage` (one changed page of the document) and `runSection` (one section command on the active page). */
function sectionRunner(options: SectionCommandsOptions) {
  const { pages, content, commit } = options;

  /** Commits one changed page of the document. `false` when nothing changed. */
  function commitPage(next: Page, text: string) {
    const doc = replacePage(content, next);
    if (doc === content) return false;
    commit(doc, text);
    return true;
  }

  /** Runs one section command on the active page (see `runSectionCommand`). */
  function runSection(command: SectionCommand, index: number = pages.selectedIndex, refocus = true, skipHidden = false): boolean {
    return runSectionCommand(options, commitPage, command, index, refocus, skipHidden);
  }

  return { commitPage, runSection };
}

/**
 * Runs `command` on raw index `index` of the active page (default: the selection). `true` when it acted.
 * `refocus`: put keyboard focus on the section's outline row afterwards (not for the preview's toolbar, whose
 * focus stays in the frame).
 * `skipHidden` (the preview's toolbar): a move passes the hidden sections, so what the frame draws changes.
 */
function runSectionCommand(options: SectionCommandsOptions, commitPage: CommitPage, command: SectionCommand, index: number, refocus: boolean, skipHidden: boolean): boolean {
  const { panes, pages, content, locale, readOnly, setDialog } = options;
  const { showTab, setFocusRequest } = panes;
  const { activePage, selection, setSelection, selectedIndex, nextNonce } = pages;
  if (!activePage || readOnly) return false;
  const count = activePage.sections.length;
  if (command === "insert-before" || command === "insert-after") {
    const at = index < 0 ? count : command === "insert-before" ? index : index + 1;
    setDialog({ kind: "insert", at });
    return true;
  }
  if (index < 0 || index >= count) return false;
  const entry = activePage.sections[index];
  const label = outlineLabel(entry, locale, content.blocks);
  const key = sectionKey(entry);
  const step = STEP_OF[command];
  if (step) {
    const to = skipHidden && (step === "up" || step === "down") ? visibleStepTarget(index, visibleSectionIndices(content, activePage.sections), step) : stepTarget(index, count, step);
    if (to === null) return false;
    commitPage(moveSection(activePage, index, to), moveAnnouncement(label, index, to));
    setSelection({ key, scroll: true, nonce: nextNonce(), ...keepClosedSettings(selection, key) });
    if (refocus) setFocusRequest({ kind: "row", key, nonce: nextNonce() });
    return true;
  }
  switch (command) {
    case "duplicate": {
      const next = duplicateSection(activePage, index);
      if (!commitPage(next, sectionAnnouncement("duplicated", label))) return false;
      const copyKey = sectionKey(next.sections[index + 1]);
      setSelection({ key: copyKey, scroll: true, nonce: nextNonce(), ...keepClosedSettings(selection, key) });
      if (refocus) setFocusRequest({ kind: "row", key: copyKey, nonce: nextNonce() });
      return true;
    }
    case "toggle-hidden": {
      const hidden = isSectionHidden(entry);
      return commitPage(setSectionHidden(activePage, index, !hidden), sectionAnnouncement(hidden ? "shown" : "hidden", label));
    }
    case "toggle-motion": {
      // «Χωρίς κίνηση» (DRK1112): this one section keeps still whatever the site's motion level says.
      const off = isSectionMotionOff(entry);
      return commitPage(setSectionMotionOff(activePage, index, !off), sectionAnnouncement(off ? "motionOn" : "motionOff", label));
    }
    case "edit-animation": {
      // «Κίνηση ενότητας…» (RS-ANIM-05): the section's settings open on «Εμφάνιση» (the inspector's look tab) with its animation panel focused.
      showTab("pages");
      const n = nextNonce();
      setSelection({ key, nonce: n });
      setFocusRequest({ kind: "field", key, field: ANIMATION_FIELD, nonce: n });
      return true;
    }
    case "delete": {
      if (!commitPage(removeSection(activePage, index), sectionAnnouncement("deleted", label))) return false;
      // Only the deleted section's selection goes (Delete on a focused outline row may name another one; the
      // selection is by key, so it survives the shift).
      if (index === selectedIndex) setSelection(null);
      const neighbour = activePage.sections[index + 1] ?? activePage.sections[index - 1];
      if (refocus) {
        setFocusRequest(neighbour ? { kind: "row", key: sectionKey(neighbour), nonce: nextNonce() } : { kind: "outline", nonce: nextNonce() });
      }
      return true;
    }
    case "edit-data": {
      // The section's settings hold the form of its outside data (`DataSourceForm`): they open with it focused.
      showTab("pages");
      const n = nextNonce();
      setSelection({ key, nonce: n });
      setFocusRequest({ kind: "field", key, field: DATA_SOURCE_FIELD, nonce: n });
      return true;
    }
    default:
      return false;
  }
}

/** «Χωρίς θέση» (`runUnassigned`) and the insert dialog's result (`insertEntry`). */
function entryCommands(options: SectionCommandsOptions, commitPage: CommitPage) {
  const { panes, pages, content, locale, readOnly, setContentStep, undo, setDialog, setNotice, announce } = options;
  const { showTab, setFocusRequest } = panes;
  const { activePage, setSelection, selectedIndex, nextNonce, select } = pages;

  /** «Χωρίς θέση» (`EditorContextValue.unassignedCommand`): the same announce + «Αναίρεση» + focus as a section command. */
  function runUnassigned(command: "place" | "delete", index: number) {
    const entry = content.unassigned[index];
    if (!entry || readOnly || (command === "place" && !activePage)) return;
    const label = editorSectionLabel(entry);
    let doc: Content;
    let text: string;
    if (command === "place" && activePage) {
      const at = selectedIndex >= 0 ? selectedIndex + 1 : activePage.sections.length;
      const placed = placeUnassigned(content, activePage, index, at);
      if (!placed) return;
      doc = placed;
      text = ui("Η ενότητα «{label}» τοποθετήθηκε στη σελίδα «{page}».", { label, page: pageLabel(activePage) });
      // The placed section keeps its entry, so its key: select it, and focus its row in the outline.
      setSelection({ key: sectionKey(entry), scroll: true, nonce: nextNonce() });
      setFocusRequest({ kind: "row", key: sectionKey(entry), nonce: nextNonce() });
    } else {
      doc = { ...content, unassigned: content.unassigned.filter((_, i) => i !== index) };
      text = sectionAnnouncement("deleted", label);
      const neighbour = content.unassigned[index + 1] ?? content.unassigned[index - 1];
      setFocusRequest(neighbour ? { kind: "unassigned", key: sectionKey(neighbour), nonce: nextNonce() } : { kind: "outline", nonce: nextNonce() });
    }
    setContentStep(doc);
    announce(text);
    setNotice({ kind: "info", text, action: { label: "Αναίρεση", run: undo }, doc });
  }

  function insertEntry(at: number, entry: SectionEntry) {
    setDialog(null);
    if (!activePage || readOnly) return;
    const next = insertSection(activePage, at, entry);
    const placed = next.sections[Math.min(at, next.sections.length - 1)];
    const label = outlineLabel(placed, locale, content.blocks);
    if (!commitPage(next, sectionAnnouncement("inserted", label, at))) return;
    // «Ενότητες» closes on a real insert so the new section and its settings are in view (an Esc from the catalogue keeps it open).
    panes.setOutlineOpen(false);
    // Its settings, showing: on a phone that had the preview up too, where the first field takes the focus.
    showTab("pages");
    select({ key: sectionKey(placed), scroll: true, focus: true });
  }

  return { runUnassigned, insertEntry };
}

/**
 * The section commands (the Edit menu, the shortcuts, the preview's toolbar, the outline) and «Χωρίς θέση»: each
 * one step of the document, announced in the polite live region with «Αναίρεση» in the notice line.
 */
export function useSectionCommands(options: SectionCommandsOptions) {
  const { panes, pages, undo, redo, setDialog, handleSave } = options;
  const { showTab, setFocusRequest } = panes;
  const { activePage, selection, setSelection, selectedIndex, nextNonce, select } = pages;
  const { commitPage, runSection } = sectionRunner(options);
  const { runUnassigned, insertEntry } = entryCommands(options, commitPage);

  /** A shortcut, from the window or forwarded by the preview frame. `true` when it acted (the browser default is then prevented). */
  function runShortcut(action: EditorShortcut): boolean {
    switch (action) {
      case "save":
        // Always acted on, so the browser's «Save page as…» never opens; a read-only site saves nothing.
        void handleSave();
        return true;
      case "undo":
        undo();
        return true;
      case "redo":
        redo();
        return true;
      case "shortcuts":
        setDialog({ kind: "shortcuts" });
        return true;
      case "finder":
        setDialog({ kind: "palette" });
        return true;
      case "next-area":
        return moveToNextArea(1);
      case "previous-area":
        return moveToNextArea(-1);
      case "deselect": {
        // Esc in the preview: drops the selection, else closes the settings panel beside the preview (its own Esc is not heard there).
        const step = deselectStep(selection !== null, panes.tab);
        if (step === "drop-selection") setSelection(null);
        else if (step === "close-settings") showTab("pages");
        return step !== null;
      }
      default: {
        // Pressed on an outline row: that row's section, which may not be the selected one yet.
        const active = typeof document === "undefined" ? null : document.activeElement;
        const rowKey = active instanceof HTMLElement ? active.closest<HTMLElement>("[data-section-key]")?.dataset.sectionKey : undefined;
        const rowIndex = rowKey && activePage ? indexOfKey(activePage, rowKey) : -1;
        if (rowIndex >= 0 && rowKey && rowIndex !== selectedIndex && action !== "delete") setSelection({ key: rowKey, nonce: nextNonce() });
        return runSection(action, rowIndex >= 0 ? rowIndex : selectedIndex);
      }
    }
  }

  return { runSection, runUnassigned, insertEntry, runShortcut };
}
