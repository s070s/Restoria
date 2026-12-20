"use client";

import { useCallback, useEffect, useMemo, useRef, type Dispatch, type RefObject, type SetStateAction } from "react";
import { sectionName } from "@/lib/editor-crumbs";
import { visibleSectionIndices } from "@/lib/content-resolve";
import { asLocalized } from "@/lib/editor-values";
import { inlineTextFields, mediaFields as specMediaFields } from "@/lib/field-spec-helpers";
import { FIELD_SPECS } from "@/lib/field-specs";
import { withElementLayout } from "@/lib/freeform-canvas";
import { pickableMedia } from "@/lib/media-pick";
import { keepClosedSettings, pickSelectOptions, settingsColumnOpen, type PickMode } from "@/lib/preview-post";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";
import type { Content } from "@/lib/schema";
import { sectionKey } from "@/lib/section-keys";
import { updateSectionPropsByKey } from "@/lib/section-ops";
import { SECTION_TYPES } from "@/lib/section-types";
import type { Locale } from "@/lib/types";
import type { CommitOptions } from "../editor-context";
import { clearPartsClipboard, PART_NAMES, partsMessageOutcome, pickedPart, withPartPlaceProps, withPartWordsProps, type BuilderChoices } from "../parts-builder";
import type { PreviewLayoutMessage, PreviewPartsMessage, SectionAction } from "../preview/protocol";
import { outlineLabel } from "../tab-pages";
import type { UndoStack } from "../undo-stack";
import { usePageSettingsSlug } from "../panels/page-settings-state";
import { usePreviewSelection } from "./frame-hooks";
import type { Notice } from "./shell-types";
import type { useSiteMedia } from "./use-site-media";
import type { usePageSelection } from "./use-page-selection";
import type { usePanes } from "./use-panes";
import type { LatestHandlers } from "./use-stable-commands";

/**
 * What the preview needs from the field specs, computed once here so the specs stay out of the preview's bundle
 * (DESIGN §3.5): per type, the canvas-editable texts, the pickable images and the empty hint. (The type's Greek
 * label is not sent: the preview has `section-types` already.)
 * Only types whose content lives outside their props (`spec.data`) get an empty hint, because the preview offers
 * «Επεξεργασία στοιχείων» exactly for the types listed there (`PreviewEditorState.emptyHints`).
 */
const PREVIEW_SPEC_DATA = (() => {
  const inlineFields: Record<string, string[]> = {};
  const mediaFields: Record<string, string[]> = {};
  const emptyHints: Record<string, string> = {};
  for (const info of SECTION_TYPES) {
    const spec = FIELD_SPECS[info.type];
    inlineFields[info.type] = spec ? inlineTextFields(spec) : [];
    mediaFields[info.type] = spec ? specMediaFields(spec) : [];
    if (spec?.data) emptyHints[info.type] = spec.data.note;
  }
  return { inlineFields, mediaFields, emptyHints, partNames: PART_NAMES };
})();

/** Whether `doc` has a service page `slug` (`/services/<slug>`): a doctor document's service with that identifier. */
function hasServicePage(doc: Content, slug: string): boolean {
  return doc.vertical === "doctor" && doc.practice.services.some((service) => service.slug === slug);
}

interface PreviewWiringOptions {
  implRef: RefObject<LatestHandlers | null>;
  undoStack: UndoStack<Content>;
  panes: ReturnType<typeof usePanes>;
  pages: ReturnType<typeof usePageSelection>;
  siteMedia: ReturnType<typeof useSiteMedia>;
  content: Content;
  locale: Locale;
  readOnly: boolean;
  announce: (text: string) => void;
  setNotice: Dispatch<SetStateAction<Notice | null>>;
  setNoticeFocus: Dispatch<SetStateAction<number>>;
  commit: (doc: Content, text: string, options?: CommitOptions) => void;
}

interface CanvasCommandsOptions {
  implRef: RefObject<LatestHandlers | null>;
  readOnly: boolean;
  showTab: ReturnType<typeof usePanes>["showTab"];
  select: ReturnType<typeof usePageSelection>["select"];
  selection: ReturnType<typeof usePageSelection>["selection"];
  setSelection: ReturnType<typeof usePageSelection>["setSelection"];
  nonceRef: ReturnType<typeof usePageSelection>["nonceRef"];
  pageSettingsSlug: ReturnType<typeof usePageSettingsSlug>;
  setContent: UndoStack<Content>["setContent"];
  setNoticeFocus: Dispatch<SetStateAction<number>>;
}

