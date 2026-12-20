/**
 * When the `/admin` live preview is sent what (p32-04; audit 37, A-2/A-4/A-9).
 *
 * `src/app/admin/live-preview.tsx` posts the whole ~220 KB document to the
 * preview iframe, and the iframe — same origin, so on the editor's own main
 * thread — draws the site again for every message. Doing that per keystroke
 * is wasted work — the undo stack already coalesces a burst of keystrokes into
 * one step after 500 ms (`COMMIT_DEBOUNCE_MS`, `undo-stack.ts`) — so a content
 * edit is posted once, after a pause: `PREVIEW_POST_DEBOUNCE_MS`, or the longer
 * `PREVIEW_TYPING_DEBOUNCE_MS` while a text field of the editor has the
 * keyboard (a typist's gaps between keys are longer than 120 ms; the preview
 * still follows within about a third of a second). A discrete action (page,
 * locale or staged-media switch) posts at once.
 *
 * `PreviewChannel` holds the rules around it: nothing goes out before the
 * frame said it is ready (and every «ready» — a reloaded frame, a repeated
 * one — gets the current content and selection again, so the frame can never
 * be left on an old version); a selection sends the content it refers to
 * first; and while the preview pane is hidden (the phone's «Ρυθμίσεις» view)
 * nothing is sent, and the latest content and selection go out once when it
 * is shown again.
 *
 * Framework-free, with the timer pair injectable, so it is unit-tested here
 * with fake timers and no clock (`preview-post.test.ts`).
 */

/** Pause after the last content edit before the preview is sent it — short
 *  enough to read as "immediately", long enough to fold a burst of clicks
 *  into one message. */
export const PREVIEW_POST_DEBOUNCE_MS = 120;
/** The same while a text field of the editor has the keyboard: typing stays
 *  smooth on a slow laptop, and the preview still feels live. */
export const PREVIEW_TYPING_DEBOUNCE_MS = 300;
/** How often the frame repeats «ready» until the editor's first content arrives. */
export const PREVIEW_READY_REPEAT_MS = 500;

/** The pause before a content edit is posted: longer while the operator is typing in a field. */
export function previewPostDelay(typing: boolean): number {
  return typing ? PREVIEW_TYPING_DEBOUNCE_MS : PREVIEW_POST_DEBOUNCE_MS;
}

export interface PostTimers {
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
}

const BROWSER_TIMERS: PostTimers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

interface PostScheduler {
  /** (Re)start the countdown: `post` runs once, `delayMs` (or this call's
   *  own `ms`) after the *last* call — a call while one is pending replaces it. */
  schedule(ms?: number): void;
  /** Cancel any pending countdown and run `post` now — it always runs, even
   *  with nothing pending (a page/locale/media change has no countdown). */
  flush(): void;
  /** Cancel any pending countdown without running `post` (unmount). */
  cancel(): void;
}

export function createPostScheduler(
  post: () => void,
  delayMs: number = PREVIEW_POST_DEBOUNCE_MS,
  timers: PostTimers = BROWSER_TIMERS,
): PostScheduler {
  // Boxed so that a timer id which happens to be falsy (0, from a fake
  // clock) still counts as "pending".
  let pending: { id: unknown } | null = null;

  function clearPending(): void {
    if (pending) {
      timers.clear(pending.id);
      pending = null;
    }
  }

  return {
    schedule(ms = delayMs) {
      clearPending();
      pending = {
        id: timers.set(() => {
          pending = null;
          post();
        }, ms),
      };
    },
    flush() {
      clearPending();
      post();
    },
    cancel() {
      clearPending();
    },
  };
}

/** What a `PreviewChannel` sends: the latest content message, the latest selection (the caller keeps both). */
interface PreviewSend {
  content(): void;
  selection(): void;
}

/**
 * The editor's side of the preview handshake and its posting rules (see the file comment). The caller keeps the
 * latest content and selection itself and tells the channel when either changed; the channel decides when
 * `send.content()` / `send.selection()` run.
 */
