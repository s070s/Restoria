"use client";

import { type ComponentProps, useCallback, useEffect, useRef, useState } from "react";
import { NARROW_QUERY } from "@/lib/admin-layout";
import {
  createFlushLatch,
  nextFrameStatus,
  PREVIEW_LOAD_TIMEOUT_MS,
  PreviewChannel,
  previewPostDelay,
  resolveFrameIndex,
  type FrameStatus,
  type PickMode,
} from "@/lib/preview-post";
import type { MediaDimensionsMap } from "@/lib/media-optimize";
import { readChildMessage } from "@/lib/preview-messages";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { ANIMATION_REPLAY_EVENT, type AnimationReplayDetail } from "./animation-replay";
import { PREVIEW_SRC } from "./host";
import type { EditorLocale } from "./locale-context";
import { useMediaQuery } from "./shell/frame-hooks";
import {
  PREVIEW_ACTION,
  PREVIEW_CONTENT,
  PREVIEW_INLINE_COMMIT,
  PREVIEW_KEY,
  PREVIEW_LAYOUT,
  PREVIEW_LOCALE,
  PREVIEW_NAVIGATE,
  PREVIEW_PARTS,
  PREVIEW_PICK,
  PREVIEW_READY,
  PREVIEW_REPLAY,
  PREVIEW_SELECT,
  type EditorShortcut,
  type PreviewContentMessage,
  type PreviewEditorState,
  type PreviewLayoutMessage,
  type PreviewPartsMessage,
  type PreviewReplayMessage,
  type PreviewSelectMessage,
  type SectionAction,
} from "./preview/protocol";

/** How long the replay waits, so the frame has drawn the values the Owner just changed (the preview posts a content edit after a short pause). */
const REPLAY_AFTER_MS = 400;

/** The device the frame is rendered at (DESIGN §4.1). */
export type PreviewDevice = "desktop" | "tablet" | "phone";

/**
 * Real CSS pixel widths (DESIGN §4.1): the frame is rendered this wide and scaled down to fit the pane, so
 * every `@media` rule inside it — Tailwind's breakpoints and `freeformElementCss`'s — responds exactly as it
 * would on that device.
 */
export const DEVICE_WIDTH: Readonly<Record<PreviewDevice, number>> = { desktop: 1280, tablet: 768, phone: 390 };
/** The View menu's and the bar's device choices, in order, with their labels (DESIGN §4.7). */
export const DEVICES: readonly PreviewDevice[] = ["desktop", "tablet", "phone"];
export const DEVICE_LABELS: Readonly<Record<PreviewDevice, string>> = {
  desktop: "Υπολογιστής",
  tablet: "Tablet",
  phone: "Κινητό",
};

/** The scale that fits a device width into a pane width: never enlarged, 1 before the pane is measured. */
export function previewScale(paneWidth: number, deviceWidth: number): number {
  return paneWidth > 0 ? Math.min(1, paneWidth / deviceWidth) : 1;
}

/** The selection the editor shows in the preview (`scroll`: bring it into view). */
interface PreviewSelection {
  index: number | null;
  field?: string;
  item?: number;
  scroll: boolean;
}

interface LivePreviewProps {
  content: Content;
  activePageSlug: string | undefined;
  /** D2: the service whose own page (`/services/<slug>`) the frame shows instead of the active page. */
  servicePage?: string | null;
  locale: EditorLocale;
  /** An internal link was clicked in the frame; `service`: it was a service's own page (D2). */
  onNavigate: (slug: string, hash?: string, service?: string) => void;
  onLocaleChange: (locale: EditorLocale) => void;
  /** Where the site's media and public files are served (`hostUrls`). */
  mediaBase?: string | null;
  publicBase?: string | null;
  /** The site's photo sizes (`mediaSizesOf(committedMedia)`): keep it memoized, a new object is sent to the frame. */
  mediaSizes?: MediaDimensionsMap;
  /** The canvas state (DESIGN §3.5); its `scale` is replaced by the one measured here. Keep it memoized: a new
   *  object is sent to the frame like a content edit. (`editable: false` is the read-only view.) */
  editor: PreviewEditorState;
  /** The device to render at (the frame's View menu and bar choose it). */
  device: PreviewDevice;
  /** The selected section. Sent to the frame whenever this object changes, so keep it in state: a new object
   *  with `scroll: true` scrolls the preview again. */
  selection?: PreviewSelection;
  onPick?: (pick: { index: number; field?: string; item?: number; keepPane?: true; mode?: PickMode }) => void;
  onAction?: (index: number, action: SectionAction) => void;
  /** A handler answers `false` when it refused the edit (read-only, the section gone): the next content change then keeps its pause. */
  onInlineCommit?: (commit: { index: number; field: string; locale: EditorLocale; value: string }) => boolean | void;
  onKey?: (action: EditorShortcut) => void;
  /** An element of the selected «Ελεύθερη σύνθεση» moved, resized or restacked on the canvas (plan 42). */
  onLayout?: (edit: Omit<PreviewLayoutMessage, "source">) => boolean | void;
  /** The «Σύνθεση» builder changed a part tree in the frame: a tile dropped, a part moved, a key (plan 42 phase 4). */
  onParts?: (message: Omit<PreviewPartsMessage, "source">) => boolean | void;
  /**
   * The pane is hidden (the phone's «Ρυθμίσεις» view): nothing is posted to the frame meanwhile, and what changed
   * goes out once when it is shown again (A-9).
   */
  paused?: boolean;
}

