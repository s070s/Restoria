"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { describeDraftSaveFailure, describeNetworkFailure, firstIssuePath, type DraftSaveFailureBody } from "@/lib/publish-status";
import {
  autosaveDelay,
  canAutosave,
  classifySaveFailure,
  failureAfterEdit,
  isStickyFailure,
  LOCAL_REQUEST_TIMEOUT_MS,
  type PartialSave,
  resolveSaveState,
  retryDelay,
  shouldFlushOnHide,
  shouldGuardUnload,
  type SaveFailure,
  type SaveState,
} from "@/lib/save-policy";
import { refusedPartLabel } from "@/lib/parts/part-at-path";
import { SAVE_ID_HEADER, UNANSWERED_SAVE_HEADER, readJsonBody } from "./host";
import { isRecord } from "@/lib/is-record";

/**
 * The editor's saving state machine (plan 34, DESIGN §4.6), every number and rule taken from
 * `src/lib/save-policy.ts`: autosave 2 s after the last edit (`?reason=auto`), Ctrl+S / «Αποθήκευση» at once
 * (`?reason=manual`), a restore from history `?reason=restore`; every PUT carries `If-Match: <siteId>:<revision>`,
 * so a second tab that saved first turns this one `stale` (a dialog, no retry) instead of being overwritten.
 *
 * A version the history's «Προεπισκόπηση» loaded (`loadVersion`) is only looked at: never autosaved while
 * unchanged, and the save that keeps it goes out as `restore`.
 *
 * Requests run one at a time (a queue), so a save never overlaps another; an edit made while one runs keeps the
 * document dirty (dirtiness is a reference comparison with the last acknowledged document), and the follow-up save
 * runs by the same rules. A network or server failure is retried automatically, with growing waits
 * (`SAVE_RETRY_BACKOFF_MS`), while the document is unsaved and the tab is shown; a request that gets no answer
 * within `LOCAL_REQUEST_TIMEOUT_MS` counts as no answer at all, so one hung request never holds the queue.
 *
 * A value the schema refuses never stops the rest from saving (UXF-16): `leaveOutRefused` gives the document without
 * it, that goes out, and the working document stays unsaved (the refused value is still there, still guarded when the
 * tab closes) with the failure `invalid` and the sentence that names the field.
 *
 * The class knows nothing of React: `usePersistence` is a thin hook over it, and a node test drives it with a
 * fake clock and a fake `fetch` (`src/lib/editor-persistence.test.ts`).
 */

/** What a local save tells the control plane (`?reason=`): DESIGN §3.2's client-sent reasons. */
export type SaveReason = "auto" | "manual" | "restore";

interface PersistenceClock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

const BROWSER_CLOCK: PersistenceClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

export type { PartialSave };

export interface PersistenceDeps<T> {
  readOnly: boolean;
  /** `hostUrls(host).draft` — GET and PUT. */
  draftUrl: string;
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  clock: PersistenceClock;
  isVisible: () => boolean;
  /** What a PUT sends for `doc` (the editor drops the practice form's blank rows). Default: `doc` itself. */
  serialize?: (doc: T) => unknown;
  /**
   * A value in `doc` the server would refuse (UXF-16): the document to send instead — that value left out, put back to
   * the one in `saved` — with the path of the field and the sentence to say, or `null` when there is none. The other
   * changes then save; the document stays unsaved, and the sentence is shown, until the value is corrected.
   */
  leaveOutRefused?: (doc: T, saved: T) => PartialSave<T> | null;
  /** The signal that ends a request after `ms` without an answer. Default: `AbortSignal.timeout(ms)`. */
  timeoutSignal?: (ms: number) => AbortSignal;
}

/** What `GET <draft>` answered when the editor opened (a `DraftResponse`, generic for the tests). */
export interface PersistenceStart<T> {
  base: T;
  revision?: number;
  siteId?: string;
}

