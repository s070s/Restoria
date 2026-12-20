/* eslint-disable @next/next/no-img-element -- this component IS the site's
   image primitive. `next/image` is configured `images.unoptimized: true`
   (next.config.ts:13), so it emits a plain <img> with no srcset — exactly
   what this replaces. */
import type { CSSProperties } from "react";
import { preload } from "react-dom";
import { buildSrcSet, isOptimizableRaster, mediaOriginalUrl } from "@/lib/media-optimize";

export interface ResponsiveImageProps {
  /** "content/media/..." path, used only to build variant URLs. */
  src: string | null;
  /** Already resolved by the caller (readers.mediaUrl(src)) — this component
   *  must not import a content module. */
  url: string | null;
  alt: string;
  /** Intrinsic pixel size, from `readers.mediaDimensions(src)`. Without a
   *  width there is nothing to size variants against. */
  width?: number | null;
  height?: number | null;
  sizes?: string;
  className?: string;
  /** Reproduces next/image's fill layout: absolutely positioned, filling a
   *  position:relative parent. When true, width/height are used only to pick
   *  variants, never emitted as attributes. */
  fill?: boolean;
  /**
   * next/image's priority: eager + high fetchPriority, no lazy loading. A page may have ONE such image, the
   * first thing it shows (plan 40 A18): a second high-priority image takes the first one's turn on the network.
   */
  priority?: boolean;
  /** Eager loading without the high priority: the other images that are on the first screen too. */
  eager?: boolean;
  /** An inline `object-position`, for a focus no class of the site's stylesheet draws (the hero's sideways focus). */
  objectPosition?: string;
}

/**
 * The inline style `next/image` emitted for `fill` before this component
 * replaced it — copied attribute-for-attribute out of the pre-change
 * `out/el.html` so no call site shifts by a pixel. `object-fit` is
 * deliberately absent: every call site already carries it on its own
 * `className` (`object-cover`), and that className is passed straight
 * through.
 */
const FILL_STYLE: CSSProperties = {
  position: "absolute",
  height: "100%",
  width: "100%",
  left: "0",
  top: "0",
  right: "0",
  bottom: "0",
  color: "transparent",
};

/**
 * `display: contents` erases the <picture> box so the <img> lays out as a
 * direct child of the call site's own container. Without it, a `fill` <img>
 * (position:absolute, out of flow) would leave an inline <picture> parent
 * generating an empty line box — a stray line of height inside every
 * container that isn't height-locked by an aspect-ratio class, e.g. a
 * `<section className="relative overflow-hidden">` around a background photo.
 */
const PICTURE_STYLE: CSSProperties = { display: "contents" };

/** The format the page's priority photo is preloaded in: the first `<source>`, which every current browser takes. */
const PRELOAD_FORMAT = "avif";

/**
 * Asks for the page's priority photo from `<head>` (plan 30 p30-06), before the parser reaches it. React preloads a
 * plain high-priority `<img>` by itself, but not one inside a `<picture>`, so the photo used to wait for the body. The
 * link carries the avif srcset and `type`, so a browser without avif skips it and still gets the webp from the
 * `<picture>`; React writes one link per srcset however many times this runs.
 */
function preloadPriorityPicture(src: string, width: number, sizes: string): void {
  preload(mediaOriginalUrl(src), {
    as: "image",
    type: `image/${PRELOAD_FORMAT}`,
    imageSrcSet: buildSrcSet(src, width, PRELOAD_FORMAT),
    imageSizes: sizes,
    fetchPriority: "high",
  });
}

/**
 * The site's one image primitive. Renders a `<picture>` with an avif and a webp
 * `<source>`, both carrying `srcset`s built from `scripts/optimize-media.mjs`'s
 * generated variants, and a plain `<img>` of the untouched original, whenever
 * the caller knows the source's native width; otherwise just the plain
 * `<img>`. The `<img>` has no `srcset`: only a browser that reads neither
 * avif nor webp ever uses it, and the original is a complete picture for it
 * (plan 30 p30-04).
 *
 * Takes `url` as a prop rather than resolving `src` itself: no component
 * under `src/components/` may import `@/lib/content` (the readers factory is
 * the content seam), which is what lets `/admin`'s live preview mount this
 * same component against a draft.
 */
export function ResponsiveImage({
  src,
  url,
  alt,
  width,
  height,
  sizes = "100vw",
  className,
  fill = false,
  priority = false,
  eager = false,
  objectPosition,
}: ResponsiveImageProps) {
  if (!url) return null;

  const baseStyle = fill ? FILL_STYLE : undefined;
  const style = objectPosition === undefined ? baseStyle : { ...baseStyle, objectPosition };
  // In fill mode the box comes from the positioned parent; emitting
  // width/height there would reintroduce the intrinsic aspect ratio that
  // next/image also suppressed.
  const attrWidth = fill ? undefined : (width ?? undefined);
  const attrHeight = fill ? undefined : (height ?? undefined);
  const loading = priority || eager ? "eager" : "lazy";
  const fetchPriority = priority ? "high" : undefined;

  // `url !== mediaOriginalUrl(src)` means the caller resolved this path to
  // something other than its published file — the /admin preview's staged
  // `blob:` override (readers.mediaUrl, content-resolve.ts), or the local
  // editor's media route, already asked for a preview-sized copy
  // (`sizedMediaUrl`, audit 37 E-10). Those bytes have no generated variants,
  // and the published ones are the *old* image (or none, for a local site), so
  // a srcset would show the wrong picture. Plain <img> on that URL instead.
  if (src && width && isOptimizableRaster(src) && url === mediaOriginalUrl(src)) {
    if (priority) preloadPriorityPicture(src, width, sizes);
    return (
      <picture style={PICTURE_STYLE}>
        <source type="image/avif" srcSet={buildSrcSet(src, width, "avif")} sizes={sizes} />
        <source type="image/webp" srcSet={buildSrcSet(src, width, "webp")} sizes={sizes} />
        <img
          src={url}
          alt={alt}
          width={attrWidth}
          height={attrHeight}
          className={className}
          style={style}
          loading={loading}
          fetchPriority={fetchPriority}
          decoding="async"
        />
      </picture>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      width={attrWidth}
      height={attrHeight}
      className={className}
      style={style}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
    />
  );
}