/** Input types whose keys type text (a typist's pauses are longer than a click's: `previewPostDelay`). */
const TEXT_INPUT_TYPES: ReadonlySet<string> = new Set(["text", "search", "url", "email", "tel", "number", "password", ""]);

/** Whether `element` is where the operator types text: a text input, a textarea or an editable element. */
export function isTextEntry(element: { tagName?: string; type?: string; isContentEditable?: boolean } | null): boolean {
  if (!element) return false;
  if (element.isContentEditable) return true;
  const tag = element.tagName?.toUpperCase();
  if (tag === "TEXTAREA") return true;
  return tag === "INPUT" && TEXT_INPUT_TYPES.has((element.type ?? "").toLowerCase());
}

type Handlers = Pick<LivePreviewProps, "onNavigate" | "onLocaleChange" | "onPick" | "onAction" | "onInlineCommit" | "onKey" | "onLayout" | "onParts">;

/**
 * plan 15 task 16 / SPEC.md §3.8.2 — the always-visible live-preview panel,
 * since the live-preview fidelity design (2026-09-12) a window onto the
 * *real* site: `/admin/preview` (a same-origin route, not `srcDoc`) mounts
 * `SiteShell` + the section registry against the draft this panel posts
 * it. A same-origin route needs no bundling of this app's JS into a data
 * URI and gets the page's normal script/style loading for free.
 *
 * Handshake: the child announces `PREVIEW_READY` once its own message
 * listener is mounted (and repeats it until content arrives); this panel
 * replies to every announcement with the current content and selection, and
 * posts again on every change after that — nothing (no `load` event) ever
 * takes the frame's readiness back (`PreviewChannel`, `src/lib/preview-post.ts`).
 * Content and canvas-state edits post after a 120 ms pause, 300 ms while a
 * text field has the keyboard (a typing burst is one message, not one per
 * keystroke); page/locale/media changes, a selection and the content that
 * answers an inline edit post immediately (a selection first sends any
 * content still waiting, so the frame never outlines a section of the old
 * order). While `paused` (the pane hidden) nothing is posted.
 *
 * The draft's fonts always load in the frame (`liveFonts`): nothing was built for a site the editor opens.
 *
 * Plan 34 (DESIGN §3.5/§4.1): the frame is rendered at the device's real
 * width and scaled down to the pane (`transform: scale(k)`, measured with a
 * ResizeObserver; `k` goes to the frame for its toolbar sizes). The child
 * talks back: `PREVIEW_NAVIGATE` (an internal link → `onNavigate`),
 * `PREVIEW_LOCALE` (its ΕΛ/EN switch), `PREVIEW_PICK` (a click on a section),
 * `PREVIEW_ACTION` (its toolbar), `PREVIEW_INLINE_COMMIT` (an in-place text
 * edit), `PREVIEW_KEY` (a shortcut pressed in the frame) and `PREVIEW_LAYOUT` (a freeform element dragged on
 * the canvas, plan 42). Every message,
 * both directions, is origin-checked and shape-validated
 * (`src/lib/preview-messages.ts`); inbound ones must also come from this
 * panel's own iframe window.
 */
