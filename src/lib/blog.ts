/**
 * Blog content loader (plan 24 §2 Task 2) — the first loader in this repo
 * that reads the filesystem at build/render time instead of a static
 * `import`, because the post file set (`content/blog/*.json`) is dynamic
 * per site, unlike `content/content.json`'s single static import in
 * `src/lib/content.ts`.
 *
 * Safe because Server Components (and the functions they call, including
 * `generateStaticParams`) run during `next build`, on Node, with full `fs`
 * access — confirmed against
 * `node_modules/next/dist/docs/01-app/02-guides/static-exports.md`'s
 * "Server Components" section per this repo's `AGENTS.md`, not assumed.
 *
 * `content/blog/_index.json` is the authoritative list of what posts
 * exist — nothing here scans the directory for stray files, the same way
 * `content.pages[]` and not a filesystem walk is what decides which pages
 * exist.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ZodType } from "zod";
import contentJson from "../../content/content.json";
import { BlogIndex, BlogPost, parseContent, type BlogIndexEntry } from "@/lib/schema";

const content = parseContent(contentJson);

const DEFAULT_BLOG_DIR = join(process.cwd(), "content", "blog");

/** The value a problem's path points at in the raw file, to name it in the message. */
function valueAt(raw: unknown, path: PropertyKey[]): unknown {
  let value = raw;
  for (const key of path) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<PropertyKey, unknown>)[key];
  }
  return value;
}

/**
 * Parses a blog file. A problem stops the build with one plain line per problem — the file, the post, the field and the bad value —
 * instead of a raw Zod dump that names neither the post nor the tag (AUD-03-z1-003).
 */
function parseBlogFile<Parsed>(schema: ZodType<Parsed>, raw: unknown, file: string): Parsed {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const lines = result.error.issues.map((issue) => {
    const [first, ...rest] = issue.path;
    const isEntry = Array.isArray(raw) && typeof first === "number";
    const fieldPath = isEntry ? rest : issue.path;
    const post = isEntry ? (raw[first] as { slug?: unknown } | null)?.slug : undefined;
    const where = [
      post === undefined ? "" : `post «${String(post)}» (entry ${(first as number) + 1})`,
      fieldPath.length === 0 ? "" : fieldPath.join("."),
    ].filter(Boolean);
    const value = valueAt(raw, issue.path);
    const shown = typeof value === "string" || typeof value === "number" ? ` «${value}»` : "";
    return `${file}: ${where.length === 0 ? "" : `${where.join(", ")}${shown}: `}${issue.message}`;
  });
  throw new Error(lines.join("\n"));
}

/** Every entry in `_index.json`, drafts included — internal, use the
 * published-only exports below unless a draft is genuinely wanted. */
function readIndex(dir: string): BlogIndexEntry[] {
  const indexPath = join(dir, "_index.json");
  if (!existsSync(indexPath)) return [];
  const raw = JSON.parse(readFileSync(indexPath, "utf8"));
  return parseBlogFile(BlogIndex, raw, "content/blog/_index.json");
}

/**
 * Published posts, newest first. `status: "draft"` is excluded here, not
 * just hidden by the UI — draft exclusion is a public-route contract, and
 * every other export below that lists posts (by category, by tag) is
 * built on this one so the exclusion can't be forgotten in a second place.
 *
 * Never gates on `publishedAt` being in the future — `status` is the only
 * visibility switch (`SPEC.md` §10.2 defers scheduling).
 */
export function getBlogIndex(dir: string = DEFAULT_BLOG_DIR): BlogIndexEntry[] {
  return readIndex(dir)
    .filter((post) => post.status === "published")
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
}

/**
 * A single post's full content by slug. May return a draft — the caller
 * (a public route, a preview surface) is responsible for gating drafts out
 * of anything actually reachable; this loader only reads what's on disk.
 * `null` when no `<slug>.json` file exists.
 */
export function getBlogPost(slug: string, dir: string = DEFAULT_BLOG_DIR): BlogPost | null {
  const postPath = join(dir, `${slug}.json`);
  if (!existsSync(postPath)) return null;
  const raw = JSON.parse(readFileSync(postPath, "utf8"));
  return parseBlogFile(BlogPost, raw, `content/blog/${slug}.json`);
}

/**
 * The body sections of every published post, in one list. The theme stylesheet reads them (`ReaderOptions.extraSections`): a
 * post body is not part of `content.json`, so an animation stored in one would otherwise get its attributes and no CSS
 * (design 6.2). A listed post whose file is missing is skipped, as the post's own route does.
 */
export function getPublishedPostBodies(dir: string = DEFAULT_BLOG_DIR): BlogPost["body"] {
  return getBlogIndex(dir).flatMap((entry) => getBlogPost(entry.slug, dir)?.body ?? []);
}

/** Published posts in a given category, newest first. */
export function getPostsByCategory(
  category: string,
  dir: string = DEFAULT_BLOG_DIR,
): BlogIndexEntry[] {
  return getBlogIndex(dir).filter((post) => post.categories.includes(category));
}

/** Published posts carrying a given tag, newest first. */
export function getPostsByTag(tag: string, dir: string = DEFAULT_BLOG_DIR): BlogIndexEntry[] {
  return getBlogIndex(dir).filter((post) => post.tags.includes(tag));
}

/** The DECLARED category taxonomy — `content.json`'s `blog.categories[]`. */
export function getAllCategories(): string[] {
  return content.blog.categories;
}

/**
 * The UNION of every published post's `tags[]`. There is no declared tag
 * list to read instead — `content.json` has no `blog.tags[]` field, and
 * that asymmetry with `categories` is deliberate (plan 24 §2 Task 2): tags
 * are free-form per post, categories are an operator-curated taxonomy.
 */
export function getAllTags(dir: string = DEFAULT_BLOG_DIR): string[] {
  return [...new Set(getBlogIndex(dir).flatMap((post) => post.tags))];
}
