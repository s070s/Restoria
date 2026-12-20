"use client";

import { GripVertical } from "lucide-react";
import { memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type RefObject } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { normalizeBlockId, validateBlockId } from "@/lib/block-id";
import { placesHiddenBlock, resolveSectionEntry } from "@/lib/content-resolve";
import { ariaKeyShortcuts, isApplePlatform, OUTLINE_ATTRIBUTE, shortcutLabel } from "@/lib/editor-shortcuts";
import { specFor } from "@/lib/field-specs";
import { moveAnnouncement, quoted } from "@/lib/outline-dnd";
import type { Content } from "@/lib/schema";
import { carryKey, sectionKey } from "@/lib/section-keys";
import {
  canHideSection,
  indexOfKey,
  isSectionHidden,
  isSectionMotionOff,
  moveSection,
  replacePage,
  sectionLockReason,
  sectionRowLabel,
  type Page,
  type SectionEntry,
} from "@/lib/section-ops";
import type { Locale } from "@/lib/types";
import { ui } from "@/lib/ui-text";
import { Dialog } from "./dialogs";
import { MoreHint } from "./more-hint";
import { SaveAsBlockDialogActions, SaveAsBlockDialogMode, SaveAsBlockDialogName } from "./outline-parts";
import { useEditor, type SectionCommand } from "./editor-context";
import { MenuButton, type MenuCommand } from "./menubar";
import type { EditorShortcut } from "./preview/protocol";
import { REORDER_ROW, usePointerReorder, type PointerReorder } from "./pointer-reorder";

/**
 * The section outline of the active page (plan 34, DESIGN §4.4): an `<ol>` with one row per section. A row holds
 * two sibling buttons — never one inside the other — the ⋮⋮ handle and the row itself:
 *
 * - The **handle** drags the row (`usePointerReorder`: mouse, pen and touch alike, with an insertion line) and,
 *   pressed without moving, opens the row's menu (`MenuButton`) — the drag's keyboard and single-pointer
 *   alternative (WCAG 2.5.7): Μετακίνηση πάνω / κάτω / στην αρχή / στο τέλος, Προσθήκη πάνω… / από
 *   κάτω…, Διπλότυπο ενότητας, Απόκρυψη or Εμφάνιση, Αποθήκευση ως κοινή ενότητα… and Διαγραφή. Its accessible name
 *   is «Ενέργειες ενότητας {n}: {label}», so no two handles read alike.
 * - The **row button** selects the section (`aria-current` while it is the selected one). Its text is the
 *   section's type and its first own text (`sectionRowLabel`), plus «Κρυφή» for a hidden one.
 *
 * Above every row, and after the last one, a «+» opens the insert picker at that position. An empty page says
 * so and offers one large «Προσθήκη ενότητας».
 *
 * Every command runs in the frame (`sectionCommand`), which announces it, offers «Αναίρεση» in the notice line
 * and puts the focus back on the row; a drop goes through the frame's `commit` for the same reason. A read-only
 * site keeps only the row buttons.
 */

/** A section's name as its outline row words it (`sectionRowLabel`): the row, the settings' caption, every announcement. */
export function outlineLabel(entry: SectionEntry, locale: Locale, blocks: Content["blocks"]): string {
  return sectionRowLabel(entry, entrySpec(entry, blocks), locale, blocks);
}

/** A section's field spec: its own type's, or its block's (`undefined` for a block that is gone, or a type without one). */
export function entrySpec(entry: SectionEntry, blocks: Content["blocks"]) {
  const type = resolveSectionEntry({ blocks }, entry)?.type;
  return type ? specFor(type) : undefined;
}

/** The handle's accessible name: the row's position and label, so every handle of a page reads differently. */
export function handleName(index: number, label: string): string {
  return ui("Ενέργειες ενότητας {position}: {name}", { position: index + 1, name: label });
}

