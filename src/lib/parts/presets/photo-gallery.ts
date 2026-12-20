import type { GalleryViewerLabels } from "@/components/sections/photo-gallery-lightbox";
import type { CarouselLabels, CarouselPerView } from "@/components/shared/carousel";
import { withoutFrameBackground } from "@/lib/image-frame";
import {
  GALLERY_EAGER,
  GALLERY_GRID_THUMB_SIZES,
  GALLERY_SIZES,
  galleryCellClass,
  galleryLoading,
  galleryPager,
  galleryPerView,
  gallerySizes,
  galleryTileName,
  galleryTileSubject,
  type GalleryAspect,
  type GalleryLayout,
  type PhotoGalleryItem,
} from "@/lib/photo-gallery";
import type { SectionSizing } from "@/lib/section-size";
import {
  FREE_PHOTO_CLASS,
  FREE_PHOTO_FILL_CLASS,
  GALLERY_CAPTION_CLASS,
  GALLERY_CAROUSEL_CLASS,
  GALLERY_FILL_PHOTO_CLASS,
  GALLERY_FRAME_CLASS,
  GALLERY_FREE_FRAME_CLASS,
  GALLERY_MASONRY_ITEM_CLASS,
  GALLERY_MASONRY_LIST_CLASS,
  GALLERY_MOSAIC_CLASS,
  GALLERY_MOSAIC_FRAME_CLASS,
  GALLERY_MOSAIC_LARGE_CLASS,
  GALLERY_MOSAIC_LARGE_SIZES,
  GALLERY_MOSAIC_LINK_BOX_CLASS,
  GALLERY_MOSAIC_LINK_CLASS,
  GALLERY_MOSAIC_MAX,
  GALLERY_MOSAIC_SMALL_CLASS,
  GALLERY_MOSAIC_SMALL_SIZES,
  GALLERY_OWN_SHAPE_FRAME_CLASS,
  GALLERY_OWN_SHAPE_PHOTO_CLASS,
  GALLERY_ROW_THUMB_SIZES,
  GALLERY_SECTION_CLASS,
  GALLERY_SINGLE_SLIDE_CLASS,
  GALLERY_WIDE_SLIDE_CLASS,
  galleryGridClass,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox, taggedText } from "./inline-parts";
import { outlineLinkButton, sectionHeadingBox, sizeScopeBox, type RecipeMap } from "./shared";

/*
 * `photo-gallery` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the heading, then the photos in one of
 * its layouts — a grid or masonry list, the shared focus carousel (dots, a thumbnail row or a thumbnail grid), or the four-photo mosaic —
 * optionally inside the lightbox. No fade-in: its server-rendered `opacity:0` would hide the first photos until the
 * page's code runs. Drawn by the part renderer byte for byte like the section's old markup
 * (`parts-equivalence-wave-d2.test.ts` proves it).
 */

/** The gallery's words in the page's language (read once by the section's component). */
export interface PhotoGalleryWords {
  /** The viewer's names (`galleryViewer`). */
  viewer: GalleryViewerLabels;
  /** «Μεγέθυνση: …» for a photo named `label`. */
  open: (label: string) => string;
  /** «φωτογραφία i από n», for a photo with neither description nor caption. */
  photoOf: (index: number, total: number) => string;
  /** The carousel's play and pause («carousel» messages). */
  pause: string;
  play: string;
  /** «Μετάβαση στο στοιχείο n», a dot of the dots pager. */
  goTo: (n: number) => string;
}

/** What the section shows: its props, its resolved photos, and whether it opens the page. */
export interface PhotoGalleryInput {
  kicker?: string;
  /** The title, or the neutral fallback: the heading always draws, so an opening gallery gives the page its h1. */
  heading: string;
  intro?: string;
  aspect: GalleryAspect;
  layout: GalleryLayout;
  lightbox: boolean;
  /** «Αυτόματη εναλλαγή» (plan 46): a carousel layout turns its pages by itself; stage and slideshow show one photo. */
  autoplay: boolean;
  photos: PhotoGalleryItem[];
  size: SectionSizing | null;
  /** The section opens the page (`as="h1"`): its first photos then load at once, the first one with priority. */
  opensPage: boolean;
  words: PhotoGalleryWords;
  /** 'mosaic' only (RS-UI-S19): the button to the gallery page; drawn with both or not at all. */
  linkLabel?: string;
  linkHref?: string;
}

/** How one photo draws in its layout. */
interface TileLook {
  /** The box around the picture (its shape, its corners). */
  frameClass: string;
  /** The same box for a photo set to «Ελεύθερη» (`photoFrame`): the cell shape without the frame, or no box at all. */
  freeFrameClass: string;
  /** true: the picture fills a box of fixed shape; false: it keeps its own shape (masonry). */
  fill: boolean;
  sizes: string;
  /** How many photos of the layout load at once (the first with priority). */
  eagerCount: number;
}

/** What a control that shows this photo calls it: its description, else its caption, else «φωτογραφία i από n». */
function photoName(input: PhotoGalleryInput, photo: PhotoGalleryItem, index: number): string {
  return galleryTileSubject(photo) ?? input.words.photoOf(index + 1, input.photos.length);
}

