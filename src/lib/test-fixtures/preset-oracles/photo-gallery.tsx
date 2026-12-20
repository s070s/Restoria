import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { PhotoGalleryLightbox, type GalleryViewerLabels } from "@/components/sections/photo-gallery-lightbox";
import type { CarouselLabels } from "@/components/shared/carousel";
import { Carousel } from "@/components/shared/carousel-lazy";
import { GalleryOpenButton } from "@/components/shared/gallery-open-button";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import { SectionHeading } from "./section-heading";
import { SizeScope } from "@/lib/test-fixtures/size-scope";
import {
  GALLERY_EAGER,
  GALLERY_GRID_THUMB_SIZES,
  GALLERY_SIZES,
  galleryCellClass,
  galleryLoading,
  galleryPager,
  gallerySizes,
  galleryTileName,
  galleryTileSubject,
  type GalleryAspect,
  type GalleryLayout,
  type PhotoGalleryItem,
} from "@/lib/photo-gallery";
import { sectionContainer } from "@/lib/section-container";
import type { SectionSize, SectionSizing } from "@/lib/section-size";

export interface PhotoGalleryOracleProps {
  kicker?: string;
  title?: string;
  intro?: string;
  aspect?: GalleryAspect;
  /** `grid` (default) · `masonry` · `carousel` · `stage` (plan 34, DESIGN §5.2) · `slideshow`. */
  layout?: GalleryLayout;
  /** true: every photo is a button that opens the photo viewer (off by default). */
  lightbox?: boolean;
  /** Resolved by the section registry (`mapPhotoGalleryItems`): every entry already has its URL. */
  photos: PhotoGalleryItem[];
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** The photos' «Μέγεθος» (`sizeProp`); unset = today's gallery. */
  size?: SectionSizing | null;
}

/** The grid layout's list, unsized: today's classes (`GALLERY_SIZES` is worked out from them). */
const GRID_LIST_CLASS = "mt-8 grid grid-cols-2 gap-3 md:mt-10 md:gap-4 lg:grid-cols-4";
/** A sized grid's columns on a phone (below `sm`) and from `sm` up: «Μικρό» fits more, smaller photos in a row,
 * «Μεγάλο» fewer, bigger ones on a wide screen (a phone keeps two: one photo a row would be a long scroll). */
const GRID_PHONE_COLUMNS: Record<SectionSize, string> = {
  small: "grid-cols-3",
  normal: "grid-cols-2",
  large: "grid-cols-2",
};
const GRID_WIDE_COLUMNS: Record<SectionSize, string> = {
  small: "sm:grid-cols-3 lg:grid-cols-6",
  normal: "sm:grid-cols-2 lg:grid-cols-4",
  large: "sm:grid-cols-2 lg:grid-cols-3",
};

/** The grid layout's list classes for a «Μέγεθος» (plan 42); unsized, today's string exactly. */
function galleryGridClass(size: SectionSizing | null | undefined): string {
  if (!size) return GRID_LIST_CLASS;
  return `mt-8 grid ${GRID_PHONE_COLUMNS[size.phone]} gap-3 md:mt-10 md:gap-4 ${GRID_WIDE_COLUMNS[size.size]}`;
}

/** What a photo needs to draw itself in one layout. */
interface TileOptions {
  photo: PhotoGalleryItem;
  index: number;
  /** The box around the image (its shape, its corners). */
  frameClass: string;
  /** true: the image fills a box of fixed shape; false: the image keeps its own shape (masonry). */
  fill: boolean;
  sizes: string;
  /** The page's one high-priority image (the gallery's first photo, when the gallery opens the page). */
  priority: boolean;
  /** Loaded at once without the high priority (the rest of the first row). */
  eager: boolean;
  /** The enlarge button's name, or `undefined` when the lightbox is off (the photo is then no button). */
  openLabel?: string;
}

/**
 * One photo: the image in its box, the caption always visible under it. With the lightbox on the box is a
 * `<button>` (a `<span>` box, since a button holds only phrasing content) that the lightbox's click handler
 * finds by `data-gallery-index`; with it off it is the plain `<div>` the grid always had.
 */
function PhotoTile({ photo, index, frameClass, fill, sizes, priority, eager, openLabel }: TileOptions) {
  const image = (
    <ResponsiveImage
      src={photo.path}
      url={photo.url}
      alt={photo.alt}
      width={photo.width}
      height={photo.height}
      fill={fill}
      priority={priority}
      eager={eager}
      sizes={sizes}
      className={fill ? "object-cover" : "h-auto w-full"}
    />
  );
  const frame =
    openLabel === undefined ? (
      <div className={frameClass}>{image}</div>
    ) : (
      <GalleryOpenButton index={index} label={openLabel} frameClass={frameClass}>
        {image}
      </GalleryOpenButton>
    );
  return (
    <figure>
      {frame}
      {photo.caption ? <figcaption className="mt-2 text-sm text-muted-foreground">{photo.caption}</figcaption> : null}
    </figure>
  );
}

