"use client";

import { memo, type ReactNode } from "react";
import { hiddenBlockPagesText } from "@/lib/block-id";
import type { PageLinkOption } from "@/lib/freeform-values";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";
import type { Content } from "@/lib/schema";
import { editorTypeLabel } from "@/lib/section-ops";
import { ui } from "@/lib/ui-text";
// A plain import: the Σελίδες tab already brings this module into the editor's chunk.
import { ElementsAnimationsEditor } from "./animations-behaviors";
import { ToggleField } from "./field-kit";
import { SectionPropsEditor } from "./section-editors";

type Blocks = Content["blocks"];

/**
 * The shared blocks library (plan 15 task 10 / §3.3; plan 34, DESIGN §4.1 «Κοινές ενότητες» tab): every top-level
 * `blocks` entry, one at a time — whether it is hidden (a pop-up's body) and its props. The props are edited
 * with the block type's own field spec (`SectionPropsEditor`), exactly as the same section on a page, so no
 * operator meets raw JSON here; a `freeform` block keeps its elements editor, and only that one (plan 34
 * issue 24: the elements used to be offered twice, once as JSON). Hidden blocks are reached through a freeform
 * element's `modalBlockId`, never placed on a page.
 *
 * On a read-only site (`readOnly`) the chosen block's fields sit in a disabled `<fieldset>`; the row of block
 * buttons does not — choosing which block to look at edits nothing, and «Άνοιγμα κοινής ενότητας» puts the
 * keyboard on the chosen block's button, which a disabled one could not take.
 *
 * With `onDelete`, a block nothing uses (`activeInUse` false, `blockInUse` in `block-id.ts`) can be deleted;
 * one still in use says what to remove first (plan 34 issue 24).
 *
 * A saved component (a `parts` block, plan 42 phase 4) opens in the «Σύνθεση» side-panel editor that `partsEditor`
 * draws (`component-block.tsx`), with its library actions; without it, the block's spec note.
 */
export const BlocksLibraryPanel = memo(function BlocksLibraryPanel({
  blocks,
  activeBlockId,
  onSelect,
  onChange,
  onCommit,
  onDelete,
  activeInUse = true,
  activePages = "",
  pageOptions,
  formIds,
  vertical,
  readOnly = false,
  partsEditor,
}: {
  blocks: Blocks;
  activeBlockId: string | null;
  onSelect: (id: string) => void;
  onChange: (id: string, next: Blocks[string]) => void;
  /** A block changed as one announced, undoable step (a removed freeform element); without it, `onChange`. */
  onCommit?: (id: string, next: Blocks[string], text: string) => void;
  /** Deletes a block; without it no block offers «Διαγραφή». */
  onDelete?: (id: string) => void;
  /** Whether the chosen block is placed somewhere or opened by an element, so it must not be deleted. */
  activeInUse?: boolean;
  /** The names of the pages that place the chosen block, comma-separated (`pagesPlacingBlock`); "" for none. */
  activePages?: string;
  /** The site's pages a freeform block's buttons and links can lead to (`pageLinkOptions`). */
  pageOptions?: readonly PageLinkOption[];
  /** The document's form ids, for a contact-form block's «Ποια φόρμα». */
  formIds?: string[];
  /** The document's vertical: a block's fields are drawn as the same section's on a page (`SectionPropsEditor`). */
  vertical?: Content["vertical"];
  /** A linked site: the block's fields are locked, the block buttons are not. */
  readOnly?: boolean;
  /** The editor of a saved component's tree (a `parts` block); absent = its spec note. */
  partsEditor?: (id: string, block: Blocks[string], blocks: Blocks) => ReactNode;
}) {
  const ids = Object.keys(blocks);
  const active = activeBlockId ? blocks[activeBlockId] : null;

  if (ids.length === 0) {
    return (
      <p className="field-desc">
        {ui(
          "Δεν υπάρχουν κοινές ενότητες ακόμη. Μια κοινή ενότητα εμφανίζεται σε πολλές σελίδες με το ίδιο περιεχόμενο. Για να φτιάξετε μία, στις «Ενότητες» πατήστε τη λαβή ⋮⋮ της ενότητας που θέλετε και διαλέξτε «Αποθήκευση ως κοινή ενότητα…».",
        )}
      </p>
    );
  }

  return (
    <div className="field-group">
      <p className="field-desc">
        {ui(
          "Για να προσθέσετε μια κοινή ενότητα σε μια σελίδα, επιλέξτε «Προσθήκη ενότητας…» και την κατηγορία «Κοινές ενότητες». Οι αλλαγές μιας κοινής ενότητας ισχύουν σε κάθε σελίδα που τη δείχνει.",
        )}
      </p>
      <BlocksLibraryPanelTabs ids={ids} blocks={blocks} activeBlockId={activeBlockId} onSelect={onSelect} />
      {active && activeBlockId ? (
        <BlocksLibraryPanelEditor
          key={activeBlockId}
          blocks={blocks}
          active={active}
          activeBlockId={activeBlockId}
          ids={ids}
          onChange={onChange}
          onCommit={onCommit}
          onDelete={onDelete}
          activeInUse={activeInUse}
          activePages={activePages}
          pageOptions={pageOptions}
          formIds={formIds}
          vertical={vertical}
          readOnly={readOnly}
          partsEditor={partsEditor}
        />
      ) : null}
    </div>
  );
});

