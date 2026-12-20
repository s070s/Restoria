"use client";

import { useId, useSyncExternalStore, type SyntheticEvent } from "react";
import { CopyValueButton } from "@/app/admin/ui-kit/copy-button";
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { ui } from "@/lib/ui-text";
import {
  DELETE_FOREVER_LABEL,
  deleteForeverHint,
  EMPTY_TRASH_LABEL,
  TRASH_LOCAL_NOTE,
  TRASH_RETENTION_NOTE,
  trashedLabel,
  trashHeading,
  trashToggleLabel,
} from "../lib/dashboard-copy";
import type { TrashEntry } from "../lib/sites";

/**
 * The dashboard's «Κάδος» (plan 34; folded and with permanent delete since plan 41): a heading «Κάδος (3)» with the
 * closed line «Εμφάνιση κάδου (3)» under it (open: «Απόκρυψη κάδου»), which opens on click, remembered per computer.
 * Each entry offers «Επαναφορά» and «Οριστική διαγραφή»; the bin offers «Άδειασμα κάδου». The always-visible line under
 * the heading says that sites stay in the trash until deleted for good (UXF-27); the line inside and each delete
 * button's tooltip say that a permanent delete is from this computer only. The dashboard does the requests and asks the questions.
 */

/** Where this computer remembers whether the trash was left open («1») or closed («0»). */
const TRASH_OPEN_STORAGE_KEY = "restoria-dashboard-trash-open";

/** Who redraws when the trash is opened or closed (each open dashboard of this page). */
const openListeners = new Set<() => void>();

function subscribeTrashOpen(listener: () => void): () => void {
  openListeners.add(listener);
  return () => openListeners.delete(listener);
}

function isTrashOpen(): boolean {
  return readStorage("local", TRASH_OPEN_STORAGE_KEY) === "1";
}

/** The server cannot know this computer's choice: it draws the trash closed, and the browser opens it after hydration. */
const closedOnServer = () => false;

function rememberTrashOpen(open: boolean): void {
  writeStorage("local", TRASH_OPEN_STORAGE_KEY, open ? "1" : "0");
  for (const listener of openListeners) listener();
}

/**
 * The id of the closed line «Εμφάνιση κάδου (N)» under the heading «Κάδος (N)», so «Περισσότερα» → «Κάδος» can move
 * the focus onto it.
 */
export const TRASH_SUMMARY_ID = "cp-trash-summary";

/** «Περισσότερα» → «Κάδος»: the trash opens (and stays open on this computer), and its line takes the focus. */
export function openTrashSection(): void {
  rememberTrashOpen(true);
  const summary = document.getElementById(TRASH_SUMMARY_ID);
  // The section, not the summary: scrolling the line to the top would hide the heading above it.
  summary?.closest("section")?.scrollIntoView({ block: "start" });
  // `preventScroll`: the focus must not scroll the line back to the top.
  summary?.focus({ preventScroll: true });
}

export function TrashSection({
  trash,
  now,
  restoring,
  deleting,
  onRestore,
  onDeleteForever,
  onEmpty,
}: {
  trash: readonly TrashEntry[];
  /** The clock for «πριν …». */
  now: number;
  /** Entries whose restore is running: their «Επαναφορά» waits (E-3). */
  restoring: readonly string[];
  /** A permanent delete is running: every delete button waits, so a double click sends one request. */
  deleting: boolean;
  onRestore: (entry: TrashEntry) => void;
  onDeleteForever: (entry: TrashEntry) => void;
  onEmpty: () => void;
}) {
  const headingId = useId();
  const emptyWaits = deleting || restoring.length > 0;
  const open = useSyncExternalStore(subscribeTrashOpen, isTrashOpen, closedOnServer);

  // Nothing is drawn while the trash is empty: a day-one dashboard has no «Κάδος (0)» (UXF-26).
  if (trash.length === 0) return null;

  const toggle = (event: SyntheticEvent<HTMLDetailsElement>) => {
    const next = event.currentTarget.open;
    // React sets `open` itself after a remembered choice; only the owner's own click is remembered.
    if (next !== open) rememberTrashOpen(next);
  };

  return (
    <section className="cp-trash" aria-labelledby={headingId}>
      {/* The heading sits outside the summary: a summary is a button, and its children are not headings for some screen readers. */}
      <h2 id={headingId}>{trashHeading(trash.length)}</h2>
      <p className="cp-muted">{ui(TRASH_RETENTION_NOTE)}</p>
      <details open={open} onToggle={toggle}>
        {/* The toggle names what it shows and the count, so it needs no description of its own. */}
        <summary id={TRASH_SUMMARY_ID}>{trashToggleLabel(open, trash.length)}</summary>
        <div className="cp-trash-bar">
          <p className="cp-muted">{ui(TRASH_LOCAL_NOTE)}</p>
          <button
            type="button"
            className="cp-button cp-button-danger"
            title={ui(TRASH_LOCAL_NOTE)}
            // aria-disabled, not disabled: the focus stays on the button while a delete runs.
            // Waits while an entry is restored too: it would leave the bin under the empty's feet.
            aria-disabled={emptyWaits || undefined}
            onClick={() => {
              if (!emptyWaits) onEmpty();
            }}
          >
            {ui(EMPTY_TRASH_LABEL)}
          </button>
        </div>
        <ul className="cp-trash-list">
          {trash.map((entry) => (
            <TrashRow
              key={entry.entry}
              entry={entry}
              now={now}
              restoring={restoring.includes(entry.entry)}
              deleting={deleting}
              onRestore={onRestore}
              onDeleteForever={onDeleteForever}
            />
          ))}
        </ul>
      </details>
    </section>
  );
}

function TrashRow({
  entry,
  now,
  restoring,
  deleting,
  onRestore,
  onDeleteForever,
}: {
  entry: TrashEntry;
  now: number;
  restoring: boolean;
  deleting: boolean;
  onRestore: (entry: TrashEntry) => void;
  onDeleteForever: (entry: TrashEntry) => void;
}) {
  const waiting = restoring || deleting;
  return (
    <li aria-busy={restoring || undefined}>
      <span className="cp-trash-text">
        <span className="cp-trash-name">{entry.displayName}</span>
        <span className="cp-muted">
          <span suppressHydrationWarning>{ui(trashedLabel(entry.trashedAt, now))}</span> {ui("· Όνομα φακέλου:")}{" "}
          <span className="cp-folder-line">
            <code>{entry.slug}</code>
            <CopyValueButton value={entry.slug} name={ui("Όνομα φακέλου")} />
          </span>
        </span>
      </span>
      <span className="cp-trash-actions">
        <button
          type="button"
          className="cp-button"
          aria-label={ui("Επαναφορά του «{name}»", { name: entry.displayName })}
          // aria-disabled, not disabled: the focus stays on the button while its restore runs.
          aria-disabled={waiting || undefined}
          onClick={() => {
            if (!waiting) onRestore(entry);
          }}
        >
          {ui("Επαναφορά")}
        </button>
        <button
          type="button"
          className="cp-button cp-button-danger"
          aria-label={ui("Οριστική διαγραφή του «{name}»", { name: entry.displayName })}
          title={deleteForeverHint(entry)}
          aria-disabled={waiting || undefined}
          onClick={() => {
            if (!waiting) onDeleteForever(entry);
          }}
        >
          {ui(DELETE_FOREVER_LABEL)}
        </button>
      </span>
    </li>
  );
}
