"use client";

import { type ComponentProps, type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import {
  aspectCrop,
  CROP_JPEG_QUALITY,
  cropOutputType,
  cropPixels,
  dragCrop,
  FULL_CROP,
  MIN_CROP_SIZE,
  previewScale,
  rotatedSize,
  setCropValue,
  type CropDragMode,
  type CropRect,
  type Rotation,
} from "@/lib/editor-crop";
import { ui } from "@/lib/ui-text";
import { DraftNumberInput } from "./draft-number-input";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

/**
 * The media library's crop/rotate editor (plan 15 task 13), split out of `media-library.tsx` so it loads with
 * `next/dynamic` only when an operator starts cropping (plan 34, DESIGN §4.1) — nobody pays for it otherwise.
 */

/** What the editor works on. */
export interface EditTarget {
  /** Shown in the editor's own heading. */
  label: string;
  /** Source pixels to load into the editor — an http(s) URL for a committed file (same-origin, so canvas reads
   *  back untainted) or a `data:` URL for a staged one. */
  url: string;
  sourcePath: string;
  mimeType: string;
}

/** The cropped/rotated result: a new bitmap, never the original changed in place. */
export interface CropResult {
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("image failed to load"));
    element.src = src;
  });
  // Decoded once here, so a rotate or a save never waits on decoding the full-size photo again.
  await img.decode().catch(() => undefined);
  return img;
}

/** Draws `img` turned by `rotation` onto `context`, upright, with its top-left corner at the context's origin. */
function drawRotated(context: CanvasRenderingContext2D, img: HTMLImageElement, rotation: Rotation) {
  const size = rotatedSize(img.naturalWidth, img.naturalHeight, rotation);
  context.translate(size.w / 2, size.h / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
}

/** The on-screen preview: the rotated image scaled down to at most `PREVIEW_MAX_SIDE`, never the full-size photo. */
function drawPreview(canvas: HTMLCanvasElement, img: HTMLImageElement, rotation: Rotation) {
  const size = rotatedSize(img.naturalWidth, img.naturalHeight, rotation);
  const scale = previewScale(size.w, size.h);
  canvas.width = Math.max(1, Math.round(size.w * scale));
  canvas.height = Math.max(1, Math.round(size.h * scale));
  const context = canvas.getContext("2d");
  if (!context) return;
  context.imageSmoothingQuality = "high";
  context.scale(scale, scale);
  drawRotated(context, img, rotation);
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no image data"))), type, quality);
  });
}

function blobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("could not read the image"));
    reader.readAsDataURL(blob);
  });
}

/**
 * The saved file: rotation and crop drawn from the original pixels in one canvas pass, encoded once
 * (`toBlob`, off the main thread where the browser can) — a JPEG is never encoded twice.
 */
async function renderCrop(img: HTMLImageElement, rotation: Rotation, crop: CropRect, sourceType: string): Promise<CropResult> {
  const size = rotatedSize(img.naturalWidth, img.naturalHeight, rotation);
  const { sx, sy, sw, sh } = cropPixels(crop, size);
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no 2D context");
  context.translate(-sx, -sy);
  drawRotated(context, img, rotation);
  const requestedType = cropOutputType(sourceType);
  const blob = await canvasBlob(canvas, requestedType, CROP_JPEG_QUALITY);
  // A browser that cannot encode the type (WebP in Safari) answers PNG: the file is labelled by what it holds.
  const mimeType = blob.type || requestedType;
  const dataUrl = await blobDataUrl(blob);
  return { dataUrl, mimeType, width: sw, height: sh, sizeBytes: blob.size };
}

/** What is said when a GIF is opened: the saved file is a still picture (audit 38 MEDIA-14). */
const GIF_CROP_NOTE = "Το GIF αποθηκεύεται ως σταθερή εικόνα PNG, χωρίς κίνηση.";

const ASPECTS: { label: string; ratio: number | null }[] = [
  { label: "Ελεύθερο", ratio: null },
  { label: "1:1", ratio: 1 },
  { label: "4:3", ratio: 4 / 3 },
  { label: "3:4", ratio: 3 / 4 },
  { label: "16:9", ratio: 16 / 9 },
];

/** The percentage boxes, in order: a position runs 0–100, a size from the smallest crop side to 100. */
const CROP_FIELDS: { key: keyof CropRect; label: string; bounds: { min: number; max: number } }[] = [
  { key: "x", label: "Από αριστερά %", bounds: { min: 0, max: 100 } },
  { key: "y", label: "Από πάνω %", bounds: { min: 0, max: 100 } },
  { key: "w", label: "Πλάτος %", bounds: { min: MIN_CROP_SIZE * 100, max: 100 } },
  { key: "h", label: "Ύψος %", bounds: { min: MIN_CROP_SIZE * 100, max: 100 } },
];

type HeadingRef = ComponentProps<typeof SubgroupTitle>["ref"];
type PreviewRef = ComponentProps<"canvas">["ref"];
type DragStart = (mode: CropDragMode, e: ReactPointerEvent) => unknown;
type DragStep = (e: ReactPointerEvent) => unknown;