/** The row of block buttons: choosing which block to look at. */
function BlocksLibraryPanelTabs({
  ids,
  blocks,
  activeBlockId,
  onSelect,
}: {
  ids: string[];
  blocks: Blocks;
  activeBlockId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="locale-tabs" role="group" aria-label={ui("Κοινές ενότητες")}>
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={activeBlockId === id}
          className={activeBlockId === id ? "locale-tab locale-tab-active" : "locale-tab"}
          onClick={() => onSelect(id)}
        >
          {id}
          {blocks[id].hidden ? ui(" (αναδυόμενο)") : ""}
        </button>
      ))}
    </div>
  );
}

/** The chosen block: its type, hidden switch, delete row and the editor of its props. */
function BlocksLibraryPanelEditor({
  blocks,
  active,
  activeBlockId,
  ids,
  onChange,
  onCommit,
  onDelete,
  activeInUse,
  activePages,
  pageOptions,
  formIds,
  vertical,
  readOnly,
  partsEditor,
}: {
  blocks: Blocks;
  active: Blocks[string];
  activeBlockId: string;
  ids: string[];
  onChange: (id: string, next: Blocks[string]) => void;
  onCommit?: (id: string, next: Blocks[string], text: string) => void;
  onDelete?: (id: string) => void;
  activeInUse: boolean;
  activePages: string;
  pageOptions?: readonly PageLinkOption[];
  formIds?: string[];
  vertical?: Content["vertical"];
  readOnly: boolean;
  partsEditor?: (id: string, block: Blocks[string], blocks: Blocks) => ReactNode;
}) {
  return (
    <fieldset className="editor-lock" disabled={readOnly}>
      <div className="field-group">
        <p className="field-desc">{ui("Τύπος: {type}", { type: ui(editorTypeLabel(active.type)) })}</p>
        <ToggleField path="blocks.hidden" value={active.hidden} onChange={(hidden) => onChange(activeBlockId, { ...active, hidden })} />
        {active.hidden && activePages ? <p className="field-desc" role="status">{hiddenBlockPagesText(activePages)}</p> : null}
        {onDelete ? <DeleteBlockRow inUse={activeInUse} onDelete={() => onDelete(activeBlockId)} /> : null}
        {active.type === PARTS_SECTION_TYPE && partsEditor ? (
          partsEditor(activeBlockId, active, blocks)
        ) : active.type === "freeform" ? (
          <ElementsAnimationsEditor
            props={active.props}
            modalBlockOptions={ids.filter((id) => blocks[id].hidden).map((id) => ({ id, label: id }))}
            pageOptions={pageOptions}
            onChange={(props) => onChange(activeBlockId, { ...active, props })}
            onCommit={onCommit ? (props, text) => onCommit(activeBlockId, { ...active, props }, text) : undefined}
          />
        ) : (
          <SectionPropsEditor
            type={active.type}
            props={active.props}
            onChange={(props) => onChange(activeBlockId, { ...active, props })}
            formIds={formIds}
            vertical={vertical}
          />
        )}
      </div>
    </fieldset>
  );
}

/** «Διαγραφή» for a block nothing uses; for one still in use, what has to go first. */
function DeleteBlockRow({ inUse, onDelete }: { inUse: boolean; onDelete: () => void }) {
  if (inUse) {
    return (
      <p className="field-desc">
        {ui(
          "Για να διαγράψετε αυτή την κοινή ενότητα, αφαιρέστε πρώτα κάθε θέση όπου εμφανίζεται, σε σελίδα ή στο «Χωρίς θέση», και κάθε κουμπί που την ανοίγει.",
        )}
      </p>
    );
  }
  return (
    <div className="field-group">
      <p className="field-desc">{ui("Αυτή η κοινή ενότητα δεν εμφανίζεται πουθενά, οπότε μπορείτε να τη διαγράψετε.")}</p>
      <button type="button" className="button-ghost" onClick={onDelete}>
        {ui("Διαγραφή")}
      </button>
    </div>
  );
}
