"use client";

import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { SETTINGS_PANEL_QUERY } from "@/lib/admin-layout";
import type { PaletteCommand } from "@/lib/command-search";
import { isApplePlatform } from "@/lib/editor-shortcuts";
import { withoutBlankPracticeRows } from "@/lib/editor-values";
import { pageLinkOptions } from "@/lib/freeform-values";
import type { MediaLibraryEntry } from "@/lib/media-library";
import { mediaSizesOf } from "@/lib/media-sizes";
import { partialSaveOf, resolveSaveState, saveStatusLabel } from "@/lib/save-policy";
import type { Content } from "@/lib/schema";
import { canHideSection, isSectionHidden, sectionLockReason } from "@/lib/section-ops";
import { createServiceSlugSets } from "@/lib/service-form";
import { ui } from "@/lib/ui-text";
import { useUiLanguage } from "@/lib/ui-text/use-ui-language";
import { useDialogs } from "./dialogs";
import { EditorContext, PageLinkOptionsContext, previewPaused, type EditorContextValue } from "./editor-context";
import { finderSource } from "./finder-settings";
import { renamedNotice, type EditorApi, type EditorHost, type HostUrls, type SiteCommands, type SpamCheckOptions } from "./host";
import { LivePreview } from "./live-preview";
import { textLanguageShown, textLocaleFor } from "@/lib/text-language-shown";
import { EnglishEnabledContext, LocaleProvider, TextLocaleScope, useEditorLocale } from "./locale-context";
import { rewriteMediaRefsInHistory } from "./media-rename";
import { closePageSettings } from "./panels/page-settings-state";
import { sheetCoversBar } from "./panels/settings-cards";
import { SectionInspector, SETTINGS_CARDS, SiteSettingsSheet, type PanelProps } from "./panels";
import type { PageCommandsHandle } from "./panels/page-tabs";
import { pageMenuItems } from "./tab-pages";
import { chooseUiLanguageReported } from "./choose-ui-language";
import { switchShownTheme, useShownDarkTheme } from "./ui-kit/theme-switch";
import { useInspectorShown } from "./panels/section-inspector";
import type { DraftResponse } from "./types";
import { useUndoStack } from "./undo-stack";
import { fieldMeta } from "./field-kit";
import { isUnsaved, usePersistence, type PartialSave } from "./use-persistence";
import { editorMenus, guideSteps, preferenceItems, withPreferenceItems, type EditorMenuFacts } from "./shell/editor-menus";
import { EditorNotices } from "./shell/editor-notices";
import { FrameErrorBoundary } from "./shell/frame-error-boundary";
import { useAdvancedSwitch, useAnnouncer, useMediaQuery } from "./shell/frame-hooks";
import { LinkedFieldOpener } from "./shell/linked-field-opener";
import { buildEditorCommands } from "./shell/palette-commands";
import { ShellDialogs } from "./shell/shell-dialogs";
import { DeviceContext } from "./device-context";
import { DerivedTextsProvider } from "./derived-texts-context";
import { FormNamesProvider } from "./form-names-context";
import { MediaProvider } from "./media-context";
import { TranslationReviewProvider } from "./translation-review-mark";
import { ShellStyleSheets, ShellTaskBar, ShellToolbar } from "./editor-shell-parts";
import { SettingsSkipLink } from "./shell/settings-skip-link";
import { EDITOR_CONTENT_ID, type OpenDialog } from "./shell/shell-types";
import { SITE_SETTINGS_LABEL } from "./shell/toolbar";
import { OUTLINE_LABEL } from "./ui-kit/labels";
import { useComponentLibrary } from "./shell/use-component-library";
import { useFocusKeeping } from "./shell/use-focus-keeping";
import { useNavigation } from "./shell/use-navigation";
import { useNotice } from "./shell/use-notice";
import { usePageSelection } from "./shell/use-page-selection";
import { usePanes } from "./shell/use-panes";
import { usePreviewWiring } from "./shell/use-preview-wiring";
import { usePublishGates } from "./shell/use-publish-gates";
import { useSaveProblems } from "./shell/use-save-problems";
import { useSectionCommands } from "./shell/use-section-commands";
import { useSiteMedia } from "./shell/use-site-media";
import { useStableCommands } from "./shell/use-stable-commands";
import { useVersionHistory } from "./shell/use-version-history";


