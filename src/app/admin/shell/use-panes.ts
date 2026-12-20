"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { PHONE_QUERY, type EditorTab, type SiteGroupFocus } from "../editor-context";
import type { PreviewDevice } from "../live-preview";
import type { FocusRequest } from "../tab-pages";
import { browserStorage, readStoredChoice, useMediaQuery, useOneShot, writeStoredChoice } from "./frame-hooks";

/** localStorage keys of the two preview choices kept per browser, as «Για προχωρημένους» is (UXF3-J). */
const DEVICE_STORAGE_KEY = "restoria-admin:device";
const OUTLINES_STORAGE_KEY = "restoria-admin:outlines";
const PREVIEW_DEVICES: readonly PreviewDevice[] = ["desktop", "tablet", "phone"];
const OUTLINES_ON = "1";
const OUTLINES_OFF = "0";

/** The device the preview starts on when none was chosen: a phone's own screen shows the phone layout first (it can still switch). */
function startDevice(): PreviewDevice {
  if (typeof window === "undefined") return "desktop";
  return window.matchMedia(PHONE_QUERY).matches ? "phone" : "desktop";
}

/** The device this browser last chose, else the start device. */
function readStoredDevice(): PreviewDevice {
  return readStoredChoice(browserStorage(), DEVICE_STORAGE_KEY, PREVIEW_DEVICES, startDevice());
}

/** «Περιγράμματα ενοτήτων» as this browser last left it; on at first. */
function readStoredOutlines(): boolean {
  return readStoredChoice(browserStorage(), OUTLINES_STORAGE_KEY, [OUTLINES_ON, OUTLINES_OFF], OUTLINES_ON) === OUTLINES_ON;
}

/** The preview device and the section outlines, each kept per browser, and whether the outline popover is open. */
function usePreviewDisplay() {
  const [device, setDeviceState] = useState<PreviewDevice>(readStoredDevice);
  // Only a choice is stored: the start device of a narrow window is not one.
  const setDevice = useCallback((next: PreviewDevice) => {
    setDeviceState(next);
    writeStoredChoice(browserStorage(), DEVICE_STORAGE_KEY, next);
  }, []);
  // One device everywhere (the toolbar, the inspector's «Διάταξη», «Ελεύθερη διάταξη»): the preview follows it on
  // every screen, a phone's too (the frame scales).
  const effectiveDevice: PreviewDevice = device;
  const [showOutlines, setShowOutlinesState] = useState(readStoredOutlines);
  const setShowOutlines = useCallback((on: boolean) => {
    setShowOutlinesState(on);
    writeStoredChoice(browserStorage(), OUTLINES_STORAGE_KEY, on ? OUTLINES_ON : OUTLINES_OFF);
  }, []);
  const [outlineOpen, setOutlineOpen] = useState(false);
  return { device, setDevice, effectiveDevice, showOutlines, setShowOutlines, outlineOpen, setOutlineOpen };
}

/**
 * The editor frame's layout (plan 62 Phase 5, option B): which settings show — `tab` is "pages" while the page and
 * its sections are edited (the inspector), any other tab opens «Ρυθμίσεις ιστότοπου» at that card — what each is
 * asked to focus, the one preview device (`DeviceContext`), the outline popover and the section outlines, and the
 * bars' height for the sticky panes. `uiLanguage`: the frame is drawn again in the other interface language, so it
 * is measured again.
 */
export function usePanes(uiLanguage: string) {
  // What each place is asked to focus once it shows (`useOneShot`): a field or row of the page's sections, a card
  // of the settings sheet, the active block of «Κοινές ενότητες».
  const [focusRequest, setFocusRequest, onFocusHandled] = useOneShot<FocusRequest>();
  const [siteFocus, setSiteFocus, onSiteFocusHandled] = useOneShot<SiteGroupFocus>();
  const [blockFocus, setBlockFocus, onBlockFocusHandled] = useOneShot<{ nonce: number }>();
  const [tab, setTab] = useState<EditorTab>("pages");
  const isPhone = useMediaQuery(PHONE_QUERY);
  const { device, setDevice, effectiveDevice, showOutlines, setShowOutlines, outlineOpen, setOutlineOpen } = usePreviewDisplay();

  /** The operator picked a place: a focus request still waiting for another one is dropped. */
  const chooseTab = useCallback(
    (next: EditorTab) => {
      setTab(next);
      setFocusRequest(null);
      setSiteFocus(null);
      setBlockFocus(null);
    },
    [setTab, setFocusRequest, setSiteFocus, setBlockFocus],
  );
  /**
   * The one way to a place from elsewhere (a notice's «Άνοιγμα ρυθμίσεων», «Επεξεργασία στοιχείων», an inserted
   * section, a pick in the preview, the command search): the sheet at that card, or the page's own settings, with
   * any focus still waiting for another place dropped (the caller sets its own).
   */
  const showTab = useCallback(
    (next: EditorTab) => {
      chooseTab(next);
    },
    [chooseTab],
  );

  // ---- the bars' height, for the sticky preview and inspector (a CSS variable, no re-render) ----
  const rootRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const top = topRef.current;
    const root = rootRef.current;
    if (!top || !root) return;
    const apply = () => root.style.setProperty("--editor-bar-h", `${Math.ceil(top.getBoundingClientRect().height)}px`);
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(top);
    return () => observer.disconnect();
  }, [uiLanguage]);

  return {
    focusRequest,
    setFocusRequest,
    onFocusHandled,
    siteFocus,
    setSiteFocus,
    onSiteFocusHandled,
    blockFocus,
    setBlockFocus,
    onBlockFocusHandled,
    tab,
    isPhone,
    device,
    setDevice,
    effectiveDevice,
    showOutlines,
    setShowOutlines,
    outlineOpen,
    setOutlineOpen,
    chooseTab,
    showTab,
    rootRef,
    topRef,
  };
}
