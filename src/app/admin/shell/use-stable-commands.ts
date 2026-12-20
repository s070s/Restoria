"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { topModalDialog } from "@/lib/dialog-stack";
import { windowShortcut, type FocusTarget } from "@/lib/editor-shortcuts";
import type { Content } from "@/lib/schema";
import type { Page } from "@/lib/section-ops";
import type { SectionCommand, SiteGroup } from "../editor-context";
import type { EditorShortcut } from "../preview/protocol";
import type { useNavigation } from "./use-navigation";
import type { useSectionCommands } from "./use-section-commands";

type SectionCommands = ReturnType<typeof useSectionCommands>;

/** The latest render's handlers and document, for the stable callbacks (read only when an event runs, never in render). */
export interface LatestHandlers {
  runSection: SectionCommands["runSection"];
  runShortcut: SectionCommands["runShortcut"];
  runUnassigned: SectionCommands["runUnassigned"];
  openSiteGroup: ReturnType<typeof useNavigation>["openSiteGroup"];
  pages: Content["pages"];
  activePage: Page | null;
  content: Content;
}

/**
 * Callbacks that stay the same object for the editor's lifetime — the menubar, the editor context and the preview
 * take them, so a keystroke re-renders none of them — each running the latest render's handler. Also the window's
 * keyboard shortcuts.
 */
export function useStableCommands(latest: LatestHandlers, mac: boolean) {
  const implRef = useRef<LatestHandlers | null>(null);
  useLayoutEffect(() => {
    implRef.current = latest;
  });
  // The frame below broke (`FrameErrorBoundary`): it stays broken until the page loads again, so a ref is enough.
  const frameBrokenRef = useRef(false);
  const onFrameBroken = useCallback(() => {
    frameBrokenRef.current = true;
  }, []);

  const onWindowKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented) return;
    // While a modal dialog is open (every editor dialog is one) the rest of the page is inert, and its keys are the
    // dialog's own — also when focus fell to <body> after a click on the dialog's text (`editorShortcut`); the
    // settings sheet also takes undo and redo (`modalContext`). The top modal is the last one in page order; the non-modal
    // settings panel beside the preview counts only while the focus is in it (`lastModalDialog`).
    const action = windowShortcut(event, { active: document.activeElement as FocusTarget | null, topModal: topModalDialog() }, mac, frameBrokenRef.current);
    if (action && implRef.current?.runShortcut(action)) event.preventDefault();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onWindowKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const sectionCommand = useCallback((command: SectionCommand, index?: number) => {
    implRef.current?.runSection(command, index);
  }, []);
  const onSaveCommand = useCallback(() => {
    implRef.current?.runShortcut("save");
  }, []);
  const unassignedCommand = useCallback((command: "place" | "delete", index: number) => {
    implRef.current?.runUnassigned(command, index);
  }, []);
  const openSiteGroupCommand = useCallback((group: SiteGroup, field?: string) => {
    implRef.current?.openSiteGroup(group, field);
  }, []);
  const onPreviewKey = useCallback((action: EditorShortcut) => {
    implRef.current?.runShortcut(action);
  }, []);

  return { implRef, onFrameBroken, sectionCommand, onSaveCommand, unassignedCommand, openSiteGroupCommand, onPreviewKey };
}
