"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatHistoryDate } from "@/lib/history";
import { READ_ONLY_SENTENCE, STALE_SENTENCE } from "@/lib/publish-status";
import {
  browserRecoveryStorage,
  clearRecoveryCopy,
  offersRecovery,
  readRecoveryCopy,
  recoveryKey,
  savedAgainSince,
  writeRecoveryCopy,
  type RecoveryCopy,
} from "@/lib/recovery-copy";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { ADMIN_TITLE_ID } from "../AdminApp";
import type { CommitOptions } from "../editor-context";
import type { HostUrls } from "../host";
import type { DraftResponse } from "../types";
import type { PersistenceController, PersistenceSnapshot } from "../use-persistence";
import type { useDialogs } from "../dialogs";
import { keepUnsavedCopy, rescueUnsavedEdit } from "./rescue-unsaved";

/** How long after the last edit a failing editor refreshes its local recovery copy (one write per pause, not per key). */
const RECOVERY_WRITE_DELAY_MS = 1_000;

/** The notice offering the recovery copy a failed save left in this browser (`recovery-copy.ts`). */
export function recoverySentence(copy: RecoveryCopy, savedAgain = false): string {
  const offer = ui("Βρέθηκαν αλλαγές αυτού του ιστότοπου που δεν είχαν αποθηκευτεί ({date}), κρατημένες σε αυτόν τον περιηγητή.", { date: formatHistoryDate(copy.savedAt) });
  if (!savedAgain) return offer;
  return `${offer} ${ui("Ο ιστότοπος αποθηκεύτηκε ξανά μετά από αυτές τις αλλαγές· η επαναφορά αντικαθιστά τις νεότερες.")}`;
}

interface SaveProblemsOptions {
  readOnly: boolean;
  urls: HostUrls;
  initial: DraftResponse;
  content: Content;
  save: PersistenceSnapshot<Content>;
  dirtyNow: boolean;
  controller: PersistenceController<Content>;
  confirm: ReturnType<typeof useDialogs>["confirm"];
  announce: (text: string) => void;
  commit: (doc: Content, text: string, options?: CommitOptions) => void;
}

/** What `useRecoveryCopy` needs from the frame. */
interface RecoveryCopyOptions {
  readOnly: boolean;
  urls: HostUrls;
  initial: DraftResponse;
  content: Content;
  save: PersistenceSnapshot<Content>;
  dirtyNow: boolean;
  controller: PersistenceController<Content>;
  confirm: ReturnType<typeof useDialogs>["confirm"];
  commit: (doc: Content, text: string, options?: CommitOptions) => void;
}

