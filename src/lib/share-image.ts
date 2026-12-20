import { routing } from "@/i18n/routing";
import type { Readers } from "@/lib/readers";
import { isVectorImage, ogImageForLocale, resolveOgImage } from "@/lib/schema";
import type { ShareImage } from "@/lib/seo";
import type { Locale } from "@/lib/types";

const TYPE_BY_EXTENSION: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

/** The readers `resolveShareImage` needs: content's and the preview's both have them. */
type ShareImageReaders = Pick<Readers, "getPage" | "getIdentity" | "mediaUrl" | "mediaDimensions">;

/**
 * The site's share image (`og:image`, `twitter:image`, the JSON-LD `image`) for a locale, through
 * the fallback chain of `resolveOgImage()`: the home page's own `seo.ogImage` (the locale's twin
 * of it, when it names a per-locale card: `ogImageForLocale()`), then `identity.logo`, then
 * never an SVG. `null` when none of them is a raster: the site then publishes no share image at all
 * (no image is better than another business's photo). Everything that publishes the site's share
 * image asks here, so the layout's metadata, the bare domain's and the structured data agree.
 *
 * The size is the media pipeline's own (the decoder that already reads every raster at build time),
 * so it is right for a generated card and for a photo alike.
 */
export function resolveShareImage(readers: ShareImageReaders, locale: Locale): ShareImage | null {
  const homeOgImage = ogImageForLocale(readers.getPage("home", locale)?.seo.ogImage, locale, routing.defaultLocale);
  const logo = readers.getIdentity().logo;
  const url = resolveOgImage(readers.mediaUrl(homeOgImage), readers.mediaUrl(logo));
  if (!url) return null;
  // Which content path won, to ask the pipeline for its size.
  const source = [homeOgImage, logo].find((path) => path && readers.mediaUrl(path) === url) ?? null;
  const size = source ? readers.mediaDimensions(source) : null;
  const extension = url.split(/[?#]/, 1)[0].split(".").pop()?.toLowerCase() ?? "";
  return {
    url,
    width: size?.width ?? null,
    height: size?.height ?? null,
    type: TYPE_BY_EXTENSION[extension] ?? null,
  };
}

/** The readers `mediaShareImage` needs. */
type MediaShareImageReaders = Pick<Readers, "mediaUrl" | "mediaDimensions">;

/**
 * The share image of one content path (a blog post's cover): `null` for no path, an SVG, or an extension outside
 * the raster types (a post then keeps the site's card). Root-relative like `resolveShareImage()`; the size is the
 * media pipeline's.
 */
export function mediaShareImage(readers: MediaShareImageReaders, path: string | null): ShareImage | null {
  if (!path) return null;
  const url = readers.mediaUrl(path);
  if (!url || isVectorImage(url)) return null;
  const extension = url.split(/[?#]/, 1)[0].split(".").pop()?.toLowerCase() ?? "";
  const type = TYPE_BY_EXTENSION[extension];
  if (!type) return null;
  const size = readers.mediaDimensions(path);
  return { url, width: size?.width ?? null, height: size?.height ?? null, type };
}

/** The readers `resolveLogoImage` needs. */
type LogoReaders = Pick<Readers, "getIdentity" | "mediaUrl" | "mediaDimensions">;

/**
 * The raster mark for structured data's `logo`: `identity.logo`, else the Apple touch icon, else the
 * icon, whichever comes first AND is a raster (an SVG logo, every doctor document's, is skipped: Google's
 * logo guidelines and most consumers want a bitmap; the Apple icon is a PNG). `null` when the document
 * has none, so the JSON-LD then carries no `logo` rather than a wrong one. Root-relative, like
 * `resolveShareImage()`; the size is the media pipeline's, absent until a build has decoded the file.
 */
export function resolveLogoImage(readers: LogoReaders): Pick<ShareImage, "url" | "width" | "height"> | null {
  const identity = readers.getIdentity();
  for (const path of [identity.logo, identity.icons?.appleIcon, identity.icons?.icon]) {
    const url = readers.mediaUrl(path);
    if (!url || isVectorImage(url)) continue;
    const extension = url.split(/[?#]/, 1)[0].split(".").pop()?.toLowerCase() ?? "";
    if (!(extension in TYPE_BY_EXTENSION)) continue; // an .ico is not a logo either
    const size = readers.mediaDimensions(path);
    return { url, width: size?.width ?? null, height: size?.height ?? null };
  }
  return null;
}
