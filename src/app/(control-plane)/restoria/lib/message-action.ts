import { ui } from "@/lib/ui-text";
import { BACKUP_BUSY_LABEL, BACKUP_NOW_LABEL, BACKUP_SENT_SENTENCE } from "./publish-copy";

/**
 * The extra button of a message dialog (the backup status's «Αντίγραφο ασφαλείας τώρα», UXF-41): it takes seconds, so while it
 * runs the button says so and a second press does nothing; the result is said in a live line, and after a refusal the
 * focus goes to «Κλείσιμο» (the pressed button may be gone or stale by then).
 */
interface MessageActionOutcome {
  ok: boolean;
  /** One sentence for the live line: what was done, or why it was refused. */
  message: string;
}

export interface MessageAction {
  label: string;
  /** Shown on the button while `onSelect` runs. */
  busyLabel: string;
  onSelect: () => Promise<MessageActionOutcome>;
}

interface MessageActionHooks {
  setBusy: (busy: boolean) => void;
  announce: (message: string) => void;
  focusClose: () => void;
}

/** Remembers a run in progress across renders (a ref's value, not state: a double press lands before a re-render). */
export interface MessageActionRun {
  running: boolean;
}

export async function runMessageAction(action: MessageAction, run: MessageActionRun, hooks: MessageActionHooks): Promise<void> {
  if (run.running) return;
  run.running = true;
  hooks.setBusy(true);
  hooks.announce("");
  try {
    const outcome = await action.onSelect();
    hooks.announce(outcome.message);
    if (!outcome.ok) hooks.focusClose();
  } finally {
    run.running = false;
    hooks.setBusy(false);
  }
}

/** A request's answer as the site API gives it: done, or refused with a sentence. */
type BackupAnswer = { ok: true } | { ok: false; message: string };

/**
 * «Αντίγραφο ασφαλείας τώρα» of one site's backup status, in the editor and on the dashboard (UXF2-B12-F, B1-08):
 * `request` sends the backup; after it is accepted `afterSent` reads the facts again, so the dialog's sentence follows.
 */
export function backupNowAction(request: () => Promise<BackupAnswer>, afterSent: () => Promise<void> | void): MessageAction {
  return {
    label: BACKUP_NOW_LABEL,
    busyLabel: BACKUP_BUSY_LABEL,
    async onSelect() {
      const result = await request();
      if (!result.ok) return { ok: false, message: result.message };
      await afterSent();
      return { ok: true, message: ui(BACKUP_SENT_SENTENCE) };
    },
  };
}
