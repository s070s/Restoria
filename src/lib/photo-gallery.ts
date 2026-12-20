import type { CarouselPager, CarouselPerView } from "@/lib/carousel";
import { isFreeFrame, isPlainFrame } from "@/lib/image-frame";
import { resolveKeyword } from "@/lib/keyword";
import type { MediaDimensions } from "@/lib/media-optimize";
import { trimmedText } from "@/lib/trimmed-text";

/**
 * Pure decisions behind the `photo-gallery` section (plan 33, p33-15), kept out of the component for the same
 * reason `doctor-cta.ts` and `doctor-hero.ts` are: a plain unit test needs no renderer, and the registry entry
 * stays a handful of lines.
 */

/** `props.aspect` - the shape of every cell. Square is the default (the reference site's grid is 1:1); landscape
 * (4:3) crops a 4:3 phone photo far less; portrait (3:4) suits upright photos. Anything else is square, so a typo
 * never breaks the grid. */
export const GALLERY_ASPECTS = ["square", "landscape", "portrait"] as const;
export type GalleryAspect = (typeof GALLERY_ASPECTS)[number];

export function resolveGalleryAspect(value: unknown): GalleryAspect {
  return resolveKeyword(value, GALLERY_ASPECTS, "square");
}

/** Literal class names so Tailwind's scanner sees them. */
const GALLERY_CELL_CLASS: Record<GalleryAspect, string> = {
  square: "aspect-square",
  landscape: "aspect-4/3",
  portrait: "aspect-3/4",
};

export function galleryCellClass(aspect: GalleryAspect): string {
  return GALLERY_CELL_CLASS[aspect];
}

/**
 * `props.layout` (plan 34, DESIGN §5.2): `grid` (the default, today's markup), `masonry` (columns of photos at
 * their own shape), `carousel` (one photo at a time, centred, the current one ringed: the shared focus carousel),
 * `stage` (a wide 16:9 photo with a row of thumbnails under it: the same carousel with a thumbnail pager) and
 * `slideshow` («Προβολή διαφανειών»: the same 16:9 carousel with a grid of thumbnails under it, the current one ringed
 * and lifted; added after plan 34). `mosaic` (RS-UI-S19) is a preview of four photos, one large and three small, linking to the
 * gallery page; no viewer.
 */
export const GALLERY_LAYOUTS = ["grid", "masonry", "carousel", "stage", "slideshow", "mosaic"] as const;
export type GalleryLayout = (typeof GALLERY_LAYOUTS)[number];

export function resolveGalleryLayout(value: unknown): GalleryLayout {
  return resolveKeyword(value, GALLERY_LAYOUTS, "grid");
}

/** What sits under a carousel layout's photo: dots (`carousel`), a thumbnail row (`stage`) or a thumbnail grid (`slideshow`). */
export function galleryPager(layout: GalleryLayout): CarouselPager {
  if (layout === "stage") return "thumbs";
  if (layout === "slideshow") return "grid";
  return "dots";
}

/**
 * The `sizes` hint of a slideshow thumbnail (`GRID_PAGER_CLASS` in `carousel.tsx`): 6 columns from 768 px, at most
 * (1224 - 51 - 5 x 8 gap - 12 padding) / 6 ≈ 187 px at the container cap; 4 columns from 640 px; 3 below.
 */
export const GALLERY_GRID_THUMB_SIZES = "(min-width: 768px) 190px, (min-width: 640px) 25vw, 34vw";

/** `props.lightbox`: only a literal `true` turns the enlarge-on-click viewer on (off by default). */
export function resolveGalleryLightbox(value: unknown): boolean {
  return value === true;
}

/**
 * The `sizes` hint of a photo: how wide its grid cell is, so the browser picks the smallest variant that still
 * fills it. It mirrors the grid of `photo-gallery.tsx` (`photo-gallery.test.ts` recomputes it from those classes)
 * at the doctor site's 17 px root font size (`theme.baseFontSize` 106.25):
 *  - from 1224 px the container stops growing (`max-w-6xl` = 72rem = 1224 px) and a cell is
 *    (1224 - 2 x 25.5 padding - 3 x 17 gap) / 4 = 280.5 px;
 *  - 1024-1223 px: 4 columns, (100vw - 2 x 25.5 - 3 x 17) / 4;
 *  -  768-1023 px: 2 columns, (100vw - 2 x 25.5 - 17) / 2  (`md:px-6`, `md:gap-4`);
 *  -    < 768 px: 2 columns, (100vw - 2 x 17 - 12.75) / 2  (`px-4`, `gap-3`).
 * Media conditions in `sizes` use the browser's 16 px initial font size, so 768 / 1024 are the real breakpoints.
 * A site with the default 16 px root has slightly SMALLER cells, so the hint only ever over-asks by a few percent.
 * A blunter `(min-width: 1024px) 25vw, 50vw` would make a 1080p desktop (1920 px wide, 1x) fetch the 800 px
 * variant instead of the 400 px one (the variants are 400/800/1200/1600/2400).
 */