export class PreviewChannel {
  private readonly send: PreviewSend;
  private readonly scheduler: PostScheduler;
  private frameReady = false;
  private paused = false;
  /** A content change not sent yet (waiting out its pause, for the frame, or while paused). */
  private contentWaiting = false;
  private selectionWaiting = false;

  constructor(send: PreviewSend, timers: PostTimers = BROWSER_TIMERS) {
    this.send = send;
    this.scheduler = createPostScheduler(() => this.sendContent(), PREVIEW_POST_DEBOUNCE_MS, timers);
  }

  /**
   * The frame announced it is ready: it gets the current content and selection now. Every announcement does —
   * a frame that reloaded, or one that repeated itself — and nothing (no `load` event) ever takes it back, so
   * the frame cannot be left showing an old version (A-4).
   */
  ready(): void {
    this.frameReady = true;
    this.contentWaiting = true;
    this.selectionWaiting = true;
    this.resume();
  }

  /** The content changed: posted after `delayMs` without a further change (0 = now). */
  contentChanged(delayMs: number): void {
    this.contentWaiting = true;
    if (!this.canSend()) {
      this.scheduler.cancel();
      return;
    }
    if (delayMs <= 0) this.sendContent();
    else this.scheduler.schedule(delayMs);
  }

  /** A page, locale or staged-media switch: posted at once, with any content edit still waiting. */
  discreteChanged(): void {
    this.contentWaiting = true;
    this.sendContent();
  }

  /** The selection changed: the content it refers to goes first, then the selection. */
  selectionChanged(): void {
    this.selectionWaiting = true;
    if (!this.canSend()) return;
    if (this.contentWaiting) this.sendContent();
    this.sendSelection();
  }

  /** The preview pane was hidden (nothing is sent) or shown again (what changed meanwhile goes out once). */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.scheduler.cancel();
    else this.resume();
  }

  /** Unmount: a post still pending would land on a dead panel. */
  dispose(): void {
    this.scheduler.cancel();
  }

  private canSend(): boolean {
    return this.frameReady && !this.paused;
  }

  private resume(): void {
    if (!this.canSend()) return;
    if (this.contentWaiting) this.sendContent();
    if (this.selectionWaiting) this.sendSelection();
  }

  private sendContent(): void {
    this.scheduler.cancel();
    if (!this.canSend()) return;
    this.contentWaiting = false;
    this.send.content();
  }

  private sendSelection(): void {
    this.selectionWaiting = false;
    this.send.selection();
  }
}

/**
 * The frame's side of the handshake: «ready» now, then again every `intervalMs` until `stop()` (the first content
 * arrived) — so an announcement the editor missed (its listener not attached yet, a message lost while the frame
 * reloaded) is simply repeated instead of leaving the frame empty.
 */
export function repeatUntilAnswered(announce: () => void, intervalMs: number = PREVIEW_READY_REPEAT_MS, timers: PostTimers = BROWSER_TIMERS) {
  let pending: { id: unknown } | null = null;
  const tick = () => {
    announce();
    pending = { id: timers.set(tick, intervalMs) };
  };
  tick();
  return {
    stop() {
      if (pending) timers.clear(pending.id);
      pending = null;
    },
  };
}

/**
 * Which section of the document as it is NOW a frame message means. The frame names a section by the raw index of
 * the rendering it shows, which can be older than the editor's document (a reorder or an insert still waiting out its
 * post pause): the section's stable key is read from the keys last posted to the frame and looked up in the current
 * ones. `null`: the frame's section is gone (or its index was never in the rendering), so the message is dropped.
 * `postedKeys` null: nothing was posted yet, the index stands.
 */
export function resolveFrameIndex(postedKeys: readonly string[] | null, currentKeys: readonly string[], index: number): number | null {
  if (postedKeys === null) return index;
  const key = postedKeys[index];
  if (key === undefined) return null;
  const current = currentKeys.indexOf(key);
  return current < 0 ? null : current;
}

