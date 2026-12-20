"use client";

import type { Dispatch, SetStateAction } from "react";
import { formatHistoryDate, previewBarText, restoredNoticeText, type HistoryEntry } from "@/lib/history";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import type { useDialogs } from "../dialogs";
import type { PersistenceController } from "../use-persistence";
import type { Notice, OpenDialog, Selection } from "./shell-types";

/** Asked before a version from the history replaces the working document while its last edits could not be saved. */
const UNSAVED_BEFORE_VERSION =
  "Οι τελευταίες αλλαγές σας δεν αποθηκεύτηκαν, οπότε δεν θα κρατηθούν στο ιστορικό. Αν συνεχίσετε, μένουν μόνο στην «Αναίρεση» αυτής της καρτέλας και χάνονται όταν κλείσει. Συνέχεια χωρίς αποθήκευση;";

interface VersionHistoryOptions {
  controller: PersistenceController<Content>;
  confirm: ReturnType<typeof useDialogs>["confirm"];
  setContent: (next: Content) => void;
  undo: () => void;
  setSelection: Dispatch<SetStateAction<Selection | null>>;
  setDialog: Dispatch<SetStateAction<OpenDialog>>;
  setNotice: Dispatch<SetStateAction<Notice | null>>;
  announce: (text: string) => void;
  /** Puts the keyboard on the notice's action once it is drawn («Επαναφορά» of the version bar, «Αναίρεση» after a restore). */
  setNoticeFocus: Dispatch<SetStateAction<number>>;
  /** Adds the services' addresses of a version taken in to the editor's follow set only, not its warning set (EDITOR-PANELS-02). */
  rememberVersionSlugs: (doc: Content) => void;
}

/** «Ιστορικό εκδόσεων…»: a version looked at («Προεπισκόπηση») or brought back («Επαναφορά»), the unsaved work kept first. */
export function useVersionHistory({ controller, confirm, setContent, undo, setSelection, setDialog, setNotice, announce, setNoticeFocus, rememberVersionSlugs }: VersionHistoryOptions) {
  /**
   * Before a version replaces the working document: the operator's unsaved work is saved first, so the version the
   * history keeps is really the current one. When that save fails, the operator is asked whether to go on anyway.
   */
  async function keepUnsavedWork(): Promise<boolean> {
    if (await controller.flushBeforeReplace()) return true;
    return confirm({
      title: "Οι τελευταίες αλλαγές δεν αποθηκεύτηκαν",
      message: UNSAVED_BEFORE_VERSION,
      confirmLabel: "Συνέχεια",
      destructive: true,
    });
  }

  async function handleLoadVersion(restored: Content, entry: HistoryEntry) {
    if (!(await keepUnsavedWork())) return;
    // Only looked at: never autosaved until the operator edits it or saves (`loadVersion`).
    controller.loadVersion(restored);
    rememberVersionSlugs(restored);
    setContent(restored);
    setSelection(null);
    setDialog(null);
    // The bar of the version looked at (UXF-17): which one, «Επαναφορά» to keep it, «Πίσω στην τρέχουσα» (the undo step) to leave it.
    const text = previewBarText(entry.date);
    setNotice({
      kind: "info",
      text,
      action: { label: "Επαναφορά", run: () => void handleRestore(restored, entry) },
      secondAction: { label: "Πίσω στην τρέχουσα", run: undo },
      previewedVersion: entry.date,
      doc: restored,
    });
    setNoticeFocus((n) => n + 1);
    announce(text);
  }

  async function handleRestore(restored: Content, entry: HistoryEntry) {
    const ok = await confirm({
      title: "Επαναφορά έκδοσης",
      message: ui("Επαναφορά της έκδοσης της {date}; Η τρέχουσα μορφή κρατιέται στο ιστορικό· μπορείτε να επιστρέψετε σε αυτήν.", { date: formatHistoryDate(entry.date) }),
      confirmLabel: "Επαναφορά",
    });
    if (!ok) return;
    // Save a pending edit first, so the version the server keeps in history really is the current one.
    if (!(await keepUnsavedWork())) return;
    // A restore until one save of it goes through (a failed save's retry included): the server keeps what it replaces.
    const saved = controller.restore(restored);
    rememberVersionSlugs(restored);
    setContent(restored);
    setSelection(null);
    setDialog(null);
    if (!(await saved)) return; // a failed save speaks as the save alert
    // Said on screen as well as to a screen reader (UXF-17); «Αναίρεση» goes back to what it replaced.
    const text = restoredNoticeText(entry.date);
    setNotice({ kind: "ok", text, action: { label: "Αναίρεση", run: undo }, doc: restored });
    setNoticeFocus((n) => n + 1);
    announce(text);
  }

  return { handleLoadVersion, handleRestore };
}
