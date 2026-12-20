/**
 * The blog's URL prefix. Fixed: the routes live in the `blog` folder of the app, so no setting can move them.
 * Its own module so `seo.ts` (which the editor reaches) does not pull the schema's values into the editor bundle.
 */
export const BLOG_BASE_PATH = "/blog";

/**
 * The throwaway route each blog route emits when it has nothing to list (`output: "export"` rejects an empty
 * `generateStaticParams`). Engine names, never content values; `prune-disabled-pages.mjs` deletes them.
 */
export const BLOG_PLACEHOLDERS = { post: "__no-posts__", category: "__no-categories__", tag: "__no-tags__" } as const;
/** The same three routes as paths under `out/<locale>/`, for the prune step. */
export const BLOG_PLACEHOLDER_PATHS = ["blog/__no-posts__", "blog/category/__no-categories__", "blog/tag/__no-tags__"] as const;
