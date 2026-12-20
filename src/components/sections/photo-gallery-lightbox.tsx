"use client";

import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { PhotoGalleryItem } from "@/lib/photo-gallery";

/** The viewer's names, in the site's locale (the `galleryViewer` messages). */
export interface GalleryViewerLabels {
  /** The dialog's accessible name («Προβολή φωτογραφιών»). */
  label: string;
  close: string;
  previous: string;
  next: string;
}

/** The full-screen viewer component, once its file has been fetched. */
type ViewerComponent = (typeof import("./photo-gallery-viewer"))["PhotoGalleryViewer"];

/**
 * Fetches the full-screen viewer on the FIRST click on a photo (never with the page): a gallery that is never
 * enlarged, and every page without a lightbox gallery, downloads none of it. A plain `import()` rather than
 * `next/dynamic`: this is the only lazy part of a public page, and `next/dynamic` would add its loader to the
 * first load of every page (plan 34 wave D bundle budget).
 */
function loadViewer(): Promise<ViewerComponent> {
  return import("./photo-gallery-viewer").then((module) => module.PhotoGalleryViewer);
}

interface PhotoGalleryLightboxProps {
  photos: PhotoGalleryItem[];
  labels: GalleryViewerLabels;
  /** The server-rendered gallery, whose photo buttons carry `data-gallery-index`. */
  children: ReactNode;
}

/** The photo button of `index` inside this gallery, if it is there. */
function tileButton(root: HTMLElement | null, index: number): HTMLElement | null {
  return root?.querySelector<HTMLElement>(`[data-gallery-index="${index}"]`) ?? null;
}

/**
 * The lightbox of a photo gallery (plan 34, D3). One click handler on the gallery (event delegation) finds the
 * photo button that was pressed, opens the viewer on that photo and, when the viewer closes, puts the keyboard
 * focus back on the button of the photo last shown. Rendered only when the section's `lightbox` is on.
 */
export function PhotoGalleryLightbox({ photos, labels, children }: PhotoGalleryLightboxProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [Viewer, setViewer] = useState<ViewerComponent | null>(null);

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const button = (event.target as Element).closest<HTMLElement>("[data-gallery-index]");
    if (!button || !event.currentTarget.contains(button)) return;
    const index = Number(button.dataset.galleryIndex);
    if (!Number.isInteger(index) || index < 0 || index >= photos.length) return;
    setOpenIndex(index);
    if (Viewer !== null) return;
    // Wrapped in a function: React would call a component passed to setState as an updater.
    loadViewer()
      .then((component) => setViewer(() => component))
      .catch(() => setOpenIndex(null)); // offline or a failed download: nothing opens, the photo stays usable
  };

  const onClose = (lastIndex: number) => {
    setOpenIndex(null);
    tileButton(rootRef.current, lastIndex)?.focus();
  };

  return (
    <div ref={rootRef} onClick={onClick}>
      {children}
      {openIndex === null || Viewer === null ? null : <Viewer photos={photos} startIndex={openIndex} labels={labels} onClose={onClose} />}
    </div>
  );
}
