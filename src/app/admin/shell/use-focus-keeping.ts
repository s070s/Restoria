"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { Content } from "@/lib/schema";
import { ADMIN_TITLE_ID } from "../AdminApp";
import { findPageTab } from "../panels/page-tab-lookup";

interface FocusKeepingOptions {
  /** A «Δοκιμή ξανά» brought the editor up. */
  focusTitle: boolean | undefined;
  activePageSlug: string | undefined;
  content: Content;
  rootRef: RefObject<HTMLDivElement | null>;
}

/**
 * The keyboard is never left on <body> (DESIGN §4.6): when what had it goes away — the retry button, a page or a
 * section an undo took back — it goes to the closest place that is still there, or to the editor's heading.
 */
export function useFocusKeeping({ focusTitle, activePageSlug, content, rootRef }: FocusKeepingOptions) {
  // A «Δοκιμή ξανά» brought the editor up: its heading takes the focus the retry button had.
  useEffect(() => {
    if (!focusTitle) return;
    const active = document.activeElement;
    if (!active || active === document.body) document.getElementById(ADMIN_TITLE_ID)?.focus();
  }, [focusTitle]);

  // The active page changed under the operator (see `pageTrail`): the keyboard, when it fell to <body> — the
  // notice's «Αναίρεση» and the page's own button left with what was undone — goes to the button of the page now
  // shown, or to the editor's heading while the page list is not on screen. A page the operator chose keeps the
  // focus where the choice put it.
  const shownPage = useRef(activePageSlug);
  useEffect(() => {
    const previous = shownPage.current;
    shownPage.current = activePageSlug;
    if (previous === activePageSlug || activePageSlug === undefined) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const button = findPageTab(rootRef.current, activePageSlug);
    (button ?? document.getElementById(ADMIN_TITLE_ID))?.focus();
  }, [activePageSlug]); // eslint-disable-line react-hooks/exhaustive-deps -- rootRef: the frame's ref, the same object for its lifetime

  // An undo or redo can remove what had the keyboard (the copy an undone Ctrl+D made): focus that fell to <body>
  // goes to the selected outline row, else to the editor's heading, so the operator does not Tab from the top.
  const contentShown = useRef(false);
  useEffect(() => {
    if (!contentShown.current) {
      contentShown.current = true;
      return;
    }
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const row = rootRef.current?.querySelector<HTMLElement>('[data-section-key][aria-current="true"]');
    (row ?? document.getElementById(ADMIN_TITLE_ID))?.focus();
  }, [content]); // eslint-disable-line react-hooks/exhaustive-deps -- rootRef: the frame's ref, the same object for its lifetime
}
