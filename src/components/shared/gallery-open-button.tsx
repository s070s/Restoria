import type { ReactNode } from "react";

interface GalleryOpenButtonProps {
  /** The picture's place in its gallery: `PhotoGalleryLightbox` opens the viewer on it. */
  index: number;
  /** The button's name («Μεγέθυνση: …»). */
  label: string;
  /** The box around the picture (its shape, its corners); a `<span>`, since a button holds only phrasing content. */
  frameClass: string;
  /** The picture. */
  children: ReactNode;
}

/**
 * A picture that opens full screen: the button `PhotoGalleryLightbox`'s one click handler finds by
 * `data-gallery-index` (and gives the focus back to when the viewer closes). The photo gallery section and the
 * «Συλλογή» list of the building parts draw it, so both behave the same.
 */
export function GalleryOpenButton({ index, label, frameClass, children }: GalleryOpenButtonProps) {
  return (
    <button
      type="button"
      data-gallery-index={index}
      aria-label={label}
      className="block w-full cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
    >
      <span className={frameClass ? `block ${frameClass}` : "block"}>{children}</span>
    </button>
  );
}