/**
 * The editor frame (plan 62 Phase 5, option B): a sticky top — the task bar (← «Οι ιστότοποί μου», the site's name as
 * the page's `<h1>`, the command field «Τι θέλετε να αλλάξετε;» (Ctrl K), the «Ανακοίνωση» pill, ↶ ↷, the save
 * status, the languages and the theme, «Περισσότερα», «Δημοσίευση»), the toolbar (page tabs, the device switch,
 * «Ενότητες», «Ρυθμίσεις ιστότοπου») and one notice line — then the full-width preview, with the inspector beside it
 * while a section or a page's settings are chosen (a bottom sheet under 900 px). «Ρυθμίσεις ιστότοπου» is one side
 * sheet (`SiteSettingsSheet`), shown while `panes.tab` is not "pages".
 *
 * Imported by `AdminApp` with `import()` (`loadShell`); the history, catalogue, command search and help dialogs
 * (`shell/shell-dialogs.tsx`) load the same way when they first open.
 *
 * `Shell` only composes (plan 45, E6): its state and handlers are the hooks of `shell/` — the layout
 * (`use-panes`), the page and selection (`use-page-selection`), the media (`use-site-media`), saving
 * (`use-persistence.ts`, `use-save-problems`), what holds publishing back (`use-publish-gates`), the history
 * (`use-version-history`), the section commands (`use-section-commands`, all through `runSection`, which announces
 * what happened in the polite live region and offers «Αναίρεση» in the notice line), the ways to every place
 * (`use-navigation`) and the preview's messages (`use-preview-wiring`); the panels are `panels/`.
 */
export interface EditorShellProps {
  initial: DraftResponse;
  /** The static shell's title (the site's name), used until the document's own name is known. */
  title: string;
  media: MediaLibraryEntry[];
  host: EditorHost;
  urls: HostUrls;
  commands?: SiteCommands;
  /** A «Δοκιμή ξανά» brought the editor up: put focus on its heading (the retry button is gone). */
  focusTitle?: boolean;
}

/**
 * The save's answer for a document holding a value the schema refuses: what to send instead, and the sentence naming
 * the field. The check runs on what the save sends (without the blank rows it drops), so a new blank service is no error.
 */
function leaveOutRefusedContent(doc: Content, saved: Content): PartialSave<Content> | null {
  return partialSaveOf(doc, saved, { prepare: withoutBlankPracticeRows, labelOf: (labelPath) => fieldMeta(labelPath).label });
}

export default function EditorShell(props: EditorShellProps) {
  return (
    <LocaleProvider>
      <Shell {...props} />
    </LocaleProvider>
  );
}

