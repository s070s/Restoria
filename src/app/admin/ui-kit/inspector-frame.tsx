"use client";

import { Maximize2, Minimize2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import {
  EXPANDED_SHEET_DVH,
  openingSheetHeight,
  SHEET_HEIGHTS_DVH,
  snapSheetHeight,
  stepSheetHeight,
  toggleExpandedSheet,
  type SheetHeightDvh,
  type SheetOpenSource,
} from "@/lib/inspector-sheet";
import { createShowOnce, NARROW_EDIT_NOTE } from "@/lib/frame-hints";
import { saveStatusShortLabel, type SaveState } from "@/lib/save-policy";
import { ui } from "@/lib/ui-text";
import { KitStyles } from "./kit-styles";
import { Tooltip } from "./tooltip";
import { SHEET_HEIGHT_VAR } from "@/lib/admin-layout";

/** The height the operator last chose for the bottom sheet: it opens at it again for the rest of the page's life
 *  (`null`: none chosen yet, the sheet opens at `openingSheetHeight`). */
let rememberedSheetHeight: SheetHeightDvh | null = null;

/** The page's one once-per-session claim (`createShowOnce` on `sessionStorage`), made when first needed. */
let claimHintOnce: ((key: string) => boolean) | null = null;

function claimNarrowNote(): boolean {
  if (!claimHintOnce) {
    let storage: Storage | null = null;
    try {
      storage = window.sessionStorage;
    } catch {
      // Storage refused: the claim is kept in memory only, once per page load.
    }
    claimHintOnce = createShowOnce(storage);
  }
  return claimHintOnce("narrow");
}

/**
 * V3-10 (B3-13): over a bottom sheet the once-per-session `NARROW_EDIT_NOTE` is the first line of the section's sheet,
 * not a line in the preview (the sheet hid it there). The preview and this share one session key (`"narrow"`), so it
 * is said once, for the section it was claimed for (`ownerKey`, the caller passes it only where `sheetCarriesEditNote`):
 * choosing another section, or the page's settings, retires it for the session, as the preview's own help does.
 */
function useSheetEditNote(ownerKey: string | undefined): boolean {
  // undefined: not claimed yet; null: spent (elsewhere, or its section was left); a key: the section it is said for.
  const owner = useRef<string | null | undefined>(undefined);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (owner.current === undefined) {
      if (ownerKey === undefined) return;
      owner.current = claimNarrowNote() ? ownerKey : null;
    } else if (owner.current !== ownerKey) {
      owner.current = null;
    }
    setShown(owner.current !== null);
  }, [ownerKey]);
  return shown;
}
/** The tallest and shortest a drag shows before it snaps (dvh). */
const DRAG_MIN_DVH = 15;
const DRAG_MAX_DVH = 95;

/**
 * The bottom sheet's height on a narrow screen (UXF-15): one of three (30, 62, 90 dvh), set as `--editor-sheet-h` on
 * `<html>` so the sheet, its failed-save strip and the activity tray above it all follow. While a handle is dragged the
 * height follows the finger, and snaps to the nearest of the three on release.
 */
function useSheetHeight(openedFrom: SheetOpenSource) {
  const [height, setHeight] = useState<SheetHeightDvh>(() => rememberedSheetHeight ?? openingSheetHeight(openedFrom));
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const shownHeight = dragHeight ?? height;

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty(SHEET_HEIGHT_VAR, `${shownHeight}dvh`);
    return () => {
      root.style.removeProperty(SHEET_HEIGHT_VAR);
    };
  }, [shownHeight]);

  function choose(next: SheetHeightDvh) {
    rememberedSheetHeight = next;
    setHeight(next);
    setDragHeight(null);
  }

  function onHandleKey(event: KeyboardEvent<HTMLDivElement>) {
    const keyToStep: Record<string, () => SheetHeightDvh> = {
      ArrowUp: () => stepSheetHeight(height, "up"),
      ArrowDown: () => stepSheetHeight(height, "down"),
      Home: () => SHEET_HEIGHTS_DVH[0],
      End: () => EXPANDED_SHEET_DVH,
    };
    const step = keyToStep[event.key];
    if (!step) return;
    event.preventDefault();
    choose(step());
  }

  function onHandleMove(event: PointerEvent<HTMLDivElement>) {
    if (dragHeight === null) return;
    const dvh = ((window.innerHeight - event.clientY) / window.innerHeight) * 100;
    setDragHeight(Math.min(DRAG_MAX_DVH, Math.max(DRAG_MIN_DVH, dvh)));
  }

  function onHandleDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragHeight(height);
  }

  function onHandleUp() {
    if (dragHeight !== null) choose(snapSheetHeight(dragHeight));
  }

  return { height, onHandleKey, onHandleDown, onHandleMove, onHandleUp, toggleExpanded: () => choose(toggleExpandedSheet(height)) };
}

/** The inspector's tabs: «Περιεχόμενο», «Εμφάνιση», «Διάταξη». A tab with no fields is left out by the caller. */
export type InspectorTabId = "content" | "look" | "layout";

