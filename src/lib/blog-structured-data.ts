import type { Locale } from "@/lib/types";

/**
 * schema.org structured data of one blog post (audit 14, AUD-14-a-002): a `BlogPosting` with the values the post
 * already holds. The business is the author and the publisher, named by its `@id`: a post has no author field, and
 * naming the doctor would be a claim the content does not make. Pure; the route serialises it through
 * `serializeJsonLd`.
 */

export interface BlogPostJsonLdInput {
  /** The site's origin without a trailing slash (`env.serverUrl`). */
  serverUrl: string;
  locale: Locale;
  /** Locale-relative, "/blog/<slug>". */
  path: string;
  headline: string;
  /** The post's description (its seo description, else its excerpt); empty publishes none. */
  description: string;
  /** `publishedAt`; null publishes none. */
  datePublished: string | null;
  dateModified: string;
  /** The cover as an absolute URL, only when it is a raster; null publishes none. */
  image: string | null;
  /** The `@id` of the business node (`businessNodeId`). */
  publisherId: string;
}

export function buildBlogPostJsonLd(input: BlogPostJsonLdInput): Record<string, unknown> {
  const pageUrl = `${input.serverUrl.replace(/\/+$/, "")}/${input.locale}${input.path}`;
  const description = input.description.trim();
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${pageUrl}#article`,
    headline: input.headline,
    url: pageUrl,
    mainEntityOfPage: pageUrl,
    inLanguage: input.locale,
    ...(description ? { description } : {}),
    ...(input.datePublished ? { datePublished: input.datePublished } : {}),
    dateModified: input.dateModified,
    ...(input.image ? { image: input.image } : {}),
    author: { "@id": input.publisherId },
    publisher: { "@id": input.publisherId },
  };
}