/** The local recovery copy of a failed save: kept while saves fail, offered at the next opening, restored or discarded. */
function useRecoveryCopy({ readOnly, urls, initial, content, save, dirtyNow, controller, confirm, commit }: RecoveryCopyOptions) {
  // ---- the local recovery copy (audit 37, B-3) ----
  // While saves fail, the unsaved document is kept in this browser (one copy per site); a successful save removes it,
  // and the next opening of the site offers a copy that differs from what opened.
  const [recoveryStore] = useState(() => ({ storage: browserRecoveryStorage(), key: recoveryKey(urls.draft) }));
  const [recovery, setRecovery] = useState<RecoveryCopy | null>(() => {
    if (readOnly) return null;
    const copy = readRecoveryCopy(recoveryStore.storage, recoveryStore.key);
    return offersRecovery(copy, initial.base, initial.siteId) ? copy : null;
  });
  const keepCopy = !readOnly && dirtyNow && save.failure !== null;
  useEffect(() => {
    if (!keepCopy) return;
    const id = window.setTimeout(
      () => writeRecoveryCopy(recoveryStore.storage, recoveryStore.key, content, new Date(), controller.savedRevision()),
      RECOVERY_WRITE_DELAY_MS,
    );
    return () => window.clearTimeout(id);
  }, [keepCopy, content, recoveryStore, controller]);
  const savedClean = save.savedAt !== null && !dirtyNow;
  useEffect(() => {
    if (savedClean) clearRecoveryCopy(recoveryStore.storage, recoveryStore.key);
  }, [savedClean, save.savedAt, recoveryStore]);

  /** «Επαναφορά αλλαγών»: the recovery copy becomes the document (one undo step), and the autosave keeps it. */
  function restoreRecovery(copy: RecoveryCopy) {
    setRecovery(null);
    commit(copy.doc as Content, ui("Οι αλλαγές που δεν είχαν αποθηκευτεί επανήλθαν."));
  }

  /** «Απόρριψη αλλαγών»: after a question (it cannot be undone), the copy is removed from this browser; the keyboard goes to the editor's heading. */
  async function discardRecovery() {
    const confirmed = await confirm({
      title: "Απόρριψη αλλαγών",
      message: "Να απορριφθούν οι αλλαγές που βρέθηκαν; Δεν μπορούν να επανέλθουν.",
      confirmLabel: "Απόρριψη αλλαγών",
      destructive: true,
    });
    if (!confirmed) return;
    clearRecoveryCopy(recoveryStore.storage, recoveryStore.key);
    document.getElementById(ADMIN_TITLE_ID)?.focus();
    setRecovery(null);
  }

  /** `FrameErrorBoundary`: the frame broke while drawing, so what is not saved yet is saved now and kept here too. */
  const rescueUnsaved = () => {
    void rescueUnsavedEdit({ readOnly, dirty: dirtyNow, content, controller, storage: recoveryStore.storage, key: recoveryStore.key, now: new Date() }).catch((error) =>
      console.error("[admin] the rescue save failed", error),
    );
  };

  /** «Φόρτωση ξανά»: this tab's edits are put in the recovery copy now, before the page goes (AUD-17-b-004). */
  const keepNow = () => {
    keepUnsavedCopy({ readOnly, dirty: dirtyNow, content, controller, storage: recoveryStore.storage, key: recoveryStore.key, now: new Date() });
  };

  return { recovery, restoreRecovery, discardRecovery, rescueUnsaved, keepNow };
}

/**
 * What the frame does when saving cannot go on (DESIGN §4.6): a read-only site is said once, another tab's save
 * offers the reload, and while saves fail the unsaved document is kept in this browser.
 */
export function useSaveProblems({ readOnly, urls, initial, content, save, dirtyNow, controller, confirm, announce, commit }: SaveProblemsOptions) {
  // A read-only site says so once, when it opens (the banner stays).
  useEffect(() => {
    if (!readOnly) return;
    const id = window.setTimeout(() => announce(ui(READ_ONLY_SENTENCE)), 600);
    return () => window.clearTimeout(id);
  }, [readOnly, announce]);

  const { recovery, restoreRecovery, discardRecovery, rescueUnsaved, keepNow } = useRecoveryCopy({
    readOnly,
    urls,
    initial,
    content,
    save,
    dirtyNow,
    controller,
    confirm,
    commit,
  });

  /** «Φόρτωση ξανά» after another tab saved first: this tab's edits are kept in this browser's recovery copy first, so the next opening offers «Επαναφορά αλλαγών» (AUD-17-b-004). */
  const reloadStale = useCallback(() => {
    keepNow();
    controller.allowLeave();
    window.location.reload();
  }, [controller, keepNow]);

  // Another tab saved this site first: say so in a dialog that offers the reload (the alert line keeps offering
  // it, and «Αποθήκευση ως νέος ιστότοπος…», after the dialog is closed).
  const staleAsked = useRef(false);
  useEffect(() => {
    if (save.failure !== "stale" || staleAsked.current) return;
    staleAsked.current = true;
    void confirm({
      title: "Ο ιστότοπος άλλαξε σε άλλη καρτέλα",
      message: STALE_SENTENCE,
      confirmLabel: "Φόρτωση ξανά",
    }).then((reload) => {
      if (reload) reloadStale();
    });
  }, [save.failure, confirm, reloadStale]);

  const recoverySavedAgain = recovery !== null && savedAgainSince(recovery, initial.revision);

  return { reloadStale, recovery, recoverySavedAgain, restoreRecovery, discardRecovery, rescueUnsaved };
}