/** The accessible name of the «+» that inserts at raw index `at`. */
export function insertName(at: number): string {
  return ui("Προσθήκη ενότητας στη θέση {position}", { position: at + 1 });
}

/**
 * The ⋮⋮ menu of row `index` of `page`. `run` is the frame's `sectionCommand`; items that cannot act where the row
 * stands (a move past either end) are `disabled` — still
 * focusable, so a keyboard user can read them. `saveAsBlock` is the «Αποθήκευση ως κοινή ενότητα…» handler, always
 * given by the outline (UXF2-B4-E); only an inline section — not a block placement — can become a block.
 */
export function rowMenuItems({
  page,
  index,
  mac,
  run,
  saveAsBlock,
}: {
  page: Page;
  index: number;
  mac: boolean;
  run: (command: SectionCommand, index: number) => void;
  saveAsBlock?: (key: string) => void;
}): MenuCommand[] {
  const entry = page.sections[index];
  if (!entry) return [];
  const last = page.sections.length - 1;
  const hidden = isSectionHidden(entry);
  const lockReason = sectionLockReason(page, index) ?? undefined;
  const shortcut = (action: EditorShortcut) => ({ text: shortcutLabel(action, mac), aria: ariaKeyShortcuts(action, mac) });
  const command = (label: string, name: SectionCommand, extra: Partial<MenuCommand> = {}): MenuCommand => ({
    label,
    onSelect: () => run(name, index),
    ...extra,
  });
  return [
    command("Μετακίνηση πάνω", "move-up", { disabled: index === 0, shortcut: shortcut("move-up") }),
    command("Μετακίνηση κάτω", "move-down", { disabled: index === last, shortcut: shortcut("move-down") }),
    command("Στην αρχή", "move-start", { disabled: index === 0 }),
    command("Στο τέλος", "move-end", { disabled: index === last }),
    command("Προσθήκη πάνω…", "insert-before", { separatorBefore: true }),
    command("Προσθήκη κάτω…", "insert-after"),
    command("Διπλότυπο ενότητας", "duplicate", { separatorBefore: true, shortcut: shortcut("duplicate") }),
    command(hidden ? "Εμφάνιση ενότητας" : "Απόκρυψη ενότητας", "toggle-hidden", {
      id: "toggle-hidden",
      disabled: !hidden && !canHideSection(page, index),
      hint: lockReason,
      shortcut: shortcut("toggle-hidden"),
    }),
    // «Χωρίς κίνηση»: a tick while the section keeps still (DRK1112). Only an inline section has the key.
    ...("type" in entry
      ? [
          command("Χωρίς κίνηση", "toggle-motion", {
            id: "toggle-motion",
            kind: "checkbox" as const,
            checked: isSectionMotionOff(entry),
            hint: "Η ενότητα μένει ακίνητη: δεν εμφανίζεται με κίνηση και δεν ανασηκώνεται, όποια κίνηση κι αν έχει ο ιστότοπος.",
          }),
          // «Κίνηση ενότητας…» (RS-ANIM-05): opens the animation panel in the section's settings.
          command("Κίνηση ενότητας…", "edit-animation", { id: "edit-animation" }),
        ]
      : []),
    ...(saveAsBlock && "type" in entry ? [{ label: "Αποθήκευση ως κοινή ενότητα…", onSelect: () => saveAsBlock(sectionKey(entry)) }] : []),
    command("Διαγραφή ενότητας", "delete", { separatorBefore: true, danger: true, shortcut: shortcut("delete"), disabled: lockReason !== undefined, hint: lockReason }),
  ];
}

/**
 * What dropping row `from` of `page` at index `to` does: the document with the row moved, the sentence to
 * announce, and the moved section's key — or `null` when the drop moves nothing.
 */
export function droppedRow(content: Content, page: Page, from: number, to: number, locale: Locale): { doc: Content; text: string; key: string } | null {
  const entry = page.sections[from];
  const doc = replacePage(content, moveSection(page, from, to));
  if (!entry || doc === content) return null;
  return { doc, text: moveAnnouncement(outlineLabel(entry, locale, content.blocks), from, to), key: sectionKey(entry) };
}