/** The heading (it takes the focus) and the «Άκυρο» button. */
function MediaEditorHeader({ label, headingRef, onCancel }: { label: string; headingRef: HeadingRef; onCancel: () => unknown }) {
  return (
    <div className="media-editor-header">
      <SubgroupTitle ref={headingRef} tabIndex={-1}>
        {ui("Περικοπή / περιστροφή — {name}", { name: label })}
      </SubgroupTitle>
      <button type="button" className="button-ghost" onClick={onCancel}>
        {ui("Άκυρο")}
      </button>
    </div>
  );
}

/** The failed-save alert, the GIF note and the reset notice; called as a plain function, it holds no hook. */
function MediaEditorNotices({ error, mimeType, resetNotice }: { error: string | null; mimeType: string; resetNotice: boolean }) {
  return (
    <>
      {/* Always in the page, like the reset notice below, so a failed save is announced; hidden while empty. */}
      <p role="alert" className={error ? "save-status save-status-error" : "visually-hidden"}>
        {error ?? ""}
      </p>
      {mimeType === "image/gif" ? <p className="field-desc">{ui(GIF_CROP_NOTE)}</p> : null}
      {/* Always in the page, so the sentence is announced when it appears; hidden while empty so it adds no gap. */}
      <p role="status" className={resetNotice ? "field-desc" : "visually-hidden"}>
        {resetNotice ? ui("Η περικοπή ξεκίνησε από την αρχή.") : ""}
      </p>
    </>
  );
}

/** The two rotate buttons and the shape (aspect) buttons. */
function MediaEditorToolbar({ aspect, rotateBy, applyAspect }: { aspect: number | null; rotateBy: (degrees: 90 | 270) => unknown; applyAspect: (ratio: number | null) => unknown }) {
  return (
    <div className="media-editor-toolbar">
      <button type="button" className="button-ghost" onClick={() => rotateBy(270)}>
        {/* Each button says its own direction (EDUX-006): the arrow alone told them apart, and only on screen. */}
        <span aria-hidden="true">⟲</span> {ui("Αριστερά 90°")}
      </button>
      <button type="button" className="button-ghost" onClick={() => rotateBy(90)}>
        <span aria-hidden="true">⟳</span> {ui("Δεξιά 90°")}
      </button>
      {ASPECTS.map((a) => (
        <button key={a.label} type="button" className="button-ghost" aria-pressed={aspect === a.ratio} onClick={() => applyAspect(a.ratio)}>
          {ui(a.label)}
        </button>
      ))}
    </div>
  );
}

