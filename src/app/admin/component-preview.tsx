"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { StyleDevice } from "@/lib/parts/tree-edit";
import { frameHeight } from "@/lib/component-frame-height";
import { readChildMessage } from "@/lib/preview-messages";
import type { Content } from "@/lib/schema";
import type { SectionEntry } from "@/lib/section-ops";
import { useEditor } from "./editor-context";
import { hostUrls, PREVIEW_SRC } from "./host";
import { DEVICE_WIDTH, previewScale } from "./live-preview";
import { useEditorLocale } from "./locale-context";
import { PREVIEW_CONTENT, PREVIEW_HEIGHT, PREVIEW_READY, type PreviewContentMessage, type PreviewEditorState } from "./preview/protocol";

/**
 * One section drawn for real (plan 42 phase 4, «Ενημέρωση»'s side-by-side view; UXF-32 review, the catalogue's
 * thumbnail): its own preview frame (`/admin/preview`, the same route as the editor's preview) is sent a document
 * whose one page holds only that section — a saved component as a «Σύνθεση», or any entry of the catalogue, a shared
 * section by its `$ref` — drawn without the site's header and footer (`editor.bare`), in the device the preview
 * shows, scaled to the space it has, in the site's own theme and fonts. Until the frame says it is ready — and for
 * good when it never does — the caller's `fallback` (the small picture and the words) shows instead. A new
 * `entry` is sent to the frame that is already there, so a thumbnail that follows the arrow keys loads the route once.
 */

/** How long the frame may take to say it is ready (a slow first load of the route); then the fallback stays. */
const READY_TIMEOUT_MS = 15_000;

/** A frame that only shows: no editing, no outlines, no builder, and only the page's sections. */
const VIEW_ONLY: PreviewEditorState = {
  editable: false,
  showOutlines: false,
  scale: 1,
  keys: [],
  inlineFields: {},
  mediaFields: {},
  emptyHints: {},
  bare: true,
};

const STYLES = `
.component-frame { position: relative; overflow: hidden; border-radius: 6px; background: #fff; }
.component-frame[data-state="loading"] { position: absolute; inset-inline: 0; visibility: hidden; }
.component-frame iframe { position: absolute; top: 0; left: 0; display: block; border: 0; transform-origin: 0 0; }
`;

/** The site as it is, with one page that holds only `entry` (a `$ref` stays one, so `content.blocks` resolves it). */
export function sectionDocument(content: Content, entry: SectionEntry): Content {
  const first = content.pages[0];
  return { ...content, pages: [{ ...first, enabled: true, sections: [entry] }] };
}

type FrameState = "loading" | "ready" | "failed";

export function ComponentPreview({
  content,
  entry,
  device,
  title,
  fallback,
}: {
  content: Content;
  /** The section to draw alone; keep it the same object between renders while it does not change. */
  entry: SectionEntry;
  device: StyleDevice;
  /** The frame's name for a screen reader. */
  title: string;
  /** What shows until the frame is ready, and instead of it when it is not available. */
  fallback: ReactNode;
}) {
  const { host } = useEditor();
  const [locale] = useEditorLocale();
  const frameRef = useRef<HTMLIFrameElement>(null);
  // Whether the frame has said it is ready: from then on a new `entry` is posted at once, without a new `PREVIEW_READY`.
  const readyRef = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<FrameState>("loading");
  const [width, setWidth] = useState(0);
  // How tall the component is in the frame's own pixels, once the frame has said (until then the default height).
  const [contentHeight, setContentHeight] = useState<number | null>(null);

  // The frame asks with `PREVIEW_READY` (again after a reload) and is answered with the component's document.
  useEffect(() => {
    const urls = hostUrls(host);
    const message: PreviewContentMessage = {
      source: PREVIEW_CONTENT,
      content: sectionDocument(content, entry),
      activePageSlug: content.pages[0]?.slug,
      locale,
      stagedMedia: {},
      mediaBase: urls.mediaBase,
      publicBase: urls.publicBase,
      liveFonts: true,
      editor: VIEW_ONLY,
    };
    if (readyRef.current) frameRef.current?.contentWindow?.postMessage(message, window.location.origin);
    function onMessage(event: MessageEvent) {
      const frame = frameRef.current?.contentWindow;
      if (event.origin !== window.location.origin || !frame || event.source !== frame) return;
      const data = readChildMessage(event.data);
      if (data?.source === PREVIEW_HEIGHT) {
        setContentHeight(data.height);
        return;
      }
      if (data?.source !== PREVIEW_READY) return;
      readyRef.current = true;
      frame.postMessage(message, window.location.origin);
      setState("ready");
    }
    const timer = setTimeout(() => setState((now) => (now === "ready" ? now : "failed")), READY_TIMEOUT_MS);
    window.addEventListener("message", onMessage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
  }, [content, entry, locale, host]);

  // The frame is drawn at the device's real width and scaled down to the space it has.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box);
    return () => observer.disconnect();
  }, [state]);

  const deviceWidth = DEVICE_WIDTH[device];
  const scale = previewScale(width, deviceWidth);
  const shownHeight = frameHeight(contentHeight, scale);
  return (
    <>
      <style href="admin-component-preview" precedence="default">
        {STYLES}
      </style>
      {state === "failed" ? null : (
        <ComponentPreviewFrame
          boxRef={boxRef}
          frameRef={frameRef}
          state={state}
          title={title}
          deviceWidth={deviceWidth}
          scale={scale}
          shownHeight={shownHeight}
        />
      )}
      {state === "ready" ? null : fallback}
    </>
  );
}

/** The scaled preview frame in its box. */
function ComponentPreviewFrame({
  boxRef,
  frameRef,
  state,
  title,
  deviceWidth,
  scale,
  shownHeight,
}: {
  boxRef: RefObject<HTMLDivElement | null>;
  frameRef: RefObject<HTMLIFrameElement | null>;
  state: FrameState;
  title: string;
  deviceWidth: number;
  scale: number;
  shownHeight: number;
}) {
  return (
    <div ref={boxRef} className="component-frame" data-state={state} style={{ height: shownHeight }}>
      <iframe
        ref={frameRef}
        src={PREVIEW_SRC}
        title={title}
        style={{ width: deviceWidth, height: shownHeight / scale, transform: scale < 1 ? `scale(${scale})` : undefined }}
      />
    </div>
  );
}