/**
 * The document after «Αποθήκευση ως κοινή ενότητα…»: the inline section `key` of page `slug` becomes the shared block
 * `blockId`, and its row a placement of that block — following it (`synced`) or keeping its own copy of the
 * props (`copy`) — with the same key, so the selection and the row stay where they are, and hidden if it was.
 * `null` when the section is no longer on the page, or is a block placement already.
 */
export function saveSectionAsBlock(content: Content, slug: string, key: string, blockId: string, mode: "synced" | "copy"): Content | null {
  const page = content.pages.find((candidate) => candidate.slug === slug);
  const index = page ? indexOfKey(page, key) : -1;
  const entry = page && index >= 0 ? page.sections[index] : undefined;
  if (!page || !entry || !("type" in entry)) return null;
  const placement: SectionEntry = { $ref: blockId, mode, props: mode === "copy" ? entry.props : null };
  if (entry.hidden) placement.hidden = true;
  const sections = page.sections.slice();
  sections[index] = carryKey(entry, placement);
  return {
    ...replacePage(content, { ...page, sections }),
    blocks: { ...content.blocks, [blockId]: { type: entry.type, props: entry.props, hidden: false } },
  };
}

/** What `usePointerReorder` puts on a row's handle. */
type HandleProps = ReturnType<PointerReorder["handleProps"]>;

/**
 * A row handle's event props that ask `current()` for the latest handlers when the event comes: a memoised row
 * keeps them across renders, and they still reach the latest drop handler (and with it the latest document).
 */
function delegatedHandleProps(current: () => HandleProps): Omit<HandleProps, "style"> {
  return {
    onPointerDown: (event) => current().onPointerDown(event),
    onPointerMove: (event) => current().onPointerMove(event),
    onPointerUp: (event) => current().onPointerUp(event),
    onPointerCancel: (event) => current().onPointerCancel(event),
    onLostPointerCapture: (event) => current().onLostPointerCapture(event),
    onClickCapture: (event) => current().onClickCapture(event),
  };
}

interface OutlineRowProps {
  sectionKey: string;
  index: number;
  label: string;
  current: boolean;
  hidden: boolean;
  locked: boolean;
  dragged: boolean;
  /** The handle's look: follows `locked` and whether a drag runs. */
  handleStyle: CSSProperties | undefined;
  /** The row's menu, built when it opens (`rowMenuItems` on the latest page). */
  itemsFor: (index: number) => MenuCommand[];
  handlersFor: (index: number) => Omit<HandleProps, "style">;
  onChoose: (key: string, current: boolean, keyboard: boolean) => void;
  onInsert: (at: number) => void;
}

/**
 * One row of the outline. Memoised (`sameOutlineRow`): a keystroke in one section's field draws its own row
 * again — its label may change — and leaves every other row as it was (audit 37, A-8).
 */
function OutlineRow({ sectionKey: key, index, label, current, hidden, locked, dragged, handleStyle, itemsFor, handlersFor, onChoose, onInsert }: OutlineRowProps) {
  return (
    <li className="outline-item" {...{ [REORDER_ROW]: "" }} data-dragged={dragged ? "true" : undefined}>
      {locked ? null : (
        <div className="outline-insert">
          <button type="button" className="outline-insert-button" aria-label={insertName(index)} title={insertName(index)} onClick={() => onInsert(index)}>
            +
          </button>
        </div>
      )}
      <div className="outline-row">
        {locked ? null : (
          <MenuButton
            label={handleName(index, label)}
            className="outline-handle"
            // Built when the menu opens, not on every render: a menu per row (each with its own hide check over
            // the page) is work for nothing until one is opened.
            items={() => itemsFor(index)}
            triggerProps={{ ...handlersFor(index), style: handleStyle, "data-section-key": key, "data-row-handle": "" }}
          >
            <GripVertical aria-hidden="true" size={16} />
          </MenuButton>
        )}
        <button
          type="button"
          className="outline-select"
          data-section-key={key}
          aria-current={current ? "true" : undefined}
          onClick={(event) => onChoose(key, current, event.detail === 0)}
        >
          <span className="outline-text">
            {index + 1}. {label}
          </span>
          {hidden ? <span className="outline-badge">{ui("Κρυφή")}</span> : null}
        </button>
      </div>
    </li>
  );
}