/** What the canvas says back about one section: a pick, a toolbar action, a word typed in place. */
function useCanvasCommands({
  implRef,
  readOnly,
  showTab,
  select,
  selection,
  setSelection,
  nonceRef,
  pageSettingsSlug,
  setContent,
  setNoticeFocus,
}: CanvasCommandsOptions) {
  const onPick = useCallback(
    (pick: { index: number; field?: string; item?: number; keepPane?: true; mode?: PickMode }) => {
      const page = implRef.current?.activePage;
      const entry = page?.sections[pick.index];
      if (!entry) return;
      // A carousel control only selects: no keyboard focus moved into the inspector, so the tap stays in the preview.
      // A click that started an in-place edit selects too, but leaves the settings closed (UXF-15).
      showTab("pages");
      const inspectorOpen = settingsColumnOpen(selection, pageSettingsSlug, page?.slug);
      select({ key: sectionKey(entry), field: pick.field, item: pick.item, scroll: false, from: "preview", ...pickSelectOptions(pick, inspectorOpen) });
    },
    [implRef, select, showTab, selection, pageSettingsSlug],
  );
  const onAction = useCallback((index: number, action: SectionAction) => {
    const page = implRef.current?.activePage;
    const entry = page?.sections[index];
    if (!page || !entry) return;
    // «Ρυθμίσεις» on the toolbar: the explicit way to open the settings of a section selected by an in-place edit (UXF-15).
    // The text being edited names its field, so the settings open with that field focused.
    if (action === "open-settings") {
      const key = sectionKey(entry);
      select({ key, field: selection?.key === key ? selection.field : undefined, scroll: false, focus: true, from: "preview" });
      return;
    }
    nonceRef.current += 1;
    setSelection({ key: sectionKey(entry), scroll: false, nonce: nonceRef.current, ...keepClosedSettings(selection, sectionKey(entry)) });
    // Moves from the preview pass the hidden sections: the frame draws none of them, so a one-step swap would not show.
    const acted = implRef.current?.runSection(action, index, false, true);
    // Focus stays in the frame — unless the pressed toolbar button is gone (a deleted or hidden section has no
    // toolbar) or disabled (a move to the first or last place): then it goes to the notice's «Αναίρεση», the
    // action's own undo, instead of dropping to the frame's <body>.
    const doc = implRef.current?.content;
    const drawn = doc ? visibleSectionIndices(doc, page.sections) : [];
    const place = drawn.indexOf(index);
    const lost = action === "delete" || action === "toggle-hidden" || (action === "move-up" && place === 1) || (action === "move-down" && place === drawn.length - 2);
    if (acted && lost) setNoticeFocus((n) => n + 1);
  }, [implRef, select, selection, setSelection, nonceRef, setNoticeFocus]);
  const onInlineCommit = useCallback(
    (commit: { index: number; field: string; locale: Locale; value: string }) => {
      const page = implRef.current?.activePage;
      const entry = page?.sections[commit.index];
      if (!page || !entry || readOnly) return false;
      // A «Σύνθεση» part's words (`part:<id>`, plan 42 phase 4) go into its tree.
      const part = pickedPart(commit.field);
      // A detached copy that still shows its block's props gets its own with the edit in them.
      setContent((current) =>
        updateSectionPropsByKey(current, page.slug, sectionKey(entry), (props) =>
          part !== null
            ? withPartWordsProps(props, part, commit.locale, commit.value)
            : { ...props, [commit.field]: { ...asLocalized(props[commit.field]), [commit.locale]: commit.value } },
        ),
      );
      return true;
    },
    [implRef, readOnly, setContent],
  );
  return { onPick, onAction, onInlineCommit };
}

interface LayoutCommandsOptions {
  implRef: RefObject<LatestHandlers | null>;
  readOnly: boolean;
  content: Content;
  committedMedia: ReturnType<typeof useSiteMedia>["committedMedia"];
  select: ReturnType<typeof usePageSelection>["select"];
  setContentFrom: UndoStack<Content>["setContentFrom"];
  settle: UndoStack<Content>["settle"];
  revert: UndoStack<Content>["revert"];
  announce: (text: string) => void;
  setNotice: Dispatch<SetStateAction<Notice | null>>;
  commit: (doc: Content, text: string, options?: CommitOptions) => void;
}

