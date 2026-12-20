"use client";

import { useEffect, useMemo, useRef, useState, type ComponentProps, type RefObject } from "react";
import { NARROW_QUERY } from "@/lib/admin-layout";
import { ANIMATION_FIELD } from "@/lib/animation/edit";
import { pageSettingsSubject, sectionName } from "@/lib/editor-crumbs";
import { inlineTextFields } from "@/lib/field-spec-helpers";
import { sheetCarriesEditNote } from "@/lib/inspector-sheet";
import { INLINE_EDIT_MIN_WIDTH } from "@/lib/layout-breakpoints";
import { pageLabel } from "@/lib/page-labels";
import type { SaveState } from "@/lib/save-policy";
import { sectionKey } from "@/lib/section-keys";
import { openFoldsAround } from "@/lib/settings-focus";
import { useEditor } from "../editor-context";
import { DEVICE_WIDTH } from "../live-preview";
import { useMediaQuery } from "../shell/frame-hooks";
import { entrySpec, outlineLabel } from "../outline";
import { PageSettings } from "../page-settings";
import { dataItemOf, pageFieldTarget, sectionFieldTarget, SelectedSectionFields } from "../tab-pages";
import { DeviceSwitch, InspectorFrame } from "../ui-kit";
import { EDITOR_SETTINGS_ID } from "../shell/shell-types";
import { focusInspectorHeading } from "./inspector-focus";
import { focusLostOnClose, nextLastControl, openerOnShow, type FocusOpener } from "./inspector-opener";
import { INSPECTOR_TABS, inspectorTabsFor, tabOfField, type InspectorTabId } from "./inspector-tabs";
import { closePageSettings, keepPageSettingsFor, openPageSettings, usePageSettingsSlug } from "./page-settings-state";
import type { PanelProps } from "./panel-props";


/** The props of the section fields the inspector hands down. */
type SectionFieldsProps = ComponentProps<typeof SelectedSectionFields>;

/** The body's own styles, drawn with either content of the inspector. */
function InspectorBodyStyles() {
  return (
    <style href="admin-inspector-body" precedence="default">
      {INSPECTOR_BODY_STYLES}
    </style>
  );
}

/** The save state the head shows as a chip, and the failed save's sentence (UXF-14: the sheet beside the preview shows it too). */
interface InspectorSaveStatus {
  saveState?: SaveState;
  saveFailure?: string | null;
  /** A history version is only being looked at: the chip says «Προβολή έκδοσης», as the bar does (UXF3-B). */
  previewing?: boolean;
}

/** The preview frame, where focus goes when the inspector closes and the control that had it is gone. */
function focusPreview() {
  document.querySelector<HTMLIFrameElement>(".editor-root iframe")?.focus();
}

/**
 * Closing the inspector returns the focus to the control that had it when the inspector opened (a row of «Ενότητες»,
 * a button of the bar) while that control is still in the page; a gone row of «Ενότητες» gives it to the
 * «Ενότητες» button; the preview otherwise (UXF2-B7-D, `inspector-opener.ts`).
 */
function focusOpener(opener: FocusOpener<HTMLElement> | null) {
  const outlineButton = opener?.fromOutline ? document.querySelector<HTMLElement>("[data-outline-button]") : null;
  const target = [opener?.element, outlineButton].find((candidate) => candidate?.isConnected);
  if (target) target.focus();
  else focusPreview();
}

/** What the inspector shows for (the one rule behind its early return, and behind the shell's second skip link). */
export function inspectorShown(state: { hasPage: boolean; hasSelected: boolean; showsPage: boolean; closedByEdit: boolean }): boolean {
  if (!state.hasPage) return false;
  if (state.hasSelected) return !state.closedByEdit;
  return state.showsPage;
}

/** Whether the inspector is open, for the shell (it holds no inspector state of its own). */
export function useInspectorShown(pages: PanelProps["pages"]): boolean {
  const { activePage, selectedIndex, selection } = pages;
  const pageSettingsSlug = usePageSettingsSlug();
  const hasSelected = selectedIndex >= 0 && Boolean(activePage?.sections[selectedIndex]);
  return inspectorShown({
    hasPage: Boolean(activePage),
    hasSelected,
    showsPage: activePage !== null && activePage !== undefined && pageSettingsSlug === activePage.slug,
    closedByEdit: selection?.inspector === false,
  });
}

/**
 * The inspector (plan 62 Phase 5, PHASE5 §1.2): on the right of the preview while a section is selected — its
 * settings — or while the active page's own settings are open (`openPageSettings`); nothing otherwise. A «field»
 * focus request (a pick in the preview, an insert, «Μετάβαση») lands on its field here, a «page-field» request
 * opens the page settings and lands on that field.
 */