function Shell({ initial, title, media, host, urls, commands, focusTitle }: EditorShellProps) {
  const readOnly = host.readOnly;
  const undoStack = useUndoStack<Content>(initial.base);
  const { content, setContent, setContentStep, undo, redo, rewriteAll, clear: clearHistory } = undoStack;
  const [chosenLocale, setLocale] = useEditorLocale();
  // A Greek-only site edits its texts in Greek alone (UXF2 V3-5): the English controls are hidden and everything, this frame and
  // the `TextLocaleScope` below it, edits ΕΛ whatever was picked. Nothing stored is touched; English on again gives the pick back.
  const englishShown = textLanguageShown(content);
  const locale = textLocaleFor(chosenLocale, englishShown);
  // The interface language (plan 39 W3): the frame below is keyed by it, so a switch draws every panel again.
  const uiLanguage = useUiLanguage();
  const darkTheme = useShownDarkTheme();
  // The page tabs' commands, for the command search (`PageTabs` fills it).
  const pageCommands = useRef<PageCommandsHandle | null>(null);
  // The open page-settings slug is a module value that outlives the editor: closed when the editor goes away.
  // Here, outside the frame keyed by the language, so a language switch does not close it.
  useEffect(() => closePageSettings, []);
  const dialogs = useDialogs();
  const { confirm, prompt, typeToConfirm } = dialogs;
  const dialogsApi = useMemo(() => ({ confirm, prompt, typeToConfirm }), [confirm, prompt, typeToConfirm]);
  const [mac] = useState(() => typeof navigator !== "undefined" && isApplePlatform(navigator.platform || navigator.userAgent || ""));
  const statusId = useId();

  const { liveRef, announce } = useAnnouncer();

  // ---- saving ----
  const { snapshot: save, controller } = usePersistence<Content>(content, {
    readOnly,
    draftUrl: urls.draft,
    start: initial,
    serialize: withoutBlankPracticeRows,
    // A refused value (a half-typed e-mail, a form id the schema rejects) is left out of the save, the rest goes out.
    leaveOutRefused: leaveOutRefusedContent,
  });
  // The services' addresses (EDITOR-PANELS-02), two mutable sets for the editor's lifetime, shared through the context:
  // the ones that may be live (followed: the loaded document's, every version taken in and every publish), and the
  // ones a loss is warned about (warned: the loaded document's and every publish; a previewed version can be undone).
  const [serviceSlugSets] = useState(() => createServiceSlugSets(initial.base));
  const { followedServiceSlugs, warnedServiceSlugs, rememberVersion, rememberPublished, publishStarted } = serviceSlugSets;
  // What the api reads of this render (the document, and the navigation declared further down): set after every render.
  const latest = useRef<{ content: Content; openField: (path: readonly (string | number)[]) => void; publishHold: string | null } | null>(null);
  const editorApi = useMemo<EditorApi>(
    () => ({
      flush: () => controller.flush(),
      markPublishStart: () => publishStarted(controller.savedDocument()),
      allowLeave: () => controller.allowLeave(),
      isPreviewingSaved: () => controller.isPreviewing() && !controller.hasUnsavedOwnWork(),
      document: () => latest.current?.content ?? initial.base,
      // One step of the history: a typing burst still in its pause ends first, so Ctrl+Z takes back this change alone.
      // The controller is told first (idempotent with its effect): the `flush()` that follows saves this document, not
      // the one before it, whatever the order of React's passes (as UXF-05's rename does).
      replaceDocument: (next) => {
        controller.setDoc(next as Content);
        setContentStep(next as Content);
      },
      undo: () => {
        controller.setDoc(undo());
      },
      openField: (path) => latest.current?.openField(path),
      publishHold: () => latest.current?.publishHold ?? null,
    }),
    [controller, publishStarted, initial.base, setContentStep, undo],
  );
  const dirtyNow = isUnsaved(content, save.lastSaved);
  const saveState = resolveSaveState({ dirty: dirtyNow, saving: save.saving, failure: save.failure, readOnly });
  // A failed save speaks once, as an alert: under the bar (`EditorNotices`), or in the footer of the full modal settings sheet (its bar is inert).
  const alertText = saveState === "error" ? save.message : null;
  // The failed save's automatic retry: its line sits under the bar, or in the footer of the full modal settings sheet (UXF-18).
  const retry = { failure: save.failure, retryAt: save.retryAt, onRetryNow: () => void controller.retryNow() };

  const siteMedia = useSiteMedia({ media, urls, content });
  const mediaSizes = useMemo(() => mediaSizesOf(siteMedia.committedMedia), [siteMedia.committedMedia]);

  // ---- pages, selection, layout ----
  const panes = usePanes(uiLanguage);
  const { isPhone, rootRef, topRef } = panes;
  const pages = usePageSelection(content, panes.setFocusRequest);
  const { activePage, activePageSlug, selectedIndex, selectedEntry, setSelection, setPreviewService } = pages;
  const [advanced, setAdvanced] = useAdvancedSwitch();
  const [renamedTo, setSiteName] = useState(host.siteName);
  // The site's commands hold its list name as last read, which a save can make follow the site's name: the heading
  // follows it quietly (a rename is announced instead, `onRenamed`).
  const siteName = host.siteName !== undefined && commands?.siteName ? commands.siteName : renamedTo;
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const { setNotice, shownNotice, noticeActionRef, setNoticeFocus, commit, dismissNotice, holdNotice } = useNotice({ content, readOnly, previewing: save.previewing, setContentStep, undo, announce });
  const [activeBlockId, setActiveBlockId] = useState<string | null>(Object.keys(content.blocks)[0] ?? null);

  useFocusKeeping({ focusTitle, activePageSlug, content, rootRef });
  const saveProblems = useSaveProblems({ readOnly, urls, initial, content, save, dirtyNow, controller, confirm, announce, commit });

  // Leaving the editor drops the in-session undo history.
  useEffect(() => clearHistory, [clearHistory]);

  // The pages a section's button can lead to (`PageLinkField`): the same objects until the pages change.
  const pageLinks = useMemo(() => pageLinkOptions(content.pages), [content.pages]);
  const gates = usePublishGates({ readOnly, commands, content, controller, announce });
  // A finished publish (REGRESSION2-03) sent the saved document as it was when the publish started (`markPublishStart`):
  // its addresses are live from now on. Not a save, which would freeze a new service's address within seconds. A
  // publish from elsewhere (another tab's) freezes the saved document now and drops a start copy left by a cancelled one.
  useEffect(() => commands?.onPublished?.((source) => rememberPublished(controller.savedDocument(), source)), [commands, controller, rememberPublished]);
  const versionHistory = useVersionHistory({ controller, confirm, setContent, undo, setSelection, setDialog, setNotice, announce, setNoticeFocus, rememberVersionSlugs: rememberVersion });

  // ---- commands ----
  const navigation = useNavigation({ panes, pages, content, locale, setActiveBlockId, setDialog, announce });
  useEffect(() => {
    // A held publish says why (the bar's button's own sentence), so a publish started elsewhere is held the same (UXF2-B5-A review R1).
    latest.current = { content, openField: navigation.openLinkedField, publishHold: gates.publishBlocked ? (gates.publishBlockedReason ?? null) : null };
  });
  const sectionCommands = useSectionCommands({
    panes,
    pages,
    content,
    locale,
    readOnly,
    commit,
    setContentStep,
    undo,
    redo,
    setDialog,
    setNotice,
    announce,
    handleSave: gates.handleSave,
  });
  const { runSection, runShortcut, runUnassigned } = sectionCommands;
  const stable = useStableCommands(
    { runSection, runShortcut, runUnassigned, openSiteGroup: navigation.openSiteGroup, pages: content.pages, activePage, content },
    mac,
  );
  const openInsert = useCallback((at: number) => setDialog({ kind: "insert", at }), [setDialog]);
  const library = useComponentLibrary({ readOnly, urls, commands, controller, setCommittedMedia: siteMedia.setCommittedMedia, setContentStep, clearHistory, setNotice, commit });

  // A renamed photo: every reference in the live document and every undo step follows, saved at once (UXF-05).
  const renameMediaReferences = useCallback(
    (path: string, newPath: string) => rewriteMediaRefsInHistory({ rewriteAll }, (doc) => controller.save("manual", doc), path, newPath),
    [rewriteAll, controller],
  );

  // The spam-check set-up is the control plane's (`SiteCommands.spamCheck`); the stable context calls the latest commands.
  const latestCommands = useRef(commands);
  useEffect(() => {
    latestCommands.current = commands;
  });
  // Every member is stable for the editor's lifetime (the host never changes while it is open), so the value
  // is built once and no consumer ever re-renders because of it.
  const [context] = useState<EditorContextValue>(() => ({
    host,
    readOnly,
    setContent,
    renameMediaReferences,
    saveNow: () => controller.flush(),
    select: pages.select,
    announce,
    commit,
    dialogs: dialogsApi,
    sectionCommand: stable.sectionCommand,
    openInsert,
    unassignedCommand: stable.unassignedCommand,
    openSiteGroup: stable.openSiteGroupCommand,
    library,
    showService: setPreviewService,
    followedServiceSlugs,
    warnedServiceSlugs,
    ...(commands?.spamCheck && !readOnly ? { spamCheck: (options: SpamCheckOptions) => latestCommands.current?.spamCheck?.(editorApi, options) } : {}),
  }));
  const { device, setDevice } = panes;
  const deviceValue = useMemo(() => ({ device, setDevice }), [device, setDevice]);

  const preview = usePreviewWiring({
    implRef: stable.implRef,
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
  });

  // ---- the task bar's facts: «Περισσότερα» and the command search are built from them ----
  const { showOutlines, setShowOutlines } = panes;
  const toggleOutlines = useCallback(() => setShowOutlines(!showOutlines), [showOutlines, setShowOutlines]);
  const onRenamed = useCallback(
    (name: string) => {
      setSiteName(name);
      // The rename is said (the bar's heading changes quietly), as on the dashboard.
      announce(renamedNotice(name));
    },
    [announce],
  );
  const canRestructure = selectedIndex >= 0 && !readOnly;
  const selectedHidden = selectedEntry ? isSectionHidden(selectedEntry) : false;
  const sectionCount = activePage?.sections.length ?? 0;
  const menuFacts: EditorMenuFacts = {
    mac,
    readOnly,
    commands,
    editorApi,
    siteName,
    onRenamed,
    onSave: stable.onSaveCommand,
    publishBlocked: gates.publishBlocked,
    publishBlockedReason: gates.publishBlockedReason,
    openDialog: setDialog,
    undo,
    redo,
    canUndo: undoStack.canUndo,
    canRedo: undoStack.canRedo,
    sectionCommand: stable.sectionCommand,
    hasActivePage: activePage !== null,
    canRestructure,
    selectedIndex,
    sectionCount,
    selectedHidden,
    canToggleHidden: canRestructure && activePage !== null && (selectedHidden || canHideSection(activePage, selectedIndex)),
    lockReason: activePage !== null && canRestructure ? sectionLockReason(activePage, selectedIndex) : null,
    insertAt: selectedIndex >= 0 ? selectedIndex + 1 : sectionCount,
    isPhone,
    locale,
    setLocale,
    textLanguageShown: englishShown,
    device,
    setDevice,
    showOutlines: panes.showOutlines,
    toggleOutlines,
    advanced,
  };
  const sheetOpen = panes.tab !== "pages";
  // «Ενότητες» and the settings sheet never overlap (AUD-09-c-005): opening one closes the other.
  const setOutline = (open: boolean) => {
    if (open && sheetOpen) navigation.closeSettings();
    panes.setOutlineOpen(open);
  };
  const openSettings = () => {
    panes.setOutlineOpen(false);
    navigation.openSettings();
  };
  const paletteCommands = (): PaletteCommand[] => {
    const pageHandle = pageCommands.current;
    const canEditPages = pageHandle !== null && !readOnly;
    // The editor-language and theme switches, and the open page's own menu: the same items as the bar and the tab's ▾.
    const preferences = preferenceItems({
      uiLanguage,
      setUiLanguage: (language) => void chooseUiLanguageReported(language),
      darkTheme,
      toggleTheme: () => switchShownTheme(darkTheme),
    });
    const menus = withPreferenceItems(editorMenus(menuFacts), preferences);
    const pageMenu = canEditPages && activePage ? [{ label: "Σελίδα", items: pageMenuItems(content, activePage, pageHandle.actions) }] : [];
    return buildEditorCommands({
      menus: [...menus, ...pageMenu],
      actions: [
        { id: "outline", group: "actions", label: OUTLINE_LABEL, run: () => setOutline(true) },
        { id: "site-settings", group: "actions", label: SITE_SETTINGS_LABEL, run: openSettings },
        ...(canEditPages ? [{ id: "new-page", group: "actions" as const, label: "Νέα σελίδα", run: pageHandle.openNewPage }] : []),
      ],
      cards: SETTINGS_CARDS,
      openCard: navigation.openCard,
      places: finderSource(content, activePageSlug ?? null, locale),
      goTo: navigation.chooseFound,
    });
  };

  const panelProps: PanelProps = {
    panes,
    pages,
    siteMedia,
    content,
    locale,
    advanced,
    setAdvanced,
    activeBlockId,
    setActiveBlockId,
    openBlock: navigation.openBlock,
  };
  const inspectorOpen = useInspectorShown(pages);
  const panelBeside = useMediaQuery(SETTINGS_PANEL_QUERY);
  // A version from the history only looked at: «Προβολή έκδοσης», not «Θα αποθηκευτεί σε λίγο…» (UXF-17).
  const previewing = shownNotice?.previewedVersion !== undefined;
  const statusText = saveStatusLabel(saveState, { savedAt: save.savedAt, failure: save.failure, previewing });

  return (
    <TextLocaleScope pick={chosenLocale} setPick={setLocale} englishShown={englishShown}>
    <EditorContext.Provider value={context}>
      {/* Outside the providers too: they walk the document while rendering, and a throw there must be caught (EDITOR-SHELL-03). */}
      <FrameErrorBoundary
        onCatch={() => {
          stable.onFrameBroken();
          saveProblems.rescueUnsaved();
        }}
        title={siteName || title} readOnly={readOnly}>
      <LinkedFieldOpener onOpen={navigation.openLinkedField} />
      <MediaProvider committed={siteMedia.committedMedia} known={siteMedia.knownMediaPaths} blur={readOnly ? null : siteMedia.blurLocal} youtubeThumb={readOnly ? null : siteMedia.youtubeThumbLocal} upload={readOnly ? null : siteMedia.uploadLocal}>
       <FormNamesProvider forms={content.forms}>
       <DerivedTextsProvider content={content}>
        <TranslationReviewProvider content={content} commit={commit} readOnly={readOnly}>
        <EnglishEnabledContext value={content.identity.englishEnabled}>
        <PageLinkOptionsContext value={pageLinks}>
        <DeviceContext value={deviceValue}>
        {/* A language change draws the labels again by keying the parts that hold them (`key={`top-${uiLanguage}`}` and its two siblings, each its own key), never the preview
            frame: its page keeps loaded, scrolled and selected, with no white flash (UXF-30). */}
        <div className="editor-root" ref={rootRef}>
          <ShellStyleSheets />
          <Fragment key={`top-${uiLanguage}`}>
          <a className="editor-skip-link" href={`#${EDITOR_CONTENT_ID}`}>
            {ui("Μετάβαση στο περιεχόμενο")}
          </a>
          <SettingsSkipLink open={inspectorOpen} />
          {/* The one banner: the task bar, the toolbar row and the notices (UXF2-B7-D). */}
          <header className="editor-top" ref={topRef}>
            <ShellTaskBar
              facts={menuFacts}
              mac={mac}
              readOnly={readOnly}
              commands={commands}
              editorApi={editorApi}
              locale={locale}
              setLocale={setLocale}
              heading={siteName || title}
              statusId={statusId}
              statusText={statusText}
              saveState={saveState}
              previewing={previewing}
              undoStack={undoStack}
              content={content}
              openSiteGroup={navigation.openSiteGroup}
              setDialog={setDialog}
              publishBlocked={gates.publishBlocked}
              publishBlockedReason={gates.publishBlockedReason}
            />
            <ShellToolbar
              panelProps={panelProps}
              pageCommands={pageCommands}
              outlineOpen={panes.outlineOpen}
              setOutlineOpen={setOutline}
              onOpenSettings={openSettings}
              locale={locale}
              setLocale={setLocale}
            />
            <EditorNotices
              readOnly={readOnly}
              commands={commands}
              editorApi={editorApi}
              content={content}
              locale={locale}
              save={save}
              saveState={saveState}
              alertText={alertText}
              saveProblems={saveProblems}
              missingMedia={siteMedia.missingMedia}
              gates={gates}
              navigation={navigation}
              shownNotice={shownNotice}
              onDismissNotice={dismissNotice}
              onHoldNotice={holdNotice}
              onRetryNow={retry.onRetryNow}
              // The full modal sheet draws the retry line too (the bar is inert behind it).
              showRetryLine={!sheetCoversBar(sheetOpen, panelBeside)}
              // The full modal sheet draws its own copy of the notice (the one here is inert behind it); beside the panel this one is live.
              noticeActionRef={sheetCoversBar(sheetOpen, panelBeside) ? undefined : noticeActionRef}
            />
          </header>
          </Fragment>
          <main className="editor-work">
            <section className="editor-preview" id={EDITOR_CONTENT_ID} tabIndex={-1} aria-label={ui("Προεπισκόπηση")}>
              <ShellPreview
                content={content}
                activePageSlug={activePageSlug}
                servicePage={pages.previewService}
                locale={locale}
                setLocale={setLocale}
                urls={urls}
                mediaSizes={mediaSizes}
                preview={preview}
                panes={panes}
                isPhone={isPhone}
                onKey={stable.onPreviewKey}
              />
            </section>
            <Fragment key={`inspector-${uiLanguage}`}>
              <SectionInspector {...panelProps} saveState={saveState} saveFailure={alertText} previewing={previewing} />
            </Fragment>
          </main>
          <div ref={liveRef} className="visually-hidden" aria-live="polite" />
          <Fragment key={`overlays-${uiLanguage}`}>
          {sheetOpen ? <SiteSettingsSheet {...panelProps} onClose={navigation.closeSettings} notice={shownNotice} noticeActionRef={noticeActionRef} onHoldNotice={holdNotice} saveFailure={alertText} saveState={saveState} previewing={previewing} retry={retry} /> : null}
          <ShellDialogLayer
            dialog={dialog}
            setDialog={setDialog}
            mac={mac}
            isPhone={isPhone}
            readOnly={readOnly}
            urls={urls}
            savedAt={save.savedAt}
            versionHistory={versionHistory}
            content={content}
            locale={locale}
            activePage={activePage}
            insertEntry={sectionCommands.insertEntry}
            commit={commit}
            paletteCommands={paletteCommands}
            guideSteps={() => guideSteps({ openSettings: navigation.openSettings, commands, editorApi, readOnly, publishBlocked: gates.publishBlocked })}
            dialogsElement={dialogs.element}
          />
          </Fragment>
        </div>
        </DeviceContext>
        </PageLinkOptionsContext>
        </EnglishEnabledContext>
        </TranslationReviewProvider>
       </DerivedTextsProvider>
       </FormNamesProvider>
      </MediaProvider>
      </FrameErrorBoundary>
    </EditorContext.Provider>
    </TextLocaleScope>
  );
}

