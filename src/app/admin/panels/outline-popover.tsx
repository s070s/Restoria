"use client";

import { useEffect, useId, useRef } from "react";
import { pageLabel } from "@/lib/page-labels";
import { sectionKey } from "@/lib/section-keys";
import { ui } from "@/lib/ui-text";
import { useEditor } from "../editor-context";
import { Outline } from "../outline";
import { UnassignedSections } from "../tab-pages";
import type { PanelProps } from "./panel-props";

/**
 * The button of outline row `key` that takes the keyboard after a command: its handle, else (a read-only site has
 * no handles) the row itself.
 */
function rowTarget(root: HTMLElement, key: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-row-handle][data-section-key="${key}"]`) ?? root.querySelector<HTMLElement>(`.outline-select[data-section-key="${key}"]`);
}

/**
 * The body of the «Ενότητες» popover (plan 62 Phase 5, PHASE5 §1.5): the active page's outline (drag, keyboard
 * moves, the row menus, «+» and «+ Προσθήκη ενότητας») and «Χωρίς θέση» under it. Choosing a row selects its
 * section — the inspector opens beside the preview — and calls `onDone` so the shell can close the popover; a row
 * chosen with Enter also moves the keyboard into its settings. The «row», «unassigned» and «outline»
 * focus requests of the frame's commands land here while the popover is open.
 */
export function OutlinePopoverBody({ panes, pages, content, locale, onDone }: PanelProps & { onDone: () => void }) {
  const { select } = useEditor();
  const { focusRequest, onFocusHandled } = panes;
  const { activePage, selection } = pages;
  const rootRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const selectedKey = selection && activePage?.sections.some((entry) => sectionKey(entry) === selection.key) ? selection.key : null;

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !focusRequest) return;
    let target: HTMLElement | null;
    if (focusRequest.kind === "row") target = rowTarget(root, focusRequest.key);
    else if (focusRequest.kind === "unassigned") target = root.querySelector<HTMLElement>(`[data-unassigned-key="${focusRequest.key}"] button:not(:disabled)`);
    else if (focusRequest.kind === "outline") target = root.querySelector<HTMLElement>("[data-outline-add]");
    else return;
    target?.focus();
    onFocusHandled(focusRequest.nonce);
  }, [focusRequest, onFocusHandled]);

  if (!activePage) return null;
  return (
    <div ref={rootRef} className="outline-popover-body" aria-labelledby={titleId} role="group">
      <h2 id={titleId} className="editor-panel-title">
        {ui("Ενότητες της «{page}»", { page: pageLabel(activePage) })}
      </h2>
      <Outline
        page={activePage}
        content={content}
        selectedKey={selectedKey}
        locale={locale}
        oneStep
        onChoose={(key, _current, keyboard) => {
          // The popover closes either way: a keyboard choice moves the keyboard into the section's settings (its
          // first field), so it never falls back on the «Ενότητες» button; a click leaves focus to the pointer.
          select(keyboard ? { key, focus: true, scroll: true } : { key, scroll: true });
          onDone();
        }}
      />
      <UnassignedSections content={content} locale={locale} activePage={activePage} />
    </div>
  );
}