/**
 * What the editor renders from (`useSyncExternalStore`). Only what it cannot derive itself: the save state and
 * whether the document is dirty follow from its own document and these fields (`resolveSaveState`), so they are
 * not here, and an edit that turns the document dirty tells nobody (`update`).
 */
export interface PersistenceSnapshot<T> {
  /** A PUT is in flight. */
  saving: boolean;
  failure: SaveFailure | null;
  /** The failed request's full Greek sentence (`role="alert"`), `null` without a failure. */
  message: string | null;
  /**
   * The path of the field a refused save names (`400 invalid_content`: `["presence", "facebook"]`), so the editor can
   * say where it is and go there; `null` otherwise.
   */
  invalidPath: (string | number)[] | null;
  /** When the next automatic retry of a failed save runs (clock ms), `null` when none is planned (UXF-18: the notice counts down to it). */
  retryAt: number | null;
  /** When the last save went through (ms), `null` before the first one. */
  savedAt: number | null;
  /** The saved site: the document the server last acknowledged. */
  lastSaved: T;
  /** The working document is a version loaded only to look at (`PersistenceController.isPreviewing`). */
  previewing: boolean;
}

type TimerName = "autosave" | "retry";

/** A response's JSON object body, or `null` (`readJsonBody`: not JSON, unreadable, or not an object). */
async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  const body = await readJsonBody(res);
  return isRecord(body) ? body : null;
}

/** Whether `doc` differs from the saved site: by reference, so an undo back to it reads as saved again. */
export function isUnsaved<T>(doc: T, lastSaved: T): boolean {
  return doc !== lastSaved;
}

export class PersistenceController<T extends object> {
  private readonly deps: PersistenceDeps<T>;
  private doc: T;
  private lastSaved: T;
  private failure: SaveFailure | null = null;
  private message: string | null = null;
  private invalidPath: (string | number)[] | null = null;
  private saving = false;
  private savedAt: number | null = null;
  private revision: number | undefined;
  private siteId: string | undefined;
  private lastEditAt: number;
  /** Automatic retries run since the last edit or successful save (`retryDelay`). */
  private retries = 0;
  /** When the planned automatic retry runs (clock ms), else `null`. */
  private retryAt: number | null = null;
  /** The id of this tab's last save whose answer never came (it may have reached the disk), else `null`. */
  private unansweredSaveId: string | null = null;
  /**
   * Versions from the history loaded to look at (`loadVersion`): never autosaved while one is the working document.
   * Weak: a version the undo history no longer holds is not kept alive (a whole document each) for the tab's life.
   */
  private readonly loadedVersions = new WeakSet<T>();
  /** The working document the first of those loads replaced (an undo back to it ends the restore). */
  private loadedOver: T | undefined;
  /** The next save moves away from `loadedOver`, so it goes out as `restore` (the server keeps what it replaces). */
  private restorePending = false;
  private active = false;
  private leaving = false;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly timers = new Map<TimerName, unknown>();
  private readonly listeners = new Set<() => void>();
  private snapshot: PersistenceSnapshot<T>;

  constructor(deps: PersistenceDeps<T>, start: PersistenceStart<T>) {
    this.deps = deps;
    // A local site has no separate draft: what GET answered is the saved site.
    this.doc = start.base;
    this.lastSaved = start.base;
    this.revision = start.revision;
    this.siteId = start.siteId;
    this.lastEditAt = deps.clock.now();
    this.snapshot = this.build();
  }

