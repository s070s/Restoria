import type { EditorMenuFacts } from "@/app/admin/shell/editor-menus";

/**
 * The facts «Περισσότερα» and the command search are built from (`shell/editor-menus.ts`), for a local desktop site
 * with nothing selected and every callback doing nothing. A test overrides what it is about.
 */
export function editorMenuFacts(overrides: Partial<EditorMenuFacts> = {}): EditorMenuFacts {
  const none = () => undefined;
  return {
    mac: false,
    readOnly: false,
    commands: undefined,
    editorApi: { flush: async () => true, markPublishStart: () => undefined, allowLeave: () => undefined, isPreviewingSaved: () => false, document: () => ({}), replaceDocument: () => undefined, undo: () => undefined, openField: () => undefined, publishHold: () => null },
    siteName: "Ιατρείο Α",
    onRenamed: none,
    onSave: none,
    publishBlocked: false,
    openDialog: none,
    undo: none,
    redo: none,
    canUndo: false,
    canRedo: false,
    sectionCommand: none,
    hasActivePage: true,
    canRestructure: false,
    selectedIndex: -1,
    sectionCount: 3,
    selectedHidden: false,
    canToggleHidden: false,
    lockReason: null,
    insertAt: 3,
    isPhone: false,
    locale: "el",
    setLocale: none,
    textLanguageShown: true,
    device: "desktop",
    setDevice: none,
    showOutlines: true,
    toggleOutlines: none,
    advanced: false,
    ...overrides,
  };
}