export function SectionInspector(props: PanelProps & InspectorSaveStatus) {
  const { panes, pages, content, locale, openBlock, saveState, saveFailure, previewing } = props;
  const { focusRequest, onFocusHandled, effectiveDevice } = panes;
  const { activePage, selectedIndex, selection, select } = pages;
  const { readOnly } = useEditor();
  const rootRef = useRef<HTMLDivElement>(null);
  const pageSettingsSlug = usePageSettingsSlug();
  const selected = selectedIndex >= 0 && activePage ? activePage.sections[selectedIndex] : null;
  const selectedKey = selected ? sectionKey(selected) : null;
  const activeSlug = activePage?.slug ?? null;
  const showsPage = !selected && activeSlug !== null && pageSettingsSlug === activeSlug;
  const formIds = useMemo(() => content.forms.map((form) => form.id), [content.forms]);
  // V3-10: the sheet over the preview says why a tap on text does not edit it, where the preview is too narrow for that.
  const bottomSheet = useMediaQuery(NARROW_QUERY);
  const phoneFrame = DEVICE_WIDTH[effectiveDevice] < INLINE_EDIT_MIN_WIDTH;
  // The tab the operator chose; it stays across selections while the next section has it too.
  const [chosenTab, setChosenTab] = useState<InspectorTabId>("content");
  const tabIds = selected ? inspectorTabsFor(content, selected) : (["content"] as InspectorTabId[]);
  // A field asked for (a pick in the preview, «Μετάβαση») shows its own tab: adjusted while rendering, once per request.
  const [followedRequest, setFollowedRequest] = useState<number | null>(null);
  if (focusRequest?.kind === "field" && focusRequest.key === selectedKey && focusRequest.nonce !== followedRequest && selected) {
    setFollowedRequest(focusRequest.nonce);
    setChosenTab(tabOfField(entrySpec(selected, content.blocks), focusRequest.field));
  }
  const activeTab: InspectorTabId = tabIds.includes(chosenTab) ? chosenTab : "content";
  const tabs = INSPECTOR_TABS.filter((tab) => tabIds.includes(tab.id));

  // A section chosen while the page settings were open takes the inspector; closing it later shows nothing.
  useEffect(() => {
    if (selectedKey !== null) closePageSettings();
  }, [selectedKey]);

  // Page settings open for another page are closed once the editor stands elsewhere: coming back must not reopen them.
  useEffect(() => keepPageSettingsFor(activeSlug), [activeSlug]);

  // A «Μετάβαση» to a field of the active page's own settings opens them first.
  useEffect(() => {
    if (focusRequest?.kind === "page-field" && focusRequest.slug === activeSlug) openPageSettings(focusRequest.slug);
  }, [focusRequest, activeSlug]);

  // A pick in the preview on an item of the site's own data opens that row of the data form.
  const fieldRequest = focusRequest?.kind === "field" && focusRequest.key === selectedKey ? focusRequest : null;
  const selectedSpec = selected ? entrySpec(selected, content.blocks) : undefined;
  const dataItem = dataItemOf(selectedSpec, fieldRequest);
  // As the preview marks it: texts the canvas edits in place, none in a synced block placement (edited in «Κοινές ενότητες»).
  const syncedPlacement = selected !== null && "$ref" in selected && selected.mode !== "copy";
  const hasInlineText = selectedSpec !== undefined && !syncedPlacement && inlineTextFields(selectedSpec).length > 0;

  // The control that had the focus when the inspector opened: closing gives it back (before the focus effect below moves it).
  const shown = inspectorShown({ hasPage: Boolean(activePage), hasSelected: selected !== null && selected !== undefined, showsPage, closedByEdit: selection?.inspector === false });
  const lastControl = useRef<FocusOpener<HTMLElement> | null>(null);
  const openerRef = useRef<FocusOpener<HTMLElement> | null>(null);
  const wasShown = useRef(false);
  // The last control the focus stood on (a row picked in «Ενότητες» is gone by the time the inspector shows).
  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      lastControl.current = nextLastControl(lastControl.current, target);
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);
  useEffect(() => {
    if (shown && !wasShown.current) openerRef.current = openerOnShow(document.activeElement, lastControl.current);
    // Closed another way than «Κλείσιμο» (Ctrl+Z took the section away, Esc on the page): the keyboard goes back too.
    if (!shown && wasShown.current && focusLostOnClose(document.activeElement)) focusOpener(openerRef.current);
    wasShown.current = shown;
  }, [shown]);

  // Focus follows the frame's request once: the frame drops a handled one, so a later mount never replays it.
  useEffect(() => {
    const settings = rootRef.current;
    if (!settings || !focusRequest) return;
    let target: HTMLElement | null = null;
    if (focusRequest.kind === "field" && focusRequest.key === selectedKey) {
      target = sectionFieldTarget(settings, focusRequest, dataItem, readOnly);
      // «Κίνηση ενότητας…» asks for the animation panel: its button takes the focus and, closed, opens it (RS-ANIM-05).
      if (focusRequest.field === ANIMATION_FIELD && !readOnly) {
        const toggle = settings.querySelector<HTMLElement>(`[data-field-path="${ANIMATION_FIELD}"] [data-animation-toggle]`);
        if (toggle?.getAttribute("aria-expanded") === "false") toggle.click();
        if (toggle) target = toggle;
      }
      openFoldsAround(target);
      target?.scrollIntoView({ block: "nearest" });
    } else if (focusRequest.kind === "page-field" && showsPage && focusRequest.slug === activeSlug) {
      target = pageFieldTarget(settings, focusRequest.field, readOnly);
      openFoldsAround(target);
      target?.scrollIntoView({ block: target.tagName === "H2" ? "nearest" : "center" });
    } else {
      return;
    }
    // No field takes focus (a read-only site, a section without fields): the inspector's heading does.
    if (target) target.focus();
    else focusInspectorHeading();
    onFocusHandled(focusRequest.nonce);
  }, [focusRequest, onFocusHandled, selectedKey, dataItem, readOnly, showsPage, activeSlug]);

  // A section selected by an in-place edit in the preview keeps the settings closed until «Ρυθμίσεις» asks (UXF-15).
  if (!activePage || !shown) return null;
  const close = () => {
    select(null);
    closePageSettings();
    focusOpener(openerRef.current);
  };

  if (selected) {
    return (
      <InspectorFrame
        title={sectionName(selectedIndex, outlineLabel(selected, locale, content.blocks))}
        crumbs={[pageLabel(activePage)]}
        tabs={tabs}
        activeTab={activeTab}
        onTab={setChosenTab}
        onClose={close}
        saveState={saveState}
        saveFailure={saveFailure}
        previewing={previewing}
        editNoteFor={sheetCarriesEditNote({ bottomSheet, phoneFrame, readOnly, hasInlineText }) ? selectedKey ?? undefined : undefined}
        openedFrom={selection?.from ?? "panel"}
        id={EDITOR_SETTINGS_ID}
      >
        <SectionInspectorSectionBody
          rootRef={rootRef}
          activeTab={activeTab}
          content={content}
          activePage={activePage}
          selected={selected}
          selectedIndex={selectedIndex}
          selectedField={selection?.field}
          formIds={formIds}
          device={effectiveDevice}
          onEditBlock={openBlock}
          locale={locale}
        />
      </InspectorFrame>
    );
  }
  return (
    <SectionInspectorPage
      rootRef={rootRef}
      readOnly={readOnly}
      content={content}
      activePage={activePage}
      onClose={close}
      saveState={saveState}
      saveFailure={saveFailure}
      previewing={previewing}
    />
  );
}