export interface InspectorTab {
  id: InspectorTabId;
  /** Greek; shown through `ui()`. */
  label: string;
}

interface InspectorFrameProps {
  /** The chosen section's or page's name (Greek label or the site's own text). */
  title: string;
  /** Where it is, e.g. the page's name: the site's own texts, shown as they are. */
  crumbs?: readonly string[];
  tabs: readonly InspectorTab[];
  activeTab: InspectorTabId;
  onTab: (tab: InspectorTabId) => void;
  onClose: () => void;
  /** The save state, shown as a chip in the head (as the settings sheet's); the dashboard's users pass none and get no chip. */
  saveState?: SaveState;
  /** The failed save's sentence: with `saveState` "error" it is shown, not said, in a thin strip over the bottom sheet of a phone: the bar's alert says it. */
  saveFailure?: string | null;
  /** A history version is only being looked at: the chip says «Προβολή έκδοσης», as the bar does (UXF3-B). */
  previewing?: boolean;
  /**
   * The section's key where its sheet says once why a tap on text does not edit it (V3-10, `sheetCarriesEditNote`);
   * absent for the page's settings and wherever the preview says it itself.
   */
  editNoteFor?: string;
  /** What opened it (V3-10): a tap in the preview opens the bottom sheet low (`openingSheetHeight`). Default "panel". */
  openedFrom?: SheetOpenSource;
  /** The panel's id: the editor's skip link «Μετάβαση στις ρυθμίσεις» names it (UXF2-B7-D); the dashboard passes none. */
  id?: string;
  children?: ReactNode;
}

/** The tab ← / → (and Home / End) moves to, wrapping round; `null` for any other key. */
export function tabAfterKey(tabs: readonly InspectorTab[], current: InspectorTabId, key: string): InspectorTabId | null {
  const index = tabs.findIndex((tab) => tab.id === current);
  if (index === -1 || tabs.length === 0) return null;
  if (key === "ArrowRight") return tabs[(index + 1) % tabs.length].id;
  if (key === "ArrowLeft") return tabs[(index - 1 + tabs.length) % tabs.length].id;
  if (key === "Home") return tabs[0].id;
  if (key === "End") return tabs[tabs.length - 1].id;
  return null;
}

/**
 * The inspector (plan 62 Phase 5, option B): the settings of the chosen section or page, beside the preview
 * (380 px, 340 px below 1200 px) or, below 900 px, as a bottom sheet over it that leaves the preview usable. A head
 * with the crumbs, the title and «Κλείσιμο», the tabs (`role="tablist"`, arrow keys move and choose) and the
 * chosen tab's fields. With one tab only, no tab row is drawn.
 */
export function InspectorFrame({ title, crumbs, tabs, activeTab, onTab, onClose, saveState, saveFailure, previewing, editNoteFor, openedFrom = "panel", id, children }: InspectorFrameProps) {
  const base = useId();
  const tabRow = useRef<HTMLDivElement>(null);
  const tabId = (id: InspectorTabId) => `${base}-tab-${id}`;
  const panelId = `${base}-panel`;
  const showTabs = tabs.length > 1;
  const sheet = useSheetHeight(openedFrom);
  const showEditNote = useSheetEditNote(editNoteFor);
  const expanded = sheet.height === EXPANDED_SHEET_DVH;

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const next = tabAfterKey(tabs, activeTab, event.key);
    if (!next) return;
    event.preventDefault();
    onTab(next);
    tabRow.current?.querySelector<HTMLElement>(`#${CSS.escape(tabId(next))}`)?.focus();
  }

  return (
    <aside id={id} className="editor-inspector" data-editor-panel="inspector" aria-label={ui("Ρυθμίσεις επιλογής")}>
      <KitStyles />
      <InspectorFrameHandle
        height={sheet.height}
        onKeyDown={sheet.onHandleKey}
        onPointerDown={sheet.onHandleDown}
        onPointerMove={sheet.onHandleMove}
        onPointerUp={sheet.onHandleUp}
      />
      <InspectorFrameHead
        title={title}
        crumbs={crumbs}
        saveState={saveState}
        saveFailure={saveFailure}
        previewing={previewing}
        expanded={expanded}
        onToggleExpanded={sheet.toggleExpanded}
        onClose={onClose}
      />
      {showTabs ? (
        <InspectorFrameTabs tabRow={tabRow} title={title} tabs={tabs} activeTab={activeTab} tabId={tabId} panelId={panelId} onTab={onTab} onTabKey={onTabKey} />
      ) : (
        <div />
      )}
      <div
        id={panelId}
        className="kit-inspector-body"
        role={showTabs ? "tabpanel" : undefined}
        aria-labelledby={showTabs ? tabId(activeTab) : undefined}
        data-inspector-tab={activeTab}
      >
        {showEditNote ? <p className="kit-inspector-note">{ui(NARROW_EDIT_NOTE)}</p> : null}
        {children}
      </div>
    </aside>
  );
}

