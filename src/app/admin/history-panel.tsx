"use client";

import { useEffect, useEffectEvent, useState } from "react";
import {
  changeSentence,
  describeHistoryFailure,
  formatHistoryDate,
  relativeHistoryDate,
  type HistoryEntry,
  type HistoryFailure,
  type HistoryListResponse,
  type HistoryVersionResponse,
} from "@/lib/history";
import { describeRequestFailure, type DraftSaveFailureBody } from "@/lib/publish-status";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { readJsonBody } from "./host";
import { fetchWithinLimit } from "./local-request";
import { EmptyState } from "./ui-kit/empty-state";

/**
 * The version list (plan 15 task 18 / SPEC.md §5.4 / §3.9; plan 34, DESIGN §4.6): the site's saved snapshots
 * (`GET <base>/api/history`: the newest 20, one per hour for 2 days, one per day for 30 days, the «Πριν από την
 * επαναφορά» copies for 30 days, and the one made when the site was created — `lib/history-thinning.ts` of the
 * control plane). «Προεπισκόπηση» loads one into the editor as the working content (one undoable step) that is
 * never autosaved while unchanged (`PersistenceController.loadVersion`), and the save that later keeps it goes out
 * as a restore; «Επαναφορά» loads the version and saves it (`?reason=restore`), and the server first keeps the
 * current version as «Πριν από την επαναφορά», so nothing is lost.
 *
 * Opened on demand (the History dialog), so it loads on mount. A loaded list is stamped with the `generation` it
 * was fetched under (the last-save time) and fetched again by itself once that moves on (`historyNeedsRefresh`),
 * so the top row never keeps naming a superseded version as the newest — while the list on screen stays until the
 * new one arrives: an autosave landing while the dialog is open no longer empties it, nor drops the focus of a
 * row's button to the dialog.
 */

/** Whether the list on screen was fetched under an older `generation` and no fetch is running: fetch it again. */
export function historyNeedsRefresh(loadedGeneration: number | null, generation: number, loading: boolean): boolean {
  return loadedGeneration !== null && loadedGeneration !== generation && !loading;
}

/** «Δοκιμή ξανά» shows after any failed load, also while the rows of an earlier load are on screen: a failed refresh after a save is otherwise a dead end. */
export function historyRetryShown({ error, loading }: { error: string | null; loading: boolean }): boolean {
  return error !== null && !loading;
}

/**
 * One row's line: what changed since the version before it, then what kind of save it was. Nothing changed (or no
 * summary, as for the first version): the kind alone. The kinds are the server's Greek texts, said in the interface language.
 */
function rowText(entry: HistoryEntry): string {
  const kind = entry.message ? ui(entry.message) : ui("(χωρίς μήνυμα)"); // ui-text-keep
  return entry.changed ? `${changeSentence(entry.changed)} · ${kind}` : kind;
}

/** The loading line, the always-present alert line and «Δοκιμή ξανά» above the rows. */
function HistoryPanelStatus({ loading, error, retryShown, onRetry }: { loading: boolean; error: string | null; retryShown: boolean; onRetry: () => void }) {
  return (
    <>
      {loading ? <p className="field-desc">{ui("Φόρτωση…")}</p> : null}
      <p className={error ? "save-status save-status-error" : "visually-hidden"} role="alert">
        {error ?? ""}
      </p>
      {retryShown ? (
        <div className="section-add">
          <button type="button" className="button-ghost" onClick={onRetry}>
            {ui("Δοκιμή ξανά")}
          </button>
        </div>
      ) : null}
    </>
  );
}

