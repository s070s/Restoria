"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { topModalDialog } from "@/lib/dialog-stack";
import { ANNOUNCER_ATTRIBUTE } from "../dialogs";

/** Small hooks of the editor frame (`editor-shell.tsx`): a media query, one-shot requests, a preference, the live region. */

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * A one-shot request to a tab (focus this field, open that group): set by a command, acted on once by the tab
 * when it shows, which reports it handled by its nonce (`onHandled`) — so a tab that mounts again never replays
 * an old one.
 */
export function useOneShot<T extends { nonce: number }>() {
  const [request, setRequest] = useState<T | null>(null);
  const onHandled = useCallback((handled: number) => setRequest((current) => (current?.nonce === handled ? null : current)), []);
  return [request, setRequest, onHandled] as const;
}

/** The part of `localStorage` a stored choice needs (a fake one in the tests). */
export type ChoiceStorage = Pick<Storage, "getItem" | "setItem">;

/** This browser's `localStorage`, or null where it is missing or refuses even to be touched (privacy settings). */
export function browserStorage(): ChoiceStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** A choice of this browser (UXF3-J): the stored value when it is one of `allowed`, else `fallback`; never throws. */
export function readStoredChoice<T extends string>(storage: ChoiceStorage | null, key: string, allowed: readonly T[], fallback: T): T {
  try {
    const stored = storage?.getItem(key);
    return allowed.find((choice) => choice === stored) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Keeps a choice in this browser; a storage that refuses it means the choice lasts until the page is reloaded. */
export function writeStoredChoice(storage: ChoiceStorage | null, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // Storage disabled or full: nothing to do.
  }
}

/** localStorage key of the «Για προχωρημένους» switch (the JSON view in the Help menu). */
const ADVANCED_STORAGE_KEY = "restoria-admin:advanced";

function readStoredAdvanced(): boolean {
  try {
    return window.localStorage.getItem(ADVANCED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/** «Για προχωρημένους»: a preference of this browser, not of a site — kept across reloads and sites. */
export function useAdvancedSwitch() {
  const [advanced, setAdvancedState] = useState(() => typeof window !== "undefined" && readStoredAdvanced());
  const setAdvanced = useCallback((on: boolean) => {
    setAdvancedState(on);
    try {
      if (on) window.localStorage.setItem(ADVANCED_STORAGE_KEY, "1");
      else window.localStorage.removeItem(ADVANCED_STORAGE_KEY);
    } catch {
      // Storage disabled: the switch works until the page is reloaded.
    }
  }, []);
  return [advanced, setAdvanced] as const;
}

/** The live region of the top modal dialog, or null with none open: the page's own region is inert under a modal. */
function topDialogRegion(): HTMLElement | null {
  return topModalDialog()?.querySelector<HTMLElement>(`[${ANNOUNCER_ATTRIBUTE}]`) ?? null;
}

/** The polite live region, written directly (a React-rendered one could not repeat a sentence). */
export function useAnnouncer() {
  const liveRef = useRef<HTMLDivElement>(null);
  const liveToggle = useRef(false);
  const announce = useCallback((text: string) => {
    liveToggle.current = !liveToggle.current;
    // A trailing zero-width space on every other message makes a repeated sentence a change the reader speaks.
    const spoken = liveToggle.current ? text : `${text}​`;
    const write = (region: HTMLElement | null) => {
      if (region) region.textContent = spoken;
    };
    const first = topDialogRegion() ?? liveRef.current;
    write(first);
    // The action can change the top dialog in the same breath: one it closes takes its region (and the text) along,
    // one it opens is not drawn yet and the page's region is inert once it is. Say it again where the top is next frame.
    requestAnimationFrame(() => {
      const later = topDialogRegion() ?? liveRef.current;
      if (later !== first) write(later);
    });
  }, []);
  return { liveRef, announce };
}

/**
 * The selection as the preview receives it: a new object for every new selection (`nonce`), so picking the same
 * section again re-sends it and scrolls it back into view; otherwise the same object while nothing about it changes.
 */
export function usePreviewSelection(index: number, field: string | undefined, item: number | undefined, scroll: boolean, nonce: number) {
  return useMemo(() => ({ index: index >= 0 ? index : null, field, item, scroll }), [index, field, item, scroll, nonce]); // eslint-disable-line react-hooks/exhaustive-deps -- nonce: a re-selection is a new object on purpose
}
