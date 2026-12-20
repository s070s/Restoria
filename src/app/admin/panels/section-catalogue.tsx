"use client";

import {
  Award,
  AtSign,
  BookAudio,
  CalendarCheck,
  CircleHelp,
  Clapperboard,
  Contact,
  FileText,
  Footprints,
  GraduationCap,
  Handshake,
  HeartCrack,
  HeartPulse,
  Hash,
  Image,
  Images,
  Layers,
  LayoutTemplate,
  Mail,
  Megaphone,
  MapPin,
  Microscope,
  MessageSquare,
  Newspaper,
  Phone,
  Podcast,
  ScrollText,
  Share2,
  ShieldCheck,
  Star,
  Stethoscope,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { pickerCatalog, pickerCount, searchPicker, type PickerGroup, type PickerItem } from "@/lib/picker-search";
import type { Content } from "@/lib/schema";
import type { SectionEntry } from "@/lib/section-ops";
import type { SectionCategory } from "@/lib/section-types";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "../field-size";
import type { ComponentCategory } from "@/lib/parts/tokens";
import { ComponentPreview } from "../component-preview";
import { ComponentsPicker, type ComponentChoice } from "../components-picker";
import { AUTOFOCUS, Dialog } from "../dialogs";
import { PHONE_QUERY } from "../editor-context";
import { FieldListStyles, SchematicSvg } from "../field-kit-lists";
import { useMediaQuery } from "../shell/frame-hooks";

type CatalogueTab = "sections" | "components";
const CATALOGUE_TABS: readonly CatalogueTab[] = ["sections", "components"];
const TAB_LABELS: Record<CatalogueTab, string> = { sections: "Ενότητες", components: "Στοιχεία" };

/**
 * One own icon per section type, for a row whose variants draw no picture (a new «Σύνθεση», «Ελεύθερη διάταξη», a
 * type without variants). A test says every type of `SECTION_TYPES` has one.
 */
export const SECTION_ICONS: Readonly<Record<string, LucideIcon>> = {
  "reviews-strip": Star,
  "presence-links": Share2,
  "cal-booking": CalendarCheck,
  prose: FileText,
  newsletter: Mail,
  "doctor-hero": Stethoscope,
  "intro-video": Video,
  services: HeartPulse,
  credentials: Award,
  insurance: ShieldCheck,
  "map-embed": MapPin,
  cv: GraduationCap,
  expertise: Microscope,
  "about-doctor": Contact,
  "contact-details": Phone,
  "contact-form": MessageSquare,
  legal: ScrollText,
  "photo-gallery": Images,
  parts: LayoutTemplate,
  freeform: Layers,
  faq: CircleHelp,
  steps: Footprints,
  "cta-band": Megaphone,
  "logo-strip": Handshake,
  numbers: Hash,
  concerns: HeartCrack,
  "video-list": Clapperboard,
  "episode-list": Podcast,
  audiobook: BookAudio,
  "social-links": AtSign,
};
/** A shared section («Κοινές ενότητες») is placed by name, so it has no section type of its own. */
const SHARED_SECTION_ICON: LucideIcon = Newspaper;
/** The last resort, for a type a newer document has and this list does not know. */
const UNKNOWN_SECTION_ICON: LucideIcon = Image;

interface SectionCatalogueProps {
  content: Content;
  /** Where the section goes: a raw index of the active page (`sections.length` appends). */
  at: number;
  /** The active page's address (a library insert finds it again in the document it saved). */
  pageSlug: string;
  onInsert: (entry: SectionEntry) => void;
  onClose: () => void;
}

/** The result line for a search (`""` while nothing is typed): how many sections match, for a polite status line (WCAG 4.1.3). */
export function pickerResultSentence(query: string, count: number): string {
  if (query.trim() === "") return "";
  if (count === 0) return ui("Καμία ενότητα δεν ταιριάζει με την αναζήτηση.");
  return count === 1 ? ui("1 ενότητα ταιριάζει με την αναζήτηση.") : ui("{count} ενότητες ταιριάζουν με την αναζήτηση.", { count });
}

/** What «Προσθήκη» does now: insert the shown section, add the picked component, or nothing (the button is off). */
type CatalogueAdd = { kind: "section"; entry: SectionEntry } | { kind: "component"; add: () => void } | null;

/**
 * The one decision behind the footer button, so what it says and what it does cannot part: a section needs a shown
 * row; a component needs a pick, and no library copy still running (a second press would copy it twice).
 */
export function catalogueAdd({
  tab,
  shown,
  componentChoice,
  componentsBusy,
}: {
  tab: CatalogueTab;
  shown: PickerItem | null;
  componentChoice: ComponentChoice | null;
  componentsBusy: boolean;
}): CatalogueAdd {
  if (tab === "sections") return shown ? { kind: "section", entry: shown.entry } : null;
  if (!componentChoice || componentsBusy) return null;
  return { kind: "component", add: componentChoice.add };
}

/** The search box's hint: what the tab being searched holds. */
export function searchPlaceholder(tab: CatalogueTab): string {
  return tab === "sections" ? ui("Αναζήτηση ενότητας…") : ui("Αναζήτηση στοιχείου…");
}

/** The item shown in the preview card: the one picked while it is among the results, else the first result. */
function shownItem(groups: readonly PickerGroup[], pickedKey: string | null): PickerItem | null {
  const items = groups.flatMap((group) => group.items);
  return items.find((item) => item.key === pickedKey) ?? items[0] ?? null;
}

/**
 * «Προσθήκη ενότητας» as a wide side sheet (plan 62 Phase 5, PHASE5 §1.6): the search first, the categories as
 * filter chips, the sections grouped in a list on the left and, on the right (not on a phone), a card with the
 * picked one's picture and words. A click, or an arrow key onto a row, picks it (Tab leaves the list); «Προσθήκη», Enter on a
 * row or in the search, or a double click inserts it at the position the sheet was opened for. «Στοιχεία» keeps the saved components and the
 * library (`components-picker.tsx`). The offer and the search are `picker-search.ts`'s, as in the old picker.
 */
export default function SectionCatalogue({ content, at, pageSlug, onInsert, onClose }: SectionCatalogueProps) {
  const [tab, setTab] = useState<CatalogueTab>("sections");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<SectionCategory | null>(null);
  // On a phone the preview card is hidden by CSS; not mounting it also stops its frame from loading.
  const phone = useMediaQuery(PHONE_QUERY);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [componentChoice, setComponentChoice] = useState<ComponentChoice | null>(null);
  const [componentCategory, setComponentCategory] = useState<ComponentCategory | null>(null);
  const [componentsBusy, setComponentsBusy] = useState(false);
  const searchId = useId();
  const tabsBase = useId();
  const tabRowRef = useRef<HTMLDivElement>(null);
  const tabId = (id: CatalogueTab) => `${tabsBase}-tab-${id}`;
  const panelId = `${tabsBase}-panel`;
  const listRef = useRef<HTMLDivElement>(null);
  const { vertical, blocks, integrations } = content;
  // The names are translated when the catalogue is built; the dialog lives in the editor frame, which a language
  // change draws again from scratch (`editor-shell.tsx`), so this is built again in the new language.
  const catalog = useMemo(() => pickerCatalog({ vertical, blocks, integrations }), [vertical, blocks, integrations]);
  const groups = searchPicker(catalog, query, category);
  const count = pickerCount(groups);
  const result = pickerResultSentence(query, count);
  const shown = shownItem(groups, pickedKey);

  const insertShown = () => {
    if (shown) onInsert(shown.entry);
  };
  // «Στοιχεία» picks first too: its cards choose, «Προσθήκη» adds (the card's own `add` knows how to insert it).
  const add = catalogueAdd({ tab, shown, componentChoice, componentsBusy });
  const runAdd = () => {
    if (add?.kind === "section") onInsert(add.entry);
    else add?.add();
  };
  // Left / right (and Home / End) move to a tab, wrapping round, and focus it (the inspector frame's pattern).
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = CATALOGUE_TABS.indexOf(tab);
    const last = CATALOGUE_TABS.length - 1;
    let next: number;
    if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;
    event.preventDefault();
    const nextTab = CATALOGUE_TABS[next];
    setTab(nextTab);
    tabRowRef.current?.querySelector<HTMLElement>(`#${CSS.escape(tabId(nextTab))}`)?.focus();
  };
  const onQueryChange = (value: string) => {
    setQuery(value);
    // Typing searches everything: a category chosen earlier would hide matches without saying so.
    if (value.trim() !== "") {
      setCategory(null);
      setComponentCategory(null);
    }
  };
  const onSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    // The rows and the preview card are the «Ενότητες» tab's; «Στοιχεία» has its own cards (Tab reaches them).
    if (tab !== "sections") return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const list = listRef.current;
      (list?.querySelector<HTMLElement>('.catalogue-row[aria-current="true"]') ?? list?.querySelector<HTMLElement>(".catalogue-row"))?.focus();
      return;
    }
    if (event.key !== "Enter" || !shown) return;
    event.preventDefault();
    insertShown();
  };

  return (
    <Dialog
      open
      lightDismiss
      title="Προσθήκη ενότητας"
      description={ui("Η νέα ενότητα μπαίνει στη θέση {position} της σελίδας.", { position: at + 1 })}
      onClose={onClose}
      wide
      placement="side"
      className="section-catalogue"
      footer={<SectionCatalogueFooter canAdd={Boolean(add)} onClose={onClose} onAdd={runAdd} />}
    >
      <style href="admin-section-catalogue" precedence="default">
        {CATALOGUE_STYLES}
      </style>
      <FieldListStyles />
      <SectionCatalogueTabs tab={tab} rowRef={tabRowRef} tabId={tabId} panelId={panelId} onTab={setTab} onTabKey={onTabKey} />
      <div role="tabpanel" id={panelId} aria-labelledby={tabId(tab)}>
      {/* One search box for both tabs (UXF-32): the query stays when the tab changes. */}
      <SectionCatalogueSearch id={searchId} tab={tab} query={query} onQueryChange={onQueryChange} onKeyDown={onSearchKey} />
      {tab === "components" ? (
        <ComponentsPicker
          content={content}
          at={at}
          pageSlug={pageSlug}
          query={query}
          category={componentCategory}
          onCategoryChange={setComponentCategory}
          chosenKey={componentChoice?.key ?? null}
          onChoose={setComponentChoice}
          onBusyChange={setComponentsBusy}
          onInsert={onInsert}
          onClose={onClose}
        />
      ) : null}
      {tab === "sections" ? (
        <SectionCatalogueSections
          catalog={catalog}
          groups={groups}
          category={category}
          onCategory={setCategory}
          result={result}
          listRef={listRef}
          shown={shown}
          phone={phone}
          content={content}
          onPick={setPickedKey}
          onInsert={onInsert}
        />
      ) : null}
      </div>
    </Dialog>
  );
}

