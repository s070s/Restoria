"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { blockInUse, pagesPlacingBlock } from "@/lib/block-id";
import { specFor } from "@/lib/field-specs";
import { pageLinkOptions } from "@/lib/freeform-values";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import type { StyleDevice } from "@/lib/parts/tree-edit";
import { BlocksLibraryPanel } from "./blocks-library";
import { ComponentBlockEditor } from "./component-block";
import { SectionDataForm } from "./data-source-form";
import { useEditor } from "./editor-context";

/**
 * The «Κοινές ενότητες» tab (plan 34, DESIGN §4.1): the shared blocks library. Loaded with `next/dynamic`.
 *
 * A block whose type shows the site's own data (services, CV, the rating, …) gets that data's form under its
 * fields, exactly as the same section does in the Σελίδες tab (`SectionDataForm`): the block's note names
 * «Ρυθμίσεις ιστότοπου», so the form it names is there. It brings its own lock (its «Άνοιγμα στην καρτέλα
 * Ιστότοπος» stays usable on a read-only site) and sits outside the memo'd panel, which is drawn from
 * `content.blocks` alone and locks only the chosen block's fields.
 *
 * A way here from a synced placement («Άνοιγμα κοινής ενότητας») asks for focus (`focusNonce`): the active
 * block's button takes it once — the pressed button unmounted with the Σελίδες tab — then `onFocusHandled`.
 * The block buttons are never disabled, read-only site or not, so that focus always has where to land.
 *
 * A saved component (a `parts` block) opens in the «Σύνθεση» editor (`ComponentBlockEditor`), its styles saved for
 * the preview's `device`, as on a page.
 */
export default function TabBlocks({
  content,
  activeBlockId,
  onSelect,
  formIds,
  focusNonce = null,
  onFocusHandled,
  device = "desktop",
}: {
  content: Content;
  activeBlockId: string | null;
  onSelect: (id: string) => void;
  formIds: string[];
  /** The preview's device: where a component part's style is saved. */
  device?: StyleDevice;
  focusNonce?: number | null;
  onFocusHandled?: (nonce: number) => void;
}) {
  const { setContent, readOnly, commit } = useEditor();
  const rootRef = useRef<HTMLDivElement>(null);
  // The document as it is when «Διαγραφή» is pressed (the callback is made once, for the memo'd library).
  const latest = useRef(content);
  useLayoutEffect(() => {
    latest.current = content;
  });
  // A freeform element removed from a block: one announced, undoable step («Αναίρεση» in the notice line).
  const onCommitBlock = useCallback(
    (id: string, next: Content["blocks"][string], text: string) => {
      const doc = latest.current;
      commit({ ...doc, blocks: { ...doc.blocks, [id]: next } }, text);
    },
    [commit],
  );
  const onBlock = useCallback(
    (id: string, next: Content["blocks"][string]) => setContent((c) => ({ ...c, blocks: { ...c.blocks, [id]: next } })),
    [setContent],
  );
  // Only an unused block offers «Διαγραφή» (plan 34 issue 24); focus goes to the first block left, or the tab. One
  // undoable step, said and offered back with «Αναίρεση» in the notice line, as a page or section command is (audit 37 B-6).
  const onDeleteBlock = useCallback(
    (id: string) => {
      const doc = latest.current;
      const blocks = { ...doc.blocks };
      delete blocks[id];
      commit({ ...doc, blocks }, ui("Η κοινή ενότητα «{id}» διαγράφηκε.", { id }));
      requestAnimationFrame(() => (rootRef.current?.querySelector<HTMLElement>(".locale-tab") ?? rootRef.current)?.focus());
    },
    [commit],
  );

  useEffect(() => {
    if (focusNonce === null) return;
    const button = rootRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    button?.focus();
    onFocusHandled?.(focusNonce);
  }, [focusNonce, onFocusHandled]);

  const themeTokens = content.theme.tokens;
  const englishEnabled = content.identity.englishEnabled;
  // «Ενημέρωση» draws a component in the site's document as it is when the dialog opens.
  const readContent = useCallback(() => latest.current, []);
  const partsEditor = useCallback(
    (id: string, block: Content["blocks"][string], blocks: Content["blocks"]) => (
      <ComponentBlockEditor
        key={id}
        blockId={id}
        block={block}
        blocks={blocks}
        device={device}
        themeTokens={themeTokens}
        englishEnabled={englishEnabled}
        formIds={formIds}
        onChange={onBlock}
        onCommit={onCommitBlock}
        readContent={readContent}
      />
    ),
    [device, themeTokens, englishEnabled, formIds, onBlock, onCommitBlock, readContent],
  );

  const active = activeBlockId === null ? undefined : content.blocks[activeBlockId];
  const pageOptions = useMemo(() => pageLinkOptions(content.pages), [content.pages]);
  const activeInUse = activeBlockId !== null && blockInUse(content, activeBlockId);
  // One string, not a fresh array, so the memo'd panel is not redrawn by every render of this tab.
  const activePages = activeBlockId === null ? "" : pagesPlacingBlock(content, activeBlockId).join(", ");
  return (
    <div ref={rootRef} className="field-group" tabIndex={-1}>
      <BlocksLibraryPanel
        blocks={content.blocks}
        activeBlockId={activeBlockId}
        onSelect={onSelect}
        onChange={onBlock}
        onCommit={onCommitBlock}
        onDelete={onDeleteBlock}
        activeInUse={activeInUse}
        activePages={activePages}
        pageOptions={pageOptions}
        formIds={formIds}
        vertical={content.vertical}
        readOnly={readOnly}
        partsEditor={partsEditor}
      />
      <SectionDataForm spec={active ? specFor(active.type) : undefined} content={content} sectionProps={active?.props} />
    </div>
  );
}