/** Whether a row draws what it drew: the same data, and a handle that looks the same (its handlers are stable). */
export function sameOutlineRow(prev: OutlineRowProps, next: OutlineRowProps): boolean {
  return (
    prev.sectionKey === next.sectionKey &&
    prev.index === next.index &&
    prev.label === next.label &&
    prev.current === next.current &&
    prev.hidden === next.hidden &&
    prev.locked === next.locked &&
    prev.dragged === next.dragged &&
    prev.handleStyle?.cursor === next.handleStyle?.cursor &&
    prev.itemsFor === next.itemsFor &&
    prev.handlersFor === next.handlersFor &&
    prev.onChoose === next.onChoose &&
    prev.onInsert === next.onInsert
  );
}

const MemoOutlineRow = memo(OutlineRow, sameOutlineRow);

/** The outline's help (UXF3-K): one visible line, and the long explanation behind «Περισσότερα» (it differs in what Enter does). */
const OUTLINE_HELP_SHORT = "Σύρετε τη λαβή ⋮⋮ ή πατήστε τη για περισσότερες ενέργειες.";
const OUTLINE_HELP_ONE_STEP =
  "Σύρετε τη λαβή ⋮⋮ μιας ενότητας για να αλλάξετε τη σειρά της, ή πατήστε τη για μετακίνηση, διπλότυπο, απόκρυψη και διαγραφή. Το «+» ανάμεσα σε δύο ενότητες προσθέτει εκεί (με το ποντίκι εμφανίζεται όταν περάσετε από πάνω)· το «+ Προσθήκη ενότητας» προσθέτει στο τέλος. Με το πληκτρολόγιο, το Enter σε μια ενότητα ανοίγει τις ρυθμίσεις της.";
const OUTLINE_HELP_TWO_STEPS =
  "Σύρετε τη λαβή ⋮⋮ μιας ενότητας για να αλλάξετε τη σειρά της, ή πατήστε τη για μετακίνηση, διπλότυπο, απόκρυψη και διαγραφή. Το «+» ανάμεσα σε δύο ενότητες προσθέτει εκεί (με το ποντίκι εμφανίζεται όταν περάσετε από πάνω)· το «+ Προσθήκη ενότητας» προσθέτει στο τέλος. Με το πληκτρολόγιο, το Enter σε μια ενότητα την επιλέγει και ένα δεύτερο Enter σας μεταφέρει στις ρυθμίσεις της.";

/** Said in the dialog when its section left the page while it was open (it is modal, so only a stale tab could). */
export const BLOCK_SECTION_GONE = "Η ενότητα δεν βρίσκεται πια στη σελίδα· η κοινή ενότητα δεν αποθηκεύτηκε.";

