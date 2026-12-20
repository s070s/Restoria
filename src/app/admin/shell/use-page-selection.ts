"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { pageFromSearch, searchWithPage } from "@/lib/editor-page-param";
import { activePageOf, chosenPages } from "@/lib/page-ops";
import type { Content } from "@/lib/schema";
import { indexOfKey } from "@/lib/section-ops";
import type { SelectTarget } from "../editor-context";
import type { FocusRequest } from "../tab-pages";
import type { Selection } from "./shell-types";

/**
 * The page the editor stands on and the section selected on it, with `select`, the one way to choose a section
 * (it asks the Σελίδες tab to focus the section's field when `target.focus`).
 */
export function usePageSelection(content: Content, setFocusRequest: Dispatch<SetStateAction<FocusRequest | null>>) {
  // The pages the operator chose, newest first. The active page is the latest of them the document still has
  // (`activePageOf`): an undone «Νέα σελίδα», a redone delete or a loaded version can take the chosen page
  // away, and the editor then stands on the page chosen before it — never on none, with the preview (which
  // falls back by itself) showing one page and the sidebar another.
  // On load the trail starts with the page the address names (`?page=<slug>`), if the document has it. The editor
  // is never server-rendered (`loadShell`), so reading `window` here cannot mismatch a hydration.
  const [pageTrail, setPageTrail] = useState<readonly string[]>(() => {
    if (typeof window === "undefined") return [];
    const fromAddress = pageFromSearch(window.location.search, content.pages.map((page) => page.slug));
    return fromAddress ? [fromAddress] : [];
  });
  const activePage = activePageOf(content.pages, pageTrail);
  const activePageSlug = activePage?.slug;
  const [selection, setSelection] = useState<Selection | null>(null);
  // D2: the service whose own page the preview shows instead of the active page (a link to it, «Ιατρείο»), or none.
  const [previewService, setPreviewService] = useState<string | null>(null);
  /** The operator chose page `slug` (the page list, a link in the preview): it is the active page, with nothing selected. */
  const choosePage = useCallback((slug: string) => {
    setPageTrail((trail) => chosenPages(trail, slug));
    setSelection(null);
    setPreviewService(null);
  }, [setPageTrail, setSelection, setPreviewService]);
  // The address keeps the open page (`?page=<slug>`, AUD-09-c-003): a reload or a shared address opens it again.
  const homeSlug = content.pages[0]?.slug;
  useEffect(() => {
    if (!activePageSlug || !homeSlug) return;
    const { pathname, search, hash } = window.location;
    const nextSearch = searchWithPage(search, activePageSlug, homeSlug);
    if (nextSearch === search) return;
    // replaceState, never push: Back still leaves the editor and no leave guard fires.
    window.history.replaceState(window.history.state, "", pathname + nextSearch + hash);
  }, [activePageSlug, homeSlug]);
  const selectedIndex = selection && activePage ? indexOfKey(activePage, selection.key) : -1;
  const selectedEntry = selectedIndex >= 0 && activePage ? activePage.sections[selectedIndex] : null;
  const nonceRef = useRef(0);
  const nextNonce = () => (nonceRef.current += 1);
  const select = useCallback((target: SelectTarget | null) => {
    if (!target) {
      setSelection(null);
      return;
    }
    nonceRef.current += 1;
    const n = nonceRef.current;
    setSelection({ ...target, nonce: n });
    // A section of the active page was chosen: the preview shows that page again (D2).
    setPreviewService(null);
    if (target.focus) setFocusRequest({ kind: "field", key: target.key, field: target.field, item: target.item, nonce: n });
  }, [setSelection, setPreviewService, setFocusRequest]);

  return {
    activePage,
    activePageSlug,
    selection,
    setSelection,
    previewService,
    setPreviewService,
    choosePage,
    selectedIndex,
    selectedEntry,
    nonceRef,
    nextNonce,
    select,
  };
}
