import contentJson from "../../content/content.json";
import mediaIndexJson from "../../content/media/_index.json";
import { getPublishedPostBodies } from "@/lib/blog";
import { createReaders } from "@/lib/readers";
import { MediaIndex, parseContent } from "@/lib/schema";

/**
 * The built site's content readers — `content/content.json` parsed once at
 * import time and bound through `createReaders()` (`src/lib/readers.ts`).
 * Static: no per-request I/O, no database, no draft mode; editing the JSON
 * and rebuilding (or publishing from `/admin`) is the only way the built
 * site's content changes (plan 14/15). The `/admin` live preview calls the
 * same factory on the draft, so both render through one set of getters.
 *
 * Every export below keeps the name a caller already imports; the bodies
 * live in readers.ts. Vertical-neutral on purpose — the doctor-only readers
 * are bound by shop.ts and `builtReaders`, and each narrows only when called.
 */
/** `content/media/_index.json`, read only for the `width`/`height` corrections
 * `mediaDimensions()` layers over the decoder's own numbers
 * (`src/generated/media-dimensions.json`). A malformed index is metadata-only
 * breakage, never a reason to fail a build — the same call
 * `src/lib/media-library.ts` makes — so a failed parse degrades to "no authored
 * corrections" and the decoded sizes still render. */
const authoredMedia = MediaIndex.safeParse(mediaIndexJson);

const built = createReaders(parseContent(contentJson), {
  assertSample: true,
  mediaIndex: authoredMedia.success ? authoredMedia.data : {},
  // The blog posts' bodies are files of their own: the animation stylesheet reads them when it is made (design 6.2).
  extraSections: () => getPublishedPostBodies(),
});

/**
 * The whole `Readers` instance, for callers that pass readers down instead
 * of importing getters one by one — the section registry and the page
 * registry (live-preview design §A2, Units 2–3).
 */
export const builtReaders = built;

/**
 * Content-free helpers live in `src/lib/content-resolve.ts` so the preview
 * can import them without this module's `content.json`; re-exported so
 * every existing caller keeps its import path.
 */
export {
  L,
} from "@/lib/content-resolve";

/** "content/media/..." → its public URL (`/media/...`, p16-01); null-safe. */
export const mediaUrl = built.mediaUrl;
/** "content/media/..." → its intrinsic `{width, height}`, or null when no build
 * decoded it and `_index.json` says nothing — callers render a plain `<img>`. */
export const mediaDimensions = built.mediaDimensions;
/** A raw `SectionEntry[]` (a page's `sections[]`, a blog post's `body`)
 * resolved for the section registry, `$ref`s followed in the committed content. */
export const resolveSections = built.resolveSections;
export const getPage = built.getPage;
/** The whole parsed document — the `/admin` control surface and the Worker
 * read and write the full thing, whatever the vertical. */
export const getContent = built.getContent;
export const getVertical = built.getVertical;
export const getPresence = built.getPresence;
export const getBlogSettings = built.getBlogSettings;
export const getBrand = built.getBrand;
export const getIdentity = built.getIdentity;
/** The languages the site is built in (`identity.englishEnabled`, `siteLocales()`). */
export const getLocales = built.getLocales;
export const getSeoSiteName = built.getSeoSiteName;

/**
 * Cover image url + intrinsic size for a list of posts, keyed by slug — the
 * `covers` prop `<PostGrid>` takes so that component imports no content
 * module (the readers factory is the content seam). Built here, in a lib,
 * rather than three times over in the three listing routes.
 */
export function blogCovers(
  posts: readonly { slug: string; coverImage: string | null }[],
): Record<string, { url: string | null; width: number | null; height: number | null }> {
  return Object.fromEntries(
    posts.map((post) => {
      const dims = built.mediaDimensions(post.coverImage);
      return [
        post.slug,
        {
          url: built.mediaUrl(post.coverImage),
          width: dims?.width ?? null,
          height: dims?.height ?? null,
        },
      ];
    }),
  );
}