type HandleKeyEvent = KeyboardEvent<HTMLDivElement>;
type HandlePointerEvent = PointerEvent<HTMLDivElement>;
type TabKeyEvent = KeyboardEvent<HTMLButtonElement>;
type TabRowRef = RefObject<HTMLDivElement | null>;

interface InspectorFrameHandleProps {
  height: number;
  onKeyDown: (event: HandleKeyEvent) => void;
  onPointerDown: (event: HandlePointerEvent) => void;
  onPointerMove: (event: HandlePointerEvent) => void;
  onPointerUp: () => void;
}

/** The bottom sheet's drag handle (a window splitter). */
function InspectorFrameHandle({ height, onKeyDown, onPointerDown, onPointerMove, onPointerUp }: InspectorFrameHandleProps) {
  return (
    // Only under 900 px (`styles.ts`): a window splitter for the bottom sheet, dragged or moved with ↑ ↓ Home End.
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={ui("Ύψος ρυθμίσεων")}
      aria-valuemin={SHEET_HEIGHTS_DVH[0]}
      aria-valuemax={EXPANDED_SHEET_DVH}
      aria-valuenow={height}
      aria-valuetext={ui("{height}% της οθόνης", { height })}
      tabIndex={0}
      className="kit-sheet-handle"
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <span className="kit-sheet-grip" aria-hidden="true" />
    </div>
  );
}

interface InspectorFrameHeadingProps {
  title: string;
  crumbs: readonly string[] | undefined;
  saveState: SaveState | undefined;
  saveFailure: string | null | undefined;
}

/** The head's text: the crumbs, the title and the failed-save strip. */
function InspectorFrameHeading({ title, crumbs, saveState, saveFailure }: InspectorFrameHeadingProps) {
  return (
    <div className="kit-inspector-heading">
      {crumbs && crumbs.length > 0 ? <p className="kit-inspector-crumbs">{crumbs.join(" › ")}</p> : null}
      {/* Focusable by script (tabIndex -1): the editor moves focus here when the fields have nothing to focus. */}
      <h2 className="kit-inspector-title" tabIndex={-1}>
        {ui(title)}
      </h2>
      {saveState === "error" ? (
        <p className="kit-save-strip" aria-hidden="true">
          {[saveStatusShortLabel("error"), saveFailure].filter(Boolean).join(". ")}
        </p>
      ) : null}
    </div>
  );
}

interface InspectorFrameHeadProps extends InspectorFrameHeadingProps {
  previewing: boolean | undefined;
  expanded: boolean;
  onToggleExpanded: () => void;
  onClose: () => void;
}

/** The head: the heading, the save chip of a failure, the expand button and «Κλείσιμο». */
function InspectorFrameHead({ title, crumbs, saveState, saveFailure, previewing, expanded, onToggleExpanded, onClose }: InspectorFrameHeadProps) {
  const ExpandIcon = expanded ? Minimize2 : Maximize2;
  const expandLabel = ui(expanded ? "Κανονικό μέγεθος" : "Μεγέθυνση");
  return (
    <div className="kit-inspector-head">
      <InspectorFrameHeading title={title} crumbs={crumbs} saveState={saveState} saveFailure={saveFailure} />
      {saveState === "error" ? (
        // AUD-09-c-008: the bar shows the other states once, so the chip stays for a failure only. No live region: a failure has the bar's alert.
        <p className="settings-save-chip" data-save-state={saveState}>
          {saveStatusShortLabel(saveState, { previewing })}
        </p>
      ) : null}
      <Tooltip label={expandLabel}>
        <button type="button" className="kit-icon-button kit-sheet-expand" aria-label={expandLabel} onClick={onToggleExpanded}>
          <ExpandIcon aria-hidden="true" size={20} />
        </button>
      </Tooltip>
      <Tooltip label={ui("Κλείσιμο")}>
        <button type="button" className="kit-icon-button" aria-label={ui("Κλείσιμο")} onClick={onClose}>
          <X aria-hidden="true" size={20} />
        </button>
      </Tooltip>
    </div>
  );
}

interface InspectorFrameTabsProps {
  tabRow: TabRowRef;
  title: string;
  tabs: readonly InspectorTab[];
  activeTab: InspectorTabId;
  tabId: (id: InspectorTabId) => string;
  panelId: string;
  onTab: (tab: InspectorTabId) => void;
  onTabKey: (event: TabKeyEvent) => void;
}

/** The tab row (drawn only with more than one tab). */
function InspectorFrameTabs({ tabRow, title, tabs, activeTab, tabId, panelId, onTab, onTabKey }: InspectorFrameTabsProps) {
  return (
    <div ref={tabRow} role="tablist" aria-label={ui(title)} className="kit-tabs">
      {tabs.map((tab) => {
        const selected = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            id={tabId(tab.id)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            onClick={() => onTab(tab.id)}
            onKeyDown={onTabKey}
          >
            {ui(tab.label)}
          </button>
        );
      })}
    </div>
  );
}