/** How long the editor waits for the frame's first «ready» before it says the preview did not load. */
export const PREVIEW_LOAD_TIMEOUT_MS = 15000;

/** Whether the preview pane shows the frame, a «loading» line or the «did not load» card with its retry (UXF-15). */
export type FrameStatus = "loading" | "ready" | "failed";

/**
 * The frame's load status after `event`: it says «ready» (also a reloaded frame, after a server restart), the wait ran out
 * (`timeout`, only ever failing a frame that was still loading), or the operator pressed «Δοκιμή τώρα» (`retry`).
 */
export function nextFrameStatus(status: FrameStatus, event: "ready" | "timeout" | "retry"): FrameStatus {
  if (event === "ready") return "ready";
  if (event === "timeout") return status === "loading" ? "failed" : status;
  return "loading";
}

/** What the frame says a click was: `edit` = it started an in-place edit of the clicked text (UXF-15). */
export type PickMode = "edit";

/**
 * The parts of a `PREVIEW_PICK` message a click decides (the frame adds `source`). A click that starts an in-place edit
 * carries `mode: "edit"`, so the first click on a text of an unselected section both selects and edits it.
 */
export function clickPick(click: { index: number; field?: string; item?: number; startsInlineEdit: boolean }): {
  index: number;
  field?: string;
  item?: number;
  mode?: PickMode;
} {
  return {
    index: click.index,
    ...(click.field !== undefined ? { field: click.field } : {}),
    ...(click.item !== undefined ? { item: click.item } : {}),
    ...(click.startsInlineEdit ? { mode: "edit" as const } : {}),
  };
}

/**
 * How the editor selects for a pick. A pick that edits in place (`mode: "edit"`) never moves the keyboard out of the
 * text, and never opens or closes the settings column (it takes room from the preview, which would resize under the
 * pointer): with the settings closed they stay closed (the section's toolbar has «Ρυθμίσεις» to open them), with
 * them open they now show the clicked section. A carousel's control (`keepPane`) keeps the keyboard where it is; any
 * other pick opens the settings and moves the keyboard into them.
 */
export function pickSelectOptions(
  pick: { mode?: PickMode; keepPane?: true },
  inspectorOpen = false,
): { focus: boolean; inspector?: false } {
  const editsInPlace = pick.mode === "edit";
  return {
    focus: pick.keepPane !== true && !editsInPlace,
    ...(editsInPlace && !inspectorOpen ? { inspector: false as const } : {}),
  };
}

/**
 * A toolbar command (move, copy, hide, delete) on a section that an in-place edit selected with its settings closed
 * must not open them: the column would appear and rescale the preview under the pointer (UXF-15 review). `key` is the
 * section the selection moves to; the same section stays closed, any other selection is unchanged.
 */
export function keepClosedSettings(selection: { key: string; inspector?: false } | null, key: string): { inspector?: false } {
  return selection?.key === key && selection.inspector === false ? { inspector: false as const } : {};
}

/**
 * Whether a settings column is open beside the preview: a selection that did not close its settings, or the settings
 * of the page being shown. A first-click edit must not close it under the pointer (UXF-15).
 */
export function settingsColumnOpen(
  selection: { inspector?: false } | null,
  pageSettingsSlug: string | null,
  activeSlug: string | undefined,
): boolean {
  return (selection !== null && selection.inspector !== false) || (pageSettingsSlug !== null && pageSettingsSlug === activeSlug);
}

/**
 * «The next content change answers a frame edit: post it at once». Armed when a frame message is handled and taken by
 * the next content change; a handler that refused (read-only, the section gone) says `false`, so nothing stays armed
 * for an unrelated edit. A handler with no answer (`undefined`) arms, as before.
 */
export function createFlushLatch() {
  let armed = false;
  return {
    arm(handled: boolean | void): void {
      // A refusal never clears what an earlier handled edit armed: only the next content change takes it.
      if (handled !== false) armed = true;
    },
    take(): boolean {
      const was = armed;
      armed = false;
      return was;
    },
  };
}
