"use client";

import { useCallback, useId, useMemo, useState, type ReactNode } from "react";
import type { SectionAnimation } from "@/lib/animation/schema";
import { resolveSectionEntry } from "@/lib/content-resolve";
import { OWN_SETTINGS_ATTRIBUTE, sectionFocusTarget } from "@/lib/data-source";
import type { SectionSpec } from "@/lib/field-spec";
import { specFor } from "@/lib/field-specs";
import { pageLinkOptions } from "@/lib/freeform-values";
import { breakpointForWidth, type LayoutBreakpoint } from "@/lib/layout-breakpoints";
import { pageLabel } from "@/lib/page-labels";
import { componentCount, placeAsComponent, standAloneProblem } from "@/lib/parts/component-edits";
import { PARTS_LIMITS } from "@/lib/parts/limits";
import type { Part } from "@/lib/parts/schema";
import { findPart } from "@/lib/parts/tree-edit";
import { resolveEnterExtra, resolveMotionLevel } from "@/lib/motion";
import { PARTS_SECTION_TYPE, type ComponentCategory } from "@/lib/parts/tokens";
import type { PageKind } from "@/lib/page-kinds";
import {
  addPage,
  canDeletePage,
  canDuplicatePage,
  canRenamePage,
  deletePage,
  duplicatePage,
  isSystemSlug,
  movePageInMenu,
  pageLockReason,
  pageMenuMoves,
  pageTitleProblem,
  renamePage,
  type MenuMove,
} from "@/lib/page-ops";
import type { Content } from "@/lib/schema";
import { sectionKey } from "@/lib/section-keys";
import { siteFieldTarget } from "@/lib/settings-focus";
import { editorTypeLabel, indexOfKey, replacePage, setSectionAnimation, updateSectionPropsByKey, type Page, type SectionEntry } from "@/lib/section-ops";
import { siteActions } from "@/lib/site-actions";
import type { Locale } from "@/lib/types";
import { canVary, randomizeSection, sectionVariationAnnouncement } from "@/lib/variation";
import { ui } from "@/lib/ui-text";
import { AnimationControl, AnimationSiteContext, type AnimationSite } from "./animation-control";
import { requestAnimationReplay } from "./animation-replay";
import { ElementsAnimationsEditor } from "./animations-behaviors";
import { SectionDataForm } from "./data-source-form";
import { useEditor } from "./editor-context";
import { DEVICE_WIDTH, type PreviewDevice } from "./live-preview";
import type { MenuCommand } from "./menubar";
import { entrySpec, outlineLabel } from "./outline";
import { deletePageMessage, pageAnnouncement, pageListNames, pageMoveAnnouncement, type PageDialogRequest } from "./page-settings";
import { NewsletterSetupNotice } from "./newsletter-settings";
import { pickedPart } from "./parts-builder";
import { PART_TARGET_PREFIX } from "@/lib/parts/preview-targets";
import { SectionPropsEditor } from "./section-editors";
import { SectionSettingsParts, SectionSettingsSynced } from "./tab-pages-parts";
import type { InspectorTabId } from "./panels/inspector-tabs";

export { outlineLabel } from "./outline";

/**
 * What the live panels share from the old Σελίδες tab (plan 34, DESIGN §4.1), which is gone: `usePageCommands`
 * (the page commands of the page tabs' ⋯ menu — one undoable change each, announced and offered back in the notice
 * line through the frame's `commit`), `SelectedSectionFields` (a section's settings: its spec editor, the freeform
 * element editor or a block placement's note, and for a section whose content is the site's own data the form that
 * edits that data), `UnassignedSections` («Χωρίς θέση») and the focus helpers of the inspector.
 */

/**
 * Where the frame wants keyboard focus after a command: a section's settings (and a field in them), an outline
 * row, the outline («Προσθήκη ενότητας»), or a «Χωρίς θέση» row (its first usable button).
 */