/** What the canvas says back about layout: a freeform drag (one undo step per gesture) and a «Σύνθεση» builder edit. */
function useLayoutCommands({
  implRef,
  readOnly,
  content,
  committedMedia,
  select,
  setContentFrom,
  settle,
  revert,
  announce,
  setNotice,
  commit,
}: LayoutCommandsOptions) {
  // A freeform element dragged, resized or restacked on the canvas (plan 42): every message of one drag joins ONE
  // undo step (`setContentFrom` with the gesture's own source), «end» closes it and «cancel» (Esc) takes it back.
  const layoutGesture = useRef<{ id: number; source: object } | null>(null);
  const onLayout = useCallback(
    (edit: Omit<PreviewLayoutMessage, "source">) => {
      const page = implRef.current?.activePage;
      const entry = page?.sections[edit.index];
      if (!page || !entry || readOnly) return false;
      if (layoutGesture.current?.id !== edit.gesture) layoutGesture.current = { id: edit.gesture, source: {} };
      const { source } = layoutGesture.current;
      // A «Σύνθεση» part in an «Ελεύθερο πλέγμα» (plan 42 phase 4) keeps its cell in the tree.
      const { part } = edit;
      const update = (current: Content) =>
        updateSectionPropsByKey(current, page.slug, sectionKey(entry), (props) =>
          part !== undefined ? withPartPlaceProps(props, part, edit.breakpoint, edit.patch) : withElementLayout(props, edit.element, edit.breakpoint, edit.patch),
        );
      if (edit.phase === "cancel") {
        // The step already closed (a long pause mid-drag): the old values go back as a step of their own.
        if (revert(source)) return true;
        setContentFrom(update, source);
        settle();
        return true;
      }
      setContentFrom(update, source);
      if (edit.phase === "end") settle();
      return true;
    },
    [implRef, readOnly, setContentFrom, settle, revert],
  );
  // The «Σύνθεση» builder in the preview (plan 42 phase 4): a tile dropped, a part moved, Ctrl+D / Del / Ctrl+C / V.
  // One undo step each, said with «Αναίρεση»; the part it leaves chosen is selected (the side panel follows).
  const builderChoices = useMemo<BuilderChoices>(
    () => ({
      media: pickableMedia(committedMedia)[0]?.path,
      form: content.forms[0]?.id,
      component: Object.keys(content.blocks).find((id) => content.blocks[id].type === PARTS_SECTION_TYPE),
    }),
    [committedMedia, content.forms, content.blocks],
  );
  const onParts = useCallback(
    (message: Omit<PreviewPartsMessage, "source">) => {
      const page = implRef.current?.activePage;
      const entry = page?.sections[message.index];
      const doc = implRef.current?.content;
      if (!page || !entry || !doc || readOnly) return false;
      const outcome = partsMessageOutcome(doc, page.slug, entry, message, builderChoices);
      if (!outcome) return false;
      if (outcome.kind === "said") {
        announce(outcome.text);
        if (outcome.refused) setNotice({ kind: "warn", text: outcome.text, doc });
        return false;
      }
      commit(outcome.doc, outcome.text);
      select({ key: outcome.key, field: outcome.selected, scroll: false });
      return true;
    },
    [implRef, readOnly, builderChoices, announce, setNotice, commit, select],
  );
  // A newly opened site starts with an empty parts clipboard: a copied part never reaches another site.
  useEffect(() => clearPartsClipboard(), []);
  return { onLayout, onParts };
}

/**
 * The live preview's side of the editor (DESIGN §3.5): what it is told (the editor state, the selection) and what
 * it says back — a link followed, a section picked, a toolbar action, a word typed on the canvas, a freeform drag,
 * a «Σύνθεση» builder edit. Stable callbacks, so the preview registers its message listener once.
 */
export function usePreviewWiring({
  implRef,
  undoStack,
  panes,
  pages,
  siteMedia,
  content,
  locale,
  readOnly,
  announce,
  setNotice,
  setNoticeFocus,
  commit,
}: PreviewWiringOptions) {
  const { setContent, setContentFrom, settle, revert } = undoStack;
  const { showTab, showOutlines } = panes;
  const { activePage, selection, setSelection, setPreviewService, choosePage, selectedIndex, nonceRef, select } = pages;
  const { committedMedia } = siteMedia;
  // Open page settings are an open column too: a first-click edit must not close it under the pointer.
  const pageSettingsSlug = usePageSettingsSlug();

  const onPreviewNavigate = useCallback((slug: string, _hash?: string, service?: string) => {
    const doc = implRef.current?.content;
    // A service's own page (D2): shown with the draft's data, the edited page staying as it is.
    if (service && doc && hasServicePage(doc, service)) {
      setPreviewService(service);
      return;
    }
    if (implRef.current?.pages.some((page) => page.slug === slug)) choosePage(slug);
  }, [implRef, choosePage, setPreviewService]);
  const { onPick, onAction, onInlineCommit } = useCanvasCommands({
    implRef, readOnly, showTab, select, selection, setSelection, nonceRef, pageSettingsSlug, setContent, setNoticeFocus,
  });
  const { onLayout, onParts } = useLayoutCommands({
    implRef, readOnly, content, committedMedia, select, setContentFrom, settle, revert, announce, setNotice, commit,
  });

  const activeSections = activePage?.sections;
  const blocks = content.blocks;
  const previewEditor = useMemo(
    () => ({
      editable: !readOnly,
      // The mouse builder of a «Σύνθεση» (D9 a).
      builder: !readOnly,
      showOutlines,
      scale: 1,
      keys: activeSections ? activeSections.map((entry) => sectionKey(entry)) : [],
      // The canvas toolbar names the selected section exactly as its outline row does.
      labels: activeSections ? activeSections.map((entry, index) => sectionName(index, outlineLabel(entry, locale, blocks))) : [],
      ...PREVIEW_SPEC_DATA,
    }),
    [readOnly, showOutlines, activeSections, locale, blocks],
  );
  const previewSelection = usePreviewSelection(selectedIndex, selection?.field, selection?.item, selection?.scroll ?? false, selection?.nonce ?? 0);

  return { onPreviewNavigate, onPick, onAction, onInlineCommit, onLayout, onParts, previewEditor, previewSelection };
}