/** One version of the list: its date, whether it is the newest, what changed, and the «Προεπισκόπηση» / «Επαναφορά» buttons. */
function HistoryPanelRow({
  entry,
  index,
  total,
  loadedAt,
  pending,
  actionsDisabled,
  readOnly,
  onAct,
}: {
  entry: HistoryEntry;
  index: number;
  total: number;
  loadedAt: number;
  pending: boolean;
  actionsDisabled: boolean;
  readOnly: boolean;
  onAct: (entry: HistoryEntry, action: "load" | "restore") => unknown;
}) {
  const date = formatHistoryDate(entry.date);
  const relative = relativeHistoryDate(entry.date, loadedAt);
  // The row's version is in each button's name: twenty rows of the same two words are
  // indistinguishable to a screen reader (and the visible label stays inside the name). A snapshot's date
  // is to the minute, and a restore keeps two in the same one: its place in the list too.
  const version = ui("{date}, {position} από {total}", { date, position: index + 1, total });
  return (
    <li className="history-row">
      <div className="history-meta">
        <span className="history-when">
          <span className="history-date">
            {date}
            {relative ? ` · ${relative}` : ""}
          </span>
          {index === 0 ? <span className="history-badge">{ui("πιο πρόσφατη")}</span> : null}
        </span>
        <span className="history-message">{rowText(entry)}</span>
      </div>
      <div className="section-row-actions">
        <button
          type="button"
          className="button-ghost"
          disabled={actionsDisabled}
          aria-label={ui("Προεπισκόπηση έκδοσης {version}", { version })}
          onClick={() => onAct(entry, "load")}
        >
          {pending ? "…" : ui("Προεπισκόπηση")}
        </button>
        {readOnly ? null : (
          <button
            type="button"
            className="button-ghost"
            disabled={actionsDisabled}
            aria-label={ui("Επαναφορά έκδοσης {version}", { version })}
            onClick={() => onAct(entry, "restore")}
          >
            {ui("Επαναφορά")}
          </button>
        )}
      </div>
    </li>
  );
}

/** The closed «Πώς κρατιούνται οι εκδόσεις» note under the list. */
function HistoryPanelNote() {
  return (
    <details className="admin-details">
      <summary>{ui("Πώς κρατιούνται οι εκδόσεις")}</summary>
      <p className="field-desc">
        {ui(
          "Οι αποθηκευμένες εκδόσεις αυτού του ιστότοπου (κρατιούνται οι 20 πιο πρόσφατες, μία ανά ώρα για 2 ημέρες, μία ανά ημέρα για 30 ημέρες, οι «Πριν από την επαναφορά» για 30 ημέρες και η αρχική). «Προεπισκόπηση» φορτώνει μια έκδοση στον επεξεργαστή χωρίς να την αποθηκεύσει (με «Αναίρεση» επιστρέφετε στην τρέχουσα μορφή)· αν την αλλάξετε ή την αποθηκεύσετε, η τρέχουσα μορφή κρατιέται πρώτα στο ιστορικό. «Επαναφορά» φορτώνει την έκδοση και την αποθηκεύει αμέσως, κρατώντας κι αυτή πρώτα την τρέχουσα μορφή στο ιστορικό, ώστε να μπορείτε να επιστρέψετε σε αυτήν.",
        )}
      </p>
    </details>
  );
}

