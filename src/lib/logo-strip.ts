import { resolveKeyword } from "@/lib/keyword";
import type { MediaDimensions } from "@/lib/media-optimize";
import { safeHref } from "@/lib/safe-urls";
import { trimmedText } from "@/lib/trimmed-text";

/**
 * Pure decisions behind the `logo-strip` section (affiliations and memberships, plan 34, DESIGN §5.3), kept out
 * of the component so the field spec can import the layouts without React, and a unit test needs no renderer.
 */

/** `props.layout`: a centred row of logos (the default), or a list of names with small logos. */
export const LOGO_STRIP_LAYOUTS = ["logo-row", "list"] as const;
export type LogoStripLayout = (typeof LOGO_STRIP_LAYOUTS)[number];

export function resolveLogoStripLayout(value: unknown): LogoStripLayout {
  return resolveKeyword(value, LOGO_STRIP_LAYOUTS, "logo-row");
}

/** One affiliation as the component draws it: the logo resolved, the link made safe. */
export interface LogoStripEntry {
  name: string;
  /** The `content/media` path, for the image's size variants. */
  src: string | null;
  /** The logo's URL (`readers.mediaUrl`), or null for a row without a logo. */
  url: string | null;
  width: number | null;
  height: number | null;
  /** A safe link (`safeHref`), or null. */
  href: string | null;
  /** The link leads to another site, so it opens in a new tab. */
  external: boolean;
}

/** What `logoStripEntries` needs of the readers. */
export interface LogoMedia {
  mediaUrl: (path: string | null | undefined) => string | null;
  mediaDimensions: (path: unknown) => MediaDimensions | null;
}

/** The host of an `http(s)` link without `www.` (`example.org`), or "" for anything else. */
function linkHost(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * The affiliations of an already-localized `props.items`: a row with neither a logo nor a name is left out. An
 * unsafe link (`javascript:`…) is no link; an `http(s)` one opens in a new tab. A link never goes out without a
 * name (WCAG 2.4.4): a logo with no name is named after its link's site (`example.org`), and a site path with no
 * name is no link at all. The editor warns about the missing name (`imageText` of the spec).
 */
export function logoStripEntries(value: unknown, media: LogoMedia): LogoStripEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row): LogoStripEntry[] => {
    const { logo, name, url } = (row ?? {}) as { logo?: unknown; name?: unknown; url?: unknown };
    const src = trimmedText(logo) || null;
    const image = media.mediaUrl(src);
    const safeLink = safeHref(url) ?? null;
    const external = safeLink !== null && /^https?:\/\//i.test(safeLink);
    const label = trimmedText(name) || (image && external && safeLink ? linkHost(safeLink) : "");
    if (!image && !label) return [];
    const dims = media.mediaDimensions(src);
    const href = label ? safeLink : null;
    return [
      {
        name: label,
        src,
        url: image,
        width: dims?.width ?? null,
        height: dims?.height ?? null,
        href,
        external: href !== null && external,
      },
    ];
  });
}