export type FocusRequest =
  | { kind: "field"; key: string; field?: string; item?: number; nonce: number }
  /** A field of page `slug`'s own settings, by its label path (`pages.seo.description.el`): a «Μετάβαση» link. */
  | { kind: "page-field"; slug: string; field: string; nonce: number }
  | { kind: "row"; key: string; nonce: number }
  | { kind: "unassigned"; key: string; nonce: number }
  | { kind: "outline"; nonce: number };

/** What a page's ⋯ menu can ask for (rename and delete ask in a dialog first). */
export interface PageActions {
  settings: (slug: string) => void;
  rename: (slug: string) => Promise<void>;
  duplicate: (slug: string) => void;
  remove: (slug: string) => Promise<void>;
  /** «Μετακίνηση …»: the page one place earlier or later in its menu line. */
  move: (slug: string, move: MenuMove) => void;
}

/** Why a page outside the header menu has no move items, shown under them. */
const NOT_IN_MENU_HINT = "Η σελίδα δεν είναι στο μενού.";

/** The two move items of a page: left/right in the bar, up/down in a group; none for the home page. */
function menuMoveItems(content: Content, page: Page, actions: PageActions): MenuCommand[] {
  const moves = pageMenuMoves(content, page.slug);
  if (moves === null) return [];
  const earlierLabel = moves !== "outside" && moves.area === "group" ? "Μετακίνηση πάνω στην ομάδα" : "Μετακίνηση αριστερά στο μενού";
  const laterLabel = moves !== "outside" && moves.area === "group" ? "Μετακίνηση κάτω στην ομάδα" : "Μετακίνηση δεξιά στο μενού";
  const hint = moves === "outside" ? NOT_IN_MENU_HINT : undefined;
  return [
    { label: earlierLabel, onSelect: () => actions.move(page.slug, "earlier"), disabled: moves === "outside" || !moves.canEarlier, hint },
    { label: laterLabel, onSelect: () => actions.move(page.slug, "later"), disabled: moves === "outside" || !moves.canLater, hint },
  ];
}

/**
 * The ⋯ menu of one page. A copy is offered only where the site would serve it (`canDuplicatePage`), and the
 * home page cannot be deleted; those items stay in the menu, disabled, so the menu reads the same on every page.
 * The move items (`menuMoveItems`) sit between the copy and the delete.
 */
export function pageMenuItems(content: Content, page: Page, actions: PageActions): MenuCommand[] {
  return [
    { label: "Ρυθμίσεις σελίδας…", onSelect: () => actions.settings(page.slug) },
    { label: "Μετονομασία…", onSelect: () => void actions.rename(page.slug) },
    { label: "Διπλότυπο σελίδας…", onSelect: () => actions.duplicate(page.slug), disabled: !canDuplicatePage(content, page.slug) },
    ...menuMoveItems(content, page, actions),
    { label: "Διαγραφή…", onSelect: () => void actions.remove(page.slug), disabled: !canDeletePage(page.slug), hint: pageLockReason(page.slug) ?? undefined, separatorBefore: true, danger: true },
  ];
}

/** Whether a focus request's `field` names a field (or the variant) of `spec` itself. */
function ownsField(spec: SectionSpec, field: string | undefined): boolean {
  if (field === undefined) return false;
  const top = field.split(".")[0];
  return spec.variant?.name === top || spec.fields.some((candidate) => candidate.name === top);
}

/**
 * The list row of the section's outside data a request points at — a pick in the preview on the item of a
 * section whose items are the site's data (the third service card): that row of the data form takes the
 * keyboard (`sectionFocusTarget`). `undefined` when the request names a field of the section itself, or no item.
 */
export function dataItemOf(spec: SectionSpec | undefined, request: { field?: string; item?: number } | null): number | undefined {
  if (!spec?.data || !request || request.item === undefined || ownsField(spec, request.field)) return undefined;
  return request.item;
}

/**
 * Where a «field» request lands in a section's settings (`settings`, the `[data-settings-panel]`): the field it
 * names in the section's own part, or the row of the site's data a pick pointed at (`dataItem`) — never the panel
 * head's «Κλείσιμο». The heading when none takes focus, also on a read-only site, whose fields sit in disabled
 * `<fieldset>`s and cannot take it (focus would stay in the preview, or on a phone fall to `<body>`).
 */