/*
 * The FROZEN old markup of the `photo-gallery` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the
 * site now draws it from its preset, and `parts-equivalence-wave-d2.test.ts` keeps comparing it with this copy of
 * what `PhotoGallery` drew before. Its class strings are literal on purpose (not the recipes), so a changed recipe
 * shows up as a difference. Test code only; never change it.
 */
export function PhotoGalleryOracle({ kicker, title, intro, aspect = "square", layout = "grid", lightbox = false, photos, as = "h2", size }: PhotoGalleryOracleProps) {
  const t = useTranslations("photoGallery");
  const tViewer = useTranslations("galleryViewer");
  const tCarousel = useTranslations("carousel");
  const eagerCount = as === "h1" ? GALLERY_EAGER : 0;
  const heading = title || t("title");
  const total = photos.length;

  /** What a control that shows this photo calls it: its description, else its caption, else «φωτογραφία i από n». */
  const photoName = (photo: PhotoGalleryItem, index: number) => galleryTileSubject(photo) ?? tViewer("photoOf", { i: index + 1, n: total });
  const openLabel = (photo: PhotoGalleryItem, index: number) => (lightbox ? tViewer("open", { label: galleryTileName(photo, tViewer("photoOf", { i: index + 1, n: total })) }) : undefined);

  let body: ReactNode = null;
  if (total > 0 && layout === "grid") {
    body = (
      <ul role="list" className={galleryGridClass(size)}>
        {photos.map((photo, index) => (
          <li key={`${index}-${photo.path}`}>
            <PhotoTile
              photo={photo}
              index={index}
              frameClass={`relative overflow-hidden rounded-lg bg-muted/40 ${galleryCellClass(aspect)}`}
              fill
              sizes={GALLERY_SIZES}
              {...galleryLoading(index, eagerCount)}
              openLabel={openLabel(photo, index)}
            />
          </li>
        ))}
      </ul>
    );
  } else if (total > 0 && layout === "masonry") {
    // CSS columns: every photo keeps its own shape; `break-inside-avoid` keeps a photo and its caption together.
    body = (
      <ul role="list" className="mt-8 columns-2 gap-3 md:mt-10 md:gap-4 lg:columns-3">
        {photos.map((photo, index) => (
          <li key={`${index}-${photo.path}`} className="mb-3 break-inside-avoid md:mb-4">
            <PhotoTile
              photo={photo}
              index={index}
              frameClass="overflow-hidden rounded-lg bg-muted/40"
              fill={false}
              sizes={gallerySizes("masonry")}
              {...galleryLoading(index, eagerCount)}
              openLabel={openLabel(photo, index)}
            />
          </li>
        ))}
      </ul>
    );
  } else if (total > 0) {
    const pager = galleryPager(layout);
    const thumbsPager = pager !== "dots";
    const labels: CarouselLabels = {
      region: heading,
      previous: tViewer("previous"),
      next: tViewer("next"),
      pause: tCarousel("pause"),
      play: tCarousel("play"),
      // A thumbnail is named by its photo; a dot has no picture, so it keeps «Μετάβαση στο στοιχείο n».
      dots: photos.map((photo, index) => (thumbsPager ? photoName(photo, index) : tCarousel("goTo", { n: index + 1 }))),
    };
    // Thumbnails are decorative inside their buttons (the button carries the name).
    const thumbSizes = pager === "grid" ? GALLERY_GRID_THUMB_SIZES : "64px";
    const thumbs = thumbsPager
      ? photos.map((photo, index) => (
          <ResponsiveImage key={`${index}-${photo.path}`} src={photo.path} url={photo.url} alt="" width={photo.width} height={photo.height} sizes={thumbSizes} />
        ))
      : undefined;
    body = (
      <Carousel labels={labels} perView="focus" pager={pager} thumbs={thumbs} className="mt-8 md:mt-10">
        {photos.map((photo, index) => (
          <PhotoTile
            key={`${index}-${photo.path}`}
            photo={photo}
            index={index}
            frameClass={`relative overflow-hidden rounded-lg bg-muted/40 ${thumbsPager ? "aspect-video" : galleryCellClass(aspect)}`}
            fill
            sizes={gallerySizes(layout)}
            // One photo is in view at a time: only the first loads early (the rest of the first row does not exist here).
            {...galleryLoading(index, Math.min(eagerCount, 1))}
            openLabel={openLabel(photo, index)}
          />
        ))}
      </Carousel>
    );
  }

  const viewerLabels: GalleryViewerLabels = {
    label: tViewer("label"),
    close: tViewer("close"),
    previous: tViewer("previous"),
    next: tViewer("next"),
  };

  return (
    // `section-y` wherever the section sits: as a page's first section it starts where the services page starts (AUD-11-a-001).
    <section className={sectionContainer("section-y break-words")}>
      <SectionHeading kicker={kicker} title={heading} subtitle={intro} as={as} />
      {lightbox && body ? (
        <PhotoGalleryLightbox photos={photos} labels={viewerLabels}>
          <SizeScope size={size}>{body}</SizeScope>
        </PhotoGalleryLightbox>
      ) : body ? (
        <SizeScope size={size}>{body}</SizeScope>
      ) : null}
    </section>
  );
}
