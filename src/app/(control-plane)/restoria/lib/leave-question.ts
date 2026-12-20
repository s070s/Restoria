/**
 * The question «Αποθήκευση αλλαγών του πελάτη;» as plain logic (UXF-03): what the Owner's answer does, and that it does
 * it once. While the save the Owner chose is running, Cancel and Discard do nothing, and a save that ends after the
 * question was answered otherwise never leaves.
 */

export interface PendingLeave {
  /** What the Owner wanted to do when the question came up (open another client, follow a link, go back). */
  go: () => void;
}

interface LeaveQuestion {
  /** The question is open for this wish; it replaces an earlier one. */
  ask(go: () => void): PendingLeave;
  /** The open question, `null` when none. */
  current(): PendingLeave | null;
  /** True while the save of «Αποθήκευση» runs. */
  saving(): boolean;
  /** «Άκυρο»: closes the question; `false` (and nothing changes) while a save runs. */
  cancel(): boolean;
  /** «Χωρίς αποθήκευση»: closes the question and returns the wish to run; `null` while a save runs or when none is open. */
  discard(): (() => void) | null;
  /** «Αποθήκευση»: returns the wish to run once the changes are saved, `null` when they were not or the question is no longer this one. */
  save(saveChanges: () => Promise<boolean>): Promise<(() => void) | null>;
}

export function createLeaveQuestion(): LeaveQuestion {
  let pending: PendingLeave | null = null;
  let saving = false;

  return {
    ask(go) {
      pending = { go };
      return pending;
    },
    current: () => pending,
    saving: () => saving,
    cancel() {
      if (saving) return false;
      pending = null;
      return true;
    },
    discard() {
      if (saving || !pending) return null;
      const { go } = pending;
      pending = null;
      return go;
    },
    async save(saveChanges) {
      const asked = pending;
      if (!asked || saving) return null;
      saving = true;
      let saved = false;
      try {
        saved = await saveChanges();
      } finally {
        saving = false;
      }
      // Another answer closed or replaced the question meanwhile: this one does nothing more.
      if (pending !== asked) return null;
      pending = null;
      return saved ? asked.go : null;
    },
  };
}