export function Outline({
  page,
  content,
  selectedKey,
  locale,
  onChoose,
  oneStep = false,
}: {
  page: Page;
  content: Content;
  selectedKey: string | null;
  locale: Locale;
  /**
   * A row was pressed: `current` when it is the selected one already, `keyboard` when it was pressed with
   * Enter or Space (a click event without a pointer press, `detail === 0`).
   */
  onChoose: (key: string, current: boolean, keyboard: boolean) => void;
  /** The «Ενότητες» popover: Enter on a row goes straight into its settings, and the hint says so. */
  oneStep?: boolean;
}) {
  const { readOnly, sectionCommand, openInsert, commit, select } = useEditor();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [mac] = useState(() => typeof navigator !== "undefined" && isApplePlatform(navigator.platform || navigator.userAgent || ""));
  // The modal «Αποθήκευση ως κοινή ενότητα…» remembers its section by key and finds it again on submit.
  const [blockFor, setBlockFor] = useState<string | null>(null);
  const blockIndex = blockFor === null ? -1 : indexOfKey(page, blockFor);

  // A dropped row's DOM node is put back in its new place, which can take the keyboard off its handle: the
  // handle gets it back once the new order is drawn.
  const dropped = useRef<string | null>(null);
  // A read-only site takes no structural command.
  const locked = readOnly;

  const reorder = usePointerReorder({
    listRef: wrapRef,
    disabled: locked,
    onMove: (from, to) => {
      const drop = droppedRow(content, page, from, to, locale);
      if (!drop) return;
      dropped.current = drop.key;
      commit(drop.doc, drop.text);
      select({ key: drop.key, scroll: true });
    },
  });
  useEffect(() => {
    const key = dropped.current;
    dropped.current = null;
    if (key) wrapRef.current?.querySelector<HTMLElement>(`[data-row-handle][data-section-key="${key}"]`)?.focus();
  }, [page.sections]);

  const count = page.sections.length;
  const saveAsBlock = setBlockFor;

  // The latest render's page, document and handlers, read when a row's menu opens or its handle is used — so a
  // row that was not drawn again (`OutlineRow` is memoised) never acts on an older document.
  const latest = useRef({ page, content, saveAsBlock, reorder, onChoose });
  useLayoutEffect(() => {
    latest.current = { page, content, saveAsBlock, reorder, onChoose };
  });
  const itemsFor = useCallback(
    (index: number) => {
      const now = latest.current;
      return rowMenuItems({ page: now.page, index, mac, run: sectionCommand, saveAsBlock: now.saveAsBlock });
    },
    [mac, sectionCommand],
  );
  const handlersFor = useCallback((index: number) => delegatedHandleProps(() => latest.current.reorder.handleProps(index)), []);
  const choose = useCallback((key: string, current: boolean, keyboard: boolean) => latest.current.onChoose(key, current, keyboard), []);
  // The handle's look depends only on whether the list is locked and whether a drag runs.
  const handleStyle = reorder.handleProps(0).style;

  return (
    <>
      <style href="admin-outline" precedence="default">
        {OUTLINE_STYLES}
      </style>
      {count === 0 ? (
        <OutlineEmpty locked={locked} onAddFirst={() => openInsert(0)} />
      ) : (
        <OutlineRows
          wrapRef={wrapRef}
          page={page}
          content={content}
          locale={locale}
          selectedKey={selectedKey}
          locked={locked}
          reorder={reorder}
          handleStyle={handleStyle}
          itemsFor={itemsFor}
          handlersFor={handlersFor}
          onChoose={choose}
          onInsert={openInsert}
        />
      )}
      {locked || count === 0 ? null : <OutlineAddButton count={count} onInsert={openInsert} />}
      {count > 0 && !locked ? <OutlineHelp oneStep={oneStep} /> : null}
      {blockFor !== null ? (
        <SaveAsBlockDialog
          label={blockIndex >= 0 ? outlineLabel(page.sections[blockIndex], locale, content.blocks) : ""}
          existing={Object.keys(content.blocks)}
          onSubmit={(blockId, mode) => {
            const doc = saveSectionAsBlock(content, page.slug, blockFor, blockId, mode);
            if (!doc) return ui(BLOCK_SECTION_GONE);
            const label = outlineLabel(page.sections[blockIndex], locale, content.blocks);
            commit(doc, ui("Η ενότητα {name} αποθηκεύτηκε ως κοινή ενότητα «{blockId}».", { name: quoted(label), blockId }));
            setBlockFor(null);
            return null;
          }}
          onClose={() => setBlockFor(null)}
        />
      ) : null}
    </>
  );
}