/** The sheet's buttons: «Άκυρο» and «Προσθήκη» (off while nothing is picked). */
function SectionCatalogueFooter({ canAdd, onClose, onAdd }: { canAdd: boolean; onClose: () => void; onAdd: () => void }) {
  return (
    <>
      <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onClose}>
        {ui("Άκυρο")}
      </button>
      <button
        type="button"
        className="admin-dialog-button admin-dialog-primary"
        disabled={!canAdd}
        onClick={onAdd}
      >
        {ui("Προσθήκη")}
      </button>
    </>
  );
}

/** The «Ενότητες | Στοιχεία» tablist. */
function SectionCatalogueTabs({
  tab,
  rowRef,
  tabId,
  panelId,
  onTab,
  onTabKey,
}: {
  tab: CatalogueTab;
  rowRef: RefObject<HTMLDivElement | null>;
  tabId: (id: CatalogueTab) => string;
  panelId: string;
  onTab: (id: CatalogueTab) => void;
  onTabKey: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  return (
    <div ref={rowRef} className="picker-categories" role="tablist" aria-label={ui("Προσθήκη")}>
      {CATALOGUE_TABS.map((id) => (
        <ChipButton key={id} label={TAB_LABELS[id]} pressed={tab === id} onPress={() => onTab(id)} tabProps={{ id: tabId(id), panelId, onKeyDown: onTabKey }} />
      ))}
    </div>
  );
}

/** One search box for both tabs (UXF-32): the query stays when the tab changes. */
function SectionCatalogueSearch({
  id,
  tab,
  query,
  onQueryChange,
  onKeyDown,
}: {
  id: string;
  tab: CatalogueTab;
  query: string;
  onQueryChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={id} className="visually-hidden">
        {ui("Αναζήτηση")}
      </label>
      <input
        id={id}
        className={`admin-dialog-input ${fieldSizeClass("q", "text")}`}
        type="search"
        placeholder={searchPlaceholder(tab)}
        value={query}
        autoComplete="off"
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={onKeyDown}
        {...{ [AUTOFOCUS]: "" }}
      />
    </div>
  );
}

/** The «Ενότητες» tab: the category chips, the result sentence, the grouped list and the preview card (not on a phone). */
function SectionCatalogueSections({
  catalog,
  groups,
  category,
  onCategory,
  result,
  listRef,
  shown,
  phone,
  content,
  onPick,
  onInsert,
}: {
  catalog: readonly PickerGroup[];
  groups: readonly PickerGroup[];
  category: SectionCategory | null;
  onCategory: (category: SectionCategory | null) => void;
  result: string;
  listRef: RefObject<HTMLDivElement | null>;
  shown: PickerItem | null;
  phone: boolean;
  content: Content;
  onPick: (key: string) => void;
  onInsert: (entry: SectionEntry) => void;
}) {
  return (
    <>
      <div className="picker-categories" role="group" aria-label={ui("Κατηγορία")}>
        <ChipButton label="Όλες" pressed={category === null} onPress={() => onCategory(null)} />
        {catalog.map((group) => (
          <ChipButton key={group.id} label={group.label} pressed={category === group.id} onPress={() => onCategory(group.id)} />
        ))}
      </div>
      <p role="status" className={result ? "field-desc" : "visually-hidden"}>
        {result}
      </p>
      <div className="catalogue-wrap">
        <div ref={listRef} className="catalogue-list">
          {groups.map((group) => (
            <CatalogueGroup key={group.id} group={group} shownKey={shown?.key ?? null} onPick={onPick} onInsert={onInsert} />
          ))}
        </div>
        {shown && !phone ? <CataloguePreview item={shown} content={content} /> : null}
      </div>
    </>
  );
}

/** A chip: a toggle for the category filter (`aria-pressed`), a tab of the «Ενότητες | Στοιχεία» tablist with `tabProps` (`aria-selected`). */
function ChipButton({
  label,
  pressed,
  onPress,
  tabProps,
}: {
  label: string;
  pressed: boolean;
  onPress: () => void;
  tabProps?: { id: string; panelId: string; onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void };
}) {
  const className = pressed ? "locale-tab locale-tab-active" : "locale-tab";
  // One Tab stop in the tablist: the selected tab; the arrow keys move between the tabs.
  const state = tabProps
    ? { id: tabProps.id, role: "tab", "aria-selected": pressed, "aria-controls": tabProps.panelId, tabIndex: pressed ? 0 : -1, onKeyDown: tabProps.onKeyDown }
    : { "aria-pressed": pressed };
  return (
    <button type="button" className={className} {...state} onClick={onPress}>
      {ui(label)}
    </button>
  );
}

/** A section's picture: its variant's boxes, or its type's own icon for one without (a new «Σύνθεση», a shared section). */
function ItemArt({ item, size }: { item: PickerItem; size: number }) {
  if (item.schematic.length > 0) return <SchematicSvg boxes={item.schematic} />;
  const Icon = "type" in item.entry ? (SECTION_ICONS[item.entry.type] ?? UNKNOWN_SECTION_ICON) : SHARED_SECTION_ICON;
  return <Icon aria-hidden="true" size={size} />;
}

/** A row's second line: the variant's name, else what the section shows (a type without variants, a block). */
function rowLine(item: PickerItem): string {
  if (item.detail) return item.detail;
  return item.description ? ui(item.description) : "";
}

/** Up / down (and Home / End) move focus between the rows of the list; focusing a row picks it. */
function onRowKey(event: KeyboardEvent<HTMLButtonElement>) {
  const rows = [...(event.currentTarget.closest(".catalogue-list")?.querySelectorAll<HTMLElement>(".catalogue-row") ?? [])];
  const index = rows.indexOf(event.currentTarget);
  if (index === -1) return;
  let next: number;
  if (event.key === "ArrowDown") next = Math.min(index + 1, rows.length - 1);
  else if (event.key === "ArrowUp") next = Math.max(index - 1, 0);
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = rows.length - 1;
  else return;
  event.preventDefault();
  rows[next].focus();
}

/** One category: its title, then a row per section (its picture, its name and variant). */
function CatalogueGroup({
  group,
  shownKey,
  onPick,
  onInsert,
}: {
  group: PickerGroup;
  shownKey: string | null;
  onPick: (key: string) => void;
  onInsert: (entry: SectionEntry) => void;
}) {
  const titleId = useId();
  const rowIdBase = useId();
  return (
    <section aria-labelledby={titleId} className="catalogue-group" data-catalogue-group={group.id}>
      <h3 id={titleId} className="picker-group-title">
        {group.label}
      </h3>
      <ul className="catalogue-rows">
        {group.items.map((item, index) => {
          const hasNote = item.key === shownKey && Boolean(item.detail) && Boolean(item.description);
          const noteId = `${rowIdBase}-note-${index}`;
          const titleSpanId = `${rowIdBase}-title-${index}`;
          const detailSpanId = `${rowIdBase}-detail-${index}`;
          return (
          <li key={item.key}>
            <button
              type="button"
              className="catalogue-row"
              // The picked row is the list's one Tab stop; the arrow keys move between the rows.
              tabIndex={item.key === shownKey ? 0 : -1}
              // The note is a description, not part of the name: the name is the title and the variant.
              aria-labelledby={hasNote ? `${titleSpanId} ${detailSpanId}` : undefined}
              aria-describedby={hasNote ? noteId : undefined}
              aria-current={item.key === shownKey ? "true" : undefined}
              // The keyboard picks by arriving on a row (the card follows it); Enter or Space then inserts.
              onFocus={() => onPick(item.key)}
              onKeyDown={onRowKey}
              onClick={(event) => {
                // Enter or Space on the row (a click with no pointer press) inserts; a pointer click picks.
                if (event.detail === 0) {
                  onInsert(item.entry);
                  return;
                }
                onPick(item.key);
              }}
              onDoubleClick={() => onInsert(item.entry)}
            >
              <span className="catalogue-art" aria-hidden="true">
                <ItemArt item={item} size={20} />
              </span>
              <span className="catalogue-words">
                <span id={titleSpanId} className="catalogue-title">
                  {item.title}
                </span>
                {rowLine(item) ? (
                  <span id={detailSpanId} className="catalogue-detail">
                    {rowLine(item)}
                  </span>
                ) : null}
                {/* The preview card is hidden on a phone: the picked variant's description shows under its row there. */}
                {hasNote && item.description ? (
                  <span id={noteId} className="catalogue-note">
                    {ui(item.description)}
                  </span>
                ) : null}
              </span>
            </button>
          </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The card on the right: the picked section drawn for real in the site's own theme and fonts (`ComponentPreview`, one
 * frame that stays while the arrow keys move the pick), its picture until the frame is ready — and for good when it
 * is not — then its name and words.
 */
function CataloguePreview({ item, content }: { item: PickerItem; content: Content }) {
  // The computer width (1280) scaled to the card left text about 3 px (AUD-09-a-008); the row's schematic shows the computer layout.
  return (
    <aside className="catalogue-preview" aria-label={ui("Προεπισκόπηση")}>
      <div className="catalogue-preview-art">
        <ComponentPreview content={content} entry={item.entry} device="phone" title={item.title} fallback={<ItemArt item={item} size={40} />} />
      </div>
      <p className="catalogue-title">{item.title}</p>
      {item.detail ? <p className="catalogue-detail">{item.detail}</p> : null}
      {item.description ? <p className="catalogue-description">{ui(item.description)}</p> : null}
    </aside>
  );
}

const CATALOGUE_STYLES = `
/* Visually hidden labels are placed absolutely: kept inside the scrolling body, else the sheet itself scrolls and hides its head. */
.section-catalogue .admin-dialog-body { position: relative; }
.section-catalogue .picker-categories { display: flex; flex-wrap: wrap; gap: 0.3rem; margin: 0 0 0.6rem; }
.catalogue-wrap { display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 16px; align-items: start; }
.catalogue-group + .catalogue-group { margin-top: 12px; }
.catalogue-rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
.catalogue-row { display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 10px; align-items: center; width: 100%; text-align: left; font: inherit; color: ${P.ink}; border: 1px solid transparent; background: transparent; border-radius: 12px; padding: 6px 8px; cursor: pointer; }
.catalogue-row:hover { background: ${P.surfaceAlt}; }
.catalogue-row[aria-current="true"] { border-color: ${P.accent}; background: ${P.accentBg}; }
.catalogue-art { width: 56px; height: 40px; display: grid; place-items: center; border-radius: 8px; background: ${P.surfaceAlt}; color: ${P.muted}; }
.catalogue-art .variant-schematic { width: 48px; height: 32px; }
.catalogue-words { display: grid; gap: 2px; min-width: 0; }
.catalogue-title { font-weight: 600; overflow-wrap: anywhere; margin: 0; }
.catalogue-detail { font-size: 0.85rem; color: ${P.muted}; overflow-wrap: anywhere; margin: 0; }
.catalogue-description { margin: 0; font-size: 0.9rem; line-height: 1.45; }
.catalogue-note { display: none; font-size: 0.85rem; line-height: 1.4; }
.catalogue-preview { position: sticky; top: 0; display: grid; gap: 8px; padding: 14px; border: 1px solid ${P.border}; border-radius: 14px; }
.catalogue-preview-art { min-height: 130px; display: grid; place-items: center; border-radius: 10px; background: ${P.surfaceAlt}; color: ${P.muted}; }
.catalogue-preview-art .variant-schematic { width: 80%; height: 100px; }
/* The live frame's only child is absolutely placed, so as a centred grid item it would be 0 px wide and clip the frame to nothing. */
.catalogue-preview-art .component-frame { justify-self: stretch; width: 100%; }
@media (max-width: 767px) {
  .catalogue-wrap { grid-template-columns: 1fr; }
  .catalogue-preview { display: none; }
  .catalogue-note { display: block; }
}
@media (pointer: coarse) {
  .catalogue-row { min-height: 44px; }
  .section-catalogue .picker-categories .locale-tab { min-height: 44px; }
}
`;
