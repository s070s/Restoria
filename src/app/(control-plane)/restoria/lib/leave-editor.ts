/**
 * «← Οι ιστότοποί μου» (UXF-17): leaving the editor for the dashboard. A pending edit is saved first, and the Owner
 * sees that this is happening; when the save fails, the question is asked in the app, and the browser's own
 * «Leave site» box stays quiet because the Owner has already answered. Every other way out of the editor (the client
 * record, a delete, a new or copied site) goes through `leaveForUrl`, which quiets the box the same way.
 */

/** The sign shown while the save before leaving runs (a save may wait up to 30 s for an answer). */
export const LEAVING_SAVE_SENTENCE = "Αποθήκευση πριν την έξοδο…";

/** The in-app question when the last changes could not be saved (`ConfirmOptions` of the editor's dialogs). */
export const UNSAVED_LEAVE_DIALOG = {
  title: "Οι αλλαγές δεν αποθηκεύτηκαν",
  message: "Οι τελευταίες αλλαγές σας δεν αποθηκεύτηκαν. Αν φύγετε τώρα, θα χαθούν.",
  confirmLabel: "Έξοδος χωρίς αποθήκευση",
  cancelLabel: "Μένω εδώ",
  destructive: true,
} as const;

interface LeaveEditorSteps {
  /**
   * `EditorApi.isPreviewingSaved`: a version is only being looked at and the Owner's own work was saved before it.
   * Leaving then just ends the preview: nothing is lost, so nothing is saved and nothing is asked.
   */
  isPreviewingSaved: () => boolean;
  /** `EditorApi.flush`: saves what is unsaved; `true` = nothing is left unsaved. */
  flush: () => Promise<boolean>;
  /** Shows or hides «Αποθήκευση πριν την έξοδο…». */
  showSaving: (saving: boolean) => void;
  /** Asks the in-app question; `true` = leave anyway. */
  askLeaveUnsaved: () => Promise<boolean>;
  /** `EditorApi.allowLeave`: the browser's «Leave site» box stays quiet from here on. */
  allowLeave: () => void;
  leave: () => void;
}

export async function leaveEditor({ isPreviewingSaved, flush, showSaving, askLeaveUnsaved, allowLeave, leave }: LeaveEditorSteps): Promise<void> {
  if (isPreviewingSaved()) {
    allowLeave();
    leave();
    return;
  }
  showSaving(true);
  // A save that throws counts as «not saved», like every command that saves first.
  const saved = await flush().catch(() => false);
  showSaving(false);
  if (!saved && !(await askLeaveUnsaved())) return;
  allowLeave();
  leave();
}

/** The page changes with a full load, never a client-side route change: the next editor starts from a clean slate. */
export function assignLocation(url: string): void {
  window.location.assign(url);
}

/**
 * Leaves the editor for `url` after the Owner has already answered (a dialog, a confirmed delete, a chosen site): the
 * browser's own «Leave site» box stays quiet. `assign` is the page change, replaceable for a test.
 */
export function leaveForUrl(api: { allowLeave(): void } | null, url: string, assign: (url: string) => void = assignLocation): void {
  api?.allowLeave();
  assign(url);
}