export function HistoryPanel({
  generation,
  onLoadVersion,
  onRestore,
  historyUrl,
  readOnly = false,
  onBusyChange,
}: {
  /** `hostUrls(host).history` — the one place the URL is derived (`./host.ts`), so no default here. */
  historyUrl: string;
  /** Moves on after every successful save: a list fetched before is stale. */
  generation: number;
  /** Loads the version to look at; it may ask first (unsaved work), so the row stays busy until it settles. */
  onLoadVersion: (content: Content, entry: HistoryEntry) => Promise<void>;
  onRestore: (content: Content, entry: HistoryEntry) => Promise<void>;
  /** A read-only site: versions can be looked at, never restored. */
  readOnly?: boolean;
  /** Told whenever a row's «Προεπισκόπηση» or «Επαναφορά» starts or ends, so the dialog does not close on a stray click meanwhile. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const [loaded, setLoaded] = useState<{ generation: number; entries: HistoryEntry[]; loadedAt: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingSha, setPendingSha] = useState<string | null>(null);
  useEffect(() => {
    onBusyChange?.(pendingSha !== null);
  }, [pendingSha, onBusyChange]);
  const entries = loaded ? loaded.entries : null;
  /** The instant the shown list was fetched — what «πριν N …» counts from. */
  const loadedAt = loaded ? loaded.loadedAt : 0;

  /** Both history requests share one failure shape, worded like every local request (a stray HTML page included). */
  async function readResponse<T extends { ok: true }>(res: Response): Promise<T> {
    const body = (await readJsonBody(res)) as T | HistoryFailure | null;
    if (body && "error" in body) {
      if (body.error === "incompatible_version") throw new Error(describeHistoryFailure(body.error, body.message ?? body.error));
      throw new Error(describeRequestFailure(res.status, body as DraftSaveFailureBody));
    }
    if (!res.ok || !body) throw new Error(describeRequestFailure(res.status, null));
    return body;
  }

  /** Fetches the list; the state changes only once the answer is in (so the mount effect may start it). */
  async function fetchList() {
    try {
      const res = await fetchWithinLimit(historyUrl, { cache: "no-store" });
      const body = await readResponse<Extract<HistoryListResponse, { ok: true }>>(res);
      // Stamped with the generation this fetch *started* under: a save completing mid-fetch means this list is
      // already stale on arrival.
      setLoaded({ generation, entries: body.commits, loadedAt: Date.now() });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  function load() {
    setLoading(true);
    setError(null);
    void fetchList();
  }

  // On mount: the dialog that shows this panel opened on demand. (`loading` starts `true`.)
  const loadOnMount = useEffectEvent(() => void fetchList());
  useEffect(() => {
    const id = window.setTimeout(() => loadOnMount(), 0);
    return () => window.clearTimeout(id);
  }, []);

  // A save since the list was fetched: fetch it again, keeping the old one on screen meanwhile.
  // `fetchList` sets its state once the answer is in; the button stays usable meanwhile.
  const refresh = useEffectEvent(() => void fetchList());
  const stale = historyNeedsRefresh(loaded?.generation ?? null, generation, loading);
  useEffect(() => {
    if (!stale) return;
    const id = window.setTimeout(() => refresh(), 0);
    return () => window.clearTimeout(id);
  }, [stale]);

  async function fetchVersion(sha: string): Promise<Content> {
    const res = await fetchWithinLimit(`${historyUrl}?sha=${encodeURIComponent(sha)}`, { cache: "no-store" });
    const body = await readResponse<Extract<HistoryVersionResponse, { ok: true }>>(res);
    return body.content;
  }

  async function act(entry: HistoryEntry, action: "load" | "restore") {
    setPendingSha(entry.sha);
    setError(null);
    try {
      const content = await fetchVersion(entry.sha);
      if (action === "load") await onLoadVersion(content, entry);
      else await onRestore(content, entry);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPendingSha(null);
    }
  }

  const actionsDisabled = pendingSha !== null;

  return (
    <div className="field-group">
      {/* The rows come first (UXF-17); the list loads by itself and follows every save, so there is no refresh button. */}
      <HistoryPanelStatus loading={loading && !entries} error={error} retryShown={historyRetryShown({ error, loading })} onRetry={load} />
      {entries && entries.length === 0 ? (
        <EmptyState title="Καμία έκδοση ακόμη" text="Δεν υπάρχουν ακόμη αποθηκευμένες εκδόσεις. Η πρώτη εμφανίζεται εδώ μόλις αποθηκεύσετε." />
      ) : null}
      {entries && entries.length > 0 ? (
        <ol className="history-list">
          {entries.map((entry, index) => (
            <HistoryPanelRow
              key={entry.sha}
              entry={entry}
              index={index}
              total={entries.length}
              loadedAt={loadedAt}
              pending={pendingSha === entry.sha}
              actionsDisabled={actionsDisabled}
              readOnly={readOnly}
              onAct={act}
            />
          ))}
        </ol>
      ) : null}
      <HistoryPanelNote />
    </div>
  );
}