export function sectionFieldTarget(
  settings: HTMLElement,
  focusRequest: { field?: string; item?: number },
  dataItem: number | undefined,
  readOnly: boolean,
): HTMLElement | null {
  const fields = settings.querySelector<HTMLElement>("[data-settings-fields]") ?? settings;
  const wanted = sectionFocusTarget(fields, focusRequest, dataItem);
  const target = (readOnly ? null : wanted) ?? settings.querySelector<HTMLElement>("h2");
  return target;
}

/** Where a «page-field» request lands in a page's own settings: the field by its label path, else the heading. */
export function pageFieldTarget(settings: HTMLElement, field: string, readOnly: boolean): HTMLElement | null {
  const target = readOnly ? null : siteFieldTarget(settings, field);
  return target ?? settings.querySelector<HTMLElement>("h2");
}

/** The page commands' state and handlers, shared by the old Σελίδες tab and the page tabs of the toolbar. */
interface PageCommandsOptions {
  content: Content;
  activePage: Page | null;
  onPage: (slug: string) => void;
  /** «Ρυθμίσεις σελίδας»: page `slug` (already the active one) shows its own settings. */
  showSettings: (slug: string) => void;
  /** A command made or left page `slug` standing: its button takes the keyboard. */
  focusPage: (slug: string) => void;
}

/** What `pageActions` needs from `usePageCommands`: the document, the dialogs and the helpers the commands share. */
interface PageActionsContext {
  content: Content;
  activePage: Page | null;
  dialogs: ReturnType<typeof useEditor>["dialogs"];
  apply: (doc: Content, text: string) => boolean;
  nameOf: (slug: string) => string;
  openSettings: (slug: string) => void;
  onPage: (slug: string) => void;
  focusPage: (slug: string) => void;
  setPageDialog: (request: PageDialogRequest | null) => void;
}

/** The page menu's commands (settings, rename, duplicate, move, delete), each one undoable change. */
function pageActions({ content, activePage, dialogs, apply, nameOf, openSettings, onPage, focusPage, setPageDialog }: PageActionsContext): PageActions {
  return {
    settings: openSettings,
    rename: async (slug) => {
      const page = content.pages.find((candidate) => candidate.slug === slug);
      if (!page) return;
      if (!canRenamePage(page)) {
        // A page's title is its menu entry's text; outside the menu it has none. Joining the menu is a choice of
        // its settings. One word for it everywhere — «τίτλος»: this sentence, the dialogs' «Τίτλος σελίδας» and the
        // settings' «Τίτλος σελίδας στο μενού».
        const open = await dialogs.confirm({
          title: "Μετονομασία σελίδας",
          message: ui(
            "Η σελίδα «{name}» δεν είναι στο μενού, άρα δεν έχει δικό της τίτλο. Για να της δώσετε έναν, ενεργοποιήστε πρώτα το «Εμφάνιση στο μενού» στις ρυθμίσεις της.",
            { name: nameOf(slug) },
          ),
          confirmLabel: "Ρυθμίσεις σελίδας",
        });
        if (open) openSettings(slug);
        return;
      }
      const title = await dialogs.prompt({
        title: "Μετονομασία σελίδας",
        message: "Ο τίτλος εμφανίζεται στο μενού του ιστότοπου και στη λίστα σελίδων. Η διεύθυνση της σελίδας δεν αλλάζει.",
        label: "Τίτλος σελίδας",
        emptyError: "Γράψτε έναν τίτλο.",
        initialValue: page.nav?.label.el ?? "",
        validate: pageTitleProblem,
      });
      if (title === null) return;
      apply(renamePage(content, slug, title), pageAnnouncement("renamed", nameOf(slug), title));
    },
    duplicate: (slug) => {
      // The copy is named after the page's own label (the list's name may carry its address to tell twins apart).
      const page = content.pages.find((candidate) => candidate.slug === slug);
      if (page) setPageDialog({ kind: "duplicate", slug, label: pageLabel(page) });
    },
    move: (slug, move) => {
      const moves = pageMenuMoves(content, slug);
      const area = moves === null || moves === "outside" ? "top" : moves.area;
      apply(movePageInMenu(content, slug, move), pageMoveAnnouncement(nameOf(slug), area, move));
    },
    remove: async (slug) => {
      const index = content.pages.findIndex((candidate) => candidate.slug === slug);
      const page = content.pages[index];
      if (!page || !canDeletePage(slug)) return;
      const ok = await dialogs.confirm({
        title: "Διαγραφή σελίδας",
        message: deletePageMessage(nameOf(slug), page.sections.length, isSystemSlug(slug)),
        confirmLabel: "Διαγραφή",
        destructive: true,
      });
      if (!ok) return;
      if (!apply(deletePage(content, slug), pageAnnouncement("deleted", nameOf(slug)))) return;
      // The page being edited went: the one before it takes its place. The menu button that was pressed is gone
      // with its page, so the keyboard goes to the page now shown.
      const shown = activePage && activePage.slug !== slug ? activePage.slug : (content.pages[index - 1]?.slug ?? "home");
      if (shown !== activePage?.slug) onPage(shown);
      focusPage(shown);
    },
  };
}

