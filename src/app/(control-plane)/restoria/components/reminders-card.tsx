"use client";

import { useEffect, useId, useState } from "react";
import { ui } from "@/lib/ui-text";
import { answerReminderRequest, fetchReminders, type Reminder } from "./reminders-api";

const REMINDERS_TITLE = "Υπενθυμίσεις";
const DISMISS_LABEL = "Απόκρυψη μέχρι την επόμενη φορά";
const DONE_LABEL = "Το έκανα";

/** Reads the due reminders once the page is drawn; the returned function drops a late answer (the effect's cleanup). */
function watchReminders(setReminders: (reminders: readonly Reminder[]) => void): () => void {
  let alive = true;
  void fetchReminders().then((result) => {
    // A failed read draws nothing: a reminder is never worth an error box on the dashboard.
    if (alive && result.ok) setReminders(result.value);
  });
  return () => {
    alive = false;
  };
}

interface RemindersPanelProps {
  readonly headingId: string;
  readonly reminders: readonly Reminder[];
  readonly problem: string | null;
  readonly onAnswer: (action: "dismiss" | "confirm", id: string) => void;
}

/** The drawn «Υπενθυμίσεις»: no state of its own, so a test draws it in any state. */
export function RemindersPanel({ headingId, reminders, problem, onAnswer }: RemindersPanelProps) {
  return (
    <section className="cp-domains" aria-labelledby={headingId}>
      <div className="cp-domains-head">
        <h2 id={headingId}>{ui(REMINDERS_TITLE)}</h2>
      </div>
      {problem ? (
        <p role="alert" className="cp-notice cp-notice-error">
          {problem}
        </p>
      ) : null}
      <ul>
        {reminders.map((reminder) => (
          <li key={reminder.id} className="cp-domain cp-domain-notice">
            <div className="cp-domain-main">
              <strong>{reminder.title}</strong>
            </div>
            <p className="cp-domain-line">{reminder.body}</p>
            <button type="button" className="cp-button cp-button-small" onClick={() => onAnswer("confirm", reminder.id)}>
              {ui(DONE_LABEL)}
            </button>{" "}
            <button type="button" className="cp-button cp-button-small" onClick={() => onAnswer("dismiss", reminder.id)}>
              {ui(DISMISS_LABEL)}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * «Υπενθυμίσεις» (RS-AUTO-01-i): the control-plane key's 180-day roll and each Brevo account's 4-monthly sign-in,
 * when due. Nothing is drawn while none is due. `version` is bumped by the dashboard whenever it reads its lists again.
 */
export function RemindersCard({ version = 0 }: { version?: number }) {
  const headingId = useId();
  const [reminders, setReminders] = useState<readonly Reminder[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => watchReminders(setReminders), [version]);

  async function answer(action: "dismiss" | "confirm", id: string) {
    setProblem(null);
    const result = await answerReminderRequest(action, id);
    if (!result.ok) return setProblem(ui(result.message));
    setReminders(result.value);
  }

  if (reminders.length === 0) return problem ? <p role="alert" className="cp-notice cp-notice-error">{problem}</p> : null;
  return <RemindersPanel headingId={headingId} reminders={reminders} problem={problem} onAnswer={(action, id) => void answer(action, id)} />;
}
