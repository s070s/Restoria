"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import type { SchematicBox } from "@/lib/field-spec";
import { editorComponents } from "@/lib/parts/component-edits";
import { treeSchematic } from "@/lib/parts/schematic";
import type { Part } from "@/lib/parts/schema";
import { emptyStarter, presetStarter, READY_PRESETS } from "@/lib/parts/starters";
import { propsWithRoot } from "@/lib/parts/tree-edit";
import { COMPONENT_CATEGORIES, PARTS_SECTION_TYPE, type ComponentCategory } from "@/lib/parts/tokens";
import type { Content } from "@/lib/schema";
import { editorTypeLabel, insertSection, replacePage, type SectionEntry } from "@/lib/section-ops";
import { foldText } from "@/lib/text-fold";
import { ui } from "@/lib/ui-text";
import { categoryLabel, COMPONENT_CATEGORY_LABELS } from "./component-dialogs";
import { useEditor } from "./editor-context";
import { SchematicSvg } from "./field-kit-lists";
import type { LibraryListEntry } from "./host";
import { PlaceholderBlocks } from "./ui-kit/placeholder";

/**
 * The «Στοιχεία» tab of «Προσθήκη ενότητας…» (plan 42 phase 4, DESIGN §4.2 «Start»): the site's saved components
 * and the Owner's library, with a search and the category chips, each card with its small picture
 * (`treeSchematic`), and the group «Νέα σύνθεση» — «Κενή σύνθεση» or «Πρότυπο: …», a copy of a preset — which
 * inserts a «Σύνθεση» section to build in. A card is picked, then added with the dialog's «Προσθήκη» (UXF-32), and
 * the search box is the dialog's (`section-catalogue.tsx`), shared with «Ενότητες».
 *
 * - A site component is placed as a synced block (its edits reach every place).
 * - A library component is first copied into the site (`POST …/components`, the route saves the site), then the
 *   copy is placed here (`EditorLibrary.run`); the library and «Νέα σύνθεση» are the Owner's (D9 a), so a
 *   read-only site lists only the site's own components.
 */

/** One card of the tab. */
interface ComponentCard {
  key: string;
  title: string;
  detail: string;
  category: string;
  schematic: readonly SchematicBox[];
  choose: () => void;
}

/** Whether a card matches the typed search (every word, in its name or category) and the chosen category. */
function matches(card: ComponentCard, query: string, category: ComponentCategory | null): boolean {
  if (category !== null && card.category !== category) return false;
  const words = foldText(query).split(" ").filter(Boolean);
  const haystack = foldText(`${card.title} ${categoryLabel(card.category)}`);
  return words.every((word) => haystack.includes(word));
}

/** The library as the tab shows it: its list, then each newest version's tree for the pictures. */
type LibraryState = { status: "loading" } | { status: "failed"; message: string } | { status: "ready"; entries: LibraryListEntry[]; trees: Record<string, Part> };

function useLibraryList(): LibraryState | null {
  const { library } = useEditor();
  const [state, setState] = useState<LibraryState>({ status: "loading" });
  useEffect(() => {
    if (!library) return;
    let alive = true;
    void library.commands.list().then(async (listed) => {
      if (!listed.ok) {
        if (alive) setState({ status: "failed", message: listed.message });
        return;
      }
      const answers = await Promise.all(listed.value.map((entry) => library.commands.entry(entry.id)));
      const trees: Record<string, Part> = {};
      for (const answer of answers) if (answer.ok) trees[answer.value.id] = answer.value.root;
      if (alive) setState({ status: "ready", entries: listed.value, trees });
    });
    return () => {
      alive = false;
    };
  }, [library]);
  return library ? state : null;
}

/** The card picked so far: the dialog's «Προσθήκη» calls `add` (the same pick-then-add step as «Ενότητες»). */
export interface ComponentChoice {
  key: string;
  add: () => void;
}