/**
 * A «free» photo (§4.3 A8-A10): in a fixed cell or slide it is drawn whole inside it; a masonry photo of known size keeps
 * its own size (never stretched past it), and one of unknown size keeps today's width.
 */
function freePhotoClass(look: TileLook, photo: PhotoGalleryItem): string {
  if (look.fill) return FREE_PHOTO_FILL_CLASS;
  return photo.width && photo.height ? FREE_PHOTO_CLASS : GALLERY_OWN_SHAPE_PHOTO_CLASS;
}

/**
 * One photo: the picture in its box (with the lightbox on, a button that opens the viewer on it), the caption under
 * it when it has one.
 */
function photoTile(id: string, input: PhotoGalleryInput, photo: PhotoGalleryItem, index: number, look: TileLook, recipes: RecipeMap): Part {
  const image: Part = { id: `${id}-photo`, kind: "image", props: { src: photo.path, alt: photo.alt, decorative: photo.alt === "" } };
  const free = photo.free === true;
  recipes[`${id}-photo`] = {
    className: free ? freePhotoClass(look, photo) : look.fill ? GALLERY_FILL_PHOTO_CLASS : GALLERY_OWN_SHAPE_PHOTO_CLASS,
    sizes: look.sizes,
    picture: { url: photo.url, width: photo.width, height: photo.height, fill: look.fill, ...galleryLoading(index, look.eagerCount) },
  };
  const frame: Part = { id: `${id}-frame`, kind: "box", children: [image] };
  // «Χωρίς φόντο» (`photoFrame: "plain"`): the framed box (shape, corners, clip) minus its background fill.
  const framedClass = photo.plain === true ? withoutFrameBackground(look.frameClass) : look.frameClass;
  const frameClass = free ? look.freeFrameClass : framedClass;
  recipes[`${id}-frame`] = input.lightbox
    ? { className: frameClass, opens: { index, label: input.words.open(galleryTileName(photo, input.words.photoOf(index + 1, input.photos.length))) } }
    : { className: frameClass, tag: "div" };
  const lines: Part[] = [frame];
  if (photo.caption) lines.push(taggedText(`${id}-caption`, photo.caption, GALLERY_CAPTION_CLASS, recipes, "figcaption"));
  return taggedBox(id, "figure", "", lines, recipes);
}

/** The grid or masonry layout: a list of photos, one per entry. */
function photoList(input: PhotoGalleryInput, look: TileLook, recipes: RecipeMap): Part {
  const masonry = input.layout === "masonry";
  const items = input.photos.map((photo, index) => {
    const tile = photoTile(`gallery-${index}`, input, photo, index, look, recipes);
    return taggedBox(`gallery-item-${index}`, "li", masonry ? GALLERY_MASONRY_ITEM_CLASS : "", [tile], recipes);
  });
  recipes["gallery-list"] = { className: masonry ? GALLERY_MASONRY_LIST_CLASS : galleryGridClass(input.size), tag: "ul", role: "list" };
  return { id: "gallery-list", kind: "box", children: items };
}

/** The thumbnails of a thumbnail pager: decorative inside their buttons (the button carries the photo's name). */
function thumbnails(input: PhotoGalleryInput, sizes: string, recipes: RecipeMap): Part {
  const thumbs = input.photos.map((photo, index): Part => {
    const id = `gallery-thumb-${index}`;
    recipes[id] = { className: "", sizes, picture: { url: photo.url, width: photo.width, height: photo.height } };
    return { id, kind: "image", props: { src: photo.path, alt: "", decorative: true } };
  });
  return { id: "gallery-thumbs", kind: "box", children: thumbs };
}

/** A carousel photo's shape: the capped one-photo frame, the wide 16:9 slide (thumbnail pagers), or the chosen cell shape. */
function slideShapeClass(input: PhotoGalleryInput, perView: CarouselPerView, thumbsPager: boolean): string {
  if (perView === "single") return GALLERY_SINGLE_SLIDE_CLASS;
  if (thumbsPager) return GALLERY_WIDE_SLIDE_CLASS;
  return galleryCellClass(input.aspect);
}