/**
 * The commands of a page's ⋯ menu and «+ Νέα σελίδα» (rename and delete ask in a dialog first; a new page and a
 * copy are named in `PageDialog`, which the caller draws from `pageDialog`). Each is one undoable change,
 * announced and offered back in the notice line («Αναίρεση») through the frame's `commit`.
 */
export function usePageCommands({ content, activePage, onPage, showSettings, focusPage }: PageCommandsOptions) {
  const { commit, dialogs } = useEditor();
  const names = pageListNames(content.pages);
  const [pageDialog, setPageDialog] = useState<PageDialogRequest | null>(null);

  /** One undoable, announced change (`commit`) — when the command changed anything. */
  const apply = (doc: Content, text: string): boolean => {
    if (doc === content) return false;
    commit(doc, text);
    return true;
  };
  const nameOf = (slug: string) => names[content.pages.findIndex((page) => page.slug === slug)] ?? slug;
  const openSettings = (slug: string) => {
    onPage(slug);
    showSettings(slug);
  };
  const actions = pageActions({ content, activePage, dialogs, apply, nameOf, openSettings, onPage, focusPage, setPageDialog });

  const submitPageDialog = (slug: string, title: string, kind: PageKind) => {
    const request = pageDialog;
    setPageDialog(null);
    if (!request) return;
    const made =
      request.kind === "add"
        ? apply(addPage(content, { slug, title, kind }), pageAnnouncement("added", title))
        : apply(duplicatePage(content, request.slug, slug, title), pageAnnouncement("duplicated", request.label, title));
    if (!made) return;
    onPage(slug);
    focusPage(slug);
  };

  return { names, actions, pageDialog, setPageDialog, submitPageDialog };
}

/**
 * «Χωρίς θέση»: the sections that belong to no page, each with «Τοποθέτηση» (on the active page, after the
 * selection) and «Διαγραφή» — nothing at all while there are none. The old Σελίδες tab and the «Ενότητες» popover
 * draw it under the outline.
 */