/** The empty page: its line, and for an editable site the large «Προσθήκη ενότητας». */
function OutlineEmpty({ locked, onAddFirst }: { locked: boolean; onAddFirst: () => void }) {
  return (
    <div className="empty-state">
      <p className="field-desc">{ui("Η σελίδα δεν έχει ακόμη ενότητες.")}</p>
      {locked ? null : (
        <button type="button" className="button-primary outline-add-first" data-outline-add="" onClick={onAddFirst}>
          {ui("Προσθήκη ενότητας")}
        </button>
      )}
    </div>
  );
}

/** The list of rows with the drag's insertion line. */
function OutlineRows({
  wrapRef,
  page,
  content,
  locale,
  selectedKey,
  locked,
  reorder,
  handleStyle,
  itemsFor,
  handlersFor,
  onChoose,
  onInsert,
}: {
  wrapRef: RefObject<HTMLDivElement | null>;
  page: Page;
  content: Content;
  locale: Locale;
  selectedKey: string | null;
  locked: boolean;
  reorder: PointerReorder;
  handleStyle: OutlineRowProps["handleStyle"];
  itemsFor: OutlineRowProps["itemsFor"];
  handlersFor: OutlineRowProps["handlersFor"];
  onChoose: OutlineRowProps["onChoose"];
  onInsert: OutlineRowProps["onInsert"];
}) {
  return (
    <div ref={wrapRef} className="outline-wrap">
      <ol className="outline-list" {...{ [OUTLINE_ATTRIBUTE]: "" }}>
        {page.sections.map((entry, index) => {
          const key = sectionKey(entry);
          return (
            <MemoOutlineRow
              key={key}
              sectionKey={key}
              index={index}
              label={outlineLabel(entry, locale, content.blocks)}
              current={key === selectedKey}
              // A placed pop-up block is not drawn on the page either (audit 38 FREE-4).
              hidden={isSectionHidden(entry) || placesHiddenBlock(content, entry)}
              locked={locked}
              dragged={reorder.dragging === index}
              handleStyle={handleStyle}
              itemsFor={itemsFor}
              handlersFor={handlersFor}
              onChoose={onChoose}
              onInsert={onInsert}
            />
          );
        })}
      </ol>
      {reorder.lineStyle ? <div style={reorder.lineStyle} aria-hidden="true" /> : null}
    </div>
  );
}

/** «+ Προσθήκη ενότητας» below the last row: adds at the end. */
function OutlineAddButton({ count, onInsert }: { count: number; onInsert: OutlineRowProps["onInsert"] }) {
  return (
    <div className="section-add">
      <button type="button" className="button-ghost" data-outline-add="" aria-label={insertName(count)} onClick={() => onInsert(count)}>
        {ui("+ Προσθήκη ενότητας")}
      </button>
    </div>
  );
}

/** The one-line help with its «Περισσότερα» explanation; its wording follows what Enter does. */
function OutlineHelp({ oneStep }: { oneStep: boolean }) {
  return (
    <p className="field-desc">
      <MoreHint hint={{ short: OUTLINE_HELP_SHORT, more: oneStep ? OUTLINE_HELP_ONE_STEP : OUTLINE_HELP_TWO_STEPS }} about={ui("Ενότητες")} />
    </p>
  );
}

/**
 * «Αποθήκευση ως κοινή ενότητα…»: the block's name (normalised to a plain id, shown as it will be saved) and whether
 * this row follows the block or keeps its own copy. Modal, so nothing can move the section while it is open.
 * `onSubmit` answers a sentence when it could not save, else `null` (the caller closes the dialog).
 */