/**
 * Runs `task` unless one started through the same `lock` is still running, and says when it starts and ends. The
 * lock is a ref read when the press happens: a card keeps the handler of the render it was picked in, whose copy
 * of the busy state is old by the time «Προσθήκη» is pressed (a second press would copy the component twice).
 * Returns whether `task` ran.
 */
export async function runExclusive(lock: { current: boolean }, onBusyChange: (busy: boolean) => void, task: () => Promise<void>): Promise<boolean> {
  if (lock.current) return false;
  lock.current = true;
  onBusyChange(true);
  try {
    await task();
  } finally {
    lock.current = false;
    onBusyChange(false);
  }
  return true;
}

/** Whether a picked card is still among the cards the search and the category leave (else the pick is dropped, not added unseen). */
export function choiceIsShown(chosenKey: string | null, shownKeys: readonly string[]): boolean {
  return chosenKey === null || shownKeys.includes(chosenKey);
}

/**
 * The line under an empty group. When the group has no card at all (`total` 0) it says how to get one; when a search or
 * a category chip hides every card it stays «Κανένα στοιχείο.» (UXF2-B4-E).
 */
export function emptyListText(group: "site" | "library", total: number): string {
  if (total > 0) return ui("Κανένα στοιχείο.");
  if (group === "library") return ui("Η βιβλιοθήκη σας δεν έχει ακόμη στοιχεία.");
  return ui("Ο ιστότοπος δεν έχει ακόμη αποθηκευμένα στοιχεία. Φτιάξτε μια «Νέα σύνθεση», διαλέξτε ένα κουτί της και πατήστε «Αποθήκευση στοιχείου».");
}

/**
 * The rows of the «Βιβλιοθήκη» group: placeholder cards while loading, a failure line, else the cards the search and the chip leave, or the
 * empty line when they leave none. `total` is how many cards the library has before the search (see `emptyListText`).
 */
export function LibraryGroupBody({ state, total, cards }: { state: LibraryState; total: number; cards: readonly ReactNode[] }) {
  if (state.status === "loading") {
    return (
      <>
        <li role="status" className="kit-visually-hidden">
          {ui("Φόρτωση…")}
        </li>
        <PlaceholderBlocks count={3} shape="card" item="li" />
      </>
    );
  }
  if (state.status === "failed") return <EmptyLine text={state.message} />;
  if (cards.length === 0) return <EmptyLine text={emptyListText("library", total)} />;
  return <>{cards}</>;
}