export const GALLERY_SIZES =
  "(min-width: 1224px) 281px, (min-width: 1024px) calc((100vw - 102px) / 4), (min-width: 768px) calc((100vw - 68px) / 2), calc((100vw - 47px) / 2)";

/**
 * The `sizes` hint of the other layouts, worked out the same way as `GALLERY_SIZES` (17 px root, `max-w-6xl`):
 *  - masonry: 3 columns from 1024 px ((1224 - 51 - 2 x 17) / 3 = 379.67 px at the cap), 2 below
 *    (`columns-2 gap-3 md:gap-4 lg:columns-3`);
 *  - carousel and stage: one slide is 60 % of the track from 1024 px, 70 % from 640 px, 85 % below
 *    (`CAROUSEL_SLIDE_CLASS.focus`); the track is the container minus its padding.
 */
export const GALLERY_MASONRY_SIZES =
  "(min-width: 1224px) 380px, (min-width: 1024px) calc((100vw - 85px) / 3), (min-width: 768px) calc((100vw - 68px) / 2), calc((100vw - 47px) / 2)";
export const GALLERY_FOCUS_SIZES =
  "(min-width: 1224px) 704px, (min-width: 1024px) calc((100vw - 51px) * 0.6), (min-width: 640px) calc((100vw - 34px) * 0.7), calc((100vw - 34px) * 0.85)";

/**
 * The `sizes` hint of a `single` carousel's photo (plan 46): the whole container, minus its padding (25.5 px a side
 * from md, 17 px below), at most 1224 - 51 = 1173 px.
 */
export const GALLERY_SINGLE_SIZES = "(min-width: 1224px) 1173px, (min-width: 768px) calc(100vw - 51px), calc(100vw - 34px)";

/** The `sizes` hint of each layout (the grid keeps `GALLERY_SIZES`); a one-photo frame (`galleryPerView`) is wider. */
export function gallerySizes(layout: GalleryLayout, autoplay = false): string {
  if (layout === "masonry") return GALLERY_MASONRY_SIZES;
  if (layout === "grid") return GALLERY_SIZES;
  if (galleryPerView(layout, autoplay) === "single") return GALLERY_SINGLE_SIZES;
  return GALLERY_FOCUS_SIZES;
}

/** The layouts that turn pages (the shared carousel): only they offer «Αυτόματη εναλλαγή». */
export const GALLERY_CAROUSEL_LAYOUTS: readonly GalleryLayout[] = ["carousel", "stage", "slideshow"];

/** `props.autoplay` («Αυτόματη εναλλαγή», plan 46): only a literal `true` turns it on (off by default). */
export function resolveGalleryAutoplay(value: unknown): boolean {
  return value === true;
}

/**
 * How the carousel shows its photos. With autoplay on, the wide-photo layouts (stage, slideshow) show exactly one
 * photo across the whole frame (`single`), so the photo that slides in is never half-seen beside another; everything
 * else keeps the centred photo with its neighbours peeking (`focus`, today's look).
 */
export function galleryPerView(layout: GalleryLayout, autoplay: boolean): CarouselPerView {
  if (autoplay && (layout === "stage" || layout === "slideshow")) return "single";
  return "focus";
}

/**
 * The name of a photo's enlarge button (DESIGN §4.7: «Μεγέθυνση: {alt | caption | φωτογραφία {i} από {n}}»): what
 * goes after «Μεγέθυνση:» — the description, else the caption, else `null` (the caller then says «photo i of n»).
 */
export function galleryTileSubject(photo: Pick<PhotoGalleryItem, "alt" | "caption">): string | null {
  return photo.alt || photo.caption || null;
}

/**
 * What goes after «Μεγέθυνση:» on a photo's button, with its place in the gallery (UXF-37): «{description}, φωτογραφία
 * {i} από {n}» («{position}» is the already-worded «φωτογραφία {i} από {n}»), or the position alone without a description.
 */
export function galleryTileName(photo: Pick<PhotoGalleryItem, "alt" | "caption">, position: string): string {
  const subject = galleryTileSubject(photo);
  return subject ? `${subject}, ${position}` : position;
}

/** What a key does in the open photo viewer: close it, show another photo, or nothing (`null`). */
type ViewerKeyAction = { kind: "close" } | { kind: "show"; index: number } | null;

/**
 * The photo viewer's keyboard (plan 34, D3): Escape closes, ArrowLeft / ArrowRight step one photo and wrap
 * around, Home / End jump to the first / last. Every other key is left to the browser (Tab stays in the dialog).
 */