/** The body of a section's settings: the device switch on «Διάταξη», then the section's own fields. */
function SectionInspectorSectionBody({
  rootRef,
  activeTab,
  content,
  activePage,
  selected,
  selectedIndex,
  selectedField,
  formIds,
  device,
  onEditBlock,
  locale,
}: {
  rootRef: RefObject<HTMLDivElement | null>;
  activeTab: InspectorTabId;
  content: SectionFieldsProps["content"];
  activePage: SectionFieldsProps["activePage"];
  selected: SectionFieldsProps["selected"];
  selectedIndex: number;
  selectedField: SectionFieldsProps["selectedField"];
  formIds: SectionFieldsProps["formIds"];
  device: SectionFieldsProps["device"];
  onEditBlock: SectionFieldsProps["onEditBlock"];
  locale: SectionFieldsProps["locale"];
}) {
  return (
    <div ref={rootRef} className="editor-inspector-body" data-settings-panel="">
      <InspectorBodyStyles />
      {/* «Διάταξη» holds what each screen size keeps for itself: the device switch's copy above it. */}
      {activeTab === "layout" ? <DeviceSwitch place="inspector" /> : null}
      <SelectedSectionFields
        content={content}
        activePage={activePage}
        selected={selected}
        selectedIndex={selectedIndex}
        selectedField={selectedField}
        formIds={formIds}
        device={device}
        onEditBlock={onEditBlock}
        pane={activeTab}
        locale={locale}
      />
    </div>
  );
}

/** The inspector of the active page's own settings (no section selected). */
function SectionInspectorPage({
  rootRef,
  readOnly,
  content,
  activePage,
  onClose,
  saveState,
  saveFailure,
  previewing,
}: InspectorSaveStatus & {
  rootRef: RefObject<HTMLDivElement | null>;
  readOnly: boolean;
  content: SectionFieldsProps["content"];
  activePage: SectionFieldsProps["activePage"];
  onClose: () => void;
}) {
  return (
    <InspectorFrame title="Ρυθμίσεις σελίδας" crumbs={[pageSettingsSubject(pageLabel(activePage))]} tabs={INSPECTOR_TABS.slice(0, 1)} activeTab="content" onTab={() => undefined} onClose={onClose} saveState={saveState} saveFailure={saveFailure} previewing={previewing} id={EDITOR_SETTINGS_ID}>
      <div ref={rootRef} className="editor-inspector-body" data-settings-panel="">
        <InspectorBodyStyles />
        <fieldset className="editor-lock" disabled={readOnly}>
          <PageSettings key={activePage.slug} page={activePage} content={content} />
        </fieldset>
      </div>
    </InspectorFrame>
  );
}

/** The lock fieldset only disables the fields on a read-only site: no box of its own (as in the old tab panel). */
const INSPECTOR_BODY_STYLES = `
.editor-inspector-body fieldset.editor-lock { border: none; margin: 0; padding: 0; min-width: 0; display: flex; flex-direction: column; gap: var(--rs-space-3); }
`;