export function ComponentsPicker({
  content,
  at,
  pageSlug,
  query,
  category,
  onCategoryChange,
  chosenKey,
  onChoose,
  onBusyChange,
  onInsert,
  onClose,
}: {
  content: Content;
  at: number;
  /** The page the picker inserts into (found again in the document a library insert saved). */
  pageSlug: string;
  /** The dialog's one search box, shared with «Ενότητες». */
  query: string;
  /** The category chip pressed (the dialog clears it when a search is typed, as it does the sections' one). */
  category: ComponentCategory | null;
  onCategoryChange: (category: ComponentCategory | null) => void;
  /** The key of the card picked so far, or `null`. */
  chosenKey: string | null;
  /** The card picked, or `null` when the pick is no longer among the cards shown. */
  onChoose: (choice: ComponentChoice | null) => void;
  /** A library copy started or ended: the dialog's «Προσθήκη» is off while one runs. */
  onBusyChange?: (busy: boolean) => void;
  onInsert: (entry: SectionEntry) => void;
  onClose: () => void;
}) {
  const { library, announce } = useEditor();
  const libraryState = useLibraryList();
  const [busy, setBusy] = useState(false);
  const busyLock = useRef(false);
  const reportBusy = (next: boolean) => {
    setBusy(next);
    onBusyChange?.(next);
  };
  const [failure, setFailure] = useState<string | null>(null);

  const siteCards: ComponentCard[] = editorComponents(content.blocks).map((component) => ({
    key: `site:${component.blockId}`,
    title: component.info?.name ?? component.blockId,
    detail: component.info?.from ? ui("Από τη βιβλιοθήκη, έκδοση {version}", { version: component.info.version }) : ui("Του ιστότοπου"),
    category: component.info?.category ?? "other",
    schematic: treeSchematic(component.root),
    choose: () => onInsert({ $ref: component.blockId, mode: "synced", props: null }),
  }));

  function insertFromLibrary(entry: LibraryListEntry) {
    if (!library) return;
    void runExclusive(busyLock, reportBusy, async () => {
      setFailure(null);
      const result = await library.run(
        (ifMatch) => library.commands.insert({ id: entry.id, ifMatch }),
        (doc, value) => {
          const page = doc.pages.find((candidate) => candidate.slug === pageSlug);
          if (!page) return null;
          const placed = insertSection(page, at, { $ref: value.blockId, mode: "synced", props: null });
          return { doc: replacePage(doc, placed), text: ui("Το στοιχείο «{name}» αντιγράφηκε στον ιστότοπο και μπήκε στη σελίδα.", { name: entry.name }) };
        },
      );
      if (!result.ok) {
        setFailure(result.message);
        announce(result.message);
        return;
      }
      onClose();
    });
  }

  const libraryCards: ComponentCard[] =
    libraryState?.status === "ready"
      ? libraryState.entries.map((entry) => ({
          key: `library:${entry.id}`,
          title: entry.name,
          detail: ui("Βιβλιοθήκη, έκδοση {version}", { version: entry.latest }),
          category: entry.category,
          schematic: libraryState.trees[entry.id] ? treeSchematic(libraryState.trees[entry.id]) : [],
          choose: () => insertFromLibrary(entry),
        }))
      : [];

  const shownSite = siteCards.filter((card) => matches(card, query, category));
  const shownLibrary = libraryCards.filter((card) => matches(card, query, category));
  const newSection = (root: Part) => onInsert({ type: PARTS_SECTION_TYPE, props: propsWithRoot({}, root) });
  const newCards: ComponentCard[] = [
    { key: "new:empty", title: ui("Κενή σύνθεση"), detail: ui("Ξεκινά άδεια"), category: "other", schematic: [], choose: () => newSection(emptyStarter()) },
    ...READY_PRESETS.flatMap((type) => {
      const root = presetStarter(type);
      if (!root) return [];
      return [
        {
          key: `new:preset:${type}`,
          title: ui("Πρότυπο: {name}", { name: ui(editorTypeLabel(type)) }),
          detail: ui("Νέα σύνθεση"),
          category: "other",
          schematic: treeSchematic(root),
          choose: () => newSection(root),
        },
      ];
    }),
  ];
  // A pick the search or the chip has since hidden is dropped: «Προσθήκη» never adds a card nobody can see.
  const shownKeys = [...shownSite, ...shownLibrary, ...newCards].map((card) => card.key);
  const pickIsShown = choiceIsShown(chosenKey, shownKeys);
  useEffect(() => {
    if (!pickIsShown) onChoose(null);
  }, [pickIsShown, onChoose]);
  // A card is picked first (a click, Enter or Space) and added with the dialog's «Προσθήκη» (or a double click),
  // as a row of «Ενότητες» is: a mis-click no longer inserts, and a library copy is saved only on purpose.
  const renderCard = (card: ComponentCard) => (
    <Card
      key={card.key}
      title={card.title}
      detail={card.detail}
      schematic={card.schematic}
      chosen={chosenKey === card.key}
      onPick={() => onChoose({ key: card.key, add: card.choose })}
      onAdd={card.choose}
      disabled={busy}
    />
  );

  return (
    <div className="field-group" aria-busy={busy || undefined}>
      <style href="admin-components-picker" precedence="default">
        {CARD_STYLES}
      </style>
      <ComponentsPickerCategories category={category} onCategoryChange={onCategoryChange} />
      <ComponentsPickerFailure failure={failure} />
      <ComponentsPickerSite shown={shownSite} total={siteCards.length} renderCard={renderCard} />
      {libraryState ? (
        <CardGroup title={ui("Βιβλιοθήκη")}>
          <LibraryGroupBody state={libraryState} total={libraryCards.length} cards={shownLibrary.map(renderCard)} />
        </CardGroup>
      ) : null}
      <ComponentsPickerNew cards={newCards} renderCard={renderCard} />
    </div>
  );
}