  /* ---------- store protocol (useSyncExternalStore) ---------- */

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): PersistenceSnapshot<T> => this.snapshot;

  /** Timers run only between `start()` and `stop()` (an effect's lifetime; safe under a double mount). */
  start(): void {
    this.active = true;
    this.schedule();
  }

  stop(): void {
    this.active = false;
    for (const name of [...this.timers.keys()]) this.clear(name);
  }

  /* ---------- what the editor tells it ---------- */

  /** The working document changed (an edit, an undo, a loaded version). */
  setDoc(doc: T): void {
    if (doc === this.doc) return;
    this.doc = doc;
    if (this.loadedVersions.has(doc)) this.restorePending = true;
    else if (doc === this.loadedOver) this.restorePending = false;
    this.lastEditAt = this.deps.clock.now();
    this.failure = failureAfterEdit(this.failure);
    if (this.failure === null) this.setMessage(null);
    this.retries = 0;
    this.clear("retry");
    this.update();
  }

  /**
   * «Προεπισκόπηση» loaded a version from the history (call it before the editor's own `setDoc`): it becomes
   * the working document, one undo step, but while it stays unchanged it is never autosaved, flushed on hide or
   * by `flush()` — leaving the tab asks first, as for any unsaved change. An edit on top of it, or an explicit
   * save, keeps it; that save goes out as `restore`, so the server first keeps the version it replaces («Πριν από
   * την επαναφορά») and nothing autosaved since the last snapshot is lost.
   */
  loadVersion(version: T): void {
    if (!this.restorePending) this.loadedOver = this.doc;
    this.loadedVersions.add(version);
    this.setDoc(version);
  }

  /**
   * «Επαναφορά»: `version` becomes the working document (call it before the editor's own `setDoc`) and is saved at
   * once as a restore. Unlike a looked-at version it is the operator's work — autosaved, flushed — but it stays a
   * restore until one save of it goes through: a retry after a failure, the flush on hide, the next autosave and
   * Ctrl+S all go out as `?reason=restore`, so the server always keeps the version it replaces first («Πριν από
   * την επαναφορά»). An undo back to that version ends it, as for `loadVersion`.
   */
  restore(version: T): Promise<boolean> {
    if (!this.restorePending) this.loadedOver = this.doc;
    this.restorePending = true;
    this.setDoc(version);
    return this.save("restore");
  }

  /**
   * A control-plane route saved the site itself (the component library: «Στη βιβλιοθήκη», an insert, an
   * «Ενημέρωση»). `doc`, the document it wrote as read back, becomes the working and the saved document at
   * `revision` (call it before the editor's own `setDoc`), so nothing is saved again and the next save names it.
   */
  adoptSaved(doc: T, revision: number, siteId: string | undefined): void {
    this.doc = doc;
    this.lastSaved = doc;
    this.revision = revision;
    if (siteId !== undefined) this.siteId = siteId;
    this.savedAt = this.deps.clock.now();
    this.failure = null;
    this.setMessage(null);
    this.update();
  }

  /** The saved site this tab's document is based on, or null before a revision is known. */
  savedRevision(): { siteId: string; revision: number } | null {
    if (this.siteId === undefined || this.revision === undefined) return null;
    return { siteId: this.siteId, revision: this.revision };
  }

  /**
   * The tab was shown or hidden: hidden flushes unsaved edits; the retries of a failed save follow visibility.
   */
  visibilityChanged(): void {
    if (!this.deps.isVisible() && shouldFlushOnHide(this.saveState())) void this.save("auto");
    this.scheduleRetry();
    // `update` publishes the new `retryAt` (a hidden tab cleared it) and schedules; `schedule` alone left the old one in the snapshot.
    this.update();
  }

  /** Whether closing the tab must ask first (`beforeunload`). */
  guardsUnload(): boolean {
    return !this.leaving && shouldGuardUnload(this.saveState(), this.isDirty());
  }

  /** The operator chose to leave or reload anyway (e.g. «Φόρτωση ξανά» after a stale save): no second question. */
  allowLeave(): void {
    this.leaving = true;
  }

  /* ---------- requests ---------- */

  /**
   * Saves `doc` (default: the working document; without a `doc`, only when there is something unsaved).
   * `true` when it went through or there was nothing to save.
   */
  save(reason: SaveReason, doc?: T): Promise<boolean> {
    return this.enqueue(() => this.put(reason, doc));
  }

  /** The document last saved to disk (what a publish sends): `EditorApi.markPublishStart` records it. */
  savedDocument(): T {
    return this.lastSaved;
  }

  /** Saves what is unsaved and answers whether nothing is left unsaved (the File menu's `EditorApi.flush`). */
  async flush(): Promise<boolean> {
    if (this.deps.readOnly) return true;
    // A version loaded only to look at is not the operator's work: it is left unsaved (leaving then asks).
    if (this.isPreviewing()) return false;
    await this.save("manual");
    return !this.isDirty();
  }

  /**
   * Before a version from the history replaces the working document («Προεπισκόπηση», «Επαναφορά»): saves the
   * operator's unsaved work, so the version the server keeps first really is the current one. `true` when nothing
   * of the operator's own is left unsaved — also when the working document is itself a version only looked at —
   * `false` when the save failed (the editor then asks before going on).
   */
  async flushBeforeReplace(): Promise<boolean> {
    if (this.deps.readOnly || this.isPreviewing()) return true;
    await this.save("manual");
    return !this.isDirty();
  }

  /* ---------- internals ---------- */

  private enqueue<R>(op: () => Promise<R>): Promise<R> {
    const run = this.queue.then(op);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private isDirty(): boolean {
    return isUnsaved(this.doc, this.lastSaved);
  }

  /** The working document is a version loaded to look at, unchanged (`loadVersion`). */
  isPreviewing(): boolean {
    return this.loadedVersions.has(this.doc);
  }

  /**
   * The Owner's own work behind a looked-at version is not saved (`loadedOver` is the document the preview replaced).
   * Normally the history saves it before the preview; it stays unsaved only when that save failed and the Owner went on.
   */
  hasUnsavedOwnWork(): boolean {
    return this.loadedOver !== undefined && this.loadedOver !== this.lastSaved;
  }

  /** The save state, from the controller's own working document (the editor derives the same from its snapshot). */
  saveState(): SaveState {
    return resolveSaveState({ dirty: this.isDirty(), saving: this.saving, failure: this.failure, readOnly: this.deps.readOnly });
  }

  private build(): PersistenceSnapshot<T> {
    return {
      saving: this.saving,
      failure: this.failure,
      message: this.message,
      invalidPath: this.invalidPath,
      retryAt: this.retryAt,
      savedAt: this.savedAt,
      lastSaved: this.lastSaved,
      previewing: this.isPreviewing(),
    };
  }

  /**
   * New snapshot and listeners told — only when something in it changed: `useSyncExternalStore` re-renders on a
   * new object, and an edit changes nothing here (not even the first, which turns the document dirty: the editor
   * derives that itself), so an equal snapshot keeps its identity and the editor renders once per edit, not
   * twice. Timers are re-planned either way.
   */
  private update(): void {
    const next = this.build();
    const current = this.snapshot as unknown as Record<string, unknown>;
    const changed = Object.entries(next).some(([key, value]) => !Object.is(current[key], value));
    if (changed) {
      this.snapshot = next;
      for (const listener of [...this.listeners]) listener();
    }
    this.schedule();
  }

  private clear(name: TimerName): void {
    if (!this.timers.has(name)) return;
    this.deps.clock.clearTimeout(this.timers.get(name));
    this.timers.delete(name);
    if (name === "retry") this.retryAt = null;
  }

  private later(name: TimerName, ms: number, run: () => void): void {
    this.clear(name);
    if (!this.active) return;
    this.timers.set(
      name,
      this.deps.clock.setTimeout(() => {
        this.timers.delete(name);
        run();
      }, ms),
    );
  }

  private schedule(): void {
    if (this.deps.readOnly || !canAutosave(this.saveState()) || this.isPreviewing()) {
      this.clear("autosave");
      return;
    }
    const delay = autosaveDelay({ now: this.deps.clock.now(), lastEditAt: this.lastEditAt });
    this.later("autosave", delay, () => void this.save("auto"));
  }

  private fail(failure: SaveFailure, message: string, invalidPath: (string | number)[] | null = null): void {
    this.failure = failure;
    this.setMessage(message, invalidPath);
    this.scheduleRetry();
  }

  /** The failure's sentence, and the field a refusal names (`null` for every other failure, and without one). */
  private setMessage(message: string | null, invalidPath: (string | number)[] | null = null): void {
    this.message = message;
    this.invalidPath = message === null ? null : invalidPath;
  }

  /**
   * The next automatic retry of a network or server failure, with growing waits (`retryDelay`) — only while there
   * is something unsaved and the tab is shown (a hidden tab asks again when it is shown, `visibilityChanged`).
   */
  private scheduleRetry(): void {
    const delay = retryDelay(this.failure, this.retries);
    if (delay === null || !this.deps.isVisible() || !this.isDirty()) {
      this.clear("retry");
      return;
    }
    if (this.timers.has("retry")) return; // keep the running count
    this.later("retry", delay, () => {
      this.retryAt = null;
      this.retries += 1;
      void this.save("auto");
    });
    this.retryAt = this.timers.has("retry") ? this.deps.clock.now() + delay : null;
  }

  /** «Δοκιμή τώρα» (UXF-18): the planned retry runs at once instead of waiting; the waits start over if it fails again. */
  async retryNow(): Promise<boolean> {
    this.clear("retry");
    this.retries = 0;
    return this.save("auto");
  }

  /** `fetch` with the request's time limit: no answer by then rejects, as no answer at all does. */
  private request(url: string, init: RequestInit): Promise<Response> {
    const signal = this.deps.timeoutSignal ? this.deps.timeoutSignal(LOCAL_REQUEST_TIMEOUT_MS) : AbortSignal.timeout(LOCAL_REQUEST_TIMEOUT_MS);
    return this.deps.fetch(url, { ...init, signal });
  }

  /** The headers of one PUT: the revision it is based on, its own id, and the save before it whose answer was lost. */
  private saveHeaders(saveId: string): Record<string, string> {
    const headers: Record<string, string> = { "Content-Type": "application/json", [SAVE_ID_HEADER]: saveId };
    if (this.siteId !== undefined && this.revision !== undefined) headers["If-Match"] = `${this.siteId}:${this.revision}`;
    if (this.unansweredSaveId !== null) headers[UNANSWERED_SAVE_HEADER] = this.unansweredSaveId;
    return headers;
  }

  /** What a PUT would carry for `doc`, as text (equal text = equal request). */
  private payloadOf(doc: T): string {
    return JSON.stringify(this.deps.serialize ? this.deps.serialize(doc) : doc);
  }

  private async put(reason: SaveReason, docArg?: T): Promise<boolean> {
    if (this.deps.readOnly) return false;
    if (docArg === undefined && !this.isDirty()) return true;
    if (reason === "auto" && isStickyFailure(this.failure)) return false;
    if (reason === "auto" && docArg === undefined && this.isPreviewing()) return false;
    const doc = docArg ?? this.doc;
    // A refused value is left out of what goes out, so it never stops the rest from saving (UXF-16).
    const partial = this.deps.leaveOutRefused?.(doc, this.lastSaved) ?? null;
    const toSend = partial ? partial.doc : doc;
    if (partial && this.payloadOf(toSend) === this.payloadOf(this.lastSaved)) {
      // Nothing but the refused value changed: no request, only the sentence that says which field waits.
      this.fail("invalid", partial.message, partial.path);
      this.update();
      return false;
    }
    // The first save that moves away from what a loaded version replaced is a restore.
    const sent: SaveReason = this.restorePending && doc !== this.loadedOver ? "restore" : reason;
    this.saving = true;
    this.clear("autosave");
    this.clear("retry");
    this.update();

    // Names itself, and the save before it whose answer was lost: that one is never taken for another tab's.
    const saveId = crypto.randomUUID();
    const payload = this.deps.serialize ? this.deps.serialize(toSend) : toSend;
    let res: Response;
    try {
      res = await this.request(`${this.deps.draftUrl}?reason=${sent}`, { method: "PUT", headers: this.saveHeaders(saveId), body: JSON.stringify(payload) });
    } catch {
      this.saving = false;
      this.unansweredSaveId = saveId;
      this.fail("network", describeNetworkFailure());
      this.update();
      return false;
    }
    const body = await readJson(res);
    this.saving = false;
    if (!res.ok) {
      const failure = classifySaveFailure(res.status, typeof body?.error === "string" ? body.error : null);
      const refusedField = body?.error === "invalid_content" && typeof body.message === "string" ? firstIssuePath(body.message) : null;
      // A refusal inside a «Σύνθεση» names its part, read from the document sent (sale audit D1).
      const partLabel = refusedPartLabel(doc, refusedField);
      this.fail(failure, describeDraftSaveFailure(res.status, body as DraftSaveFailureBody | null, partLabel), refusedField);
      this.update();
      return false;
    }
    this.unansweredSaveId = null;
    // What went out is what the server holds now. With a value left out it is not the working document, so that stays unsaved.
    this.lastSaved = toSend;
    this.savedAt = this.deps.clock.now();
    this.failure = partial ? "invalid" : null;
    this.setMessage(partial ? partial.message : null, partial ? partial.path : null);
    this.retries = 0;
    // A saved version is the operator's work now; the server has kept what the restore replaced.
    this.loadedVersions.delete(doc);
    if (sent === "restore") {
      this.restorePending = false;
      this.loadedOver = undefined;
    }
    if (typeof body?.revision === "number") this.revision = body.revision;
    this.update();
    return true;
  }
}

