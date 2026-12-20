/**
 * The search titles that are too long once the engine has added the site name (sale audit C3). A result cuts a
 * title at about `SEO_TITLE_MAX` characters, and every page but the home gets « | <site name>» after its own title
 * (`titleTemplate`, `src/lib/seo.ts`), so the text typed in the editor can fit while the title shown does not.
 * Pure: reads the document through the same readers the pages are built with.
 */
import { resolvedPages, routablePages } from "@/lib/page-rules";
import { createReaders } from "@/lib/readers";
import type { Content } from "@/lib/schema";
import { fullTitle, SEO_TITLE_MAX } from "@/lib/seo-lengths";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import type { Locale } from "@/lib/types";

const HOME_SLUG = "home";

/** One page or service title past the limit, in one language. */
interface LongTitle {
  readonly kind: "page" | "service";
  readonly slug: string;
  readonly locale: Locale;
  /** Characters of the title as the visitor's search result shows it. */
  readonly length: number;
}

function lengthOf(text: string): number {
  return [...text].length;
}

/** Every served page and service page whose title, with the site name added, is longer than `SEO_TITLE_MAX`. */
export function longSeoTitles(content: Content): LongTitle[] {
  const readers = createReaders(content, { assertSample: false });
  const pages = routablePages(resolvedPages(content), SECTION_TYPE_SET);
  const found: LongTitle[] = [];
  for (const locale of readers.getLocales()) {
    // The layout's suffix: the short brand name, else the long site name (`[locale]/layout.tsx`).
    const suffix = readers.getBrand(locale).name || readers.getSeoSiteName(locale) || "";
    for (const { slug } of pages) {
      const topic = readers.getPage(slug, locale)?.seo.title?.trim();
      if (!topic) continue;
      // The home page's title stands alone (`title.absolute`).
      const shown = slug === HOME_SLUG ? topic : fullTitle(topic, suffix);
      if (lengthOf(shown) > SEO_TITLE_MAX) found.push({ kind: "page", slug, locale, length: lengthOf(shown) });
    }
    for (const service of readers.getServicePages(locale)) {
      const shown = fullTitle(service.seo.title || service.name, suffix);
      if (lengthOf(shown) > SEO_TITLE_MAX) found.push({ kind: "service", slug: service.slug, locale, length: lengthOf(shown) });
    }
  }
  return found;
}