function SaveAsBlockDialog({
  label,
  existing,
  onSubmit,
  onClose,
}: {
  label: string;
  existing: readonly string[];
  onSubmit: (blockId: string, mode: "synced" | "copy") => string | null;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"synced" | "copy">("synced");
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const blockId = normalizeBlockId(name);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(validateBlockId(blockId, existing, name) ?? onSubmit(blockId, mode));
  };
  return (
    <Dialog
      open
      lightDismiss={false}
      title="Αποθήκευση ως κοινή ενότητα"
      description={ui("Η ενότητα {name} γίνεται κοινή ενότητα: μπορείτε να την τοποθετήσετε και σε άλλες σελίδες από «Προσθήκη ενότητας…».", { name: quoted(label) })}
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate>
        <SaveAsBlockDialogName
          id={id}
          hintId={hintId}
          errorId={errorId}
          name={name}
          blockId={blockId}
          error={error}
          onNameChange={(value) => {
            setName(value);
            setError(null);
          }}
        />
        <SaveAsBlockDialogMode id={id} mode={mode} onModeChange={setMode} />
        <SaveAsBlockDialogActions blockId={blockId} onClose={onClose} />
      </form>
    </Dialog>
  );
}

export const OUTLINE_STYLES = `
.outline-wrap { position: relative; }
.outline-wrap .outline-list { gap: 0; }
.outline-item { display: flex; flex-direction: column; }
.outline-insert { display: flex; align-items: center; gap: 0.4rem; min-height: 28px; }
.outline-insert::before, .outline-insert::after { content: ""; flex: 1; border-top: 1px dashed ${P.border}; }
.outline-insert-button { flex: none; width: 28px; height: 24px; padding: 0; font: inherit; font-size: 1rem; line-height: 1; border: 1px solid ${P.control}; border-radius: 999px; background: ${P.surface}; color: ${P.ink}; cursor: pointer; }
.outline-insert-button:hover { background: ${P.surfaceAlt}; }
/* With a mouse the «+» points take no row height: one sits on the line between two rows and shows when the pointer or the keyboard is there (a touch screen keeps its own, below). While one is hidden it takes no clicks, so the row under it keeps its whole area.
   A touch screen keeps its dashed «+» lines, 44 px each (accepted): they show where a section goes without opening a menu (the row's ⋮⋮ menu also has «Προσθήκη πάνω…» / «Προσθήκη κάτω…»). */
@media (hover: hover) {
  .outline-insert { position: relative; height: 0; min-height: 0; }
  .outline-insert::before, .outline-insert::after { content: none; }
  .outline-insert-button { position: absolute; top: -12px; left: 50%; z-index: 1; transform: translateX(-50%); opacity: 0; pointer-events: none; }
  .outline-item:hover .outline-insert-button, .outline-insert:focus-within .outline-insert-button { opacity: 1; pointer-events: auto; }
}
/* «+ Προσθήκη ενότητας» stays at the bottom of the popover while the rows scroll. */
.outline-popover-body > .section-add { position: sticky; bottom: 0; z-index: 2; padding: var(--rs-space-1) 0; background: ${P.surface}; }
.outline-row { display: flex; align-items: stretch; gap: 0.3rem; }
.outline-row .admin-menu-button { display: flex; }
.outline-row .outline-select { flex: 1; min-width: 0; width: auto; }
.outline-handle { flex: none; width: 32px; min-height: 40px; padding: 0; font: inherit; display: inline-grid; place-items: center; border: 1px solid ${P.control}; border-radius: 6px; background: ${P.surface}; color: ${P.muted}; }
.outline-handle:hover, .outline-handle[aria-expanded="true"] { background: ${P.surfaceAlt}; color: ${P.ink}; }
.outline-item[data-dragged="true"] .outline-row { opacity: 0.5; }
.outline-add-first { min-height: 44px; padding: 0.5rem 1.5rem; font-size: 0.95rem; }
.block-mode { display: flex; flex-direction: column; gap: 0.4rem; margin: 0 0 0.9rem; padding: 0; border: none; min-width: 0; }@media (pointer: coarse) {
  .outline-insert { min-height: 44px; }
  .outline-insert-button { width: 44px; height: 44px; }
  .outline-handle { width: 44px; min-height: 44px; }
  .outline-row .outline-select { min-height: 44px; }
}
`;