/**
 * «Αποθήκευση ως νέος ιστότοπος…» (A-6): writes `doc` into the local site at `base` (`/restoria/sites/<slug>`) that was
 * just created as a copy, as its first save (`If-Match` its new id and revision). `null` when it went through, else
 * the Greek sentence of the failure.
 */
export async function saveCopyDocument(
  base: string,
  site: { siteId: string; revision: number },
  doc: unknown,
  fetchImpl: (input: string, init?: RequestInit) => Promise<Response> = (input, init) => fetch(input, init),
): Promise<string | null> {
  let res: Response;
  try {
    res = await fetchImpl(`${base}/api/draft?reason=manual`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "If-Match": `${site.siteId}:${site.revision}` },
      body: JSON.stringify(doc),
      signal: AbortSignal.timeout(LOCAL_REQUEST_TIMEOUT_MS),
    });
  } catch {
    return describeNetworkFailure();
  }
  if (res.ok) return null;
  const body = await readJson(res);
  const refusedField = body?.error === "invalid_content" && typeof body.message === "string" ? firstIssuePath(body.message) : null;
  return describeDraftSaveFailure(res.status, body as DraftSaveFailureBody | null, refusedPartLabel(doc, refusedField));
}

/** The options `usePersistence` builds its controller from (read once, on mount). */
interface UsePersistenceOptions<T> {
  readOnly: boolean;
  draftUrl: string;
  start: PersistenceStart<T>;
  serialize?: (doc: T) => unknown;
  leaveOutRefused?: (doc: T, saved: T) => PartialSave<T> | null;
}

/**
 * The React side: one controller for the editor's lifetime, its snapshot as state, the working document fed
 * in on every change, and the browser's signals — visibility and `beforeunload` — wired to it.
 */
export function usePersistence<T extends object>(doc: T, options: UsePersistenceOptions<T>) {
  const [controller] = useState(
    () =>
      new PersistenceController<T>(
        {
          readOnly: options.readOnly,
          draftUrl: options.draftUrl,
          fetch: (input, init) => fetch(input, init),
          clock: BROWSER_CLOCK,
          isVisible: () => typeof document === "undefined" || document.visibilityState !== "hidden",
          serialize: options.serialize,
          leaveOutRefused: options.leaveOutRefused,
        },
        options.start,
      ),
  );
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);

  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);

  useEffect(() => {
    controller.setDoc(doc);
  }, [controller, doc]);

  useEffect(() => {
    const onVisibility = () => controller.visibilityChanged();
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (controller.guardsUnload()) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [controller]);

  return { snapshot, controller };
}