/** The carousel layouts: the shared focus carousel, one photo at a time, with dots or thumbnails under it. */
function photoCarousel(input: PhotoGalleryInput, recipes: RecipeMap): Part {
  const { layout, photos, words } = input;
  const pager = galleryPager(layout);
  const thumbsPager = pager !== "dots";
  const labels: CarouselLabels = {
    region: input.heading,
    previous: words.viewer.previous,
    next: words.viewer.next,
    pause: words.pause,
    play: words.play,
    // A thumbnail is named by its photo; a dot has no picture, so it keeps «Μετάβαση στο στοιχείο n».
    dots: photos.map((photo, index) => (thumbsPager ? photoName(input, photo, index) : words.goTo(index + 1))),
  };
  const perView = galleryPerView(layout, input.autoplay);
  // One photo is in view at a time: only the first loads early (the rest of the first row does not exist here).
  const look: TileLook = {
    frameClass: `${GALLERY_FRAME_CLASS} ${slideShapeClass(input, perView, thumbsPager)}`,
    freeFrameClass: `${GALLERY_FREE_FRAME_CLASS} ${slideShapeClass(input, perView, thumbsPager)}`,
    fill: true,
    sizes: gallerySizes(layout, input.autoplay),
    eagerCount: Math.min(eagerCount(input), 1),
  };
  const slides: Part = { id: "gallery-slides", kind: "box", children: photos.map((photo, index) => photoTile(`gallery-${index}`, input, photo, index, look, recipes)) };
  const children: Part[] = [slides];
  if (thumbsPager) children.push(thumbnails(input, pager === "grid" ? GALLERY_GRID_THUMB_SIZES : GALLERY_ROW_THUMB_SIZES, recipes));
  // Autoplay is only named when on, so a gallery without it keeps today's recipe exactly.
  const carousel = input.autoplay ? { perView, pager, labels, autoplay: true } : { perView, pager, labels };
  recipes["gallery-carousel"] = { className: GALLERY_CAROUSEL_CLASS, carousel };
  return { id: "gallery-carousel", kind: "box", children };
}

/** How many photos load at once: the first row's (`GALLERY_EAGER`) when the gallery opens the page, else none. */
function eagerCount(input: PhotoGalleryInput): number {
  return input.opensPage ? GALLERY_EAGER : 0;
}

/**
 * 'mosaic' (RS-UI-S19): the first four photos in fixed cells, the first one large; every cell is filled, with no caption and no
 * viewer, so a free or plain photo draws like the others (the cell has a fixed shape).
 */
function mosaicBody(input: PhotoGalleryInput, recipes: RecipeMap): Part {
  const tiles = input.photos.slice(0, GALLERY_MOSAIC_MAX).map((photo, index) => {
    const id = `gallery-mosaic-${index}`;
    const isLarge = index === 0;
    const look: TileLook = {
      frameClass: GALLERY_MOSAIC_FRAME_CLASS,
      freeFrameClass: GALLERY_MOSAIC_FRAME_CLASS,
      fill: true,
      sizes: isLarge ? GALLERY_MOSAIC_LARGE_SIZES : GALLERY_MOSAIC_SMALL_SIZES,
      eagerCount: eagerCount(input),
    };
    const cellPhoto = { ...photo, caption: null, free: undefined, plain: undefined };
    const tile = photoTile(id, { ...input, lightbox: false }, cellPhoto, index, look, recipes);
    // The figure is the grid's cell.
    recipes[id] = { className: isLarge ? GALLERY_MOSAIC_LARGE_CLASS : GALLERY_MOSAIC_SMALL_CLASS, tag: "figure" };
    return tile;
  });
  return taggedBox("gallery-mosaic", "div", GALLERY_MOSAIC_CLASS, tiles, recipes);
}

/** The photos in the chosen layout, or null with none. */
function photosBody(input: PhotoGalleryInput, recipes: RecipeMap): Part | null {
  if (input.photos.length === 0) return null;
  if (input.layout === "mosaic") return mosaicBody(input, recipes);
  if (input.layout === "grid") {
    const cell = galleryCellClass(input.aspect);
    const look = { frameClass: `${GALLERY_FRAME_CLASS} ${cell}`, freeFrameClass: `${GALLERY_FREE_FRAME_CLASS} ${cell}`, fill: true, sizes: GALLERY_SIZES, eagerCount: eagerCount(input) };
    return photoList(input, look, recipes);
  }
  if (input.layout === "masonry") {
    const look = { frameClass: GALLERY_OWN_SHAPE_FRAME_CLASS, freeFrameClass: "", fill: false, sizes: gallerySizes("masonry"), eagerCount: eagerCount(input) };
    return photoList(input, look, recipes);
  }
  return photoCarousel(input, recipes);
}

/** The section as a part tree: the heading (always), then the photos, inside the lightbox when it is on. */
export function photoGalleryPreset(input: PhotoGalleryInput): PresetTree {
  const recipes: RecipeMap = { gallery: GALLERY_SECTION_CLASS };
  const children: Part[] = [sectionHeadingBox("gallery-heading", { kicker: input.kicker, title: input.heading, subtitle: input.intro }, recipes)];
  const body = photosBody(input, recipes);
  if (body) {
    const sized = sizeScopeBox("gallery-size", input.size, [body], recipes);
    // The mosaic is a preview with no viewer.
    if (input.lightbox && input.layout !== "mosaic") {
      recipes["gallery-lightbox"] = { className: "", lightbox: { photos: input.photos, labels: input.words.viewer } };
      children.push({ id: "gallery-lightbox", kind: "box", children: [sized] });
    } else {
      children.push(sized);
    }
  }
  const link = input.layout === "mosaic" ? outlineLinkButton("gallery-link", input.linkLabel, input.linkHref, GALLERY_MOSAIC_LINK_CLASS, recipes) : null;
  if (link) children.push(taggedBox("gallery-link-box", "div", GALLERY_MOSAIC_LINK_BOX_CLASS, [link], recipes));
  return { tree: { id: "gallery", kind: "box", children }, recipes };
}