/** The preview canvas with the draggable crop box over it (or the loading line while the image is not there yet). */
function MediaEditorCanvas({
  image,
  error,
  crop,
  previewRef,
  beginDrag,
  onDragMove,
  endDrag,
}: {
  image: HTMLImageElement | null;
  error: string | null;
  crop: CropRect;
  previewRef: PreviewRef;
  beginDrag: DragStart;
  onDragMove: DragStep;
  endDrag: () => unknown;
}) {
  return image ? (
    <div className="media-editor-canvas-wrap">
      <canvas ref={previewRef} className="media-editor-image" aria-hidden="true" />
      <div
        className="crop-box"
        style={{
          left: `${crop.x * 100}%`,
          top: `${crop.y * 100}%`,
          width: `${crop.w * 100}%`,
          height: `${crop.h * 100}%`,
        }}
        onPointerDown={(e) => beginDrag("move", e)}
        onPointerMove={onDragMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
      >
        <span className="crop-handle crop-handle-nw" onPointerDown={(e) => beginDrag("nw", e)} />
        <span className="crop-handle crop-handle-ne" onPointerDown={(e) => beginDrag("ne", e)} />
        <span className="crop-handle crop-handle-sw" onPointerDown={(e) => beginDrag("sw", e)} />
        <span className="crop-handle crop-handle-se" onPointerDown={(e) => beginDrag("se", e)} />
      </div>
    </div>
  ) : error === null ? (
    <p className="field-desc">{ui("Φόρτωση…")}</p>
  ) : null;
}

/** The four percentage boxes. */
function MediaEditorFields({ crop, commitField }: { crop: CropRect; commitField: (key: keyof CropRect, percent: number) => unknown }) {
  return (
    <div className="media-editor-fields">
      {CROP_FIELDS.map(({ key, label, bounds }) => (
        <label className="token-color-field" key={key}>
          <span className="field-desc">{ui(label)}</span>
          {/* Applied when the box is left or Enter is pressed: typing «50» must not jump the box to 5 % first. */}
          <DraftNumberInput
            label={ui(label)}
            bounds={bounds}
            commitOnLeave
            value={Math.round(crop[key] * 100)}
            onCommit={(percent) => commitField(key, percent)}
          />
        </label>
      ))}
    </div>
  );
}

/**
 * Crop/rotate for one image, always producing a *new* bitmap — never mutating `target`. The image is loaded and
 * decoded once; the preview is a scaled-down canvas of it, redrawn on each rotate, and the crop box over it only
 * ever reasons about an axis-aligned rectangle of the upright image. «Αποθήκευση ως νέα εικόνα» draws rotation
 * and crop from the original pixels in one pass (`renderCrop`) and stays disabled until `onSave` has finished,
 * so a second click cannot name a second file after the same, not yet updated, list of taken names.
 *
 * The crop rectangle is draggable (a move handle + four corner-resize handles, native Pointer Events, no
 * library) and also exposed as four percentage number fields — the same state either way, so a precise crop
 * can be dialed in by typing instead of dragging.
 */
export default function MediaEditor({
  target,
  onCancel,
  onSave,
  saveLabel = "Αποθήκευση ως νέα εικόνα",
}: {
  target: EditTarget;
  onCancel: () => void;
  onSave: (result: CropResult) => void | Promise<void>;
  /** The save button's words: the library's saves a new file; a photo field's also puts it in the field. */
  saveLabel?: string;
}) {
  const [rotation, setRotation] = useState<Rotation>(0);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<CropRect>(FULL_CROP);
  // The chosen shape (1:1, 4:3…) a corner drag keeps; `null` is «Ελεύθερο» (MEDIA-08).
  const [aspect, setAspect] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A rotation starts the crop and the shape over; said once, until the next crop change (UXF3-C, C2-06).
  const [resetNotice, setResetNotice] = useState(false);
  const [saving, setSaving] = useState(false);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ mode: CropDragMode; startX: number; startY: number; start: CropRect } | null>(null);
  // The editor opens above the media lists, not next to the card whose button opened it: its heading takes the
  // focus (the browser scrolls it into view), for this image and for the next one chosen while it is open.
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, [target.url]);

  useEffect(() => {
    let cancelled = false;
    loadImage(target.url)
      .then((img) => {
        if (cancelled) return;
        setImage(img);
        setCrop(FULL_CROP);
      })
      // The editor is a panel, not a window: its way out is the «Άκυρο» button above.
      .catch(() => setError(ui("Η εικόνα δεν φορτώθηκε. Πατήστε «Άκυρο» και δοκιμάστε ξανά.")));
    return () => {
      cancelled = true;
    };
  }, [target.url]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!image || !canvas) return;
    drawPreview(canvas, image, rotation);
  }, [image, rotation]);

  const uprightSize = image ? rotatedSize(image.naturalWidth, image.naturalHeight, rotation) : null;

  function rotateBy(degrees: 90 | 270) {
    setRotation((current) => ((current + degrees) % 360) as Rotation);
    setCrop(FULL_CROP);
    setAspect(null);
    setResetNotice(true);
  }

  function applyAspect(ratio: number | null) {
    if (!uprightSize) return;
    setResetNotice(false);
    setCrop(aspectCrop(ratio, uprightSize.w, uprightSize.h));
    setAspect(ratio);
  }

  function beginDrag(mode: CropDragMode, e: ReactPointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setResetNotice(false);
    dragRef.current = { mode, startX: e.clientX, startY: e.clientY, start: crop };
  }

  function onDragMove(e: ReactPointerEvent) {
    const drag = dragRef.current;
    const preview = previewRef.current;
    if (!drag || !preview) return;
    const rect = preview.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dx = (e.clientX - drag.startX) / rect.width;
    const dy = (e.clientY - drag.startY) / rect.height;
    const lock = aspect !== null && uprightSize ? { ratio: aspect, imageWidth: uprightSize.w, imageHeight: uprightSize.h } : null;
    setCrop(dragCrop(drag.start, drag.mode, dx, dy, lock));
  }

  /** Ends a drag: the pointer let go, the browser took the touch over, or the capture was lost. */
  function endDrag() {
    dragRef.current = null;
  }

  async function handleSave() {
    if (!image) return;
    setSaving(true);
    setError(null);
    try {
      const result = await renderCrop(image, rotation, crop, target.mimeType);
      await onSave(result);
    } catch {
      setError(ui("Η αποθήκευση απέτυχε — δοκιμάστε ξανά."));
    } finally {
      setSaving(false);
    }
  }

  function commitField(key: keyof CropRect, percent: number) {
    setCrop((current) => setCropValue(current, key, percent / 100));
    setAspect(null); // typed sizes are free ones
    setResetNotice(false);
  }

  return (
    <div className="media-editor">
      <MediaEditorHeader label={target.label} headingRef={headingRef} onCancel={onCancel} />
      {MediaEditorNotices({ error, mimeType: target.mimeType, resetNotice })}
      <MediaEditorToolbar aspect={aspect} rotateBy={rotateBy} applyAspect={applyAspect} />
      <MediaEditorCanvas image={image} error={error} crop={crop} previewRef={previewRef} beginDrag={beginDrag} onDragMove={onDragMove} endDrag={endDrag} />
      <MediaEditorFields crop={crop} commitField={commitField} />
      <button type="button" className="button-primary" onClick={handleSave} disabled={!image || saving}>
        {saving ? ui("Αποθήκευση…") : ui(saveLabel)}
      </button>
    </div>
  );
}