type PreviewWiring = ReturnType<typeof usePreviewWiring>;

/** The live preview of the open page, paused behind the phone's sheet. */
function ShellPreview({
  content,
  activePageSlug,
  servicePage,
  locale,
  setLocale,
  urls,
  mediaSizes,
  preview,
  panes,
  isPhone,
  onKey,
}: {
  content: Content;
  activePageSlug: ComponentProps<typeof LivePreview>["activePageSlug"];
  servicePage: ComponentProps<typeof LivePreview>["servicePage"];
  locale: ComponentProps<typeof LivePreview>["locale"];
  setLocale: ComponentProps<typeof LivePreview>["onLocaleChange"];
  urls: HostUrls;
  mediaSizes: ComponentProps<typeof LivePreview>["mediaSizes"];
  preview: PreviewWiring;
  panes: PanelProps["panes"];
  isPhone: boolean;
  onKey: ComponentProps<typeof LivePreview>["onKey"];
}) {
  return (
    <LivePreview
      content={content}
      activePageSlug={activePageSlug}
      servicePage={servicePage}
      locale={locale}
      onNavigate={preview.onPreviewNavigate}
      onLocaleChange={setLocale}
      mediaBase={urls.mediaBase}
      publicBase={urls.publicBase}
      mediaSizes={mediaSizes}
      editor={preview.previewEditor}
      device={panes.effectiveDevice}
      selection={preview.previewSelection}
      onPick={preview.onPick}
      onAction={preview.onAction}
      onInlineCommit={preview.onInlineCommit}
      onKey={onKey}
      onLayout={preview.onLayout}
      onParts={preview.onParts}
      paused={previewPaused(isPhone, panes.tab)}
    />
  );
}

/** The frame's dialogs, then the confirm dialogs on top of them. */
function ShellDialogLayer({ dialogsElement, ...dialogProps }: ComponentProps<typeof ShellDialogs> & { dialogsElement: ReactNode }) {
  return (
    <>
      <ShellDialogs {...dialogProps} />
      {/* After the frame's dialogs: a confirm opens on top of one of them («Επαναφορά» over «Ιστορικό εκδόσεων»),
          and tools that take the last modal `<dialog>` in page order as the active one must find the confirm. */}
      {dialogsElement}
    </>
  );
}