/** The category chips: «Όλες» and one per category. */
function ComponentsPickerCategories({ category, onCategoryChange }: { category: ComponentCategory | null; onCategoryChange: (category: ComponentCategory | null) => void }) {
  return (
    <div className="picker-categories" role="group" aria-label={ui("Κατηγορία")}>
      <ChipButton label={ui("Όλες")} pressed={category === null} onPress={() => onCategoryChange(null)} />
      {COMPONENT_CATEGORIES.map((option) => (
        <ChipButton key={option} label={ui(COMPONENT_CATEGORY_LABELS[option])} pressed={category === option} onPress={() => onCategoryChange(option)} />
      ))}
    </div>
  );
}

/** The refusal of the last library copy, when there is one. */
function ComponentsPickerFailure({ failure }: { failure: string | null }) {
  if (!failure) return null;
  return (
    <p role="alert" className="save-status save-status-error">
      {failure}
    </p>
  );
}

/** The group of the site's own components. */
function ComponentsPickerSite({ shown, total, renderCard }: { shown: readonly ComponentCard[]; total: number; renderCard: (card: ComponentCard) => ReactNode }) {
  return (
    <CardGroup title={ui("Του ιστότοπου")}>
      {shown.length > 0 ? shown.map(renderCard) : <EmptyLine text={emptyListText("site", total)} />}
    </CardGroup>
  );
}

/** The «Νέα σύνθεση» group. */
function ComponentsPickerNew({ cards, renderCard }: { cards: readonly ComponentCard[]; renderCard: (card: ComponentCard) => ReactNode }) {
  // The «Σύνθεση» builder under one name: an empty one, or a copy of a preset.
  return <CardGroup title={ui("Νέα σύνθεση")}>{cards.map(renderCard)}</CardGroup>;
}

function ChipButton({ label, pressed, onPress }: { label: string; pressed: boolean; onPress: () => void }) {
  return (
    <button type="button" className={pressed ? "locale-tab locale-tab-active" : "locale-tab"} aria-pressed={pressed} onClick={onPress}>
      {label}
    </button>
  );
}

function CardGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="picker-group-title">{title}</h3>
      <ul className="picker-grid">{children}</ul>
    </section>
  );
}

function EmptyLine({ text }: { text: string }) {
  return <li className="field-desc">{text}</li>;
}

/** One card: its picture, name and detail; a toggle that says whether it is the picked one (`aria-pressed`). */
function Card({
  title,
  detail,
  schematic,
  chosen,
  onPick,
  onAdd,
  disabled,
}: {
  title: string;
  detail: string;
  schematic: readonly SchematicBox[];
  chosen: boolean;
  onPick: () => void;
  onAdd: () => void;
  disabled?: boolean;
}) {
  return (
    <li>
      <button type="button" className="picker-card" aria-pressed={chosen} disabled={disabled} onClick={onPick} onDoubleClick={onAdd}>
        {schematic.length > 0 ? <SchematicSvg boxes={schematic} /> : null}
        <span className="picker-card-title">{title}</span>
        <span className="picker-card-detail">{detail}</span>
      </button>
    </li>
  );
}

// The card's own rules (they were the old picker's, which is gone): picture, name and detail stack in a column.
const CARD_STYLES = `
.picker-grid .picker-card { display: flex; flex-direction: column; gap: 0.3rem; height: 100%; }
.picker-grid .picker-card[aria-pressed="true"] { border-color: ${P.accent}; background: ${P.accentBg}; }
.picker-card-title { font-weight: 600; overflow-wrap: anywhere; }
.picker-card-detail { font-size: 0.8rem; color: ${P.muted}; overflow-wrap: anywhere; }
.picker-card .variant-schematic { max-width: 9rem; }
`;
