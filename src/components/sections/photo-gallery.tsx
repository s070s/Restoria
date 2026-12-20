import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { photoGalleryPreset, type PhotoGalleryWords } from "@/lib/parts/presets/photo-gallery";
import type { GalleryAspect, GalleryLayout, PhotoGalleryItem } from "@/lib/photo-gallery";
import type { SectionSizing } from "@/lib/section-size";

interface PhotoGalleryProps extends SiteMotion {
  kicker?: string;
  title?: string;
  intro?: string;
  aspect?: GalleryAspect;
  /** `grid` (default) · `masonry` · `carousel` · `stage` (plan 34, DESIGN §5.2) · `slideshow`. */
  layout?: GalleryLayout;
  /** true: every photo is a button that opens the photo viewer (off by default). */
  lightbox?: boolean;
  /** «Αυτόματη εναλλαγή» (plan 46): a carousel layout turns its pages by itself (off by default). */
  autoplay?: boolean;
  /** Resolved by the section registry (`mapPhotoGalleryItems`): every entry already has its URL. */
  photos: PhotoGalleryItem[];
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** The photos' «Μέγεθος» (`sizeProp`); unset = today's gallery. */
  size?: SectionSizing | null;
  /** `mosaic` only (RS-UI-S19): the button to the gallery page. */
  linkLabel?: string;
  linkHref?: string;
}

/**
 * A photo gallery in one of five layouts (plan 34, D3; the slideshow came later):
 *  - `grid` (default): 2 columns below `lg`, 4 from `lg`, square cells (or 4:3, 3:4), the caption always visible
 *    under its photo;
 *  - `masonry`: 2 columns, 3 from `lg`, every photo at its own shape;
 *  - `carousel`: one photo at a time, centred, the current one ringed and the others dimmed — the shared focus
 *    `Carousel` with these server-rendered photos as its slides;
 *  - `stage`: the same carousel with a wide 16:9 photo and a row of thumbnails as its pager;
 *  - `slideshow`: the same 16:9 carousel with a grid of every photo's thumbnail under it, the current one ringed and
 *    lifted: a box that scrolls on its own from `md`, in the page's flow on a phone (the `Carousel`'s `grid` pager).
 * With `autoplay` («Αυτόματη εναλλαγή», plan 46) the three carousel layouts turn their pages by themselves and wrap to
 * the first; stage and slideshow then show exactly one photo across the frame (`galleryPerView`).
 *
 * A synchronous server component with no fade-in (its server-rendered `opacity:0` would hide the first photos
 * until hydration). With `lightbox` on, the photos become buttons and `PhotoGalleryLightbox` (tiny client code)
 * loads the full-screen viewer on the first click only, so a gallery without the lightbox ships no viewer code.
 *
 * The heading always renders (the title falls back to the neutral `photoGallery` message; the kicker has no
 * fallback, so an unset one simply omits the label), so a gallery that is a page's first section always gives the
 * page its single `<h1>`, even with zero valid photos. Every photo goes through `ResponsiveImage` (AVIF and webp
 * `srcset`s), with the layout's `sizes` hint. Drawn from its preset tree (plan 42 phase 3, `photoGalleryPreset`);
 * this component reads its messages once.
 */
export function PhotoGallery({ kicker, title, intro, aspect = "square", layout = "grid", lightbox = false, autoplay = false, photos, as = "h2", size = null, components, section, linkLabel, linkHref }: PhotoGalleryProps) {
  const t = useTranslations("photoGallery");
  const tViewer = useTranslations("galleryViewer");
  const tCarousel = useTranslations("carousel");
  const words: PhotoGalleryWords = {
    viewer: { label: tViewer("label"), close: tViewer("close"), previous: tViewer("previous"), next: tViewer("next") },
    open: (label) => tViewer("open", { label }),
    photoOf: (i, n) => tViewer("photoOf", { i, n }),
    pause: tCarousel("pause"),
    play: tCarousel("play"),
    goTo: (n) => tCarousel("goTo", { n }),
  };
  const heading = title || t("title");
  const preset = photoGalleryPreset({ kicker, heading, intro, aspect, layout, lightbox, autoplay, photos, size, opensPage: as === "h1", words, linkLabel, linkHref });
  return drawPreset(preset, as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