export function viewerKeyAction(key: string, index: number, total: number): ViewerKeyAction {
  if (key === "Escape") return { kind: "close" };
  if (total < 1) return null;
  if (key === "ArrowRight") return { kind: "show", index: (index + 1) % total };
  if (key === "ArrowLeft") return { kind: "show", index: (index - 1 + total) % total };
  if (key === "Home") return { kind: "show", index: 0 };
  if (key === "End") return { kind: "show", index: total - 1 };
  return null;
}

/** How far a finger must move sideways, in px, for the viewer to count it as a swipe (a tap with a wobble is shorter). */
export const SWIPE_MIN_DISTANCE = 50;

/**
 * The viewer's swipe (UXF2-B6-D, B6-26), from how far the pointer moved between touching down and lifting: a move to
 * the left shows the next photo, to the right the previous one (the same step as ArrowRight / ArrowLeft). It counts only
 * when it is longer than `SWIPE_MIN_DISTANCE` and more sideways than up or down, so a vertical scroll never changes photo.
 */
export function swipeStep(deltaX: number, deltaY: number): "next" | "previous" | null {
  if (Math.abs(deltaX) <= SWIPE_MIN_DISTANCE) return null;
  if (Math.abs(deltaX) <= Math.abs(deltaY)) return null;
  return deltaX < 0 ? "next" : "previous";
}

/**
 * Closes the viewer's modal `<dialog>` and only THEN runs `afterClose` (which moves the keyboard focus back to a
 * photo's button). While the dialog is modal the page behind it is inert, so a `focus()` call there does
 * nothing; and once React has removed the dialog node, the browser no longer gives the focus back either.
 */
export function closeViewerThen(dialog: Pick<HTMLDialogElement, "open" | "close"> | null, afterClose: () => void): void {
  if (dialog?.open) dialog.close();
  afterClose();
}

/** How many photos load at once when the gallery is a page's FIRST section: its first row on a phone. A gallery
 * further down the page (`as="h2"`) loads everything lazily. Only the first of them asks for high priority
 * (`galleryLoading`). */
export const GALLERY_EAGER = 2;

/**
 * How the photo at `index` loads, given how many photos of the gallery load at once (`GALLERY_EAGER`, or 0 further
 * down the page). A page has one high-priority image (plan 40 A18), so only the first photo asks for it; the others
 * of the first row load at once without it, and the rest lazily.
 */
export function galleryLoading(index: number, eagerCount: number): { priority: boolean; eager: boolean } {
  return { priority: eagerCount > 0 && index === 0, eager: index > 0 && index < eagerCount };
}

/** One photo, ready to render. */
export interface PhotoGalleryItem {
  /** The `content/media/...` path, used only to build variant URLs. */
  path: string;
  /** `readers.mediaUrl(path)` - never null here: a photo whose URL cannot be resolved is dropped. */
  url: string;
  width: number | null;
  height: number | null;
  /** "" = decorative. The operator-input step requires a real sentence in both locales (docs/developer/CONTENT-SCHEMA/). */
  alt: string;
  caption: string | null;
  /** `photoFrame: "free"`: this photo is drawn whole with no frame. Set only when free, so a gallery without it keeps today's items. */
  free?: true;
  /** `photoFrame: "plain"`: this photo keeps its framed box without the background fill. Set only when plain. */
  plain?: true;
}

/** The two `Readers` members this needs - a structural subset, so a test can pass a two-line fake. */
export interface PhotoGalleryMedia {
  mediaUrl(path: unknown): string | null;
  mediaDimensions(path: unknown): MediaDimensions | null;
}

/**
 * `props.photos` (already locale-resolved by `resolveSections`: `alt` and `caption` arrive as strings) to the
 * items the component renders. Drops any entry with no path or whose URL cannot be resolved; never throws on
 * malformed content - a draft mid-edit in `/admin` must still render. Text is trimmed: a blank `alt` is
 * decorative (`""`), a blank caption is no caption, and a path that is only whitespace is no path.
 */
export function mapPhotoGalleryItems(raw: unknown, media: PhotoGalleryMedia): PhotoGalleryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry: unknown): PhotoGalleryItem[] => {
    if (entry === null || typeof entry !== "object") return [];
    const photo = entry as Record<string, unknown>;
    const path = trimmedText(photo.photo);
    const url = path ? media.mediaUrl(path) : null;
    if (!path || !url) return [];
    const dims = media.mediaDimensions(path);
    return [
      {
        path,
        url,
        width: dims?.width ?? null,
        height: dims?.height ?? null,
        alt: trimmedText(photo.alt),
        caption: trimmedText(photo.caption) || null,
        ...(isFreeFrame(photo.photoFrame) ? { free: true as const } : {}),
        ...(isPlainFrame(photo.photoFrame) ? { plain: true as const } : {}),
      },
    ];
  });
}