export function UnassignedSections({ content, locale, activePage }: { content: Content; locale: Locale; activePage: Page | null }) {
  const { readOnly, unassignedCommand } = useEditor();
  const unassignedId = useId();
  if (content.unassigned.length === 0) return null;
  return (
    <section aria-labelledby={unassignedId} className="editor-settings">
      <h2 id={unassignedId} className="editor-panel-title">
        {ui("Χωρίς θέση")}
      </h2>
      <p className="field-desc">
        {ui(
          "Ενότητες που δεν ανήκουν σε καμία σελίδα και δεν εμφανίζονται στον ιστότοπο. Τοποθετήστε τες στη σελίδα που επεξεργάζεστε ή διαγράψτε τες.",
        )}
      </p>
      <fieldset className="editor-lock" disabled={readOnly}>
        <ol className="outline-list">
          {content.unassigned.map((entry, index) => {
            // The position is part of each button's name: two sections of one type would otherwise read alike.
            const label = `${index + 1}. ${outlineLabel(entry, locale, content.blocks)}`;
            return (
              <li key={sectionKey(entry)} className="history-row" data-unassigned-key={sectionKey(entry)}>
                <span className="history-message">{label}</span>
                <span className="section-row-actions">
                  <button
                    type="button"
                    className="button-ghost"
                    disabled={!activePage}
                    aria-label={ui("Τοποθέτηση: {name}", { name: label })}
                    onClick={() => unassignedCommand("place", index)}
                  >
                    {ui("Τοποθέτηση")}
                  </button>
                  <button type="button" className="button-ghost" aria-label={ui("Διαγραφή: {name}", { name: label })} onClick={() => unassignedCommand("delete", index)}>
                    {ui("Διαγραφή")}
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      </fieldset>
    </section>
  );
}

interface SelectedSectionFieldsProps {
  content: Content;
  activePage: Page;
  /** The selected section and its raw index on the active page. */
  selected: SectionEntry;
  selectedIndex: number;
  /** The selection's field: in a «Σύνθεση», the chosen part (`part:<id>`). */
  selectedField?: string;
  formIds: string[];
  /** The preview's device: a «Σύνθεση» part's style is saved for it, a freeform section's positions shown for it. */
  device: PreviewDevice;
  onEditBlock: (blockId: string) => void;
  /** The inspector's tab; absent in the old sidebar (everything). */
  pane?: InspectorTabId;
  /** The previewed language: a header button labelled in one language only makes «Ραντεβού» lead somewhere in that one (`headerCta`). */
  locale?: Locale;
}

/**
 * The fields of the selected section (`[data-settings-fields]`, where a «field» focus request lands), bound to
 * the active page: every edit writes the section found by its key, so a reorder meanwhile is harmless. The old
 * Σελίδες tab and the inspector (`panels/section-inspector.tsx`) both draw it.
 */
export function SelectedSectionFields({ content, activePage, selected, selectedIndex, selectedField, formIds, device, onEditBlock, pane, locale = "el" }: SelectedSectionFieldsProps) {
  const { setContent, select, readOnly, commit } = useEditor();
  const selectedKey = sectionKey(selected);
  /** Writes new props for the section `key` on the active page (found by key, so a reorder meanwhile is harmless). */
  const updateProps = useCallback(
    (slug: string, key: string, props: Record<string, unknown>) => setContent((current) => updateSectionPropsByKey(current, slug, key, () => props)),
    [setContent],
  );
  // What the animation panels below need of the site: its motion level and the defaults of its component kinds.
  const motion = content.theme.motion;
  // Only the call and book actions decide whether a box that links to one is a host, so the address is not needed.
  const actions = useMemo(() => siteActions({ phone: content.contact.phone, address: null, headerCta: content.site.header.cta, doctoranytime: content.presence.doctoranytime, googleMaps: content.presence.googleMaps }, locale), [content.contact, content.site.header.cta, content.presence, locale]);
  const enterExtra = resolveEnterExtra(content.theme);
  const site = useMemo<AnimationSite>(() => ({ level: resolveMotionLevel(content.theme), components: motion?.components, ...(enterExtra ? { enterExtra } : {}), actions }), [content.theme, motion?.components, enterExtra, actions]);
  return (
    <AnimationSiteContext.Provider value={site}>
    <div className="field-group" data-settings-fields="">
      <SectionSettings
        entry={selected}
        content={content}
        formIds={formIds}
        readOnly={readOnly}
        first={selectedIndex === 0}
        onProps={(props) => updateProps(activePage.slug, selectedKey, props)}
        onCommitProps={(props, text) => commit(updateSectionPropsByKey(content, activePage.slug, selectedKey, () => props), text)}
        onEditBlock={onEditBlock}
        screen={breakpointForWidth(DEVICE_WIDTH[device])}
        device={device}
        selectedPart={pickedPart(selectedField) ?? undefined}
        // A part chosen in «Δομή» is the selection's: the preview outlines it, and the keys act on it.
        onSelectPart={(id) => select({ key: selectedKey, field: PART_TARGET_PREFIX + id, scroll: false })}
        pane={pane}
      />
      {pane === undefined || pane === "look" ? <SectionAnimationField activePage={activePage} selected={selected} selectedIndex={selectedIndex} /> : null}
    </div>
    </AnimationSiteContext.Provider>
  );
}

/**
 * «Κίνηση ενότητας…» (RS-ANIM-05): the section's own entrance, and the devices and reduced-motion choice the elements inside inherit. An inline
 * section only: a placement of a shared block has no animation of its own. Written to the section found by its key (a reorder meanwhile is
 * harmless); an emptied animation deletes the key. The outline's command of the same name opens this panel (`ANIMATION_FIELD`).
 */
function SectionAnimationField({ activePage, selected, selectedIndex }: { activePage: Page; selected: SectionEntry; selectedIndex: number }) {
  const { setContent, readOnly } = useEditor();
  if (!("type" in selected)) return null;
  const key = sectionKey(selected);
  const slug = activePage.slug;
  const write = (next: SectionAnimation | null) =>
    setContent((current) => {
      const page = current.pages.find((candidate) => candidate.slug === slug);
      const index = page ? indexOfKey(page, key) : -1;
      return page && index >= 0 ? replacePage(current, setSectionAnimation(page, index, next)) : current;
    });
  return (
    <fieldset className="editor-lock" disabled={readOnly}>
      <AnimationControl
        title={ui("Κίνηση ενότητας")}
        buttonLabel={ui("Κίνηση ενότητας…")}
        owner="section"
        firstSection={selectedIndex === 0}
        value={selected.animation}
        insideOffSection={selected.motion === "off"}
        onChange={(next) => write(next as SectionAnimation | null)}
        onReplay={() => requestAnimationReplay()}
      />
    </fieldset>
  );
}

/**
 * The settings of one section: its spec editor, the freeform element editor, or a block placement's note — and,
 * for a section that shows the site's own data, the form of that data.
 *
 * On a read-only site the fields are locked (a disabled `<fieldset>` around the section's own, and the data
 * form's around its own), but the two ways from the section to where its content lives — «Άνοιγμα στην καρτέλα
 * «Κοινές ενότητες»», and the data form's «Άνοιγμα ρυθμίσεων» — change nothing and stay usable: they sit
 * outside the locks.
 *
 * The section's own part is marked (`OWN_SETTINGS_ATTRIBUTE`) and the data form follows it, outside the mark:
 * a focus request that names no row of the data is resolved inside the section's own part
 * (`sectionFocusTarget`), so the keyboard never lands on a field of the shared data by default.
 */
function SectionSettings({
  entry,
  content,
  formIds,
  readOnly,
  first,
  onProps,
  onCommitProps,
  onEditBlock,
  screen,
  device,
  selectedPart,
  onSelectPart,
  pane,
}: {
  entry: SectionEntry;
  content: Content;
  formIds: string[];
  readOnly: boolean;
  /** The section opens its page: «Τυχαία εμφάνιση ενότητας» keeps it a layout with the page's `<h1>`. */
  first: boolean;
  onProps: (props: Record<string, unknown>) => void;
  /** New props as one announced, undoable change (a removed freeform element). */
  onCommitProps: (props: Record<string, unknown>, text: string) => void;
  onEditBlock: (blockId: string) => void;
  /** The preview's screen size, for a freeform section's position fields. */
  screen: LayoutBreakpoint;
  /** The preview's device: where a «Σύνθεση» part's style is saved. */
  device: PreviewDevice;
  /** A «Σύνθεση»'s chosen part (the selection's `part:<id>`), and the way to choose another. */
  selectedPart?: string;
  onSelectPart: (id: string) => void;
  /** The inspector's tab (plan 62 Phase 5): only that part of the settings; all of it in the old sidebar. */
  pane?: InspectorTabId;
}) {
  const { commit } = useEditor();
  const [saving, setSaving] = useState<string | null>(null);
  // For a section whose content is the site's own data: the very form the Ιστότοπος tab edits that data with, here
  // in the section's settings, so a click on such a section lands on editable fields — and the way to the tab that
  // owns it (the form's own «Άνοιγμα ρυθμίσεων»). The form marks itself `data-field-path` like a spec
  // field, so a focus request can name it (`DATA_SOURCE_FIELD`, which is what «Επεξεργασία στοιχείων» asks for; a
  // pick on one of its rows is resolved by the tab's focus effect, `sectionFocusTarget`). It brings its own heading,
  // «Ρυθμίσεις ιστότοπου», so nothing is wrapped around it here.
  const data = <SectionDataForm spec={entrySpec(entry, content.blocks)} content={content} sectionProps={resolveSectionEntry(content, entry)?.props} />;
  const own = { [OWN_SETTINGS_ATTRIBUTE]: "" };
  // The section's own settings: marked as such, and locked for a reader.
  const lockedSettings = (children: ReactNode) => (
    <div {...own}>
      <fieldset className="editor-lock" disabled={readOnly}>
        {children}
      </fieldset>
    </div>
  );
  if ("$ref" in entry) {
    const block = content.blocks[entry.$ref];
    if (!block) {
      return <p className="field-desc">
          {ui("Η κοινή ενότητα «{name}» δεν υπάρχει πια στις «Κοινές ενότητες»· η ενότητα δεν εμφανίζεται στον ιστότοπο.", { name: entry.$ref })}
        </p>;
    }
    if (entry.mode === "synced") {
      return <SectionSettingsSynced own={own} data={data} onOpen={() => onEditBlock(entry.$ref)} />;
    }
  }
  // An inline section, or a detached copy (its own props, or its block's until it has some).
  const section = resolveSectionEntry(content, entry);
  if (!section) return null;
  if (section.type === PARTS_SECTION_TYPE) {
    const root = section.props.root as Part | undefined;
    // Saved only from a section of its own on a page, by the Owner or a colleague (D9 a).
    const savable = !readOnly && "type" in entry && root !== undefined;
    const saveComponent = (partId: string, name: string, category: ComponentCategory) => {
      const refusal = saveComponentRefusal(content, root, partId);
      if (refusal) return refusal;
      const pageIndex = content.pages.findIndex((page) => page.sections.includes(entry));
      const sectionIndex = pageIndex < 0 ? -1 : content.pages[pageIndex].sections.indexOf(entry);
      if (!root || sectionIndex < 0) return ui(SAVE_REFUSALS.gone);
      const placed = placeAsComponent(content, { pageIndex, sectionIndex, partId }, root, { name, category, version: 1 });
      setSaving(null);
      commit(placed.content, ui("Το στοιχείο «{name}» αποθηκεύτηκε· θα το βρείτε στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες» και στην «Προσθήκη ενότητας…».", { name }));
      return null;
    };
    const savingBox = saving && root ? findPart(root, saving) : null;
    return (
      <SectionSettingsParts
        own={own}
        entry={entry}
        section={section}
        content={content}
        readOnly={readOnly}
        formIds={formIds}
        onProps={onProps}
        onCommitProps={onCommitProps}
        device={device}
        selectedPart={selectedPart}
        onSelectPart={onSelectPart}
        pane={pane}
        savingBox={savingBox}
        onSaveBox={saveComponent}
        onCloseSave={() => setSaving(null)}
        onSaveComponent={savable ? setSaving : undefined}
      />
    );
  }
  if (section.type === "freeform") {
    const modalBlockOptions = Object.keys(content.blocks)
      .filter((id) => content.blocks[id].hidden)
      .map((id) => ({ id, label: id }));
    return lockedSettings(
      <ElementsAnimationsEditor props={section.props} modalBlockOptions={modalBlockOptions} pageOptions={pageLinkOptions(content.pages)} onChange={onProps} onCommit={onCommitProps} screen={screen} pane={pane} insideOffSection={section.motion === "off"} />,
    );
  }
  if (pane === "look") {
    return lockedSettings(
      <>
        <SectionDice type={section.type} props={section.props} first={first} onCommitProps={onCommitProps} />
        <SectionPropsEditor type={section.type} props={section.props} onChange={onProps} formIds={formIds} vertical={content.vertical} pane="look" />
      </>,
    );
  }
  // «Περιεχόμενο» in the inspector: the dice and the variant are under «Εμφάνιση».
  const contentPane = pane === "content" ? "content" : undefined;
  return (
    <div className="field-group">
      <div {...own}>
        <fieldset className="editor-lock" disabled={readOnly}>
          {contentPane ? null : <SectionDice type={section.type} props={section.props} first={first} onCommitProps={onCommitProps} />}
          <SectionPropsEditor type={section.type} props={section.props} onChange={onProps} formIds={formIds} vertical={content.vertical} pane={contentPane} />
        </fieldset>
        {/* Said where the form is placed too: the Brevo details it needs live in «Φόρμες» → «Newsletter». */}
        {section.type === "newsletter" ? <NewsletterSetupNotice content={content} /> : null}
      </div>
      {data}
    </div>
  );
}

/** Why «Αποθήκευση στοιχείου» is refused, in plain words. */
const SAVE_REFUSALS = {
  gone: "Το κουτί δεν βρέθηκε πια. Επιλέξτε το ξανά και δοκιμάστε ξανά.",
  inList: "Ένα κουτί μέσα σε λίστα παίρνει τις τιμές του από τη λίστα, οπότε δεν γίνεται στοιχείο. Διαλέξτε τη λίστα ή ένα κουτί έξω από αυτήν.",
  limit: "Ο ιστότοπος έχει ήδη τα περισσότερα στοιχεία που επιτρέπονται ({max}). Διαγράψτε ένα που δεν χρειάζεται από τις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες».",
} as const;

/** The refusal of saving box `partId` of `root` as a component, in the interface language, or null (the editor's zod-free checks). */
function saveComponentRefusal(content: Content, root: Part | undefined, partId: string): string | null {
  if (!root || findPart(root, partId)?.kind !== "box") return ui(SAVE_REFUSALS.gone);
  if (standAloneProblem(root, partId)) return ui(SAVE_REFUSALS.inList);
  if (componentCount(content) >= PARTS_LIMITS.maxSavedComponents) return ui(SAVE_REFUSALS.limit, { max: PARTS_LIMITS.maxSavedComponents });
  return null;
}

/**
 * What one press of a section's «Τυχαία εμφάνιση ενότητας» changes: the new props and the sentence for the notice line, or
 * null when the section cannot vary or the roll changed nothing (an unchanged bag comes back as the same object:
 * nothing to save, nothing to announce).
 */
export function rollSection(
  type: string,
  props: Record<string, unknown>,
  first: boolean,
  random: () => number,
): { props: Record<string, unknown>; text: string } | null {
  const spec = specFor(type);
  if (!canVary(spec)) return null;
  const varied = randomizeSection(props, spec, random, { first, change: true });
  if (varied === props) return null;
  return { props: varied, text: sectionVariationAnnouncement(editorTypeLabel(type)) };
}

/**
 * «Τυχαία εμφάνιση ενότητας» (plan 34, DESIGN §10 "Operator addition 2026-09-30 (3)"): beside the section's variant
 * chooser, a button that picks another of the variants and look settings its spec offers (`variation.ts`) — never
 * its texts or photos. One change, so one undo step with «Αναίρεση» in the notice line (`onCommitProps`, like the
 * site-wide dice): rolls pressed less than half a second apart stay separate steps.
 */
function SectionDice({
  type,
  props,
  first,
  onCommitProps,
}: {
  type: string;
  props: Record<string, unknown>;
  first: boolean;
  onCommitProps: (props: Record<string, unknown>, text: string) => void;
}) {
  const spec = specFor(type);
  if (!canVary(spec)) return null;
  // No seed to repeat here (unlike the site dialog), so plain Math.random is the generator.
  const vary = () => {
    const roll = rollSection(type, props, first, Math.random);
    if (roll) onCommitProps(roll.props, roll.text);
  };
  return (
    <div className="section-add">
      <button type="button" className="button-ghost" onClick={vary}>
        {ui("Τυχαία εμφάνιση ενότητας")}
      </button>
    </div>
  );
}