export function LivePreview({
  content,
  activePageSlug,
  servicePage = null,
  locale,
  onNavigate,
  onLocaleChange,
  mediaBase = null,
  publicBase = null,
  mediaSizes,
  editor,
  device,
  selection,
  onPick,
  onAction,
  onInlineCommit,
  onKey,
  onLayout,
  onParts,
  paused = false,
}: LivePreviewProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const [pane, setPane] = useState({ width: 0, height: 0 });
  // Whether the frame has said «ready» yet (UXF-15): until it does the pane says it is loading, and after a wait, that it failed.
  const [frameStatus, setFrameStatus] = useState<FrameStatus>("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const deviceWidth = DEVICE_WIDTH[device];
  const scale = previewScale(pane.width, deviceWidth);
  // By the window's width, not by the sheet being open: under 900 px the inspector is a bottom sheet over the preview,
  // so the frame always puts its bottom-fixed chrome at the top.
  const narrow = useMediaQuery(NARROW_QUERY);

  // Mirrors the latest props (kept current by the effects below, never
  // written during render — `react-hooks/refs` disallows that) so `post` (a
  // stable callback, registered once as a message-listener closure) never
  // sends a stale snapshot from the render that first created it.
  const latest = useRef<Omit<PreviewContentMessage, "source">>({
    content,
    activePageSlug,
    servicePage: servicePage ?? undefined,
    locale,
    stagedMedia: {},
    mediaSizes,
    mediaBase,
    publicBase,
    liveFonts: true,
    editor: { ...editor, scale, controlsAtTop: narrow },
  });
  const selectionRef = useRef<PreviewSelection | undefined>(selection);
  const handlers = useRef<Handlers>({ onNavigate, onLocaleChange, onPick, onAction, onInlineCommit, onKey, onLayout, onParts });
  // The next content change answers a frame edit that was handled: post it at once.
  const flushNext = useRef(createFlushLatch());
  // The keys of the sections as last posted to the frame: the frame's raw indices refer to this rendering, which can
  // be older than `latest` while a post waits out its pause.
  const postedKeys = useRef<readonly string[] | null>(null);

  const post = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const message: PreviewContentMessage = { source: PREVIEW_CONTENT, ...latest.current };
    // Accepted gap: a frame message sent just before this post lands is resolved against the keys of the post before it.
    postedKeys.current = message.editor.keys;
    win.postMessage(message, window.location.origin);
  }, []);

  const postSelection = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    // No selection prop = nothing selected.
    const current = selectionRef.current ?? { index: null, scroll: false };
    const message: PreviewSelectMessage = {
      source: PREVIEW_SELECT,
      index: current.index,
      scroll: current.scroll,
      ...(current.field !== undefined ? { field: current.field } : {}),
      ...(current.item !== undefined ? { item: current.item } : {}),
    };
    win.postMessage(message, window.location.origin);
  }, []);

  // When what is posted (see `PreviewChannel`). Built in an effect, not
  // during render: `post` reads refs, and `react-hooks/refs` rightly refuses
  // to have a render hand it to anything that could call it. It is the first
  // effect declared, so it exists before the ones below use it (React runs a
  // component's effects in order); its cleanup is also the unmount cancel — a
  // post still pending would land on a dead panel. `post` and
  // `postSelection` are stable callbacks (no deps), so this runs once.
  const channel = useRef<PreviewChannel | null>(null);
  useEffect(() => {
    const instance = new PreviewChannel({ content: post, selection: postSelection });
    channel.current = instance;
    return () => {
      instance.dispose();
      channel.current = null;
    };
  }, [post, postSelection]);

  useEffect(() => {
    handlers.current = { onNavigate, onLocaleChange, onPick, onAction, onInlineCommit, onKey, onLayout, onParts };
  }, [onNavigate, onLocaleChange, onPick, onAction, onInlineCommit, onKey, onLayout, onParts]);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin) return;
      if (e.source !== iframeRef.current?.contentWindow) return;
      const data = readChildMessage(e.data);
      if (!data) return;
      const on = handlers.current;
      // The section the frame means, in the document as it is now (see `postedKeys`); null: gone, the message is dropped.
      const sectionNow = (index: number) => resolveFrameIndex(postedKeys.current, latest.current.editor.keys, index);
      switch (data.source) {
        case PREVIEW_READY:
          channel.current?.ready();
          // The status card (focused by «Δοκιμή τώρα») unmounts now: keep the focus in the preview, not on <body>.
          if (document.activeElement === statusRef.current) iframeRef.current?.focus();
          setFrameStatus((status) => nextFrameStatus(status, "ready"));
          break;
        case PREVIEW_NAVIGATE:
          on.onNavigate(data.slug, data.hash, data.service);
          break;
        case PREVIEW_LOCALE:
          on.onLocaleChange(data.locale);
          break;
        case PREVIEW_PICK: {
          const index = sectionNow(data.index);
          if (index === null) break;
          on.onPick?.({
            index,
            ...(data.field !== undefined ? { field: data.field } : {}),
            ...(data.item !== undefined ? { item: data.item } : {}),
            ...(data.keepPane ? { keepPane: true as const } : {}),
            ...(data.mode ? { mode: data.mode } : {}),
          });
          break;
        }
        case PREVIEW_ACTION: {
          const index = sectionNow(data.index);
          if (index !== null) on.onAction?.(index, data.action);
          break;
        }
        case PREVIEW_INLINE_COMMIT: {
          const index = sectionNow(data.index);
          if (index === null) break;
          flushNext.current.arm(on.onInlineCommit?.({ index, field: data.field, locale: data.locale, value: data.value }));
          break;
        }
        case PREVIEW_KEY:
          on.onKey?.(data.action);
          break;
        case PREVIEW_LAYOUT: {
          // The frame waits for this edit's content to move the element: post it at once.
          const index = sectionNow(data.index);
          if (index === null) break;
          const part = data.part !== undefined ? { part: data.part } : {};
          flushNext.current.arm(on.onLayout?.({ index, element: data.element, ...part, breakpoint: data.breakpoint, gesture: data.gesture, phase: data.phase, patch: data.patch }));
          break;
        }
        case PREVIEW_PARTS: {
          // The frame redraws the tree from this change's content: post it at once.
          const index = sectionNow(data.index);
          if (index === null) break;
          flushNext.current.arm(on.onParts?.({ ...data, index }));
          break;
        }
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // The animation panel's «Αναπαραγωγή ξανά» (RS-ANIM-05): the selected section's entrance, or one of its parts', plays again in the frame. Sent after the
  // pause that a change just made is over, so the frame draws the new values first.
  useEffect(() => {
    function onReplay(event: Event) {
      const index = selectionRef.current?.index;
      if (typeof index !== "number") return;
      const detail = (event as CustomEvent<AnimationReplayDetail>).detail;
      const message: PreviewReplayMessage = { source: PREVIEW_REPLAY, index, ...(detail?.part !== undefined ? { part: detail.part } : {}) };
      window.setTimeout(() => iframeRef.current?.contentWindow?.postMessage(message, window.location.origin), REPLAY_AFTER_MS);
    }
    window.addEventListener(ANIMATION_REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(ANIMATION_REPLAY_EVENT, onReplay);
  }, []);

  // Content and canvas-state edits: `latest` is updated at once (a
  // `PREVIEW_READY` handshake always sends the freshest draft), but the post
  // waits out its pause (longer while a field has the keyboard) — unless it
  // answers an inline edit. Declared BEFORE the effect below on purpose: when
  // a page/locale/media change lands in the same commit as a content change,
  // that effect's post then sends the new content together with it, in one
  // message.
  useEffect(() => {
    latest.current = { ...latest.current, content, editor: { ...editor, scale, controlsAtTop: narrow } };
    if (flushNext.current.take()) {
      channel.current?.contentChanged(0);
    } else {
      channel.current?.contentChanged(previewPostDelay(isTextEntry(document.activeElement as HTMLElement | null)));
    }
  }, [content, editor, scale, narrow]);

  // Discrete actions — a page, locale or host switch — post right away (and, with them, any content edit still
  // waiting out its pause).
  useEffect(() => {
    latest.current = {
      ...latest.current,
      activePageSlug,
      // Undefined, not left out: the active page shows again once no service is chosen.
      servicePage: servicePage ?? undefined,
      locale,
      mediaSizes,
      mediaBase,
      publicBase,
    };
    channel.current?.discreteChanged();
  }, [activePageSlug, servicePage, locale, mediaSizes, mediaBase, publicBase]);

  // A selection: the content it refers to first, then the selection itself.
  useEffect(() => {
    selectionRef.current = selection;
    channel.current?.selectionChanged();
  }, [selection]);

  // The pane hidden or shown again (A-9).
  useEffect(() => {
    channel.current?.setPaused(paused);
  }, [paused]);

  // A frame that never says «ready» (the editor's server is down, the page failed) is reported after a wait.
  useEffect(() => {
    const timer = setTimeout(() => setFrameStatus((status) => nextFrameStatus(status, "timeout")), PREVIEW_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [loadAttempt]);

  /** «Δοκιμή τώρα»: the frame loads its address again, and the wait starts over. */
  function retryLoad() {
    // The pressed button is replaced by the loading text: the keyboard moves to the status card, not to the page's <body>.
    statusRef.current?.focus();
    iframeRef.current?.setAttribute("src", PREVIEW_SRC);
    setFrameStatus((status) => nextFrameStatus(status, "retry"));
    setLoadAttempt((attempt) => attempt + 1);
  }

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setPane((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const frameHeight = pane.height > 0 ? pane.height / scale : FALLBACK_HEIGHT;
  return (
    <div className="live-preview">
      <style href="admin-live-preview" precedence="default">
        {LIVE_PREVIEW_STYLES}
      </style>
      <div ref={viewportRef} className="live-preview-viewport">
        <LivePreviewStage iframeRef={iframeRef} device={device} deviceWidth={deviceWidth} scale={scale} paneHeight={pane.height} frameHeight={frameHeight} />
        {frameStatus === "ready" ? null : <LivePreviewStatus statusRef={statusRef} frameStatus={frameStatus} retryLoad={retryLoad} />}
      </div>
    </div>
  );
}

/** The frame's height before the pane is measured. */
const FALLBACK_HEIGHT = 640;

type FrameRef = ComponentProps<"iframe">["ref"];
type StatusRef = ComponentProps<"div">["ref"];

/** The device-wide stage with the preview iframe on it, scaled down to the pane. */
function LivePreviewStage({
  iframeRef,
  device,
  deviceWidth,
  scale,
  paneHeight,
  frameHeight,
}: {
  iframeRef: FrameRef;
  device: PreviewDevice;
  deviceWidth: number;
  scale: number;
  paneHeight: number;
  frameHeight: number;
}) {
  return (
    <div
      className="live-preview-stage"
      data-device={device}
      style={{ width: deviceWidth * scale, height: paneHeight > 0 ? paneHeight : FALLBACK_HEIGHT }}
    >
      <iframe
        ref={iframeRef}
        src={PREVIEW_SRC}
        title={ui("Ζωντανή προεπισκόπηση περιεχομένου")}
        className="live-preview-iframe"
        style={{ width: deviceWidth, height: frameHeight, transform: scale < 1 ? `scale(${scale})` : undefined }}
      />
    </div>
  );
}

/** The card over the pane while the frame has not said «ready»: the loading line, or the failure with «Δοκιμή τώρα». */
function LivePreviewStatus({ statusRef, frameStatus, retryLoad }: { statusRef: StatusRef; frameStatus: FrameStatus; retryLoad: () => unknown }) {
  return (
    <div ref={statusRef} className="live-preview-status" tabIndex={-1}>
      {frameStatus === "failed" ? (
        <div role="alert">
          <p>{ui("Η προεπισκόπηση δεν φόρτωσε. Ξαναδοκιμάστε.")}</p>
          <button type="button" className="button-primary" onClick={retryLoad}>
            {ui("Δοκιμή τώρα")}
          </button>
        </div>
      ) : (
        <div role="status">
          <p>{ui("Φόρτωση προεπισκόπησης…")}</p>
        </div>
      )}
    </div>
  );
}

const LIVE_PREVIEW_STYLES = `
.live-preview { display: flex; flex-direction: column; gap: 0.5rem; height: 100%; min-height: 20rem; }
.live-preview-viewport { position: relative; flex: 1 1 auto; min-height: 0; overflow: hidden; }
.live-preview-stage { position: absolute; top: 0; left: 50%; overflow: hidden; transform: translateX(-50%); }
.live-preview-stage[data-device="tablet"], .live-preview-stage[data-device="phone"] { box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.15); }
.live-preview-status { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.75rem; padding: 1rem; background: var(--rs-surface-alt, #f4f3f0); color: var(--rs-ink, #1b1b1d); text-align: center; }
.live-preview-status:focus { outline: none; }
.live-preview-status > div { display: flex; flex-direction: column; align-items: center; gap: 0.75rem; }
.live-preview-status p { margin: 0; }
.live-preview-iframe { position: absolute; top: 0; left: 0; display: block; border: 0; background: #fff; transform-origin: 0 0; }
`;
