import { audiobookHasContent, type AudiobookCover } from "@/lib/audiobook";
import { episodeEntries, mediaLinks } from "@/lib/episode-list";
import { socialLinkEntries } from "@/lib/social-links";
import type { SocialKey } from "@/lib/socials";
import { trimmedText } from "@/lib/trimmed-text";
import { youtubeVideoId } from "@/lib/video-list";

/**
 * Which media sections (DRK1112) have anything to show, for the page rules (`page-rules.ts`): a «Πολυμέσα» page whose
 * only sections are media sections with no items is not served, so it leaves the menu and the sitemap. Pure and
 * React-free. The props may be the stored ones or the language-resolved ones: only the links are read.
 */

/** The four sections of a media page. */
const MEDIA_SECTION_TYPES: ReadonlySet<string> = new Set(["video-list", "episode-list", "audiobook", "social-links"]);

/** `contact.socials`, as the readers hold it. */
export type MediaSocials = Partial<Record<SocialKey, string | null | undefined>>;

/**
 * A text prop as the section would print it, in any language: a string as is (resolved props), or the first
 * non-blank value of a stored `{ el, en }` pair; "" for anything else.
 */
function textInAnyLanguage(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value !== "object" || value === null) return "";
  return Object.values(value).find((part): part is string => typeof part === "string" && part.trim() !== "") ?? "";
}

/**
 * The audiobook's cover as far as props can tell: a named picture counts as drawn. Whether the file exists is only
 * known to the readers, and a page is never dropped on a guess.
 */
function namedCover(value: unknown): AudiobookCover | null {
  const src = trimmedText(value);
  return src ? { src, url: src, width: null, height: null } : null;
}

/**
 * Whether `props` holds anything the section would draw: a YouTube video, an episode, an audiobook (a link, a cover or
 * any title, body or kicker text), a profile or link. `socials` is what `social-links` adds to its own links; `undefined` (the caller does not know it) counts a
 * `social-links` section as having items, so a page is never dropped on a guess.
 */
function mediaSectionHasItems(type: string, props: Record<string, unknown> | undefined, socials: MediaSocials | undefined): boolean {
  const own = props ?? {};
  switch (type) {
    case "video-list":
      return Array.isArray(own.videos) && own.videos.some((row) => youtubeVideoId(trimmedText(((row ?? {}) as { url?: unknown }).url)) !== null);
    case "episode-list":
      // The language only words a date; it never decides whether an episode is drawn.
      return episodeEntries(own.episodes, "el").length > 0;
    case "audiobook":
      // The section's own rule (`audiobookHasContent`), so the page rule and the drawing cannot differ.
      return audiobookHasContent({
        kicker: textInAnyLanguage(own.kicker),
        title: textInAnyLanguage(own.title),
        body: textInAnyLanguage(own.body),
        cover: namedCover(own.cover),
        linkCount: mediaLinks(own.links).length,
      });
    case "social-links":
      return socials === undefined || socialLinkEntries(socials, own.links).length > 0;
    default:
      return true;
  }
}

/**
 * Whether a page's sections are all media sections and none has an item. An empty list is not such a page (the
 * section-built rule already refuses it).
 */
export function isEmptyMediaPage(sections: readonly { type: string; props?: Record<string, unknown> }[], socials?: MediaSocials): boolean {
  if (sections.length === 0) return false;
  if (!sections.every((section) => MEDIA_SECTION_TYPES.has(section.type))) return false;
  return !sections.some((section) => mediaSectionHasItems(section.type, section.props, socials));
}
