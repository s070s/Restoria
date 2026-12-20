"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type SyntheticEvent } from "react";
import type { GalleryViewerLabels } from "@/components/sections/photo-gallery-lightbox";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import { counterText } from "@/lib/carousel";
import { closeViewerThen, galleryTileSubject, swipeStep, viewerKeyAction, type PhotoGalleryItem } from "@/lib/photo-gallery";
import { lockPageScroll } from "@/lib/scroll-lock";

interface PhotoGalleryViewerProps {
  photos: PhotoGalleryItem[];
  startIndex: number;
  labels: GalleryViewerLabels;
  /** Called with the photo last shown, so the lightbox can focus that photo's button. */
  onClose: (lastIndex: number) => void;
}

const CONTROL_CLASS =
  "inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white motion-reduce:transition-none";

/**
 * The full-screen photo viewer (plan 34, D3): a native modal `<dialog>` (the browser traps focus and makes the
 * page behind it inert), one photo at a time at its own shape, its caption, a «3 / 12» counter that is announced
 * with the photo's description (or caption),
 * 44 px previous / next / close buttons. Keys come from `viewerKeyAction`: Esc closes, ←/→ step and wrap, Home /
 * End jump; a sideways swipe on the photo steps too (`swipeStep`). A click on the dark backdrop closes too. Loaded by `PhotoGalleryLightbox` on the first open only.
 */
export function PhotoGalleryViewer({ photos, startIndex, labels, onClose }: PhotoGalleryViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(startIndex);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const total = photos.length;
  const photo = photos[index] ?? photos[0];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    // The viewer is mounted only while open: the page behind it stays still until then (RS-UI-C08).
    const unlock = lockPageScroll();
    return () => {
      dialog?.close();
      unlock();
    };
  }, []);

  // The dialog closes first, so the page is no longer inert when the lightbox focuses the photo's button.
  const close = () => closeViewerThen(dialogRef.current, () => onClose(index));

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    const action = viewerKeyAction(event.key, index, total);
    if (!action) return;
    event.preventDefault();
    if (action.kind === "close") close();
    else setIndex(action.index);
  };
  // The browser's own Esc handling (a "cancel" event) closes through the same path, so the state stays in step.
  const onCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    close();
  };
  // Only a click on the backdrop itself (the dialog box, outside the photo and the buttons) closes.
  const onBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) close();
  };
  const step = (delta: number) => setIndex((current) => (current + delta + total) % total);
  // A swipe on the photo steps like the arrow keys (`swipeStep`); the buttons and the backdrop are outside the figure.
  // One finger only: a second one (a pinch to zoom the photo) cancels the swipe, so lifting it never changes photo.
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    swipeStart.current = event.isPrimary ? { x: event.clientX, y: event.clientY } : null;
  };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start) return;
    const direction = swipeStep(event.clientX - start.x, event.clientY - start.y);
    if (direction) step(direction === "next" ? 1 : -1);
  };

  if (!photo) return null;
  return (
    <dialog
      ref={dialogRef}
      aria-label={labels.label}
      onKeyDown={onKeyDown}
      onCancel={onCancel}
      onClick={onBackdropClick}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none flex-col items-center justify-center gap-4 bg-black/90 p-4 text-white backdrop:bg-black/60 open:flex"
    >
      <PhotoGalleryViewerFigure
        photo={photo}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipeStart.current = null;
        }}
      />
      <PhotoGalleryViewerControls
        photo={photo}
        index={index}
        total={total}
        labels={labels}
        onPrevious={() => step(-1)}
        onNext={() => step(1)}
        onClose={close}
      />
    </dialog>
  );
}

/** The photo at its own shape with its caption; the swipe handlers belong to the viewer, which owns the swipe's start. */
function PhotoGalleryViewerFigure({
  photo,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
}: {
  photo: PhotoGalleryItem;
  onPointerDown: (event: PointerEvent<HTMLElement>) => unknown;
  onPointerUp: (event: PointerEvent<HTMLElement>) => unknown;
  onPointerCancel: () => unknown;
}) {
  return (
    <>
      {/* touch-pan-y: the browser keeps the vertical scroll and leaves the sideways move to the swipe; touch-pinch-zoom
          keeps the visitor's own zoom of the photo (UXF2-B6-D review). */}
      <figure
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        className="flex min-h-0 max-w-full touch-pan-y touch-pinch-zoom flex-col items-center gap-3"
      >
        <ResponsiveImage
          key={photo.path}
          src={photo.path}
          url={photo.url}
          alt={photo.alt}
          width={photo.width}
          height={photo.height}
          sizes="100vw"
          className="h-auto max-h-[75dvh] w-auto max-w-full object-contain"
        />
        {photo.caption ? <figcaption className="max-w-prose text-center text-sm text-white/90">{photo.caption}</figcaption> : null}
      </figure>
    </>
  );
}

/** The previous / next / close buttons with the «3 / 12» counter between them. */
function PhotoGalleryViewerControls({
  photo,
  index,
  total,
  labels,
  onPrevious,
  onNext,
  onClose,
}: {
  photo: PhotoGalleryItem;
  index: number;
  total: number;
  labels: GalleryViewerLabels;
  onPrevious: () => unknown;
  onNext: () => unknown;
  onClose: () => unknown;
}) {
  const subject = galleryTileSubject(photo);
  return (
    <div className="flex items-center gap-4">
      <button type="button" className={CONTROL_CLASS} aria-label={labels.previous} onClick={onPrevious}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <span aria-live="polite" aria-atomic="true" className="min-w-16 text-center text-sm tabular-nums">
        {counterText(index, total)}
        {subject ? <span className="sr-only">{`: ${subject}`}</span> : null}
      </span>
      <button type="button" className={CONTROL_CLASS} aria-label={labels.next} onClick={onNext}>
        <ChevronRight aria-hidden="true" />
      </button>
      <button type="button" className={CONTROL_CLASS} aria-label={labels.close} onClick={onClose}>
        <X aria-hidden="true" />
      </button>
    </div>
  );
}
